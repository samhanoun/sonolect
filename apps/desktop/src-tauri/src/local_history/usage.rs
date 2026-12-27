//! How much was dictated, day by day, in a file of its own: the numbers stay
//! when recordings are deleted. There are only counts in it, and the names of
//! apps and languages; never a text, a title or the name of a note.
//!
//! It begins with what is in the library. From then on every dictation is
//! counted once, when it ends. What comes from another device was counted
//! there. A dictation of which nothing is kept, or that went into a password
//! field, has no record, so it is not counted.
use super::*;
use std::collections::BTreeMap;

/// A dictation can end twice: it is brought back, or tried again. So many of
/// the last ones are remembered by the names of their files.
const REMEMBERED: usize = 500;
/// More are none that somebody used in one day.
const MOST_NAMES: usize = 200;

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Usage {
    /// When the user removed the numbers before these.
    #[serde(skip_serializing_if = "Option::is_none")]
    since_ms: Option<u64>,
    /// By "2026-03-01", in the user's own days.
    days: BTreeMap<String, Day>,
    /// The recordings counted last.
    counted: Vec<String>,
    #[serde(flatten)]
    later: Map<String, Value>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Day {
    dictations: u32,
    /// Those that were written, after the clean-up.
    words: u64,
    /// Those that were said.
    said: u64,
    speaking_ms: u64,
    apps: BTreeMap<String, Count>,
    languages: BTreeMap<String, Count>,
    /// Words by the hour, "0" to "23".
    hours: BTreeMap<String, u64>,
    #[serde(flatten)]
    later: Map<String, Value>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Count {
    dictations: u32,
    words: u64,
}

/// A dictation that has ended. The page counts the words, and knows the day
/// and the hour where the user is.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Ended {
    day: String,
    hour: u8,
    words: u32,
    said: u32,
    #[serde(default)]
    app: Option<String>,
}

static USAGE: Mutex<()> = Mutex::new(());

fn lock_usage() -> MutexGuard<'static, ()> {
    USAGE
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

pub(super) fn file(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("usage.json"))
}

fn read(path: &Path) -> Option<Usage> {
    serde_json::from_slice(&fs::read(path).ok()?).ok()
}

fn write(path: &Path, usage: &Usage) -> Result<(), String> {
    let bytes = serde_json::to_vec(usage).map_err(|e| e.to_string())?;
    replace_file(&path.with_extension("json.tmp"), path, &bytes).map_err(|e| e.to_string())
}

/// Deletes the file. The numbers begin with the library again.
pub(super) fn remove(path: &Path) -> Result<(), String> {
    let _usage = lock_usage();
    for path in [path.to_owned(), path.with_extension("json.tmp")] {
        match fs::remove_file(path) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => {
                return Err(error.to_string())
            }
            _ => {}
        }
    }
    Ok(())
}

/// "2026-03-01"
fn is_day(day: &str) -> bool {
    day.len() == 10
        && day.bytes().enumerate().all(|(at, byte)| match at {
            4 | 7 => byte == b'-',
            _ => byte.is_ascii_digit(),
        })
}

/// How long somebody spoke: without the silence around it, where that is known.
fn speaking_ms(capture: &Capture) -> u64 {
    let spoken: u64 = capture
        .segments
        .iter()
        .map(|segment| segment.end_ms.saturating_sub(segment.start_ms))
        .sum();
    if spoken > 0 && spoken < capture.duration_ms {
        spoken
    } else {
        capture.duration_ms
    }
}

fn add_name(names: &mut BTreeMap<String, Count>, name: Option<String>, words: u64) {
    let Some(name) = name else { return };
    if names.len() >= MOST_NAMES && !names.contains_key(&name) {
        return;
    }
    let count = names.entry(name).or_default();
    count.dictations += 1;
    count.words += words;
}

impl Usage {
    /// Adds one dictation. Says whether it was not counted yet.
    fn add(&mut self, capture: &Capture, ended: Ended) -> bool {
        if self.counted.contains(&capture.id) {
            return false;
        }
        let words = u64::from(ended.words);
        let day = self.days.entry(ended.day).or_default();
        day.dictations += 1;
        day.words += words;
        day.said += u64::from(ended.said);
        day.speaking_ms += speaking_ms(capture);
        *day.hours.entry(ended.hour.to_string()).or_default() += words;
        let app = ended.app.and_then(|app| one_line(&app, MAX_APP_CHARS));
        add_name(&mut day.apps, app, words);
        let language = capture.language.as_deref().filter(|code| *code != "auto");
        let language = language.and_then(|code| one_line(code, 40));
        add_name(&mut day.languages, language, words);
        self.remember([capture.id.clone()]);
        true
    }

    fn remember(&mut self, ids: impl IntoIterator<Item = String>) {
        self.counted.extend(ids);
        let over = self.counted.len().saturating_sub(REMEMBERED);
        self.counted.drain(..over);
    }
}

