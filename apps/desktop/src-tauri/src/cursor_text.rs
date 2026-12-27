//! The text around the cursor in the field the user is in, so that a dictation
//! can go on from it: a small letter in the middle of a sentence, a space where
//! one is missing. And the whole field, to see how a dictation was corrected.
//!
//! Windows tells it through UI Automation, which every app answers for itself
//! and some answer late or never. All questions are asked on one thread of its
//! own, and whoever asked goes on without an answer after a moment.
//!
//! Only everyday apps are asked. A code editor takes the question for a screen
//! reader and changes how it works, and a terminal has a prompt before its
//! cursor, not a sentence.
//!
//! Nothing read here is saved or logged. A password field is only named as one.
use serde::Serialize;

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CursorText {
    /// The last characters before the cursor, or before the selection.
    pub before: String,
    pub after: String,
    pub selected: String,
    /// The field takes one line only, as a search box does.
    pub one_line: bool,
    /// Nothing else is told: a password may go in here, or nobody asked for
    /// the text.
    pub password: bool,
    /// The app says that a password goes in here.
    pub secret: bool,
    /// The window it was read in, only to tell it from another.
    pub window: i64,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct FieldText {
    pub text: String,
    pub window: i64,
    /// The field itself, only to tell it from another in the same window.
    pub field: String,
}

/// What stands around the cursor, if the app in front tells it in time. Only
/// the main window is answered: no other part of Sonolect needs it. Without
/// `text`, no text is read: only whether a password goes in is told.
#[tauri::command]
pub async fn cursor_text(window: tauri::WebviewWindow, text: bool) -> Option<CursorText> {
    if window.label() != "main" {
        return None;
    }
    ask(move || system::around(text)).await
}

/// All the text of the field the user is in, unless it is long or a password.
/// With `field`, only while that is still the one: another is not read.
#[tauri::command]
pub async fn field_text(window: tauri::WebviewWindow, field: Option<String>) -> Option<FieldText> {
    if window.label() != "main" {
        return None;
    }
    ask(move || system::whole(field)).await
}

async fn ask<T: Send + 'static>(
    question: impl FnOnce() -> Option<T> + Send + 'static,
) -> Option<T> {
    tauri::async_runtime::spawn_blocking(question)
        .await
        .ok()
        .flatten()
}

#[cfg(not(windows))]
mod system {
    pub fn around(_text: bool) -> Option<super::CursorText> {
        None
    }
    pub fn whole(_field: Option<String>) -> Option<super::FieldText> {
        None
    }
}

