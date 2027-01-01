use std::{
    collections::{BTreeSet, HashMap, HashSet},
    env,
    process::Stdio,
};

use decky_plugin::{
    MethodResult, RawMethodResult,
    serde_json::{self, Value, json},
};
use serde::Serialize;
use tokio::process::Command;

pub const DENIED: &str = "SteamOS did not allow this change to system-wide apps. It needs administrator rights, which this plugin does not use.";
const REPAIR_DENIED: &str = "Repairing system-wide apps needs administrator rights, which this plugin does not use. You can still check them.";
const LOCAL: &str = "--columns=name,installation,description,size,version,active,branch,ref,origin,application,runtime,arch,options,latest";
const REMOTE: &str = "--columns=name,installed-size,description,download-size,version,commit,branch,ref,origin,application,runtime,arch,options";

pub fn flag(installation: &str) -> Result<&'static str, String> {
    match installation {
        "user" => Ok("--user"),
        "system" => Ok("--system"),
        _ => Err("Expected user or system installation".into()),
    }
}

struct Output {
    code: Option<i32>,
    stdout: String,
    stderr: String,
}

impl Output {
    fn error(&self) -> String {
        if self.stderr.contains("not allowed for user") {
            return DENIED.into();
        }
        self.stderr
            .lines()
            .rev()
            .map(str::trim)
            .find(|s| !s.is_empty())
            .map(|s| s.strip_prefix("error: ").unwrap_or(s).to_owned())
            .unwrap_or_else(|| match self.code {
                Some(code) => format!("Command exited with status {code}"),
                None => "Command was interrupted".into(),
            })
    }

    fn check(self) -> Result<String, String> {
        if self.code == Some(0) {
            Ok(self.stdout)
        } else {
            Err(self.error())
        }
    }
}

async fn run(program: &str, args: &[&str]) -> Result<Output, String> {
    let mut command = Command::new(program);
    command
        .args(args)
        .stdin(Stdio::null())
        .env("LC_ALL", "C.UTF-8")
        .env_remove("LD_LIBRARY_PATH")
        .env_remove("LD_PRELOAD");
    if env::var_os("XDG_RUNTIME_DIR").is_none() {
        command.env(
            "XDG_RUNTIME_DIR",
            format!("/run/user/{}", rustix::process::getuid().as_raw()),
        );
    }
    let result = command.output().await.map_err(|e| {
        log::error!("{program} {args:?}: {e}");
        format!("Cannot run {program}: {e}")
    })?;
    let code = result.status.code();
    let stderr = String::from_utf8_lossy(&result.stderr).into_owned();
    log::info!("{program} {args:?}: exit {code:?} {stderr:.300}");
    let stdout = String::from_utf8(result.stdout)
        .unwrap_or_else(|e| String::from_utf8_lossy(e.as_bytes()).into_owned());
    Ok(Output {
        code,
        stdout,
        stderr,
    })
}

async fn query<'a>(args: impl AsRef<[&'a str]>) -> Result<String, String> {
    run("flatpak", args.as_ref()).await?.check()
}

fn bytes(size: &str) -> u64 {
    let mut parts = size
        .trim_start_matches(|c: char| c == '<' || c.is_whitespace())
        .split(|c: char| c == '?' || c.is_whitespace())
        .filter(|s| !s.is_empty());
    let Some(number) = parts.next().and_then(|n| n.parse::<f64>().ok()) else {
        return 0;
    };
    let factor = match parts.next() {
        Some("byte" | "bytes" | "B") => 1.,
        Some("kB") => 1e3,
        Some("MB") => 1e6,
        Some("GB") => 1e9,
        Some("TB") => 1e12,
        Some("PB") => 1e15,
        _ => return 0,
    };
    (number * factor).round() as u64
}

fn wildcard(pattern: &str, mut value: &str) -> bool {
    let Some((head, tail)) = pattern.split_once('*') else {
        return pattern == value;
    };
    let Some(rest) = value.strip_prefix(head) else {
        return false;
    };
    value = rest;
    let mut parts = tail.split('*').peekable();
    while let Some(part) = parts.next() {
        if parts.peek().is_none() {
            return value.ends_with(part);
        }
        let Some((_, rest)) = value.split_once(part) else {
            return false;
        };
        value = rest;
    }
    true
}

