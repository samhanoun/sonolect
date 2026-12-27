//! Updates of Sonolect itself. The newest version is looked for only when the
//! page asks, and fetched at once. Only what is signed with the key of
//! Sonolect is kept, and it is installed when Sonolect ends: after "Quit", or
//! when the user asks for a restart. Never in between.

use serde::Serialize;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};
use tauri::plugin::TauriPlugin;
use tauri::{AppHandle, Emitter, Manager, PackageInfo, RunEvent, Runtime};
use tauri_plugin_updater::{Error, Update, UpdaterExt};

const PROGRESS: &str = "app-update-progress";
const ANSWER_WITHIN: Duration = Duration::from_secs(20);
const FETCH_WITHIN: Duration = Duration::from_secs(30 * 60);
/// More than a page shows of what is new.
const LONGEST_NOTES: usize = 4000;
/// In the local data folder: the version that a restart is to bring.
const TRIED: &str = "update-tried";

#[derive(Default)]
struct Updates {
    /// Fetched and found to be ours.
    ready: Mutex<Option<Ready>>,
    looking: AtomicBool,
    /// Whether Sonolect starts again after the update.
    restart: AtomicBool,
    /// The version that the last restart was to bring, and did not.
    failed: Option<String>,
}

struct Ready {
    update: Update,
    package: Vec<u8>,
}

/// What the page is told.
#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase", tag = "state")]
pub enum Answer {
    /// This is the newest version.
    Newest,
    /// GitHub names no version to compare this one with.
    Unknown,
    /// Here, and installed when Sonolect ends.
    Ready { version: String, notes: String },
}

impl Answer {
    fn ready(update: &Update) -> Self {
        Self::Ready {
            version: update.version.clone(),
            notes: shortened(update.body.as_deref().unwrap_or_default()),
        }
    }
}

fn shortened(notes: &str) -> String {
    notes.trim().chars().take(LONGEST_NOTES).collect()
}

fn lock(ready: &Mutex<Option<Ready>>) -> MutexGuard<'_, Option<Ready>> {
    ready.lock().unwrap_or_else(PoisonError::into_inner)
}

/// What went wrong, for the user. The log keeps the words of the updater.
fn told(error: &Error) -> &'static str {
    match error {
        Error::Reqwest(_) | Error::Network(_) => {
            "The update could not be fetched. Check the internet connection and try again."
        }
        Error::TargetNotFound(_) | Error::TargetsNotFound(_) | Error::UnsupportedOs => {
            "The newest version is not offered for this computer."
        }
        Error::Minisign(_)
        | Error::Base64(_)
        | Error::SignatureUtf8(_)
        | Error::SignedVersionMismatch { .. }
        | Error::MissingSignedVersion => {
            "The update is not signed with the key of Sonolect, so it was thrown away."
        }
        _ => "The update could not be prepared.",
    }
}

fn percent(got: u64, all: Option<u64>) -> Option<u32> {
    let all = all.filter(|all| *all > 0)?;
    Some((got.saturating_mul(100) / all).min(100) as u32)
}

/// Free again, however the search ends.
struct Looking<'a>(&'a AtomicBool);

impl<'a> Looking<'a> {
    fn begin(looking: &'a AtomicBool) -> Option<Self> {
        // Made only when it is ours: a refused one would free the other's.
        (!looking.swap(true, Ordering::SeqCst)).then(|| Self(looking))
    }
}

impl Drop for Looking<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

async fn look(app: &AppHandle, updates: &Updates) -> Result<Answer, Error> {
    let found = app
        .updater_builder()
        .timeout(ANSWER_WITHIN)
        .build()?
        .check()
        .await;
    let mut update = match found {
        Ok(Some(update)) => update,
        Ok(None) => return Ok(Answer::Newest),
        Err(Error::ReleaseNotFound) => return Ok(Answer::Unknown),
        Err(error) => return Err(error),
    };
    if let Some(ready) = lock(&updates.ready).as_ref() {
        if ready.update.version == update.version {
            return Ok(Answer::ready(&ready.update));
        }
    }
    update.timeout = Some(FETCH_WITHIN);
    let begun = Instant::now();
    let (mut got, mut said) = (0, None);
    let _ = app.emit(PROGRESS, 0u32);
    let package = update
        .download(
            |bytes, all| {
                got += bytes as u64;
                let now = percent(got, all);
                if now != said {
                    said = now;
                    let _ = app.emit(PROGRESS, now.unwrap_or_default());
                }
            },
            || (),
        )
        .await?;
    crate::diagnostics::line("update fetched")
        .device("version", &update.version)
        .number("bytes", package.len() as u64)
        .ms("took", begun.elapsed())
        .write();
    let answer = Answer::ready(&update);
    *lock(&updates.ready) = Some(Ready { update, package });
    Ok(answer)
}

