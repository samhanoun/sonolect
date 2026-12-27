//! Note sync, the native half.
//!
//! The webview runs the sync engine (`@sonolect/sync-core`): it derives the
//! vault keys from the root key, seals and opens every record and decides what
//! to send. This module keeps the root key in the OS keychain, keeps the
//! engine's state on disk and carries its requests to the sync server fixed
//! when the app was built. Requests carry only the bearer token and
//! ciphertext, and nothing here logs a body or a token.
//!
//! Without a server URL in the build, every command is inert: it touches
//! neither the keychain nor the disk, and nothing reaches the network.
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    cmp::Ordering,
    collections::BTreeMap,
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard, OnceLock},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::Manager;

/// The sync server, from `SONOLECT_SYNC_URL` when the app was built.
const BUILD_URL: Option<&str> = option_env!("SONOLECT_SYNC_URL");
/// Plain http, to this machine only, is for development builds.
const LOCAL_HTTP_HOSTS: [&str; 2] = ["127.0.0.1", "localhost"];

const KEYCHAIN_PART: &str = "sync";
const KEYCHAIN_ACCOUNT: &str = "vault-root";
/// sync-core's `PROTOCOL`: the HKDF salt of every key derived from the root.
const PROTOCOL: &str = "sonolect-sync/v1";

const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);
/// A request with a body gets this many bytes a second on top of
/// REQUEST_TIMEOUT (about 256 kbit/s): its deadline covers sending the body,
/// so a full batch of notes still uploads over a slow link.
pub(crate) const UPLOAD_BYTES_PER_SECOND: u64 = 32 * 1024;
const MAX_REQUEST_BYTES: usize = 5 * 1024 * 1024;
/// The largest answer read. A full page of changes holds up to 4 MiB of
/// ciphertext, counted decoded (sync-core's SYNC_LIMITS.maxPageBytes), and
/// travels as base64url in JSON, a third larger: about 5.4 MiB (sync-core's
/// MAX_RESPONSE_BYTES), well under this cap.
const MAX_RESPONSE_BYTES: usize = 8 * 1024 * 1024;
/// One saved piece of the engine's state (its meta, or one bucket of records).
const MAX_STATE_VALUE_BYTES: usize = 16 * 1024 * 1024;

const NOT_AVAILABLE: &str = "Sync is not available in this version of Sonolect.";
#[cfg(target_os = "linux")]
const KEYCHAIN_UNAVAILABLE: &str = "Sync is unavailable on this system: it keeps its key in a keychain (Secret Service, such as GNOME Keyring or KWallet), and none is running.";
#[cfg(not(target_os = "linux"))]
const KEYCHAIN_UNAVAILABLE: &str =
    "Sync is unavailable on this system: the keychain could not be opened.";
const KEYCHAIN_FAILED: &str = "The sync key could not be read or saved in the keychain.";
const INVALID_KEY: &str = "This is not a valid sync key.";
const KEY_EXISTS: &str = "Sync is already on with another key. Turn it off first.";
const STATE_FAILED: &str = "The sync state could not be saved.";
const INTERRUPTED: &str = "Sync was interrupted.";

// ── Server URL ─────────────────────────────────────────────────────────

/// Why a configured URL is refused: the reasons of sync-core's
/// `checkSyncServerUrl`, which this check mirrors.
#[derive(Debug, PartialEq, Eq)]
enum UrlProblem {
    Missing,
    Invalid,
    Insecure,
}

/// Checks a sync server URL: `scheme://host[:port][/path]` with no user
/// info, query or fragment; https, or plain http to this machine when
/// `allow_local_http` (a debug build). Returns it without a trailing slash.
fn check_server_url(raw: Option<&str>, allow_local_http: bool) -> Result<String, UrlProblem> {
    let value = raw.unwrap_or_default().trim();
    if value.is_empty() {
        return Err(UrlProblem::Missing);
    }
    let (scheme, rest) = value.split_once("://").ok_or(UrlProblem::Invalid)?;
    let scheme = scheme.to_ascii_lowercase();
    if scheme != "https" && scheme != "http" {
        return Err(UrlProblem::Invalid);
    }
    let (authority, path) = rest.find('/').map_or((rest, ""), |at| rest.split_at(at));
    let (host, port) = if let Some(inner) = authority.strip_prefix('[') {
        let (address, after) = inner.split_once(']').ok_or(UrlProblem::Invalid)?;
        if address.is_empty()
            || !address
                .bytes()
                .all(|b| b.is_ascii_hexdigit() || b == b':' || b == b'.')
        {
            return Err(UrlProblem::Invalid);
        }
        let port = match after {
            "" => None,
            after => Some(after.strip_prefix(':').ok_or(UrlProblem::Invalid)?),
        };
        (format!("[{}]", address.to_ascii_lowercase()), port)
    } else {
        let (host, port) = match authority.rsplit_once(':') {
            Some((host, port)) => (host, Some(port)),
            None => (authority, None),
        };
        if host.is_empty()
            || !host
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')
            || host.starts_with('.')
            || host.ends_with('.')
            || host.contains("..")
        {
            return Err(UrlProblem::Invalid);
        }
        (host.to_ascii_lowercase(), port)
    };
    let port = match port {
        None => String::new(),
        Some(port) => {
            if port.is_empty() || port.len() > 5 || !port.bytes().all(|b| b.is_ascii_digit()) {
                return Err(UrlProblem::Invalid);
            }
            match port.parse::<u32>() {
                Ok(number) if (1..=65_535).contains(&number) => format!(":{port}"),
                _ => return Err(UrlProblem::Invalid),
            }
        }
    };
    if !path
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || b"._~!$&'()*+,;=:@%/-".contains(&b))
    {
        return Err(UrlProblem::Invalid);
    }
    if scheme == "http" && !(allow_local_http && LOCAL_HTTP_HOSTS.contains(&host.as_str())) {
        return Err(UrlProblem::Insecure);
    }
    Ok(format!(
        "{scheme}://{host}{port}{}",
        path.trim_end_matches('/')
    ))
}

/// The build's sync server, when it names a usable one.
fn base_url() -> Option<String> {
    check_server_url(BUILD_URL, cfg!(debug_assertions)).ok()
}

/// Whether sync can be offered, and which server it talks to.
#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncConfig {
    available: bool,
    /// The server's host (and port), for the settings screen.
    #[serde(skip_serializing_if = "Option::is_none")]
    server: Option<String>,
}

fn config_for(raw: Option<&str>, allow_local_http: bool) -> SyncConfig {
    match check_server_url(raw, allow_local_http) {
        Ok(url) => {
            let after_scheme = url.split_once("://").map_or("", |(_, rest)| rest);
            SyncConfig {
                available: true,
                server: Some(
                    after_scheme
                        .split('/')
                        .next()
                        .unwrap_or_default()
                        .to_owned(),
                ),
            }
        }
        Err(_) => SyncConfig {
            available: false,
            server: None,
        },
    }
}

#[tauri::command]
pub fn sync_config() -> SyncConfig {
    config_for(BUILD_URL, cfg!(debug_assertions))
}

/// Runs keychain and file work off the main thread.
async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|_| INTERRUPTED.to_string())?
}

// ── Root key in the OS keychain ────────────────────────────────────────

fn keychain() -> Result<keyring::Entry, String> {
    super::keychain::entry(KEYCHAIN_PART, KEYCHAIN_ACCOUNT).map_err(keychain_error)
}

fn keychain_error(error: keyring::Error) -> String {
    match error {
        keyring::Error::PlatformFailure(_) | keyring::Error::NoStorageAccess(_) => {
            KEYCHAIN_UNAVAILABLE
        }
        _ => KEYCHAIN_FAILED,
    }
    .into()
}

/// A root key as the webview passes it: 32 bytes as unpadded base64url.
fn checked_root(key: &str) -> Result<String, String> {
    let key = key.trim();
    match URL_SAFE_NO_PAD.decode(key) {
        Ok(bytes) if bytes.len() == 32 => Ok(key.to_owned()),
        _ => Err(INVALID_KEY.into()),
    }
}

/// The saved root key. A damaged entry counts as none, so it can be replaced.
fn read_root(entry: &keyring::Entry) -> Result<Option<String>, String> {
    match entry.get_password() {
        Ok(saved) => Ok(checked_root(&saved).ok()),
        Err(keyring::Error::NoEntry | keyring::Error::BadEncoding(_)) => Ok(None),
        Err(error) => Err(keychain_error(error)),
    }
}

/// The file that says sync is on with the key in the keychain, and for which
/// vault. It is written once the key is saved and removed before the key is
/// forgotten. Without it a key still in the keychain is a leftover (the
/// keychain could not delete it): nothing reads it, and a new key replaces
/// it, so sync never comes back on by itself. It also keeps the keychain
/// untouched at launch on a device where sync was never turned on, and
/// `sync_request` sends nothing without it, nor for another vault.
fn key_marker(sync: &Path) -> PathBuf {
    sync.join("key-saved")
}

fn key_in_use(sync: &Path) -> bool {
    key_marker(sync).is_file()
}

