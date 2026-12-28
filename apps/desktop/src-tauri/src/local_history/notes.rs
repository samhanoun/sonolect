//! The notes while somebody writes in them, in whichever window that is.
//!
//! The page Notes and the small window for notes show the same notes, and both
//! can write in the same one. What they have in common is here: every change
//! is told at once and counted, so a page that did not know the last one hears
//! of it instead of writing over it, and puts its own words into the newer
//! text (`src/noteMerge.ts`). The other window is told of what was taken.
//!
//! A change is safe as soon as it is here, also when its page is gone a moment
//! later. It goes to the disk after a short pause, and at the end of the app.
use super::*;
use std::sync::LazyLock;
use std::time::{Duration, Instant};

/// Tells the windows with notes that one changed.
const CHANGED_EVENT: &str = "sonolect://notes/changed";
/// Tells them that nothing can be written, or that it can be again.
const PROBLEM_EVENT: &str = "sonolect://notes/problem";
const WINDOWS: [&str; 2] = ["main", crate::notes_window::LABEL];

/// How long nothing changes before a note is written.
const WRITE_AFTER: Duration = Duration::from_millis(400);
/// The longest a change waits while somebody goes on writing.
const LONGEST_WAIT: Duration = Duration::from_secs(2);
/// A full disk may have room again.
const TRY_AGAIN: Duration = Duration::from_secs(5);

/// After such a pause, what is written next is something new: the state from
/// before it is kept.
const PAUSE_MS: u64 = 2 * 60_000;
/// Somebody who never pauses gets one so often.
const LONGEST_WITHOUT_MS: u64 = 5 * 60_000;
/// And one before so many characters go away, or come in, at once.
const MANY_GONE: usize = 50;
const MANY_NEW: usize = 200;

/// Where notes are, and where they are when they were deleted.
pub(super) struct Folder {
    pub notes: PathBuf,
    pub trash: PathBuf,
}

impl Folder {
    pub fn of(app: &tauri::AppHandle) -> Result<Self, String> {
        Ok(Self {
            notes: notes_directory(app)?,
            trash: trash::directory(app)?,
        })
    }
}

/// A note as a page wrote it.
#[derive(Default)]
struct Change {
    note: Note,
    /// The change of this note that the page knew. None: it is a new one.
    base: Option<u64>,
    /// The change up to which the page knows whether everything was deleted.
    seen: u64,
    /// The state from before is worth keeping, however little changed.
    step: bool,
}

/// What became of a change.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Answer {
    rev: u64,
    /// Somebody else changed the note meanwhile: nothing was taken, and this
    /// is how it is now.
    #[serde(skip_serializing_if = "Option::is_none")]
    note: Option<Note>,
    /// Somebody deleted it meanwhile. This was in it.
    #[serde(skip_serializing_if = "Option::is_none")]
    was: Option<String>,
    /// Everything was deleted meanwhile, for good.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    gone: bool,
    /// Why nothing gets to the disk right now.
    #[serde(skip_serializing_if = "Option::is_none")]
    problem: Option<String>,
}

/// What the windows are told.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
struct News {
    rev: u64,
    /// None: every note is gone for good.
    id: Option<String>,
    note: Option<Note>,
    /// What was in it, if it is in the trash now.
    was: Option<String>,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Listed {
    rev: u64,
    notes: Vec<ListedNote>,
}

#[derive(Debug, PartialEq, Serialize)]
struct ListedNote {
    #[serde(flatten)]
    note: Note,
    rev: u64,
}

/// A note as the pages get it. Its earlier states are asked for.
fn shown(note: &Note) -> Note {
    Note {
        id: note.id.clone(),
        text: note.text.clone(),
        created_at_ms: note.created_at_ms,
        updated_at_ms: note.updated_at_ms,
        tags: note.tags.clone(),
        versions: Value::Null,
        later: note.later.clone(),
    }
}

/// Nothing in it, and nothing that could be put back: no file for it either.
fn is_nothing(note: &Note) -> bool {
    note.text.trim().is_empty() && note.versions.is_null()
}

/// A note that somebody writes in, or did since the start of the app.
struct Open {
    note: Note,
    /// Since when it is not on the disk as it is here.
    waits: Option<Instant>,
    changed: Instant,
    changes: u64,
    /// It was deleted before: it has to leave the trash.
    back: bool,
    /// When a state was kept, or somebody began to write.
    kept_at_ms: u64,
    shrinking: Option<Shrinking>,
}

/// Somebody holds the key that deletes.
struct Shrinking {
    /// The text before the first character went, and when it was written: it
    /// has all that went since. None: it is kept already.
    before: Option<(u64, String)>,
    gone: usize,
}

impl Open {
    fn new(note: Note) -> Self {
        let kept_at_ms = note_versions::list(&note.versions)
            .first()
            .map_or(0, |newest| newest.kept_at_ms);
        Self {
            note,
            waits: None,
            changed: Instant::now(),
            changes: 0,
            back: false,
            kept_at_ms,
            shrinking: None,
        }
    }

    fn touch(&mut self) {
        self.changes += 1;
        self.changed = Instant::now();
        self.waits.get_or_insert(self.changed);
    }

    fn is_due(&self, now: Instant) -> bool {
        self.waits.is_some_and(|since| {
            now.duration_since(self.changed) >= WRITE_AFTER
                || now.duration_since(since) >= LONGEST_WAIT
        })
    }

    /// Takes over what a page wrote. `keeps`: see `Notes::save`.
    fn change(&mut self, note: Note, step: bool, keeps: bool, now_ms: u64) {
        if keeps {
            self.before_change(&note.text, step, now_ms);
        } else {
            // Those from before the user wanted that go as well.
            self.note.versions = Value::Null;
            self.shrinking = None;
        }
        self.note.text = note.text;
        self.note.tags = note.tags;
        self.note.updated_at_ms = note.updated_at_ms;
        self.touch();
    }

    /// Keeps the state from before a change, if it is one to come back to.
    fn before_change(&mut self, text: &str, step: bool, now_ms: u64) {
        let old = &self.note.text;
        if old == text {
            return;
        }
        if old.trim().is_empty() {
            // What comes in now is new.
            self.shrinking = None;
            return;
        }
        let (before, after) = note_versions::in_common(old, text);
        let gone = old[before..old.len() - after].chars().count();
        let new = text[before..text.len() - after].chars().count();
        if self.kept_at_ms == 0 {
            self.kept_at_ms = self.note.updated_at_ms;
        }
        let paused = now_ms.saturating_sub(self.note.updated_at_ms) >= PAUSE_MS;
        let long_ago = now_ms.saturating_sub(self.kept_at_ms) >= LONGEST_WITHOUT_MS;
        // However short it was: nothing else has it any more.
        let nothing_left = text.trim().is_empty() || gone == old.chars().count();
        if step || paused || new >= MANY_NEW {
            // How it is now is how somebody left it.
            self.shrinking = None;
        }
        let gone = gone + self.shrinking.as_ref().map_or(0, |run| run.gone);
        let is_worth_it =
            step || paused || long_ago || nothing_left || gone >= MANY_GONE || new >= MANY_NEW;
        let only_deletes = new == 0;
        if !is_worth_it && !only_deletes {
            self.shrinking = None;
            return;
        }
        let mut run = self.shrinking.take().unwrap_or_else(|| Shrinking {
            before: Some((self.note.updated_at_ms, old.clone())),
            gone: 0,
        });
        run.gone = gone;
        if is_worth_it {
            if let Some((at_ms, text)) = run.before.take() {
                note_versions::keep(&mut self.note.versions, at_ms, &text, now_ms);
                self.kept_at_ms = now_ms;
            }
        }
        // What is written now is not in that state.
        self.shrinking = only_deletes.then_some(run);
    }
}

struct Gone {
    rev: u64,
    note: Note,
}

#[derive(Default)]
struct Desk {
    /// Counts the changes of all notes since the start of the app.
    rev: u64,
    /// The one with which everything was deleted.
    emptied: u64,
    /// The last one of each note. None: not since the start.
    revs: HashMap<String, u64>,
    open: HashMap<String, Open>,
    gone: HashMap<String, Gone>,
    /// Somebody looks after what waits.
    writes: bool,
    problem: Option<String>,
}

impl Desk {
    fn count(&mut self, id: &str) -> u64 {
        self.rev += 1;
        self.revs.insert(id.into(), self.rev);
        self.rev
    }

    fn rev_of(&self, id: &str) -> u64 {
        self.revs.get(id).copied().unwrap_or(0)
    }

    /// The note `id` as it is now. None: it was deleted, or never there. That
    /// its file cannot be read right now, because a backup or a virus scanner
    /// has it, is neither of them: whoever wrote over it then would take what
    /// else is in it away.
    fn living(&mut self, folder: &Folder, id: &str) -> Result<Option<&mut Open>, String> {
        if self.gone.contains_key(id) {
            return Ok(None);
        }
        if !self.open.contains_key(id) {
            let bytes = match fs::read(folder.notes.join(format!("{id}.json"))) {
                Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
                read => read.map_err(|e| e.to_string())?,
            };
            let note = serde_json::from_slice::<Note>(&bytes).ok();
            let Some(note) = note.filter(|note| note.id == id) else {
                return Ok(None);
            };
            self.open.insert(id.into(), Open::new(note));
        }
        Ok(self.open.get_mut(id))
    }

