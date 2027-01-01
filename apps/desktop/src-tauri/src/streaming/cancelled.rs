//! A dictation that was cancelled can be brought back for some seconds: Esc is
//! easily pressed for something else. Until then its sound stays on this
//! computer, and neither the library nor the sync knows it. It is removed when
//! the page says that the offer is over, by itself soon after, when the app
//! ends, and at the next start should the app have crashed.

use super::*;

/// The page ends the offer sooner. This is for a page that is gone.
const LONGEST: Duration = Duration::from_secs(20);
/// How often a dictation that is brought back looks whether its first
/// transcription has let go of it.
const STILL_ENDING: Duration = Duration::from_millis(25);

struct Cancelled {
    id: String,
    keep: Keep,
    /// Whether it was to be translated: a question to the assistant is not.
    in_english: bool,
    /// The words that started it, when its sound begins with them.
    start_words: Option<spoken_start::StartWords>,
    since: Instant,
    /// Keeps the WAV from being compressed meanwhile.
    _hold: compact_audio::Hold,
}

impl Cancelled {
    /// What it is again once it was brought back.
    fn ending(&self, abandoned: &Arc<AtomicBool>) -> Finishing {
        Finishing {
            in_english: self.in_english,
            start_words: self.start_words.clone(),
            ..Finishing::new(&self.id, Source::Dictation, self.keep, abandoned)
        }
    }
}

static CANCELLED: Mutex<Vec<Cancelled>> = Mutex::new(Vec::new());

/// Those that wait for an undo now.
pub(super) fn ids() -> Vec<String> {
    CANCELLED
        .lock()
        .map(|cancelled| cancelled.iter().map(|one| one.id.clone()).collect())
        .unwrap_or_default()
}

/// Their ids, for the next start after a crash.
fn list_file(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("cancelled-dictations.json"))
}

fn read_list(path: &Path) -> Vec<String> {
    let mut ids: Vec<String> = fs::read(path)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default();
    // Files are removed by these names.
    ids.retain(|id| local_history::valid_id(id).is_ok());
    ids
}

fn write_list(path: &Path, ids: &[String]) -> Result<(), String> {
    if ids.is_empty() {
        return match fs::remove_file(path) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.to_string()),
            _ => Ok(()),
        };
    }
    let bytes = serde_json::to_vec(ids).map_err(|e| e.to_string())?;
    fs::write(path, bytes).map_err(|e| e.to_string())
}

/// Adds `id` to the list on the disk, or takes it off.
fn set_listed(app: &tauri::AppHandle, id: &str, listed: bool) -> Result<(), String> {
    static WRITING: Mutex<()> = Mutex::new(());
    let _one_at_a_time = WRITING.lock().map_err(|e| e.to_string())?;
    let path = list_file(app)?;
    let mut ids = read_list(&path);
    ids.retain(|one| one != id);
    if listed {
        ids.push(id.to_owned());
    }
    write_list(&path, &ids)
}

/// Keeps the dictation `id` for an undo. Not when the list cannot be written:
/// after a crash nothing would remove it.
pub(super) fn keep(
    app: &tauri::AppHandle,
    id: &str,
    keep: Keep,
    in_english: bool,
    start_words: impl FnOnce() -> Option<spoken_start::StartWords>,
) -> bool {
    if keep == Keep::Secret {
        return false;
    }
    if set_listed(app, id, true).is_err() {
        return false;
    }
    let Ok(mut cancelled) = CANCELLED.lock() else {
        return false;
    };
    let since = Instant::now();
    cancelled.push(Cancelled {
        id: id.to_owned(),
        keep,
        in_english,
        start_words: start_words(),
        since,
        _hold: compact_audio::hold(id),
    });
    drop(cancelled);
    let (app, id) = (app.clone(), id.to_owned());
    thread::spawn(move || {
        thread::sleep(LONGEST);
        // Not one that was brought back and cancelled again meanwhile.
        let waits = CANCELLED.lock().is_ok_and(|cancelled| {
            cancelled
                .iter()
                .any(|one| one.id == id && one.since == since)
        });
        if waits {
            forget(&app, &id);
        }
    });
    true
}

/// Removes everything of a cancelled dictation. What cannot be removed now is
/// at the next start.
fn forget(app: &tauri::AppHandle, id: &str) {
    match local_history::discard(app, id) {
        Ok(()) => {
            forget_after(app, id, None);
            let _ = set_listed(app, id, false);
        }
        Err(error) => line("a cancelled dictation is still there")
            .error(&error)
            .write(),
    }
    // Last: until its files are gone, the library must not list it.
    take(id);
}