/// The vault the marker names: None without a marker, Some(None) for the
/// empty marker of an earlier version (filled in by `sync_key_load`).
fn marked_vault(sync: &Path) -> Option<Option<String>> {
    let text = fs::read_to_string(key_marker(sync)).ok()?;
    let vault = text.trim();
    Some(is_vault_id(vault).then(|| vault.to_owned()))
}

fn mark_key_saved(sync: &Path, vault: &str) -> Result<(), String> {
    let _files = files_lock();
    super::local_history::create_private_dir(sync).map_err(io_failed)?;
    write_atomically(&key_marker(sync), vault.as_bytes())
}

fn unmark_key(sync: &Path) -> Result<(), String> {
    let _files = files_lock();
    match fs::remove_file(key_marker(sync)) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(io_failed(error)),
    }
}

/// HMAC-SHA256 (RFC 2104) of the parts of `message`, joined.
fn hmac_sha256(key: &[u8], message: &[&[u8]]) -> [u8; 32] {
    let mut block = [0u8; 64];
    if key.len() > block.len() {
        block[..32].copy_from_slice(&Sha256::digest(key));
    } else {
        block[..key.len()].copy_from_slice(key);
    }
    let mut inner = Sha256::new();
    inner.update(block.map(|byte| byte ^ 0x36));
    for part in message {
        inner.update(part);
    }
    let inner = inner.finalize();
    let mut outer = Sha256::new();
    outer.update(block.map(|byte| byte ^ 0x5c));
    outer.update(inner);
    outer.finalize().into()
}

/// The vault id of a root key, as sync-core's `deriveVaultKeys` derives it:
/// 16 bytes of HKDF-SHA256 (RFC 5869) with the protocol as salt and
/// "vault-id" as info, in unpadded base64url. Only that id and the vault's
/// token ever reach the server; this module never derives the token.
fn vault_id_of(key: &str) -> Result<String, String> {
    let root = URL_SAFE_NO_PAD
        .decode(key.trim())
        .map_err(|_| INVALID_KEY.to_string())?;
    let prk = hmac_sha256(PROTOCOL.as_bytes(), &[&root]);
    let okm = hmac_sha256(&prk, &[b"vault-id", &[1]]);
    Ok(URL_SAFE_NO_PAD.encode(&okm[..16]))
}

/// The root key sync uses, if sync is on here.
fn saved_root(entry: &keyring::Entry, sync: &Path) -> Result<Option<String>, String> {
    if !key_in_use(sync) {
        return Ok(None);
    }
    read_root(entry)
}

/// Saves the key in the keychain. On Windows it stays on this computer: the
/// keychain crate saves every credential to roam with a roaming profile.
fn save_root(entry: &keyring::Entry, key: &str) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let saved = local_credential::save(entry, key);
    #[cfg(not(target_os = "windows"))]
    let saved = entry.set_password(key);
    saved.map_err(keychain_error)
}

/// Saves the root of a vault this device creates; never replaces the key
/// sync uses (a leftover one, yes).
fn create_root(entry: &keyring::Entry, sync: &Path, key: &str) -> Result<(), String> {
    let key = checked_root(key)?;
    match saved_root(entry, sync)? {
        Some(saved) if saved == key => {}
        Some(_) => return Err(KEY_EXISTS.into()),
        None => save_root(entry, &key)?,
    }
    mark_key_saved(sync, &vault_id_of(&key)?)
}

/// Saves the root read from a pairing code: joining replaces the saved key.
fn import_root(entry: &keyring::Entry, sync: &Path, key: &str) -> Result<(), String> {
    let key = checked_root(key)?;
    save_root(entry, &key)?;
    mark_key_saved(sync, &vault_id_of(&key)?)
}

/// Turns sync off here first (the marker), then deletes the key. Should the
/// keychain fail, sync stays off all the same, and the error says why.
fn forget_root(entry: &keyring::Entry, sync: &Path) -> Result<(), String> {
    let unmarked = unmark_key(sync);
    let deleted = match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(error) => Err(keychain_error(error)),
    };
    unmarked.and(deleted)
}

/// The saved root key; names its vault in a marker an earlier version left empty.
fn load_root(entry: &keyring::Entry, sync: &Path) -> Result<Option<String>, String> {
    let root = saved_root(entry, sync)?;
    if let Some(root) = &root {
        if marked_vault(sync) == Some(None) {
            mark_key_saved(sync, &vault_id_of(root)?)?;
        }
    }
    Ok(root)
}

/// Writes the sync key as keyring's Windows store does (a generic credential,
/// the password as UTF-16), but with `CRED_PERSIST_LOCAL_MACHINE`: keyring
/// always asks for `CRED_PERSIST_ENTERPRISE`, which Windows copies to every
/// computer a roaming profile signs in to. keyring still reads and deletes it.
#[cfg(target_os = "windows")]
pub(super) mod local_credential {
    use windows_sys::Win32::{
        Foundation::FILETIME,
        Security::Credentials::{
            CredWriteW, CREDENTIALW, CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC,
        },
    };

    fn wide(text: &str) -> Vec<u16> {
        text.encode_utf16().chain(Some(0)).collect()
    }

    pub(crate) fn save(entry: &keyring::Entry, password: &str) -> keyring::Result<()> {
        let Some(credential) = entry
            .get_credential()
            .downcast_ref::<keyring::windows::WinCredential>()
        else {
            return entry.set_password(password);
        };
        let mut username = wide(&credential.username);
        let mut target_name = wide(&credential.target_name);
        let mut target_alias = wide(&credential.target_alias);
        let mut comment = wide(&credential.comment);
        let mut blob: Vec<u8> = password.encode_utf16().flat_map(u16::to_le_bytes).collect();
        let written = CREDENTIALW {
            Flags: 0,
            Type: CRED_TYPE_GENERIC,
            TargetName: target_name.as_mut_ptr(),
            Comment: comment.as_mut_ptr(),
            LastWritten: FILETIME {
                dwLowDateTime: 0,
                dwHighDateTime: 0,
            },
            CredentialBlobSize: blob.len() as u32,
            CredentialBlob: blob.as_mut_ptr(),
            Persist: CRED_PERSIST_LOCAL_MACHINE,
            AttributeCount: 0,
            Attributes: std::ptr::null_mut(),
            TargetAlias: target_alias.as_mut_ptr(),
            UserName: username.as_mut_ptr(),
        };
        // SAFETY: every pointer refers to a live, NUL-terminated buffer (the
        // blob to `blob.len()` bytes) that outlives the call.
        let saved = unsafe { CredWriteW(&written, 0) } != 0;
        let error = std::io::Error::last_os_error();
        blob.fill(0);
        if saved {
            Ok(())
        } else {
            Err(keyring::Error::PlatformFailure(Box::new(error)))
        }
    }

    #[cfg(test)]
    mod tests {
        use windows_sys::Win32::Security::Credentials::{
            CredFree, CredReadW, CREDENTIALW, CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC,
        };

        #[test]
        fn the_sync_key_stays_on_this_computer() {
            let entry = keyring::Entry::new("com.sonolect.local.sync.test", "vault-root").unwrap();
            super::save(&entry, "a-key-for-this-test").unwrap();
            assert_eq!(entry.get_password().unwrap(), "a-key-for-this-test");
            let target = super::wide("vault-root.com.sonolect.local.sync.test");
            let mut read: *mut CREDENTIALW = std::ptr::null_mut();
            // SAFETY: CredReadW allocates `read`, freed by CredFree below.
            let persist = unsafe {
                assert_ne!(
                    CredReadW(target.as_ptr(), CRED_TYPE_GENERIC, 0, &mut read),
                    0
                );
                let persist = (*read).Persist;
                CredFree(read.cast());
                persist
            };
            entry.delete_credential().unwrap();
            assert_eq!(persist, CRED_PERSIST_LOCAL_MACHINE);
        }
    }
}

/// Whether sync is on here with a key in the keychain.
#[tauri::command]
pub async fn sync_key_status(app: tauri::AppHandle) -> Result<bool, String> {
    let Some(sync) = folder(&app) else {
        return Ok(false);
    };
    blocking(move || {
        if !key_in_use(&sync) {
            return Ok(false);
        }
        saved_root(&keychain()?, &sync).map(|root| root.is_some())
    })
    .await
}

/// Saves the root key of a new vault (generated in the webview).
#[tauri::command]
pub async fn sync_key_create(app: tauri::AppHandle, key: String) -> Result<(), String> {
    let sync = require_folder(&app)?;
    blocking(move || create_root(&keychain()?, &sync, &key)).await
}

/// Saves the root key read from another device's pairing code.
#[tauri::command]
pub async fn sync_key_import(app: tauri::AppHandle, key: String) -> Result<(), String> {
    let sync = require_folder(&app)?;
    blocking(move || import_root(&keychain()?, &sync, &key)).await
}

/// The saved root key, for the webview's engine to derive the vault keys
/// (and to show the pairing code on request). It never leaves this device.
/// None while sync is off, without asking the keychain.
#[tauri::command]
pub async fn sync_key_load(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let sync = require_folder(&app)?;
    blocking(move || {
        if !key_in_use(&sync) {
            return Ok(None);
        }
        load_root(&keychain()?, &sync)
    })
    .await
}

#[tauri::command]
pub async fn sync_key_forget(app: tauri::AppHandle) -> Result<(), String> {
    let Some(sync) = folder(&app) else {
        return Ok(());
    };
    blocking(move || forget_root(&keychain()?, &sync)).await
}