    fn take(
        &mut self,
        folder: &Folder,
        change: Change,
        keeps: bool,
        now_ms: u64,
    ) -> Result<Answer, String> {
        let Change {
            mut note,
            base,
            seen,
            step,
        } = change;
        if seen < self.emptied {
            return Ok(Answer {
                rev: self.emptied,
                gone: true,
                ..Default::default()
            });
        }
        let id = note.id.clone();
        if let Some(gone) = self.gone.get(&id) {
            if base != Some(gone.rev) {
                return Ok(Answer {
                    rev: gone.rev,
                    was: Some(gone.note.text.clone()),
                    ..Default::default()
                });
            }
            // Brought back, with all that it had, and changed as any other.
            if let Some(Gone { note: before, .. }) = self.gone.remove(&id) {
                let created_at_ms = note.created_at_ms;
                self.start(Note {
                    created_at_ms,
                    ..before
                })
                .change(note, step, keeps, now_ms);
            }
            return Ok(self.taken(&id));
        }
        let rev = self.rev_of(&id);
        let Some(open) = self.living(folder, &id)? else {
            note.versions = Value::Null;
            self.start(note);
            return Ok(self.taken(&id));
        };
        if base != Some(rev) {
            return Ok(Answer {
                rev,
                note: Some(shown(&open.note)),
                ..Default::default()
            });
        }
        if open.note.text == note.text && open.note.tags == note.tags {
            return Ok(Answer {
                rev,
                ..Default::default()
            });
        }
        open.change(note, step, keeps, now_ms);
        Ok(self.taken(&id))
    }

    fn start(&mut self, note: Note) -> &mut Open {
        let mut open = Open::new(note);
        open.back = true;
        open.touch();
        let id = open.note.id.clone();
        self.open.remove(&id);
        self.open.entry(id).or_insert(open)
    }

    fn taken(&mut self, id: &str) -> Answer {
        Answer {
            rev: self.count(id),
            problem: self.problem.clone(),
            ..Default::default()
        }
    }

    fn news_of(&self, id: &str) -> Option<News> {
        self.open.get(id).map(|open| News {
            rev: self.rev_of(id),
            id: Some(id.into()),
            note: Some(shown(&open.note)),
            was: None,
        })
    }
}

/// The notes on the disk and those that are on their way there.
#[derive(Default)]
pub(super) struct Notes {
    /// Whoever changes something in the folders. Taken before `desk`, which is
    /// never held while something is written: nobody waits for it to type.
    files: Mutex<()>,
    desk: Mutex<Desk>,
}

static NOTES: LazyLock<Notes> = LazyLock::new(Notes::default);

/// To be held while something in the folders of the notes is changed.
pub(super) fn lock() -> MutexGuard<'static, ()> {
    NOTES.lock()
}

fn locked<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

impl Notes {
    fn lock(&self) -> MutexGuard<'_, ()> {
        locked(&self.files)
    }

    fn desk(&self) -> MutexGuard<'_, Desk> {
        locked(&self.desk)
    }

    /// Takes a change, or says what the page did not know. `keeps` is false
    /// for a user who keeps nothing of what is dictated: then no earlier state
    /// is kept, it could have a dictation in it, and those it has go.
    fn save(
        &self,
        folder: &Folder,
        change: Change,
        keeps: bool,
        now_ms: u64,
    ) -> Result<Answer, String> {
        may_be_written(&change.note)?;
        self.desk().take(folder, change, keeps, now_ms)
    }

    /// Writes what waits and is `wanted`. To be called with `lock` held.
    fn write(&self, folder: &Folder, wanted: impl Fn(&Open) -> bool) -> Result<(), String> {
        let waiting: Vec<(Note, u64, bool)> = self
            .desk()
            .open
            .values()
            .filter(|open| open.waits.is_some() && wanted(open))
            .map(|open| (open.note.clone(), open.changes, open.back))
            .collect();
        let mut problem = None;
        for (note, changes, back) in waiting {
            let written = if is_nothing(&note) {
                remove_note(&folder.notes, &note.id)
            } else {
                write_note(&folder.notes, &note)
            };
            if let Err(error) = written {
                problem = Some(error);
                continue;
            }
            if back {
                trash::forget_note(&folder.trash, &note.id);
            }
            if let Some(open) = self.desk().open.get_mut(&note.id) {
                open.back = false;
                // Somebody wrote on meanwhile: that waits from now on.
                open.waits = (open.changes != changes).then(Instant::now);
            }
        }
        self.desk().problem.clone_from(&problem);
        problem.map_or(Ok(()), Err)
    }

    fn write_all(&self, folder: &Folder) -> Result<(), String> {
        self.write(folder, |_| true)
    }

    fn list(&self, folder: &Folder) -> Result<Listed, String> {
        let _files = self.lock();
        let saved = read_notes(&folder.notes)?;
        let desk = self.desk();
        let mut notes: Vec<ListedNote> = saved
            .iter()
            .filter(|note| !desk.open.contains_key(&note.id))
            .chain(desk.open.values().map(|open| &open.note))
            .filter(|note| !is_nothing(note))
            .map(|note| ListedNote {
                rev: desk.rev_of(&note.id),
                note: shown(note),
            })
            .collect();
        notes.sort_by_key(|one| std::cmp::Reverse(one.note.updated_at_ms));
        Ok(Listed {
            rev: desk.rev,
            notes,
        })
    }

    /// Makes room for a note that is copied in from a file, which gives it the
    /// same id every time. What the user made of it the last time, and
    /// deleted, stays in the trash.
    fn make_room(&self, folder: &Folder, note: &Note) -> Result<(), String> {
        may_be_written(note)?;
        let _files = self.lock();
        trash::keep_beside(&folder.trash, note)?;
        let mut desk = self.desk();
        desk.gone.remove(&note.id);
        // One that was emptied is in no list. Its file may still have the old
        // text, if that was a moment ago.
        if desk
            .open
            .get(&note.id)
            .is_some_and(|open| is_nothing(&open.note))
        {
            remove_note(&folder.notes, &note.id)?;
            desk.open.remove(&note.id);
        }
        Ok(())
    }

    /// Writes this note at once.
    fn write_now(&self, folder: &Folder, id: &str) -> Result<(), String> {
        let _files = self.lock();
        self.write_one(folder, id)
    }

    /// Writes this note. Whether that works says nothing about the others: one
    /// of them may wait for a disk that has no room, or a program that has its
    /// file. To be called with `lock` held.
    fn write_one(&self, folder: &Folder, id: &str) -> Result<(), String> {
        let before = self.desk().problem.clone();
        let written = self.write(folder, |open| open.note.id == id);
        self.desk().problem = before;
        written
    }

    /// Lets go of a note that nobody has open: a whole folder of them does not
    /// have to stay in memory.
    fn put_away(&self, id: &str) {
        let mut desk = self.desk();
        if desk.open.get(id).is_some_and(|open| open.waits.is_none()) {
            desk.open.remove(id);
        }
    }

    /// Takes back a note that was copied in from a file. The file is still
    /// there, so it does not go into the trash. Only one that nobody wrote in
    /// or gave a tag, not even for a moment: None is one that stays.
    fn take_back(
        &self,
        folder: &Folder,
        id: &str,
        as_it_came: &str,
    ) -> Result<Option<News>, String> {
        valid_id(id)?;
        let _files = self.lock();
        let mut desk = self.desk();
        // One that cannot be read may be anything.
        let is_untouched =
            desk.living(folder, id)
                .ok()
                .flatten()
                .is_some_and(|Open { note, .. }| {
                    note.text == as_it_came
                        && note.tags.is_empty()
                        && note.versions.is_null()
                        && note.later.is_empty()
                });
        if !is_untouched {
            return Ok(None);
        }
        remove_note(&folder.notes, id)?;
        let rev = desk.count(id);
        if let Some(Open { note, .. }) = desk.open.remove(id) {
            desk.gone.insert(id.into(), Gone { rev, note });
        }
        Ok(Some(News {
            rev,
            id: Some(id.into()),
            note: None,
            was: Some(as_it_came.into()),
        }))
    }

    /// Puts a note into the trash, with the last that was written in it.
    fn delete(&self, folder: &Folder, id: &str, now_ms: u64) -> Result<News, String> {
        valid_id(id)?;
        let _files = self.lock();
        let (note, before, rev) = {
            let mut desk = self.desk();
            if let Some(gone) = desk.gone.get(id) {
                // In both windows at once.
                return Ok(News {
                    rev: gone.rev,
                    id: Some(id.into()),
                    note: None,
                    was: Some(gone.note.text.clone()),
                });
            }
            let mut note = desk.living(folder, id)?.map(|open| open.note.clone());
            if let Some(note) = &mut note {
                // Emptied before it was deleted: what it had goes there.
                if note.text.trim().is_empty() {
                    if let Some(last) = note_versions::list(&note.versions).into_iter().next() {
                        note.text = last.text;
                    }
                }
            }
            let before = desk.open.remove(id);
            let rev = desk.count(id);
            if let Some(note) = &note {
                let note = note.clone();
                desk.gone.insert(id.into(), Gone { rev, note });
            }
            (note, before, rev)
        };
        let thrown = match &note {
            Some(note) if !is_nothing(note) => write_note(&folder.notes, note)
                .and_then(|()| trash::throw_note_away(&folder.notes, &folder.trash, id, now_ms)),
            _ => remove_note(&folder.notes, id),
        };
        if let (Err(error), Some(mut open)) = (thrown, before) {
            // It could not go there, so it stays here as it was.
            let mut desk = self.desk();
            if desk.gone.get(id).is_some_and(|gone| gone.rev == rev) {
                desk.gone.remove(id);
                open.back = true;
                open.touch();
                desk.open.insert(id.into(), open);
                desk.count(id);
            }
            return Err(error);
        }
        Ok(News {
            rev,
            id: Some(id.into()),
            note: None,
            was: note.map(|note| note.text),
        })
    }

    /// Takes a note out of the trash. To be called with `lock` held.
    fn restore(&self, folder: &Folder, id: &str) -> Result<Option<News>, String> {
        self.write_one(folder, id)?;
        trash::restore_note(&folder.notes, &folder.trash, id)?;
        let mut desk = self.desk();
        desk.gone.remove(id);
        // It is back, also if nobody can say right now what is in it.
        if !matches!(desk.living(folder, id), Ok(Some(_))) {
            return Ok(None);
        }
        desk.count(id);
        Ok(desk.news_of(id))
    }

    /// Every note as it is now: what waits for the disk is not there yet. To be
    /// called with `lock` held.
    fn as_they_are(&self, folder: &Folder) -> Result<Vec<Note>, String> {
        let saved = read_notes(&folder.notes)?;
        let desk = self.desk();
        let open = desk.open.values().map(|open| &open.note);
        Ok(saved
            .into_iter()
            .filter(|note| !desk.open.contains_key(&note.id))
            .chain(open.filter(|note| !is_nothing(note)).cloned())
            .collect())
    }

    /// Changes the notes for which `change` says that it did. What cannot be
    /// written now waits, as everything that is written in a note. To be called
    /// with `lock` held.
    pub(super) fn change(
        &self,
        folder: &Folder,
        change: impl Fn(&mut Note) -> bool,
    ) -> Result<Vec<String>, String> {
        let mut changed = vec![];
        for mut note in self.as_they_are(folder)? {
            if !change(&mut note) {
                continue;
            }
            let mut desk = self.desk();
            // Somebody may write in it right now: only this changes. What
            // cannot be read is left out, as `read_notes` does.
            let Ok(Some(open)) = desk.living(folder, &note.id) else {
                continue;
            };
            if change(&mut open.note) {
                open.touch();
                desk.count(&note.id);
                changed.push(note.id);
            }
        }
        let _ = self.write_all(folder);
        Ok(changed)
    }

    /// Forgets the earlier states that were written over before `cutoff_ms`,
    /// also in the trash: the user's time limit holds for them as for the
    /// recordings.
    fn limit(&self, folder: &Folder, cutoff_ms: u64) -> Result<(), String> {
        let _files = self.lock();
        let forget = |note: &mut Note| note_versions::limit(&mut note.versions, cutoff_ms);
        trash::change_trashed_notes(&folder.trash, forget);
        for gone in self.desk().gone.values_mut() {
            forget(&mut gone.note);
        }
        for mut note in self.as_they_are(folder)? {
            if !forget(&mut note) {
                continue;
            }
            // Nothing that the pages have to know. One that cannot be read now
            // has its turn the next time.
            if let Ok(Some(open)) = self.desk().living(folder, &note.id) {
                if forget(&mut open.note) {
                    open.touch();
                }
            }
        }
        // One that cannot be written now is tried again anyway, and is no
        // reason to keep what the others had, or an old recording.
        let _ = self.write_all(folder);
        Ok(())
    }

    /// Deletes every note for good. What a page still sends of the old ones is
    /// not taken, also when a file could not be deleted: so they have to hear
    /// of it either way.
    fn empty(&self, folder: &Folder) -> (News, Result<(), String>) {
        let _files = self.lock();
        let rev = {
            let mut desk = self.desk();
            let (rev, writes) = (desk.rev + 1, desk.writes);
            *desk = Desk {
                rev,
                emptied: rev,
                writes,
                ..Default::default()
            };
            rev
        };
        let news = News {
            rev,
            id: None,
            note: None,
            was: None,
        };
        (news, purge_notes(&folder.notes))
    }

    /// What is deleted for good is not in memory either.
    pub(super) fn forget_deleted(&self, wanted: impl Fn(&str) -> bool) {
        for (id, gone) in &mut self.desk().gone {
            if wanted(id) {
                gone.note = Note {
                    id: id.clone(),
                    ..Default::default()
                };
            }
        }
    }

    fn versions(&self, folder: &Folder, id: &str) -> Result<Vec<note_versions::Version>, String> {
        let mut desk = self.desk();
        let open = desk.living(folder, id)?;
        Ok(open.map_or_else(Vec::new, |open| note_versions::list(&open.note.versions)))
    }
}