fn masked(patterns: &str, kind: &str, reference: &str) -> bool {
    patterns.lines().any(|line| {
        let pattern = line.trim();
        if pattern.is_empty() {
            return false;
        }
        let pattern = match pattern.split_once('/') {
            Some((prefix @ ("app" | "runtime"), rest)) if prefix == kind => rest,
            Some(("app" | "runtime", _)) => return false,
            _ => pattern,
        };
        let mut fields = reference.split('/');
        pattern.split('/').all(|part| {
            fields
                .next()
                .is_some_and(|v| part.is_empty() || wildcard(part, v))
        })
    })
}

#[derive(Serialize)]
struct Package<'a> {
    #[serde(rename = "ref")]
    reference: &'a str,
    kind: &'a str,
    application: &'a str,
    arch: &'a str,
    branch: &'a str,
    origin: &'a str,
    name: &'a str,
    description: &'a str,
    version: &'a str,
    installed_size: u64,
    download_size: u64,
    installed: bool,
    installation: Option<&'a str>,
    updateable: bool,
    masked: bool,
    parent: Option<String>,
    parent_masked: bool,
    eol: Option<&'a str>,
}

type Updates<'a> = HashMap<(&'a str, &'a str, &'a str), (&'a str, u64)>;

fn updates(text: &str) -> Updates<'_> {
    text.lines()
        .filter_map(|line| {
            let mut fields = line.split('\t');
            let (kind, reference) = fields.next()?.split_once('/')?;
            let commit = fields.next()?;
            let size = bytes(fields.next()?);
            Some(((kind, reference, fields.next()?), (commit, size)))
        })
        .collect()
}

fn package<'a>(
    line: &'a str,
    local: Option<(&'a str, &'a str)>,
    updates: &Updates<'_>,
    masks: &str,
) -> Option<Package<'a>> {
    let mut fields = line.split('\t');
    let name = fields.next()?;
    let second = fields.next()?;
    let description = fields.next()?;
    let size = fields.next()?;
    let version = fields.next()?;
    let active = fields.next()?;
    let branch = fields.next()?;
    let raw = fields.next()?;
    let origin = fields.next()?;
    let application = fields.next()?;
    let arch = fields.nth(1)?;
    let options = fields.next().unwrap_or_default();
    let (kind, reference) = match local {
        Some((kind, _)) => (kind, raw),
        None => raw.split_once('/')?,
    };
    if !matches!(kind, "app" | "runtime") {
        return None;
    }
    let update = updates.get(&(kind, reference, origin));
    let parent = [".Locale", ".Debug", ".Sources"]
        .iter()
        .find_map(|suffix| application.strip_suffix(suffix))
        .map(|id| {
            let id = if id == "org.DolphinEmu.dolphin_emu" {
                "org.DolphinEmu.dolphin-emu"
            } else {
                id
            };
            format!("{id}/{arch}/{branch}")
        });
    Some(Package {
        reference,
        kind,
        application,
        arch,
        branch,
        origin,
        name,
        version,
        description: if description.is_empty() {
            application
        } else {
            description
        },
        installed_size: bytes(if local.is_some() { size } else { second }),
        download_size: if local.is_some() {
            update.map_or(0, |v| v.1)
        } else {
            bytes(size)
        },
        installed: local.is_some(),
        installation: local.map(|v| v.1),
        updateable: local.is_some() && update.is_some_and(|v| v.0 != active),
        masked: masked(masks, kind, reference),
        parent_masked: parent
            .as_deref()
            .is_some_and(|p| masked(masks, "app", p) || masked(masks, "runtime", p)),
        parent,
        eol: options
            .split_once("eol=")
            .map(|(_, text)| text.split(';').next().unwrap().trim()),
    })
}

struct Catalog {
    installation: &'static str,
    apps: String,
    runtimes: String,
    masks: String,
    updates: String,
    remote: String,
    warnings: Vec<String>,
}

