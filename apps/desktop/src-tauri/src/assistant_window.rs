//! The small window with the answers of the assistant.
//!
//! It is made when it is needed for the first time, and only hidden
//! afterwards. It opens beside the dictation bubble, in the size the user gave
//! it last. The main window does the work and tells it what to show
//! (`src/assistantBridge.ts`), as with the bubble.

use crate::bubble::{self, Frame};
use crate::bubble_place::{spot, Edge, Place, Screen, Spot};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{
    AppHandle, Emitter, Manager, Runtime, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
};

pub const LABEL: &str = "assistant";
const SIZE_FILE: &str = "assistant-window.json";
/// The page of this window sends the same when its cross is pressed.
const ACTION_EVENT: &str = "sonolect://assistant/action";
const SMALLEST: (f64, f64) = (340.0, 300.0);
const LARGEST: (f64, f64) = (1200.0, 1200.0);
/// The bubble with a line of text under it: the window leaves it free.
const BUBBLE: (f64, f64) = (300.0, 92.0);
const GAP: f64 = 10.0;

/// In logical pixels.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
struct Size {
    width: f64,
    height: f64,
}

impl Default for Size {
    fn default() -> Self {
        Self {
            width: 440.0,
            height: 500.0,
        }
    }
}

impl Size {
    /// What was saved, as far as it makes sense.
    fn read(saved: &str) -> Self {
        let size: Self = serde_json::from_str(saved).unwrap_or_default();
        Self {
            width: size.width.clamp(SMALLEST.0, LARGEST.0),
            height: size.height.clamp(SMALLEST.1, LARGEST.1),
        }
    }
}

/// Next to the bubble, towards the middle of the screen, and all of it on the
/// screen: on a small one it gets smaller.
fn beside(screen: &Screen, place: Place, size: Size) -> Spot {
    let bubble = spot(screen, place, BUBBLE.0, BUBBLE.1);
    let gap = (GAP * screen.scale).round() as i32;
    let (screen_width, screen_height) = (screen.width as i32, screen.height as i32);
    let (bubble_width, bubble_height) = (bubble.width as i32, bubble.height as i32);
    let beside_it = matches!(place.edge, Edge::Left | Edge::Right);
    let room = (
        screen_width - 2 * gap - if beside_it { bubble_width + gap } else { 0 },
        screen_height - 2 * gap - if beside_it { 0 } else { bubble_height + gap },
    );
    let width = ((size.width * screen.scale).round() as i32).min(room.0.max(1));
    let height = ((size.height * screen.scale).round() as i32).min(room.1.max(1));
    let (x, y) = match place.edge {
        Edge::Bottom => (
            bubble.x + (bubble_width - width) / 2,
            bubble.y - gap - height,
        ),
        Edge::Top => (
            bubble.x + (bubble_width - width) / 2,
            bubble.y + bubble_height + gap,
        ),
        Edge::Left => (
            bubble.x + bubble_width + gap,
            bubble.y + (bubble_height - height) / 2,
        ),
        Edge::Right => (
            bubble.x - gap - width,
            bubble.y + (bubble_height - height) / 2,
        ),
    };
    let inside = |wanted: i32, from: i32, room: i32, size: i32| {
        let least = from + gap;
        wanted.clamp(least, (from + room - size - gap).max(least))
    };
    Spot {
        x: inside(x, screen.x, screen_width, width),
        y: inside(y, screen.y, screen_height, height),
        width: width as u32,
        height: height as u32,
    }
}

fn size_file<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    Some(app.path().app_local_data_dir().ok()?.join(SIZE_FILE))
}

/// The size the user gave it last.
fn saved_size(app: &AppHandle) -> Size {
    let saved = size_file(app).and_then(|file| fs::read_to_string(file).ok());
    Size::read(&saved.unwrap_or_default())
}

/// For the next time. A size that cannot be saved is no reason to say so.
fn save_size(app: &AppHandle, window: &WebviewWindow) {
    let spot = Frame::of(window).ok().and_then(|frame| frame.spot());
    let known = spot.zip(window.scale_factor().ok()).zip(size_file(app));
    if let Some(((spot, scale), file)) = known {
        let size = Size {
            width: (f64::from(spot.width) / scale).round(),
            height: (f64::from(spot.height) / scale).round(),
        };
        let _ = serde_json::to_string(&size).map(|text| fs::write(file, text));
    }
}

fn existing(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(LABEL)
}

fn make(app: &AppHandle, size: Size) -> tauri::Result<WebviewWindow> {
    let page = WebviewUrl::App("index.html?window=assistant".into());
    let window = WebviewWindowBuilder::new(app, LABEL, page)
        .title("Sonolect")
        .inner_size(size.width, size.height)
        .min_inner_size(SMALLEST.0, SMALLEST.1)
        .decorations(false)
        .shadow(true)
        .always_on_top(true)
        // Not in the taskbar, it could not be brought back from there.
        .minimizable(false)
        .skip_taskbar(true)
        .visible(false)
        // See `bubble::page_takes_keys`.
        .focused(cfg!(target_os = "linux"))
        .build()?;
    let (app, asked) = (app.clone(), window.clone());
    window.on_window_event(move |event| {
        // Alt+F4 closes it as its cross does: the window stays for the next
        // question, and the model stops.
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            save_size(&app, &asked);
            let _ = asked.hide();
            let _ = app.emit_to("main", ACTION_EVENT, serde_json::json!({ "do": "close" }));
        }
    });
    Ok(window)
}

