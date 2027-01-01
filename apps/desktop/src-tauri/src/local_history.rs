//! Durable local recordings: write audio before inference; retain errors for retry.
//!
//! Each recording is `{id}.json` (the note) beside `{id}.wav` or `{id}.opus`
//! (its audio). Notes that came through sync have no audio file: recordings
//! do not sync, so everything here copes with a note that has none.
//!
//! What only this device knows about a recording (the text as it was pasted,
//! the app it went to) is in the same file, as `Local`. The sync engine never
//! reads it, and a version that comes through sync keeps it.
use super::{
    streaming::{spoken_start::StartWords, Stays},
    sync::Hlc,
};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::{
    collections::{HashMap, HashSet, VecDeque},
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard},
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{Emitter, Manager};

mod note_versions;
pub mod notes;
pub mod summary;
pub mod tags;
pub mod trash;
pub mod usage;

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Capture {
    pub id: String,
    pub created_at_ms: u64,
    pub duration_ms: u64,
    pub transcript: Option<String>,
    pub error: Option<String>,
    pub language: Option<String>,
    /// Timed segments from the engine, or as edited in the studio. Records
    /// written before segments were stored simply have none.
    #[serde(default)]
    pub segments: Vec<super::WhisperSegment>,
    // The fields below are those a synced note (note/1) carries beyond a
    // recording's. They are kept as received; recordings made here before
    // sync have none of them.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub refined_text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mode: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pinned: Option<bool>,
    /// The app that made the note ("desktop" or "mobile"); absent: this one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub origin: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    /// On a conflict copy: the note it was copied from.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub conflict_of: Option<String>,
    /// When the text last changed (ms).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub updated_at_ms: Option<u64>,
    /// The note's version for sync, stamped on every change while sync is on.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hlc: Option<Hlc>,
    /// Fields of a synced note that this version does not know, kept as they
    /// are so that no device drops another's data.
    #[serde(default, skip_serializing_if = "Map::is_empty")]
    pub extra: Map<String, Value>,
    #[serde(flatten)]
    pub local: Local,
}

/// What this device alone keeps about a recording. Where somebody writes is
/// nobody else's business, so none of it is part of the synced note, and a
/// change to it gives the note no new version.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Local {
    /// "dictation", "recording", "file" or "call". Older records do not say.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
    /// When a transcript from a file of another app came in: it can be much
    /// older, and is kept as long as what was recorded here on that day.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub added_at_ms: Option<u64>,
    /// A text that was put together in the Studio from several recordings, or
    /// typed there. It never had a sound of its own.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub composed: Option<bool>,
    /// The text as it left Sonolect: after the rules, the dictionary, the
    /// snippets and the clean-up.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub final_text: Option<String>,
    /// The transcript was changed after `final_text` was made from it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub final_is_older: Option<bool>,
    /// The name of the app the text went to.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub app: Option<String>,
    /// "pasted" or "copied".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub outcome: Option<String>,
    /// How the text was written: "rules", or the level of the clean-up.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub writing: Option<String>,
    /// A program of the user's own changed it after that.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub by_program: Option<bool>,
    /// It was written as a command, into a terminal.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub as_command: Option<bool>,
    /// How many words `final_text` has.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub words: Option<u32>,
    /// The chosen speech service did not answer, and the local model wrote
    /// this down.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub took_over: Option<bool>,
    /// The text before the recording was last transcribed again, or before an
    /// edit took the place of a refined text.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub previous: Option<Previous>,
    /// What the user wrote down during a call, or added to it later.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub own_notes: Option<String>,
    /// What the two sides of a call are called in its text.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sides: Option<Sides>,
    /// The event of the user's calendar that a call belongs to. The people in
    /// it have not said that their names may go anywhere.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub event: Option<Event>,
    /// A call that still goes on, or whose last words are being written down:
    /// what is there is no finished note yet. A crash leaves it behind, until
    /// the next start (see `Library::end_calls`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub in_progress: Option<bool>,
    /// All languages of a recording with more than one, the main one first.
    /// `language` names that one, for older versions and other devices.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub languages: Vec<String>,
    /// The speech model wrote down in English what was said in `language`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub in_english: Option<bool>,
    /// The words that started it, when its sound begins with them: they are no
    /// part of its text.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start_words: Option<StartWords>,
    /// The first version of the note that has the text it has now, when a
    /// later one only has other tags, say. Without it, that is the last one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text_since: Option<Hlc>,
    /// What a later version of Sonolect wrote here. It is kept as it is, for
    /// somebody who goes back to this version for a while.
    #[serde(flatten)]
    pub later: Map<String, Value>,
}

/// The names of the two sides of a call, in the language it was recorded in.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Sides {
    pub you: String,
    pub others: String,
}

/// An event of a calendar: its title is also the one of the call, until the
/// user gives another.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Event {
    pub title: String,
    pub start_ms: u64,
    pub end_ms: u64,
    /// Who is invited, by name.
    pub people: Vec<String>,
}

/// More are no help when a voice gets its name.
const MOST_PEOPLE: usize = 20;

impl Event {
    /// As it is kept, or nothing when it has no title.
    pub(super) fn tidy(self) -> Option<Self> {
        let mut people: Vec<String> = vec![];
        for name in &self.people {
            if let Some(name) = one_line(name, MAX_SPEAKER_CHARS) {
                if people.len() < MOST_PEOPLE && !people.contains(&name) {
                    people.push(name);
                }
            }
        }
        Some(Self {
            title: one_line(&self.title, MAX_TITLE_CHARS)?,
            people,
            ..self
        })
    }
}

/// A text that another one took the place of.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Previous {
    transcript: String,
    segments: Vec<super::WhisperSegment>,
    #[serde(skip_serializing_if = "Option::is_none")]
    language: Option<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    languages: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    in_english: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    final_is_older: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    took_over: Option<bool>,
    /// The text that the phone made of it, which is shown in its place.
    #[serde(skip_serializing_if = "Option::is_none")]
    refined_text: Option<String>,
    /// The text that went out then, where a new one took its place as well.
    /// Without it, the text that went out stayed the same.
    #[serde(rename = "final", skip_serializing_if = "Option::is_none")]
    written: Option<Written>,
    /// One from before it. Nothing here can make a refined text again, so it
    /// is not given up for the next change.
    #[serde(skip_serializing_if = "Option::is_none")]
    older: Option<Box<Previous>>,
}

/// A text as it left Sonolect, and how it was written (see `Local`).
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Written {
    #[serde(skip_serializing_if = "Option::is_none")]
    text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    writing: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    by_program: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    words: Option<u32>,
}

impl Written {
    fn of(local: &Local) -> Self {
        Self {
            text: local.final_text.clone(),
            writing: local.writing.clone(),
            by_program: local.by_program,
            words: local.words,
        }
    }
}

impl Previous {
    /// The texts of `record`, before others take their place, and behind them
    /// what was set aside earlier and holds a refined text.
    fn of(record: &Capture) -> Self {
        Self {
            older: record.local.previous.clone().and_then(Self::if_refined),
            transcript: record.transcript.clone().unwrap_or_default(),
            segments: record.segments.clone(),
            language: record.language.clone(),
            languages: record.local.languages.clone(),
            in_english: record.local.in_english,
            final_is_older: record.local.final_is_older,
            took_over: record.local.took_over,
            refined_text: record.refined_text.clone(),
            written: None,
        }
    }

    /// Those of it and of the ones behind it that hold a refined text.
    fn if_refined(mut self) -> Option<Box<Self>> {
        let older = self.older.take().and_then(|older| older.if_refined());
        if self.refined_text.is_none() {
            return older;
        }
        self.older = older;
        Some(Box::new(self))
    }

    /// Whether neither it nor one behind it has a word.
    fn says_nothing(&self) -> bool {
        let written = self.written.as_ref().and_then(|one| one.text.as_deref());
        is_blank(Some(&self.transcript))
            && is_blank(self.refined_text.as_deref())
            && is_blank(written)
            && self.older.as_deref().is_none_or(Self::says_nothing)
    }

    /// Puts `last` behind all of them.
    fn followed_by(mut self, last: Self) -> Self {
        self.older = Some(Box::new(match self.older.take() {
            Some(older) => older.followed_by(last),
            None => last,
        }));
        self
    }
}

impl Capture {
    /// Whether it was dictated into another app, on this computer.
    pub(super) fn is_dictation(&self) -> bool {
        self.local.kind.as_deref() == Some("dictation")
    }
}

fn is_blank(text: Option<&str>) -> bool {
    text.is_none_or(|text| text.trim().is_empty())
}

/// The device of a version that a note without one has here.
const NO_DEVICE: &str = "here";

/// The version of a note, or its time while it has none.
fn version_of(record: &Capture) -> Hlc {
    record.hlc.clone().unwrap_or_else(|| Hlc {
        t: record.updated_at_ms.unwrap_or(record.created_at_ms),
        c: 0,
        d: NO_DEVICE.into(),
    })
}

/// Writes into `record`, which takes the place of `saved`, since which version
/// it has its text: what the studio changes and shows of it.
fn note_text_version(saved: &Capture, record: &mut Capture) {
    let same = saved.transcript == record.transcript
        && saved.refined_text == record.refined_text
        && saved.segments == record.segments;
    record.local.text_since = same.then(|| {
        let since = saved.local.text_since.clone();
        since.unwrap_or_else(|| version_of(saved))
    });
}

impl Local {
    pub(super) fn is_in_progress(&self) -> bool {
        self.in_progress == Some(true)
    }

    /// The transcript no longer says what was pasted.
    fn transcript_changed(&mut self) {
        if self.final_text.is_some() {
            self.final_is_older = Some(true);
        }
    }
}

/// One change to the saved records at a time, so a note that arrives through
/// sync and a change made on this device never interleave.
static RECORDS: Mutex<()> = Mutex::new(());

pub(super) fn lock() -> MutexGuard<'static, ()> {
    RECORDS
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// Where this device keeps its recordings, and its sync folder when the
/// build syncs.
pub(super) struct Library {
    captures: PathBuf,
    /// Where deleted recordings wait to be restored (see `trash`).
    trash: PathBuf,
    sync: Option<PathBuf>,
}

impl Library {
    pub(super) fn open(app: &tauri::AppHandle) -> Result<Self, String> {
        Ok(Self {
            captures: directory(app)?,
            trash: trash::directory(app)?,
            sync: super::sync::folder(app),
        })
    }

    /// The recordings in `captures`, on a device that does not sync.
    #[cfg(test)]
    pub(super) fn at(captures: &Path) -> Self {
        Self {
            captures: captures.to_owned(),
            trash: captures.join("trash"),
            sync: None,
        }
    }

    /// Saves a change made on this device. While sync is on it gets a new
    /// version, so it reaches the other devices and wins over the one it
    /// replaces; while sync is off the version is dropped, and the engine
    /// dates the note by its own times when sync starts.
    fn save_local(&self, capture: &mut Capture) -> Result<(), String> {
        if let Some(saved) = read_record(&self.captures, &capture.id) {
            note_text_version(&saved, capture);
        }
        capture.hlc = self.sync.as_deref().and_then(|sync| {
            super::sync::local_stamp(sync, capture.hlc.as_ref(), super::sync::now_ms())
        });
        store(&self.captures, capture)
    }
}

/// Creates a user-private directory (mode 0700 on Unix so other local accounts
/// cannot list or read recordings, transcripts, sync state, or temp TTS files).
pub(super) fn create_private_dir(path: &Path) -> std::io::Result<()> {
    fs::create_dir_all(path)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(path, fs::Permissions::from_mode(0o700))?;
    }
    Ok(())
}

/// Creates a user-private file (mode 0600 on Unix).
pub(super) fn create_private_file(path: &Path) -> std::io::Result<fs::File> {
    let mut options = fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    options.open(path)
}

pub(super) fn directory(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let directory = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("captures");
    create_private_dir(&directory).map_err(|e| e.to_string())?;
    Ok(directory)
}
/// Recording ids: this device's own (digits and '-') and those of synced
/// notes, `[A-Za-z0-9_-]{1,64}`. Nothing else, so a path never leaves the
/// folder.
pub(super) fn valid_id(id: &str) -> Result<(), String> {
    if id.is_empty()
        || id.len() > 64
        || !id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err("Invalid recording ID.".into());
    }
    Ok(())
}

/// Names Windows keeps for devices ("CON", "NUL", "COM1", with any
/// extension). A note with such an id cannot be a file there, so no desktop
/// stores one.
fn reserved_name(id: &str) -> bool {
    let name = id.to_ascii_uppercase();
    matches!(name.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (name.len() == 4
            && (name.starts_with("COM") || name.starts_with("LPT"))
            && name.as_bytes()[3].is_ascii_digit())
}

/// Writes `bytes` to `temp`, then puts it in the place of `path`. The bytes
/// are on the disk before the rename, so a crash or a power cut leaves the
/// old file or the new one, never an empty or half-written one.
pub(super) fn replace_file(temp: &Path, path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut file = create_private_file(temp)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    drop(file);
    // Rename replaces atomically on supported desktop filesystems.
    fs::rename(temp, path)
}

/// Writes a record whole or not at all.
fn store(directory: &Path, capture: &Capture) -> Result<(), String> {
    let path = directory.join(format!("{}.json", capture.id));
    let temp = directory.join(format!("{}.json.tmp", capture.id));
    let bytes = serde_json::to_vec(capture).map_err(|e| e.to_string())?;
    replace_file(&temp, &path, &bytes).map_err(|e| e.to_string())
}

/// What a change to a recording answers once the user has deleted it.
pub(super) const NOT_IN_LIBRARY: &str = "This recording is no longer in your library.";

/// Sent to the webview after a note changes on this device while sync is on,
/// so the change reaches the other devices soon.
pub const LOCAL_CHANGE_EVENT: &str = "sync-local-change";

fn changed_here(app: &tauri::AppHandle, library: &Library) {
    if library.sync.as_deref().is_some_and(super::sync::is_on) {
        let _ = app.emit(LOCAL_CHANGE_EVENT, ());
    }
}

/// The same after `capture` was saved. A call that goes on is not sent yet.
fn saved_here(app: &tauri::AppHandle, library: &Library, capture: &Capture) {
    if !capture.local.is_in_progress() {
        changed_here(app, library);
    }
}

/// Gives a call the event of the calendar it belongs to (see
/// `Library::save_event`).
pub(super) fn keep_event(
    app: &tauri::AppHandle,
    id: &str,
    event: Option<Event>,
) -> Result<Capture, String> {
    let library = Library::open(app)?;
    let (capture, changed) = library.save_event(id, event)?;
    if changed {
        saved_here(app, &library, &capture);
    }
    Ok(capture)
}

/// Saves a recording made or changed on this device.
pub(super) fn write_record(app: &tauri::AppHandle, capture: &mut Capture) -> Result<(), String> {
    let library = Library::open(app)?;
    {
        let _records = lock();
        library.save_local(capture)?;
    }
    saved_here(app, &library, capture);
    Ok(())
}

/// Saves a recording made on this device once it is transcribed, unless the
/// user deleted it meanwhile (see `Library::save_if_kept`). Returns whether
/// it was saved.
pub(super) fn write_record_if_kept(
    app: &tauri::AppHandle,
    capture: &mut Capture,
) -> Result<bool, String> {
    let library = Library::open(app)?;
    let kept = library.save_if_kept(capture)?;
    if kept {
        saved_here(app, &library, capture);
    }
    Ok(kept)
}

impl Library {
    /// Saves a recording made on this device whose record was saved before
    /// it was transcribed, unless that record is gone: the user deleted the
    /// note, or all their data, while it was transcribed. A deleted note
    /// does not come back, and its delete still reaches the other devices.
    /// Returns whether it was saved.
    pub(super) fn save_if_kept(&self, capture: &mut Capture) -> Result<bool, String> {
        let _records = lock();
        let path = self.captures.join(format!("{}.json", capture.id));
        // Only a record known to be gone counts as deleted.
        if matches!(path.try_exists(), Ok(false)) {
            return Ok(false);
        }
        // Written down, chosen or named while it was transcribed.
        if let Some(saved) = read_record(&self.captures, &capture.id) {
            tags::keep(&saved, capture);
            capture.title = saved.title;
            capture.local.own_notes = saved.local.own_notes;
            capture.local.event = saved.local.event;
        }
        self.save_local(capture)?;
        Ok(true)
    }

    /// Changes a saved record, read again under the lock so that a synced
    /// change that arrived meanwhile (a long transcription, say) is kept.
    /// A record that is gone is made by `missing`, or stays gone when that
    /// gives none: the answer is then `None`. Otherwise it says whether the
    /// note changed: a change to what only this device keeps (the error of a
    /// Retry that failed, `Local`) is saved as it is, with no new version, so
    /// it neither reaches the other devices nor wins over their edits.
    fn change<T>(
        &self,
        id: &str,
        missing: impl FnOnce() -> Option<Capture>,
        change: impl FnOnce(&mut Capture) -> T,
    ) -> Result<Option<(T, bool)>, String> {
        let _records = lock();
        let Some(mut record) = read_record(&self.captures, id).or_else(missing) else {
            return Ok(None);
        };
        let before = record.clone();
        let outcome = change(&mut record);
        let changed = Capture {
            error: before.error.clone(),
            local: before.local.clone(),
            ..record.clone()
        } != before;
        if changed {
            record.updated_at_ms = Some(super::sync::now_ms());
            self.save_local(&mut record)?;
        } else {
            store(&self.captures, &record)?;
        }
        Ok(Some((outcome, changed)))
    }

    /// Saves what the user wrote down in a call. Notes never bring back a
    /// call that was deleted: they arrive some moments after they were
    /// written.
    pub(super) fn save_own_notes(&self, id: &str, notes: Option<String>) -> Result<(), String> {
        valid_id(id)?;
        self.change(id, || None, |record| record.local.own_notes = notes)?
            .map(drop)
            .ok_or_else(|| NOT_IN_LIBRARY.into())
    }

    /// Gives a call the event it belongs to, or takes it away. The title
    /// follows, unless the user has given one. Like notes, this never brings
    /// back a call that was deleted. Returns the note and whether it changed
    /// for the other devices too.
    pub(super) fn save_event(
        &self,
        id: &str,
        event: Option<Event>,
    ) -> Result<(Capture, bool), String> {
        valid_id(id)?;
        let give = |record: &mut Capture| {
            let given = record.local.event.take().map(|event| event.title);
            if record.title.is_none() || record.title == given {
                record.title = event.as_ref().map(|event| event.title.clone());
            }
            record.local.event = event;
            record.clone()
        };
        self.change(id, || None, give)?
            .ok_or_else(|| NOT_IN_LIBRARY.into())
    }

    /// The calls among `ids` that still say they go on although they do not,
    /// because of a crash or a disk that was full, are notes like any other
    /// from now on, as long as their sound. `goes_on` is asked under the
    /// lock: a call is known to go on before its record is there. Returns how
    /// many there were.
    pub(super) fn end_calls(&self, ids: &[String], goes_on: impl Fn(&str) -> bool) -> usize {
        ids.iter()
            .filter(|id| {
                read_record(&self.captures, id).is_some_and(|record| record.local.is_in_progress())
            })
            .filter(|id| {
                let ended = self.change(
                    id,
                    || None,
                    |record| {
                        let over = !goes_on(id);
                        if over {
                            record.local.in_progress = None;
                            let length = super::streaming::calls::length_ms(&self.captures, id);
                            record.duration_ms = record.duration_ms.max(length);
                        }
                        over
                    },
                );
                matches!(ended, Ok(Some((true, _))))
            })
            .count()
    }
}

/// See `Library::end_calls`.
pub(super) fn end_calls(app: &tauri::AppHandle, ids: &[String], goes_on: impl Fn(&str) -> bool) {
    if let Ok(library) = Library::open(app) {
        if library.end_calls(ids, goes_on) > 0 {
            changed_here(app, &library);
        }
    }
}

/// Looks after the text a recording had before it was transcribed again: a
/// text that takes its place leaves the old one in `previous`, and an attempt
/// that failed leaves everything as it was. Its error is only kept when the
/// recording had one already; otherwise the caller says it.
fn keep_replaced_text(before: &Capture, record: &mut Capture) {
    let Some(old) = before
        .transcript
        .as_deref()
        .filter(|text| !text.trim().is_empty())
    else {
        return;
    };
    if record.error.is_some() {
        let error = before.error.as_ref().and(record.error.take());
        *record = Capture {
            error,
            ..before.clone()
        };
        return;
    }
    if same_words(old, record.transcript.as_deref().unwrap_or_default()) {
        return;
    }
    record.local.previous = Some(Previous::of(before));
    record.local.transcript_changed();
    // The phone shows the refined text of a note that has one, and this one
    // was made from the text before: it is kept with it.
    record.refined_text = None;
}

/// Changes the saved record of a recording that was transcribed again (see
/// `Library::change` and `keep_replaced_text`).
pub(super) fn change_record<T>(
    app: &tauri::AppHandle,
    id: &str,
    missing: impl FnOnce() -> Option<Capture>,
    change: impl FnOnce(&mut Capture) -> T,
) -> Result<Option<T>, String> {
    let library = Library::open(app)?;
    let transcribed_again = |record: &mut Capture| {
        let before = record.clone();
        let outcome = change(record);
        keep_replaced_text(&before, record);
        outcome
    };
    let Some((outcome, changed)) = library.change(id, missing, transcribed_again)? else {
        return Ok(None);
    };
    if changed {
        changed_here(app, &library);
    }
    Ok(Some(outcome))
}

/// The saved record of one recording, when it exists and can be read.
pub(super) fn read_record(directory: &Path, id: &str) -> Option<Capture> {
    let data = fs::read(directory.join(format!("{id}.json"))).ok()?;
    serde_json::from_slice(&data).ok()
}

/// The sound of a recording: as WAV, as Opus and as a high-quality Opus copy
/// made while recording (`hq.opus`). A call has each of its sides as well.
/// Then what an interruption can leave half written.
pub(super) const SOUND_FILES: [&str; 11] = [
    "wav",
    "opus",
    "hq.opus",
    "opus.tmp",
    "mix.tmp",
    "you.wav",
    "you.opus",
    "you.opus.tmp",
    "others.wav",
    "others.opus",
    "others.opus.tmp",
];

/// The files a recording can have besides its record.
fn recording_files() -> impl Iterator<Item = &'static str> {
    SOUND_FILES.into_iter().chain(["json.tmp"])
}