async fn catalog(installation: &'static str) -> Catalog {
    let inst = flag(installation).unwrap();
    let (apps, runtimes, masks, updates, remote) = tokio::join!(
        query(["list", inst, "-a", "--app", LOCAL]),
        query(["list", inst, "-a", "--runtime", LOCAL]),
        query(["mask", inst]),
        query([
            "remote-ls",
            inst,
            "--updates",
            "-a",
            "--columns=ref,commit,download-size,origin"
        ]),
        query(["remote-ls", inst, "-a", REMOTE]),
    );
    let mut warnings = Vec::new();
    let mut take = |result: Result<String, String>| {
        result.unwrap_or_else(|e| {
            warnings.push(format!("{installation}: {e}"));
            String::new()
        })
    };
    let remote = remote.and_then(|text| {
        if text.trim().is_empty() {
            Err("Empty Flatpak remote catalog".into())
        } else {
            Ok(text)
        }
    });
    Catalog {
        installation,
        apps: take(apps),
        runtimes: take(runtimes),
        masks: take(masks),
        updates: take(updates),
        remote: take(remote),
        warnings,
    }
}

#[derive(Serialize)]
struct Packages<'a> {
    packages: Vec<Package<'a>>,
    degraded: bool,
    warning: Option<String>,
}

fn merge<'a>(catalogs: &'a [Catalog; 2], preferred: &str) -> Packages<'a> {
    let mut packages = Vec::new();
    let mut seen = HashSet::new();
    for c in catalogs {
        let updates = updates(&c.updates);
        for (kind, text) in [("app", &c.apps), ("runtime", &c.runtimes)] {
            for p in text
                .lines()
                .filter_map(|line| package(line, Some((kind, c.installation)), &updates, &c.masks))
            {
                seen.insert((p.kind, p.reference));
                packages.push(p);
            }
        }
    }
    let [user, system] = catalogs;
    let ordered = if preferred == "user" {
        [user, system]
    } else {
        [system, user]
    };
    let empty = Updates::new();
    for c in ordered {
        for line in c.remote.lines() {
            let Some(key) = line.split('\t').nth(7).and_then(|s| s.split_once('/')) else {
                continue;
            };
            if seen.insert(key)
                && let Some(p) = package(line, None, &empty, &ordered[0].masks)
            {
                packages.push(p);
            }
        }
    }
    let warnings: Vec<_> = catalogs
        .iter()
        .flat_map(|c| &c.warnings)
        .map(String::as_str)
        .collect();
    let degraded = !warnings.is_empty();
    Packages {
        packages,
        degraded,
        warning: degraded.then(|| warnings.join("\n")),
    }
}

pub async fn list_packages(preferred: &str) -> RawMethodResult {
    let (user, system) = tokio::join!(catalog("user"), catalog("system"));
    serde_json::value::to_raw_value(&merge(&[user, system], preferred)).map_err(|e| e.to_string())
}

fn transaction(line: &str, installation: &str, unused: bool) -> Option<Value> {
    let mut parts = line.split('\t').map(str::trim);
    let index = parts.next()?.strip_suffix('.')?;
    if index.is_empty() || !index.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let application = parts.nth(1)?;
    let branch = parts.next()?;
    let op = parts.next()?;
    if !matches!(op, "i" | "u" | "r") {
        return None;
    }
    if unused {
        return Some(
            json!({"application": application, "branch": branch, "installation": installation}),
        );
    }
    let remote = parts.next().unwrap_or_default();
    let size = parts.next().unwrap_or_default();
    Some(
        json!({"application": application, "branch": branch, "op": op, "remote": remote,
        "download_size": bytes(size), "partial": size.ends_with("(partial)"), "installation": installation}),
    )
}

fn transactions(result: Output, installation: &str, unused: bool) -> Result<Vec<Value>, String> {
    let rows: Vec<_> = result
        .stdout
        .lines()
        .filter_map(|line| transaction(line, installation, unused))
        .collect();
    let none = if unused {
        "Nothing unused to uninstall"
    } else {
        "Nothing to update"
    };
    if result.code != Some(0)
        && rows.is_empty()
        && !result.stdout.contains(none)
        && !result.stderr.contains(none)
    {
        return Err(result.error());
    }
    Ok(rows)
}

fn add_names(rows: &mut [Value], list: &str) {
    let names: HashMap<_, _> = list
        .lines()
        .filter_map(|line| line.rsplit_once('\t'))
        .filter(|(_, name)| !name.is_empty())
        .collect();
    for row in rows {
        let id = row["application"].as_str().unwrap_or_default();
        let key = format!("{id}\t{}", row["branch"].as_str().unwrap_or_default());
        let name = names.get(key.as_str()).copied().unwrap_or(id).to_owned();
        row["name"] = name.into();
    }
}

