//! What the user deletes waits seven days in a folder beside the library, and
//! can be restored until then. Nothing else looks there: not the list and its
//! search, not the AI tools, not the sync.
//!
//! A deleted recording is `trash/{id}.json`, which holds its record as it was,
//! beside its sound. A deleted note is `trash/notes/{id}.json`. That file is
//! written first and removed last, whatever is moved in between, so a crash
//! leaves enough to end what was begun (see `Library::tidy_trash`).
//!
//! What was never to stay does not come here: a dictation into a password
//! field, one of a user who keeps nothing, and what the user's own time limits
//! remove. Those limits hold in the trash as well.
//!
//! With sync on, the other devices are told of a delete at once, not after
//! seven days: until then they would go on showing what is deleted here. A
//! recording that is restored goes back to them as a change made later than
//! the delete, which wins on every device.
use super::*;
use std::time::Duration;

/// How long something stays here.
pub const DAYS: u64 = 7;
const KEPT_MS: u64 = DAYS * 86_400_000;
/// Enough of a text to know it again.
const OPENING_CHARS: usize = 300;

const NOT_IN_TRASH: &str = "This is no longer in the trash.";

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Trashed {
    deleted_at_ms: u64,
    /// The version of the delete, while sync is on.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    version: Option<Hlc>,
    /// The user wants it back. Should the app end right now, it is restored at
    /// the next start.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    restoring: bool,
    capture: Capture,
}

impl Trashed {
    /// Whether somebody changed the note on another device after it was
    /// deleted here.
    pub(super) fn is_before(&self, note: &Capture) -> bool {
        note.hlc
            .as_ref()
            .is_some_and(|written| match &self.version {
                Some(deleted) => written.order(deleted).is_gt(),
                // Deleted while sync was off: only the clock can tell.
                None => written.t > self.deleted_at_ms,
            })
    }

    pub(super) fn into_capture(self) -> Capture {
        self.capture
    }

