//! On macOS and Linux: the text the user had copied comes back after a paste.
//!
//! Text only, and only where the tools of the system tell what is copied. A
//! picture, files, or what a password manager keeps out of other hands are not
//! given back. Nothing tells there when an app has read the text, so a fixed
//! time is waited, and nothing is given back once the dictation is no longer on
//! the clipboard: what was copied since then is newer.
//!
//! It is built for the tests on every system; each one uses its own half.
#![allow(dead_code)]
use std::io::{Read, Write};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

/// Until the app in front has read what it was told to paste.
const AFTER_PASTE: Duration = Duration::from_secs(1);
/// A clipboard whose owner does not answer must not hold a dictation up.
const PATIENCE: Duration = Duration::from_millis(800);
/// A longer text is not kept in memory, and so not given back.
const MOST_BYTES: u64 = 4 * 1024 * 1024;

pub trait Clipboard {
    /// The text on it, or nothing when it holds something else.
    fn text(&self) -> Option<String>;
    fn give(&self, text: &str) -> bool;
}

/// What was copied before a paste, until it is given back.
struct Owed {
    turn: u64,
    copied: String,
    dictation: String,
}

/// The clipboard may be written with other line ends than it is read.
fn same(one: &str, other: &str) -> bool {
    let plain = |text: &str| text.replace("\r\n", "\n").replace('\r', "\n");
    plain(one) == plain(other)
}

pub struct Lent {
    owed: Mutex<Option<Owed>>,
    turns: AtomicU64,
}

impl Lent {
    pub const fn new() -> Self {
        Self {
            owed: Mutex::new(None),
            turns: AtomicU64::new(0),
        }
    }

    fn owed(&self) -> MutexGuard<'_, Option<Owed>> {
        self.owed.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Before a paste: what the user has copied. While the dictation before
    /// is still there, that is what it has pushed aside.
    pub fn look(&self, clipboard: &impl Clipboard) -> Option<String> {
        let mut waiting = self.owed();
        let owed = waiting.take();
        let now = clipboard.text()?;
        match owed {
            Some(owed) if same(&now, &owed.dictation) => Some(owed.copied),
            _ => Some(now),
        }
    }

    /// Something else is meant to be on the clipboard from now on.
    pub fn forget(&self) {
        *self.owed() = None;
    }

    fn owe(&self, copied: String, dictation: &str) -> u64 {
        let turn = self.turns.fetch_add(1, Ordering::Relaxed);
        *self.owed() = Some(Owed {
            turn,
            copied,
            dictation: dictation.to_owned(),
        });
        turn
    }

    /// Gives back what is owed, that of one paste or, at the end, any.
    fn give_back(&self, clipboard: &impl Clipboard, turn: Option<u64>) {
        let mut waiting = self.owed();
        // A later paste has taken it over.
        if turn.is_some_and(|turn| waiting.as_ref().is_none_or(|owed| owed.turn != turn)) {
            return;
        }
        let Some(owed) = waiting.take() else { return };
        if clipboard
            .text()
            .is_some_and(|now| same(&now, &owed.dictation))
        {
            clipboard.give(&owed.copied);
        }
    }

    /// After a paste: `copied` comes back in a moment.
    pub fn give_back_soon(
        &'static self,
        clipboard: impl Clipboard + Send + 'static,
        copied: String,
        dictation: &str,
    ) {
        let turn = self.owe(copied, dictation);
        std::thread::spawn(move || {
            std::thread::sleep(AFTER_PASTE);
            self.give_back(&clipboard, Some(turn));
        });
    }

    /// Before Sonolect ends.
    pub fn give_back_now(&self, clipboard: &impl Clipboard) {
        self.give_back(clipboard, None);
    }
}

/// Of the kinds that Linux programs name: whether this is a text that may be
/// kept for a moment. A copied file has its path as text, and that is not it.
fn is_plain_text(kinds: &str) -> bool {
    let has = |part: &str| kinds.contains(part);
    (has("text/plain") || has("STRING"))
        && !has("uri-list")
        && !has("copied-files")
        && !has("passwordManagerHint")
}

/// The Linux clipboard, through the programs that the paste uses too.
#[derive(Clone, Default)]
pub struct LinuxClipboard {
    pub wayland: bool,
    /// Where the tests have their stand-ins.
    pub folder: Option<std::path::PathBuf>,
}

impl LinuxClipboard {
    fn command(&self, program: &str, arguments: &[&str]) -> Command {
        let mut command = Command::new(match &self.folder {
            Some(folder) => folder.join(program),
            None => program.into(),
        });
        command.args(arguments);
        if let Some(folder) = &self.folder {
            command.env("STAND_INS", folder);
        }
        command
    }
}

