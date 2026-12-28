//! What a script, a key pad or another shortcut tool can tell the running
//! Sonolect: `sonolect_desktop.exe --toggle`. Only the words below, some with
//! the name of one thing from a list of Sonolect, such as a language: never a
//! text or a path. `startup` hands them to the copy that runs already, which
//! answers with a number and tells nothing else.
//!
//! None of them does more than a shortcut or the tray can: any program of the
//! same user may send them. What only reads lists (`--list-models`) is done
//! by the second start itself.
//!
//! Only Windows has a second start that asks the first one (`startup`).

use std::sync::{mpsc, Mutex};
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
/// The window for notes surprises nobody, and without it nothing would be seen
/// of the start.
const WAIT_WITH_NOTES: Duration = Duration::from_secs(120);
/// How long the page may take to say what becomes of a word. The second start
/// waits a little longer than that (`startup`).
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
const WAIT_FOR_ANSWER: Duration = Duration::from_millis(2500);
/// The longest name after a word: more is no name.
const LONGEST_NAME: usize = 120;

pub const USAGE: &str =
    "Sonolect does not know this option, or it needs a name. --help says what it knows.";

pub const HELP: &str = "\
Sonolect, told by a script what to do. It does nothing here that a shortcut
or the icon by the clock could not do.

  --toggle              starts or stops a dictation
  --start               starts a dictation
  --stop                stops it and writes the text
  --cancel              throws it away
  --paste-last          pastes the last dictation again
  --copy-last           copies the last dictation
  --transform NAME      rewrites the selected text: polish, shorter, longer,
                        formal, friendly, spelling, list, translate, reply,
                        or the name of a transform of your own
  --language NAME       the language of the next dictations: fr, French,
                        auto, or next for the next one of yours
  --microphone NAME     the microphone, by its name or a part of it, or default
  --notes               opens the small window for notes
  --show                shows the window
  --hidden              starts Sonolect without its window

  --list-models         the speech models on this computer, one file per line
  --list-microphones    the microphones, one name per line

It ends with 0 when it is done, 1 when it did not work (the bubble says why),
2 for an option or a name that is not known, 3 when Sonolect does not run or
does not answer, 4 when there is nothing to paste, copy or list.";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Word {
    Toggle,
    Start,
    Stop,
    Cancel,
    PasteLast,
    CopyLast,
    Transform,
    Language,
    Microphone,
    Notes,
    Show,
}

const WORDS: [(&str, Word); 11] = [
    ("toggle", Word::Toggle),
    ("start", Word::Start),
    ("stop", Word::Stop),
    ("cancel", Word::Cancel),
    ("paste-last", Word::PasteLast),
    ("copy-last", Word::CopyLast),
    ("transform", Word::Transform),
    ("language", Word::Language),
    ("microphone", Word::Microphone),
    ("notes", Word::Notes),
    ("show", Word::Show),
];

impl Word {
    fn parse(name: &str) -> Option<Word> {
        WORDS
            .iter()
            .find(|(known, _)| *known == name)
            .map(|(_, word)| *word)
    }

    fn name(self) -> &'static str {
        WORDS
            .iter()
            .find(|(_, word)| *word == self)
            .map_or("", |(name, _)| name)
    }

    fn needs_a_name(self) -> bool {
        matches!(self, Word::Transform | Word::Language | Word::Microphone)
    }

    /// Whether it makes sense to start Sonolect for it. There is nothing to
    /// stop or cancel in one that was not running. And the start that becomes
    /// the app does not end: a script that asks what came of it would wait.
    fn starts_the_app(self) -> bool {
        matches!(
            self,
            Word::Toggle | Word::Start | Word::PasteLast | Word::Notes | Word::Show
        )
    }
}

/// A word, and the name after it for those that need one.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Wish {
    word: Word,
    name: String,
}

/// The longest wish as it goes from one copy to the other, in bytes.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub const LONGEST_WISH: usize = 16 + 4 * LONGEST_NAME;

impl Wish {
    pub const SHOW: Wish = Wish {
        word: Word::Show,
        name: String::new(),
    };

    fn new(word: Word, name: &str) -> Option<Wish> {
        let name = name.trim();
        let fits = !name.is_empty()
            && name.chars().count() <= LONGEST_NAME
            && !name.chars().any(char::is_control);
        (fits == word.needs_a_name() && (fits || name.is_empty())).then(|| Wish {
            word,
            name: name.to_owned(),
        })
    }