pub async fn proposals(unused: bool) -> MethodResult {
    let (command, option) = if unused {
        ("uninstall", "--unused")
    } else {
        ("update", "--no-deps")
    };
    let fetch = async |installation: &str| {
        let inst = flag(installation)?;
        let command = [command, inst, option];
        let (result, names) = tokio::join!(
            run("flatpak", &command),
            query(["list", inst, "-a", "--columns=application,branch,name"])
        );
        let mut rows = transactions(result?, installation, unused)?;
        add_names(&mut rows, &names.unwrap_or_default());
        Ok(rows)
    };
    let (user, system) = tokio::join!(fetch("user"), fetch("system"));
    match (user, system) {
        (Ok(mut rows), Ok(other)) => {
            rows.extend(other);
            Ok(Value::Array(rows))
        }
        (Ok(rows), Err(e)) | (Err(e), Ok(rows)) if !rows.is_empty() => {
            log::warn!("Incomplete Flatpak transaction list: {e}");
            Ok(Value::Array(rows))
        }
        (Err(e), _) | (_, Err(e)) => Err(e),
    }
}

pub async fn running() -> MethodResult {
    let ps = query(["ps", "--columns=application,branch,arch"]).await?;
    if ps.trim().is_empty() {
        return Ok(json!([]));
    }
    let columns = "--columns=application,branch,arch,name";
    let (user, system) = tokio::try_join!(
        query(["list", "--user", "--app", columns]),
        query(["list", "--system", "--app", columns])
    )?;
    let names: HashMap<_, _> = user
        .lines()
        .chain(system.lines())
        .filter_map(|line| line.rsplit_once('\t'))
        .collect();
    let mut running = BTreeSet::new();
    for line in ps.lines().filter(|line| !line.trim().is_empty()) {
        let id = line.split('\t').next().unwrap();
        if id.is_empty() {
            return Err("Cannot identify a running Flatpak".into());
        }
        running.insert(
            names
                .get(line)
                .copied()
                .filter(|name| !name.is_empty())
                .unwrap_or(id),
        );
    }
    Ok(json!(running))
}

fn journal_entry(line: &str) -> Option<Value> {
    let mut entry: Value = serde_json::from_str(line).ok()?;
    let time_ms = entry["__REALTIME_TIMESTAMP"]
        .as_str()?
        .parse::<u64>()
        .ok()?
        / 1000;
    let text = match entry["MESSAGE"].take() {
        Value::String(s) => s,
        bytes @ Value::Array(_) => String::from_utf8(serde_json::from_value(bytes).ok()?).ok()?,
        _ => return None,
    };
    let (installation, message) = text.split_once(": ")?;
    flag(installation).ok()?;
    Some(json!({"time_ms": time_ms, "message": message, "installation": installation}))
}

pub async fn history() -> MethodResult {
    let result = run(
        "journalctl",
        &[
            "-t",
            "flatpak",
            "-o",
            "json",
            "-r",
            "--output-fields=MESSAGE",
            "-g",
            "^(system|user): ",
            "-n",
            "500",
        ],
    )
    .await?;
    if result.code == Some(1) && result.stdout.trim().is_empty() && result.stderr.trim().is_empty()
    {
        return Ok(json!([]));
    }
    Ok(Value::Array(
        result.check()?.lines().filter_map(journal_entry).collect(),
    ))
}

pub fn action(result: Result<String, String>) -> Value {
    match result {
        Ok(message) => json!({"ok": true, "message": message}),
        Err(message) => {
            let code = if message.contains(DENIED) || message == REPAIR_DENIED {
                "not_authorized"
            } else {
                "failed"
            };
            json!({"ok": false, "code": code, "message": message})
        }
    }
}

pub async fn mask(inst: &str, reference: &str, remove: bool) -> Result<String, String> {
    if remove {
        query(["mask", inst, "--remove", reference]).await
    } else {
        query(["mask", inst, reference]).await
    }
}

/// Runs an install and returns Flatpak's warnings. Flatpak exits with 0 when
/// only a related part, such as translations or codecs, could not be installed.
async fn deploy(args: &[&str]) -> Result<String, String> {
    let result = run("flatpak", args).await?;
    let warnings = skipped(&result.stderr);
    result.check().map(|_| warnings)
}

fn skipped(stderr: &str) -> String {
    stderr
        .lines()
        .filter_map(|line| line.trim().strip_prefix("Warning: Failed to "))
        .collect::<Vec<_>>()
        .join("\nFailed to ")
}

