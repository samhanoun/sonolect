//! What a script, a key pad or another shortcut tool can tell the running
//! Sonolect: `sonolect_desktop.exe --toggle`. Only the words below, never a
//! text or a path. `startup` hands them to the copy that runs already.

use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Runtime};

/// Sent to the main window: what was chosen in the tray, or asked for with
/// one of the words. The page decides whether it knows it.
const ACTION_EVENT: &str = "sonolect://tray/action";
const MAIN_LABEL: &str = "main";
/// Starts Sonolect without its window, in the tray.
pub const HIDDEN: &str = "--hidden";
/// How long a word waits for a Sonolect that has just been started. Later
/// than that, a dictation that starts by itself would be a surprise.
const WAIT_FOR_PAGE: Duration = Duration::from_secs(15);

pub const USAGE: &str = "Sonolect does not know this option. It knows --toggle, --start, --stop, --cancel, --paste-last, --show and --hidden.";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Word {
    Toggle,
    Start,
    Stop,
    Cancel,
    PasteLast,
    Show,
}

const WORDS: [(&str, Word); 6] = [
    ("toggle", Word::Toggle),
    ("start", Word::Start),
    ("stop", Word::Stop),
    ("cancel", Word::Cancel),
    ("paste-last", Word::PasteLast),
    ("show", Word::Show),
];

impl Word {
    pub fn parse(name: &str) -> Option<Word> {
        WORDS
            .iter()
            .find(|(known, _)| *known == name)
            .map(|(_, word)| *word)
    }

    pub fn name(self) -> &'static str {
        WORDS
            .iter()
            .find(|(_, word)| *word == self)
            .map_or("", |(name, _)| name)
    }

    /// Whether it makes sense to start Sonolect for it. There is nothing to
    /// stop or cancel in one that was not running.
    pub fn starts_the_app(self) -> bool {
        !matches!(self, Word::Stop | Word::Cancel)
    }
}

#[derive(Debug, Default, PartialEq, Eq)]
pub struct Asked {
    pub word: Option<Word>,
    pub hidden: bool,
}

/// Reads the arguments after the program's name. The last word counts. What
/// does not look like an option is not for us: a file dropped on the icon
/// opens the app.
pub fn parse(args: &[String]) -> Result<Asked, String> {
    let mut asked = Asked::default();
    for arg in args {
        let Some(option) = arg.strip_prefix("--") else {
            continue;
        };
        if arg == HIDDEN {
            asked.hidden = true;
        } else {
            asked.word = Some(Word::parse(option).ok_or(USAGE)?);
        }
    }
    Ok(asked)
}

/// Whether the main window listens yet, and what it is still to be told.
struct Page {
    ready: bool,
    waiting: Option<(String, Instant)>,
}

impl Page {
    /// What to send now. Before the page is ready, the last wish waits.
    fn tell(&mut self, action: &str, now: Instant) -> Option<String> {
        if self.ready {
            return Some(action.to_owned());
        }
        self.waiting = Some((action.to_owned(), now));
        None
    }

    /// The page listens: what waited for it, unless that was too long ago.
    fn is_ready(&mut self, now: Instant) -> Option<String> {
        self.ready = true;
        let (action, since) = self.waiting.take()?;
        (now.duration_since(since) < WAIT_FOR_PAGE).then_some(action)
    }
}

static PAGE: Mutex<Page> = Mutex::new(Page {
    ready: false,
    waiting: None,
});

fn page() -> std::sync::MutexGuard<'static, Page> {
    PAGE.lock().unwrap_or_else(|broken| broken.into_inner())
}

fn send<R: Runtime>(app: &AppHandle<R>, action: Option<String>) {
    if let Some(action) = action {
        let _ = app.emit_to(MAIN_LABEL, ACTION_EVENT, action);
    }
}

/// Tells the main window what the user asked for outside of it, at once or as
/// soon as it listens.
pub fn tell_page<R: Runtime>(app: &AppHandle<R>, action: &str) {
    let now = page().tell(action, Instant::now());
    send(app, now);
}

/// The main window listens from now on.
pub fn page_ready<R: Runtime>(app: &AppHandle<R>) {
    let waited = page().is_ready(Instant::now());
    send(app, waited);
}

/// The page crashed: what is asked for now waits for the next one.
pub fn page_gone() {
    page().ready = false;
}

/// Does what a word asks for. False when there is no window to show yet.
pub fn obey<R: Runtime>(app: &AppHandle<R>, word: Word) -> bool {
    if word == Word::Show {
        return crate::bubble::show_main(app).is_ok();
    }
    tell_page(app, word.name());
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(words: &[&str]) -> Vec<String> {
        words.iter().map(|word| (*word).to_owned()).collect()
    }

    #[test]
    fn reads_the_words_it_knows() {
        for (name, word) in WORDS {
            let asked = parse(&args(&[&format!("--{name}")])).unwrap();
            assert_eq!(asked.word, Some(word));
            assert!(!asked.hidden);
            assert_eq!(Word::parse(word.name()), Some(word));
        }
    }

    #[test]
    fn starts_hidden_when_asked() {
        assert_eq!(
            parse(&args(&["--hidden"])).unwrap(),
            Asked {
                word: None,
                hidden: true
            }
        );
        assert_eq!(parse(&[]).unwrap(), Asked::default());
    }

    #[test]
    fn refuses_what_it_does_not_know() {
        for unknown in ["--write", "--Toggle", "--toggle=1", "--", "--stop now"] {
            assert_eq!(parse(&args(&[unknown])), Err(USAGE.to_owned()), "{unknown}");
        }
    }

    #[test]
    fn a_file_dropped_on_the_icon_opens_the_app() {
        let asked = parse(&args(&["C:\\notes\\talk.wav", "-psn_0_1"])).unwrap();
        assert_eq!(asked, Asked::default());
    }

    #[test]
    fn a_word_waits_for_the_page_once_and_not_for_long() {
        let now = Instant::now();
        let mut page = Page {
            ready: false,
            waiting: None,
        };
        assert_eq!(page.tell("start", now), None);
        assert_eq!(page.tell("toggle", now), None);
        assert_eq!(page.is_ready(now).as_deref(), Some("toggle"));
        // The page says so again when it is loaded anew.
        assert_eq!(page.is_ready(now), None);
        assert_eq!(page.tell("stop", now).as_deref(), Some("stop"));

        let mut slow = Page {
            ready: false,
            waiting: None,
        };
        slow.tell("start", now);
        assert_eq!(slow.is_ready(now + WAIT_FOR_PAGE), None);
    }

    #[test]
    fn nothing_is_started_to_stop_nothing() {
        assert!(!Word::Stop.starts_the_app());
        assert!(!Word::Cancel.starts_the_app());
        assert!(Word::Toggle.starts_the_app());
        assert!(Word::Show.starts_the_app());
    }
}