/// Asks GitHub for the newest version, and fetches it when it is newer.
#[tauri::command]
pub async fn update_look(app: AppHandle) -> Result<Answer, String> {
    let updates = app.state::<Updates>();
    let _looking =
        Looking::begin(&updates.looking).ok_or("Sonolect is looking for an update already.")?;
    look(&app, &updates).await.map_err(|error| {
        crate::diagnostics::line("update failed")
            .own_words(&error.to_string())
            .write();
        told(&error).to_string()
    })
}

/// Whether `tried` is newer than what runs here.
fn did_not_come(tried: &str, here: &PackageInfo) -> bool {
    tried.parse().is_ok_and(|tried| here.version < tried)
}

fn tried_file<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    let folder = app.path().app_local_data_dir().ok()?;
    Some(folder.join(TRIED))
}

/// Read once: it is about the restart that has just been.
fn what_failed<R: Runtime>(app: &AppHandle<R>) -> Option<String> {
    let file = tried_file(app)?;
    let tried = std::fs::read_to_string(&file).ok()?;
    let _ = std::fs::remove_file(&file);
    if !did_not_come(&tried, app.package_info()) {
        return None;
    }
    crate::diagnostics::line("update not installed")
        .device("version", &tried)
        .write();
    Some(tried)
}

/// The version that the user wanted with the last restart, when it is not here.
#[tauri::command]
pub fn update_failed(app: AppHandle) -> Option<String> {
    app.state::<Updates>().failed.clone()
}

/// Ends Sonolect, installs the update and starts Sonolect again.
#[tauri::command]
pub fn update_restart(app: AppHandle) -> Result<(), String> {
    let updates = app.state::<Updates>();
    let version = lock(&updates.ready)
        .as_ref()
        .map(|ready| ready.update.version.clone())
        .ok_or("There is no update to install.")?;
    // The installer ends after Sonolect: only the next start sees how.
    if let Some(file) = tried_file(&app) {
        let _ = std::fs::write(file, version);
    }
    updates.restart.store(true, Ordering::SeqCst);
    crate::tray::quit(&app);
    Ok(())
}

/// Windows ends every program now: an installer would be cut off half way.
#[cfg(windows)]
fn computer_ends() -> bool {
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_SHUTTINGDOWN};
    // SAFETY: reads one number, and takes no pointer.
    unsafe { GetSystemMetrics(SM_SHUTTINGDOWN) != 0 }
}

#[cfg(not(windows))]
fn computer_ends() -> bool {
    false
}

/// A new copy that takes over from a page that is gone would be closed by the
/// installer, which starts nothing again unless the user asked for a restart.
/// The update is found again the next time.
fn may_install(starts_again: bool, computer_ends: bool) -> bool {
    !starts_again && !computer_ends
}

fn install<R: Runtime>(app: &AppHandle<R>) {
    let Some(updates) = app.try_state::<Updates>() else {
        return;
    };
    let Some(Ready { update, package }) = lock(&updates.ready).take() else {
        return;
    };
    if !may_install(crate::page_watch::starts_again(), computer_ends()) {
        return;
    }
    let restart = updates.restart.load(Ordering::SeqCst);
    app.cleanup_before_exit();
    // On Windows the installer takes over here, and this call does not return.
    let installed = update.restart_after_install(restart).install(package);
    if let Err(error) = &installed {
        eprintln!("The update was not installed: {error}");
    }
    if restart {
        // Without the words of this start: they may hide the next one, or
        // begin a recording.
        let _ = tauri::process::current_binary(&app.env())
            .and_then(|program| std::process::Command::new(program).spawn());
    }
}

/// Whether the updater made this temporary folder, for an installer of `app`.
fn is_left_over(name: &str, app: &str) -> bool {
    name.strip_prefix(app)
        .and_then(|rest| rest.strip_prefix('-'))
        .is_some_and(|rest| {
            rest.starts_with(|first: char| first.is_ascii_digit()) && rest.contains("-updater-")
        })
}