// ── Sync state on disk ─────────────────────────────────────────────────

/// One HLC (hybrid logical clock) value, as sync-core's `Hlc`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Hlc {
    pub t: u64,
    pub c: u64,
    pub d: String,
}

const MAX_SAFE_INTEGER: u64 = (1 << 53) - 1;

impl Hlc {
    /// The rules of sync-core's `isHlc`.
    pub fn is_valid(&self) -> bool {
        self.t <= MAX_SAFE_INTEGER && self.c <= MAX_SAFE_INTEGER && is_device_id(&self.d)
    }

    /// The order of sync-core's `compareHlc`.
    pub fn order(&self, other: &Hlc) -> Ordering {
        (self.t, self.c, self.d.as_bytes()).cmp(&(other.t, other.c, other.d.as_bytes()))
    }
}

fn is_device_id(id: &str) -> bool {
    (1..=64).contains(&id.len())
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

/// Serializes the writes to the state and delete files.
static FILES: Mutex<()> = Mutex::new(());

fn files_lock() -> MutexGuard<'static, ()> {
    FILES
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// The sync folder in the app's data folder, when this build syncs. It holds
/// `key-saved` (sync is on with the key in the keychain), `state/` (the
/// engine's state) and `deletes.json` (deletes made on this device, until
/// the engine has them).
pub(super) fn folder(app: &tauri::AppHandle) -> Option<PathBuf> {
    base_url()?;
    app.path()
        .app_local_data_dir()
        .ok()
        .map(|directory| directory.join("sync"))
}

fn require_folder(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    folder(app).ok_or_else(|| NOT_AVAILABLE.into())
}

/// The file for one key of the engine's state: "meta", or "r.<c>", one
/// bucket per first character of a record id. The character is written in
/// hex, so that "r.a" and "r.A" stay two files where names ignore case.
fn state_file(key: &str) -> Option<String> {
    if key == "meta" {
        return Some("meta.json".into());
    }
    let bucket = key.strip_prefix("r.")?.as_bytes();
    match bucket {
        [c] if c.is_ascii_alphanumeric() || *c == b'-' || *c == b'_' => {
            Some(format!("r-{c:02x}.json"))
        }
        _ => None,
    }
}

fn state_key(file: &str) -> Option<String> {
    if file == "meta.json" {
        return Some("meta".into());
    }
    let hex = file.strip_prefix("r-")?.strip_suffix(".json")?;
    let byte = u8::from_str_radix(hex, 16).ok()?;
    let key = format!("r.{}", char::from(byte));
    (state_file(&key).as_deref() == Some(file)).then_some(key)
}

fn io_failed(_: std::io::Error) -> String {
    STATE_FAILED.into()
}

/// Writes a file whole or not at all: a crash leaves the old version.
fn write_atomically(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let mut temp = path.as_os_str().to_owned();
    temp.push(".tmp");
    super::local_history::replace_file(&PathBuf::from(temp), path, bytes).map_err(io_failed)
}

fn load_state(sync: &Path) -> Result<BTreeMap<String, String>, String> {
    let mut state = BTreeMap::new();
    let entries = match fs::read_dir(sync.join("state")) {
        Ok(entries) => entries,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(state),
        Err(error) => return Err(io_failed(error)),
    };
    for entry in entries {
        let path = entry.map_err(io_failed)?.path();
        let Some(key) = path
            .file_name()
            .and_then(|name| name.to_str())
            .and_then(state_key)
        else {
            continue;
        };
        // A piece that cannot be read is left out: the engine repairs it.
        if let Ok(value) = fs::read_to_string(&path) {
            state.insert(key, value);
        }
    }
    Ok(state)
}

fn save_state(
    sync: &Path,
    set: &BTreeMap<String, String>,
    remove: &[String],
) -> Result<(), String> {
    let mut writes = Vec::with_capacity(set.len());
    for (key, value) in set {
        let file = state_file(key).ok_or(STATE_FAILED)?;
        if value.len() > MAX_STATE_VALUE_BYTES {
            return Err(STATE_FAILED.into());
        }
        writes.push((file, value));
    }
    let removes = remove
        .iter()
        .map(|key| state_file(key).ok_or(STATE_FAILED))
        .collect::<Result<Vec<_>, _>>()?;
    let directory = sync.join("state");
    super::local_history::create_private_dir(&directory).map_err(io_failed)?;
    // The records first and the meta last, as sync-core's key-value store
    // does: a save cut short leaves the cursor where it was.
    let (meta, buckets): (Vec<_>, Vec<_>) = writes
        .into_iter()
        .partition(|(file, _)| file == "meta.json");
    for (file, value) in buckets {
        write_atomically(&directory.join(file), value.as_bytes())?;
    }
    for file in removes {
        match fs::remove_file(directory.join(file)) {
            Ok(()) => {}
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(io_failed(error)),
        }
    }
    for (file, value) in meta {
        write_atomically(&directory.join(file), value.as_bytes())?;
    }
    Ok(())
}

/// Deletes to keep while the engine's state is forgotten and the server copy
/// stays: those the engine had not uploaded yet, read from its state.
#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KeptDeletes {
    /// The vault the state belonged to, when the webview knows it.
    #[serde(default)]
    vault: Option<String>,
    #[serde(default)]
    deletes: Vec<PendingDelete>,
}

/// Forgets the engine's state. Without `keep` the deletes waiting for it go
/// too (the server copy was deleted, or every local data). With `keep`, they
/// stay, together with the deletes the engine had not uploaded, tagged with
/// their vault: only an engine for that vault takes them, so a later rejoin
/// still sends them. The key and its marker are `sync_key_forget`'s.
fn clear_state(sync: &Path, keep: Option<&KeptDeletes>) -> Result<(), String> {
    let kept = match keep {
        None => BTreeMap::new(),
        Some(keep) => {
            let vault = keep.vault.as_deref().filter(|vault| is_vault_id(vault));
            let mut deletes = read_deletes(sync);
            for entry in deletes.values_mut() {
                if entry.vault.is_none() {
                    entry.vault = vault.map(str::to_owned);
                }
            }
            for delete in &keep.deletes {
                if !is_note_id(&delete.id) {
                    continue;
                }
                let mut entry = DeleteEntry::from(delete);
                entry.vault = entry
                    .vault
                    .filter(|vault| is_vault_id(vault))
                    .or_else(|| vault.map(str::to_owned));
                deletes.insert(delete.id.clone(), entry);
            }
            deletes
        }
    };
    match fs::remove_dir_all(sync.join("state")) {
        Ok(()) => {}
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
        Err(error) => return Err(io_failed(error)),
    }
    write_deletes(sync, &kept)
}

/// The engine's saved state: every key and its text.
#[tauri::command]
pub async fn sync_state_load(app: tauri::AppHandle) -> Result<BTreeMap<String, String>, String> {
    let Some(sync) = folder(&app) else {
        return Ok(BTreeMap::new());
    };
    blocking(move || {
        let _files = files_lock();
        load_state(&sync)
    })
    .await
}

/// Saves what changed in the engine's state, in one call per engine save.
#[tauri::command]
pub async fn sync_state_save(
    app: tauri::AppHandle,
    set: BTreeMap<String, String>,
    remove: Vec<String>,
) -> Result<(), String> {
    let sync = require_folder(&app)?;
    blocking(move || {
        let _files = files_lock();
        save_state(&sync, &set, &remove)
    })
    .await
}

/// Forgets the sync state (sync turned off, or every local data deleted).
/// Local notes stay. The deletes waiting for the engine go too, unless
/// `keep` says to keep them (see `clear_state`).
#[tauri::command]
pub async fn sync_state_clear(
    app: tauri::AppHandle,
    keep: Option<KeptDeletes>,
) -> Result<(), String> {
    let Some(sync) = folder(&app) else {
        return Ok(());
    };
    blocking(move || {
        let _files = files_lock();
        clear_state(&sync, keep.as_ref())
    })
    .await
}

// ── Local stamps and deletes ───────────────────────────────────────────

/// What a local change needs from the engine's saved meta.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MetaClock {
    device_id: String,
    clock: Hlc,
}

/// Sync is on once the engine has saved its state, until it is forgotten.
pub(super) fn is_on(sync: &Path) -> bool {
    sync.join("state").join("meta.json").is_file()
}

fn read_meta(sync: &Path) -> Option<MetaClock> {
    let text = fs::read_to_string(sync.join("state").join("meta.json")).ok()?;
    let meta: MetaClock = serde_json::from_str(&text).ok()?;
    (is_device_id(&meta.device_id) && meta.clock.is_valid()).then_some(meta)
}

/// The engine's `stamp`: a time later than `previous` (the note's current
/// HLC) and than the latest time the engine saved, with this device's id.
fn next_stamp(meta: &MetaClock, now_ms: u64, previous: Option<&Hlc>) -> Hlc {
    let latest = &meta.clock;
    let t = now_ms.max(latest.t);
    let mut next = Hlc {
        t,
        c: if t == latest.t { latest.c + 1 } else { 0 },
        d: meta.device_id.clone(),
    };
    if let Some(previous) = previous.filter(|previous| previous.is_valid()) {
        if next.order(previous) != Ordering::Greater {
            next = Hlc {
                t: previous.t,
                c: previous.c + 1,
                d: meta.device_id.clone(),
            };
        }
    }
    next
}