/// Turns the warnings of a successful `deploy` into a visible failure.
pub fn complete(warnings: String) -> Result<String, String> {
    if warnings.is_empty() {
        return Ok(warnings);
    }
    let reason = if warnings.contains("not allowed for user") {
        DENIED
    } else {
        "Try again later."
    };
    Err(format!(
        "The app was changed, but some of its parts were not. {reason}\nFailed to {warnings}"
    ))
}

pub async fn install(inst: &str, reference: &str, origin: &str) -> Result<String, String> {
    deploy(&["install", inst, "--noninteractive", origin, reference]).await
}

pub async fn uninstall(inst: &str, reference: &str, no_related: bool) -> Result<String, String> {
    let mut args = vec!["uninstall", inst, "--noninteractive"];
    if no_related {
        args.push("--no-related");
    }
    args.push(reference);
    query(args).await
}

pub async fn update(
    inst: &str,
    reference: &str,
    remote: &str,
    keep_mask: bool,
) -> Result<String, String> {
    if keep_mask {
        mask(inst, reference, true).await?;
    }
    let result = deploy(&[
        "install",
        inst,
        "--noninteractive",
        "--no-auto-pin",
        "--or-update",
        remote,
        reference,
    ])
    .await;
    if keep_mask && let Err(e) = mask(inst, reference, false).await {
        let status = result.err().unwrap_or_else(|| "Update succeeded.".into());
        return Err(format!("{status} Failed to restore mask: {e}"));
    }
    result
}

pub async fn repair(inst: &str, dry_run: bool) -> Result<String, String> {
    if inst == "--system" && !dry_run {
        return Err(REPAIR_DENIED.into());
    }
    let mut args = vec!["repair", inst];
    if dry_run {
        args.push("--dry-run");
    }
    let result = run("flatpak", &args).await?;
    if result.code != Some(0) {
        return Err(result.error());
    }
    let mut lines: Vec<_> = result
        .stdout
        .lines()
        .chain(result.stderr.lines())
        .rev()
        .take(20)
        .collect();
    lines.reverse();
    Ok(lines.join("\n"))
}

#[cfg(test)]
mod tests {
    use super::*;

    const LOCAL_ROW: &str = "ProtonPlus translations\tuser\t\t512 bytes\t\t7d327d17aba4\tstable\tcom.vysp3r.ProtonPlus.Locale/x86_64/stable\tflathub\tcom.vysp3r.ProtonPlus.Locale\t\tx86_64\tpartial (/en)\t-";
    const REMOTE_ROW: &str = "Jan\t1.1 GB\tPrivate offline AI assistant\t685.2 MB\t0.8.4\t438ce341ad87\tstable\tapp/ai.jan.Jan/x86_64/stable\tflathub\tai.jan.Jan\torg.gnome.Platform/x86_64/51\tx86_64";
    const UPDATE_ROW: &str =
        "app/com.vysp3r.ProtonPlus/x86_64/stable\tce3862f11725\t2.5 MB\tflathub";

    #[test]
    fn catalogs_merge_by_kind_and_installation() {
        let catalog = |installation| Catalog {
            installation,
            apps: LOCAL_ROW.replace(".Locale", ""),
            runtimes: LOCAL_ROW.into(),
            masks: if installation == "user" {
                "  app/com.vysp3r.ProtonPlus\nai.jan.*".into()
            } else {
                String::new()
            },
            updates: if installation == "user" {
                UPDATE_ROW.into()
            } else {
                UPDATE_ROW.replace("ce3862f11725", "7d327d17aba4")
            },
            remote: REMOTE_ROW.into(),
            warnings: vec![],
        };
        let catalogs = [catalog("user"), catalog("system")];
        let result = merge(&catalogs, "user");
        let [app, locale, system, other_locale, remote] = result.packages.as_slice() else {
            panic!("Expected both installs but only one Jan")
        };
        assert!(app.updateable && app.masked && !system.updateable);
        assert_eq!(app.download_size, 2_500_000);
        assert_eq!(locale.description, "com.vysp3r.ProtonPlus.Locale");
        assert_eq!(locale.installed_size, 512);
        assert_eq!(locale.parent.as_deref(), Some(app.reference));
        assert!(locale.parent_masked && !other_locale.parent_masked);
        assert_eq!(remote.reference, "ai.jan.Jan/x86_64/stable");
        assert!(remote.masked && !remote.installed && remote.eol.is_none());
        assert_eq!(
            (remote.installed_size, remote.download_size),
            (1_100_000_000, 685_200_000)
        );
        assert!(!merge(&catalogs, "system").packages.last().unwrap().masked);
    }

