//! The user's own words to find recordings and notes by. A recording has them
//! among the fields that note/1 does not name, so they reach the other devices
//! with it, and every version of Sonolect keeps them.
use super::*;

const FIELD: &str = "tags";
const MAX_TAG_CHARS: usize = 40;
const MOST_TAGS: usize = 20;

/// A tag as it is kept, or nothing when no word is left.
fn tidy(tag: &str) -> Option<String> {
    one_line(tag.trim().trim_start_matches('#'), MAX_TAG_CHARS)
}

/// "Work" and "work" are one tag.
fn same(one: &str, other: &str) -> bool {
    one.to_lowercase() == other.to_lowercase()
}

fn has(tags: &[String], tag: &str) -> bool {
    tags.iter().any(|one| same(one, tag))
}

pub(super) fn of(capture: &Capture) -> Vec<String> {
    capture
        .extra
        .get(FIELD)
        .and_then(Value::as_array)
        .map(|tags| {
            tags.iter()
                .filter_map(|tag| tag.as_str().map(str::to_owned))
                .collect()
        })
        .unwrap_or_default()
}

fn set(capture: &mut Capture, tags: Vec<String>) {
    if tags.is_empty() {
        capture.extra.remove(FIELD);
    } else {
        capture.extra.insert(FIELD.into(), tags.into());
    }
}

/// Those that `saved` got while `capture` was transcribed.
pub(super) fn keep(saved: &Capture, capture: &mut Capture) {
    set(capture, of(saved));
}

/// `tags` without some and with others. The ones that were there stay first.
fn changed(mut tags: Vec<String>, add: &[String], remove: &[String]) -> Vec<String> {
    tags.retain(|tag| !has(remove, tag));
    for tag in add.iter().filter_map(|tag| tidy(tag)) {
        if tags.len() < MOST_TAGS && !has(&tags, &tag) {
            tags.push(tag);
        }
    }
    tags
}

/// `tags` with another name for one of them, or without it.
fn renamed(tags: &[String], tag: &str, to: Option<&str>) -> Vec<String> {
    let mut renamed: Vec<String> = vec![];
    for one in tags {
        let one = if same(one, tag) {
            to
        } else {
            Some(one.as_str())
        };
        // The new name can be one that is there already.
        renamed.extend(one.filter(|one| !has(&renamed, one)).map(str::to_owned));
    }
    renamed
}

/// Whether `tags` got all of `wanted`: more than so many do not fit.
fn has_all(tags: &[String], wanted: &[String]) -> bool {
    wanted
        .iter()
        .filter_map(|tag| tidy(tag))
        .all(|tag| has(tags, &tag))
}

impl Library {
    /// An error also when one of `add` did not fit any more, so that nobody
    /// looks for it there later.
    fn change_tags(&self, id: &str, add: &[String], remove: &[String]) -> Result<(), String> {
        valid_id(id)?;
        let give = |record: &mut Capture| {
            let tags = changed(of(record), add, remove);
            let fits = has_all(&tags, add);
            set(record, tags);
            fits
        };
        match self.change(id, || None, give)? {
            Some((true, _)) => Ok(()),
            Some((false, _)) => Err("No more tags fit here.".into()),
            None => Err(NOT_IN_LIBRARY.into()),
        }
    }

    /// Renames a tag on every recording, those in the trash included, or takes
    /// it away. Answers on how many of the library. Only those that have it
    /// are written, so this can be asked for again after a crash.
    fn rename_tag(&self, tag: &str, to: Option<&str>) -> Result<u32, String> {
        let with_tag: Vec<String> = with_shelf(|shelf| {
            list_directory(&self.captures, &[], shelf).map(|listed| {
                listed
                    .into_iter()
                    .filter(|one| has(&of(&one.capture), tag))
                    .map(|one| one.capture.id)
                    .collect()
            })
        })?;
        let rename = |record: &mut Capture| {
            let tags = of(record);
            set(record, renamed(&tags, tag, to));
        };
        for id in &with_tag {
            self.change(id, || None, rename)?;
        }
        let _records = lock();
        self.change_trashed(|record| {
            let found = has(&of(record), tag);
            if found {
                rename(record);
            }
            found
        });
        Ok(with_tag.len() as u32)
    }
}