pub(super) fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|time| time.as_millis() as u64)
        .unwrap_or_default()
}

/// The HLC to store with a note changed on this device, so the change reaches
/// the other devices and wins over the version it replaces. None while sync
/// is off: the engine then dates the note by its own times when it starts.
pub(super) fn local_stamp(sync: &Path, previous: Option<&Hlc>, now_ms: u64) -> Option<Hlc> {
    read_meta(sync).map(|meta| next_stamp(&meta, now_ms, previous))
}

/// The version of a note the engine last synced (sync-core's `LocalDelete.synced`).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct SyncedVersion {
    pub hlc: Hlc,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fp: Option<String>,
}

/// A note the user deleted, kept until the engine has recorded the delete
/// (sync-core's `LocalDelete`, with the vault it belongs to).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingDelete {
    pub id: String,
    /// The note's version when it was deleted.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hlc: Option<Hlc>,
    /// Stamped when the user deleted it, so an edit made elsewhere after the
    /// delete still wins however late the engine gets it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub deleted_at: Option<Hlc>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub synced: Option<SyncedVersion>,
    /// Kept when sync was turned off: only an engine for this vault takes it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub vault: Option<String>,
}

/// One delete in deletes.json, by note id.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DeleteEntry {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    hlc: Option<Hlc>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    deleted_at: Option<Hlc>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    synced: Option<SyncedVersion>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    vault: Option<String>,
}

impl From<&PendingDelete> for DeleteEntry {
    fn from(delete: &PendingDelete) -> Self {
        Self {
            hlc: delete.hlc.clone(),
            deleted_at: delete.deleted_at.clone(),
            synced: delete.synced.clone(),
            vault: delete.vault.clone(),
        }
    }
}

/// An entry of deletes.json, as this version writes it or as earlier ones
/// did (the note's HLC alone).
#[derive(Deserialize)]
#[serde(untagged)]
enum StoredDelete {
    Earlier(Option<Hlc>),
    Entry(DeleteEntry),
}

fn is_note_id(id: &str) -> bool {
    is_device_id(id)
}

fn read_deletes(sync: &Path) -> BTreeMap<String, DeleteEntry> {
    let stored: BTreeMap<String, StoredDelete> = fs::read(sync.join("deletes.json"))
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default();
    stored
        .into_iter()
        .map(|(id, stored)| {
            let entry = match stored {
                StoredDelete::Earlier(hlc) => DeleteEntry {
                    hlc,
                    ..DeleteEntry::default()
                },
                StoredDelete::Entry(entry) => entry,
            };
            (id, entry)
        })
        .collect()
}

fn write_deletes(sync: &Path, deletes: &BTreeMap<String, DeleteEntry>) -> Result<(), String> {
    let path = sync.join("deletes.json");
    if deletes.is_empty() {
        return match fs::remove_file(path) {
            Ok(()) => Ok(()),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(error) => Err(io_failed(error)),
        };
    }
    write_atomically(
        &path,
        &serde_json::to_vec(deletes).map_err(|_| STATE_FAILED.to_string())?,
    )
}

/// Records a delete the user made while sync is on, so it reaches the other
/// devices even if the engine is not running now. Retention never calls it.
/// The delete is stamped now, as the engine would stamp it, so it keeps the
/// moment it was made however late the engine records it.
pub(super) fn record_delete(
    sync: &Path,
    id: &str,
    hlc: Option<Hlc>,
    now_ms: u64,
) -> Result<(), String> {
    let deleted_at = local_stamp(sync, hlc.as_ref(), now_ms);
    record_delete_at(sync, id, hlc, deleted_at)
}

/// The same with the moment it was made, for a recording in the trash that
/// remembers it.
pub(super) fn record_delete_at(
    sync: &Path,
    id: &str,
    hlc: Option<Hlc>,
    deleted_at: Option<Hlc>,
) -> Result<(), String> {
    let _files = files_lock();
    if !is_on(sync) {
        return Ok(());
    }
    let mut deletes = read_deletes(sync);
    deletes.insert(
        id.to_owned(),
        DeleteEntry {
            hlc,
            deleted_at,
            ..DeleteEntry::default()
        },
    );
    write_deletes(sync, &deletes)
}

/// Takes a delete back that the engine has not recorded yet: the user
/// restored the note. One that it has recorded gives way to the restored
/// note, which carries a later version.
pub(super) fn take_back_delete(sync: &Path, id: &str) -> Result<(), String> {
    let _files = files_lock();
    let mut deletes = read_deletes(sync);
    if deletes.remove(id).is_none() {
        return Ok(());
    }
    write_deletes(sync, &deletes)
}

fn take_deletes(sync: &Path) -> Vec<PendingDelete> {
    read_deletes(sync)
        .into_iter()
        .map(|(id, entry)| PendingDelete {
            id,
            hlc: entry.hlc,
            deleted_at: entry.deleted_at,
            synced: entry.synced,
            vault: entry.vault,
        })
        .collect()
}

/// Forgets the deletes the engine recorded. One made again meanwhile (the
/// note came back through sync and was deleted once more) carries another
/// version and stays.
fn finish_deletes(sync: &Path, done: &[PendingDelete]) -> Result<(), String> {
    let mut deletes = read_deletes(sync);
    for delete in done {
        if deletes.get(&delete.id) == Some(&DeleteEntry::from(delete)) {
            deletes.remove(&delete.id);
        }
    }
    write_deletes(sync, &deletes)
}

/// Deletes made on this device that the engine has not recorded yet.
#[tauri::command]
pub async fn sync_pending_deletes(app: tauri::AppHandle) -> Result<Vec<PendingDelete>, String> {
    let Some(sync) = folder(&app) else {
        return Ok(vec![]);
    };
    blocking(move || {
        let _files = files_lock();
        Ok(take_deletes(&sync))
    })
    .await
}

/// The engine has recorded these deletes (it keeps them until the server has them).
#[tauri::command]
pub async fn sync_pending_deletes_done(
    app: tauri::AppHandle,
    deletes: Vec<PendingDelete>,
) -> Result<(), String> {
    let Some(sync) = folder(&app) else {
        return Ok(());
    };
    blocking(move || {
        let _files = files_lock();
        finish_deletes(&sync, &deletes)
    })
    .await
}

// ── Requests to the sync server ────────────────────────────────────────

/// Why a request got no answer from the server.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum RequestErrorKind {
    /// The build has no sync server.
    Unavailable,
    /// Not one of the vault requests this module carries.
    Invalid,
    /// The request is over the server's size limit.
    TooLarge,
    /// No answer: offline, DNS, TLS or the timeout.
    Network,
    /// The answer was over the size limit.
    ResponseTooLarge,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct RequestError {
    kind: RequestErrorKind,
    message: &'static str,
}

impl RequestError {
    fn new(kind: RequestErrorKind) -> Self {
        let message = match kind {
            RequestErrorKind::Unavailable => NOT_AVAILABLE,
            RequestErrorKind::Invalid => "Invalid sync request.",
            RequestErrorKind::TooLarge => "The sync request is too large.",
            RequestErrorKind::Network => "The sync server could not be reached.",
            RequestErrorKind::ResponseTooLarge => "The sync server's answer is too large.",
        };
        Self { kind, message }
    }
}

/// The server's answer, whatever its status: the engine reads it.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncResponse {
    status: u16,
    body: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    retry_after: Option<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Route {
    CreateVault,
    Changes,
    Records,
    DeleteVault,
}

fn is_vault_id(id: &str) -> bool {
    id.len() == 22
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

/// The digits of a non-negative safe integer, without a sign or spaces.
fn count(text: &str, max: u64) -> Option<u64> {
    if text.is_empty() || text.len() > 16 || !text.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    text.parse::<u64>().ok().filter(|value| *value <= max)
}

/// The only requests the sync engine makes (sync-core's `SYNC_PATHS`).
fn route(method: &str, path: &str) -> Option<Route> {
    let (path, query) = match path.split_once('?') {
        Some((path, query)) => (path, Some(query)),
        None => (path, None),
    };
    if path == "/v1/vaults" {
        return (method == "POST" && query.is_none()).then_some(Route::CreateVault);
    }
    let rest = path.strip_prefix("/v1/vaults/")?;
    let (vault, action) = match rest.split_once('/') {
        Some((vault, action)) => (vault, Some(action)),
        None => (rest, None),
    };
    if !is_vault_id(vault) {
        return None;
    }
    match (method, action, query) {
        ("DELETE", None, None) => Some(Route::DeleteVault),
        ("POST", Some("records"), None) => Some(Route::Records),
        ("GET", Some("changes"), Some(query)) => {
            let (since, limit) = query.strip_prefix("since=")?.split_once("&limit=")?;
            count(since, MAX_SAFE_INTEGER)?;
            let limit = count(limit, 200)?;
            (limit >= 1).then_some(Route::Changes)
        }
        _ => None,
    }
}

/// Checks a request before anything is sent.
fn check_request(
    method: &str,
    path: &str,
    body: Option<&str>,
    bearer: Option<&str>,
) -> Result<Route, RequestError> {
    let invalid = || RequestError::new(RequestErrorKind::Invalid);
    let route = route(method, path).ok_or_else(invalid)?;
    let wants_body = matches!(route, Route::CreateVault | Route::Records);
    if wants_body != body.is_some() {
        return Err(invalid());
    }
    if body.is_some_and(|body| body.len() > MAX_REQUEST_BYTES) {
        return Err(RequestError::new(RequestErrorKind::TooLarge));
    }
    match (route, bearer) {
        // Creating a vault proves nothing yet: it sends the verifier, never the token.
        (Route::CreateVault, None) => Ok(route),
        (Route::CreateVault, Some(_)) => Err(invalid()),
        (_, Some(token))
            if token.len() == 43
                && token
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_') =>
        {
            Ok(route)
        }
        _ => Err(invalid()),
    }
}

fn http() -> Result<&'static reqwest::blocking::Client, RequestError> {
    static CLIENT: OnceLock<reqwest::blocking::Client> = OnceLock::new();
    if let Some(client) = CLIENT.get() {
        return Ok(client);
    }
    let client = super::online::http_client(REQUEST_TIMEOUT)
        .map_err(|_| RequestError::new(RequestErrorKind::Network))?;
    Ok(CLIENT.get_or_init(|| client))
}