/// Whether there can be a file for this note.
fn may_be_written(note: &Note) -> Result<(), String> {
    valid_id(&note.id)?;
    if reserved_name(&note.id) {
        return Err("Invalid note ID.".into());
    }
    if note.text.len() > MAX_EDIT_TRANSCRIPT_BYTES {
        return Err("This note is too long to save.".into());
    }
    Ok(())
}

/// The notes of this app.
pub(super) fn all() -> &'static Notes {
    &NOTES
}

fn tell(app: &tauri::AppHandle, news: &News, except: Option<&str>) {
    for window in WINDOWS.into_iter().filter(|one| Some(*one) != except) {
        let _ = app.emit_to(window, CHANGED_EVENT, news);
    }
}

/// Tells every window of these notes.
pub(super) fn tell_changed(app: &tauri::AppHandle, ids: &[String]) {
    for id in ids {
        let news = NOTES.desk().news_of(id);
        if let Some(news) = news {
            tell(app, &news, None);
        }
    }
}

/// Ends the work of the thread that writes, however it ends.
struct Writes;

impl Drop for Writes {
    fn drop(&mut self) {
        NOTES.desk().writes = false;
    }
}

/// Writes what waits once nobody writes for a moment, as long as there is
/// something.
pub(super) fn write_soon(app: &tauri::AppHandle) {
    if std::mem::replace(&mut NOTES.desk().writes, true) {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        let writes = Writes;
        let mut told = None;
        loop {
            std::thread::sleep(if told.is_some() {
                TRY_AGAIN
            } else {
                WRITE_AFTER
            });
            let written = Folder::of(&app).and_then(|folder| {
                let _files = NOTES.lock();
                let now = Instant::now();
                NOTES.write(&folder, |open| open.is_due(now))
            });
            let problem = written.err();
            if problem != told {
                let _ = app.emit(PROBLEM_EVENT, &problem);
                told = problem;
            }
            let mut desk = NOTES.desk();
            if desk.open.values().all(|open| open.waits.is_none()) {
                // In one go with the look: nobody adds something in between.
                desk.writes = false;
                std::mem::forget(writes);
                return;
            }
        }
    });
}

/// Writes what is left. The last key may have been a moment ago.
pub fn before_exit(app: &tauri::AppHandle) {
    if let Ok(folder) = Folder::of(app) {
        let _files = NOTES.lock();
        let _ = NOTES.write_all(&folder);
    }
}

#[tauri::command(async)]
pub fn list_notes(app: tauri::AppHandle) -> Result<Listed, String> {
    NOTES.list(&Folder::of(&app)?)
}

/// Takes what was written in a note. `now` waits until it is on the disk, and
/// a new note that cannot get there leaves nothing behind. `copied` is for one
/// that comes from a file: it never writes over a note that is there.
#[tauri::command(async)]
#[allow(clippy::too_many_arguments)]
pub fn save_note(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    note: Note,
    base: Option<u64>,
    seen: Option<u64>,
    step: Option<bool>,
    now: Option<bool>,
    copied: Option<bool>,
) -> Result<Answer, String> {
    let folder = Folder::of(&app)?;
    let copied = copied == Some(true) && base.is_none();
    if copied {
        NOTES.make_room(&folder, &note)?;
    }
    let (id, known) = (note.id.clone(), base);
    let change = Change {
        note,
        base,
        // A page that could not read the notes does not know any old ones.
        seen: seen.unwrap_or(u64::MAX),
        step: step == Some(true),
    };
    let keeps = crate::streaming::keeps_something();
    let answer = NOTES.save(&folder, change, keeps, crate::sync::now_ms())?;
    let refused = answer.note.is_some() || answer.was.is_some() || answer.gone;
    if refused || known == Some(answer.rev) {
        return Ok(answer);
    }
    if now == Some(true) {
        let written = NOTES.write_now(&folder, &id);
        if known.is_none() && written.is_err() {
            NOTES.desk().open.remove(&id);
        }
        written?;
    }
    let news = NOTES.desk().news_of(&id);
    if let Some(news) = news {
        tell(&app, &news, Some(window.label()));
    }
    if copied {
        NOTES.put_away(&id);
    }
    write_soon(&app);
    Ok(answer)
}