fn take(id: &str) -> Option<Cancelled> {
    let mut cancelled = CANCELLED.lock().ok()?;
    let index = cancelled.iter().position(|one| one.id == id)?;
    Some(cancelled.swap_remove(index))
}

/// The app ends: nobody can bring them back any more.
pub fn before_exit(app: &tauri::AppHandle) {
    for id in ids() {
        forget(app, &id);
    }
}

/// Removes those that were left when the app ended without doing so.
pub fn after_crash(app: &tauri::AppHandle) {
    let left = list_file(app)
        .map(|path| read_list(&path))
        .unwrap_or_default();
    for id in left {
        forget(app, &id);
    }
}

/// Whether what came of a recording may be saved. From then on it is too late
/// to cancel it.
pub(super) fn can_be_saved(id: &str) -> bool {
    let Ok(mut finishing) = FINISHING.lock() else {
        return true;
    };
    match finishing.iter_mut().find(|finishing| finishing.id == id) {
        Some(one) if one.stage == Stage::Cancelled => false,
        Some(one) => {
            one.stage = Stage::Saving;
            true
        }
        None => true,
    }
}

/// When a recording was made, which its id begins with (see `capture_begin`).
pub(super) fn made_at_ms(id: &str) -> u64 {
    id.split('-')
        .next()
        .and_then(|nanoseconds| nanoseconds.parse::<u128>().ok())
        .map_or_else(now_ms, |nanoseconds| (nanoseconds / 1_000_000) as u64)
}

/// The offer to bring a cancelled dictation back is over.
#[tauri::command(async)]
pub fn capture_cancel_over(app: tauri::AppHandle, id: String) {
    if ids().contains(&id) {
        forget(&app, &id);
    }
}

/// Brings a cancelled dictation back: makes its text, from its sound, and ends
/// it like any other. It can be cancelled again meanwhile.
#[tauri::command]
pub async fn capture_cancel_undo(
    app: tauri::AppHandle,
    id: String,
    language: Option<String>,
    model_path: Option<String>,
    provider: Option<String>,
    model: Option<String>,
) -> Result<Finished, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let one = take(&id).ok_or(NOT_IN_PROGRESS)?;
        // As if it had never been cancelled, also should the app crash now.
        if one.keep == Keep::Nothing {
            forget_after(&app, &id, one.keep.wait_for_retry());
        }
        let _ = set_listed(&app, &id, false);
        wait_for_end(&id);
        let abandoned = Arc::new(AtomicBool::new(false));
        FINISHING
            .lock()
            .map_err(|_| "Speech engine unavailable".to_owned())?
            .push(one.ending(&abandoned));
        let result = finish_again(&app, &one, language, model_path, provider, model, abandoned);
        if let Ok(mut finishing) = FINISHING.lock() {
            finishing.retain(|finishing| finishing.id != id);
        }
        result
    })
    .await
    .map_err(|e| e.to_string())?
}

/// A transcription of `id` that was given up may still be at a piece.
pub(super) fn wait_for_end(id: &str) {
    while FINISHING
        .lock()
        .is_ok_and(|finishing| finishing.iter().any(|one| one.id == id))
    {
        thread::sleep(STILL_ENDING);
    }
}

/// Stops between two pieces once `abandoned` says so.
pub(super) fn until_abandoned(
    mut transcribe: Transcriber,
    abandoned: Arc<AtomicBool>,
) -> Transcriber {
    Box::new(move |samples| {
        if abandoned.load(Ordering::SeqCst) {
            return Err(INTERRUPTED.into());
        }
        transcribe(samples)
    })
}