/// Removes a recording's files: its audio, their leftovers and its record,
/// the record last, so a recording that could not be removed whole stays in
/// the library.
fn delete_recording(directory: &Path, id: &str) -> Result<(), String> {
    for extension in recording_files().chain(["json"]) {
        let path = directory.join(format!("{id}.{extension}"));
        if path.exists() {
            fs::remove_file(path).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

/// Throws away a recording that never joined the library (cancelled, or
/// without audio). Unlike a delete, nothing is told to the other devices.
pub(super) fn discard(app: &tauri::AppHandle, id: &str) -> Result<(), String> {
    valid_id(id)?;
    let directory = directory(app)?;
    let _records = lock();
    delete_recording(&directory, id)
}

pub fn process(
    app: &tauri::AppHandle,
    payload: super::WhisperPayload,
    id: Option<String>,
) -> Result<super::WhisperResult, String> {
    process_with(app, payload, id, |payload| {
        super::local_engine::transcribe(app, payload)
    })
}
pub fn process_with(
    app: &tauri::AppHandle,
    payload: super::WhisperPayload,
    id: Option<String>,
    transcribe: impl FnOnce(super::WhisperPayload) -> Result<super::WhisperResult, String>,
) -> Result<super::WhisperResult, String> {
    let library = Library::open(app)?;
    library.record_and_transcribe(payload, id, transcribe, || changed_here(app, &library))
}

impl Library {
    /// Saves a recording, marked for retry, then transcribes it and saves
    /// what came of it. `saved` runs after each save. A note the user
    /// deletes while it is transcribed stays deleted: its text is still
    /// answered, without a saved recording to point to.
    fn record_and_transcribe(
        &self,
        payload: super::WhisperPayload,
        id: Option<String>,
        transcribe: impl FnOnce(super::WhisperPayload) -> Result<super::WhisperResult, String>,
        saved: impl Fn(),
    ) -> Result<super::WhisperResult, String> {
        if payload.audio_bytes.is_empty() || payload.audio_bytes.len() > 5_800_044 {
            return Err("Invalid recording size.".into());
        }
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|e| e.to_string())?;
        let id = id.unwrap_or_else(|| format!("{}-{}", now.as_nanos(), std::process::id()));
        valid_id(&id)?;
        let _hold = super::compact_audio::hold(&id);
        let wav = self.captures.join(format!("{id}.wav"));
        fs::write(wav, &payload.audio_bytes).map_err(|e| format!("Cannot save recording: {e}"))?;
        let mut record = Capture {
            id,
            created_at_ms: now.as_millis() as u64,
            duration_ms: payload.duration_ms,
            transcript: None,
            error: Some("Processing was interrupted. Retry this recording.".into()),
            language: payload.language.clone(),
            ..Default::default()
        };
        {
            let _records = lock();
            self.save_local(&mut record)?;
        }
        saved();
        let mut result = transcribe(payload);
        match &mut result {
            Ok(output) => {
                record.transcript = Some(output.text.clone());
                record.error = None;
                record.language = output.language.clone();
                record.local.languages.clone_from(&output.languages);
                record.segments = output.segments.clone();
            }
            Err(error) => record.error = Some(error.clone()),
        }
        if self.save_if_kept(&mut record)? {
            saved();
            if let Ok(output) = &mut result {
                output.capture_id = Some(record.id.clone());
            }
        }
        result
    }
}
/// A recording as the library lists it.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Listed {
    #[serde(flatten)]
    capture: Capture,
    /// False for a note that came through sync (recordings do not sync), or
    /// one whose audio is gone: it cannot be played or transcribed again.
    has_audio: bool,
}

/// The records as they were last read, by file name. Reading thousands of
/// files takes seconds; the folder says in one go which of them changed.
#[derive(Default)]
struct Shelf(HashMap<String, Shelved>);

struct Shelved {
    modified: Option<SystemTime>,
    size: u64,
    capture: Capture,
}

impl Shelf {
    /// The record in `entry`, read again only if the file changed.
    fn read(&mut self, name: &str, entry: &fs::DirEntry) -> Option<&Capture> {
        let metadata = entry.metadata().ok();
        let modified = metadata.as_ref().and_then(|m| m.modified().ok());
        let size = metadata.map_or(0, |m| m.len());
        let known = self.0.get(name).is_some_and(|shelved| {
            modified.is_some() && shelved.modified == modified && shelved.size == size
        });
        if !known {
            self.0.remove(name);
            let capture = serde_json::from_slice(&fs::read(entry.path()).ok()?).ok()?;
            self.0.insert(
                name.to_owned(),
                Shelved {
                    modified,
                    size,
                    capture,
                },
            );
        }
        self.0.get(name).map(|shelved| &shelved.capture)
    }
}

/// Taken after `RECORDS` where both are needed.
static SHELF: Mutex<Option<Shelf>> = Mutex::new(None);

fn with_shelf<T>(read: impl FnOnce(&mut Shelf) -> T) -> T {
    let mut shelf = SHELF
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    read(shelf.get_or_insert_with(Shelf::default))
}

fn list_directory(
    directory: &Path,
    live: &[String],
    shelf: &mut Shelf,
) -> Result<Vec<Listed>, String> {
    let mut records = vec![];
    let mut names = HashSet::new();
    for entry in fs::read_dir(directory).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let Ok(name) = entry.file_name().into_string() else {
            continue;
        };
        if name.ends_with(".json") {
            records.push((name, entry));
        } else {
            names.insert(name);
        }
    }
    let mut captures = Vec::with_capacity(records.len());
    let mut listed = HashSet::with_capacity(records.len());
    for (name, entry) in &records {
        let Some(capture) = shelf.read(name, entry) else {
            continue;
        };
        listed.insert(name.as_str());
        if live.contains(&capture.id) {
            continue;
        }
        let stem = name.trim_end_matches(".json");
        captures.push(Listed {
            capture: capture.clone(),
            // A call that a crash cut short has only its two sides yet.
            has_audio: [
                "wav",
                "opus",
                "you.wav",
                "you.opus",
                "others.wav",
                "others.opus",
            ]
            .iter()
            .any(|extension| names.contains(&format!("{stem}.{extension}"))),
        });
    }
    // What is deleted leaves the memory too.
    shelf.0.retain(|name, _| listed.contains(name.as_str()));
    captures.sort_by_key(|listed| std::cmp::Reverse(listed.capture.created_at_ms));
    Ok(captures)
}

/// Off the main thread, as every command here that reads or writes the
/// saved records: a large library takes a while to read.
#[tauri::command(async)]
pub fn list_local_captures(app: tauri::AppHandle) -> Result<Vec<Listed>, String> {
    let directory = directory(&app)?;
    // The recording in progress joins the library once it is finished.
    let live = super::streaming::live_ids();
    with_shelf(|shelf| list_directory(&directory, &live, shelf))
}

/// The text of the last dictation, to paste or copy it again after a restart.
/// Not the whole library, which can be large.
#[tauri::command(async)]
pub fn last_dictation(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let live = super::streaming::live_ids();
    let captures = with_shelf(|shelf| list_directory(&directory(&app)?, &live, shelf))?;
    Ok(last_text(captures))
}

fn last_text(newest_first: Vec<Listed>) -> Option<String> {
    let last = newest_first
        .into_iter()
        .map(|listed| listed.capture)
        .find(|capture| {
            capture
                .local
                .final_text
                .as_deref()
                .is_some_and(|text| !text.trim().is_empty())
        })?;
    // The user has corrected it since, in the Studio.
    let corrected = last.local.final_is_older == Some(true);
    last.transcript
        .filter(|text| corrected && !text.trim().is_empty())
        .or(last.local.final_text)
}

/// How the audio of a recording is asked for.
#[derive(Clone, Copy, Debug, PartialEq)]
enum AudioRead {
    /// Every recording as WAV, for a webview that cannot play Ogg Opus.
    Wav,
    /// A compressed recording as its Ogg Opus file, for one that can.
    Ogg,
    /// The file the recording is kept in, to be saved elsewhere.
    File,
}
/// "wav" (the default when not given), "ogg" or "file".
fn audio_read(format: Option<&str>) -> Result<AudioRead, String> {
    match format {
        None | Some("wav") => Ok(AudioRead::Wav),
        Some("ogg") => Ok(AudioRead::Ogg),
        Some("file") => Ok(AudioRead::File),
        Some(_) => Err("Invalid audio format.".into()),
    }
}
/// The saved audio of one recording, as a raw binary response, so the studio
/// can play it back and jump to a segment. With `format` "ogg", a compressed
/// recording comes as its Ogg Opus file, for a webview that plays it; with
/// "wav" (the default) every recording comes as WAV. With "file" it comes as
/// it is kept, its Opus file when it has one, so "Save audio" can save it
/// (a high-quality recording, say) without converting it.
#[tauri::command]
pub async fn read_local_capture_audio(
    app: tauri::AppHandle,
    id: String,
    format: Option<String>,
) -> Result<tauri::ipc::Response, String> {
    valid_id(&id)?;
    let read = audio_read(format.as_deref())?;
    tauri::async_runtime::spawn_blocking(move || {
        let directory = directory(&app)?;
        super::streaming::calls::mix_if_missing(&directory, &id)?;
        match read {
            AudioRead::Wav => super::compact_audio::read_for_playback(&directory, &id, false),
            AudioRead::Ogg => super::compact_audio::read_for_playback(&directory, &id, true),
            AudioRead::File => super::compact_audio::read_saved_file(&directory, &id),
        }
        .map(tauri::ipc::Response::new)
    })
    .await
    .map_err(|e| e.to_string())?
}

const MAX_EDIT_TRANSCRIPT_BYTES: usize = 2_000_000;
const MAX_EDIT_SEGMENTS: usize = 20_000;
const MAX_SPEAKER_CHARS: usize = 80;

/// Checks an edited transcript before it replaces the saved one, and tidies
/// the speaker labels.
fn validated_edit(
    transcript: String,
    segments: Vec<super::WhisperSegment>,
) -> Result<(String, Vec<super::WhisperSegment>), String> {
    let segment_bytes: usize = segments.iter().map(|segment| segment.text.len()).sum();
    if transcript.len() > MAX_EDIT_TRANSCRIPT_BYTES
        || segment_bytes > MAX_EDIT_TRANSCRIPT_BYTES
        || segments.len() > MAX_EDIT_SEGMENTS
    {
        return Err("The edited transcript is too large to save.".into());
    }
    let mut cleaned = Vec::with_capacity(segments.len());
    for mut segment in segments {
        if segment.end_ms < segment.start_ms {
            return Err("A segment ends before it starts.".into());
        }
        segment.speaker = match segment.speaker.as_deref().map(str::trim) {
            None | Some("") => None,
            Some(speaker) if speaker.chars().count() > MAX_SPEAKER_CHARS => {
                return Err("Speaker names can have up to 80 characters.".into());
            }
            Some(speaker) => Some(speaker.to_owned()),
        };
        cleaned.push(segment);
    }
    Ok((transcript, cleaned))
}

/// The version of a note the studio opened (its HLC then, or none).
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EditBase {
    #[serde(default)]
    hlc: Option<Hlc>,
}

/// What a studio save did.
#[derive(Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EditSaved {
    /// The note's version now: the studio's next base.
    #[serde(skip_serializing_if = "Option::is_none")]
    hlc: Option<Hlc>,
    /// The version the studio never saw, kept as a conflict copy.
    #[serde(skip_serializing_if = "Option::is_none")]
    conflict_copy: Option<String>,
}

fn base36(mut value: u64) -> String {
    let mut digits = vec![];
    loop {
        digits.push(char::from_digit((value % 36) as u32, 36).unwrap_or('0'));
        value /= 36;
        if value == 0 {
            break;
        }
    }
    digits.iter().rev().collect()
}

/// sync-core's `conflictCopyId`: the id of the copy of note `id` whose
/// version `loser` lost, the same on every device.
fn conflict_copy_id(id: &str, loser: &Hlc) -> String {
    let counter = if loser.c > 0 {
        format!("x{}", base36(loser.c))
    } else {
        String::new()
    };
    let device: String = loser.d.chars().take(4).collect();
    let suffix = format!("-c{}{counter}{device}", base36(loser.t));
    let keep = 64usize.saturating_sub(suffix.len()).max(1);
    let mut copy: String = id.chars().take(keep).collect();
    copy.push_str(&suffix);
    copy.chars().take(64).collect()
}

/// Segments the studio sends back carry only what it edits. Fields it does
/// not know (another version's, kept as `extra`) come back from the saved
/// segment with the same timings.
fn keep_segment_extras(saved: &[super::WhisperSegment], edited: &mut [super::WhisperSegment]) {
    // The saved segments with each timing, in order: each edited segment
    // takes the first one not taken yet.
    let mut timed: HashMap<(u64, u64), VecDeque<usize>> = HashMap::new();
    for (index, old) in saved.iter().enumerate() {
        timed
            .entry((old.start_ms, old.end_ms))
            .or_default()
            .push_back(index);
    }
    for segment in edited {
        let Some(index) = timed
            .get_mut(&(segment.start_ms, segment.end_ms))
            .and_then(VecDeque::pop_front)
        else {
            continue;
        };
        for (key, value) in &saved[index].extra {
            segment
                .extra
                .entry(key.clone())
                .or_insert_with(|| value.clone());
        }
    }
}

/// Whether two transcripts say the same words, whatever the spacing. The
/// studio does not send a note's text back as it was stored: it splits a
/// text without timings into sentences, trims each segment and joins them
/// with blank lines (a recording's own text joins them with a space), so a
/// save that only names a speaker still changes the whitespace.
fn same_words(saved: &str, edited: &str) -> bool {
    saved.split_whitespace().eq(edited.split_whitespace())
}