/// The deadline of a request whose body has `bytes` bytes.
fn request_timeout(bytes: usize) -> Duration {
    REQUEST_TIMEOUT + Duration::from_secs((bytes as u64).div_ceil(UPLOAD_BYTES_PER_SECOND))
}

fn build_request(
    client: &reqwest::blocking::Client,
    base: &str,
    method: &str,
    path: &str,
    body: Option<String>,
    bearer: Option<&str>,
) -> Result<reqwest::blocking::RequestBuilder, RequestError> {
    let url = format!("{base}{path}");
    let mut request = match method {
        "GET" => client.get(url),
        "POST" => client.post(url),
        "DELETE" => client.delete(url),
        _ => return Err(RequestError::new(RequestErrorKind::Invalid)),
    }
    .header(reqwest::header::ACCEPT, "application/json");
    if let Some(token) = bearer {
        request = request.bearer_auth(token);
    }
    if let Some(body) = body {
        request = request
            .timeout(request_timeout(body.len()))
            .header(reqwest::header::CONTENT_TYPE, "application/json")
            .body(body);
    }
    Ok(request)
}

fn send(
    base: &str,
    method: &str,
    path: &str,
    body: Option<String>,
    bearer: Option<&str>,
) -> Result<SyncResponse, RequestError> {
    let response = build_request(http()?, base, method, path, body, bearer)?
        .send()
        .map_err(|_| RequestError::new(RequestErrorKind::Network))?;
    let status = response.status().as_u16();
    let retry_after = response
        .headers()
        .get(reqwest::header::RETRY_AFTER)
        .and_then(|value| value.to_str().ok())
        .map(str::to_owned);
    let mut bytes = vec![];
    response
        .take(MAX_RESPONSE_BYTES as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| RequestError::new(RequestErrorKind::Network))?;
    if bytes.len() > MAX_RESPONSE_BYTES {
        return Err(RequestError::new(RequestErrorKind::ResponseTooLarge));
    }
    Ok(SyncResponse {
        status,
        body: String::from_utf8_lossy(&bytes).into_owned(),
        retry_after,
    })
}

/// The vault a request is for: in its path, or in the body that creates it.
fn request_vault(route: Route, path: &str, body: Option<&str>) -> Option<String> {
    if route == Route::CreateVault {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Creation {
            vault_id: String,
        }
        return serde_json::from_str::<Creation>(body?)
            .ok()
            .map(|creation| creation.vault_id);
    }
    let vault = path.strip_prefix("/v1/vaults/")?.split(['/', '?']).next()?;
    Some(vault.to_owned())
}

/// Requests go out only while sync is on here (the key marker), and only
/// for the vault of the saved key, so code in the webview cannot use the
/// sync server to send anything elsewhere. A marker from an earlier
/// version names no vault until the key is next loaded.
fn request_allowed(sync: &Path, vault: Option<&str>) -> bool {
    match marked_vault(sync) {
        None => false,
        Some(None) => true,
        Some(Some(marked)) => vault == Some(marked.as_str()),
    }
}

/// Sends one of the sync engine's requests to the build's sync server and
/// returns the answer, whatever its status. `bearer` is the vault's token,
/// sent on every request but the one that creates the vault.
#[tauri::command]
pub async fn sync_request(
    app: tauri::AppHandle,
    method: String,
    path: String,
    body: Option<String>,
    bearer: Option<String>,
) -> Result<SyncResponse, RequestError> {
    let base = base_url().ok_or_else(|| RequestError::new(RequestErrorKind::Unavailable))?;
    let route = check_request(&method, &path, body.as_deref(), bearer.as_deref())?;
    let sync = folder(&app).ok_or_else(|| RequestError::new(RequestErrorKind::Unavailable))?;
    let vault = request_vault(route, &path, body.as_deref());
    tauri::async_runtime::spawn_blocking(move || {
        if !request_allowed(&sync, vault.as_deref()) {
            return Err(RequestError::new(RequestErrorKind::Invalid));
        }
        send(&base, &method, &path, body, bearer.as_deref())
    })
    .await
    .map_err(|_| RequestError::new(RequestErrorKind::Network))?
}

#[cfg(test)]
mod tests {
    use super::*;
    use keyring::{mock::MockCredential, Entry};

    const VAULT: &str = "AAAAAAAAAAAAAAAAAAAAAA";
    const TOKEN: &str = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJ0123456";

    #[test]
    fn server_urls_follow_the_https_rule() {
        assert_eq!(
            check_server_url(Some(" https://Sync.Example.com/ "), false),
            Ok("https://sync.example.com".into())
        );
        assert_eq!(
            check_server_url(Some("HTTPS://sync.example.com:8443/base/path//"), false),
            Ok("https://sync.example.com:8443/base/path".into())
        );
        assert_eq!(
            check_server_url(Some("https://[2001:DB8::1]:443"), false),
            Ok("https://[2001:db8::1]:443".into())
        );
        // A release build accepts only https, even to this machine.
        for url in [
            "http://127.0.0.1:8712",
            "http://localhost",
            "http://example.com",
        ] {
            assert_eq!(
                check_server_url(Some(url), false),
                Err(UrlProblem::Insecure)
            );
        }
        // A debug build may use plain http to this machine, and only there.
        assert_eq!(
            check_server_url(Some("http://127.0.0.1:8712"), true),
            Ok("http://127.0.0.1:8712".into())
        );
        assert_eq!(
            check_server_url(Some("http://LOCALHOST:8712/"), true),
            Ok("http://localhost:8712".into())
        );
        for url in ["http://example.com", "http://10.0.0.2", "http://[::1]:8712"] {
            assert_eq!(check_server_url(Some(url), true), Err(UrlProblem::Insecure));
        }
        assert_eq!(check_server_url(None, true), Err(UrlProblem::Missing));
        assert_eq!(check_server_url(Some("  "), true), Err(UrlProblem::Missing));
        for url in [
            "sync.example.com",
            "ftp://sync.example.com",
            "https://user:secret@sync.example.com",
            "https://sync.example.com?token=1",
            "https://sync.example.com/#fragment",
            "https://sync.example.com/a b",
            "https://sync.example.com:0",
            "https://sync.example.com:65536",
            "https://sync.example.com:",
            "https://sync.example.com:12a",
            "https://.example.com",
            "https://example.com.",
            "https://exa..mple.com",
            "https://",
            "https://[]",
            "https://[::1",
        ] {
            assert_eq!(
                check_server_url(Some(url), true),
                Err(UrlProblem::Invalid),
                "{url}"
            );
        }
    }

    #[test]
    fn the_config_names_the_server_or_hides_sync() {
        assert_eq!(
            config_for(Some("https://sync.example.com:8443/base"), false),
            SyncConfig {
                available: true,
                server: Some("sync.example.com:8443".into())
            }
        );
        let hidden = SyncConfig {
            available: false,
            server: None,
        };
        assert_eq!(config_for(None, true), hidden);
        assert_eq!(config_for(Some("http://127.0.0.1:8712"), false), hidden);
        assert_eq!(
            serde_json::to_value(config_for(None, false)).unwrap(),
            serde_json::json!({ "available": false })
        );
    }