/// Puts a note into the trash. With `as_it_came` it is deleted at once, but
/// only while this is its text: it may be written in while others are deleted.
#[tauri::command(async)]
pub fn delete_note(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    id: String,
    as_it_came: Option<String>,
) -> Result<Answer, String> {
    let folder = Folder::of(&app)?;
    let news = match as_it_came {
        None => NOTES
            .delete(&folder, &id, crate::sync::now_ms())
            // It stays, and what is in the trash of it has to go.
            .inspect_err(|_| write_soon(&app))?,
        Some(text) => match NOTES.take_back(&folder, &id, &text)? {
            Some(news) => news,
            None => return Ok(Answer::default()),
        },
    };
    tell(&app, &news, Some(window.label()));
    // With what the other window wrote in it: to bring all of it back.
    Ok(Answer {
        rev: news.rev,
        was: news.was,
        ..Default::default()
    })
}

/// The earlier states of a note, the newest first.
#[tauri::command(async)]
pub fn note_versions(
    app: tauri::AppHandle,
    id: String,
) -> Result<Vec<note_versions::Version>, String> {
    valid_id(&id)?;
    NOTES.versions(&Folder::of(&app)?, &id)
}

/// The user's time limit for what is kept.
pub(super) fn limit_versions(app: &tauri::AppHandle, cutoff_ms: u64) -> Result<(), String> {
    let limited = NOTES.limit(&Folder::of(app)?, cutoff_ms);
    // What could not be written is tried again.
    write_soon(app);
    limited
}

/// Every note, for good.
pub(super) fn delete_all(app: &tauri::AppHandle) -> Result<(), String> {
    let (news, deleted) = NOTES.empty(&Folder::of(app)?);
    tell(app, &news, None);
    deleted
}

/// Takes notes out of the trash. Those that could not be are answered.
pub(super) fn restore_all(app: &tauri::AppHandle, ids: Vec<String>) -> Result<Vec<String>, String> {
    let folder = Folder::of(app)?;
    let _files = NOTES.lock();
    let (mut failed, mut restored) = (vec![], vec![]);
    for id in ids {
        match NOTES.restore(&folder, &id) {
            Ok(news) => restored.extend(news),
            Err(_) => failed.push(id),
        }
    }
    for news in restored {
        tell(app, &news, None);
    }
    Ok(failed)
}

#[cfg(test)]
mod tests {
    use super::*;

    const MINUTE: u64 = 60_000;

    struct Desktop {
        notes: Notes,
        folder: Folder,
        _place: tempfile::TempDir,
    }

    fn desktop() -> Desktop {
        let place = tempfile::tempdir().unwrap();
        let folder = Folder {
            notes: place.path().join("notes"),
            trash: place.path().join("trash"),
        };
        fs::create_dir_all(&folder.notes).unwrap();
        Desktop {
            notes: Notes::default(),
            folder,
            _place: place,
        }
    }

    fn note(id: &str, text: &str, at: u64) -> Note {
        Note {
            id: id.into(),
            text: text.into(),
            created_at_ms: at,
            updated_at_ms: at,
            ..Default::default()
        }
    }

    impl Desktop {
        fn write(&self, id: &str, text: &str, base: Option<u64>, at: u64) -> Answer {
            let change = Change {
                note: note(id, text, at),
                base,
                seen: self.notes.desk().rev,
                step: false,
            };
            self.notes.save(&self.folder, change, true, at).unwrap()
        }

        /// The same as the last page that wrote in it.
        fn go_on(&self, id: &str, text: &str, at: u64) {
            let base = self.notes.desk().rev_of(id);
            let answer = self.write(id, text, Some(base), at);
            assert_eq!((answer.note, answer.was), (None, None), "{text}");
        }

        fn save_all(&self) {
            let _files = self.notes.lock();
            self.notes.write_all(&self.folder).unwrap();
        }

        fn on_disk(&self) -> Vec<(String, String)> {
            let mut notes: Vec<_> = read_notes(&self.folder.notes)
                .unwrap()
                .into_iter()
                .map(|note| (note.id, note.text))
                .collect();
            notes.sort();
            notes
        }

        fn states(&self, id: &str) -> Vec<String> {
            self.notes
                .versions(&self.folder, id)
                .unwrap()
                .into_iter()
                .map(|one| one.text)
                .collect()
        }

        fn listed(&self) -> Vec<(String, u64)> {
            let listed = self.notes.list(&self.folder).unwrap().notes;
            listed
                .into_iter()
                .map(|one| (one.note.text, one.rev))
                .collect()
        }

        /// What the next start of Sonolect finds.
        fn restart(&mut self) {
            self.save_all();
            self.notes = Notes::default();
        }
    }

    fn pair(id: &str, text: &str) -> (String, String) {
        (id.into(), text.into())
    }

    #[test]
    fn a_page_that_did_not_know_the_last_change_hears_of_it() {
        let desktop = desktop();
        assert_eq!(desktop.write("a", "Milk", None, 1).rev, 1);
        assert_eq!(desktop.write("a", "Milk, eggs", Some(1), 2).rev, 2);
        // The other window still had the first one.
        let refused = desktop.write("a", "Milk, tea", Some(1), 3);
        assert_eq!(refused.rev, 2);
        assert_eq!(refused.note.unwrap().text, "Milk, eggs");
        assert_eq!(desktop.write("a", "Milk, eggs, tea", Some(2), 3).rev, 3);
        // Nothing changed: nobody has to hear of it.
        assert_eq!(desktop.write("a", "Milk, eggs, tea", Some(3), 9).rev, 3);
        assert_eq!(desktop.listed(), [("Milk, eggs, tea".into(), 3)]);
    }

    #[test]
    fn what_was_taken_is_written_after_a_pause_and_at_the_end() {
        let mut desktop = desktop();
        desktop.write("a", "M", None, 1);
        assert!(desktop.on_disk().is_empty());
        let (now, soon) = (Instant::now(), Instant::now() + WRITE_AFTER);
        {
            let desk = desktop.notes.desk();
            assert!(!desk.open["a"].is_due(now) && desk.open["a"].is_due(soon));
        }
        // Somebody who never stops does not wait for ever.
        {
            let mut desk = desktop.notes.desk();
            let open = desk.open.get_mut("a").unwrap();
            open.changed = now + LONGEST_WAIT;
            assert!(open.is_due(now + LONGEST_WAIT + Duration::from_millis(9)));
        }
        desktop.go_on("a", "Milk", 2);
        desktop.restart();
        assert_eq!(desktop.on_disk(), [pair("a", "Milk")]);
        assert_eq!(desktop.listed(), [("Milk".into(), 0)]);
        assert_eq!(desktop.write("a", "Milk!", Some(0), 3).rev, 1);
    }

    #[test]
    fn a_disk_that_is_full_loses_nothing() {
        let desktop = desktop();
        desktop.write("a", "Milk", None, 1);
        // A folder where the file would be: it cannot be written.
        fs::create_dir(desktop.folder.notes.join("a.json.tmp")).unwrap();
        assert!(desktop.notes.write_all(&desktop.folder).is_err());
        let answer = desktop.write("a", "Milk, eggs", Some(1), 2);
        assert!(answer.problem.is_some() && answer.rev == 2);
        // It cannot go into the trash either, so it stays.
        assert!(desktop.notes.delete(&desktop.folder, "a", 3).is_err());
        assert_eq!(desktop.listed().len(), 1);
        fs::remove_dir(desktop.folder.notes.join("a.json.tmp")).unwrap();
        desktop.save_all();
        assert_eq!(desktop.on_disk(), [pair("a", "Milk, eggs")]);
        let base = desktop.notes.desk().rev_of("a");
        assert_eq!(desktop.write("a", "Milk", Some(base), 3).problem, None);
    }

    #[test]
    fn a_new_note_says_nothing_about_one_that_waits_for_the_disk() {
        let desktop = desktop();
        let problem = || desktop.notes.desk().problem.is_some();
        desktop.write("a", "Milk", None, 1);
        // Another one that fails is told to the page that sent it, only.
        fs::create_dir(desktop.folder.notes.join("b.json.tmp")).unwrap();
        desktop.write("b", "Tea", None, 1);
        assert!(desktop.notes.write_now(&desktop.folder, "b").is_err() && !problem());
        // And while one waits, it stays said, whatever happens to another.
        fs::create_dir(desktop.folder.notes.join("a.json.tmp")).unwrap();
        assert!(desktop.notes.write_all(&desktop.folder).is_err() && problem());
        assert!(desktop.notes.write_now(&desktop.folder, "b").is_err() && problem());
        fs::remove_dir(desktop.folder.notes.join("b.json.tmp")).unwrap();
        assert!(desktop.notes.write_now(&desktop.folder, "b").is_ok() && problem());
        fs::remove_dir(desktop.folder.notes.join("a.json.tmp")).unwrap();
        desktop.save_all();
        assert!(!problem());
    }