/// Whether the text of `record` is still the one the studio opened as `base`.
/// Its version alone does not say so: a tag or a summary gives it a new one.
fn is_text_of(record: &Capture, base: &EditBase) -> bool {
    if base.hlc == record.hlc {
        return true;
    }
    match (&base.hlc, &record.local.text_since) {
        (Some(base), Some(since)) => base.order(since).is_ge(),
        (None, Some(since)) => since.d == NO_DEVICE,
        (_, None) => false,
    }
}

/// Saves a studio edit. With a `base` (the version the studio opened), a
/// text that sync changed meanwhile is not overwritten unseen: the edit
/// becomes the note, as the latest change, and the version the studio never
/// showed is kept as a conflict copy, as the sync engine keeps the losing
/// side of two edits.
fn update_record(
    library: &Library,
    id: &str,
    transcript: String,
    segments: Vec<super::WhisperSegment>,
    base: Option<&EditBase>,
) -> Result<EditSaved, String> {
    let (transcript, mut segments) = validated_edit(transcript, segments)?;
    let _records = lock();
    let mut record = read_record(&library.captures, id).ok_or(NOT_IN_LIBRARY)?;
    let now = super::sync::now_ms();
    let conflict_copy = match base {
        Some(base) if !is_text_of(&record, base) => {
            let loser = version_of(&record);
            let mut copy = record.clone();
            copy.id = conflict_copy_id(id, &loser);
            copy.conflict_of = Some(id.to_owned());
            copy.error = None;
            copy.updated_at_ms = Some(now);
            library.save_local(&mut copy)?;
            Some(copy.id)
        }
        _ => None,
    };
    keep_segment_extras(&record.segments, &mut segments);
    // The studio edits the transcript, and the phone shows a note's refined
    // text when it has one. Once a word is edited here, that refined text
    // no longer says what the note says, so the phone shows the edit too. It
    // is kept with the text it was made from, and comes back with that. A
    // save that changes no word leaves it where it is.
    if !record
        .transcript
        .as_deref()
        .is_some_and(|saved| same_words(saved, &transcript))
    {
        if record.refined_text.is_some() {
            record.local.previous = Some(Previous::of(&record));
            record.refined_text = None;
        }
        record.local.transcript_changed();
    }
    record.transcript = Some(transcript);
    record.segments = segments;
    record.updated_at_ms = Some(now);
    library.save_local(&mut record)?;
    Ok(EditSaved {
        hlc: record.hlc,
        conflict_copy,
    })
}

/// Saves the transcript and segments edited in the studio back to a recording.
#[tauri::command(async)]
pub fn update_local_capture(
    app: tauri::AppHandle,
    id: String,
    transcript: String,
    segments: Vec<super::WhisperSegment>,
    base: Option<EditBase>,
) -> Result<EditSaved, String> {
    valid_id(&id)?;
    let library = Library::open(&app)?;
    let saved = update_record(&library, &id, transcript, segments, base.as_ref())?;
    changed_here(&app, &library);
    Ok(saved)
}

const MAX_TITLE_CHARS: usize = 200;
const MAX_APP_CHARS: usize = 120;
/// More than anybody types during a call.
const MAX_NOTES_CHARS: usize = 100_000;

/// What somebody wrote down, or nothing when it is empty.
pub(super) fn written_notes(text: &str) -> Option<String> {
    let text = text.trim_end();
    (!text.is_empty()).then(|| text.chars().take(MAX_NOTES_CHARS).collect())
}

/// One line without control characters, or nothing when none is left.
fn one_line(text: &str, longest: usize) -> Option<String> {
    let line: String = text
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .filter(|letter| !letter.is_control())
        .take(longest)
        .collect();
    (!line.is_empty()).then_some(line)
}

/// What became of a dictation once it was written down.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DictationResult {
    final_text: String,
    outcome: String,
    #[serde(default)]
    app: Option<String>,
    #[serde(default)]
    writing: Option<String>,
    #[serde(default)]
    by_program: bool,
    #[serde(default)]
    as_command: bool,
    #[serde(default)]
    words: Option<u32>,
}

fn dictation_ended(library: &Library, id: &str, result: DictationResult) -> Result<(), String> {
    let DictationResult {
        final_text,
        outcome,
        app,
        writing,
        by_program,
        as_command,
        words,
    } = result;
    if final_text.len() > MAX_EDIT_TRANSCRIPT_BYTES {
        return Err("The edited transcript is too large to save.".into());
    }
    if !["pasted", "copied"].contains(&outcome.as_str()) {
        return Err("Unknown outcome of a dictation.".into());
    }
    library
        .change(
            id,
            || None,
            |record| {
                let local = &mut record.local;
                local.kind = Some("dictation".into());
                local.final_text = Some(final_text);
                local.final_is_older = None;
                local.outcome = Some(outcome);
                local.app = app.and_then(|app| one_line(&app, MAX_APP_CHARS));
                local.writing = writing.and_then(|writing| one_line(&writing, 40));
                local.by_program = by_program.then_some(true);
                local.as_command = as_command.then_some(true);
                local.words = words;
            },
        )?
        .map(|_| ())
        .ok_or_else(|| NOT_IN_LIBRARY.into())
}

/// Keeps what was really pasted or copied beside what was said, for the
/// library. Only on this device: it says where the user writes.
#[tauri::command(async)]
pub fn save_dictation_result(
    app: tauri::AppHandle,
    id: String,
    result: DictationResult,
) -> Result<(), String> {
    valid_id(&id)?;
    dictation_ended(&Library::open(&app)?, &id, result)
}

/// A transcript that was made somewhere else.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Transcript {
    title: String,
    created_at_ms: u64,
    #[serde(default)]
    duration_ms: u64,
    #[serde(default)]
    language: Option<String>,
    transcript: String,
    #[serde(default)]
    segments: Vec<super::WhisperSegment>,
    /// Put together in the Studio, and not from a file.
    #[serde(default)]
    composed: bool,
}

/// How many files are taken in at once.
const MOST_TRANSCRIPTS: usize = 500;

/// Puts them into the library as recordings without a sound: all of them, or
/// none when one cannot be saved. Returns their ids, in the same order.
fn add_transcripts(library: &Library, added: Vec<Transcript>) -> Result<Vec<String>, String> {
    if added.len() > MOST_TRANSCRIPTS {
        return Err("These are too many files for one time.".into());
    }
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?;
    let mut records = Vec::with_capacity(added.len());
    for (index, added) in added.into_iter().enumerate() {
        let (transcript, segments) = validated_edit(added.transcript, added.segments)?;
        // Named like the recordings made here. No two of them are the same.
        let id = format!("{}-{}", now.as_nanos() + index as u128, std::process::id());
        let mut begun =
            super::streaming::begun(&id, added.created_at_ms, added.language, Some(""), None);
        begun.local.added_at_ms = Some(now.as_millis() as u64);
        if added.composed {
            begun.local.kind = Some("recording".into());
            begun.local.composed = Some(true);
        }
        // Another app may have made it from a dictation, and nobody can tell.
        begun.extra.remove("dictated");
        records.push(Capture {
            title: one_line(&added.title, MAX_TITLE_CHARS),
            duration_ms: added.duration_ms,
            transcript: Some(transcript),
            segments,
            error: None,
            ..begun
        });
    }
    let _records = lock();
    for (index, record) in records.iter_mut().enumerate() {
        if let Err(error) = library.save_local(record) {
            for record in &records[..=index] {
                let _ = delete_recording(&library.captures, &record.id);
            }
            return Err(error);
        }
    }
    Ok(records.into_iter().map(|record| record.id).collect())
}

/// Adds transcripts from files of other apps to the library.
#[tauri::command(async)]
pub fn add_local_transcripts(
    app: tauri::AppHandle,
    transcripts: Vec<Transcript>,
) -> Result<Vec<String>, String> {
    let library = Library::open(&app)?;
    let ids = add_transcripts(&library, transcripts)?;
    changed_here(&app, &library);
    Ok(ids)
}

/// Names a recording (an empty title takes the name away) or marks it as a
/// favourite, which the retention setting keeps. Both sync with the note.
#[tauri::command(async)]
pub fn update_capture_details(
    app: tauri::AppHandle,
    id: String,
    title: Option<String>,
    pinned: Option<bool>,
    own_notes: Option<String>,
) -> Result<(), String> {
    valid_id(&id)?;
    let library = Library::open(&app)?;
    let (_, changed) = library
        .change(
            &id,
            || None,
            |record| {
                if let Some(title) = title {
                    record.title = one_line(&title, MAX_TITLE_CHARS);
                }
                if let Some(pinned) = pinned {
                    record.pinned = pinned.then_some(true);
                }
                if let Some(notes) = &own_notes {
                    record.local.own_notes = written_notes(notes);
                }
            },
        )?
        .ok_or(NOT_IN_LIBRARY)?;
    if changed {
        changed_here(&app, &library);
    }
    Ok(())
}

/// The text of a dictation as it is written now that the recording was
/// transcribed again. The one that went out then is kept with the transcript
/// it was made from, and comes back with it.
fn write_again(record: &mut Capture, text: String, writing: Option<String>, words: Option<u32>) {
    let local = &mut record.local;
    if local.final_text.as_deref() == Some(text.as_str()) && local.final_is_older != Some(true) {
        return;
    }
    let before = Written::of(local);
    let transcript_is_new = local.final_is_older == Some(true)
        && local
            .previous
            .as_ref()
            .is_some_and(|previous| previous.written.is_none());
    if !transcript_is_new && before.text.is_some() {
        // The same words, written in another way.
        record.local.previous = Some(Previous::of(record));
    }
    let local = &mut record.local;
    if let Some(previous) = &mut local.previous {
        previous.written = Some(before);
    }
    local.final_text = Some(text);
    local.final_is_older = None;
    local.writing = writing;
    // No program of the user's own gets it a second time.
    local.by_program = None;
    local.words = words;
}

/// Keeps how a dictation reads after it was transcribed again (see
/// `write_again`).
#[tauri::command(async)]
pub fn save_text_again(
    app: tauri::AppHandle,
    id: String,
    text: String,
    writing: Option<String>,
    words: Option<u32>,
) -> Result<(), String> {
    valid_id(&id)?;
    if text.len() > MAX_EDIT_TRANSCRIPT_BYTES {
        return Err("The edited transcript is too large to save.".into());
    }
    let writing = writing.and_then(|writing| one_line(&writing, 40));
    Library::open(&app)?
        .change(
            &id,
            || None,
            |record| write_again(record, text, writing, words),
        )?
        .map(drop)
        .ok_or_else(|| NOT_IN_LIBRARY.into())
}

/// Lets the current text and the one before it change places. When there are
/// more, each of them comes back in turn. Says whether there was one.
fn swap_previous(record: &mut Capture) -> bool {
    let Some(mut previous) = record.local.previous.take() else {
        return false;
    };
    let mut current = Previous::of(record);
    if let Some(written) = previous.written.take() {
        current.written = Some(Written::of(&record.local));
        record.local.final_text = written.text;
        record.local.writing = written.writing;
        record.local.by_program = written.by_program;
        record.local.words = written.words;
    }
    record.local.previous = Some(match previous.older.take() {
        Some(older) => older.followed_by(current),
        None => current,
    });
    record.transcript = Some(previous.transcript);
    record.segments = previous.segments;
    record.language = previous.language;
    record.local.languages = previous.languages;
    record.local.in_english = previous.in_english;
    record.local.final_is_older = previous.final_is_older;
    record.local.took_over = previous.took_over;
    record.refined_text = previous.refined_text;
    record.error = None;
    true
}

/// Puts back the text a recording had before it was transcribed again, or
/// before its refined text gave way to an edit. The
/// newer one is kept in its place, so this can be undone the same way.
#[tauri::command(async)]
pub fn restore_previous_text(app: tauri::AppHandle, id: String) -> Result<(), String> {
    valid_id(&id)?;
    let library = Library::open(&app)?;
    let (restored, changed) = library
        .change(&id, || None, swap_previous)?
        .ok_or(NOT_IN_LIBRARY)?;
    if changed {
        changed_here(&app, &library);
    }
    if restored {
        Ok(())
    } else {
        Err("There is no earlier text for this recording.".into())
    }
}

impl Library {
    /// A delete the user asked for. While sync is on, it is kept for the
    /// sync engine first, so the note goes from the other devices too.
    fn delete_by_user(&self, id: &str) -> Result<(), String> {
        let _records = lock();
        if let Some(sync) = &self.sync {
            let hlc = read_record(&self.captures, id).and_then(|record| record.hlc);
            super::sync::record_delete(sync, id, hlc, super::sync::now_ms())?;
        }
        delete_recording(&self.captures, id)
    }

    /// The same for one that would not stay for long anyway. What `stays` says
    /// of it goes into the trash, and the rest at once: a dictation of which
    /// nothing is to stay does not stay there either.
    fn delete_waiting(
        &self,
        id: &str,
        stays: impl Fn(Option<&Capture>) -> Stays,
        now_ms: u64,
    ) -> Result<(), String> {
        match stays(read_record(&self.captures, id).as_ref()) {
            Stays::Nothing | Stays::Waits => return self.delete_by_user(id),
            Stays::Text => remove_sound(&self.captures, id)?,
            Stays::Everything => {}
        }
        self.throw_away(id, now_ms)
    }
}

/// Deletes a recording for good: one that was never to stay, such as what was
/// asked of the assistant. The library puts what it deletes into the trash.
#[tauri::command(async)]
pub fn delete_local_capture(app: tauri::AppHandle, id: String) -> Result<(), String> {
    valid_id(&id)?;
    let library = Library::open(&app)?;
    library.delete_by_user(&id)?;
    changed_here(&app, &library);
    Ok(())
}
/// Puts several recordings into the trash at the user's request, or deletes
/// them for good with `for_good`. One that cannot be deleted does not stop the
/// others: their ids are answered.
#[tauri::command(async)]
pub fn delete_local_captures(
    app: tauri::AppHandle,
    ids: Vec<String>,
    for_good: Option<bool>,
) -> Result<Vec<String>, String> {
    let library = Library::open(&app)?;
    let waiting = super::streaming::waiting_to_go(&app);
    let now_ms = super::sync::now_ms();
    let delete = |id: &str| {
        if for_good == Some(true) {
            library.delete_by_user(id)
        } else if waiting.iter().any(|one| one == id) {
            library.delete_waiting(id, super::streaming::stays_of_waiting, now_ms)
        } else {
            library.throw_away(id, now_ms)
        }
    };
    let failed = ids
        .into_iter()
        .filter(|id| valid_id(id).is_err() || delete(id).is_err())
        .collect();
    changed_here(&app, &library);
    Ok(failed)
}

/// Deletes saved recordings and transcripts from this device: every capture
/// and note when `older_than_days` is `None` ("Delete all my data"), otherwise those
/// recorded more than that many days ago and not pinned (the retention
/// setting). Returns how many recordings were removed. Neither is a delete
/// for sync: the other devices keep their copies. What is in the trash goes
/// by the same limit, as do the earlier states of the notes, and everything in
/// it with all the data.
#[tauri::command(async)]
pub fn purge_local_captures(
    app: tauri::AppHandle,
    older_than_days: Option<u32>,
) -> Result<u32, String> {
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_millis() as u64;
    let library = Library::open(&app)?;
    // Each step is done, whatever became of the one before: a file that another
    // program has open is no reason to keep all the others.
    let removed = purge(&library.captures, older_than_days, now_ms);
    let rest = match older_than_days {
        Some(days) => {
            let trash = library.limit_trash(days, now_ms);
            let versions = notes::limit_versions(&app, cutoff(days, now_ms));
            trash.and(versions)
        }
        None => {
            let notes = notes::delete_all(&app);
            // After the notes: one that is being deleted at this moment does
            // not get into a trash that is empty already.
            let trash = library.empty_trash();
            let usage = usage::file(&app).and_then(|file| usage::remove(&file));
            notes.and(trash).and(usage)
        }
    };
    removed.and_then(|removed| rest.map(|()| removed))
}

/// Deletes the sound of recordings made more than so many days ago, and leaves
/// their text: the setting that lets the sound go first. Favourites keep it.
/// Returns how many recordings lost their sound.
#[tauri::command(async)]
pub fn purge_local_sounds(app: tauri::AppHandle, older_than_days: u32) -> Result<u32, String> {
    let library = Library::open(&app)?;
    let live = super::streaming::live_ids();
    library.purge_sounds(older_than_days, super::sync::now_ms(), &live)
}

/// Whether nothing would be left of a recording without its sound. A text from
/// before it was transcribed again is something too: it can be put back.
fn says_nothing(capture: &Capture) -> bool {
    let local = &capture.local;
    is_blank(capture.transcript.as_deref())
        && is_blank(capture.refined_text.as_deref())
        && is_blank(local.final_text.as_deref())
        && is_blank(local.own_notes.as_deref())
        && is_blank(capture.title.as_deref())
        && !summary::is_kept(capture)
        && local.previous.as_ref().is_none_or(Previous::says_nothing)
}

/// Whether a recording is older than the limit, and no favourite.
fn is_over(capture: &Capture, cutoff_ms: u64) -> bool {
    // Pinned notes are kept, as on the phone.
    capture.pinned != Some(true)
        && capture.local.added_at_ms.unwrap_or(capture.created_at_ms) < cutoff_ms
}

fn cutoff(days: u32, now_ms: u64) -> u64 {
    now_ms.saturating_sub(u64::from(days) * 86_400_000)
}