    fn is_over(&self, now_ms: u64) -> bool {
        self.deleted_at_ms.saturating_add(KEPT_MS) <= now_ms
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TrashedNote {
    deleted_at_ms: u64,
    note: Note,
}

/// The place, which is made for the first thing that is deleted.
pub(super) fn directory(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("trash"))
}

pub(super) fn notes_in(trash: &Path) -> PathBuf {
    trash.join("notes")
}

/// Writes `value` as `{id}.json`, whole or not at all.
fn write(directory: &Path, id: &str, value: &impl Serialize) -> Result<(), String> {
    create_private_dir(directory).map_err(|e| e.to_string())?;
    let bytes = serde_json::to_vec(value).map_err(|e| e.to_string())?;
    replace_file(
        &directory.join(format!("{id}.json.tmp")),
        &directory.join(format!("{id}.json")),
        &bytes,
    )
    .map_err(|e| e.to_string())
}

/// Every `{id}.json` in `directory` that can be read. None without the folder.
fn read_all<T: serde::de::DeserializeOwned>(directory: &Path) -> Vec<(String, T)> {
    fs::read_dir(directory)
        .into_iter()
        .flatten()
        .filter_map(|entry| {
            let name = entry.ok()?.file_name().into_string().ok()?;
            let id = name.strip_suffix(".json")?;
            valid_id(id).ok()?;
            let bytes = fs::read(directory.join(&name)).ok()?;
            Some((id.to_owned(), serde_json::from_slice(&bytes).ok()?))
        })
        .collect()
}

/// Moves the sound of a recording from one folder to the other. What an
/// interruption left half written stays behind.
fn move_sound(from: &Path, to: &Path, id: &str) -> Result<(), String> {
    for extension in SOUND_FILES {
        let name = format!("{id}.{extension}");
        if extension.ends_with(".tmp") || !from.join(&name).exists() {
            continue;
        }
        fs::rename(from.join(&name), to.join(&name)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn has_sound(directory: &Path, id: &str) -> bool {
    SOUND_FILES
        .iter()
        .any(|extension| directory.join(format!("{id}.{extension}")).exists())
}

impl Library {
    fn record_path(&self, id: &str) -> PathBuf {
        self.captures.join(format!("{id}.json"))
    }

    /// The recording `id` as it was deleted.
    pub(super) fn in_trash(&self, id: &str) -> Option<Trashed> {
        let bytes = fs::read(self.trash.join(format!("{id}.json"))).ok()?;
        serde_json::from_slice(&bytes).ok()
    }

    /// Puts a recording into the trash at the user's request.
    pub(super) fn throw_away(&self, id: &str, now_ms: u64) -> Result<(), String> {
        {
            let _records = lock();
            let record = read_record(&self.captures, id).filter(|record| record.id == id);
            if let Some(record) = record {
                if !says_nothing(&record) || has_sound(&self.captures, id) {
                    let version = self.sync.as_deref().and_then(|sync| {
                        crate::sync::local_stamp(sync, record.hlc.as_ref(), now_ms)
                    });
                    return self.throw_away_locked(&record, version, true, now_ms);
                }
            }
        }
        // Nothing that could be restored.
        self.delete_by_user(id)
    }

    /// The same under the lock. `tell` says it to the other devices; `version`
    /// is when it was deleted, as the sync counts.
    pub(super) fn throw_away_locked(
        &self,
        record: &Capture,
        version: Option<Hlc>,
        tell: bool,
        now_ms: u64,
    ) -> Result<(), String> {
        let trashed = Trashed {
            deleted_at_ms: now_ms,
            version,
            restoring: false,
            capture: record.clone(),
        };
        write(&self.trash, &record.id, &trashed)?;
        self.end_throwing_away(&trashed, tell).inspect_err(|_| {
            // It could not go whole, so it stays whole.
            if let (true, Some(sync)) = (tell, &self.sync) {
                let _ = crate::sync::take_back_delete(sync, &record.id);
            }
            if self.record_path(&record.id).exists() {
                let _ = self.take_out_of_trash(&record.id);
            }
        })
    }

    fn end_throwing_away(&self, trashed: &Trashed, tell: bool) -> Result<(), String> {
        let id = &trashed.capture.id;
        move_sound(&self.captures, &self.trash, id)?;
        if let (true, Some(sync)) = (tell, &self.sync) {
            crate::sync::record_delete_at(
                sync,
                id,
                trashed.capture.hlc.clone(),
                trashed.version.clone(),
            )?;
        }
        delete_recording(&self.captures, id)
    }

    /// Gives the sound in the trash back to a recording that is in the library
    /// again, and forgets that it was deleted.
    pub(super) fn take_out_of_trash(&self, id: &str) -> Result<(), String> {
        move_sound(&self.trash, &self.captures, id)?;
        delete_recording(&self.trash, id)
    }

    /// Puts a deleted recording back where it was.
    pub(super) fn restore(&self, id: &str, now_ms: u64) -> Result<(), String> {
        valid_id(id)?;
        let _records = lock();
        let mut trashed = self.in_trash(id).ok_or(NOT_IN_TRASH)?;
        if !self.record_path(id).exists() {
            trashed.restoring = true;
            write(&self.trash, id, &trashed)?;
        }
        self.end_restoring(trashed, now_ms)
    }

    fn end_restoring(&self, trashed: Trashed, now_ms: u64) -> Result<(), String> {
        let Trashed {
            version,
            mut capture,
            ..
        } = trashed;
        let id = capture.id.clone();
        move_sound(&self.trash, &self.captures, &id)?;
        if !self.record_path(&id).exists() {
            if let Some(sync) = &self.sync {
                crate::sync::take_back_delete(sync, &id)?;
            }
            // Later than the delete, on every device: by its version while
            // sync is on, and by its time when sync is turned on afterwards.
            let later = |one: &Hlc, other: &Hlc| one.order(other).is_gt();
            if let Some(deleted) = version {
                if !capture.hlc.as_ref().is_some_and(|hlc| later(hlc, &deleted)) {
                    capture.hlc = Some(deleted);
                }
            }
            capture.updated_at_ms = Some(now_ms);
            self.save_local(&mut capture)?;
        }
        delete_recording(&self.trash, &id)
    }

    /// Ends what a crash cut short, then removes what has been here for seven
    /// days.
    pub(super) fn tidy_trash(&self, now_ms: u64) {
        let _records = lock();
        for (id, trashed) in read_all::<Trashed>(&self.trash) {
            if trashed.capture.id != id {
                continue;
            }
            if trashed.restoring {
                let _ = self.end_restoring(trashed, now_ms);
            } else if self.record_path(&id).exists() {
                // It was on its way here, or it came back changed.
                let _ = if read_record(&self.captures, &id).as_ref() == Some(&trashed.capture) {
                    self.end_throwing_away(&trashed, true)
                } else {
                    self.take_out_of_trash(&id)
                };
            } else if trashed.is_over(now_ms) {
                let _ = delete_recording(&self.trash, &id);
            }
        }
        let _notes = notes::lock();
        let notes = notes_in(&self.trash);
        for (id, trashed) in read_all::<TrashedNote>(&notes) {
            if trashed.deleted_at_ms.saturating_add(KEPT_MS) <= now_ms {
                let _ = remove_note(&notes, &id);
                notes::all().forget_deleted(|one| one == id);
            }
        }
    }

    /// The user's limit for recordings holds here too. A recording is never
    /// kept longer because it was deleted.
    pub(super) fn limit_trash(&self, days: u32, now_ms: u64) -> Result<(), String> {
        let cutoff_ms = cutoff(days, now_ms);
        let _records = lock();
        let mut done = Ok(());
        for (id, trashed) in read_all::<Trashed>(&self.trash) {
            if is_over(&trashed.capture, cutoff_ms) {
                done = done.and(delete_recording(&self.trash, &id));
            }
        }
        done
    }

    /// And the one for their sound. To be called under the lock.
    pub(super) fn limit_trashed_sounds(&self, cutoff_ms: u64) -> Result<(), String> {
        for (id, trashed) in read_all::<Trashed>(&self.trash) {
            if !is_over(&trashed.capture, cutoff_ms) || !has_sound(&self.trash, &id) {
                continue;
            }
            if says_nothing(&trashed.capture) {
                delete_recording(&self.trash, &id)?;
            } else {
                remove_sound(&self.trash, &id)?;
            }
        }
        Ok(())
    }

    /// Removes everything here, also what cannot be read. What cannot be
    /// deleted does not keep the rest. The records go last, and one whose sound
    /// is still there stays: without it, nobody would see that sound again.
    pub(super) fn empty_trash(&self) -> Result<(), String> {
        let _records = lock();
        let _notes = notes::lock();
        let mut done = Ok(());
        for directory in [notes_in(&self.trash), self.trash.clone()] {
            for are_records in [false, true] {
                for entry in fs::read_dir(&directory).into_iter().flatten().flatten() {
                    let name = entry.file_name();
                    let id = name.to_str().and_then(|name| name.strip_suffix(".json"));
                    if id.is_some() == are_records
                        && !id.is_some_and(|id| has_sound(&directory, id))
                        && entry.file_type().is_ok_and(|kind| kind.is_file())
                    {
                        done = done.and(fs::remove_file(entry.path()).map_err(|e| e.to_string()));
                    }
                }
            }
        }
        done
    }

    /// Changes what is in the trash, so that a restored recording does not
    /// bring back, say, a tag that was removed everywhere.
    pub(super) fn change_trashed(&self, change: impl Fn(&mut Capture) -> bool) {
        for (id, mut trashed) in read_all::<Trashed>(&self.trash) {
            if change(&mut trashed.capture) {
                let _ = write(&self.trash, &id, &trashed);
            }
        }
    }
}

/// Puts the note `id` of the folder `notes` into the trash. An empty one is
/// not worth it.
pub(super) fn throw_note_away(
    notes: &Path,
    trash: &Path,
    id: &str,
    now_ms: u64,
) -> Result<(), String> {
    // One that another program has right now is not an empty one.
    let bytes = match fs::read(notes.join(format!("{id}.json"))) {
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => None,
        read => Some(read.map_err(|error| error.to_string())?),
    };
    let note = bytes
        .and_then(|bytes| serde_json::from_slice::<Note>(&bytes).ok())
        .filter(|note| !note.text.trim().is_empty());
    if let Some(note) = note {
        let deleted = TrashedNote {
            deleted_at_ms: now_ms,
            note,
        };
        write(&notes_in(trash), id, &deleted)?;
    }
    remove_note(notes, id)
}

/// Before `note` is copied in from a file: what the user made of it the last
/// time, and deleted, stays in the trash. It gets an id of its own there, so
/// that both can be in the notes. Only an undo takes a note out of the trash.
pub(super) fn keep_beside(trash: &Path, note: &Note) -> Result<(), String> {
    let folder = notes_in(trash);
    // One that another program has right now is there all the same, and would
    // be gone for good.
    let bytes = match fs::read(folder.join(format!("{}.json", note.id))) {
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        read => read.map_err(|error| error.to_string())?,
    };
    let deleted = serde_json::from_slice::<TrashedNote>(&bytes)
        .ok()
        // As it is in the file: nothing is lost.
        .filter(|deleted| {
            deleted.note.text != note.text
                || !deleted.note.tags.is_empty()
                || !deleted.note.versions.is_null()
        });
    let Some(mut deleted) = deleted else {
        return Ok(());
    };
    let id = format!("{}-{}", note.id, deleted.deleted_at_ms);
    valid_id(&id)?;
    deleted.note.id.clone_from(&id);
    write(&folder, &id, &deleted)?;
    remove_note(&folder, &note.id)
}

/// The note is back, or gone for good.
pub(super) fn forget_note(trash: &Path, id: &str) {
    let _ = remove_note(&notes_in(trash), id);
}

pub(super) fn restore_note(notes: &Path, trash: &Path, id: &str) -> Result<(), String> {
    valid_id(id)?;
    let file = notes_in(trash).join(format!("{id}.json"));
    let bytes = fs::read(file).map_err(|_| NOT_IN_TRASH)?;
    let trashed: TrashedNote = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
    // One that was written again meanwhile is the newer one.
    if !notes.join(format!("{id}.json")).exists() {
        write_note(notes, &trashed.note)?;
    }
    remove_note(&notes_in(trash), id)
}

pub(super) fn change_trashed_notes(trash: &Path, change: impl Fn(&mut Note) -> bool) {
    let folder = notes_in(trash);
    for (id, mut trashed) in read_all::<TrashedNote>(&folder) {
        if change(&mut trashed.note) {
            let _ = write(&folder, &id, &trashed);
        }
    }
}

/// What is shown of something in the trash.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InTrash {
    id: String,
    /// "dictation", "recording", "file", "call" or "note". Older recordings do
    /// not say.
    #[serde(skip_serializing_if = "Option::is_none")]
    kind: Option<String>,
    deleted_at_ms: u64,
    created_at_ms: u64,
    /// The user's own limit counts from here (see `is_over`).
    #[serde(skip_serializing_if = "Option::is_none")]
    added_at_ms: Option<u64>,
    pinned: bool,
    duration_ms: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    title: Option<String>,
    /// How its text begins.
    text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    app: Option<String>,
    has_audio: bool,
    bytes: u64,
}

fn opening(text: &str) -> String {
    text.trim_start().chars().take(OPENING_CHARS).collect()
}

fn size_of(directory: &Path, id: &str) -> u64 {
    SOUND_FILES
        .into_iter()
        .chain(["json"])
        .filter_map(|extension| fs::metadata(directory.join(format!("{id}.{extension}"))).ok())
        .map(|metadata| metadata.len())
        .sum()
}

/// Everything in `trash`, what was deleted last first.
pub(super) fn list(trash: &Path) -> Vec<InTrash> {
    let recordings = read_all::<Trashed>(trash).into_iter().map(|(id, trashed)| {
        let Capture {
            created_at_ms,
            duration_ms,
            title,
            transcript,
            pinned,
            local,
            ..
        } = trashed.capture;
        let written = local.final_text.filter(|text| !text.trim().is_empty());
        InTrash {
            deleted_at_ms: trashed.deleted_at_ms,
            created_at_ms,
            added_at_ms: local.added_at_ms,
            pinned: pinned == Some(true),
            duration_ms,
            title,
            text: opening(&written.or(transcript).unwrap_or_default()),
            app: local.app,
            kind: local.kind,
            has_audio: has_sound(trash, &id),
            bytes: size_of(trash, &id),
            id,
        }
    });
    let folder = notes_in(trash);
    let notes = read_all::<TrashedNote>(&folder)
        .into_iter()
        .map(|(id, trashed)| InTrash {
            kind: Some("note".into()),
            deleted_at_ms: trashed.deleted_at_ms,
            created_at_ms: trashed.note.created_at_ms,
            text: opening(&trashed.note.text),
            bytes: size_of(&folder, &id),
            id,
            ..Default::default()
        });
    let mut all: Vec<InTrash> = recordings.chain(notes).collect();
    all.sort_by_key(|one| std::cmp::Reverse(one.deleted_at_ms));
    all
}

/// The app often runs for weeks, and nobody has to open the trash.
const LOOK_EVERY: Duration = Duration::from_secs(60 * 60);

/// Looks at once, and then again and again, as long as `look` wants to.
fn keep_looking(every: Duration, mut look: impl FnMut() -> bool) {
    while look() {
        std::thread::sleep(every);
    }
}

/// Looks after the trash from the start on: what a crash cut short is ended,
/// and what has been there for seven days goes, also while the app only waits
/// in the background.
pub fn look_after(app: &tauri::AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        keep_looking(LOOK_EVERY, || {
            if let Ok(library) = Library::open(&app) {
                library.tidy_trash(crate::sync::now_ms());
            }
            true
        });
    });
}

#[tauri::command(async)]
pub fn list_trash(app: tauri::AppHandle) -> Result<Vec<InTrash>, String> {
    let library = Library::open(&app)?;
    library.tidy_trash(crate::sync::now_ms());
    Ok(list(&library.trash))
}

/// Puts recordings and notes back. Those that could not be are answered.
#[tauri::command(async)]
pub fn restore_from_trash(
    app: tauri::AppHandle,
    recordings: Vec<String>,
    notes: Vec<String>,
) -> Result<Vec<String>, String> {
    let library = Library::open(&app)?;
    let now_ms = crate::sync::now_ms();
    let mut failed = recordings;
    failed.retain(|id| library.restore(id, now_ms).is_err());
    if !notes.is_empty() {
        failed.extend(notes::restore_all(&app, notes)?);
    }
    changed_here(&app, &library);
    Ok(failed)
}

/// Deletes recordings and notes in the trash for good.
#[tauri::command(async)]
pub fn delete_from_trash(
    app: tauri::AppHandle,
    recordings: Vec<String>,
    notes: Vec<String>,
) -> Result<(), String> {
    let library = Library::open(&app)?;
    for id in recordings.iter().chain(&notes) {
        valid_id(id)?;
    }
    {
        let _records = lock();
        for id in &recordings {
            delete_recording(&library.trash, id)?;
        }
    }
    let _notes = notes::lock();
    for id in &notes {
        remove_note(&notes_in(&library.trash), id)?;
    }
    notes::all().forget_deleted(|id| notes.iter().any(|one| one == id));
    Ok(())
}

#[tauri::command(async)]
pub fn empty_trash(app: tauri::AppHandle) -> Result<(), String> {
    let emptied = Library::open(&app)?.empty_trash();
    // Also when one file stays: the others are gone for good.
    notes::all().forget_deleted(|_| true);
    emptied
}

#[cfg(test)]
mod tests;