/// What the page counts as a dictation too (`isDictated` in insights.ts):
/// one in which nothing was said, or a second copy of one, is none. Both have
/// to say the same, or the numbers never begin.
fn counts(capture: &Capture) -> bool {
    capture.is_dictation()
        && capture.conflict_of.is_none()
        && capture
            .transcript
            .as_deref()
            .is_some_and(|text| !text.trim().is_empty())
}

/// Counts a dictation that is in the library. Before the numbers have begun
/// there is nothing to do: they begin with it. One without a word is not
/// remembered either: transcribed again, it can still have some.
fn count(path: &Path, captures: &Path, id: &str, ended: Ended) -> Result<(), String> {
    if !is_day(&ended.day) || ended.hour > 23 {
        return Err("Invalid day.".into());
    }
    let _usage = lock_usage();
    let Some(mut usage) = read(path) else {
        return Ok(());
    };
    // Gone already: the user keeps nothing of it.
    let Some(capture) = read_record(captures, id).filter(counts) else {
        return Ok(());
    };
    if usage.add(&capture, ended) {
        write(path, &usage)?;
    }
    Ok(())
}

/// Begins the numbers with `days`, which the page counted from the recordings
/// `seen`, newest first. Says no when a dictation has joined the library since:
/// the page reads the library again then.
fn begin(
    path: &Path,
    captures: &Path,
    live: &[String],
    days: BTreeMap<String, Day>,
    seen: Vec<String>,
) -> Result<bool, String> {
    let _usage = lock_usage();
    if read(path).is_some() {
        return Ok(true);
    }
    if !days.keys().all(|day| is_day(day)) {
        return Err("Invalid day.".into());
    }
    let known: HashSet<&str> = seen.iter().map(String::as_str).collect();
    let more = with_shelf(|shelf| list_directory(captures, live, shelf))?
        .iter()
        .any(|one| counts(&one.capture) && !known.contains(one.capture.id.as_str()));
    if more {
        return Ok(false);
    }
    let mut usage = Usage {
        days,
        ..Default::default()
    };
    usage.remember(seen.into_iter().take(REMEMBERED));
    write(path, &usage)?;
    Ok(true)
}

/// The numbers, or nothing before they have begun.
#[tauri::command(async)]
pub fn usage_counts(app: tauri::AppHandle) -> Result<Option<Usage>, String> {
    let _usage = lock_usage();
    Ok(read(&file(&app)?))
}

/// See `begin`.
#[tauri::command(async)]
pub fn usage_begin(
    app: tauri::AppHandle,
    days: BTreeMap<String, Day>,
    seen: Vec<String>,
) -> Result<bool, String> {
    let live = crate::streaming::live_ids();
    begin(&file(&app)?, &super::directory(&app)?, &live, days, seen)
}

/// See `count`.
#[tauri::command(async)]
pub fn count_dictation(app: tauri::AppHandle, id: String, ended: Ended) -> Result<(), String> {
    valid_id(&id)?;
    count(&file(&app)?, &super::directory(&app)?, &id, ended)
}