    #[test]
    fn a_note_that_cannot_be_written_does_not_stop_the_time_limit() {
        let desktop = desktop();
        for id in ["a", "b"] {
            desktop.write(id, "First", None, 0);
            desktop.go_on(id, &"Second ".repeat(60), 1);
        }
        desktop.save_all();
        desktop.go_on("a", "Third", 2);
        fs::create_dir(desktop.folder.notes.join("a.json.tmp")).unwrap();
        assert!(desktop.notes.write_all(&desktop.folder).is_err());
        assert_eq!(desktop.notes.limit(&desktop.folder, u64::MAX), Ok(()));
        assert!(desktop.states("a").is_empty() && desktop.states("b").is_empty());
        let other = fs::read_to_string(desktop.folder.notes.join("b.json")).unwrap();
        assert!(!other.contains("First"), "not on the disk either");
    }

    #[test]
    fn a_note_that_cannot_be_written_stops_neither_a_tag_nor_the_trash() {
        let desktop = desktop();
        for id in ["a", "b", "c"] {
            desktop.write(id, "Milk", None, 1);
        }
        desktop.save_all();
        desktop.notes.delete(&desktop.folder, "c", 2).unwrap();
        desktop.go_on("a", "Milk, eggs", 3);
        fs::create_dir(desktop.folder.notes.join("a.json.tmp")).unwrap();
        assert!(desktop.notes.write_all(&desktop.folder).is_err());

        let back = desktop.notes.restore(&desktop.folder, "c").unwrap();
        assert_eq!(back.unwrap().note.unwrap().text, "Milk");
        assert!(desktop.notes.desk().problem.is_some(), "it stays said");
        // Judged by what is in it now, and it waits with the tag too.
        let tag = |note: &mut Note| {
            let wanted = note.tags.is_empty() && note.text != "Milk, eggs, tea";
            if wanted {
                note.tags = vec!["food".into()];
            }
            wanted
        };
        let mut changed = desktop.notes.change(&desktop.folder, tag).unwrap();
        changed.sort();
        assert_eq!(changed, ["a", "b", "c"]);
        fs::remove_dir(desktop.folder.notes.join("a.json.tmp")).unwrap();
        desktop.save_all();
        for note in read_notes(&desktop.folder.notes).unwrap() {
            assert_eq!(note.tags, ["food"], "{}", note.id);
        }
        assert!(desktop.on_disk().contains(&pair("a", "Milk, eggs")));
    }

    #[test]
    fn a_deleted_note_takes_its_last_text_along_and_comes_back_with_it() {
        let desktop = desktop();
        desktop.write("a", "Milk", None, 1);
        desktop.save_all();
        desktop.go_on("a", "Milk, eggs", 2);
        let gone = desktop.notes.delete(&desktop.folder, "a", 3).unwrap();
        assert_eq!((gone.rev, gone.was.as_deref()), (3, Some("Milk, eggs")));
        assert!(desktop.on_disk().is_empty() && desktop.listed().is_empty());
        // Deleted in the other window too.
        let again = desktop.notes.delete(&desktop.folder, "a", 4).unwrap();
        assert_eq!(again.rev, 3);

        // The other window had something that was not here yet.
        let refused = desktop.write("a", "Milk, eggs, tea", Some(2), 5);
        assert_eq!(refused.was.as_deref(), Some("Milk, eggs"));
        assert_eq!(desktop.write("a", "Milk, eggs, tea", Some(3), 5).rev, 4);
        desktop.save_all();
        assert_eq!(desktop.on_disk(), [pair("a", "Milk, eggs, tea")]);
        let trashed = desktop.folder.trash.join("notes").join("a.json");
        assert!(!trashed.exists(), "it is in one place only");

        desktop.notes.delete(&desktop.folder, "a", 6).unwrap();
        let news = desktop
            .notes
            .restore(&desktop.folder, "a")
            .unwrap()
            .unwrap();
        assert_eq!(news.note.unwrap().text, "Milk, eggs, tea");
        assert_eq!(desktop.write("a", "Milk", Some(news.rev), 7).note, None);
    }

    #[test]
    fn nothing_comes_back_after_everything_was_deleted() {
        let desktop = desktop();
        desktop.write("a", "Milk", None, 1);
        desktop.save_all();
        desktop.write("b", "Not on the disk yet", None, 1);
        let seen = desktop.notes.desk().rev;
        // One file cannot be deleted: the pages hear of it all the same, and
        // the others are gone.
        let stays = desktop.folder.notes.join("0.json");
        fs::create_dir(&stays).unwrap();
        let (news, deleted) = desktop.notes.empty(&desktop.folder);
        assert!(deleted.is_err());
        assert_eq!((news.id, news.rev), (None, seen + 1));
        fs::remove_dir(stays).unwrap();
        desktop.save_all();
        assert!(desktop.on_disk().is_empty() && desktop.listed().is_empty());
        for (id, base) in [("a", Some(1)), ("c", None)] {
            // Sent before the page heard of it.
            let change = Change {
                note: note(id, "Milk, eggs", 2),
                base,
                seen,
                step: false,
            };
            let answer = desktop.notes.save(&desktop.folder, change, true, 2);
            assert!(answer.unwrap().gone);
        }
        // What is written afterwards is new.
        assert_eq!(desktop.write("d", "New", None, 3).rev, news.rev + 1);
        assert_eq!(desktop.listed().len(), 1);
    }

    /// As `save_note` does with a note of a file.
    fn copy_in(desktop: &Desktop, note: Note) -> Answer {
        let id = note.id.clone();
        desktop.notes.make_room(&desktop.folder, &note).unwrap();
        let change = Change {
            note,
            seen: u64::MAX,
            ..Default::default()
        };
        let answer = desktop.notes.save(&desktop.folder, change, true, 9);
        desktop.notes.write_all(&desktop.folder).unwrap();
        desktop.notes.put_away(&id);
        answer.unwrap()
    }

    #[test]
    fn a_note_of_a_file_never_writes_over_what_the_user_has() {
        let desktop = desktop();
        assert_eq!(copy_in(&desktop, note("f", "Plan", 1)).note, None);
        assert!(desktop.notes.desk().open.is_empty(), "nobody has it open");
        assert_eq!(desktop.listed(), [("Plan".to_owned(), 1)]);

        // There already, however it is now.
        desktop.go_on("f", "Plan, and an hour of work", 2);
        let there = copy_in(&desktop, note("f", "Plan", 1));
        assert_eq!(there.note.unwrap().text, "Plan, and an hour of work");
        assert_eq!(desktop.listed()[0].0, "Plan, and an hour of work");

        // Deleted: what the user made of it stays in the trash.
        desktop.notes.delete(&desktop.folder, "f", 3).unwrap();
        assert_eq!(copy_in(&desktop, note("f", "Plan", 1)).was, None);
        assert_eq!(desktop.listed()[0].0, "Plan");
        let trashed = trash::list(&desktop.folder.trash);
        assert_eq!(trashed.len(), 1);
        desktop
            .notes
            .restore(&desktop.folder, "f-3")
            .unwrap()
            .unwrap();
        let mut texts: Vec<String> = desktop.listed().into_iter().map(|(text, _)| text).collect();
        texts.sort();
        assert_eq!(texts, ["Plan", "Plan, and an hour of work"]);

        // One that was emptied and has nothing else is in no list: it comes
        // in as a new one, also while its file still has the old text.
        desktop.save_all();
        let emptied = Change {
            note: note("f", "", 4),
            base: Some(desktop.notes.desk().rev_of("f")),
            seen: u64::MAX,
            step: false,
        };
        let keeps_nothing = false;
        let answer = desktop
            .notes
            .save(&desktop.folder, emptied, keeps_nothing, 4);
        assert_eq!(answer.unwrap().note, None);
        assert_eq!(copy_in(&desktop, note("f", "Plan", 1)).note, None);
        assert_eq!(desktop.listed().len(), 2);
    }

    #[test]
    fn what_another_program_has_in_the_trash_is_not_taken_for_nothing() {
        let desktop = desktop();
        // A folder with this name can be read as little as a file in use.
        let there = trash::notes_in(&desktop.folder.trash).join("f.json");
        fs::create_dir_all(&there).unwrap();
        let made = desktop
            .notes
            .make_room(&desktop.folder, &note("f", "Plan", 1));
        assert!(made.is_err() && there.exists());
    }