/// Gives tags to recordings and notes, and takes others from them. Those that
/// could not be changed are answered.
#[tauri::command(async)]
pub fn change_tags(
    app: tauri::AppHandle,
    recordings: Vec<String>,
    notes: Vec<String>,
    add: Vec<String>,
    remove: Vec<String>,
) -> Result<Vec<String>, String> {
    let library = Library::open(&app)?;
    let mut failed = recordings;
    failed.retain(|id| library.change_tags(id, &add, &remove).is_err());
    if !notes.is_empty() {
        let change = |note: &mut Note| {
            let wanted = notes.contains(&note.id);
            if wanted {
                note.tags = changed(std::mem::take(&mut note.tags), &add, &remove);
            }
            wanted
        };
        change_notes(&app, change)?;
    }
    changed_here(&app, &library);
    Ok(failed)
}

/// Changes the notes for which `change` says so, and tells the windows.
fn change_notes(app: &tauri::AppHandle, change: impl Fn(&mut Note) -> bool) -> Result<u32, String> {
    let changed = {
        let _notes = notes::lock();
        notes::all().change(&notes::Folder::of(app)?, change)?
    };
    notes::tell_changed(app, &changed);
    // What could not be written is tried again.
    notes::write_soon(app);
    Ok(changed.len() as u32)
}

