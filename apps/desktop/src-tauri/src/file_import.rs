//! Audio and video files the user drops on the window or picks: transcribed
//! where they are, without a copy, and saved to the library.
//!
//! The page never names a path. It gets an id for each file, and can only ask
//! for the files the user chose themself.

use std::{
    future::Future,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        mpsc, Arc, Mutex,
    },
};

use serde::Serialize;
use tauri::{DragDropEvent, Emitter, WindowEvent};

use super::{
    audio_file::AudioFile,
    local_history,
    resample::{Converter, PcmFormat},
    streaming, WhisperResult,
};

const MAIN: &str = "main";
/// What the file dialog offers.
const READABLE: [&str; 21] = [
    "mp3", "m4a", "m4b", "aac", "wav", "wave", "flac", "ogg", "oga", "opus", "webm", "mka", "mkv",
    "mp4", "m4v", "mov", "qt", "aif", "aiff", "aifc", "caf",
];
/// Dropped, these are taken too: the list then says that they cannot be read.
const OTHER_MEDIA: [&str; 9] = [
    "avi", "wma", "wmv", "amr", "3gp", "mpg", "mpeg", "ts", "flv",
];
/// A list longer than this is a folder dropped by mistake.
const MOST_FILES: usize = 200;

const GONE: &str = "This file is no longer in the list. Add it again.";
const CANCELLED: &str = "The transcription was cancelled.";

struct Chosen {
    id: String,
    path: PathBuf,
    name: String,
}

static CHOSEN: Mutex<Vec<Chosen>> = Mutex::new(Vec::new());

/// A file as the page knows it.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileOfUser {
    id: String,
    name: String,
    size_bytes: u64,
}

fn has_ending(path: &Path, endings: &[&str]) -> bool {
    path.extension()
        .and_then(|ending| ending.to_str())
        .is_some_and(|ending| {
            endings
                .iter()
                .any(|known| known.eq_ignore_ascii_case(ending))
        })
}

fn is_media(path: &Path) -> bool {
    has_ending(path, &READABLE) || has_ending(path, &OTHER_MEDIA)
}

/// Remembers the audio and video files among `paths`.
fn remember(paths: Vec<PathBuf>) -> Vec<FileOfUser> {
    static NEXT: AtomicU64 = AtomicU64::new(1);
    let Ok(mut chosen) = CHOSEN.lock() else {
        return Vec::new();
    };
    paths
        .into_iter()
        .filter(|path| is_media(path))
        .filter_map(|path| {
            let details = path.metadata().ok().filter(|details| details.is_file())?;
            let file = FileOfUser {
                id: format!("file-{}", NEXT.fetch_add(1, Ordering::Relaxed)),
                name: path.file_name()?.to_string_lossy().into_owned(),
                size_bytes: details.len(),
            };
            chosen.push(Chosen {
                id: file.id.clone(),
                name: file.name.clone(),
                path,
            });
            Some(file)
        })
        .take(MOST_FILES)
        .collect()
}

fn chosen(id: &str) -> Result<(PathBuf, String), String> {
    CHOSEN
        .lock()
        .ok()
        .and_then(|chosen| {
            let file = chosen.iter().find(|file| file.id == id)?;
            Some((file.path.clone(), file.name.clone()))
        })
        .ok_or_else(|| GONE.into())
}

/// Files held over the window, and dropped on it.
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Dropped {
    files: Vec<FileOfUser>,
    /// How many are neither audio nor video.
    others: usize,
}

/// Tells the page about files dragged over the main window.
pub fn on_window_event(window: &tauri::Window, event: &WindowEvent) {
    let WindowEvent::DragDrop(event) = event else {
        return;
    };
    if window.label() != MAIN {
        return;
    }
    let over = |over: bool| {
        let _ = window.emit_to(MAIN, "audio-files-over", over);
    };
    match event {
        DragDropEvent::Enter { paths, .. } => over(paths.iter().any(|path| is_media(path))),
        DragDropEvent::Drop { paths, .. } => {
            over(false);
            let files = remember(paths.clone());
            let others = paths.len() - files.len();
            let _ = window.emit_to(MAIN, "audio-files-dropped", Dropped { files, others });
        }
        DragDropEvent::Leave => over(false),
        _ => {}
    }
}