    #[test]
    fn parses_eol_and_dolphin_parent() {
        let row = LOCAL_ROW
            .replace("com.vysp3r.ProtonPlus", "org.DolphinEmu.dolphin_emu")
            .replace("partial (/en)", "current;eol=No longer maintained");
        let p = package(&row, Some(("runtime", "user")), &Updates::new(), "").unwrap();
        assert_eq!(
            p.parent.as_deref(),
            Some("org.DolphinEmu.dolphin-emu/x86_64/stable")
        );
        assert_eq!(p.eol, Some("No longer maintained"));
    }

    #[test]
    fn matches_kind_partial_and_wildcard_masks() {
        let reference = "org.test.A/x86_64/stable";
        for pattern in [
            reference,
            "org.test.A",
            "  app/org.*.A",
            "org.*//stable",
            "*/x86_64/st*e",
            "*",
        ] {
            assert!(masked(pattern, "app", reference), "{pattern}");
        }
        for pattern in ["runtime/org.test.A", "org.test", "*/arm", "*//beta", ""] {
            assert!(!masked(pattern, "app", reference), "{pattern}");
        }
    }

    #[test]
    fn partial_installs_are_not_reported_as_success() {
        let stderr = "Warning: Failed to install org.test.codecs: Flatpak system operation Deploy not allowed for user\nF: other\n";
        let error = complete(skipped(stderr)).unwrap_err();
        assert!(error.contains("org.test.codecs") && error.contains(DENIED));
        assert_eq!(action(Err(error))["code"], "not_authorized");
        assert!(complete(skipped("Warning: org.test is end-of-life\n")).is_ok());
    }

    #[test]
    fn proposals_use_names_and_fall_back_to_the_id() {
        let mut rows = [
            json!({"application": "org.a", "branch": "stable"}),
            json!({"application": "org.a", "branch": "beta"}),
        ];
        add_names(&mut rows, "org.a\tstable\tApp A\norg.b\tstable\tB");
        assert_eq!(rows[0]["name"], "App A");
        assert_eq!(rows[1]["name"], "org.a");
    }

    #[test]
    fn declined_prompt_still_reports_transactions() {
        let output = Output {
            code: Some(1), stderr: String::new(),
            stdout: "Permissions:\n  network\tipc\tfallback-x11\tsockets\tu\tflathub\n 2.\t   \tcom.vysp3r.ProtonPlus.Locale\tstable\tu\tflathub\t< 495.1\u{a0}kB (partial)\n 3.\t\torg.app\tbeta\ti\tflathub\t119 bytes".into(),
        };
        let rows = transactions(output, "user", false).unwrap();
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0]["download_size"], 495_100);
        assert_eq!(rows[0]["partial"], true);
        assert_eq!(rows[1]["download_size"], 119);
        assert_eq!(bytes("< 1.3?MB"), 1_300_000);
        assert_eq!(bytes("?"), 0);
        let row = transaction("1.\t\torg.test\tstable\tr", "system", true).unwrap();
        assert_eq!(
            row,
            json!({"application":"org.test","branch":"stable","installation":"system"})
        );
    }

    #[test]
    fn distinguishes_denial_from_no_updates() {
        let mut output = Output {
            code: Some(1),
            stdout: "Nothing to update.".into(),
            stderr: String::new(),
        };
        let denied = Output {
            code: Some(1),
            stdout: String::new(),
            stderr: "error: Flatpak system operation Configure not allowed for user".into(),
        };
        assert_eq!(
            action(denied.check()),
            json!({"ok":false,"code":"not_authorized","message":DENIED})
        );
        output.stderr.push_str("warning");
        assert!(transactions(output, "user", false).unwrap().is_empty());
    }

    #[test]
    fn history_decodes_message_and_microseconds() {
        for message in [
            json!("system: installed"),
            json!(b"system: installed".as_slice()),
        ] {
            let row = json!({"MESSAGE":message,"__REALTIME_TIMESTAMP":"1234567"}).to_string();
            assert_eq!(
                journal_entry(&row).unwrap(),
                json!({"message":"installed","installation":"system","time_ms":1234})
            );
        }
    }
}