    #[test]
    fn a_note_that_cannot_be_read_does_not_go_as_an_empty_one() {
        let desktop = desktop();
        let Folder { notes, trash } = &desktop.folder;
        let there = notes.join("n.json");
        // It could be deleted, although it cannot be read.
        #[cfg(unix)]
        std::os::unix::fs::symlink(notes, &there).unwrap();
        #[cfg(windows)]
        let open = {
            use windows_sys::Win32::Storage::FileSystem::FILE_SHARE_DELETE;
            fs::write(&there, "{}").unwrap();
            super::super::tests::held(there.clone(), FILE_SHARE_DELETE)
        };
        assert!(trash::throw_note_away(notes, trash, "n", 1).is_err());
        #[cfg(windows)]
        drop(open);
        assert!(fs::symlink_metadata(&there).is_ok());
        // One that is not there is no problem.
        assert_eq!(trash::throw_note_away(notes, trash, "m", 1), Ok(()));
    }

    #[test]
    fn only_a_note_that_nobody_wrote_in_is_taken_back() {
        let desktop = desktop();
        let tagged = Note {
            tags: vec!["food".into()],
            ..note("tagged", "apples", 1)
        };
        for note in [
            note("same", "apples", 1),
            note("written", "apples", 1),
            note("again", "apples", 1),
            tagged,
        ] {
            copy_in(&desktop, note);
        }
        // Not on the disk yet, and one that was put back as it came.
        desktop.go_on("written", "apples and pears", 2);
        desktop.go_on("again", &"bread ".repeat(60), 3);
        desktop.go_on("again", "apples", 4);
        fs::write(desktop.folder.notes.join("half.json"), "{ half").unwrap();
        let taken: Vec<&str> = ["same", "written", "again", "tagged", "half", "gone"]
            .into_iter()
            .filter(|id| {
                let news = desktop.notes.take_back(&desktop.folder, id, "apples");
                news.unwrap().is_some()
            })
            .collect();
        assert_eq!(taken, ["same"]);
        let there = |id: &str| desktop.folder.notes.join(format!("{id}.json")).exists();
        assert!(!there("same") && there("half"));
        assert!(!desktop.folder.trash.exists(), "its file is still there");
        assert_eq!(desktop.listed().len(), 3);
        // A window that wrote in it at this moment brings it back.
        let told = desktop.write("same", "apples!", Some(0), 5);
        assert_eq!(told.was.as_deref(), Some("apples"));
        assert_eq!(
            desktop.write("same", "apples!", Some(told.rev), 5).was,
            None
        );
        assert_eq!(desktop.listed().len(), 4);
    }

    #[test]
    fn a_state_is_kept_after_a_pause_and_before_a_bigger_change() {
        let mut desktop = desktop();
        desktop.write("a", "Milk", None, 0);
        for (seconds, text) in ["Milk,", "Milk, e", "Milk, eg", "Milk, eggs"]
            .into_iter()
            .enumerate()
        {
            desktop.go_on("a", text, seconds as u64 * 1_000);
        }
        assert!(desktop.states("a").is_empty(), "not one for each key");
        desktop.go_on("a", "Milk, eggs, tea", 10 * MINUTE);
        assert_eq!(desktop.states("a"), ["Milk, eggs"]);

        // A long dictation comes in, and is deleted again.
        let long = format!("Milk, eggs, tea {}", "and so on ".repeat(30));
        desktop.go_on("a", &long, 10 * MINUTE + 1);
        desktop.go_on("a", "", 10 * MINUTE + 2);
        assert_eq!(
            desktop.states("a"),
            [long.as_str(), "Milk, eggs, tea", "Milk, eggs"]
        );
        // They are there the next time too, and the note that was emptied is.
        desktop.restart();
        assert_eq!(desktop.states("a").len(), 3);
        assert_eq!(desktop.listed(), [(String::new(), 0)]);
        // It is deleted with what it had last.
        let gone = desktop.notes.delete(&desktop.folder, "a", 1).unwrap();
        assert_eq!(gone.was, Some(long));
    }

    #[test]
    fn a_text_deleted_letter_by_letter_can_be_put_back() {
        let desktop = desktop();
        let text = "Ask Ada about the garden, the green room and the keys.";
        desktop.write("a", text, None, 0);
        for left in (0..text.len()).rev() {
            desktop.go_on("a", &text[..left], 5);
        }
        assert_eq!(desktop.states("a"), [text]);
        // Correcting a word now and then is no such thing.
        desktop.write("b", text, None, 0);
        for number in 0..80 {
            desktop.go_on("b", &format!("{text} wor"), number);
            desktop.go_on("b", &format!("{text} wo"), number);
        }
        assert!(desktop.states("b").is_empty());
    }

    #[test]
    fn somebody_who_never_pauses_gets_a_state_now_and_then() {
        let desktop = desktop();
        desktop.write("a", "x", None, 0);
        for second in 2..=16 * 60 {
            desktop.go_on("a", &"x".repeat(second), second as u64 * 1_000);
        }
        let states = desktop.states("a");
        let lengths: Vec<usize> = states.iter().map(String::len).collect();
        assert_eq!(lengths, [901, 601, 301]);
    }

    #[test]
    fn a_step_is_always_kept_and_nothing_is_for_who_wants_that() {
        let mut desktop = desktop();
        desktop.write("a", "One", None, 0);
        let step = |desktop: &Desktop, text: &str, keeps| {
            let change = Change {
                note: note("a", text, 5),
                base: Some(desktop.notes.desk().rev_of("a")),
                seen: 9,
                step: true,
            };
            desktop
                .notes
                .save(&desktop.folder, change, keeps, 5)
                .unwrap();
        };
        step(&desktop, "Two", true);
        assert_eq!(desktop.states("a"), ["One"]);
        // Those from before the user wanted that go with the next change.
        step(&desktop, "Three", false);
        assert!(desktop.states("a").is_empty());
        desktop.restart();
        assert!(desktop.states("a").is_empty());
        // Also when the note comes back out of the trash with it.
        desktop.go_on("a", "Four", 5 * MINUTE);
        assert_eq!(desktop.states("a"), ["Three"]);
        let gone = desktop.notes.delete(&desktop.folder, "a", 6).unwrap();
        let change = Change {
            note: note("a", "Five", 6 * MINUTE),
            base: Some(gone.rev),
            seen: 9,
            step: false,
        };
        let answer = desktop.notes.save(&desktop.folder, change, false, 7);
        assert_eq!(answer.unwrap().was, None);
        assert!(desktop.states("a").is_empty());
    }

    #[test]
    fn a_short_note_that_was_emptied_can_be_put_back() {
        let desktop = desktop();
        let text = "Call Ada at four";
        desktop.write("a", text, None, 0);
        desktop.go_on("a", "", 1);
        assert_eq!(desktop.states("a"), [text]);
        // Written over from the beginning, nothing of it is left either.
        desktop.write("b", text, None, 0);
        desktop.go_on("b", "k", 1);
        assert_eq!(desktop.states("b"), [text]);
        // Letter by letter, it is the state from before the first one.
        desktop.write("c", text, None, 0);
        for left in (0..text.len()).rev() {
            desktop.go_on("c", &text[..left], 1);
        }
        assert_eq!(desktop.states("c"), [text]);
        let gone = desktop.notes.delete(&desktop.folder, "c", 2).unwrap();
        assert_eq!(gone.was.as_deref(), Some(text));
    }

    #[test]
    fn what_was_written_in_place_of_something_is_not_lost_with_it() {
        let desktop = desktop();
        desktop.write("a", "Milk and tea", None, 0);
        desktop.go_on("a", "Milk and t", 1);
        // A few words come in, and then all of it goes letter by letter.
        let text = "Milk and the green tea of Ada";
        desktop.go_on("a", text, 2);
        for left in (0..text.len()).rev() {
            desktop.go_on("a", &text[..left], 3);
        }
        assert_eq!(desktop.states("a"), [text]);
    }

    #[test]
    fn a_text_is_as_old_as_the_day_it_was_written_over() {
        const DAY: u64 = 24 * 60 * MINUTE;
        let mut desktop = desktop();
        for (id, next) in [("a", ""), ("b", "Something else")] {
            desktop.write(id, "The recipe of the bread", None, 1);
            desktop.save_all();
            desktop.go_on(id, next, 40 * DAY);
        }
        // What is kept for thirty days was there until today.
        for day in [40, 69] {
            desktop
                .notes
                .limit(&desktop.folder, (day - 30) * DAY)
                .unwrap();
            desktop.restart();
            for id in ["a", "b"] {
                assert_eq!(desktop.states(id), ["The recipe of the bread"], "{day}");
            }
        }
        desktop.notes.limit(&desktop.folder, 41 * DAY).unwrap();
        assert!(desktop.states("a").is_empty() && desktop.states("b").is_empty());
    }

    #[test]
    fn a_note_in_the_trash_is_not_written_over_by_what_brings_it_back() {
        let desktop = desktop();
        desktop.write("a", "Call Ada at four", None, 0);
        let gone = desktop.notes.delete(&desktop.folder, "a", 1).unwrap();
        let change = Change {
            note: note("a", "Call Ada at five", 2),
            base: Some(gone.rev),
            seen: 9,
            step: true,
        };
        desktop
            .notes
            .save(&desktop.folder, change, true, 2)
            .unwrap();
        assert_eq!(desktop.states("a"), ["Call Ada at four"]);
        // Without another text, it comes back as it was.
        let gone = desktop.notes.delete(&desktop.folder, "a", 3).unwrap();
        desktop.write("a", "Call Ada at five", Some(gone.rev), 4);
        assert_eq!(desktop.states("a"), ["Call Ada at four"]);
        desktop.save_all();
        assert_eq!(desktop.on_disk(), [pair("a", "Call Ada at five")]);
    }