/// The updater leaves each installer in the temporary folder. One that is
/// still in use, as right after an update, goes at the next start.
fn forget_installers(app: &str) {
    let Ok(entries) = std::fs::read_dir(std::env::temp_dir()) else {
        return;
    };
    for entry in entries.flatten() {
        // A link is not a folder here, and what it leads to stays.
        let folder = entry.file_type().is_ok_and(|kind| kind.is_dir());
        if folder && is_left_over(&entry.file_name().to_string_lossy(), app) {
            let _ = std::fs::remove_dir_all(entry.path());
        }
    }
}

/// To be the last plugin: the others end their work first.
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::new("sonolect-updates")
        .setup(|app, _| {
            app.manage(Updates {
                failed: what_failed(app),
                ..Updates::default()
            });
            let name = app.package_info().name.clone();
            std::thread::spawn(move || forget_installers(&name));
            Ok(())
        })
        .on_event(|app, event| {
            if let RunEvent::Exit = event {
                install(app);
            }
        })
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_one_of_two_acts_when_sonolect_ends() {
        assert!(may_install(false, false));
        assert!(!may_install(true, false), "a new copy takes over");
        assert!(!may_install(false, true), "Windows ends every program");
        assert!(!may_install(true, true));
    }

    #[test]
    fn says_only_of_a_newer_version_that_it_did_not_come() {
        let here = PackageInfo {
            name: "Sonolect".into(),
            version: "0.10.0".parse().unwrap(),
            authors: "",
            description: "",
            crate_name: "",
        };
        assert!(did_not_come("0.11.0", &here));
        for other in ["0.10.0", "0.9.0", "", "newest"] {
            assert!(!did_not_come(other, &here), "{other}");
        }
    }

    #[test]
    fn tells_the_page_what_was_found() {
        let json = |answer: Answer| serde_json::to_value(answer).unwrap();
        assert_eq!(
            json(Answer::Newest),
            serde_json::json!({ "state": "newest" })
        );
        assert_eq!(
            json(Answer::Unknown),
            serde_json::json!({ "state": "unknown" })
        );
        assert_eq!(
            json(Answer::Ready {
                version: "0.2.0".into(),
                notes: "Faster.".into()
            }),
            serde_json::json!({ "state": "ready", "version": "0.2.0", "notes": "Faster." })
        );
    }

    #[test]
    fn a_wrong_signature_is_not_called_a_bad_connection() {
        let mismatch = Error::SignedVersionMismatch {
            signed: "0.1.0".into(),
            announced: "9.0.0".into(),
        };
        for error in [mismatch, Error::MissingSignedVersion] {
            assert!(told(&error).contains("not signed with the key of Sonolect"));
        }
        assert!(told(&Error::Network("404".into())).contains("internet"));
        assert!(told(&Error::TargetNotFound("linux-x86_64".into())).contains("this computer"));
    }

    #[test]
    fn counts_only_what_has_an_end() {
        assert_eq!(percent(10, None), None);
        assert_eq!(percent(10, Some(0)), None);
        assert_eq!(percent(5, Some(10)), Some(50));
        assert_eq!(percent(12, Some(10)), Some(100));
    }

    #[test]
    fn cuts_long_notes_between_characters() {
        assert_eq!(shortened("  Neu: schöner.\n"), "Neu: schöner.");
        assert_eq!(shortened(&"é".repeat(9000)).chars().count(), LONGEST_NOTES);
    }

    #[test]
    fn removes_only_its_own_installers() {
        assert!(is_left_over("Sonolect-0.2.0-updater-tVJN6Q", "Sonolect"));
        for other in [
            "Sonolect",
            "Sonolect-notes-updater-x",
            "Sonolect Beta-0.2.0-updater-x",
            "Sonolect-0.2.0",
            "Other-0.2.0-updater-x",
        ] {
            assert!(!is_left_over(other, "Sonolect"), "{other}");
        }
    }

    #[test]
    fn looks_once_at_a_time() {
        let looking = AtomicBool::new(false);
        let first = Looking::begin(&looking);
        assert!(first.is_some());
        // Also the second time: the one turned away has freed nothing.
        assert!(Looking::begin(&looking).is_none());
        assert!(Looking::begin(&looking).is_none());
        drop(first);
        assert!(Looking::begin(&looking).is_some());
    }
}