/// Opens the file dialog of the system over `window`, and waits for the user.
pub(crate) async fn ask<Picked>(
    window: &tauri::WebviewWindow,
    open: impl FnOnce(rfd::AsyncFileDialog) -> Picked + Send + 'static,
) -> Result<Vec<PathBuf>, String>
where
    Picked: Future<Output = Vec<rfd::FileHandle>> + Send + 'static,
{
    let (send, picked) = mpsc::channel();
    let parent = window.clone();
    window
        .run_on_main_thread(move || {
            let dialog = open(rfd::AsyncFileDialog::new().set_parent(&parent));
            std::thread::spawn(move || {
                let files = tauri::async_runtime::block_on(dialog);
                let _ = send.send(files.iter().map(|file| file.path().to_owned()).collect());
            });
        })
        .map_err(|error| error.to_string())?;
    tauri::async_runtime::spawn_blocking(move || picked.recv().unwrap_or_default())
        .await
        .map_err(|error| error.to_string())
}

/// Lets the user pick files. `kind` is what the dialog calls them.
#[tauri::command]
pub async fn audio_files_pick(
    window: tauri::WebviewWindow,
    kind: String,
) -> Result<Vec<FileOfUser>, String> {
    let paths = ask(&window, move |dialog| {
        let files = dialog.add_filter(kind, &READABLE).pick_files();
        async { files.await.unwrap_or_default() }
    })
    .await?;
    Ok(remember(paths))
}

/// A file being transcribed.
struct Job {
    file: String,
    capture: Option<String>,
    cancelled: Arc<AtomicBool>,
}

static JOBS: Mutex<Vec<Job>> = Mutex::new(Vec::new());

/// Whether a file is being transcribed. The page hands over one after the
/// other, so more of them may wait there.
pub fn is_busy() -> bool {
    JOBS.lock().is_ok_and(|jobs| !jobs.is_empty())
}

/// Takes the job off the list, however it ends.
struct Running {
    file: String,
    cancelled: Arc<AtomicBool>,
}

impl Running {
    fn begin(file: &str) -> Result<Self, String> {
        let cancelled = Arc::new(AtomicBool::new(false));
        let mut jobs = JOBS.lock().map_err(|_| "Speech engine unavailable")?;
        if jobs.iter().any(|job| job.file == file) {
            return Err("This file is being transcribed already.".into());
        }
        jobs.push(Job {
            file: file.into(),
            capture: None,
            cancelled: Arc::clone(&cancelled),
        });
        Ok(Self {
            file: file.into(),
            cancelled,
        })
    }

    fn is_cancelled(&self) -> bool {
        self.cancelled.load(Ordering::SeqCst)
    }

    fn records_as(&self, capture: &str) {
        if let Ok(mut jobs) = JOBS.lock() {
            if let Some(job) = jobs.iter_mut().find(|job| job.file == self.file) {
                job.capture = Some(capture.into());
            }
        }
    }
}