#[cfg(windows)]
mod system {
    use super::{CursorText, FieldText};
    use crate::target::{in_front, is_own, Kind, Window};
    use std::sync::mpsc::{channel, Receiver, Sender};
    use std::sync::Mutex;
    use std::time::{Duration, Instant};
    use windows::core::Interface;
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED,
    };
    use windows::Win32::System::Ole::{SafeArrayDestroy, SafeArrayGetElement, SafeArrayGetUBound};
    use windows::Win32::UI::Accessibility::{
        CUIAutomation8, IUIAutomation, IUIAutomation2, IUIAutomationElement,
        IUIAutomationTextPattern, IUIAutomationTextPattern2, IUIAutomationTextRange,
        TextPatternRangeEndpoint_End, TextPatternRangeEndpoint_Start, TextUnit_Character,
        UIA_DocumentControlTypeId, UIA_IsPasswordPropertyId, UIA_TextPattern2Id, UIA_TextPatternId,
        UIA_CONTROLTYPE_ID,
    };

    /// How long a dictation waits. Past this, it goes in as it is.
    const PATIENCE: Duration = Duration::from_millis(150);
    /// Learning from a correction is in no hurry.
    const LONG_PATIENCE: Duration = Duration::from_millis(600);
    const BEFORE: i32 = 200;
    const AFTER: i32 = 50;
    const LONGEST_FIELD: i32 = 10_000;

    enum Question {
        /// With the text, or only whether a password goes in.
        Around(bool, Sender<CursorText>),
        /// Of this field only, if one is named. Answered with its name.
        Whole(Option<String>, Sender<(String, String)>),
    }

    static WORKER: Mutex<Option<Sender<(Instant, Question)>>> = Mutex::new(None);

    pub fn around(text: bool) -> Option<CursorText> {
        let ask = || answer(PATIENCE, |reply| Question::Around(text, reply));
        let (text, window) = in_window(ask)?;
        Some(CursorText { window, ..text })
    }

    pub fn whole(field: Option<String>) -> Option<FieldText> {
        let ask = || answer(LONG_PATIENCE, |reply| Question::Whole(field, reply));
        let ((text, field), window) = in_window(ask)?;
        Some(FieldText {
            text,
            window,
            field,
        })
    }

    /// The answer of the window in front, and which one that is. None when it
    /// is not to be asked, or when another one came to the front meanwhile.
    fn in_window<T>(ask: impl FnOnce() -> Option<T>) -> Option<(T, i64)> {
        let window = in_front();
        if window == 0 || is_own(window) || Window::of(window).traits().kind != Kind::App {
            return None;
        }
        let answer = ask()?;
        (in_front() == window).then_some((answer, window as i64))
    }

    fn answer<T>(patience: Duration, question: impl FnOnce(Sender<T>) -> Question) -> Option<T> {
        let (reply, answered) = channel();
        let asked = (Instant::now() + patience, question(reply));
        {
            let mut worker = WORKER
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            let unsent = match worker.as_ref() {
                Some(questions) => questions.send(asked).err().map(|error| error.0),
                None => Some(asked),
            };
            // None yet, or it stopped: a new one.
            if let Some(asked) = unsent {
                let (questions, received) = channel();
                std::thread::Builder::new()
                    .name("cursor-text".into())
                    .spawn(move || work(&received))
                    .ok()?;
                questions.send(asked).ok()?;
                *worker = Some(questions);
            }
        }
        answered.recv_timeout(patience).ok()
    }

    fn work(questions: &Receiver<(Instant, Question)>) {
        let Some(automation) = automation() else {
            return;
        };
        while let Ok((until, question)) = questions.recv() {
            // An app that hung on the question before: nobody waits for this
            // one any more.
            if Instant::now() > until {
                continue;
            }
            // Nobody may be left to hear it, which is fine.
            // SAFETY: COM is ready on this thread, which made `automation`.
            unsafe {
                let Ok(field) = automation.GetFocusedElement() else {
                    continue;
                };
                match question {
                    Question::Around(text, reply) => {
                        let found = if text {
                            around_in(&field)
                        } else {
                            Some(without_text(&field))
                        };
                        if let Some(text) = found {
                            let _ = reply.send(text);
                        }
                    }
                    Question::Whole(wanted, reply) => {
                        let Some(name) = name_of(&field) else {
                            continue;
                        };
                        if wanted.is_some_and(|wanted| wanted != name) {
                            continue;
                        }
                        if let Some(text) = whole_of(&field) {
                            let _ = reply.send((text, name));
                        }
                    }
                }
            }
        }
    }

    pub(super) fn automation() -> Option<IUIAutomation> {
        // SAFETY: plain COM calls; the thread keeps COM until it ends.
        unsafe {
            CoInitializeEx(None, COINIT_MULTITHREADED).ok().ok()?;
            let automation: IUIAutomation =
                CoCreateInstance(&CUIAutomation8, None, CLSCTX_INPROC_SERVER).ok()?;
            // An app that hangs must not keep this thread for the usual 20 s.
            if let Ok(newer) = automation.cast::<IUIAutomation2>() {
                let _ = newer.SetConnectionTimeout(500);
                let _ = newer.SetTransactionTimeout(500);
            }
            Some(automation)
        }
    }

    /// Whether a password goes in, if the app tells it.
    unsafe fn told_password(field: &IUIAutomationElement) -> Option<bool> {
        let told = field
            .GetCurrentPropertyValue(UIA_IsPasswordPropertyId)
            .ok()?;
        bool::try_from(&told).ok()
    }

    /// One that does not say so is taken for one: a wrong guess costs a
    /// space, not a secret.
    unsafe fn is_password(field: &IUIAutomationElement) -> bool {
        told_password(field).unwrap_or(true)
    }

    /// Only whether a password goes in.
    pub(super) unsafe fn without_text(field: &IUIAutomationElement) -> CursorText {
        CursorText {
            password: true,
            // Not a guess here: the dictation would be lost.
            secret: told_password(field) == Some(true),
            ..CursorText::default()
        }
    }

    pub(super) unsafe fn around_in(field: &IUIAutomationElement) -> Option<CursorText> {
        if is_password(field) {
            return Some(without_text(field));
        }
        let selection = selection_in(field)?;
        let before = selection.Clone().ok()?;
        // An empty range at the start of the selection, stretched back.
        before
            .MoveEndpointByRange(
                TextPatternRangeEndpoint_End,
                &selection,
                TextPatternRangeEndpoint_Start,
            )
            .ok()?;
        before
            .MoveEndpointByUnit(TextPatternRangeEndpoint_Start, TextUnit_Character, -BEFORE)
            .ok()?;
        let after = selection.Clone().ok()?;
        after
            .MoveEndpointByRange(
                TextPatternRangeEndpoint_Start,
                &selection,
                TextPatternRangeEndpoint_End,
            )
            .ok()?;
        after
            .MoveEndpointByUnit(TextPatternRangeEndpoint_End, TextUnit_Character, AFTER)
            .ok()?;
        Some(CursorText {
            before: text_of(&before, BEFORE)?,
            after: text_of(&after, AFTER)?,
            selected: text_of(&selection, LONGEST_FIELD)?,
            one_line: is_one_line(field),
            ..CursorText::default()
        })
    }

    /// What is selected, or an empty range where the cursor is.
    unsafe fn selection_in(field: &IUIAutomationElement) -> Option<IUIAutomationTextRange> {
        if let Ok(pattern) =
            field.GetCurrentPatternAs::<IUIAutomationTextPattern>(UIA_TextPatternId)
        {
            if let Ok(ranges) = pattern.GetSelection() {
                if ranges.Length().is_ok_and(|length| length > 0) {
                    return ranges.GetElement(0).ok();
                }
            }
        }
        // Some apps tell the cursor only this way.
        let pattern = field
            .GetCurrentPatternAs::<IUIAutomationTextPattern2>(UIA_TextPattern2Id)
            .ok()?;
        let mut active = false.into();
        pattern.GetCaretRange(&mut active).ok()
    }

    unsafe fn text_of(range: &IUIAutomationTextRange, longest: i32) -> Option<String> {
        range.GetText(longest).ok().map(|text| {
            text.to_string()
                // Windows ends lines with both, some apps with one.
                .replace("\r\n", "\n")
                .replace('\r', "\n")
        })
    }

    /// A text field that holds one line: the style of the classic one tells,
    /// any other is one line when it is no document and no taller than two.
    unsafe fn is_one_line(field: &IUIAutomationElement) -> bool {
        use windows::Win32::UI::WindowsAndMessaging::{GetWindowLongW, GWL_STYLE};
        const ES_MULTILINE: i32 = 4;
        let class = field.CurrentClassName().unwrap_or_default().to_string();
        if class.eq_ignore_ascii_case("edit") {
            if let Ok(window) = field.CurrentNativeWindowHandle() {
                if !window.is_invalid() {
                    return GetWindowLongW(window, GWL_STYLE) & ES_MULTILINE == 0;
                }
            }
        }
        let kind = field.CurrentControlType().unwrap_or(UIA_CONTROLTYPE_ID(0));
        kind != UIA_DocumentControlTypeId
            && field
                .CurrentBoundingRectangle()
                .is_ok_and(|bounds| (1..=44).contains(&(bounds.bottom - bounds.top)))
    }

    /// The numbers by which Windows tells this field from every other one, for
    /// as long as it is there.
    pub(super) unsafe fn name_of(field: &IUIAutomationElement) -> Option<String> {
        let numbers = field.GetRuntimeId().ok()?;
        let name = SafeArrayGetUBound(numbers, 1).and_then(|last| {
            (0..=last)
                .map(|at| {
                    let mut number = 0i32;
                    SafeArrayGetElement(numbers, &at, std::ptr::from_mut(&mut number).cast())?;
                    Ok(format!("{number}."))
                })
                .collect::<windows::core::Result<String>>()
        });
        let _ = SafeArrayDestroy(numbers);
        name.ok().filter(|name| !name.is_empty())
    }

    pub(super) unsafe fn whole_of(field: &IUIAutomationElement) -> Option<String> {
        if is_password(field) {
            return None;
        }
        let pattern = field
            .GetCurrentPatternAs::<IUIAutomationTextPattern>(UIA_TextPatternId)
            .ok()?;
        let text = text_of(&pattern.DocumentRange().ok()?, LONGEST_FIELD + 1)?;
        (text.chars().count() <= LONGEST_FIELD as usize).then_some(text)
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::system::{around_in, automation, name_of, whole_of, without_text};
    use super::CursorText;
    use std::sync::mpsc::channel;
    use std::sync::Mutex;
    use std::time::{Duration, Instant};
    use windows::core::{w, HSTRING};
    use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DestroyWindow, DispatchMessageW, PeekMessageW, SendMessageW, MSG,
        PM_REMOVE, WINDOW_EX_STYLE, WINDOW_STYLE,
    };

    const MULTILINE: u32 = 4;
    const PASSWORD: u32 = 0x20;
    const EM_SETSEL: u32 = 0x00B1;

    /// UI Automation fails now and then when several threads first ask at the
    /// same time. The app has one thread for it, so the tests take turns too.
    static TURN: Mutex<()> = Mutex::new(());

    /// Asks about a text field with this text and selection. It stays hidden,
    /// and this thread answers for it as the app it belongs to would.
    fn with_field<T: Send + 'static>(
        text: &str,
        style: u32,
        selected: (usize, isize),
        ask: impl FnOnce(&windows::Win32::UI::Accessibility::IUIAutomationElement) -> T + Send + 'static,
    ) -> T {
        let _turn = TURN.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        unsafe {
            let field = CreateWindowExW(
                WINDOW_EX_STYLE(0),
                w!("EDIT"),
                &HSTRING::from(text),
                WINDOW_STYLE(style),
                0,
                0,
                300,
                24,
                None,
                None,
                None,
                None,
            )
            .expect("a text field");
            SendMessageW(
                field,
                EM_SETSEL,
                Some(WPARAM(selected.0)),
                Some(LPARAM(selected.1)),
            );
            let handle = field.0 as isize;
            let (reply, answered) = channel();
            std::thread::spawn(move || {
                let automation = automation().expect("UI Automation");
                let element = automation
                    .ElementFromHandle(HWND(handle as *mut _))
                    .expect("the field");
                let _ = reply.send(ask(&element));
            });
            let until = Instant::now() + Duration::from_secs(20);
            loop {
                let mut message = MSG::default();
                while PeekMessageW(&mut message, None, 0, 0, PM_REMOVE).as_bool() {
                    DispatchMessageW(&message);
                }
                if let Ok(answer) = answered.recv_timeout(Duration::from_millis(5)) {
                    let _ = DestroyWindow(field);
                    return answer;
                }
                assert!(Instant::now() < until, "no answer from the field");
            }
        }
    }

    #[test]
    fn tells_what_is_before_and_after_the_cursor() {
        let text = with_field("Hello Ada, see you", MULTILINE, (10, 10), |field| unsafe {
            around_in(field)
        });
        assert_eq!(
            text,
            Some(CursorText {
                before: "Hello Ada,".into(),
                after: " see you".into(),
                ..CursorText::default()
            })
        );
    }

    #[test]
    fn tells_what_is_selected_and_that_a_field_has_one_line() {
        let text = with_field("Hello Ada", 0, (6, 9), |field| unsafe { around_in(field) })
            .expect("an answer");
        assert_eq!(
            (
                text.before.as_str(),
                text.selected.as_str(),
                text.after.as_str()
            ),
            ("Hello ", "Ada", "")
        );
        assert!(text.one_line);
    }

    #[test]
    fn tells_no_more_than_a_little_around_the_cursor() {
        let long = "é".repeat(2000);
        let text = with_field(&long, MULTILINE, (1000, 1000), |field| unsafe {
            around_in(field)
        })
        .expect("an answer");
        assert_eq!(
            (text.before.chars().count(), text.after.chars().count()),
            (200, 50)
        );
    }

    #[test]
    fn never_reads_a_password() {
        let (around, whole, asked) = with_field("secret", PASSWORD, (6, 6), |field| unsafe {
            (around_in(field), whole_of(field), without_text(field))
        });
        let named = CursorText {
            password: true,
            secret: true,
            ..CursorText::default()
        };
        assert_eq!(around.as_ref(), Some(&named));
        assert_eq!(asked, named);
        assert_eq!(whole, None);
    }

    #[test]
    fn reads_no_text_when_only_a_password_is_asked_for() {
        let asked = with_field("Hello Ada", 0, (6, 9), |field| unsafe {
            without_text(field)
        });
        assert_eq!(
            asked,
            CursorText {
                password: true,
                ..CursorText::default()
            }
        );
    }

    #[test]
    fn tells_one_field_from_another() {
        let names = || {
            with_field("same", 0, (0, 0), |field| unsafe {
                (name_of(field), name_of(field))
            })
        };
        let ((first, again), (other, _)) = (names(), names());
        assert!(first.is_some());
        assert_eq!(first, again);
        assert_ne!(first, other);
    }

    #[test]
    fn reads_a_whole_field_unless_it_is_long() {
        assert_eq!(
            with_field("one\r\ntwo", MULTILINE, (0, 0), |field| unsafe {
                whole_of(field)
            }),
            Some("one\ntwo".into())
        );
        assert_eq!(
            with_field(&"x".repeat(10_001), MULTILINE, (0, 0), |field| unsafe {
                whole_of(field)
            }),
            None
        );
    }
}