#[allow(clippy::too_many_arguments)] // They are the choices of the user.
fn finish_again(
    app: &tauri::AppHandle,
    one: &Cancelled,
    language: Option<String>,
    model_path: Option<String>,
    provider: Option<String>,
    model: Option<String>,
    abandoned: Arc<AtomicBool>,
) -> Result<Finished, String> {
    let (id, keep, in_english) = (one.id.as_str(), one.keep, one.in_english);
    let directory = local_history::directory(app)?;
    let sound = compact_audio::audio_file(&directory, id).ok_or(compact_audio::GONE)?;
    // Without a record while nothing of it is to be kept.
    let mut record = local_history::read_record(&directory, id)
        .unwrap_or_else(|| begun(id, made_at_ms(id), language.clone(), None, Some(true)));
    let asked = Instant::now();
    let made = transcriber(
        app,
        language,
        model_path,
        provider,
        model,
        Utterance::Dictation,
        in_english,
    )
    .and_then(|(transcribe, took_over)| {
        transcribe_saved(
            &sound,
            silence_of_dictations(),
            until_abandoned(
                spoken_start::without(one.start_words.clone(), transcribe),
                abandoned,
            ),
            partial_sink(app, id),
        )
        .map(|outcome| (outcome, took_over))
    });
    match made {
        Ok((outcome, took_over)) => {
            note_end(Source::Dictation, &outcome, asked.elapsed());
            conclude(app, record, outcome, Source::Dictation, keep, &took_over)
        }
        // Kept for a retry, as one that failed at once.
        Err(error) => {
            if can_be_saved(id) {
                record.error = Some(error.clone());
                save_for_the_library(app, &mut record, keep)?;
                if let Some(wait) = keep.wait_for_retry() {
                    forget_after(app, id, Some(wait));
                }
            }
            Err(error)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_list_survives_a_crash_and_goes_with_its_last_entry() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("cancelled-dictations.json");
        assert!(read_list(&path).is_empty());
        write_list(&path, &["17-1".into(), "18-1".into()]).unwrap();
        assert_eq!(read_list(&path), ["17-1", "18-1"]);
        write_list(&path, &[]).unwrap();
        assert!(!path.exists());
        // Already gone is fine too.
        write_list(&path, &[]).unwrap();
    }

    #[test]
    fn only_ids_of_recordings_are_read_from_the_list() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("cancelled-dictations.json");
        fs::write(&path, br#"["../notes/17", "17-1", ""]"#).unwrap();
        assert_eq!(read_list(&path), ["17-1"]);
        fs::write(&path, b"broken").unwrap();
        assert!(read_list(&path).is_empty());
    }

    #[test]
    fn a_recording_tells_when_it_was_made() {
        assert_eq!(made_at_ms("1766700000123456789-4242"), 1_766_700_000_123);
        assert!(made_at_ms("note") > 1_700_000_000_000);
    }

    #[test]
    fn nothing_is_saved_of_a_dictation_that_was_cancelled_while_it_ended() {
        let entry = |id: &str, stage| Finishing {
            stage,
            ..Finishing::new(id, Source::Dictation, Keep::All, &Arc::default())
        };
        FINISHING.lock().unwrap().extend([
            entry("test-cancelled", Stage::Cancelled),
            entry("test-ended", Stage::Transcribing),
        ]);
        assert!(!can_be_saved("test-cancelled"));
        assert!(can_be_saved("test-ended"));
        assert!(can_be_saved("test-unknown"));
        let mut finishing = FINISHING.lock().unwrap();
        // From now on it is too late to cancel this one.
        assert!(finishing
            .iter()
            .any(|one| one.id == "test-ended" && one.stage == Stage::Saving));
        finishing.retain(|one| !one.id.starts_with("test-"));
    }

    #[test]
    fn one_that_is_brought_back_is_translated_only_if_it_was_to_be() {
        // Nor does its text begin with the words that started it.
        let start_words: Option<spoken_start::StartWords> =
            serde_json::from_str(r#"{"words":"Hey Sonolect"}"#).unwrap();
        for in_english in [true, false] {
            let one = Cancelled {
                id: "18-7".into(),
                keep: Keep::Nothing,
                in_english,
                start_words: start_words.clone(),
                since: Instant::now(),
                _hold: compact_audio::hold("18-7"),
            };
            let ending = one.ending(&Arc::default());
            assert_eq!(ending.in_english, in_english);
            assert_eq!(ending.start_words, start_words);
        }
    }

    #[test]
    fn a_dictation_that_is_cancelled_again_stops_at_its_next_piece() {
        let abandoned = Arc::new(AtomicBool::new(false));
        let mut transcribe = until_abandoned(
            Box::new(|_| {
                Ok(WhisperResult {
                    text: "One.".into(),
                    segments: vec![],
                    language: None,
                    ..Default::default()
                })
            }),
            Arc::clone(&abandoned),
        );
        assert_eq!(transcribe(&[0]).unwrap().text, "One.");
        abandoned.store(true, Ordering::SeqCst);
        assert_eq!(transcribe(&[0]).unwrap_err(), INTERRUPTED);
    }
}