    #[test]
    fn a_file_that_cannot_be_read_right_now_is_not_a_new_note() {
        let mut desktop = desktop();
        desktop.write("a", "Milk", None, 0);
        desktop.go_on("a", "Milk, eggs", 10 * MINUTE);
        desktop.restart();
        let there = desktop.folder.notes.join("a.json");
        let aside = desktop.folder.notes.join("a.aside");
        fs::rename(&there, &aside).unwrap();
        fs::create_dir(&there).unwrap();
        let change = || Change {
            note: note("a", "Milk, eggs, tea", 11 * MINUTE),
            base: Some(0),
            seen: 9,
            step: false,
        };
        let refused = desktop.notes.save(&desktop.folder, change(), true, 1);
        assert!(refused.is_err(), "the page tries it again");
        assert!(desktop.notes.versions(&desktop.folder, "a").is_err());
        assert!(desktop.notes.delete(&desktop.folder, "a", 1).is_err());
        fs::remove_dir(&there).unwrap();
        fs::rename(&aside, &there).unwrap();
        let taken = desktop.notes.save(&desktop.folder, change(), true, 1);
        assert_eq!(taken.unwrap().rev, 1);
        assert_eq!(desktop.states("a"), ["Milk"]);
    }

    /// Earlier states, each with the time at which it was written over.
    type States = Vec<(String, u64)>;

    /// How a note has to be.
    #[derive(Clone, Debug, Default)]
    struct Expected {
        text: String,
        states: States,
        written: u64,
    }

    impl Expected {
        fn is_nothing(&self) -> bool {
            self.text.trim().is_empty() && self.states.is_empty()
        }
    }

    fn states_in(versions: Vec<note_versions::Version>) -> States {
        versions
            .into_iter()
            .map(|one| (one.text, one.kept_at_ms))
            .collect()
    }

    /// Whether every character of `part` is in `all`, in this order.
    fn has_all(all: &str, part: &str) -> bool {
        let mut all = all.chars();
        part.chars().all(|one| all.any(|other| other == one))
    }

    /// Somebody who does anything in any order, with the notes on a real disk.
    struct Somebody {
        desktop: Desktop,
        dice: u64,
        now: u64,
        keeps: bool,
        here: HashMap<&'static str, Expected>,
        trash: HashMap<&'static str, Expected>,
        did: Vec<String>,
    }

    const IDS: [&str; 3] = ["a", "b", "c"];
    const DAYS_30: u64 = 30 * 24 * 60 * MINUTE;

    impl Somebody {
        fn new(seed: u64) -> Self {
            Self {
                desktop: desktop(),
                dice: seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1,
                now: 1_000 * DAYS_30,
                keeps: true,
                here: HashMap::new(),
                trash: HashMap::new(),
                did: vec![],
            }
        }

        fn throw(&mut self, sides: usize) -> usize {
            self.dice ^= self.dice << 13;
            self.dice ^= self.dice >> 7;
            self.dice ^= self.dice << 17;
            (self.dice >> 20) as usize % sides
        }

        fn say(&mut self, what: String) {
            self.did.push(what);
        }

        fn story(&self) -> String {
            self.did.join("\n")
        }

        fn states(&self, id: &str) -> States {
            let desktop = &self.desktop;
            states_in(desktop.notes.versions(&desktop.folder, id).unwrap())
        }

        /// Another text in place of `text`.
        fn next(&mut self, text: &str) -> String {
            const WORDS: [&str; 7] = ["Milk", "tea", "tea", "\n", "- Ada", "Brød", "4"];
            let mut signs: Vec<char> = text.chars().collect();
            let at = self.throw(signs.len() + 1);
            match self.throw(9) {
                0..=2 => {
                    let word = format!("{} ", WORDS[self.throw(WORDS.len())]);
                    signs.splice(at..at, word.chars());
                }
                3 => signs.push('x'),
                4 | 5 => drop(signs.pop()),
                6 => {
                    let end = (at + self.throw(80)).min(signs.len());
                    signs.drain(at..end);
                }
                7 => {
                    let end = (at + self.throw(4)).min(signs.len());
                    let long = "and so on ".repeat(1 + self.throw(30));
                    signs.splice(at..end, long.chars());
                }
                _ => signs = vec!['n', 'e', 'w'],
            }
            signs.into_iter().collect()
        }

        fn write(&mut self, id: &'static str, text: &str, step: bool) {
            let gone = self.desktop.notes.desk().gone.get(id).map(|gone| gone.rev);
            let rev = self.desktop.notes.desk().rev_of(id);
            let before = match gone {
                Some(_) => self.trash.remove(id),
                None => self.here.get(id).cloned(),
            };
            self.say(format!("{} writes {text:?} in {id}, step {step}", self.now));
            let change = Change {
                note: note(id, text, self.now),
                base: Some(gone.unwrap_or(rev)),
                seen: u64::MAX,
                step,
            };
            let answer = self
                .desktop
                .notes
                .save(&self.desktop.folder, change, self.keeps, self.now)
                .unwrap();
            assert_eq!((answer.note, answer.was), (None, None), "{}", self.story());
            let Some(before) = before else {
                let new = Expected {
                    text: text.into(),
                    written: self.now,
                    ..Default::default()
                };
                self.here.insert(id, new);
                return;
            };
            let changed = gone.is_some() || before.text != text;
            let states = self.states(id);
            if changed {
                self.check_states(&before, text, step, &states);
            } else {
                assert_eq!(states, before.states, "{}", self.story());
            }
            let expected = Expected {
                text: text.into(),
                states,
                written: if changed { self.now } else { before.written },
            };
            self.here.insert(id, expected);
        }

        /// Whether a change leaves the states it has to, and what was in the
        /// note is among them if nothing else has it any more.
        fn check_states(&self, before: &Expected, text: &str, step: bool, states: &States) {
            let Expected {
                text: old,
                states: kept,
                written,
            } = before;
            if !self.keeps {
                assert!(states.is_empty(), "{}", self.story());
                return;
            }
            // The others are as they were. The newest may have been put back
            // meanwhile, and is written over once more.
            let is_same = states == kept;
            let newest = states.first().map_or("", |(text, _)| text);
            if !is_same {
                assert_eq!(states[0].1, self.now, "{}", self.story());
                let is_again = kept.first().is_some_and(|(text, _)| text == newest);
                if is_again {
                    assert_eq!(states[1..], kept[1..], "{}", self.story());
                } else {
                    let room = kept.len().min(19);
                    assert_eq!(states[1..], kept[..room], "{}", self.story());
                }
            }
            if old.trim().is_empty() || old == text {
                return;
            }
            let (start, end) = note_versions::in_common(old, text);
            let was_left = self.now - written >= PAUSE_MS;
            let much_new = text[start..text.len() - end].chars().count() >= MANY_NEW;
            let much_gone = old[start..old.len() - end].chars().count() >= MANY_GONE;
            if step || was_left || much_new {
                assert_eq!(newest, old, "{}", self.story());
                assert!(!is_same, "{}", self.story());
            } else if much_gone || text.trim().is_empty() {
                assert!(has_all(newest, old), "{newest:?}\n{}", self.story());
            }
        }

        fn delete(&mut self, id: &'static str) {
            let Some(mut note) = self.here.remove(id) else {
                return;
            };
            self.say(format!("{} deletes {id}", self.now));
            if note.text.trim().is_empty() {
                if let Some((last, _)) = note.states.first() {
                    note.text = last.clone();
                }
            }
            let news = self
                .desktop
                .notes
                .delete(&self.desktop.folder, id, self.now)
                .unwrap();
            assert_eq!(news.was.as_ref(), Some(&note.text), "{}", self.story());
            if !note.is_nothing() {
                self.trash.insert(id, note);
            }
        }

        /// The disk is full for a while. Nothing gets worse by it.
        fn while_the_disk_is_full(&mut self, id: &'static str) {
            self.say("The disk is full".into());
            self.desktop.save_all();
            let blocked = |id: &str| self.desktop.folder.notes.join(format!("{id}.json.tmp"));
            for id in IDS {
                fs::create_dir(blocked(id)).unwrap();
            }
            let note = self.here[id].clone();
            if !note.is_nothing() {
                let refused = self
                    .desktop
                    .notes
                    .delete(&self.desktop.folder, id, self.now);
                assert!(refused.is_err(), "{}", self.story());
                assert!(self.desktop.notes.write_all(&self.desktop.folder).is_err());
            }
            for id in IDS {
                fs::remove_dir(self.desktop.folder.notes.join(format!("{id}.json.tmp"))).unwrap();
            }
        }

