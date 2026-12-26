//! Where this app keeps its keys in the key store of the system.

use std::sync::OnceLock;
use tauri::plugin::TauriPlugin;
use tauri::Runtime;

/// As in tauri.conf.json: for the modes that run without the app.
const IDENTIFIER: &str = "com.sonolect.local";

static OWN: OnceLock<String> = OnceLock::new();

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::new("sonolect-keychain")
        .setup(|app, _api| {
            let _ = OWN.set(app.config().identifier.clone());
            Ok(())
        })
        .build()
}

/// A test copy with another identifier has keys of its own: what is deleted
/// in it leaves those of the installed app alone.
fn service(identifier: &str, part: &str) -> String {
    format!("{identifier}.{part}")
}

pub fn entry(part: &str, account: &str) -> keyring::Result<keyring::Entry> {
    let identifier = OWN.get().map_or(IDENTIFIER, String::as_str);
    keyring::Entry::new(&service(identifier, part), account)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saved_keys_keep_their_place_and_a_test_copy_has_its_own() {
        let config: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert_eq!(config["identifier"], IDENTIFIER);
        // Another name would lose every key that was saved so far.
        assert_eq!(
            service(IDENTIFIER, "providers"),
            "com.sonolect.local.providers"
        );
        assert_eq!(service(IDENTIFIER, "sync"), "com.sonolect.local.sync");
        assert_ne!(
            service("com.sonolect.test", "sync"),
            service(IDENTIFIER, "sync")
        );
    }
}