    /// Reads "language:fr", as `text` writes it.
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    pub fn read(text: &str) -> Option<Wish> {
        let (word, name) = text.split_once(':').unwrap_or((text, ""));
        Wish::new(Word::parse(word)?, name)
    }

    pub fn text(&self) -> String {
        if self.name.is_empty() {
            return self.word.name().to_owned();
        }
        format!("{}:{}", self.word.name(), self.name)
    }

    pub fn starts_the_app(&self) -> bool {
        self.word.starts_the_app()
    }

    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    pub fn shows_the_window(&self) -> bool {
        matches!(self.word, Word::Show | Word::Notes)
    }
}

/// What became of a wish. The number is the exit code of the second start.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Answer {
    Done = 0,
    Failed = 1,
    NotKnown = 2,
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    Silent = 3,
    Nothing = 4,
}

impl Answer {
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    const ALL: [Answer; 5] = [
        Answer::Done,
        Answer::Failed,
        Answer::NotKnown,
        Answer::Silent,
        Answer::Nothing,
    ];

    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    pub fn from_code(code: i32) -> Option<Answer> {
        Answer::ALL
            .into_iter()
            .find(|answer| *answer as i32 == code)
    }

    /// As the page says it.
    fn from_page(word: &str) -> Answer {
        match word {
            "done" => Answer::Done,
            "unknown" => Answer::NotKnown,
            "nothing" => Answer::Nothing,
            _ => Answer::Failed,
        }
    }

    /// What the second start prints, if anything.
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    pub fn message(self, wish: &Wish) -> Option<&'static str> {
        Some(match self {
            Answer::Done => return None,
            Answer::Failed => "This did not work. The bubble of Sonolect says why.",
            Answer::NotKnown => match wish.word {
                Word::Language => "Sonolect does not know this language.",
                Word::Transform => "Sonolect has no transform of this name.",
                Word::Microphone => {
                    "There is no microphone of this name, or more than one. --list-microphones lists them."
                }
                _ => USAGE,
            },
            Answer::Silent => "Sonolect is running but does not answer.",
            Answer::Nothing => "There is no dictation to do this with.",
        })
    }
}

#[derive(Debug, Default, PartialEq, Eq)]
pub struct Asked {
    pub wish: Option<Wish>,
    pub hidden: bool,
}

/// Reads the arguments after the program's name. The last word counts. What
/// does not look like an option is not for us: a file dropped on the icon
/// opens the app.
pub fn parse(args: &[String]) -> Result<Asked, String> {
    let mut asked = Asked::default();
    let mut args = args.iter();
    while let Some(arg) = args.next() {
        let Some(option) = arg.strip_prefix("--") else {
            continue;
        };
        if arg == HIDDEN {
            asked.hidden = true;
            continue;
        }
        let word = Word::parse(option).ok_or(USAGE)?;
        let name = if word.needs_a_name() {
            args.next().map_or("", String::as_str)
        } else {
            ""
        };
        asked.wish = Some(Wish::new(word, name).ok_or(USAGE)?);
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
        let longest = if action == Word::Notes.name() {
            WAIT_WITH_NOTES
        } else {
            WAIT_FOR_PAGE
        };
        (now.duration_since(since) < longest).then_some(action)
    }
}

static PAGE: Mutex<Page> = Mutex::new(Page {
    ready: false,
    waiting: None,
});

fn page() -> std::sync::MutexGuard<'static, Page> {
    PAGE.lock().unwrap_or_else(|broken| broken.into_inner())
}

/// Tells the main window what the user asked for outside of it, at once or as
/// soon as it listens.
pub fn tell_page<R: Runtime>(app: &AppHandle<R>, action: &str) {
    let now = page().tell(action, Instant::now());
    if let Some(action) = now {
        let _ = app.emit_to(MAIN_LABEL, ACTION_EVENT, action);
    }
}

/// The main window listens from now on. Returns what it was to be told before.
///
/// Not told with an event: the script that lets the page listen may still be
/// waiting for the main thread, while a command of the page is carried out
/// there already. Nobody would hear it.
#[tauri::command]
pub fn command_waiting(window: tauri::WebviewWindow) -> Option<String> {
    (window.label() == MAIN_LABEL)
        .then(|| page().is_ready(Instant::now()))
        .flatten()
}