impl Clipboard for LinuxClipboard {
    fn text(&self) -> Option<String> {
        let (kinds, text) = if self.wayland {
            (
                self.command("wl-paste", &["--list-types"]),
                self.command("wl-paste", &["--no-newline"]),
            )
        } else {
            let ask = |kind| self.command("xclip", &["-selection", "clipboard", "-o", "-t", kind]);
            (ask("TARGETS"), ask("UTF8_STRING"))
        };
        is_plain_text(&read_from(kinds)?)
            .then(|| read_from(text))
            .flatten()
    }

    fn give(&self, text: &str) -> bool {
        write_to(
            if self.wayland {
                self.command("wl-copy", &["--type", "text/plain"])
            } else {
                self.command("xclip", &["-selection", "clipboard"])
            },
            text,
        )
    }
}

/// The macOS clipboard. `osascript` can say what is on it, `pbcopy` takes a
/// text of any length.
pub struct MacClipboard;

/// Apps mark a password with a kind of its own (nspasteboard.org).
const MAC_TEXT: &str = r#"ObjC.import("AppKit");
const board = $.NSPasteboard.generalPasteboard;
const kinds = (ObjC.deepUnwrap(board.types) || []).join(" ");
/file-url|NSFilenames|nspasteboard/.test(kinds)
  ? ""
  : ObjC.unwrap(board.stringForType("public.utf8-plain-text")) || """#;

impl Clipboard for MacClipboard {
    fn text(&self) -> Option<String> {
        let mut command = Command::new("osascript");
        command.args(["-l", "JavaScript", "-e", MAC_TEXT]);
        let text = read_from(command)?;
        // The line break after it is that of `osascript`.
        let text = text.strip_suffix('\n').unwrap_or(&text);
        (!text.is_empty()).then(|| text.to_owned())
    }

    fn give(&self, text: &str) -> bool {
        let mut command = Command::new("pbcopy");
        // An app that was not started from a terminal has no encoding set.
        command.env("LC_CTYPE", "UTF-8");
        write_to(command, text)
    }
}

/// What a program says, if it does so in time and has something to say.
fn read_from(mut command: Command) -> Option<String> {
    let mut child = command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;
    let said = child.stdout.take()?;
    let (done, answer) = mpsc::channel();
    std::thread::spawn(move || {
        let mut text = Vec::new();
        let read = said.take(MOST_BYTES + 1).read_to_end(&mut text);
        let _ = done.send(read.map(|_| text));
    });
    let text = answer.recv_timeout(PATIENCE);
    if !ended_well(&mut child, text.is_ok()) {
        return None;
    }
    let text = text.ok()?.ok()?;
    let fits = !text.is_empty() && text.len() as u64 <= MOST_BYTES;
    fits.then(|| String::from_utf8(text).ok()).flatten()
}

/// Gives a program a text. One that goes on in the background to serve it, as
/// those of Linux do, has nowhere to write to, so nobody waits for it.
fn write_to(mut command: Command, text: &str) -> bool {
    let Ok(mut child) = command
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
    else {
        return false;
    };
    if let Some(mut takes) = child.stdin.take() {
        let text = text.to_owned();
        std::thread::spawn(move || {
            let _ = takes.write_all(text.as_bytes());
        });
    }
    ended_well(&mut child, true)
}

/// Waits for the end, if it is to be expected, and otherwise brings it about.
fn ended_well(child: &mut Child, expected: bool) -> bool {
    let deadline = Instant::now() + PATIENCE;
    while expected && Instant::now() < deadline {
        match child.try_wait() {
            Ok(Some(status)) => return status.success(),
            Ok(None) => std::thread::sleep(Duration::from_millis(5)),
            Err(_) => break,
        }
    }
    let _ = child.kill();
    let _ = child.wait();
    false
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    struct Board(RefCell<Option<String>>);

    impl Board {
        fn with(text: &str) -> Self {
            Self(RefCell::new(Some(text.to_owned())))
        }
        /// What the paste does.
        fn dictate(&self, lent: &Lent, text: &str) -> Option<u64> {
            let copied = lent.look(self);
            self.give(text);
            copied.map(|copied| lent.owe(copied, text))
        }
    }

    impl Clipboard for Board {
        fn text(&self) -> Option<String> {
            self.0.borrow().clone()
        }
        fn give(&self, text: &str) -> bool {
            *self.0.borrow_mut() = Some(text.to_owned());
            true
        }
    }

    #[test]
    fn what_was_copied_comes_back() {
        let (lent, board) = (Lent::new(), Board::with("a copied line"));
        let turn = board.dictate(&lent, "hello there");
        assert_eq!(board.text().unwrap(), "hello there");
        lent.give_back(&board, turn);
        assert_eq!(board.text().unwrap(), "a copied line");
        // Once: what is copied then is left alone.
        board.give("hello there");
        lent.give_back(&board, turn);
        lent.give_back_now(&board);
        assert_eq!(board.text().unwrap(), "hello there");
    }

    #[test]
    fn what_was_copied_since_is_never_replaced() {
        let (lent, board) = (Lent::new(), Board::with("a copied line"));
        let turn = board.dictate(&lent, "hello there");
        board.give("copied since");
        lent.give_back(&board, turn);
        assert_eq!(board.text().unwrap(), "copied since");
        // A picture, say: it cannot be read as text.
        let turn = board.dictate(&lent, "hello again");
        *board.0.borrow_mut() = None;
        lent.give_back(&board, turn);
        assert_eq!(board.text(), None);
        // The user copied the dictation itself.
        board.give("a copied line");
        let turn = board.dictate(&lent, "hello there");
        lent.forget();
        lent.give_back(&board, turn);
        assert_eq!(board.text().unwrap(), "hello there");
    }

    #[test]
    fn two_dictations_in_a_row_give_back_what_was_there_before_both() {
        let (lent, board) = (Lent::new(), Board::with("a copied line"));
        let first = board.dictate(&lent, "one");
        let second = board.dictate(&lent, "two");
        lent.give_back(&board, first);
        assert_eq!(board.text().unwrap(), "two", "the second is being pasted");
        lent.give_back(&board, second);
        assert_eq!(board.text().unwrap(), "a copied line");
        // Before the end of the app, without waiting.
        board.dictate(&lent, "three");
        lent.give_back_now(&board);
        assert_eq!(board.text().unwrap(), "a copied line");
    }

    #[test]
    fn nothing_is_owed_for_what_is_no_text() {
        let (lent, board) = (Lent::new(), Board(RefCell::new(None)));
        assert_eq!(board.dictate(&lent, "hello there"), None);
        lent.give_back_now(&board);
        assert_eq!(board.text().unwrap(), "hello there");
        assert!(same("one\r\ntwo", "one\ntwo"));
        assert!(!same("one", "one "));
    }

    #[test]
    fn only_plain_text_is_kept_for_a_moment() {
        assert!(is_plain_text("TARGETS\nUTF8_STRING\nSTRING"));
        assert!(is_plain_text("text/plain;charset=utf-8\ntext/html"));
        assert!(!is_plain_text("image/png\nTARGETS"));
        assert!(!is_plain_text("text/uri-list\ntext/plain"));
        assert!(!is_plain_text("x-special/gnome-copied-files\nUTF8_STRING"));
        assert!(!is_plain_text("text/plain\nx-kde-passwordManagerHint"));
    }

    #[test]
    fn a_program_that_is_not_there_is_no_clipboard() {
        let nowhere = LinuxClipboard {
            folder: Some("no such folder".into()),
            ..Default::default()
        };
        assert_eq!(nowhere.text(), None);
        assert!(!nowhere.give("hello"));
    }

    /// Stand-ins for `xclip` and the two of Wayland. The text goes on in the
    /// background with its output, as the real ones do.
    #[cfg(target_os = "linux")]
    fn stand_ins(kinds: &str) -> tempfile::TempDir {
        use std::os::unix::fs::PermissionsExt;
        let folder = tempfile::tempdir().unwrap();
        let serve = "cat > \"$STAND_INS/clipboard\"\nsleep 15 &";
        let show = format!("printf '{kinds}'");
        let read = "cat \"$STAND_INS/clipboard\"";
        for (name, script) in [
            (
                "xclip",
                format!("case \"$*\" in *TARGETS*) {show};; *-o*) {read};; *) {serve}\n;; esac"),
            ),
            (
                "wl-paste",
                format!("case \"$*\" in *types*) {show};; *) {read};; esac"),
            ),
            ("wl-copy", serve.to_owned()),
        ] {
            let path = folder.path().join(name);
            std::fs::write(&path, format!("#!/bin/sh\n{script}\n")).unwrap();
            std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).unwrap();
        }
        folder
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn the_linux_programs_are_read_and_written() {
        for wayland in [false, true] {
            let folder = stand_ins("UTF8_STRING\\ntext/plain\\n");
            let clipboard = LinuxClipboard {
                wayland,
                folder: Some(folder.path().to_owned()),
            };
            let started = Instant::now();
            assert!(clipboard.give("two\nlines é"));
            assert_eq!(clipboard.text().as_deref(), Some("two\nlines é"));
            assert!(started.elapsed() < Duration::from_secs(3));
            let files = stand_ins("text/uri-list\\ntext/plain\\n");
            std::fs::write(files.path().join("clipboard"), "/a/file").unwrap();
            let clipboard = LinuxClipboard {
                wayland,
                folder: Some(files.path().to_owned()),
            };
            assert_eq!(clipboard.text(), None);
        }
    }
}
