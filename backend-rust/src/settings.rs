use std::{fs, io, path::Path, time::SystemTime};

use decky_plugin::serde_json::{self, Value, json};

fn defaults() -> Value {
    json!({
        "showToast": true,
        "playSound": true,
        "checkOnBootEnabled": true,
        "unattendedUpgradesEnabled": false,
        "aggressiveEnabled": false,
        "updateInterval": 720,
        "lastCheckTimestamp": SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).unwrap_or_default().as_millis() as u64,
        "appDataLocation": "home",
        "installLocation": "system"
    })
}

fn normalize(input: &Value) -> Value {
    let mut settings = defaults();
    for (key, value) in settings.as_object_mut().unwrap() {
        let candidate = &input[key.as_str()];
        match key.as_str() {
            "installLocation" if matches!(candidate.as_str(), Some("user" | "system")) => {
                *value = candidate.clone()
            }
            "appDataLocation" if candidate.is_string() => *value = candidate.clone(),
            "updateInterval" if candidate.is_i64() => {
                *value = json!(candidate.as_i64().unwrap().max(5))
            }
            "lastCheckTimestamp" if candidate.is_u64() => *value = candidate.clone(),
            _ if value.is_boolean() && candidate.is_boolean() => *value = candidate.clone(),
            _ => (),
        }
    }
    settings
}

pub fn load(dir: &Path) -> io::Result<Value> {
    if !dir.is_absolute() {
        return Err(io::Error::other("DECKY_PLUGIN_SETTINGS_DIR is not set"));
    }
    let path = dir.join("settings.json");
    match fs::read(&path) {
        Ok(bytes) => match serde_json::from_slice::<Value>(&bytes) {
            Ok(value) if value.is_object() => Ok(normalize(&value)),
            _ => {
                fs::rename(path, dir.join("settings.json.bad"))?;
                Ok(defaults())
            }
        },
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(defaults()),
        Err(e) => Err(e),
    }
}

pub fn save(dir: &Path, patch: &Value) -> io::Result<Value> {
    let mut current = load(dir)?;
    for (key, value) in patch
        .as_object()
        .ok_or_else(|| io::Error::other("Expected a settings object"))?
    {
        let slot = current
            .get_mut(key)
            .ok_or_else(|| io::Error::other(format!("Unknown setting: {key}")))?;
        if key == "appDataLocation"
            && let Some(location) = value.as_str()
        {
            crate::appdata::external_root(location)?;
        }
        *slot = value.clone();
    }
    let updated = normalize(&current);
    fs::create_dir_all(dir)?;
    let mut tmp = tempfile::NamedTempFile::new_in(dir)?;
    serde_json::to_writer_pretty(&mut tmp, &updated)?;
    tmp.persist(dir.join("settings.json"))?;
    Ok(updated)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn partial_changes_survive_reload_and_bad_keys_do_not_overwrite() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path();
        fs::write(
            path.join("settings.json"),
            r#"{"showToast":false,"playSound":42,"installLocation":"bad"}"#,
        )
        .unwrap();
        let saved = save(
            path,
            &json!({"updateInterval": 1, "aggressiveEnabled": true}),
        )
        .unwrap();
        assert_eq!(saved["updateInterval"], 5);
        assert_eq!(saved["showToast"], false);
        assert_eq!(saved["playSound"], true);
        assert_eq!(saved["installLocation"], "system");
        assert!(save(path, &json!({"unknown": true})).is_err());
        assert_eq!(load(path).unwrap(), saved);
    }

    #[test]
    fn preserves_corrupt_file() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("settings.json"), "{").unwrap();
        assert_eq!(load(dir.path()).unwrap()["updateInterval"], 720);
        assert_eq!(
            fs::read_to_string(dir.path().join("settings.json.bad")).unwrap(),
            "{"
        );
    }
}