/// The page crashed: what is asked for now waits for the next one.
pub fn page_gone() {
    page().ready = false;
}

/// Who waits for the page to say what became of a wish, by its number.
struct Waiting {
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    last: u64,
    one: Option<(u64, mpsc::Sender<Answer>)>,
}

static WAITING: Mutex<Waiting> = Mutex::new(Waiting { last: 0, one: None });

fn waiting() -> std::sync::MutexGuard<'static, Waiting> {
    WAITING.lock().unwrap_or_else(|broken| broken.into_inner())
}

impl Waiting {
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    fn ask(&mut self) -> (u64, mpsc::Receiver<Answer>) {
        let (sender, receiver) = mpsc::channel();
        self.last += 1;
        self.one = Some((self.last, sender));
        (self.last, receiver)
    }

    /// An answer that comes too late is for nobody.
    fn answer(&mut self, number: u64, answer: Answer) {
        if let Some((_, sender)) = self.one.take_if(|(asked, _)| *asked == number) {
            let _ = sender.send(answer);
        }
    }
}

/// The page says what became of a wish.
#[tauri::command]
pub fn command_answer(window: tauri::WebviewWindow, number: u64, answer: String) {
    if window.label() == MAIN_LABEL {
        waiting().answer(number, Answer::from_page(&answer));
    }
}

#[derive(Clone, serde::Serialize)]
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
struct Question {
    action: String,
    number: u64,
}

/// Carries out the wish this copy was started with, once the page is there.
pub fn obey<R: Runtime>(app: &AppHandle<R>, wish: &Wish) {
    tell_page(app, &wish.text());
}

/// Carries out the wish of a second start and says what became of it, or
/// nothing when there is no window or page yet that could. Not to be called
/// on the main thread, which the page needs for its answer.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub fn answer<R: Runtime>(app: &AppHandle<R>, wish: &Wish) -> Option<Answer> {
    if wish.word == Word::Show {
        return crate::bubble::show_main(app)
            .is_ok()
            .then_some(Answer::Done);
    }
    if !page().ready {
        if !wish.starts_the_app() {
            return None;
        }
        // It is carried out as if Sonolect had been started for it.
        tell_page(app, &wish.text());
        return Some(Answer::Done);
    }
    let (number, receiver) = waiting().ask();
    let action = wish.text();
    app.emit_to(MAIN_LABEL, ACTION_EVENT, Question { action, number })
        .ok()?;
    Some(
        receiver
            .recv_timeout(WAIT_FOR_ANSWER)
            .unwrap_or(Answer::Silent),
    )
}

/// The modes that print a list and end, without asking the running copy.
pub const LISTS: [&str; 3] = ["--help", "--list-models", "--list-microphones"];

/// Prints what `mode` asks for. The exit code.
pub fn print(mode: &str) -> i32 {
    let list = match mode {
        "--help" => Ok(vec![HELP.to_owned()]),
        "--list-models" => crate::ai_tools::data_folder()
            .map(|folder| crate::local_engine::installed_files(&folder))
            .ok_or_else(|| "Sonolect's data folder was not found.".to_owned()),
        _ => microphones(),
    };
    match list {
        Ok(lines) if lines.is_empty() => Answer::Nothing as i32,
        Ok(lines) => {
            use std::io::Write;
            // A reader that has enough of it is no error.
            let _ = writeln!(std::io::stdout().lock(), "{}", lines.join("\n"));
            0
        }
        Err(error) => {
            eprintln!("{error}");
            Answer::Failed as i32
        }
    }
}

/// The names Windows gives them, as in the menu of the icon by the clock.
/// None of them is opened.
#[cfg(target_os = "windows")]
fn microphones() -> Result<Vec<String>, String> {
    use cpal::traits::{DeviceTrait, HostTrait};
    let devices = cpal::default_host()
        .input_devices()
        .map_err(|error| format!("Windows lists no microphones: {error}"))?;
    Ok(devices
        .filter_map(|device| Some(device.description().ok()?.name().to_owned()))
        .collect())
}