        fn start_again(&mut self, id: &'static str) {
            self.say("Sonolect ends and starts".into());
            self.desktop.restart();
            self.here.retain(|_, note| !note.is_nothing());
            // A backup has the file of one note for a moment.
            let there = self.desktop.folder.notes.join(format!("{id}.json"));
            let aside = self.desktop.folder.notes.join("aside");
            if !there.exists() {
                return;
            }
            fs::rename(&there, &aside).unwrap();
            fs::create_dir(&there).unwrap();
            let change = Change {
                note: note(id, "Not now", self.now),
                base: Some(0),
                seen: u64::MAX,
                step: false,
            };
            let refused =
                self.desktop
                    .notes
                    .save(&self.desktop.folder, change, self.keeps, self.now);
            assert!(refused.is_err(), "{}", self.story());
            fs::remove_dir(&there).unwrap();
            fs::rename(&aside, &there).unwrap();
        }

        fn does_something(&mut self) {
            let id = IDS[self.throw(IDS.len())];
            self.now += [0, 1, 900, 5_000, 3 * MINUTE, DAYS_30 / 5][self.throw(6)];
            let text = self.here.get(id).map(|note| note.text.clone());
            match self.throw(24) {
                0 => self.delete(id),
                1 if text.is_some() => self.write(id, "", false),
                2 if text.is_some() => {
                    let states = self.here[id].states.clone();
                    if !states.is_empty() {
                        let chosen = self.throw(states.len());
                        self.write(id, &states[chosen].0, true);
                    }
                }
                3 => {
                    self.say(format!("{} forgets what is old", self.now));
                    let cutoff_ms = self.now - DAYS_30;
                    self.desktop
                        .notes
                        .limit(&self.desktop.folder, cutoff_ms)
                        .unwrap();
                    for note in self.here.values_mut().chain(self.trash.values_mut()) {
                        note.states.retain(|(_, kept)| *kept >= cutoff_ms);
                    }
                }
                4 => self.start_again(id),
                5 if text.is_some() => self.while_the_disk_is_full(id),
                6 => self.keeps = self.throw(5) > 0,
                7 if self.trash.contains_key(id) => {
                    self.say(format!("restores {id}"));
                    self.desktop
                        .notes
                        .restore(&self.desktop.folder, id)
                        .unwrap();
                    self.here.extend(self.trash.remove_entry(id));
                }
                8 => self.desktop.save_all(),
                _ => {
                    let is_gone = self.desktop.notes.desk().gone.contains_key(id);
                    let before = match &text {
                        Some(text) => text.clone(),
                        // Brought back at once, or a new one. One that was
                        // deleted before the last start is only in the trash.
                        None if is_gone || !self.trash.contains_key(id) => self
                            .trash
                            .get(id)
                            .map_or(String::new(), |note| note.text.clone()),
                        None => return,
                    };
                    let next = match self.throw(12) {
                        0 => before,
                        _ => self.next(&before),
                    };
                    let step = self.throw(12) == 0;
                    self.write(id, &next, step);
                }
            }
        }

        fn looks(&self) {
            let mut listed: Vec<String> =
                self.desktop.listed().into_iter().map(|one| one.0).collect();
            let mut wanted: Vec<String> = self
                .here
                .values()
                .filter(|note| !note.is_nothing())
                .map(|note| note.text.clone())
                .collect();
            listed.sort();
            wanted.sort();
            assert_eq!(listed, wanted, "{}", self.story());
            for (id, note) in &self.here {
                assert_eq!(self.states(id), note.states, "{}", self.story());
            }
            for (id, note) in &self.trash {
                let file = self
                    .desktop
                    .folder
                    .trash
                    .join("notes")
                    .join(format!("{id}.json"));
                let trashed: Value = serde_json::from_slice(&fs::read(file).unwrap()).unwrap();
                let states = states_in(note_versions::list(&trashed["note"]["versions"]));
                assert_eq!(trashed["note"]["text"], note.text, "{}", self.story());
                assert_eq!(states, note.states, "{}", self.story());
            }
        }
    }

    #[test]
    fn whatever_somebody_does_no_text_is_lost() {
        // RANDOM_USERS=300 for more of them than there is time for each time.
        let asked = std::env::var("RANDOM_USERS").ok();
        let many = asked.and_then(|many| many.parse().ok()).unwrap_or(20);
        for seed in 1..=many {
            let mut somebody = Somebody::new(seed);
            for _ in 0..120 {
                somebody.does_something();
                somebody.looks();
            }
        }
    }

    #[test]
    fn earlier_states_go_with_the_note_and_with_the_time_limit() {
        let mut desktop = desktop();
        for id in ["a", "b"] {
            desktop.write(id, "First", None, 0);
            desktop.go_on(id, "Second", 10 * MINUTE);
            desktop.go_on(id, "Third", 20 * MINUTE);
        }
        desktop.notes.delete(&desktop.folder, "a", 0).unwrap();
        desktop.restart();
        desktop.notes.restore(&desktop.folder, "a").unwrap();
        assert_eq!(desktop.states("a"), ["Second", "First"]);
        desktop.notes.delete(&desktop.folder, "a", 0).unwrap();

        // "First" was written over after ten minutes, "Second" after twenty.
        desktop.notes.limit(&desktop.folder, 15 * MINUTE).unwrap();
        assert_eq!(desktop.states("b"), ["Second"]);
        desktop.notes.restore(&desktop.folder, "a").unwrap();
        assert_eq!(desktop.states("a"), ["Second"]);
        desktop.restart();
        assert_eq!(desktop.states("b"), ["Second"]);
        // The notes themselves are not old, however old they are.
        assert_eq!(desktop.listed().len(), 2);
    }

    /// The version of Sonolect before this one: what it knows of a note.
    #[derive(Serialize, Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Before {
        id: String,
        text: String,
        created_at_ms: u64,
        updated_at_ms: u64,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        tags: Vec<String>,
        #[serde(flatten)]
        later: Map<String, Value>,
    }

    #[test]
    fn the_sonolect_before_this_one_reads_it_and_keeps_what_it_has() {
        let mut desktop = desktop();
        let file = desktop.folder.notes.join("a.json");
        let old = r#"{"id":"a","text":"Milk","createdAtMs":1,"updatedAtMs":2,"color":"red"}"#;
        fs::write(&file, old).unwrap();
        desktop.go_on("a", "Milk, eggs", 10 * MINUTE);
        desktop.restart();
        let mut before: Before = serde_json::from_slice(&fs::read(&file).unwrap()).unwrap();
        assert_eq!(before.later["color"], "red");
        before.text = "Milk, eggs, tea".into();
        fs::write(&file, serde_json::to_vec(&before).unwrap()).unwrap();
        desktop.restart();
        assert_eq!(desktop.listed(), [("Milk, eggs, tea".into(), 0)]);
        assert_eq!(desktop.states("a"), ["Milk"]);
        // A folder of notes from elsewhere, one of them with something odd.
        fs::write(
            desktop.folder.notes.join("b.json"),
            r#"{"id":"b","text":"Tea","createdAtMs":1,"updatedAtMs":2,"versions":"none"}"#,
        )
        .unwrap();
        fs::write(desktop.folder.notes.join("c.json"), "Not a note").unwrap();
        assert_eq!(desktop.listed().len(), 2);
        assert!(desktop.states("b").is_empty());
        desktop.go_on("b", "Tea, please", 10 * MINUTE);
        desktop.restart();
        assert_eq!(desktop.listed().len(), 2);
    }

    #[test]
    fn a_tag_given_while_somebody_writes_loses_no_word() {
        let desktop = desktop();
        desktop.write("a", "Milk", None, 1);
        desktop.save_all();
        desktop.go_on("a", "Milk, eggs", 2);
        let tag = |note: &mut Note| {
            note.tags = vec!["shopping".into()];
            true
        };
        assert_eq!(
            desktop.notes.change(&desktop.folder, tag),
            Ok(vec!["a".into()])
        );
        assert_eq!(desktop.on_disk(), [pair("a", "Milk, eggs")]);
        // The page that writes hears of it, and does not take the tag away.
        let refused = desktop.write("a", "Milk, eggs, tea", Some(2), 3);
        assert_eq!(refused.note.unwrap().tags, ["shopping"]);
    }

    #[test]
    fn a_note_that_was_deleted_for_good_is_not_in_memory() {
        let desktop = desktop();
        desktop.write("a", "The code is 4711", None, 1);
        desktop.notes.delete(&desktop.folder, "a", 2).unwrap();
        desktop.notes.forget_deleted(|id| id == "a");
        let refused = desktop.write("a", "Milk", Some(1), 3);
        assert_eq!(refused.was.as_deref(), Some(""));
    }

    #[test]
    fn a_note_that_cannot_be_a_file_is_refused_at_once() {
        let desktop = desktop();
        for (id, text) in [
            ("../a", "Milk".to_owned()),
            ("NUL", "Milk".into()),
            ("a", "x".repeat(MAX_EDIT_TRANSCRIPT_BYTES + 1)),
        ] {
            let change = Change {
                note: note(id, &text, 1),
                ..Default::default()
            };
            let answer = desktop.notes.save(&desktop.folder, change, true, 1);
            assert!(answer.is_err(), "{id}");
        }
        assert!(desktop.listed().is_empty());
    }
}