    #[test]
    fn only_vault_requests_are_carried() {
        let changes = format!("/v1/vaults/{VAULT}/changes?since=0&limit=200");
        assert_eq!(route("POST", "/v1/vaults"), Some(Route::CreateVault));
        assert_eq!(route("GET", &changes), Some(Route::Changes));
        assert_eq!(
            route(
                "GET",
                &format!("/v1/vaults/{VAULT}/changes?since=9007199254740991&limit=1")
            ),
            Some(Route::Changes)
        );
        assert_eq!(
            route("POST", &format!("/v1/vaults/{VAULT}/records")),
            Some(Route::Records)
        );
        assert_eq!(
            route("DELETE", &format!("/v1/vaults/{VAULT}")),
            Some(Route::DeleteVault)
        );
        for (method, path) in [
            ("GET", "/v1/vaults".to_string()),
            ("DELETE", "/v1/vaults".to_string()),
            ("POST", "/v1/vaults?x=1".to_string()),
            ("POST", "/v1/vaults/".to_string()),
            ("POST", changes.clone()),
            ("PUT", format!("/v1/vaults/{VAULT}/records")),
            ("GET", format!("/v1/vaults/{VAULT}/records")),
            ("POST", format!("/v1/vaults/{VAULT}/records?since=0")),
            ("POST", format!("/v1/vaults/{VAULT}/records/")),
            ("DELETE", format!("/v1/vaults/{VAULT}/")),
            ("DELETE", format!("/v1/vaults/{VAULT}?force=1")),
            ("GET", format!("/v1/vaults/{VAULT}")),
            ("GET", format!("/v1/vaults/{VAULT}/changes")),
            ("GET", format!("/v1/vaults/{VAULT}/changes?since=0")),
            ("GET", format!("/v1/vaults/{VAULT}/changes?limit=1&since=0")),
            ("GET", format!("/v1/vaults/{VAULT}/changes?since=0&limit=0")),
            (
                "GET",
                format!("/v1/vaults/{VAULT}/changes?since=0&limit=201"),
            ),
            (
                "GET",
                format!("/v1/vaults/{VAULT}/changes?since=-1&limit=1"),
            ),
            (
                "GET",
                format!("/v1/vaults/{VAULT}/changes?since=+1&limit=1"),
            ),
            (
                "GET",
                format!("/v1/vaults/{VAULT}/changes?since=1&limit=1&x=2"),
            ),
            (
                "GET",
                format!("/v1/vaults/{VAULT}/changes?since=1%20&limit=1"),
            ),
            (
                "GET",
                format!("/v1/vaults/{VAULT}/changes?since=9007199254740992&limit=1"),
            ),
            (
                "GET",
                format!("/v1/vaults/{VAULT}/changes/x?since=0&limit=1"),
            ),
            ("DELETE", "/v1/vaults/short".to_string()),
            ("DELETE", "/v1/vaults/AAAAAAAAAAAAAAAAAAAAA.".to_string()),
            ("DELETE", "/v1/vaults/../../../../etc/passwd".to_string()),
            (
                "DELETE",
                "/v1/vaults/%2e%2e%2fAAAAAAAAAAAAAAAAA".to_string(),
            ),
            ("POST", "/v1/vaults/../admin".to_string()),
            ("GET", "/v1/admin/status".to_string()),
            ("GET", "/health".to_string()),
            ("POST", "//evil.example/v1/vaults".to_string()),
            ("POST", "https://evil.example/v1/vaults".to_string()),
            ("POST", "@evil.example/v1/vaults".to_string()),
            ("POST", "".to_string()),
        ] {
            assert_eq!(route(method, &path), None, "{method} {path}");
        }
    }

    #[test]
    fn requests_carry_a_body_and_a_token_only_where_due() {
        let records = format!("/v1/vaults/{VAULT}/records");
        let changes = format!("/v1/vaults/{VAULT}/changes?since=0&limit=200");
        let delete = format!("/v1/vaults/{VAULT}");
        let invalid = Err(RequestError::new(RequestErrorKind::Invalid));
        assert_eq!(
            check_request("POST", "/v1/vaults", Some("{}"), None),
            Ok(Route::CreateVault)
        );
        // The token never goes with the request that creates the vault.
        assert_eq!(
            check_request("POST", "/v1/vaults", Some("{}"), Some(TOKEN)),
            invalid
        );
        assert_eq!(check_request("POST", "/v1/vaults", None, None), invalid);
        assert_eq!(
            check_request("POST", &records, Some("{}"), Some(TOKEN)),
            Ok(Route::Records)
        );
        assert_eq!(check_request("POST", &records, Some("{}"), None), invalid);
        assert_eq!(check_request("POST", &records, None, Some(TOKEN)), invalid);
        assert_eq!(
            check_request("GET", &changes, None, Some(TOKEN)),
            Ok(Route::Changes)
        );
        assert_eq!(
            check_request("GET", &changes, Some(""), Some(TOKEN)),
            invalid
        );
        assert_eq!(
            check_request("DELETE", &delete, None, Some(TOKEN)),
            Ok(Route::DeleteVault)
        );
        for token in ["", "short", &TOKEN.replace('a', "+"), &format!("{TOKEN}A")] {
            assert_eq!(check_request("DELETE", &delete, None, Some(token)), invalid);
        }
        let large = "x".repeat(MAX_REQUEST_BYTES + 1);
        assert_eq!(
            check_request("POST", &records, Some(&large), Some(TOKEN)),
            Err(RequestError::new(RequestErrorKind::TooLarge))
        );
        let full = "x".repeat(MAX_REQUEST_BYTES);
        assert_eq!(
            check_request("POST", &records, Some(&full), Some(TOKEN)),
            Ok(Route::Records)
        );
    }

    #[test]
    fn a_full_page_of_changes_fits_in_the_answer_read() {
        // The largest page the server sends (sync-core's SYNC_LIMITS): 200
        // records holding 4 MiB of ciphertext as base64url, with the widest
        // numbers.
        const MAX_PAGE_BYTES: usize = 4 * 1024 * 1024;
        const MAX_PAGE_RECORDS: usize = 200;
        let share = MAX_PAGE_BYTES / MAX_PAGE_RECORDS;
        let records: Vec<_> = (0..MAX_PAGE_RECORDS)
            .map(|index| {
                serde_json::json!({
                    "rid": format!("{:A>24}", index),
                    "rev": MAX_SAFE_INTEGER,
                    "seq": MAX_SAFE_INTEGER,
                    "deleted": false,
                    "ct": URL_SAFE_NO_PAD.encode(vec![index as u8; share]),
                })
            })
            .collect();
        let page = serde_json::json!({
            "records": records,
            "next": MAX_SAFE_INTEGER,
            "hasMore": true,
            "head": MAX_SAFE_INTEGER,
            "epoch": "e0000000001",
        })
        .to_string();
        assert!(page.len() > 5 * 1024 * 1024);
        assert!(page.len() <= MAX_RESPONSE_BYTES, "{}", page.len());
    }

    #[test]
    fn request_errors_reach_the_webview_with_their_kind() {
        assert_eq!(
            serde_json::to_value(RequestError::new(RequestErrorKind::ResponseTooLarge)).unwrap(),
            serde_json::json!({
                "kind": "responseTooLarge",
                "message": "The sync server's answer is too large."
            })
        );
    }

    fn mock_entry() -> Entry {
        Entry::new_with_credential(Box::new(MockCredential::default()))
    }

    fn mock(entry: &Entry) -> &MockCredential {
        entry
            .get_credential()
            .downcast_ref::<MockCredential>()
            .unwrap()
    }

    /// Bytes 0 to 31 as base64url.
    const ROOT: &str = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";

    const SECOND: &str = "HyAhIiMkJSYnKCkqKywtLi8wMTIzNDU2Nzg5Ojs8PT4";

    #[test]
    fn the_key_lives_in_the_keychain_until_forgotten() {
        let folder = tempfile::tempdir().unwrap();
        let sync = folder.path().join("sync");
        let entry = mock_entry();
        assert_eq!(saved_root(&entry, &sync), Ok(None));
        create_root(&entry, &sync, ROOT).unwrap();
        assert!(key_in_use(&sync));
        assert_eq!(saved_root(&entry, &sync), Ok(Some(ROOT.into())));
        // Saving the same key again is harmless; another key is refused.
        create_root(&entry, &sync, &format!(" {ROOT}\n")).unwrap();
        assert_eq!(create_root(&entry, &sync, SECOND), Err(KEY_EXISTS.into()));
        assert_eq!(saved_root(&entry, &sync), Ok(Some(ROOT.into())));
        // Joining another vault replaces it.
        import_root(&entry, &sync, SECOND).unwrap();
        assert_eq!(saved_root(&entry, &sync), Ok(Some(SECOND.into())));
        // Forgetting the sync state keeps the key: turning sync on saves the
        // new key, then forgets the state of an earlier vault.
        save_state(&sync, &map(&[("meta", "{}")]), &[]).unwrap();
        clear_state(&sync, None).unwrap();
        assert_eq!(saved_root(&entry, &sync), Ok(Some(SECOND.into())));
        forget_root(&entry, &sync).unwrap();
        assert!(!key_in_use(&sync));
        assert_eq!(read_root(&entry), Ok(None));
        assert_eq!(saved_root(&entry, &sync), Ok(None));
        forget_root(&entry, &sync).unwrap();
    }