#[cfg(not(target_os = "windows"))]
fn microphones() -> Result<Vec<String>, String> {
    Err("Only Sonolect for Windows lists microphones this way.".to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(words: &[&str]) -> Vec<String> {
        words.iter().map(|word| (*word).to_owned()).collect()
    }

    fn wish(text: &str) -> Wish {
        Wish::read(text).unwrap()
    }

    #[test]
    fn reads_the_words_it_knows() {
        for (name, word) in WORDS {
            let mut words = vec![format!("--{name}")];
            if word.needs_a_name() {
                words.push("Ada\u{e9} 2: x".to_owned());
            }
            let asked = parse(&words).unwrap();
            let read = asked.wish.unwrap();
            assert_eq!(read.word, word);
            assert!(!asked.hidden);
            // As it goes from one copy to the other.
            assert_eq!(Wish::read(&read.text()), Some(read.clone()));
            assert!(read.text().len() <= LONGEST_WISH);
            assert!(HELP.contains(&format!("--{name} ")), "{name}");
        }
        assert_eq!(
            parse(&args(&["--language", "fr", "talk.wav"]))
                .unwrap()
                .wish,
            Some(wish("language:fr"))
        );
    }

    #[test]
    fn starts_hidden_when_asked() {
        assert_eq!(
            parse(&args(&["--hidden"])).unwrap(),
            Asked {
                wish: None,
                hidden: true
            }
        );
        assert_eq!(parse(&[]).unwrap(), Asked::default());
    }

    #[test]
    fn refuses_what_it_does_not_know() {
        let long = "x".repeat(LONGEST_NAME + 1);
        for unknown in [
            &["--write"][..],
            &["--Toggle"],
            &["--toggle=1"],
            &["--"],
            &["--stop now"],
            // A word that needs a name, without one or with none that is one.
            &["--language"],
            &["--transform", " "],
            &["--microphone", "a\nb"],
            &["--transform", &long],
        ] {
            assert_eq!(parse(&args(unknown)), Err(USAGE.to_owned()), "{unknown:?}");
        }
        for unknown in ["", "write", "language", "language:", "toggle:x", "quit"] {
            assert_eq!(Wish::read(unknown), None, "{unknown}");
        }
        let widest = "\u{1f600}".repeat(LONGEST_NAME);
        let longest = Wish::new(Word::Microphone, &widest).unwrap();
        assert!(longest.text().len() <= LONGEST_WISH);
    }

    #[test]
    fn a_file_dropped_on_the_icon_opens_the_app() {
        let asked = parse(&args(&["C:\\notes\\talk.wav", "-psn_0_1"])).unwrap();
        assert_eq!(asked, Asked::default());
    }

    #[test]
    fn says_what_became_of_a_wish_to_the_one_who_asked() {
        let mut waiting = Waiting { last: 0, one: None };
        let (first, unheard) = waiting.ask();
        let (second, heard) = waiting.ask();
        waiting.answer(first, Answer::Done);
        waiting.answer(second, Answer::from_page("nothing"));
        waiting.answer(second, Answer::Done);
        assert_eq!(heard.try_iter().collect::<Vec<_>>(), [Answer::Nothing]);
        assert_eq!(unheard.try_iter().count(), 0);

        for answer in Answer::ALL {
            assert_eq!(Answer::from_code(answer as i32), Some(answer));
            let says = answer.message(&wish("language:xx"));
            assert_eq!(says.is_none(), answer == Answer::Done);
        }
        assert_eq!(Answer::from_code(5), None);
        assert_eq!(Answer::from_page("done"), Answer::Done);
        assert_eq!(Answer::from_page("unknown"), Answer::NotKnown);
        assert_eq!(Answer::from_page("something else"), Answer::Failed);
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
        slow.ready = false;
        slow.tell("notes", now);
        let ready = slow.is_ready(now + WAIT_FOR_PAGE);
        assert_eq!(ready.as_deref(), Some("notes"));
        slow.ready = false;
        slow.tell("notes", now);
        assert_eq!(slow.is_ready(now + WAIT_WITH_NOTES), None);
    }

    #[test]
    fn only_what_makes_sense_starts_sonolect() {
        for starts in ["toggle", "start", "paste-last", "notes", "show"] {
            assert!(wish(starts).starts_the_app(), "{starts}");
        }
        for not in ["stop", "cancel", "copy-last", "language:fr", "transform:x"] {
            assert!(!wish(not).starts_the_app(), "{not}");
        }
    }
}