impl Drop for Running {
    fn drop(&mut self) {
        if let Ok(mut jobs) = JOBS.lock() {
            jobs.retain(|job| job.file != self.file);
        }
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Started {
    id: String,
    /// The recording its text arrives under, piece by piece.
    capture_id: String,
    /// Not every file says how long it is.
    duration_ms: Option<u64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileTranscript {
    #[serde(flatten)]
    result: WhisperResult,
    duration_ms: u64,
    /// Only the first four hours were taken.
    cut: bool,
}

/// Why no more sound goes into a recording.
#[derive(Debug, PartialEq)]
enum Refused {
    /// It is as long as a recording may be.
    Full,
    Failed(String),
}

/// Hands the sound of `file` to `take` as 16 kHz mono, whatever it holds,
/// until the end or until `take` has enough. Returns whether it was cut.
fn pour(
    file: &mut AudioFile,
    mut take: impl FnMut(&[i16]) -> Result<(), Refused>,
) -> Result<bool, String> {
    let mut converter: Option<Converter> = None;
    loop {
        let piece = file.next()?;
        let format = piece.as_ref().map(|(format, _)| *format);
        let mut speech = Vec::new();
        // The end, or another rate from here on: what is held comes first.
        if converter.as_ref().map(Converter::format) != format {
            if let Some(converter) = converter.as_mut() {
                speech = converter.finish()?.speech;
            }
            converter = format
                .map(|format| Converter::new(format, false))
                .transpose()?;
        }
        if let (Some(converter), Some((_, samples))) = (converter.as_mut(), &piece) {
            speech.extend(converter.push(samples)?.speech);
        }
        if !speech.is_empty() {
            match take(&speech) {
                Ok(()) => {}
                Err(Refused::Full) => return Ok(true),
                Err(Refused::Failed(error)) => return Err(error),
            }
        }
        if piece.is_none() {
            return Ok(false);
        }
    }
}

/// How a file is transcribed: as the page would ask for a recording.
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Wishes {
    language: Option<String>,
    model_path: Option<String>,
    provider: Option<String>,
    model: Option<String>,
}

/// Decodes the file into a recording. Returns the recording's id, its length
/// and whether it was cut.
fn record(
    app: &tauri::AppHandle,
    job: &Running,
    wishes: Wishes,
) -> Result<(String, u64, bool), String> {
    let (path, name) = chosen(&job.file)?;
    let mut file = AudioFile::open(&path, &name)?;
    let capture = streaming::capture_begin(
        app.clone(),
        wishes.language,
        wishes.model_path,
        wishes.provider,
        wishes.model,
        None,
        None,
        Some(name),
        None,
        None,
        None,
        None,
    )?;
    job.records_as(&capture);
    let _ = app.emit_to(
        MAIN,
        "audio-file-started",
        Started {
            id: job.file.clone(),
            capture_id: capture.clone(),
            duration_ms: file.duration_ms(),
        },
    );
    let mut recorded = 0;
    let cut = pour(&mut file, |speech| {
        if job.is_cancelled() {
            return Err(Refused::Failed(CANCELLED.into()));
        }
        match streaming::append_live(&capture, PcmFormat::SPEECH, speech) {
            Ok(length) => {
                recorded = length;
                Ok(())
            }
            Err(error) if error == streaming::FOUR_HOURS => Err(Refused::Full),
            Err(error) => Err(Refused::Failed(error)),
        }
    });
    match cut {
        Ok(cut) => Ok((capture, recorded, cut)),
        Err(error) => {
            // Already gone when it was cancelled.
            let _ = streaming::capture_cancel(app.clone(), capture, None);
            Err(if job.is_cancelled() {
                CANCELLED.into()
            } else {
                error
            })
        }
    }
}

/// Transcribes a file the user chose. One that fails leaves nothing in the
/// library: the file is still where it was, and can be tried again.
#[tauri::command]
pub async fn audio_file_transcribe(
    app: tauri::AppHandle,
    id: String,
    wishes: Wishes,
) -> Result<FileTranscript, String> {
    let job = Arc::new(Running::begin(&id)?);
    let (capture, duration_ms, cut) = {
        let (app, job) = (app.clone(), Arc::clone(&job));
        tauri::async_runtime::spawn_blocking(move || record(&app, &job, wishes))
            .await
            .map_err(|error| error.to_string())??
    };
    let result = streaming::capture_finish(app.clone(), capture.clone()).await;
    match result {
        Ok(finished) if !job.is_cancelled() => Ok(FileTranscript {
            result: finished.result,
            duration_ms,
            cut,
        }),
        result => {
            let _ = local_history::discard(&app, &capture);
            Err(match result {
                Err(error) if !job.is_cancelled() => error,
                _ => CANCELLED.into(),
            })
        }
    }
}

/// Stops transcribing a file, and throws away what was written of it.
#[tauri::command(async)]
pub fn audio_file_cancel(app: tauri::AppHandle, id: String) {
    let capture = JOBS.lock().ok().and_then(|jobs| {
        let job = jobs.iter().find(|job| job.file == id)?;
        job.cancelled.store(true, Ordering::SeqCst);
        job.capture.clone()
    });
    if let Some(capture) = capture {
        // Ended since: `audio_file_transcribe` sees the mark.
        let _ = streaming::capture_cancel(app, capture, None);
    }
}

/// Forgets files that were taken off the list.
#[tauri::command(async)]
pub fn audio_files_forget(ids: Vec<String>) {
    if let Ok(mut chosen) = CHOSEN.lock() {
        chosen.retain(|file| !ids.contains(&file.id));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tone(name: &str) -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("fixtures/tone")
            .join(name)
    }

    #[test]
    fn only_audio_and_video_files_are_taken() {
        let files = remember(vec![
            tone("tone.mp3"),
            tone("tone.webm"),
            tone("missing.mp3"),
            // A folder, and a text.
            tone(""),
            tone("../two-speakers.rttm"),
        ]);
        let names: Vec<_> = files.iter().map(|file| file.name.as_str()).collect();
        assert_eq!(names, ["tone.mp3", "tone.webm"]);
        assert_ne!(files[0].id, files[1].id);
        assert!(files[0].size_bytes > 0);

        let (path, name) = chosen(&files[1].id).expect("known");
        assert_eq!((path, name.as_str()), (tone("tone.webm"), "tone.webm"));
        audio_files_forget(vec![files[1].id.clone()]);
        assert_eq!(chosen(&files[1].id).unwrap_err(), GONE);
        assert!(chosen(&files[0].id).is_ok());
    }

    #[test]
    fn endings_are_known_in_any_case() {
        for name in ["a.MP3", "b.Mov", "c.wma"] {
            assert!(is_media(Path::new(name)), "{name}");
        }
        for name in ["mp3", "a.pdf", "a.mp3.txt", ""] {
            assert!(!is_media(Path::new(name)), "{name}");
        }
    }

    #[test]
    fn a_file_becomes_what_the_speech_engine_takes() {
        let mut file = AudioFile::open(&tone("tone.m4a"), "tone.m4a").expect("open");
        let mut sound = Vec::new();
        let cut = pour(&mut file, |speech| {
            sound.extend_from_slice(speech);
            Ok(())
        });
        assert_eq!(cut, Ok(false));
        let seconds = sound.len() as f64 / f64::from(PcmFormat::SPEECH.rate);
        assert!((1.15..1.4).contains(&seconds), "{seconds} s");
    }

    #[test]
    fn it_stops_when_the_recording_is_full_or_fails() {
        for (answer, expected) in [
            (Refused::Full, Ok(true)),
            (Refused::Failed("no space".into()), Err("no space".into())),
        ] {
            let mut file = AudioFile::open(&tone("tone.mp3"), "tone.mp3").expect("open");
            let mut answer = Some(answer);
            let cut = pour(&mut file, |_| {
                Err(answer.take().expect("nothing after the end"))
            });
            assert_eq!(cut, expected);
        }
    }

    #[test]
    fn one_file_is_transcribed_once_at_a_time() {
        let job = Running::begin("file-a").expect("free");
        assert!(Running::begin("file-a").is_err());
        assert!(Running::begin("file-b").is_ok());
        assert!(!job.is_cancelled());
        drop(job);
        assert!(Running::begin("file-a").is_ok());
    }
}