impl Library {
    /// See `purge_local_sounds`. No record is written: whether there is a
    /// sound is seen from the files. A recording of which only the sound was
    /// left, because it was never understood, goes with it.
    fn purge_sounds(&self, days: u32, now_ms: u64, live: &[String]) -> Result<u32, String> {
        let cutoff_ms = cutoff(days, now_ms);
        let _records = lock();
        let over: Vec<(String, bool)> = with_shelf(|shelf| {
            list_directory(&self.captures, live, shelf).map(|listed| {
                listed
                    .into_iter()
                    .filter(|one| one.has_audio && is_over(&one.capture, cutoff_ms))
                    .filter(|one| !one.capture.local.is_in_progress())
                    .map(|one| (one.capture.id.clone(), says_nothing(&one.capture)))
                    .collect()
            })
        })?;
        let mut silent = 0;
        for (id, says_nothing) in over {
            // One that is played or transcribed right now goes the next time.
            if valid_id(&id).is_err() || super::compact_audio::held(&id) {
                continue;
            }
            let gone = if says_nothing {
                delete_recording(&self.captures, &id)
            } else {
                remove_sound(&self.captures, &id)
            };
            silent += u32::from(gone.is_ok());
        }
        purge_system_sounds(&self.captures, cutoff_ms);
        self.limit_trashed_sounds(cutoff_ms)?;
        Ok(silent)
    }
}

/// Removes what a recording was heard in, and leaves its record.
pub(super) fn remove_sound(directory: &Path, id: &str) -> Result<(), String> {
    let mut removed = Ok(());
    for extension in SOUND_FILES {
        match fs::remove_file(directory.join(format!("{id}.{extension}"))) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => {
                removed = Err(error.to_string());
            }
            _ => {}
        }
    }
    removed
}

/// Recordings of the computer's sound have no record; the file says their age.
fn is_old_system_sound(path: &Path, name: &str, cutoff_ms: u64) -> bool {
    name.starts_with("system-")
        && name.ends_with(".wav")
        && fs::metadata(path)
            .and_then(|metadata| metadata.modified())
            .ok()
            .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
            .is_some_and(|time| (time.as_millis() as u64) < cutoff_ms)
}

fn purge_system_sounds(directory: &Path, cutoff_ms: u64) {
    for entry in fs::read_dir(directory).into_iter().flatten().flatten() {
        let path = entry.path();
        let name = entry.file_name().into_string().unwrap_or_default();
        if is_old_system_sound(&path, &name, cutoff_ms) {
            let _ = fs::remove_file(path);
        }
    }
}

/// Deletes from `directory`. When everything goes, a call that is recorded
/// ends first, and what it has heard is forgotten.
pub(super) fn purge(
    directory: &Path,
    older_than_days: Option<u32>,
    now_ms: u64,
) -> Result<u32, String> {
    if older_than_days.is_none() {
        super::streaming::calls::forget_all();
    }
    // Under the records lock, so a save that checks the note still exists
    // (save_if_kept) cannot bring one back between the check and the write.
    let _records = lock();
    with_shelf(|shelf| purge_directory(directory, older_than_days, now_ms, shelf))
}

fn purge_directory(
    directory: &std::path::Path,
    older_than_days: Option<u32>,
    now_ms: u64,
    shelf: &mut Shelf,
) -> Result<u32, String> {
    let cutoff_ms = older_than_days.map(|days| cutoff(days, now_ms));
    let mut removed = 0;
    let mut problem = None;
    for entry in fs::read_dir(directory).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        if !entry.file_type().is_ok_and(|kind| kind.is_file()) {
            continue;
        }
        let name = path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or_default()
            .to_owned();
        let id = name.strip_suffix(".json");
        let expired = match (cutoff_ms, id) {
            (None, _) => true,
            (Some(cutoff_ms), Some(_)) => shelf
                .read(&name, &entry)
                .is_some_and(|capture| is_over(capture, cutoff_ms)),
            (Some(cutoff_ms), None) => is_old_system_sound(&path, &name, cutoff_ms),
        };
        if expired {
            // The record goes last, and stays with a sound that cannot go.
            let sound = id.map_or(Ok(()), |id| remove_sound(directory, id));
            let gone = sound.map_err(std::io::Error::other).and_then(|()| {
                if let Some(id) = id {
                    let _ = fs::remove_file(directory.join(format!("{id}.json.tmp")));
                }
                fs::remove_file(&path)
            });
            match gone {
                Ok(()) => {}
                // Already removed alongside its record earlier in this loop.
                Err(error) if error.kind() == std::io::ErrorKind::NotFound => continue,
                // The others can go all the same.
                Err(error) => {
                    problem.get_or_insert(format!("Could not delete {name}: {error}"));
                    continue;
                }
            }
            // One record (or one system-audio file) per recording.
            if name.ends_with(".json") || name.starts_with("system-") {
                removed += 1;
            }
        }
    }
    problem.map_or(Ok(removed), Err)
}
/// Compresses every finished recording that is still a WAV to Ogg Opus,
/// about a tenth of the size. The studio calls it after each recording when
/// the user chose compressed storage, and from "Compress recordings now".
#[tauri::command]
pub async fn compress_local_captures(
    app: tauri::AppHandle,
) -> Result<super::compact_audio::Compressed, String> {
    tauri::async_runtime::spawn_blocking(move || {
        super::compact_audio::compress_all(&directory(&app)?)
    })
    .await
    .map_err(|e| e.to_string())?
}
/// Whether there is a sound to transcribe. A call is transcribed from its two
/// sides: what is made of them to be played is no more than a help here, and
/// a disk that is full must not keep the text away.
fn can_be_transcribed(directory: &Path, id: &str) -> Result<(), String> {
    use super::streaming::calls;
    let mixed = calls::mix_if_missing(directory, id);
    if calls::has_sides(directory, id) {
        if let Err(error) = mixed {
            super::diagnostics::line("call not mixed")
                .error(&error)
                .write();
        }
        return Ok(());
    }
    mixed?;
    super::compact_audio::audio_file(directory, id)
        .map(drop)
        .ok_or_else(|| super::compact_audio::GONE.into())
}

/// Transcribes a saved recording again with the local engine. Recordings of
/// any length are handled chunk by chunk, with the same live text events as a
/// recording in progress. With `dictation`, one that failed is tried again for
/// the app that waits for its text, and ends like a dictation: it stays in the
/// library only as far as the user keeps those.
#[tauri::command]
pub async fn retry_local_capture(
    app: tauri::AppHandle,
    id: String,
    model_path: Option<String>,
    language: Option<String>,
    provider: Option<String>,
    model: Option<String>,
    dictation: Option<bool>,
) -> Result<super::streaming::Finished, String> {
    valid_id(&id)?;
    tauri::async_runtime::spawn_blocking(move || {
        // A synced note has no audio here: there is nothing to transcribe,
        // and its text stays as it is.
        can_be_transcribed(&directory(&app)?, &id)?;
        if dictation == Some(true) {
            return super::streaming::again::try_again(
                &app, &id, language, model_path, provider, model,
            );
        }
        super::streaming::retranscribe(&app, &id, model_path, language, provider, model)
            .map(Into::into)
    })
    .await
    .map_err(|e| e.to_string())?
}

// ── Notes written here ─────────────────────────────────────────────────

/// A note of the scratchpad. Notes have a folder of their own: they are no
/// recordings, they do not sync, and the retention setting leaves them alone.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub(crate) id: String,
    pub(crate) text: String,
    created_at_ms: u64,
    pub(crate) updated_at_ms: u64,
    /// The user's own words to find it by.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    tags: Vec<String>,
    /// Its earlier states (see `note_versions`).
    #[serde(default, skip_serializing_if = "Value::is_null")]
    versions: Value,
    /// What a later version wrote, kept as it is.
    #[serde(flatten)]
    later: Map<String, Value>,
}

fn notes_directory(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let directory = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("notes");
    create_private_dir(&directory).map_err(|e| e.to_string())?;
    Ok(directory)
}

/// The notes in `directory`, the one changed last first.
pub(crate) fn read_notes(directory: &Path) -> Result<Vec<Note>, String> {
    let mut notes: Vec<Note> = fs::read_dir(directory)
        .map_err(|e| e.to_string())?
        .filter_map(|entry| Some(entry.ok()?.path()))
        .filter(|path| {
            path.extension()
                .is_some_and(|extension| extension == "json")
        })
        .filter_map(|path| serde_json::from_slice(&fs::read(path).ok()?).ok())
        .collect();
    notes.sort_by_key(|note| std::cmp::Reverse(note.updated_at_ms));
    Ok(notes)
}

fn write_note(directory: &Path, note: &Note) -> Result<(), String> {
    valid_id(&note.id)?;
    if reserved_name(&note.id) {
        return Err("Invalid note ID.".into());
    }
    if note.text.len() > MAX_EDIT_TRANSCRIPT_BYTES {
        return Err("This note is too long to save.".into());
    }
    let bytes = serde_json::to_vec(note).map_err(|e| e.to_string())?;
    replace_file(
        &directory.join(format!("{}.json.tmp", note.id)),
        &directory.join(format!("{}.json", note.id)),
        &bytes,
    )
    .map_err(|e| e.to_string())
}

fn purge_notes(directory: &Path) -> Result<(), String> {
    let mut deleted = Ok(());
    for entry in fs::read_dir(directory).map_err(|e| e.to_string())? {
        // One that cannot be deleted is no reason to keep the others.
        if let Err(error) = entry.and_then(|entry| fs::remove_file(entry.path())) {
            deleted = Err(error.to_string());
        }
    }
    deleted
}

fn remove_note(directory: &Path, id: &str) -> Result<(), String> {
    match fs::remove_file(directory.join(format!("{id}.json"))) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.to_string()),
        _ => Ok(()),
    }
}

// ── Notes for the sync engine ──────────────────────────────────────────

/// A note as the sync engine lists it: cheap, without its text.
#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncSummary {
    id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    hlc: Option<Hlc>,
    created_at_ms: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    updated_at_ms: Option<u64>,
}

/// What the engine expects the local note to be before it writes a remote
/// change (sync-core's `LocalExpectation`): absent, or present with this HLC.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Expected {
    exists: bool,
    #[serde(default)]
    hlc: Option<Hlc>,
}

/// What became of a remote change.
#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Applied {
    /// Written, or deleted, as asked.
    Written,
    /// The note changed here meanwhile: nothing was written, and the engine
    /// tries again on its next run.
    Changed,
    /// This device cannot keep this note: its id names a device on Windows,
    /// or another note's file where file names ignore case.
    Skipped,
}

/// The notes that take part in sync: those with a transcript (a recording
/// that failed has nothing to sync yet), except the recording in progress and
/// a call that a crash cut short a moment ago.
fn syncable(capture: &Capture, live: &[String]) -> bool {
    capture.transcript.is_some() && !capture.local.is_in_progress() && !live.contains(&capture.id)
}

/// The record saved as `{id}.json`, when it really is that note: where file
/// names ignore case, the file could belong to another.
fn read_note(directory: &Path, id: &str) -> Option<Capture> {
    read_record(directory, id).filter(|capture| capture.id == id)
}

fn matches(local: Option<&Capture>, expected: &Expected) -> bool {
    match local {
        None => !expected.exists,
        Some(local) => expected.exists && local.hlc == expected.hlc,
    }
}

fn sync_summaries(directory: &Path, live: &[String]) -> Result<Vec<SyncSummary>, String> {
    let mut notes = vec![];
    for entry in fs::read_dir(directory).map_err(|e| e.to_string())? {
        let path = entry.map_err(|e| e.to_string())?.path();
        if path.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }
        let Some(id) = path.file_stem().and_then(|stem| stem.to_str()) else {
            continue;
        };
        if let Some(capture) = read_note(directory, id).filter(|c| syncable(c, live)) {
            notes.push(SyncSummary {
                id: capture.id,
                hlc: capture.hlc,
                created_at_ms: capture.created_at_ms,
                updated_at_ms: capture.updated_at_ms,
            });
        }
    }
    Ok(notes)
}

impl Library {
    /// Writes a note that came through sync, without audio, only if the
    /// local note is still what the engine expects (`None`: a conflict copy,
    /// written whatever is there). What only this device keeps stays.
    fn upsert_synced(
        &self,
        mut note: Capture,
        expected: Option<&Expected>,
        live: &[String],
    ) -> Result<Applied, String> {
        valid_id(&note.id)?;
        if note.transcript.is_none() || !note.hlc.as_ref().is_some_and(Hlc::is_valid) {
            return Err("Invalid synced note.".into());
        }
        if reserved_name(&note.id) {
            return Ok(Applied::Skipped);
        }
        let _records = lock();
        let existing = read_record(&self.captures, &note.id);
        if existing.as_ref().is_some_and(|saved| saved.id != note.id) {
            return Ok(Applied::Skipped);
        }
        if live.contains(&note.id) {
            return Ok(Applied::Changed);
        }
        let visible = existing.as_ref().filter(|saved| syncable(saved, live));
        if expected.is_some_and(|expected| !matches(visible, expected)) {
            return Ok(Applied::Changed);
        }
        // Deleted here. A version from before that does not bring it back; one
        // that somebody wrote since does, with the sound it had.
        let deleted = match existing {
            None => self.in_trash(&note.id),
            Some(_) => None,
        };
        if let Some(deleted) = &deleted {
            if !deleted.is_before(&note) {
                return Ok(Applied::Skipped);
            }
        }
        let came_back = deleted.is_some();
        if let Some(saved) = existing.or(deleted.map(trash::Trashed::into_capture)) {
            note.error = saved.error.clone();
            note.local = saved.local.clone();
            // The other devices have it as the English text it is (see
            // `captureToNote`). What was said in stays known here.
            if note.local.in_english == Some(true) {
                if note.language.as_deref() == Some("en") {
                    note.language = saved.language.clone();
                } else {
                    note.local.in_english = None;
                }
            }
            note_text_version(&saved, &mut note);
            let words = |text: &Option<String>| text.clone().unwrap_or_default();
            if !same_words(&words(&saved.transcript), &words(&note.transcript)) {
                note.local.transcript_changed();
            }
        }
        store(&self.captures, &note)?;
        if came_back {
            self.take_out_of_trash(&note.id)?;
        }
        Ok(Applied::Written)
    }

    /// Puts a note deleted on another device into the trash, with its audio if
    /// this device has it, only if the note is still what the engine expects.
    /// `deleted_at` is the version of that delete: a note restored here comes
    /// after it.
    fn delete_synced(
        &self,
        id: &str,
        expected: &Expected,
        deleted_at: Option<Hlc>,
        live: &[String],
    ) -> Result<Applied, String> {
        valid_id(id)?;
        if reserved_name(id) {
            return Ok(Applied::Skipped);
        }
        let _records = lock();
        let existing = read_record(&self.captures, id);
        if existing.as_ref().is_some_and(|saved| saved.id != id) {
            return Ok(Applied::Skipped);
        }
        let visible = existing.as_ref().filter(|saved| syncable(saved, live));
        // Audio being recorded or transcribed stays until that is over.
        if !matches(visible, expected) || super::compact_audio::held(id) {
            return Ok(Applied::Changed);
        }
        if let Some(record) = visible {
            self.throw_away_locked(record, deleted_at, false, super::sync::now_ms())?;
        }
        Ok(Applied::Written)
    }
}

/// Every note that takes part in sync, without its text.
#[tauri::command(async)]
pub fn list_sync_notes(app: tauri::AppHandle) -> Result<Vec<SyncSummary>, String> {
    sync_summaries(&directory(&app)?, &super::streaming::live_ids())
}

/// One note for the sync engine, with every field it holds.
#[tauri::command(async)]
pub fn read_sync_note(app: tauri::AppHandle, id: String) -> Result<Option<Capture>, String> {
    valid_id(&id)?;
    let live = super::streaming::live_ids();
    Ok(read_note(&directory(&app)?, &id).filter(|capture| syncable(capture, &live)))
}

/// Writes a note that came through sync (see `Library::upsert_synced`).
#[tauri::command(async)]
pub fn upsert_synced_capture(
    app: tauri::AppHandle,
    capture: Capture,
    expected: Option<Expected>,
) -> Result<Applied, String> {
    Library::open(&app)?.upsert_synced(capture, expected.as_ref(), &super::streaming::live_ids())
}