/// Shows the window, with the keyboard if `focus`. One that is there already
/// stays where the user moved it.
///
/// Async, because a window made in a command that blocks the main thread
/// would never come (on Windows).
#[tauri::command]
pub async fn assistant_show(app: AppHandle, focus: bool) -> Result<(), String> {
    const NO_WINDOW: &str = "The window of the assistant could not be opened.";
    let window = match existing(&app) {
        Some(window) => window,
        None => make(&app, saved_size(&app)).map_err(|_| NO_WINDOW)?,
    };
    // Win+Down does it all the same. Such a window counts as visible.
    if window.is_minimized().unwrap_or(false) {
        window.unminimize().map_err(|_| NO_WINDOW)?;
    }
    if !window.is_visible().unwrap_or(false) {
        if let Some((screen, place)) = bubble::whereabouts(&app) {
            // At another place, it is still a window with an answer.
            let _ = Frame::of(&window)?.put(beside(&screen, place, saved_size(&app)));
        }
        let keyboard = if focus {
            bubble::Keyboard::Comes
        } else {
            bubble::Keyboard::Stays
        };
        bubble::show_as_private(&window, keyboard)?;
    }
    if focus {
        window.set_focus().map_err(|_| NO_WINDOW)?;
        bubble::page_takes_keys(&window);
    }
    Ok(())
}

#[tauri::command]
pub async fn assistant_hide(app: AppHandle) -> Result<(), String> {
    let Some(window) = existing(&app) else {
        return Ok(());
    };
    if window.is_visible().unwrap_or(false) {
        save_size(&app, &window);
    }
    window.hide().map_err(|e| e.to_string())
}

/// Whether the user is in that window: a question asked there goes on with
/// the conversation.
#[tauri::command]
pub async fn assistant_in_front(app: AppHandle) -> bool {
    existing(&app).is_some_and(|window| {
        window.is_visible().unwrap_or(false) && window.is_focused().unwrap_or(false)
    })
}

/// Forgets the size, with everything else the user deletes.
#[tauri::command]
pub async fn assistant_forget(app: AppHandle) -> Result<(), String> {
    let Some(file) = size_file(&app) else {
        return Ok(());
    };
    match fs::remove_file(file) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.to_string()),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCREEN: Screen = Screen {
        x: 0,
        y: 0,
        width: 1920,
        height: 1040,
        scale: 1.0,
    };

    fn covers(one: Spot, other: Spot) -> bool {
        one.x < other.x + other.width as i32
            && other.x < one.x + one.width as i32
            && one.y < other.y + other.height as i32
            && other.y < one.y + one.height as i32
    }

    fn is_inside(screen: &Screen, spot: Spot) -> bool {
        spot.x >= screen.x
            && spot.y >= screen.y
            && spot.x + spot.width as i32 <= screen.x + screen.width as i32
            && spot.y + spot.height as i32 <= screen.y + screen.height as i32
    }

    #[test]
    fn opens_beside_the_bubble_wherever_it_sits() {
        let left_of_the_main_one = Screen {
            x: -2560,
            y: 200,
            width: 2560,
            height: 1400,
            scale: 1.5,
        };
        let small = Screen {
            width: 1024,
            height: 560,
            ..SCREEN
        };
        for screen in [SCREEN, left_of_the_main_one, small] {
            for edge in [Edge::Bottom, Edge::Top, Edge::Left, Edge::Right] {
                for along in [0.0, 0.3, 0.5, 1.0] {
                    let place = Place { edge, along };
                    let window = beside(&screen, place, Size::default());
                    let bubble = spot(&screen, place, BUBBLE.0, BUBBLE.1);
                    assert!(!covers(window, bubble), "{edge:?} {along} {window:?}");
                    assert!(is_inside(&screen, window), "{edge:?} {along} {window:?}");
                }
            }
        }
        let middle = beside(&SCREEN, Place::middle_of(Edge::Bottom), Size::default());
        assert_eq!((middle.width, middle.height), (440, 500));
        assert_eq!(middle.x + 220, 960, "above the middle of the bubble");
    }

    #[test]
    fn is_no_larger_than_the_room_there_is() {
        let huge = Size {
            width: 1200.0,
            height: 1200.0,
        };
        let window = beside(&SCREEN, Place::middle_of(Edge::Bottom), huge);
        assert!(is_inside(&SCREEN, window) && window.height < 1040 - 92);
    }

    #[test]
    fn remembers_a_size_that_makes_sense() {
        assert_eq!(Size::read(""), Size::default());
        assert_eq!(Size::read("{\"width\":\"a\"}"), Size::default());
        let size = Size {
            width: 600.0,
            height: 700.0,
        };
        assert_eq!(Size::read(&serde_json::to_string(&size).unwrap()), size);
        assert_eq!(
            Size::read("{\"width\":2.0,\"height\":99999.0}"),
            Size {
                width: SMALLEST.0,
                height: LARGEST.1
            }
        );
    }
}