/// Removes the numbers. They begin again with the next dictation, not with
/// what is still in the library.
#[tauri::command(async)]
pub fn usage_forget(app: tauri::AppHandle) -> Result<(), String> {
    let _usage = lock_usage();
    let usage = Usage {
        since_ms: Some(crate::sync::now_ms()),
        ..Default::default()
    };
    write(&file(&app)?, &usage)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::WhisperSegment;

    fn dictated(folder: &Path, id: &str) {
        let mut capture = Capture {
            id: id.into(),
            created_at_ms: 1_000,
            duration_ms: 9_000,
            transcript: Some("Meet Ada at noon.".into()),
            language: Some("en".into()),
            title: Some("A private title".into()),
            segments: vec![WhisperSegment {
                start_ms: 1_000,
                end_ms: 7_000,
                ..Default::default()
            }],
            ..Default::default()
        };
        capture.local.kind = Some("dictation".into());
        store(folder, &capture).unwrap();
    }

    fn ended(words: u32) -> Ended {
        Ended {
            day: "2026-03-01".into(),
            hour: 9,
            words,
            said: words + 1,
            app: Some("Mail".into()),
        }
    }

    #[test]
    fn a_dictation_is_counted_once_and_its_words_are_not_kept() {
        let folder = tempfile::tempdir().unwrap();
        let (path, captures) = (folder.path().join("usage.json"), folder.path().join("c"));
        fs::create_dir(&captures).unwrap();
        dictated(&captures, "1-1");
        // Not begun: the first count takes it from the library.
        count(&path, &captures, "1-1", ended(4)).unwrap();
        assert!(!path.exists());
        assert_eq!(
            begin(&path, &captures, &[], BTreeMap::new(), vec![]),
            Ok(false)
        );
        assert_eq!(
            begin(&path, &captures, &[], BTreeMap::new(), vec!["1-1".into()]),
            Ok(true)
        );
        count(&path, &captures, "1-1", ended(4)).unwrap();
        assert!(read(&path).unwrap().days.is_empty());

        dictated(&captures, "2-1");
        count(&path, &captures, "2-1", ended(4)).unwrap();
        count(&path, &captures, "2-1", ended(4)).unwrap();
        let day = read(&path).unwrap().days["2026-03-01"].clone();
        assert_eq!((day.dictations, day.words, day.said), (1, 4, 5));
        assert_eq!(day.speaking_ms, 6_000);
        assert_eq!(day.hours["9"], 4);
        let one = Count {
            dictations: 1,
            words: 4,
        };
        assert_eq!((day.apps["Mail"], day.languages["en"]), (one, one));

        // The number stays when the recording goes.
        delete_recording(&captures, "2-1").unwrap();
        count(&path, &captures, "2-1", ended(4)).unwrap();
        let text = fs::read_to_string(&path).unwrap();
        assert_eq!(read(&path).unwrap().days["2026-03-01"], day);
        assert!(!text.contains("Ada") && !text.contains("private"));
    }

    #[test]
    fn what_is_not_in_the_library_or_no_dictation_is_not_counted() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("usage.json");
        begin(&path, folder.path(), &[], BTreeMap::new(), vec![]).unwrap();
        // A password field leaves no record behind.
        count(&path, folder.path(), "7-1", ended(1)).unwrap();
        let recording = Capture {
            id: "8-1".into(),
            transcript: Some("From the phone.".into()),
            ..Default::default()
        };
        store(folder.path(), &recording).unwrap();
        count(&path, folder.path(), "8-1", ended(3)).unwrap();
        assert!(read(&path).unwrap().days.is_empty());
        let wrong = Ended {
            day: "yesterday".into(),
            ..ended(1)
        };
        assert!(count(&path, folder.path(), "8-1", wrong).is_err());
    }

    #[test]
    fn what_the_page_does_not_count_does_not_keep_the_numbers_from_beginning() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("usage.json");
        let change = |id: &str, change: fn(&mut Capture)| {
            dictated(folder.path(), id);
            let mut capture = read_record(folder.path(), id).unwrap();
            change(&mut capture);
            store(folder.path(), &capture).unwrap();
        };
        dictated(folder.path(), "1-1");
        change("2-1", |silent| silent.transcript = Some("  ".into()));
        change("3-1", |failed| {
            failed.transcript = None;
            failed.error = Some("The model is missing.".into());
        });
        change("4-1", |copy| copy.conflict_of = Some("1-1".into()));
        let begin = |seen: &[&str]| {
            let seen = seen.iter().map(|&id| id.to_owned()).collect();
            begin(&path, folder.path(), &[], BTreeMap::new(), seen)
        };
        // Without the one that has words it is still too early.
        assert_eq!(begin(&["2-1", "3-1", "4-1"]), Ok(false));
        assert_eq!(begin(&["1-1"]), Ok(true));
    }

    #[test]
    fn a_dictation_without_a_word_is_counted_once_it_has_some() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("usage.json");
        begin(&path, folder.path(), &[], BTreeMap::new(), vec![]).unwrap();
        dictated(folder.path(), "2-1");
        let mut silent = read_record(folder.path(), "2-1").unwrap();
        let heard = silent.transcript.replace(String::new());
        store(folder.path(), &silent).unwrap();
        count(&path, folder.path(), "2-1", ended(0)).unwrap();
        assert!(read(&path).unwrap().days.is_empty());

        // Transcribed again, with a better model.
        silent.transcript = heard;
        store(folder.path(), &silent).unwrap();
        count(&path, folder.path(), "2-1", ended(4)).unwrap();
        let day = read(&path).unwrap().days["2026-03-01"].clone();
        assert_eq!((day.dictations, day.words), (1, 4));
    }

    #[test]
    fn numbers_that_were_removed_do_not_begin_with_the_library_again() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("usage.json");
        dictated(folder.path(), "1-1");
        write(
            &path,
            &Usage {
                since_ms: Some(5),
                ..Default::default()
            },
        )
        .unwrap();
        let days = BTreeMap::from([("2026-03-01".to_owned(), Day::default())]);
        assert_eq!(
            begin(&path, folder.path(), &[], days, vec!["1-1".into()]),
            Ok(true)
        );
        assert!(read(&path).unwrap().days.is_empty());
        // "Delete all my data" takes the file away.
        remove(&path).unwrap();
        assert_eq!(read(&path), None);
    }

    #[test]
    fn a_file_of_a_later_version_keeps_what_it_says() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("usage.json");
        fs::write(
            &path,
            r#"{"days":{"2026-03-01":{"words":2,"corrections":3}},"unit":"words"}"#,
        )
        .unwrap();
        dictated(folder.path(), "1-1");
        count(&path, folder.path(), "1-1", ended(4)).unwrap();
        let usage: Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        assert_eq!(usage["unit"], "words");
        assert_eq!(usage["days"]["2026-03-01"]["corrections"], 3);
        assert_eq!(usage["days"]["2026-03-01"]["words"], 6);
    }
}