/// Gives a tag another name everywhere, or removes it everywhere without one.
/// Answers how many recordings and notes had it.
#[tauri::command(async)]
pub fn rename_tag(app: tauri::AppHandle, tag: String, to: Option<String>) -> Result<u32, String> {
    let to = match to {
        Some(to) => Some(tidy(&to).ok_or("Give this tag a name.")?),
        None => None,
    };
    let library = Library::open(&app)?;
    let recordings = library.rename_tag(&tag, to.as_deref())?;
    let rename = |note: &mut Note| {
        let found = has(&note.tags, &tag);
        if found {
            note.tags = renamed(&note.tags, &tag, to.as_deref());
        }
        found
    };
    let notes = change_notes(&app, rename)?;
    {
        let _notes = notes::lock();
        trash::change_trashed_notes(&library.trash, rename);
    }
    changed_here(&app, &library);
    Ok(recordings + notes)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn words(tags: &[&str]) -> Vec<String> {
        tags.iter().map(|&tag| tag.into()).collect()
    }

    fn library(folder: &Path) -> Library {
        let captures = folder.join("captures");
        fs::create_dir_all(&captures).unwrap();
        Library {
            captures,
            trash: folder.join("trash"),
            sync: None,
        }
    }

    fn recording(library: &Library, id: &str, tags: &[&str]) {
        let mut capture = Capture {
            id: id.into(),
            transcript: Some("Hello.".into()),
            ..Default::default()
        };
        set(&mut capture, words(tags));
        store(&library.captures, &capture).unwrap();
    }

    fn tags_of(library: &Library, id: &str) -> Vec<String> {
        of(&read_record(&library.captures, id).unwrap())
    }

    #[test]
    fn tags_are_short_lines_and_each_is_there_once() {
        let added = changed(
            words(&["Work"]),
            &words(&["work", " #Garden \n plan ", "", "#", &"a".repeat(90)]),
            &[],
        );
        assert_eq!(added, words(&["Work", "Garden plan", &"a".repeat(40)]));
        assert_eq!(
            changed(added, &[], &words(&["WORK"])),
            words(&["Garden plan", &"a".repeat(40)])
        );
        let many: Vec<String> = (0..50).map(|number| number.to_string()).collect();
        assert_eq!(changed(vec![], &many, &[]).len(), MOST_TAGS);
    }

    #[test]
    fn a_tag_is_renamed_and_removed_on_every_recording() {
        let folder = tempfile::tempdir().unwrap();
        let library = library(folder.path());
        recording(&library, "1-1", &["work", "ideas"]);
        recording(&library, "2-1", &["Work", "projects"]);
        recording(&library, "3-1", &["ideas"]);
        recording(&library, "4-1", &["work"]);
        library.throw_away("4-1", 5_000).unwrap();
        let untouched = fs::read(library.captures.join("3-1.json")).unwrap();

        assert_eq!(library.rename_tag("work", Some("projects")), Ok(2));
        assert_eq!(tags_of(&library, "1-1"), words(&["projects", "ideas"]));
        // It had the new name already.
        assert_eq!(tags_of(&library, "2-1"), words(&["projects"]));
        library.restore("4-1", 6_000).unwrap();
        assert_eq!(tags_of(&library, "4-1"), words(&["projects"]));

        assert_eq!(library.rename_tag("projects", None), Ok(3));
        assert_eq!(tags_of(&library, "1-1"), words(&["ideas"]));
        assert!(tags_of(&library, "2-1").is_empty());
        assert_eq!(
            fs::read(library.captures.join("3-1.json")).unwrap(),
            untouched
        );
    }

    #[test]
    fn a_recording_a_tag_does_not_fit_on_says_so() {
        let folder = tempfile::tempdir().unwrap();
        let library = library(folder.path());
        let many: Vec<String> = (0..MOST_TAGS).map(|number| number.to_string()).collect();
        let many: Vec<&str> = many.iter().map(String::as_str).collect();
        recording(&library, "1-1", &many);
        assert!(library.change_tags("1-1", &words(&["work"]), &[]).is_err());
        assert_eq!(tags_of(&library, "1-1"), words(&many));
        // One that it has already, or in the place of another.
        assert_eq!(library.change_tags("1-1", &words(&["7"]), &[]), Ok(()));
        let swapped = library.change_tags("1-1", &words(&["work"]), &words(&["7"]));
        assert_eq!(swapped, Ok(()));
        assert_eq!(tags_of(&library, "1-1").last().unwrap(), "work");
    }

    #[test]
    fn a_tag_given_while_a_recording_is_transcribed_stays() {
        let folder = tempfile::tempdir().unwrap();
        let library = library(folder.path());
        recording(&library, "1-1", &[]);
        let mut transcribed = read_record(&library.captures, "1-1").unwrap();
        library.change_tags("1-1", &words(&["work"]), &[]).unwrap();
        transcribed.transcript = Some("Hello again.".into());
        assert_eq!(library.save_if_kept(&mut transcribed), Ok(true));
        assert_eq!(tags_of(&library, "1-1"), words(&["work"]));
        assert_eq!(
            library.change_tags("9-1", &words(&["work"]), &[]),
            Err(NOT_IN_LIBRARY.into())
        );
    }

    #[test]
    fn notes_have_tags_and_older_ones_are_read_without() {
        let folder = tempfile::tempdir().unwrap();
        let desk = notes::Notes::default();
        let place = notes::Folder {
            notes: folder.path().into(),
            trash: folder.path().join("trash"),
        };
        let old = r#"{"id":"n1","text":"Milk","createdAtMs":1,"updatedAtMs":2}"#;
        fs::write(folder.path().join("n1.json"), old).unwrap();
        let tag = |note: &mut Note| {
            note.tags = changed(vec![], &words(&["shopping"]), &[]);
            true
        };
        assert_eq!(desk.change(&place, |_| false), Ok(vec![]));
        assert_eq!(
            fs::read_to_string(folder.path().join("n1.json")).unwrap(),
            old
        );
        assert_eq!(desk.change(&place, tag), Ok(vec!["n1".into()]));
        let note = read_notes(folder.path()).unwrap().remove(0);
        assert_eq!(note.tags, words(&["shopping"]));
        // Another place in the list would say that its text changed.
        assert_eq!(note.updated_at_ms, 2);
    }
}