    #[test]
    fn a_key_the_keychain_could_not_forget_never_turns_sync_on_again() {
        let folder = tempfile::tempdir().unwrap();
        let sync = folder.path().join("sync");
        let entry = mock_entry();
        create_root(&entry, &sync, ROOT).unwrap();
        mock(&entry).set_error(keyring::Error::NoStorageAccess(Box::new(
            std::io::Error::other("locked"),
        )));
        assert_eq!(forget_root(&entry, &sync), Err(KEYCHAIN_UNAVAILABLE.into()));
        // The key is still in the keychain, but sync is off here: it is not
        // read, so the app does not sync with it when it starts again.
        assert_eq!(read_root(&entry), Ok(Some(ROOT.into())));
        assert_eq!(saved_root(&entry, &sync), Ok(None));
        // Turning sync on again replaces the leftover key.
        create_root(&entry, &sync, SECOND).unwrap();
        assert_eq!(saved_root(&entry, &sync), Ok(Some(SECOND.into())));
        // A key saved by another means (no marker) is a leftover too.
        let other = tempfile::tempdir().unwrap();
        let fresh = other.path().join("sync");
        assert_eq!(saved_root(&entry, &fresh), Ok(None));
    }

    #[test]
    fn the_vault_id_is_derived_as_sync_core_does() {
        // packages/sync-core/src/keys.test.ts: the vector for bytes 0 to 31.
        assert_eq!(vault_id_of(ROOT), Ok("epZ1mszKnlFaWC6pFcVmKg".into()));
        assert!(is_vault_id(&vault_id_of(SECOND).unwrap()));
        assert_ne!(vault_id_of(SECOND), vault_id_of(ROOT));
    }