/// Applies a delete made on another device (see `Library::delete_synced`).
#[tauri::command(async)]
pub fn apply_remote_delete(
    app: tauri::AppHandle,
    id: String,
    expected: Expected,
    hlc: Option<Hlc>,
) -> Result<Applied, String> {
    let live = super::streaming::live_ids();
    Library::open(&app)?.delete_synced(&id, &expected, hlc, &live)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::WhisperSegment;
    use std::fs;

    /// The library in `directory`, without sync.
    fn library(directory: &Path) -> Library {
        Library {
            captures: directory.into(),
            trash: directory.join("trash"),
            sync: None,
        }
    }

    #[test]
    fn transcripts_of_other_apps_join_the_library_without_a_sound() {
        let folder = tempfile::tempdir().unwrap();
        let notes = library(folder.path());
        let given = |json: serde_json::Value| serde_json::from_value::<Transcript>(json).unwrap();
        let old = given(serde_json::json!({
            "title": "Team\nmeeting",
            "createdAtMs": 1_000,
            "durationMs": 4_000,
            "language": "fr",
            "transcript": "Hello. Good morning.",
            "segments": [
                { "text": "Hello.", "startMs": 0, "endMs": 1_000, "speaker": " Ada " },
                { "text": "Good morning.", "startMs": 1_000, "endMs": 4_000 },
            ],
        }));
        let plain = given(serde_json::json!({
            "title": "Notes",
            "createdAtMs": 2_000,
            "transcript": "One line.",
        }));
        let ids = add_transcripts(&notes, vec![old, plain]).unwrap();
        assert_eq!(ids.len(), 2);
        assert_ne!(ids[0], ids[1]);
        let saved = read_record(folder.path(), &ids[0]).unwrap();
        assert_eq!(saved.title.as_deref(), Some("Team meeting"));
        assert_eq!((saved.created_at_ms, saved.duration_ms), (1_000, 4_000));
        assert_eq!(saved.segments[0].speaker.as_deref(), Some("Ada"));
        assert_eq!(saved.error, None);
        assert_eq!(saved.local.kind.as_deref(), Some("file"));
        assert_eq!(saved.local.composed, None);
        // AI tools get it only with the dictations.
        assert!(!saved.extra.contains_key("dictated"));
        let listed = list_directory(folder.path(), &[], &mut Shelf::default()).unwrap();
        assert!(listed.iter().all(|listed| !listed.has_audio));

        // An old one stays as long as what was recorded on the day it came.
        let now = saved.local.added_at_ms.unwrap();
        let day = 86_400_000;
        let keep = |now| purge_directory(folder.path(), Some(30), now, &mut Shelf::default());
        assert_eq!(keep(now + 29 * day), Ok(0));
        assert_eq!(keep(now + 31 * day), Ok(2));
    }

    #[test]
    fn a_text_of_several_recordings_is_kept_as_one_of_its_own() {
        let folder = tempfile::tempdir().unwrap();
        let notes = library(folder.path());
        let text = serde_json::from_value(serde_json::json!({
            "title": "",
            "createdAtMs": 5_000,
            "durationMs": 3_000,
            "transcript": "One.\n\nTwo.",
            "segments": [
                { "text": "One.", "startMs": 0, "endMs": 2_000, "approx": true },
                { "text": "Two.", "startMs": 2_000, "endMs": 3_000, "approx": true },
            ],
            "composed": true,
        }))
        .unwrap();
        let id = add_transcripts(&notes, vec![text]).unwrap().remove(0);
        let saved = read_record(folder.path(), &id).unwrap();
        assert_eq!((saved.title, saved.error), (None, None));
        assert_eq!(saved.local.kind.as_deref(), Some("recording"));
        assert_eq!(saved.local.composed, Some(true));
        // The version before knows it as a transcript that came in.
        assert!(saved.local.added_at_ms.is_some());
        assert_eq!(saved.segments.len(), 2);
    }

    #[test]
    fn transcripts_come_in_all_together_or_not_at_all() {
        let folder = tempfile::tempdir().unwrap();
        let notes = library(folder.path());
        let good = || Transcript {
            transcript: "Fine.".into(),
            ..Default::default()
        };
        let too_long = Transcript {
            transcript: "a".repeat(MAX_EDIT_TRANSCRIPT_BYTES + 1),
            ..Default::default()
        };
        assert!(add_transcripts(&notes, vec![good(), too_long]).is_err());
        let many = (0..=MOST_TRANSCRIPTS).map(|_| good()).collect();
        assert!(add_transcripts(&notes, many).is_err());
        assert_eq!(fs::read_dir(folder.path()).unwrap().count(), 0);
    }

    /// Every kind of file a recording can leave, besides its record.
    const EVERY_KIND: [&str; 12] = [
        "wav",
        "opus",
        "hq.opus",
        "opus.tmp",
        "json.tmp",
        "mix.tmp",
        "you.wav",
        "you.opus",
        "you.opus.tmp",
        "others.wav",
        "others.opus",
        "others.opus.tmp",
    ];

    fn every_file(directory: &std::path::Path, id: &str) {
        for extension in EVERY_KIND {
            fs::write(directory.join(format!("{id}.{extension}")), b"audio").unwrap();
        }
    }

    fn files_of(directory: &std::path::Path, id: &str) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(directory)
            .unwrap()
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .filter(|name| name.starts_with(&format!("{id}.")))
            .collect();
        names.sort();
        names
    }

    fn record(directory: &std::path::Path, id: &str, created_at_ms: u64) {
        let capture = Capture {
            id: id.into(),
            created_at_ms,
            duration_ms: 1000,
            transcript: Some("hello".into()),
            ..Default::default()
        };
        fs::write(
            directory.join(format!("{id}.json")),
            serde_json::to_vec(&capture).unwrap(),
        )
        .unwrap();
        fs::write(directory.join(format!("{id}.wav")), b"RIFF").unwrap();
    }

    #[test]
    fn retention_deletes_only_expired_recordings() {
        // A fresh, randomly named folder that is removed when the test ends.
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        let day = 86_400_000;
        let now = 100 * day;
        record(directory, "1-1", now - 40 * day);
        record(directory, "2-1", now - 2 * day);
        fs::write(directory.join("notes.txt"), b"keep").unwrap();

        assert_eq!(
            purge_directory(directory, Some(30), now, &mut Shelf::default()).unwrap(),
            1
        );
        assert!(!directory.join("1-1.json").exists());
        assert!(!directory.join("1-1.wav").exists());
        assert!(directory.join("2-1.json").exists());
        assert!(directory.join("2-1.wav").exists());

        assert_eq!(
            purge_directory(directory, None, now, &mut Shelf::default()).unwrap(),
            1
        );
        assert_eq!(fs::read_dir(directory).unwrap().count(), 0);
    }

    /// Another program has the file open, and lets others do only this with it.
    #[cfg(target_os = "windows")]
    pub(super) fn held(file: std::path::PathBuf, share: u32) -> fs::File {
        use std::os::windows::fs::OpenOptionsExt;
        let mut options = fs::OpenOptions::new();
        options.read(true).share_mode(share);
        options.open(file).unwrap()
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn a_file_that_cannot_be_deleted_does_not_keep_the_others() {
        use windows_sys::Win32::Storage::FileSystem::FILE_SHARE_READ;
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        let day = 86_400_000;
        for id in ["1-1", "2-1", "3-1"] {
            record(directory, id, day);
        }
        let open = held(directory.join("2-1.json"), FILE_SHARE_READ);
        let left = || {
            let files = fs::read_dir(directory).unwrap();
            let names = files.map(|file| file.unwrap().file_name().into_string().unwrap());
            names.collect::<Vec<_>>()
        };
        let purge = |days| purge_directory(directory, days, 100 * day, &mut Shelf::default());
        assert!(purge(Some(30)).unwrap_err().contains("2-1.json"));
        assert_eq!(left(), ["2-1.json"]);
        record(directory, "4-1", day);
        assert!(purge(None).is_err());
        assert_eq!(left(), ["2-1.json"]);
        drop(open);
        // Without its record, nobody would see that this sound is still there.
        fs::write(directory.join("2-1.opus"), b"sound").unwrap();
        let open = held(directory.join("2-1.opus"), FILE_SHARE_READ);
        for days in [Some(30), None] {
            assert!(purge(days).unwrap_err().contains("2-1"));
            assert_eq!(left(), ["2-1.json", "2-1.opus"]);
        }
        drop(open);
        assert_eq!(purge(None), Ok(1));
        assert!(left().is_empty());
    }

    #[test]
    fn retention_deletes_compressed_recordings_too() {
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        let day = 86_400_000;
        let now = 100 * day;
        for (id, age) in [("1-1", 40), ("2-1", 2)] {
            record(directory, id, now - age * day);
            fs::rename(
                directory.join(format!("{id}.wav")),
                directory.join(format!("{id}.opus")),
            )
            .unwrap();
        }
        fs::write(directory.join("1-1.opus.tmp"), b"half").unwrap();

        assert_eq!(
            purge_directory(directory, Some(30), now, &mut Shelf::default()).unwrap(),
            1
        );
        assert!(!directory.join("1-1.json").exists());
        assert!(!directory.join("1-1.opus").exists());
        assert!(!directory.join("1-1.opus.tmp").exists());
        assert!(directory.join("2-1.json").exists());
        assert!(directory.join("2-1.opus").exists());
    }

    #[test]
    fn retention_deletes_every_file_of_an_expired_recording() {
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        let day = 86_400_000;
        let now = 100 * day;
        for (id, age) in [("1-1", 40), ("2-1", 2)] {
            record(directory, id, now - age * day);
            every_file(directory, id);
        }

        assert_eq!(
            purge_directory(directory, Some(30), now, &mut Shelf::default()).unwrap(),
            1
        );
        assert!(files_of(directory, "1-1").is_empty());
        assert_eq!(files_of(directory, "2-1").len(), SOUND_FILES.len() + 2);
    }

    #[test]
    fn deleting_all_data_removes_every_kind_of_audio_file() {
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        record(directory, "1-1", 5);
        every_file(directory, "1-1");
        // Audio whose record is gone, and a system-audio file of old.
        fs::write(directory.join("2-1.hq.opus"), b"audio").unwrap();
        fs::write(directory.join("system-1.wav"), b"RIFF").unwrap();

        assert_eq!(
            purge_directory(directory, None, 100, &mut Shelf::default()).unwrap(),
            2
        );
        assert_eq!(fs::read_dir(directory).unwrap().count(), 0);
    }

    #[test]
    fn deleting_a_recording_removes_every_file_it_has() {
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        for id in ["1-1", "2-1"] {
            record(directory, id, 5);
            every_file(directory, id);
        }
        delete_recording(directory, "1-1").unwrap();
        assert!(files_of(directory, "1-1").is_empty());
        assert_eq!(files_of(directory, "2-1").len(), SOUND_FILES.len() + 2);
        // Nothing left to delete is not an error.
        delete_recording(directory, "1-1").unwrap();
    }

    #[test]
    fn audio_is_read_as_ogg_wav_or_its_file_and_nothing_else() {
        assert_eq!(audio_read(None), Ok(AudioRead::Wav));
        assert_eq!(audio_read(Some("wav")), Ok(AudioRead::Wav));
        assert_eq!(audio_read(Some("ogg")), Ok(AudioRead::Ogg));
        assert_eq!(audio_read(Some("file")), Ok(AudioRead::File));
        for format in ["", "OGG", "opus", "mp3", "../wav", "FILE", "hq.opus"] {
            assert_eq!(
                audio_read(Some(format)),
                Err("Invalid audio format.".to_string())
            );
        }
    }

    fn segment(start_ms: u64, end_ms: u64, text: &str, speaker: Option<&str>) -> WhisperSegment {
        WhisperSegment {
            start_ms,
            end_ms,
            text: text.into(),
            speaker: speaker.map(str::to_owned),
            ..Default::default()
        }
    }

    #[test]
    fn edits_are_saved_with_their_segments_and_speakers() {
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        record(directory, "3-1", 5);

        update_record(
            &library(directory),
            "3-1",
            "Hello there. General Kenobi.".into(),
            vec![
                segment(0, 900, "Hello there.", Some("  Obi-Wan ")),
                segment(900, 2000, "General Kenobi.", Some(" ")),
            ],
            None,
        )
        .unwrap();

        let saved: Capture =
            serde_json::from_slice(&fs::read(directory.join("3-1.json")).unwrap()).unwrap();
        assert_eq!(
            saved.transcript.as_deref(),
            Some("Hello there. General Kenobi.")
        );
        assert_eq!(saved.created_at_ms, 5);
        assert_eq!(saved.segments.len(), 2);
        assert_eq!(saved.segments[0].speaker.as_deref(), Some("Obi-Wan"));
        assert_eq!(saved.segments[1].speaker, None);
        assert!(!directory.join("3-1.json.tmp").exists());
    }

    #[test]
    fn edits_are_refused_when_invalid_or_the_recording_is_gone() {
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        record(directory, "4-1", 5);

        assert_eq!(
            update_record(&library(directory), "9-9", "text".into(), vec![], None).unwrap_err(),
            "This recording is no longer in your library."
        );
        assert_eq!(
            update_record(
                &library(directory),
                "4-1",
                "x".repeat(2_000_001),
                vec![],
                None
            )
            .unwrap_err(),
            "The edited transcript is too large to save."
        );
        assert_eq!(
            update_record(
                &library(directory),
                "4-1",
                "text".into(),
                vec![segment(500, 100, "text", None)],
                None,
            )
            .unwrap_err(),
            "A segment ends before it starts."
        );
        assert_eq!(
            update_record(
                &library(directory),
                "4-1",
                "text".into(),
                vec![segment(0, 100, "text", Some(&"n".repeat(81)))],
                None,
            )
            .unwrap_err(),
            "Speaker names can have up to 80 characters."
        );
        let saved: Capture =
            serde_json::from_slice(&fs::read(directory.join("4-1.json")).unwrap()).unwrap();
        assert_eq!(saved.transcript.as_deref(), Some("hello"));
    }

    #[test]
    fn records_saved_before_segments_existed_still_load() {
        let old = br#"{"id":"1-1","createdAtMs":1,"durationMs":2,"transcript":"hi","error":null,"language":"en"}"#;
        let capture: Capture = serde_json::from_slice(old).unwrap();
        assert!(capture.segments.is_empty());
        let with_segments = br#"{"id":"1-1","createdAtMs":1,"durationMs":2,"transcript":"hi","error":null,"language":"en","segments":[{"startMs":0,"endMs":10,"text":"hi"}]}"#;
        let capture: Capture = serde_json::from_slice(with_segments).unwrap();
        assert_eq!(capture.segments, vec![segment(0, 10, "hi", None)]);
    }

    #[test]
    fn rejects_paths_outside_capture_directory() {
        for value in ["../model", "", "C:\\model", "123/4", "1.json"] {
            assert!(super::valid_id(value).is_err());
        }
        assert!(super::valid_id("17889300001234-1000").is_ok());
    }

    #[test]
    fn synced_note_ids_are_accepted_but_paths_are_not() {
        for id in [
            "turn_1700000000000_ab12cd",
            "a",
            "AZaz09-_",
            "17889300001234-1000-c1kz9x2Ab3_",
            &"x".repeat(64),
        ] {
            assert!(valid_id(id).is_ok(), "{id}");
        }
        for id in [
            &"x".repeat(65),
            "a b",
            "a.b",
            "é",
            "a/b",
            "a\\b",
            "..",
            "a\0",
        ] {
            assert!(valid_id(id).is_err(), "{id}");
        }
        for id in ["CON", "con", "Nul", "aux", "PRN", "COM1", "lpt9", "COM0"] {
            assert!(reserved_name(id), "{id}");
        }
        for id in ["COM", "COM10", "CONSOLE", "CON1", "NULL", "COMA", "1-1"] {
            assert!(!reserved_name(id), "{id}");
        }
    }

    fn hlc(t: u64, c: u64, d: &str) -> Hlc {
        Hlc { t, c, d: d.into() }
    }

    fn expected(exists: bool, hlc: Option<Hlc>) -> Expected {
        Expected { exists, hlc }
    }

    /// A note as it arrives from the phone, with fields this version does not know.
    fn synced(id: &str, text: &str, version: Hlc) -> Capture {
        let mut extra = Map::new();
        extra.insert("privacyMode".into(), Value::from("local"));
        let mut segment_extra = Map::new();
        segment_extra.insert("confidence".into(), Value::from(0.9));
        Capture {
            id: id.into(),
            created_at_ms: 1_700_000_000_000,
            duration_ms: 4_000,
            transcript: Some(text.into()),
            language: Some("fr".into()),
            segments: vec![WhisperSegment {
                start_ms: 0,
                end_ms: 4_000,
                text: text.into(),
                speaker: Some("Sam".into()),
                extra: segment_extra,
            }],
            title: Some("Groceries".into()),
            refined_text: Some(format!("{text}.")),
            mode: Some("note".into()),
            pinned: Some(true),
            origin: Some("mobile".into()),
            source: Some("typed".into()),
            updated_at_ms: Some(1_700_000_100_000),
            hlc: Some(version),
            extra,
            ..Default::default()
        }
    }

    fn audio_files(directory: &Path, id: &str) -> Vec<String> {
        ["wav", "opus"]
            .into_iter()
            .filter(|extension| directory.join(format!("{id}.{extension}")).exists())
            .map(str::to_owned)
            .collect()
    }

    #[test]
    fn synced_notes_are_written_only_when_the_note_is_as_expected() {
        let folder = tempfile::tempdir().unwrap();
        let notes = library(folder.path());
        let id = "turn_1700000000000_ab12cd";
        let first = synced(id, "Milk and eggs", hlc(10, 0, "phone"));
        assert_eq!(
            notes.upsert_synced(first.clone(), Some(&expected(false, None)), &[]),
            Ok(Applied::Written)
        );
        // Written whole, with every field kept and no audio.
        assert_eq!(read_note(folder.path(), id), Some(first.clone()));
        assert!(audio_files(folder.path(), id).is_empty());
        assert!(!folder.path().join(format!("{id}.json.tmp")).exists());
        // The engine expected no note, but there is one now.
        assert_eq!(
            notes.upsert_synced(first.clone(), Some(&expected(false, None)), &[]),
            Ok(Applied::Changed)
        );
        let second = synced(id, "Milk, eggs and bread", hlc(11, 0, "phone"));
        assert_eq!(
            notes.upsert_synced(
                second.clone(),
                Some(&expected(true, Some(hlc(10, 0, "phone")))),
                &[]
            ),
            Ok(Applied::Written)
        );
        // An expectation older than the note is refused, and nothing changes.
        assert_eq!(
            notes.upsert_synced(
                first.clone(),
                Some(&expected(true, Some(hlc(10, 0, "phone")))),
                &[]
            ),
            Ok(Applied::Changed)
        );
        assert_eq!(read_note(folder.path(), id), Some(second.clone()));
        // A conflict copy is written whatever is there.
        let copy = Capture {
            id: format!("{id}-c1x"),
            conflict_of: Some(id.into()),
            ..first.clone()
        };
        for _ in 0..2 {
            assert_eq!(
                notes.upsert_synced(copy.clone(), None, &[]),
                Ok(Applied::Written)
            );
        }
        // The recording in progress is never replaced.
        assert_eq!(
            notes.upsert_synced(second.clone(), None, &[id.into()]),
            Ok(Applied::Changed)
        );
        // A note without text or without a valid version is refused.
        let mut empty = second.clone();
        empty.transcript = None;
        assert!(notes.upsert_synced(empty, None, &[]).is_err());
        let mut unversioned = second.clone();
        unversioned.hlc = Some(hlc(1, 0, "a/b"));
        assert!(notes.upsert_synced(unversioned, None, &[]).is_err());
        let mut outside = second;
        outside.id = "../outside".into();
        assert!(notes.upsert_synced(outside, None, &[]).is_err());
    }

    #[test]
    fn a_synced_version_keeps_what_is_only_local() {
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        // A recording here whose transcription failed: not part of sync yet.
        record(directory, "5-1", 5);
        let mut failed = read_record(directory, "5-1").unwrap();
        failed.transcript = None;
        failed.error = Some("Processing was interrupted. Retry this recording.".into());
        store(directory, &failed).unwrap();
        let version = synced("5-1", "Transcribed elsewhere", hlc(3, 0, "other"));
        assert_eq!(
            library(directory).upsert_synced(version, Some(&expected(false, None)), &[]),
            Ok(Applied::Written)
        );
        let saved = read_record(directory, "5-1").unwrap();
        assert_eq!(saved.transcript.as_deref(), Some("Transcribed elsewhere"));
        assert_eq!(saved.error, failed.error);
        assert_eq!(audio_files(directory, "5-1"), vec!["wav"]);
    }

    #[test]
    fn a_call_that_goes_on_takes_no_part_in_sync() {
        let folder = tempfile::tempdir().unwrap();
        let folder = folder.path();
        let mut call = synced("2000-1", "So far.", hlc(1, 0, "a"));
        let ids = |live: &[String]| -> Vec<String> {
            sync_summaries(folder, live)
                .unwrap()
                .into_iter()
                .map(|note| note.id)
                .collect()
        };
        call.local.in_progress = Some(true);
        store(folder, &call).unwrap();
        // Also right after a crash, when nothing is recorded.
        assert_eq!(ids(&[]), Vec::<String>::new());
        assert!(!syncable(&call, &[]));
        call.local.in_progress = None;
        store(folder, &call).unwrap();
        assert_eq!(ids(&[]), ["2000-1"]);
        // Its last words are being written down.
        assert_eq!(ids(&["2000-1".into()]), Vec::<String>::new());
    }

    #[test]
    fn remote_deletes_remove_the_note_and_its_audio_only_as_expected() {
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        let notes = library(directory);
        // An id of its own: other tests hold the sound of theirs meanwhile.
        record(directory, "96-1", 5);
        let mut saved = read_record(directory, "96-1").unwrap();
        saved.hlc = Some(hlc(20, 1, "desk"));
        store(directory, &saved).unwrap();
        assert_eq!(
            notes.delete_synced("96-1", &expected(true, Some(hlc(20, 0, "desk"))), None, &[]),
            Ok(Applied::Changed)
        );
        assert_eq!(
            notes.delete_synced("96-1", &expected(true, None), None, &[]),
            Ok(Applied::Changed)
        );
        {
            // Audio still being transcribed stays until that is over.
            let _transcribing = crate::compact_audio::hold("96-1");
            assert_eq!(
                notes.delete_synced("96-1", &expected(true, Some(hlc(20, 1, "desk"))), None, &[]),
                Ok(Applied::Changed)
            );
        }
        assert!(directory.join("96-1.json").exists());
        assert_eq!(
            notes.delete_synced("96-1", &expected(true, Some(hlc(20, 1, "desk"))), None, &[]),
            Ok(Applied::Written)
        );
        assert!(files_of(directory, "96-1").is_empty());
        // Deleted elsewhere, it can still be restored here.
        assert_eq!(files_of(&directory.join("trash"), "96-1").len(), 2);
        // Nothing left to delete is no change.
        assert_eq!(
            notes.delete_synced("96-1", &expected(false, None), None, &[]),
            Ok(Applied::Written)
        );
        assert_eq!(
            notes.delete_synced("96-1", &expected(true, None), None, &[]),
            Ok(Applied::Changed)
        );
        assert!(notes
            .delete_synced("../6-1", &expected(true, None), None, &[])
            .is_err());
    }

    #[test]
    fn notes_that_cannot_be_files_here_are_skipped() {
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        let notes = library(directory);
        let version = || synced("con", "Reserved on Windows", hlc(1, 0, "phone"));
        assert_eq!(
            notes.upsert_synced(version(), None, &[]),
            Ok(Applied::Skipped)
        );
        assert_eq!(
            notes.delete_synced("NUL", &expected(true, None), None, &[]),
            Ok(Applied::Skipped)
        );
        assert_eq!(fs::read_dir(directory).unwrap().count(), 0);
        // Where file names ignore case, "abc.json" may hold the note "ABC".
        let other = synced("ABC", "Another note", hlc(1, 0, "phone"));
        fs::write(
            directory.join("abc.json"),
            serde_json::to_vec(&other).unwrap(),
        )
        .unwrap();
        let mine = synced("abc", "This note", hlc(2, 0, "phone"));
        assert_eq!(notes.upsert_synced(mine, None, &[]), Ok(Applied::Skipped));
        assert_eq!(
            notes.delete_synced("abc", &expected(true, Some(hlc(1, 0, "phone"))), None, &[]),
            Ok(Applied::Skipped)
        );
        assert_eq!(read_record(directory, "abc"), Some(other));
        assert_eq!(read_note(directory, "abc"), None);
        assert_eq!(sync_summaries(directory, &[]), Ok(vec![]));
    }

    #[test]
    fn audio_less_notes_are_listed_and_exported_for_sync() {
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        record(directory, "1-1", 30);
        let phone = synced("turn_2_abc", "From the phone", hlc(40, 0, "phone"));
        library(directory)
            .upsert_synced(phone.clone(), Some(&expected(false, None)), &[])
            .unwrap();
        // A failed recording without audio, and the recording in progress.
        store(
            directory,
            &Capture {
                id: "3-1".into(),
                created_at_ms: 20,
                error: Some("Processing was interrupted. Retry this recording.".into()),
                ..Default::default()
            },
        )
        .unwrap();
        record(directory, "4-1", 50);

        let listed = list_directory(directory, &["4-1".into()], &mut Shelf::default()).unwrap();
        let shown: Vec<(&str, bool)> = listed
            .iter()
            .map(|listed| (listed.capture.id.as_str(), listed.has_audio))
            .collect();
        // Newest first; the recording in progress is not listed yet.
        assert_eq!(
            shown,
            vec![("turn_2_abc", false), ("1-1", true), ("3-1", false)]
        );
        let json = serde_json::to_value(&listed[0]).unwrap();
        assert_eq!(json["id"], "turn_2_abc");
        assert_eq!(json["hasAudio"], false);
        assert_eq!(json["title"], "Groceries");
        assert_eq!(json["extra"]["privacyMode"], "local");
        assert_eq!(json["segments"][0]["confidence"], 0.9);

        let mut summaries = sync_summaries(directory, &["4-1".into()]).unwrap();
        summaries.sort_by(|a, b| a.id.cmp(&b.id));
        assert_eq!(
            summaries,
            vec![
                SyncSummary {
                    id: "1-1".into(),
                    hlc: None,
                    created_at_ms: 30,
                    updated_at_ms: None,
                },
                SyncSummary {
                    id: "turn_2_abc".into(),
                    hlc: Some(hlc(40, 0, "phone")),
                    created_at_ms: phone.created_at_ms,
                    updated_at_ms: phone.updated_at_ms,
                },
            ]
        );
        assert_eq!(
            serde_json::to_value(&summaries[0]).unwrap(),
            serde_json::json!({ "id": "1-1", "createdAtMs": 30 })
        );
        assert_eq!(read_note(directory, "turn_2_abc"), Some(phone));
    }

    fn sync_on(sync: &Path, device: &str) {
        fs::create_dir_all(sync.join("state")).unwrap();
        fs::write(
            sync.join("state").join("meta.json"),
            serde_json::json!({
                "v": 1,
                "deviceId": device,
                "clock": { "t": 0, "c": 0, "d": device },
            })
            .to_string(),
        )
        .unwrap();
    }

    fn synced_library(folder: &Path) -> Library {
        let captures = folder.join("captures");
        fs::create_dir_all(&captures).unwrap();
        Library {
            captures,
            trash: folder.join("trash"),
            sync: Some(folder.join("sync")),
        }
    }

    #[test]
    fn local_changes_are_stamped_while_sync_is_on() {
        let folder = tempfile::tempdir().unwrap();
        let notes = synced_library(folder.path());
        record(&notes.captures, "3-1", 5);
        // Sync off: an edit carries no version.
        update_record(&notes, "3-1", "first".into(), vec![], None).unwrap();
        let saved = read_record(&notes.captures, "3-1").unwrap();
        assert_eq!(saved.hlc, None);
        assert!(saved.updated_at_ms.is_some());

        sync_on(notes.sync.as_ref().unwrap(), "desk");
        update_record(&notes, "3-1", "second".into(), vec![], None).unwrap();
        let first = read_record(&notes.captures, "3-1").unwrap().hlc.unwrap();
        assert_eq!(first.d, "desk");
        assert!(first.t > 1_700_000_000_000);
        update_record(&notes, "3-1", "third".into(), vec![], None).unwrap();
        let second = read_record(&notes.captures, "3-1").unwrap().hlc.unwrap();
        assert_eq!(second.order(&first), std::cmp::Ordering::Greater);

        // A note stamped far ahead on another device: the edit still wins.
        let mut ahead = read_record(&notes.captures, "3-1").unwrap();
        ahead.hlc = Some(hlc(u64::from(u32::MAX) * 1_000, 4, "phone"));
        store(&notes.captures, &ahead).unwrap();
        update_record(&notes, "3-1", "fourth".into(), vec![], None).unwrap();
        assert_eq!(
            read_record(&notes.captures, "3-1").unwrap().hlc,
            Some(hlc(u64::from(u32::MAX) * 1_000, 5, "desk"))
        );
    }

    #[test]
    fn a_studio_save_keeps_a_version_that_sync_wrote_meanwhile() {
        let folder = tempfile::tempdir().unwrap();
        let notes = synced_library(folder.path());
        sync_on(notes.sync.as_ref().unwrap(), "desk");
        record(&notes.captures, "3-1", 5);
        let opened = update_record(&notes, "3-1", "opened".into(), vec![], None)
            .unwrap()
            .hlc;
        // Saving what the studio opened: no copy.
        let base = EditBase { hlc: opened };
        let saved = update_record(&notes, "3-1", "mine".into(), vec![], Some(&base)).unwrap();
        assert_eq!(saved.conflict_copy, None);
        // The phone edits the note while the studio still shows it.
        let mut remote = read_record(&notes.captures, "3-1").unwrap();
        let theirs = hlc(u64::from(u32::MAX) * 1_000, 0, "phone");
        remote.transcript = Some("edited on the phone".into());
        remote.hlc = Some(theirs.clone());
        store(&notes.captures, &remote).unwrap();
        let base = EditBase { hlc: saved.hlc };
        let saved =
            update_record(&notes, "3-1", "mine, again".into(), vec![], Some(&base)).unwrap();
        // The save is the note, newer than the phone's edit…
        let note = read_record(&notes.captures, "3-1").unwrap();
        assert_eq!(note.transcript.as_deref(), Some("mine, again"));
        assert_eq!(note.hlc, saved.hlc);
        assert_eq!(
            note.hlc.as_ref().unwrap().order(&theirs),
            std::cmp::Ordering::Greater
        );
        // …and the phone's edit is a conflict copy, named as the engine names it.
        let copy_id = saved.conflict_copy.unwrap();
        assert_eq!(copy_id, format!("3-1-c{}phon", base36(theirs.t)));
        let copy = read_record(&notes.captures, &copy_id).unwrap();
        assert_eq!(copy.transcript.as_deref(), Some("edited on the phone"));
        assert_eq!(copy.conflict_of.as_deref(), Some("3-1"));
        assert_eq!(
            copy.hlc.as_ref().unwrap().order(&theirs),
            std::cmp::Ordering::Greater
        );
        // Without a base (an editor that opened no saved version), as before.
        let saved = update_record(&notes, "3-1", "plain".into(), vec![], None).unwrap();
        assert_eq!(saved.conflict_copy, None);
    }

    #[test]
    fn a_new_tag_or_summary_is_no_other_text_for_the_studio() {
        let folder = tempfile::tempdir().unwrap();
        let notes = synced_library(folder.path());
        sync_on(notes.sync.as_ref().unwrap(), "desk");
        record(&notes.captures, "3-1", 5);
        let save = |text: &str, base: Option<Hlc>| {
            let base = EditBase { hlc: base };
            update_record(&notes, "3-1", text.into(), vec![], Some(&base)).unwrap()
        };
        let version = || read_record(&notes.captures, "3-1").unwrap().hlc;
        let note = |key: &str, value: &str| {
            let change = |record: &mut Capture| {
                record.extra.insert(key.into(), value.into());
            };
            notes.change("3-1", || None, change).unwrap().unwrap();
        };
        // Opened from before sync gave it a version.
        note("tags", "Work");
        let opened = save("one", None);
        assert_eq!(opened.conflict_copy, None);
        // A summary, two ticks and a tag, here and on the phone.
        for tick in ["", "first", "second"] {
            note("summary", tick);
        }
        let mut tagged = read_record(&notes.captures, "3-1").unwrap();
        let theirs = hlc(u64::from(u32::MAX) * 1_000, 0, "phone");
        tagged.hlc = Some(theirs.clone());
        tagged.extra.insert("tags".into(), "Home".into());
        tagged.local = Local::default();
        let known = expected(true, version());
        assert_eq!(
            notes.upsert_synced(tagged, Some(&known), &[]),
            Ok(Applied::Written)
        );
        let saved = save("two", opened.hlc.clone());
        assert_eq!(saved.conflict_copy, None);
        let kept = read_record(&notes.captures, "3-1").unwrap();
        assert_eq!(kept.extra["summary"], "second");
        assert_eq!(kept.extra["tags"], "Home");
        // Another text is one still, also with a tag that came after it.
        let mut edited = kept;
        edited.transcript = Some("edited on the phone".into());
        edited.hlc = Some(hlc(theirs.t + 1_000, 0, "phone"));
        let known = expected(true, version());
        assert_eq!(
            notes.upsert_synced(edited, Some(&known), &[]),
            Ok(Applied::Written)
        );
        note("tags", "Work");
        let copy = save("three", saved.hlc).conflict_copy.unwrap();
        let copy = read_record(&notes.captures, &copy).unwrap();
        assert_eq!(copy.transcript.as_deref(), Some("edited on the phone"));
    }

    #[test]
    fn a_text_edit_sets_the_refined_text_aside_and_it_comes_back() {
        let folder = tempfile::tempdir().unwrap();
        let notes = synced_library(folder.path());
        sync_on(notes.sync.as_ref().unwrap(), "desk");
        record(&notes.captures, "3-1", 5);
        let mut dictated = read_record(&notes.captures, "3-1").unwrap();
        dictated.transcript = Some("um buy milk".into());
        dictated.refined_text = Some("Buy milk.".into());
        dictated.segments = vec![segment(0, 900, "um buy milk", None)];
        store(&notes.captures, &dictated).unwrap();
        // Saving the same text (a speaker or a timing changed) keeps it.
        update_record(
            &notes,
            "3-1",
            "um buy milk".into(),
            vec![segment(0, 900, "um buy milk", Some("Ana"))],
            None,
        )
        .unwrap();
        let kept = read_record(&notes.captures, "3-1").unwrap();
        assert_eq!(kept.refined_text.as_deref(), Some("Buy milk."));
        // Editing the text: both apps now show the edit.
        update_record(&notes, "3-1", "Buy oat milk and eggs.".into(), vec![], None).unwrap();
        let edited = read_record(&notes.captures, "3-1").unwrap();
        assert_eq!(edited.transcript.as_deref(), Some("Buy oat milk and eggs."));
        assert_eq!(edited.refined_text, None);
        // The next edit leaves alone what was set aside.
        update_record(&notes, "3-1", "Buy oat milk.".into(), vec![], None).unwrap();
        let swap = || {
            let swapped = notes.change("3-1", || None, swap_previous);
            assert!(swapped.unwrap().unwrap().0);
            read_record(&notes.captures, "3-1").unwrap()
        };
        let back = swap();
        assert_eq!(back.transcript.as_deref(), Some("um buy milk"));
        assert_eq!(back.refined_text.as_deref(), Some("Buy milk."));
        assert_eq!(back.segments[0].speaker.as_deref(), Some("Ana"));
        // And the edit is not lost for it.
        let forth = swap();
        assert_eq!(forth.transcript.as_deref(), Some("Buy oat milk."));
        assert_eq!(forth.refined_text, None);
    }

    #[test]
    fn a_refined_text_that_was_set_aside_outlives_the_next_changes() {
        let folder = tempfile::tempdir().unwrap();
        let notes = library(folder.path());
        record(folder.path(), "3-1", 5);
        let mut dictated = read_record(folder.path(), "3-1").unwrap();
        dictated.transcript = Some("um buy milk".into());
        dictated.refined_text = Some("Buy milk.".into());
        store(folder.path(), &dictated).unwrap();
        update_record(&notes, "3-1", "Buy oat milk.".into(), vec![], None).unwrap();
        // It is transcribed again, with one model after the other.
        for text in ["buy oat milk now", "Buy oat milk, now!"] {
            let again = |record: &mut Capture| {
                let before = record.clone();
                record.transcript = Some(text.into());
                keep_replaced_text(&before, record);
            };
            notes.change("3-1", || None, again).unwrap().unwrap();
        }
        let shown = |record: &Capture| {
            record
                .refined_text
                .clone()
                .or(record.transcript.clone())
                .unwrap()
        };
        let mut seen = vec![shown(&read_record(folder.path(), "3-1").unwrap())];
        for _ in 0..3 {
            let swapped = notes.change("3-1", || None, swap_previous);
            assert!(swapped.unwrap().unwrap().0);
            seen.push(shown(&read_record(folder.path(), "3-1").unwrap()));
        }
        let (newest, before) = ("Buy oat milk, now!", "buy oat milk now");
        assert_eq!(seen, [newest, before, "Buy milk.", newest]);
    }

    #[test]
    fn a_record_from_before_a_refined_text_was_set_aside_is_read() {
        let old = r#"{"transcript":"One.","segments":[],"tookOver":true}"#;
        let read: Previous = serde_json::from_str(old).unwrap();
        assert_eq!((read.refined_text, read.took_over), (None, Some(true)));
        // Without one, it is written as the version before writes it, which
        // skips what it does not know.
        let plain = serde_json::to_value(Previous::default()).unwrap();
        assert_eq!(plain, serde_json::json!({"transcript": "", "segments": []}));
    }

    #[test]
    fn a_save_that_changes_no_word_keeps_the_refined_text() {
        let folder = tempfile::tempdir().unwrap();
        let notes = synced_library(folder.path());
        sync_on(notes.sync.as_ref().unwrap(), "desk");
        // A phone dictation has no timings: the studio splits it into
        // sentences and sends them back joined with a blank line.
        record(&notes.captures, "3-1", 5);
        let mut dictated = read_record(&notes.captures, "3-1").unwrap();
        dictated.transcript = Some("Um so buy milk. Then call Ana about Friday.".into());
        dictated.refined_text = Some("Buy milk, then call Ana about Friday.".into());
        dictated.segments = vec![];
        store(&notes.captures, &dictated).unwrap();
        update_record(
            &notes,
            "3-1",
            "Um so buy milk.\n\nThen call Ana about Friday.".into(),
            vec![
                segment(0, 1_500, "Um so buy milk.", Some("Ana")),
                segment(1_500, 4_000, "Then call Ana about Friday.", None),
            ],
            None,
        )
        .unwrap();
        let kept = read_record(&notes.captures, "3-1").unwrap();
        assert_eq!(
            kept.refined_text.as_deref(),
            Some("Buy milk, then call Ana about Friday.")
        );
        assert_eq!(kept.segments[0].speaker.as_deref(), Some("Ana"));
        // A recording made here joins its segments with a space, the studio
        // with a blank line; the phone refined it meanwhile.
        record(&notes.captures, "3-2", 6);
        let mut recorded = read_record(&notes.captures, "3-2").unwrap();
        recorded.transcript = Some("so buy milk then call Ana".into());
        recorded.refined_text = Some("Buy milk, then call Ana.".into());
        recorded.segments = vec![
            segment(0, 900, "so buy milk", None),
            segment(1_000, 2_000, "then call Ana", None),
        ];
        store(&notes.captures, &recorded).unwrap();
        let named = vec![
            segment(0, 900, "so buy milk", Some("Sam")),
            segment(1_000, 2_000, "then call Ana", None),
        ];
        update_record(
            &notes,
            "3-2",
            "so buy milk\n\nthen call Ana".into(),
            named,
            None,
        )
        .unwrap();
        let kept = read_record(&notes.captures, "3-2").unwrap();
        assert_eq!(
            kept.refined_text.as_deref(),
            Some("Buy milk, then call Ana.")
        );
        // A word edited in one segment: the phone shows the edit.
        update_record(
            &notes,
            "3-2",
            "so buy oat milk\n\nthen call Ana".into(),
            vec![
                segment(0, 900, "so buy oat milk", Some("Sam")),
                segment(1_000, 2_000, "then call Ana", None),
            ],
            None,
        )
        .unwrap();
        let edited = read_record(&notes.captures, "3-2").unwrap();
        assert_eq!(
            edited.transcript.as_deref(),
            Some("so buy oat milk\n\nthen call Ana")
        );
        assert_eq!(edited.refined_text, None);
    }

    #[test]
    fn same_words_ignores_only_the_spacing() {
        assert!(same_words("a b. C d", "a b.\n\nC d"));
        assert!(same_words("  a\tb ", "a b"));
        assert!(same_words("", "  \n"));
        assert!(!same_words("a b", "a c"));
        assert!(!same_words("a b", "ab"));
        assert!(!same_words("a b", "a b."));
        assert!(!same_words("a b", "A b"));
        assert!(!same_words("a b", "b a"));
    }

    #[test]
    fn conflict_copy_ids_follow_sync_core() {
        // The ids sync-core's conflictCopyId gives for the same versions.
        assert_eq!(base36(0), "0");
        assert_eq!(base36(35), "z");
        assert_eq!(base36(36), "10");
        assert_eq!(
            conflict_copy_id("n1", &hlc(1_700_000_000_000, 0, "devA1")),
            "n1-cloyw3v28devA"
        );
        assert_eq!(conflict_copy_id("n1", &hlc(36, 2, "ab")), "n1-c10x2ab");
        let long = "x".repeat(64);
        assert_eq!(
            conflict_copy_id(&long, &hlc(1, 0, "dddd")),
            format!("{}-c1dddd", "x".repeat(57))
        );
    }

    #[test]
    fn a_studio_save_keeps_segment_fields_it_does_not_know() {
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        record(directory, "3-1", 5);
        let mut known = segment(0, 900, "Hello there.", None);
        known
            .extra
            .insert("confidence".into(), serde_json::json!(0.9));
        let mut moved = segment(900, 2000, "General Kenobi.", None);
        moved
            .extra
            .insert("words".into(), serde_json::json!([1, 2]));
        let mut saved = read_record(directory, "3-1").unwrap();
        saved.segments = vec![known, moved];
        store(directory, &saved).unwrap();
        update_record(
            &library(directory),
            "3-1",
            "Hello. General Kenobi.".into(),
            vec![
                segment(0, 900, "Hello.", Some("Obi-Wan")),
                segment(1000, 2000, "General Kenobi.", None),
            ],
            None,
        )
        .unwrap();
        let segments = read_record(directory, "3-1").unwrap().segments;
        assert_eq!(segments[0].text, "Hello.");
        assert_eq!(segments[0].speaker.as_deref(), Some("Obi-Wan"));
        assert_eq!(
            segments[0].extra.get("confidence"),
            Some(&serde_json::json!(0.9))
        );
        // Its timings changed: what was known of it no longer applies.
        assert!(segments[1].extra.is_empty());
    }

    #[test]
    fn segments_with_the_same_timings_keep_their_fields_in_order() {
        let known = |confidence: f64| {
            let mut known = segment(0, 900, "Hello.", None);
            known
                .extra
                .insert("confidence".into(), serde_json::json!(confidence));
            known
        };
        let saved = [known(0.9), segment(900, 1000, "Hi.", None), known(0.5)];
        let mut edited = vec![segment(0, 900, "Hello.", None); 3];
        keep_segment_extras(&saved, &mut edited);
        let confidence = |segment: &WhisperSegment| segment.extra.get("confidence").cloned();
        assert_eq!(confidence(&edited[0]), Some(serde_json::json!(0.9)));
        assert_eq!(confidence(&edited[1]), Some(serde_json::json!(0.5)));
        // Each saved segment is taken once.
        assert_eq!(confidence(&edited[2]), None);
    }

    #[test]
    fn a_retry_that_fails_gives_the_note_no_new_version() {
        let folder = tempfile::tempdir().unwrap();
        let notes = synced_library(folder.path());
        sync_on(notes.sync.as_ref().unwrap(), "desk");
        record(&notes.captures, "3-1", 5);
        let mut saved = read_record(&notes.captures, "3-1").unwrap();
        saved.hlc = Some(hlc(9, 0, "phone"));
        saved.updated_at_ms = Some(7);
        store(&notes.captures, &saved).unwrap();
        let missing = || unreachable!("the note is there");
        // Only the local error changes: same version, same date.
        let ((), changed) = notes
            .change("3-1", missing, |record| {
                record.error = Some("The model is missing.".into())
            })
            .unwrap()
            .unwrap();
        assert!(!changed);
        let failed = read_record(&notes.captures, "3-1").unwrap();
        assert_eq!(failed.error.as_deref(), Some("The model is missing."));
        assert_eq!(failed.hlc, Some(hlc(9, 0, "phone")));
        assert_eq!(failed.updated_at_ms, Some(7));
        // A new transcript is a change to sync.
        let ((), changed) = notes
            .change("3-1", missing, |record| {
                record.error = None;
                record.transcript = Some("transcribed again".into());
            })
            .unwrap()
            .unwrap();
        assert!(changed);
        let done = read_record(&notes.captures, "3-1").unwrap();
        assert_eq!(done.hlc.unwrap().d, "desk");
        assert_ne!(done.updated_at_ms, Some(7));
    }

    fn payload() -> crate::WhisperPayload {
        crate::WhisperPayload {
            audio_bytes: crate::streaming::wav_bytes(&[0; 1_600]),
            mime_type: "audio/wav".into(),
            duration_ms: 100,
            language: None,
            model_path: None,
        }
    }

    fn transcribed(text: &str) -> crate::WhisperResult {
        crate::WhisperResult {
            text: text.into(),
            segments: vec![segment(0, 100, text, None)],
            language: Some("en".into()),
            ..Default::default()
        }
    }

    #[test]
    fn a_note_deleted_while_it_is_transcribed_stays_deleted() {
        let folder = tempfile::tempdir().unwrap();
        let notes = synced_library(folder.path());
        let sync = notes.sync.clone().unwrap();
        sync_on(&sync, "desk");
        let saves = std::cell::Cell::new(0);
        let saved = || saves.set(saves.get() + 1);
        // Kept: saved before and after, and the answer names it.
        let done = notes
            .record_and_transcribe(
                payload(),
                Some("61-1".into()),
                |_| Ok(transcribed("kept")),
                saved,
            )
            .unwrap();
        assert_eq!(done.capture_id.as_deref(), Some("61-1"));
        assert_eq!(saves.get(), 2);
        let kept = read_record(&notes.captures, "61-1").unwrap();
        assert_eq!(kept.transcript.as_deref(), Some("kept"));
        assert_eq!(kept.error, None);
        assert_eq!(files_of(&notes.captures, "61-1"), ["61-1.json", "61-1.wav"]);

        // Deleted from the library while it is transcribed: the text is
        // still answered, but the note does not come back.
        saves.set(0);
        let done = notes
            .record_and_transcribe(
                payload(),
                Some("62-1".into()),
                |_| {
                    assert!(read_record(&notes.captures, "62-1").is_some());
                    notes.delete_by_user("62-1").unwrap();
                    Ok(transcribed("deleted meanwhile"))
                },
                saved,
            )
            .unwrap();
        assert_eq!(done.text, "deleted meanwhile");
        assert_eq!(done.capture_id, None);
        assert_eq!(saves.get(), 1);
        assert!(files_of(&notes.captures, "62-1").is_empty());
        // Its delete still reaches the other devices.
        let deletes: Value =
            serde_json::from_slice(&fs::read(sync.join("deletes.json")).unwrap()).unwrap();
        assert!(deletes["62-1"]["deletedAt"].is_object());

        // Nor does one whose transcription failed after the delete.
        let failed = notes.record_and_transcribe(
            payload(),
            Some("63-1".into()),
            |_| {
                notes.delete_by_user("63-1").unwrap();
                Err("The model is missing.".into())
            },
            || {},
        );
        assert_eq!(failed.unwrap_err(), "The model is missing.");
        assert!(files_of(&notes.captures, "63-1").is_empty());
    }

    #[test]
    fn a_call_is_transcribed_from_its_sides_when_it_cannot_be_mixed() {
        use super::super::streaming::{calls, wav_bytes};
        let folder = tempfile::tempdir().unwrap();
        let folder = folder.path();
        let gone = Err(crate::compact_audio::GONE.to_owned());
        assert_eq!(can_be_transcribed(folder, "1-1"), gone);
        fs::write(folder.join("1-1.you.wav"), wav_bytes(&[100; 16_000])).unwrap();
        // As a disk that is full: the sound to play cannot be written.
        fs::create_dir(folder.join("1-1.mix.tmp")).unwrap();
        assert!(calls::mix_if_missing(folder, "1-1").is_err());
        assert_eq!(can_be_transcribed(folder, "1-1"), Ok(()));
        // Any other recording needs its sound.
        fs::write(folder.join("1-2.wav"), wav_bytes(&[100; 16_000])).unwrap();
        assert_eq!(can_be_transcribed(folder, "1-2"), Ok(()));
    }

    #[test]
    fn a_retry_does_not_bring_back_a_note_deleted_meanwhile() {
        let folder = tempfile::tempdir().unwrap();
        let notes = synced_library(folder.path());
        sync_on(notes.sync.as_ref().unwrap(), "desk");
        record(&notes.captures, "64-1", 5);
        // The Retry began with the note there; the user deleted it since.
        let had_record = read_record(&notes.captures, "64-1").is_some();
        notes.delete_by_user("64-1").unwrap();
        let rebuilt = || (!had_record).then(Capture::default);
        let retried = notes
            .change("64-1", rebuilt, |record| {
                record.transcript = Some("transcribed again".into())
            })
            .unwrap();
        assert_eq!(retried, None);
        assert!(files_of(&notes.captures, "64-1").is_empty());
        // Audio whose record could not be read gets a new one.
        fs::write(notes.captures.join("65-1.wav"), b"RIFF").unwrap();
        let fresh = || {
            Some(Capture {
                id: "65-1".into(),
                ..Default::default()
            })
        };
        let ((), changed) = notes
            .change("65-1", fresh, |record| {
                record.transcript = Some("found".into())
            })
            .unwrap()
            .unwrap();
        assert!(changed);
        let found = read_record(&notes.captures, "65-1").unwrap();
        assert_eq!(found.transcript.as_deref(), Some("found"));
    }

    #[test]
    fn user_deletes_are_kept_for_sync_only_while_sync_is_on() {
        let folder = tempfile::tempdir().unwrap();
        let notes = synced_library(folder.path());
        let sync = notes.sync.clone().unwrap();
        record(&notes.captures, "1-1", 5);
        notes.delete_by_user("1-1").unwrap();
        assert!(!notes.captures.join("1-1.json").exists());
        assert!(!sync.join("deletes.json").exists());

        sync_on(&sync, "desk");
        record(&notes.captures, "2-1", 5);
        let mut saved = read_record(&notes.captures, "2-1").unwrap();
        saved.hlc = Some(hlc(9, 2, "desk"));
        store(&notes.captures, &saved).unwrap();
        // A synced note without audio is deleted the same way.
        notes
            .upsert_synced(synced("turn_3_x", "phone", hlc(4, 0, "phone")), None, &[])
            .unwrap();
        notes.delete_by_user("2-1").unwrap();
        notes.delete_by_user("turn_3_x").unwrap();
        assert_eq!(fs::read_dir(&notes.captures).unwrap().count(), 0);
        let deletes: Value =
            serde_json::from_slice(&fs::read(sync.join("deletes.json")).unwrap()).unwrap();
        // Each keeps the note's version, and is stamped when the user deleted
        // it, however late the engine records it.
        let stamped =
            |id: &str| -> Hlc { serde_json::from_value(deletes[id]["deletedAt"].clone()).unwrap() };
        let (first, second) = (stamped("2-1"), stamped("turn_3_x"));
        assert_eq!(first.d, "desk");
        assert!(first.t > 1_700_000_000_000);
        assert_ne!(second.order(&first), std::cmp::Ordering::Less);
        assert_eq!(
            deletes,
            serde_json::json!({
                "2-1": { "hlc": { "t": 9, "c": 2, "d": "desk" }, "deletedAt": first },
                "turn_3_x": { "hlc": { "t": 4, "c": 0, "d": "phone" }, "deletedAt": second },
            })
        );
    }

    #[test]
    fn retention_keeps_pinned_notes() {
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        let day = 86_400_000;
        let now = 100 * day;
        let mut pinned = synced("turn_1_old", "pinned", hlc(1, 0, "phone"));
        pinned.created_at_ms = now - 40 * day;
        let mut unpinned = synced("turn_2_old", "not pinned", hlc(1, 0, "phone"));
        unpinned.created_at_ms = now - 40 * day;
        unpinned.pinned = None;
        store(directory, &pinned).unwrap();
        store(directory, &unpinned).unwrap();
        // Neither has audio: retention removes the record alone.
        assert_eq!(
            purge_directory(directory, Some(30), now, &mut Shelf::default()).unwrap(),
            1
        );
        assert!(directory.join("turn_1_old.json").exists());
        assert!(!directory.join("turn_2_old.json").exists());
        assert_eq!(
            purge_directory(directory, None, now, &mut Shelf::default()).unwrap(),
            1
        );
        assert_eq!(fs::read_dir(directory).unwrap().count(), 0);
    }

    #[test]
    fn records_from_before_sync_are_saved_as_before() {
        let old = br#"{"id":"1-1","createdAtMs":1,"durationMs":2,"transcript":"hi","error":null,"language":"en","segments":[{"startMs":0,"endMs":10,"text":"hi","speaker":"A"}]}"#;
        let capture: Capture = serde_json::from_slice(old).unwrap();
        assert_eq!(capture.hlc, None);
        assert!(capture.extra.is_empty() && capture.segments[0].extra.is_empty());
        assert_eq!(serde_json::to_vec(&capture).unwrap(), old.to_vec());
    }

    fn result(final_text: &str) -> DictationResult {
        DictationResult {
            final_text: final_text.into(),
            outcome: "pasted".into(),
            app: Some("  Notes\u{0}  App ".into()),
            writing: Some("rules".into()),
            by_program: false,
            as_command: false,
            words: Some(2),
        }
    }

    #[test]
    fn the_last_dictation_is_known_after_a_restart() {
        let listed = |id: &str, transcript: &str, local| Listed {
            capture: Capture {
                id: id.into(),
                transcript: Some(transcript.into()),
                local,
                ..Default::default()
            },
            has_audio: true,
        };
        let pasted = |text: &str, final_is_older| Local {
            final_text: Some(text.into()),
            final_is_older,
            ..Default::default()
        };
        // Not a recording of the Studio, nor a dictation without a word.
        let list = |older| {
            vec![
                listed("4-1", "a meeting", Local::default()),
                listed("3-1", "", pasted(" ", None)),
                listed("2-1", "hello adda", pasted("Hello Ada.", older)),
                listed("1-1", "before", pasted("Before.", None)),
            ]
        };
        assert_eq!(last_text(list(None)).as_deref(), Some("Hello Ada."));
        // Corrected in the Studio since.
        assert_eq!(last_text(list(Some(true))).as_deref(), Some("hello adda"));
        assert_eq!(last_text(vec![]), None);
    }

    #[test]
    fn what_was_pasted_is_kept_beside_what_was_said() {
        let folder = tempfile::tempdir().unwrap();
        let notes = synced_library(folder.path());
        sync_on(notes.sync.as_ref().unwrap(), "desk");
        record(&notes.captures, "1-1", 5);
        let version = Some(hlc(9, 0, "desk"));
        let mut saved = read_record(&notes.captures, "1-1").unwrap();
        saved.hlc = version.clone();
        store(&notes.captures, &saved).unwrap();

        dictation_ended(&notes, "1-1", result("Hello!")).unwrap();
        let kept = read_record(&notes.captures, "1-1").unwrap();
        assert_eq!(kept.transcript.as_deref(), Some("hello"));
        assert_eq!(kept.local.final_text.as_deref(), Some("Hello!"));
        assert_eq!(kept.local.app.as_deref(), Some("Notes App"));
        assert_eq!(kept.local.kind.as_deref(), Some("dictation"));
        assert_eq!(kept.local.by_program, None);
        assert_eq!(kept.local.as_command, None);
        // Nothing for the other devices.
        assert_eq!((kept.hlc, kept.updated_at_ms), (version, None));

        let mut own = result("HELLO!");
        own.by_program = true;
        own.as_command = true;
        dictation_ended(&notes, "1-1", own).unwrap();
        let kept = read_record(&notes.captures, "1-1").unwrap();
        assert_eq!(kept.local.by_program, Some(true));
        assert_eq!(kept.local.as_command, Some(true));

        let mut odd = result("Hello!");
        odd.outcome = "sent".into();
        assert!(dictation_ended(&notes, "1-1", odd).is_err());
        // A dictation deleted while it was pasted stays deleted.
        assert_eq!(
            dictation_ended(&notes, "2-1", result("Hello!")).unwrap_err(),
            NOT_IN_LIBRARY
        );
        assert!(!notes.captures.join("2-1.json").exists());
    }

    #[test]
    fn a_synced_version_of_a_translated_dictation_keeps_the_language_it_was_said_in() {
        let folder = tempfile::tempdir().unwrap();
        let notes = library(folder.path());
        let mut said = synced("1-7", "I will call you back.", hlc(10, 0, "here"));
        said.local.in_english = Some(true);
        store(folder.path(), &said).unwrap();
        let from_there = |language: &str, version| Capture {
            language: Some(language.into()),
            ..synced("1-7", "I will call you back soon.", version)
        };
        let now = |version| {
            notes.upsert_synced(version, None, &[]).unwrap();
            let saved = read_note(folder.path(), "1-7").unwrap();
            (saved.language.unwrap(), saved.local.in_english)
        };
        let pinned_there = from_there("en", hlc(20, 0, "phone"));
        assert_eq!(now(pinned_there), ("fr".into(), Some(true)));
        // Its text is in another language there: it is no translation now.
        let written_anew = from_there("de", hlc(30, 0, "phone"));
        assert_eq!(now(written_anew), ("de".into(), None));
    }

    #[test]
    fn a_synced_version_keeps_what_only_this_device_knows() {
        let folder = tempfile::tempdir().unwrap();
        let notes = library(folder.path());
        notes
            .upsert_synced(synced("1-1", "hello", hlc(1, 0, "desk")), None, &[])
            .unwrap();
        dictation_ended(&notes, "1-1", result("Hello!")).unwrap();
        let event = Event {
            title: "Plan".into(),
            people: vec!["Ada Lovelace".into()],
            ..Default::default()
        };
        notes.save_event("1-1", Some(event.clone())).unwrap();
        // The same words: what was pasted still comes from them.
        let mut starred = synced("1-1", "hello", hlc(2, 0, "phone"));
        starred.pinned = Some(true);
        starred.title = Some("With Ada".into());
        notes.upsert_synced(starred, None, &[]).unwrap();
        let kept = read_record(folder.path(), "1-1").unwrap();
        assert_eq!(kept.pinned, Some(true));
        assert_eq!(kept.local.final_text.as_deref(), Some("Hello!"));
        assert_eq!(kept.local.final_is_older, None);
        assert_eq!(kept.local.event, Some(event));
        // The title from the other device is one that the user gave.
        notes.save_event("1-1", None).unwrap();
        let kept = read_record(folder.path(), "1-1").unwrap();
        assert_eq!(kept.title.as_deref(), Some("With Ada"));
        notes
            .upsert_synced(synced("1-1", "goodbye", hlc(3, 0, "phone")), None, &[])
            .unwrap();
        let kept = read_record(folder.path(), "1-1").unwrap();
        assert_eq!(kept.local.final_text.as_deref(), Some("Hello!"));
        assert_eq!(kept.local.final_is_older, Some(true));
    }

    #[test]
    fn a_text_edited_in_the_studio_is_newer_than_what_was_pasted() {
        let folder = tempfile::tempdir().unwrap();
        let notes = library(folder.path());
        record(folder.path(), "1-1", 5);
        dictation_ended(&notes, "1-1", result("Hello!")).unwrap();
        update_record(&notes, "1-1", " hello ".into(), vec![], None).unwrap();
        let same = read_record(folder.path(), "1-1").unwrap();
        assert_eq!(same.local.final_is_older, None);
        update_record(&notes, "1-1", "hello you".into(), vec![], None).unwrap();
        let edited = read_record(folder.path(), "1-1").unwrap();
        assert_eq!(edited.local.final_is_older, Some(true));
        assert_eq!(edited.local.final_text.as_deref(), Some("Hello!"));
    }

    #[test]
    fn transcribing_again_keeps_the_text_from_before() {
        let folder = tempfile::tempdir().unwrap();
        let notes = library(folder.path());
        record(folder.path(), "1-1", 5);
        dictation_ended(&notes, "1-1", result("Hello!")).unwrap();
        let mut refined = read_record(folder.path(), "1-1").unwrap();
        refined.refined_text = Some("Hello.".into());
        store(folder.path(), &refined).unwrap();
        let again = |text: Option<&str>, error: Option<&str>| {
            notes
                .change(
                    "1-1",
                    || None,
                    |record| {
                        let before = record.clone();
                        record.transcript = text.map(Into::into);
                        record.language = Some("fr".into());
                        record.error = error.map(Into::into);
                        record.local.languages = vec!["fr".into(), "en".into()];
                        record.local.took_over = Some(true);
                        keep_replaced_text(&before, record);
                    },
                )
                .unwrap()
                .unwrap();
            read_record(folder.path(), "1-1").unwrap()
        };
        // Broken off half way: nothing is lost, nothing is marked.
        let failed = again(Some("bon"), Some("The model stopped."));
        assert_eq!(failed.transcript.as_deref(), Some("hello"));
        assert_eq!((failed.error, failed.language), (None, None));
        assert_eq!(failed.local.previous, None);
        assert_eq!(failed.local.took_over, None);
        assert_eq!(failed.refined_text.as_deref(), Some("Hello."));
        assert_eq!(failed.local.languages, [""; 0]);

        let done = again(Some("bonjour"), None);
        assert_eq!(done.transcript.as_deref(), Some("bonjour"));
        assert_eq!(done.local.final_is_older, Some(true));
        assert_eq!(done.refined_text, None);
        assert_eq!(done.local.previous.unwrap().transcript, "hello");

        let swap = || {
            assert!(
                notes
                    .change("1-1", || None, swap_previous)
                    .unwrap()
                    .unwrap()
                    .0
            );
            read_record(folder.path(), "1-1").unwrap()
        };
        let back = swap();
        assert_eq!(back.transcript.as_deref(), Some("hello"));
        assert_eq!((back.language, back.local.final_is_older), (None, None));
        assert_eq!(back.refined_text.as_deref(), Some("Hello."));
        // What wrote a text down belongs to that text.
        assert_eq!(back.local.took_over, None);
        assert_eq!(back.local.languages, [""; 0]);
        assert_eq!(back.local.previous.unwrap().transcript, "bonjour");
        // And the other way again.
        let forth = swap();
        assert_eq!(forth.transcript.as_deref(), Some("bonjour"));
        assert_eq!(forth.language.as_deref(), Some("fr"));
        assert_eq!(forth.local.final_is_older, Some(true));
        assert_eq!(forth.local.took_over, Some(true));
        assert_eq!(forth.local.languages, ["fr", "en"]);

        // The same words leave no copy behind.
        record(folder.path(), "1-1", 5);
        assert_eq!(again(Some("hello"), None).local.previous, None);
    }

    #[test]
    fn a_dictation_written_again_keeps_both_texts_together() {
        let mut record = Capture {
            transcript: Some("um meet ada".into()),
            local: Local {
                final_text: Some("Meet Ada.".into()),
                writing: Some("light".into()),
                by_program: Some(true),
                as_command: Some(true),
                words: Some(2),
                ..Default::default()
            },
            ..Default::default()
        };
        // Transcribed again: other words, then written from them.
        let before = record.clone();
        record.transcript = Some("um meet ada at noon".into());
        keep_replaced_text(&before, &mut record);
        write_again(
            &mut record,
            "Meet Ada at noon.".into(),
            Some("strong".into()),
            Some(4),
        );
        assert_eq!(record.local.final_is_older, None);
        assert_eq!(
            record.local.final_text.as_deref(),
            Some("Meet Ada at noon.")
        );
        // The program of the user's own did not see it. It is still a command.
        assert_eq!(record.local.by_program, None);
        assert_eq!(record.local.as_command, Some(true));
        let new = record.clone();

        // The one from before comes back whole, and so does the new one.
        assert!(swap_previous(&mut record));
        assert_eq!(record.transcript, before.transcript);
        assert_eq!(record.local.final_text, before.local.final_text);
        assert_eq!(record.local.writing, before.local.writing);
        assert_eq!(record.local.by_program, Some(true));
        assert_eq!(record.local.words, Some(2));
        assert!(swap_previous(&mut record));
        assert_eq!(record, new);
    }

    #[test]
    fn the_same_words_written_in_another_way_can_be_taken_back() {
        let mut record = Capture {
            transcript: Some("um meet ada".into()),
            local: Local {
                final_text: Some("Um meet ada.".into()),
                writing: Some("rules".into()),
                ..Default::default()
            },
            ..Default::default()
        };
        let before = record.clone();
        write_again(&mut record, "Meet Ada.".into(), Some("medium".into()), None);
        assert_eq!(record.local.final_text.as_deref(), Some("Meet Ada."));
        assert!(swap_previous(&mut record));
        assert_eq!(record.local.final_text, before.local.final_text);
        assert_eq!(record.transcript, before.transcript);
        // Written the same way once more, there is nothing to choose from.
        record.local.previous = None;
        let before = record.clone();
        write_again(&mut record, "Um meet ada.".into(), None, None);
        assert_eq!(record, before);
    }

    #[test]
    fn the_sound_can_go_before_the_text() {
        let folder = tempfile::tempdir().unwrap();
        let notes = library(folder.path());
        let now = 40 * 86_400_000;
        let old = now - 8 * 86_400_000;
        for (id, created) in [("98-1", old), ("2-1", now), ("3-1", old), ("4-1", old)] {
            record(folder.path(), id, created);
            every_file(folder.path(), id);
        }
        let change = |id: &str, change: fn(&mut Capture)| {
            let mut capture = read_record(folder.path(), id).unwrap();
            change(&mut capture);
            store(folder.path(), &capture).unwrap();
        };
        change("3-1", |capture| capture.pinned = Some(true));
        // Never understood: there is nothing but the sound.
        change("4-1", |capture| capture.transcript = None);
        let text = fs::read(folder.path().join("98-1.json")).unwrap();

        // An id of its own: what is held is held for every test.
        let _held = crate::compact_audio::hold("98-1");
        assert_eq!(notes.purge_sounds(7, now, &[]), Ok(1));
        assert!(files_of(folder.path(), "4-1").is_empty());
        drop(_held);
        assert_eq!(notes.purge_sounds(7, now, &["98-1".into()]), Ok(0));
        assert_eq!(notes.purge_sounds(7, now, &[]), Ok(1));
        assert_eq!(
            files_of(folder.path(), "98-1"),
            ["98-1.json", "98-1.json.tmp"]
        );
        // The record was not written: only the sound went.
        assert_eq!(fs::read(folder.path().join("98-1.json")).unwrap(), text);
        for kept in ["2-1", "3-1"] {
            for sound in ["wav", "you.opus", "others.wav"] {
                assert!(folder.path().join(format!("{kept}.{sound}")).exists());
            }
        }
        let listed = list_directory(folder.path(), &[], &mut Shelf::default()).unwrap();
        let sound = |id: &str| {
            listed
                .iter()
                .any(|one| one.capture.id == id && one.has_audio)
        };
        assert!(!sound("98-1") && sound("2-1"));
    }

    #[test]
    fn what_a_later_version_wrote_stays_in_the_record() {
        let folder = tempfile::tempdir().unwrap();
        let later = r#"{"id":"1-1","createdAtMs":1,"durationMs":2,"transcript":"Hi.","error":null,
            "language":null,"app":"Mail","mood":{"calm":true}}"#;
        fs::write(folder.path().join("1-1.json"), later).unwrap();
        library(folder.path())
            .save_own_notes("1-1", Some("Mine".into()))
            .unwrap();
        let saved: Value =
            serde_json::from_slice(&fs::read(folder.path().join("1-1.json")).unwrap()).unwrap();
        assert_eq!(saved["mood"]["calm"], true);
        assert_eq!(saved["app"], "Mail");
        assert_eq!(saved["ownNotes"], "Mine");
    }

    #[test]
    fn a_recording_without_a_text_keeps_the_error_of_a_retry() {
        let before = Capture {
            error: Some("Interrupted.".into()),
            ..Default::default()
        };
        let mut again = Capture {
            error: Some("The model is missing.".into()),
            transcript: Some("half".into()),
            ..Default::default()
        };
        keep_replaced_text(&before, &mut again);
        assert_eq!(again.error.as_deref(), Some("The model is missing."));
        assert_eq!(again.transcript.as_deref(), Some("half"));
        // Half a text is not given up for the next failure.
        let half = again.clone();
        again.transcript = None;
        again.error = Some("Out of memory.".into());
        keep_replaced_text(&half, &mut again);
        assert_eq!(again.transcript.as_deref(), Some("half"));
        assert_eq!(again.error.as_deref(), Some("Out of memory."));
    }

    #[test]
    fn a_record_is_read_again_only_when_its_file_changed() {
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        let mut shelf = Shelf::default();
        for number in 0..3 {
            record(directory, &format!("{number}-1"), number);
        }
        let list = |shelf: &mut Shelf| -> Vec<(String, Option<String>, bool)> {
            list_directory(directory, &[], shelf)
                .unwrap()
                .into_iter()
                .map(|one| (one.capture.id, one.capture.transcript, one.has_audio))
                .collect()
        };
        let one = |id: &str, text: &str, audio| (id.to_owned(), Some(text.to_owned()), audio);
        assert_eq!(
            list(&mut shelf),
            [
                one("2-1", "hello", true),
                one("1-1", "hello", true),
                one("0-1", "hello", true)
            ]
        );
        // What is remembered is answered as long as the file says the same.
        shelf.0.get_mut("0-1.json").unwrap().capture.transcript = Some("remembered".into());
        let mut changed = read_record(directory, "1-1").unwrap();
        changed.transcript = Some("changed".into());
        store(directory, &changed).unwrap();
        fs::remove_file(directory.join("1-1.wav")).unwrap();
        fs::remove_file(directory.join("2-1.json")).unwrap();
        assert_eq!(
            list(&mut shelf),
            [one("1-1", "changed", false), one("0-1", "remembered", true)]
        );
        assert_eq!(shelf.0.len(), 2);
    }

    #[test]
    fn titles_are_one_line() {
        assert_eq!(one_line(" a \n\t b\u{7} ", 200).as_deref(), Some("a b"));
        assert_eq!(
            one_line("\u{e9}\u{e9}\u{e9}", 2).as_deref(),
            Some("\u{e9}\u{e9}")
        );
        assert_eq!(one_line(" \n ", 200), None);
    }

    #[test]
    fn notes_are_kept_apart_from_recordings() {
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        let note = |id: &str, text: &str, updated_at_ms| Note {
            id: id.into(),
            text: text.into(),
            created_at_ms: 1,
            updated_at_ms,
            ..Default::default()
        };
        write_note(directory, &note("a", "first", 1)).unwrap();
        write_note(directory, &note("b", "second", 2)).unwrap();
        write_note(directory, &note("a", "first, longer", 3)).unwrap();
        fs::write(directory.join("c.json"), "{ half").unwrap();
        let ids: Vec<String> = read_notes(directory)
            .unwrap()
            .into_iter()
            .map(|note| note.id)
            .collect();
        assert_eq!(ids, ["a", "b"]);
        assert!(write_note(directory, &note("../a", "", 1)).is_err());
        assert!(write_note(directory, &note("NUL", "", 1)).is_err());
        let long = "a".repeat(MAX_EDIT_TRANSCRIPT_BYTES + 1);
        assert!(write_note(directory, &note("a", &long, 4)).is_err());
        purge_notes(directory).unwrap();
        assert_eq!(fs::read_dir(directory).unwrap().count(), 0);
    }

    /// Run by hand: cargo test --release -- --ignored --nocapture large_library
    #[test]
    #[ignore = "measures, checks nothing"]
    fn large_library() {
        let folder = tempfile::tempdir().unwrap();
        let directory = folder.path();
        let text = "Some words that somebody said into the microphone today. ".repeat(6);
        for number in 0..5000_u64 {
            let capture = Capture {
                id: format!("{number}-1"),
                created_at_ms: number,
                duration_ms: 20_000,
                transcript: Some(text.clone()),
                segments: vec![segment(0, 3000, &text[..57], None); 6],
                ..Default::default()
            };
            let json = serde_json::to_vec(&capture).unwrap();
            fs::write(directory.join(format!("{number}-1.json")), json).unwrap();
            fs::write(directory.join(format!("{number}-1.wav")), b"RIFF").unwrap();
        }
        let mut shelf = Shelf::default();
        for round in ["first", "again"] {
            let start = std::time::Instant::now();
            let listed = list_directory(directory, &[], &mut shelf).unwrap();
            let read = start.elapsed();
            let json = serde_json::to_string(&listed).unwrap();
            println!(
                "{round}: {} records in {read:?}, {} kB of JSON in {:?}",
                listed.len(),
                json.len() / 1000,
                start.elapsed() - read
            );
        }
    }
}
