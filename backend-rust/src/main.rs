#![forbid(unsafe_code)]

mod appdata;
mod flatpak;
mod settings;

use std::{io, path::Path};

use decky_plugin::{
    MethodResult, Plugin,
    serde_json::{Value, json},
};
use tokio::{sync::Mutex, task::spawn_blocking};

static MUTATION: Mutex<()> = Mutex::const_new(());

fn text(value: &Value) -> Result<&str, String> {
    value.as_str().ok_or_else(|| "Expected a string".into())
}

fn boolean(value: &Value) -> Result<bool, String> {
    value.as_bool().ok_or_else(|| "Expected a boolean".into())
}

fn valid_part(s: &str) -> bool {
    !matches!(s, "" | "." | "..")
        && !s.starts_with('-')
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-'))
}

fn part(value: &Value) -> Result<&str, String> {
    text(value).and_then(|s| {
        if valid_part(s) {
            Ok(s)
        } else {
            Err("Invalid Flatpak identifier".into())
        }
    })
}

fn reference(value: &Value) -> Result<&str, String> {
    let s = text(value)?;
    let mut parts = s.split('/');
    if (0..3).all(|_| parts.next().is_some_and(valid_part)) && parts.next().is_none() {
        Ok(s)
    } else {
        Err("Expected a Flatpak application/architecture/branch reference".into())
    }
}

fn kind(value: &Value) -> Result<&str, String> {
    match text(value)? {
        k @ ("app" | "runtime") => Ok(k),
        _ => Err("Expected app or runtime".into()),
    }
}

async fn mutate(home: &Path, method: &str, args: &[Value]) -> MethodResult {
    let _guard = MUTATION.lock().await;
    let result = match (method, args) {
        ("mask" | "unmask", [r, inst]) => {
            flatpak::mask(
                flatpak::flag(text(inst)?)?,
                reference(r)?,
                method == "unmask",
            )
            .await
        }
        ("install", [r, k, origin, inst, location]) => {
            let (r, k, origin, inst, location) = (
                reference(r)?,
                kind(k)?,
                part(origin)?,
                flatpak::flag(text(inst)?)?,
                text(location)?,
            );
            let prepared = if k == "app" {
                match appdata::prepare(home, location, r.split('/').next().unwrap()) {
                    Ok(prepared) => prepared,
                    Err(e) => return Ok(flatpak::action(Err(e.to_string()))),
                }
            } else {
                None
            };
            let mut result = flatpak::install(inst, &format!("{k}/{r}"), origin).await;
            if let Err(message) = &mut result
                && let Some(prepared) = prepared
                && let Err(e) = prepared.rollback()
            {
                message.push_str(&format!(" AppData cleanup failed: {e}"));
            }
            result.and_then(flatpak::complete)
        }
        ("uninstall", [r, k, inst, no_related]) => {
            let target = format!("{}/{}", kind(k)?, reference(r)?);
            flatpak::uninstall(flatpak::flag(text(inst)?)?, &target, boolean(no_related)?).await
        }
        ("update", [application, arch, branch, remote, inst, keep_mask]) => {
            let arch = if arch.is_null() { "" } else { part(arch)? };
            let target = format!("{}/{arch}/{}", part(application)?, part(branch)?);
            flatpak::update(
                flatpak::flag(text(inst)?)?,
                &target,
                part(remote)?,
                boolean(keep_mask)?,
            )
            .await
            .and_then(flatpak::complete)
        }
        ("repair", [inst, dry_run]) => {
            flatpak::repair(flatpak::flag(text(inst)?)?, boolean(dry_run)?).await
        }
        ("migrate_appdata", [application, source, destination]) => {
            let home = home.to_owned();
            let app = part(application)?.to_owned();
            let source = text(source)?.to_owned();
            let destination = text(destination)?.to_owned();
            spawn_blocking(move || appdata::migrate(&home, &app, &source, &destination))
                .await
                .map_err(|e| e.to_string())?
                .map(|()| String::new())
                .map_err(|e| e.to_string())
        }
        _ => return Err(format!("Invalid arguments for {method}")),
    };
    Ok(flatpak::action(result))
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> io::Result<()> {
    let mut plugin = Plugin::new()
        .method("get_settings", |context, _| async move {
            settings::load(&context.env().plugin_settings_dir).map_err(|e| e.to_string())
        })
        .method("set_settings", |context, args| async move {
            let [patch] = args.as_slice() else {
                return Err("Expected a settings object".into());
            };
            settings::save(&context.env().plugin_settings_dir, patch).map_err(|e| e.to_string())
        })
        .method_raw("list_packages", |context, _| async move {
            let settings =
                settings::load(&context.env().plugin_settings_dir).map_err(|e| e.to_string())?;
            flatpak::list_packages(text(&settings["installLocation"])?).await
        })
        .method("list_updates", |_, _| flatpak::proposals(false))
        .method("list_unused", |_, _| flatpak::proposals(true))
        .method("list_running", |_, _| flatpak::running())
        .method("history", |_, _| flatpak::history())
        .method("list_appdata", |context, args| async move {
            let [location] = args.as_slice() else {
                return Err("Expected an AppData location".into());
            };
            let home = context.env().decky_user_home.clone();
            let location = text(location)?.to_owned();
            let apps = spawn_blocking(move || appdata::list(&home, &location))
                .await
                .map_err(|e| e.to_string())?
                .map_err(|e| e.to_string())?;
            Ok(json!(apps))
        });
    for method in [
        "mask",
        "unmask",
        "install",
        "uninstall",
        "update",
        "repair",
        "migrate_appdata",
    ] {
        plugin = plugin.method(method, move |context, args| async move {
            mutate(&context.env().decky_user_home, method, &args).await
        });
    }
    plugin.run().await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn refs_are_three_safe_components() {
        assert!(reference(&json!("com.test.Foo-Bar/x86_64/24.08")).is_ok());
        for invalid in [
            "--user",
            "../x",
            "",
            ".",
            "..",
            "a b",
            "a\n",
            "app/x86/stable",
            "*",
            "-a",
        ] {
            assert!(part(&json!(invalid)).is_err());
            assert!(reference(&json!(format!("{invalid}/x/stable"))).is_err());
        }
        for invalid in [
            "app/x",
            "app//stable",
            "app/x/--user",
            "app/../x",
            "app/x/b/c",
        ] {
            assert!(reference(&json!(invalid)).is_err());
        }
        assert!(flatpak::flag("--user").is_err());
        assert!(kind(&json!("other")).is_err());
    }
}