    #[test]
    fn requests_go_only_to_the_vault_of_the_saved_key() {
        let folder = tempfile::tempdir().unwrap();
        let sync = folder.path().join("sync");
        let entry = mock_entry();
        let ours = vault_id_of(ROOT).unwrap();
        let theirs = vault_id_of(SECOND).unwrap();
        let vault_of = |method: &str, path: &str, body: Option<&str>| {
            let route = check_request(
                method,
                path,
                body,
                (method != "POST" || path != "/v1/vaults").then_some(TOKEN),
            )
            .unwrap();
            request_vault(route, path, body)
        };
        let creation = |vault: &str| format!(r#"{{"vaultId":"{vault}","authVerifier":"x"}}"#);
        let ours_records = format!("/v1/vaults/{ours}/records");
        let ours_changes = format!("/v1/vaults/{ours}/changes?since=0&limit=200");
        let theirs_vault = format!("/v1/vaults/{theirs}");
        assert_eq!(
            vault_of("POST", &ours_records, Some("{}")),
            Some(ours.clone())
        );
        assert_eq!(vault_of("GET", &ours_changes, None), Some(ours.clone()));
        assert_eq!(
            vault_of("DELETE", &theirs_vault, None),
            Some(theirs.clone())
        );
        assert_eq!(
            vault_of("POST", "/v1/vaults", Some(&creation(&ours))),
            Some(ours.clone())
        );
        assert_eq!(vault_of("POST", "/v1/vaults", Some("{}")), None);
        // Sync off: nothing goes out.
        assert!(!request_allowed(&sync, Some(&ours)));
        create_root(&entry, &sync, ROOT).unwrap();
        assert!(request_allowed(&sync, Some(&ours)));
        assert!(!request_allowed(&sync, Some(&theirs)));
        assert!(!request_allowed(&sync, None));
        // Joining another vault moves the requests there.
        import_root(&entry, &sync, SECOND).unwrap();
        assert!(request_allowed(&sync, Some(&theirs)));
        assert!(!request_allowed(&sync, Some(&ours)));
        forget_root(&entry, &sync).unwrap();
        assert!(!request_allowed(&sync, Some(&theirs)));
        // The empty marker of an earlier version names its vault once the
        // key is loaded.
        entry.set_password(ROOT).unwrap();
        fs::write(key_marker(&sync), b"").unwrap();
        assert!(request_allowed(&sync, Some(&theirs)));
        assert_eq!(load_root(&entry, &sync), Ok(Some(ROOT.into())));
        assert_eq!(marked_vault(&sync), Some(Some(ours.clone())));
        assert!(!request_allowed(&sync, Some(&theirs)));
        assert!(request_allowed(&sync, Some(&ours)));
    }

    #[test]
    fn an_upload_has_time_to_send_its_body_over_a_slow_link() {
        assert_eq!(request_timeout(0), REQUEST_TIMEOUT);
        // A full batch at 256 kbit/s, with the usual 30 s for the answer.
        let full = request_timeout(MAX_REQUEST_BYTES);
        assert_eq!(full, Duration::from_secs(30 + 160));
        let client = reqwest::blocking::Client::new();
        let base = "https://sync.example";
        let records = format!("/v1/vaults/{VAULT}/records");
        let upload = build_request(
            &client,
            base,
            "POST",
            &records,
            Some("x".repeat(MAX_REQUEST_BYTES)),
            Some(TOKEN),
        )
        .unwrap()
        .build()
        .unwrap();
        assert_eq!(upload.timeout(), Some(&full));
        // Without a body the client's own timeout applies, which also gives
        // each read of a large answer its own 30 s.
        let changes = format!("/v1/vaults/{VAULT}/changes?since=0&limit=200");
        let pull = build_request(&client, base, "GET", &changes, None, Some(TOKEN))
            .unwrap()
            .build()
            .unwrap();
        assert_eq!(pull.timeout(), None);
    }

    #[test]
    fn only_32_byte_keys_are_saved() {
        let folder = tempfile::tempdir().unwrap();
        let sync = folder.path().join("sync");
        let entry = mock_entry();
        for key in [
            "",
            "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=",
            "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHg",
            "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8gIQ",
            "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh+",
            "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwd Hh",
        ] {
            assert_eq!(
                create_root(&entry, &sync, key),
                Err(INVALID_KEY.into()),
                "{key}"
            );
            assert_eq!(
                import_root(&entry, &sync, key),
                Err(INVALID_KEY.into()),
                "{key}"
            );
        }
        assert_eq!(read_root(&entry), Ok(None));
        assert!(!key_in_use(&sync));
        // A damaged entry counts as none, and a new key replaces it.
        entry.set_password("not a key").unwrap();
        mark_key_saved(&sync, VAULT).unwrap();
        assert_eq!(saved_root(&entry, &sync), Ok(None));
        create_root(&entry, &sync, ROOT).unwrap();
        assert_eq!(saved_root(&entry, &sync), Ok(Some(ROOT.into())));
    }

    #[test]
    fn a_missing_keychain_says_sync_is_unavailable() {
        let folder = tempfile::tempdir().unwrap();
        let sync = folder.path().join("sync");
        let entry = mock_entry();
        let no_service = || {
            keyring::Error::PlatformFailure(Box::new(std::io::Error::other(
                "DBus error: The name org.freedesktop.secrets was not provided",
            )))
        };
        mock(&entry).set_error(no_service());
        assert_eq!(read_root(&entry), Err(KEYCHAIN_UNAVAILABLE.into()));
        mock(&entry).set_error(keyring::Error::NoStorageAccess(Box::new(
            std::io::Error::other("locked"),
        )));
        assert_eq!(
            create_root(&entry, &sync, ROOT),
            Err(KEYCHAIN_UNAVAILABLE.into())
        );
        assert!(!key_in_use(&sync));
        mock(&entry).set_error(no_service());
        assert_eq!(forget_root(&entry, &sync), Err(KEYCHAIN_UNAVAILABLE.into()));
        mock(&entry).set_error(keyring::Error::TooLong("user".into(), 8));
        assert_eq!(
            import_root(&entry, &sync, ROOT),
            Err(KEYCHAIN_FAILED.into())
        );
        assert!(!key_in_use(&sync));
        assert!(KEYCHAIN_UNAVAILABLE.starts_with("Sync is unavailable on this system"));
        // Once the keychain answers again, the key works as usual.
        import_root(&entry, &sync, ROOT).unwrap();
        assert_eq!(saved_root(&entry, &sync), Ok(Some(ROOT.into())));
        // While sync is off the keychain is not even asked.
        forget_root(&entry, &sync).unwrap();
        mock(&entry).set_error(no_service());
        assert_eq!(saved_root(&entry, &sync), Ok(None));
    }

    fn map(pairs: &[(&str, &str)]) -> BTreeMap<String, String> {
        pairs
            .iter()
            .map(|(key, value)| ((*key).into(), (*value).into()))
            .collect()
    }

    #[test]
    fn the_state_is_saved_and_loaded_piece_by_piece() {
        let folder = tempfile::tempdir().unwrap();
        let sync = folder.path().join("sync");
        assert_eq!(load_state(&sync), Ok(BTreeMap::new()));
        assert!(!is_on(&sync));
        save_state(
            &sync,
            &map(&[
                ("meta", "{\"v\":1}"),
                ("r.a", "{\"a\":1}"),
                ("r.A", "{\"A\":1}"),
            ]),
            &[],
        )
        .unwrap();
        assert!(is_on(&sync));
        // "r.a" and "r.A" are two files even where file names ignore case.
        assert!(sync.join("state").join("r-61.json").is_file());
        assert!(sync.join("state").join("r-41.json").is_file());
        save_state(
            &sync,
            &map(&[("r._", "{}"), ("r.-", "[]")]),
            &["r.a".into()],
        )
        .unwrap();
        assert_eq!(
            load_state(&sync),
            Ok(map(&[
                ("meta", "{\"v\":1}"),
                ("r.A", "{\"A\":1}"),
                ("r._", "{}"),
                ("r.-", "[]")
            ]))
        );
        // Unknown files and leftovers of an interrupted write are ignored.
        fs::write(sync.join("state").join("r-41.json.tmp"), "half").unwrap();
        fs::write(sync.join("state").join("notes.txt"), "x").unwrap();
        fs::write(sync.join("state").join("r-2e.json"), "x").unwrap();
        assert_eq!(load_state(&sync).unwrap().len(), 4);
        // Removing what is not there is fine.
        save_state(&sync, &BTreeMap::new(), &["r.z".into()]).unwrap();
        clear_state(&sync, None).unwrap();
        assert!(!sync.join("state").exists());
        assert_eq!(load_state(&sync), Ok(BTreeMap::new()));
        assert!(!is_on(&sync));
        clear_state(&sync, None).unwrap();
    }

    #[test]
    fn state_keys_cannot_reach_other_files() {
        let folder = tempfile::tempdir().unwrap();
        let sync = folder.path().join("sync");
        for key in [
            "",
            "meta.json",
            "../meta",
            "r.",
            "r.ab",
            "r./",
            "r..",
            "r.é",
            "x.a",
            "metas",
        ] {
            assert_eq!(
                save_state(&sync, &map(&[(key, "x")]), &[]),
                Err(STATE_FAILED.into()),
                "{key}"
            );
            assert_eq!(
                save_state(&sync, &BTreeMap::new(), &[key.into()]),
                Err(STATE_FAILED.into()),
                "{key}"
            );
        }
        // A refused key leaves the whole save undone.
        assert_eq!(
            save_state(&sync, &map(&[("meta", "x"), ("r.ab", "y")]), &[]),
            Err(STATE_FAILED.into())
        );
        assert!(!sync.exists());
        for file in ["r-41.json", "r-5f.json", "r-2d.json", "meta.json"] {
            assert_eq!(state_file(&state_key(file).unwrap()).as_deref(), Some(file));
        }
        for file in [
            "r-2e.json",
            "r-zz.json",
            "r-141.json",
            "r-41.json.tmp",
            "R-41.json",
        ] {
            assert_eq!(state_key(file), None, "{file}");
        }
    }

    fn meta(sync: &Path, device: &str, t: u64, c: u64) {
        let meta = serde_json::json!({
            "v": 1,
            "vaultId": VAULT,
            "deviceId": device,
            "clock": { "t": t, "c": c, "d": device },
            "cursor": 0,
        });
        save_state(sync, &map(&[("meta", &meta.to_string())]), &[]).unwrap();
    }

    fn hlc(t: u64, c: u64, d: &str) -> Hlc {
        Hlc { t, c, d: d.into() }
    }

    #[test]
    fn local_changes_are_stamped_like_the_engine_does() {
        let folder = tempfile::tempdir().unwrap();
        let sync = folder.path().join("sync");
        // Sync off: no stamp.
        assert_eq!(local_stamp(&sync, None, 1_000), None);
        meta(&sync, "device-A", 500, 3);
        // The wall clock is ahead of everything: its time, counter 0.
        assert_eq!(
            local_stamp(&sync, None, 1_000),
            Some(hlc(1_000, 0, "device-A"))
        );
        // The saved clock is ahead of the wall clock: it moves on from there.
        assert_eq!(local_stamp(&sync, None, 400), Some(hlc(500, 4, "device-A")));
        // Later than the note's own version, even one stamped ahead elsewhere.
        assert_eq!(
            local_stamp(&sync, Some(&hlc(5_000, 7, "phone")), 1_000),
            Some(hlc(5_000, 8, "device-A"))
        );
        assert_eq!(
            local_stamp(&sync, Some(&hlc(1_000, 0, "zzz")), 1_000),
            Some(hlc(1_000, 1, "device-A"))
        );
        assert_eq!(
            local_stamp(&sync, Some(&hlc(1_000, 0, "aaa")), 1_000),
            Some(hlc(1_000, 0, "device-A"))
        );
        // A damaged meta is no meta.
        save_state(&sync, &map(&[("meta", "{\"deviceId\":\"../x\"}")]), &[]).unwrap();
        assert_eq!(local_stamp(&sync, None, 1_000), None);
    }

    #[test]
    fn hlc_values_follow_the_engine_rules() {
        assert!(hlc(0, 0, "a").is_valid());
        assert!(hlc(MAX_SAFE_INTEGER, MAX_SAFE_INTEGER, &"x".repeat(64)).is_valid());
        assert!(!hlc(MAX_SAFE_INTEGER + 1, 0, "a").is_valid());
        assert!(!hlc(0, 0, "").is_valid());
        assert!(!hlc(0, 0, &"x".repeat(65)).is_valid());
        assert!(!hlc(0, 0, "a/b").is_valid());
        assert_eq!(hlc(1, 2, "B").order(&hlc(1, 2, "a")), Ordering::Less);
        assert_eq!(hlc(2, 0, "a").order(&hlc(1, 9, "z")), Ordering::Greater);
        assert_eq!(hlc(1, 2, "a").order(&hlc(1, 2, "a")), Ordering::Equal);
    }

    fn pending(id: &str, hlc: Option<Hlc>, deleted_at: Option<Hlc>) -> PendingDelete {
        PendingDelete {
            id: id.into(),
            hlc,
            deleted_at,
            synced: None,
            vault: None,
        }
    }

    #[test]
    fn deletes_wait_for_the_engine_only_while_sync_is_on() {
        let folder = tempfile::tempdir().unwrap();
        let sync = folder.path().join("sync");
        record_delete(&sync, "1-1", None, 1_000).unwrap();
        assert_eq!(take_deletes(&sync), vec![]);
        meta(&sync, "device-A", 0, 0);
        record_delete(&sync, "1-1", None, 1_000).unwrap();
        record_delete(&sync, "turn_2_abc", Some(hlc(5, 1, "phone")), 2_000).unwrap();
        // Each delete is stamped when it was made, later than the note.
        assert_eq!(
            take_deletes(&sync),
            vec![
                pending("1-1", None, Some(hlc(1_000, 0, "device-A"))),
                pending(
                    "turn_2_abc",
                    Some(hlc(5, 1, "phone")),
                    Some(hlc(2_000, 0, "device-A"))
                ),
            ]
        );
        let taken = take_deletes(&sync);
        finish_deletes(&sync, &[taken[0].clone(), pending("unknown", None, None)]).unwrap();
        assert_eq!(take_deletes(&sync).len(), 1);
        // Deleted again since the engine took it: that delete still waits.
        record_delete(&sync, "turn_2_abc", Some(hlc(9, 0, "device-A")), 3_000).unwrap();
        finish_deletes(&sync, &[taken[1].clone()]).unwrap();
        assert_eq!(take_deletes(&sync).len(), 1);
        finish_deletes(&sync, &take_deletes(&sync)).unwrap();
        assert!(!sync.join("deletes.json").exists());
        // Turning sync off for good (the server copy deleted, or every local
        // data) forgets them with the rest of the state.
        record_delete(&sync, "3-1", None, 4_000).unwrap();
        clear_state(&sync, None).unwrap();
        assert_eq!(take_deletes(&sync), vec![]);
    }

    #[test]
    fn deletes_not_uploaded_stay_for_their_vault_when_the_state_is_forgotten() {
        let folder = tempfile::tempdir().unwrap();
        let sync = folder.path().join("sync");
        meta(&sync, "device-A", 0, 0);
        // One delete still waiting for the engine, one the engine had.
        record_delete(&sync, "1-1", None, 1_000).unwrap();
        let from_engine = PendingDelete {
            synced: Some(SyncedVersion {
                hlc: hlc(500, 0, "phone"),
                fp: Some("fingerprint".into()),
            }),
            ..pending("2-2", None, Some(hlc(900, 0, "device-A")))
        };
        let keep = KeptDeletes {
            vault: Some(VAULT.into()),
            deletes: vec![from_engine.clone(), pending("../x", None, None)],
        };
        clear_state(&sync, Some(&keep)).unwrap();
        assert!(!is_on(&sync));
        let tagged = |delete: PendingDelete| PendingDelete {
            vault: Some(VAULT.into()),
            ..delete
        };
        assert_eq!(
            take_deletes(&sync),
            vec![
                tagged(pending("1-1", None, Some(hlc(1_000, 0, "device-A")))),
                tagged(from_engine),
            ]
        );
        // A delete made while sync is off is not kept.
        record_delete(&sync, "3-3", None, 2_000).unwrap();
        assert_eq!(take_deletes(&sync).len(), 2);
        // Turning sync on again keeps them, tags and all.
        clear_state(
            &sync,
            Some(&KeptDeletes {
                vault: Some("BBBBBBBBBBBBBBBBBBBBBB".into()),
                deletes: vec![],
            }),
        )
        .unwrap();
        assert!(take_deletes(&sync)
            .iter()
            .all(|delete| delete.vault.as_deref() == Some(VAULT)));
        // deletes.json written by an earlier version still reads.
        fs::write(
            sync.join("deletes.json"),
            r#"{"4-4":null,"5-5":{"t":5,"c":1,"d":"phone"}}"#,
        )
        .unwrap();
        assert_eq!(
            take_deletes(&sync),
            vec![
                pending("4-4", None, None),
                pending("5-5", Some(hlc(5, 1, "phone")), None)
            ]
        );
    }
}
