//! The small window for notes, beside whatever the user works in.
//!
//! It is made when it is wanted for the first time, so nobody pays for it who
//! never opens it, and only hidden afterwards. It comes back where it was and
//! as large as it was. Its page is a small one of its own (`notes.html`); the
//! notes themselves are in `local_history::notes`, for both windows alike.

use crate::bubble::{self, places_windows, screen_of};
use crate::bubble_place::{Screen, Spot};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::{Mutex, PoisonError};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Runtime, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder, WindowEvent,
};

pub const LABEL: &str = "notes";
const MAIN: &str = "main";
/// With `window=`, it is not taken for the main page (see `page_watch`).
pub const PAGE: &str = "notes.html?window=notes";
const PLACE_FILE: &str = "notes-window.json";
/// Tells its page that the user opened it: it shows the note opened last, and
/// takes the keyboard.
const OPENED_EVENT: &str = "sonolect://notes-window/opened";
/// Tells the main window whether the user is in this one: what is dictated then
/// goes to its cursor.
const FOCUS_EVENT: &str = "sonolect://notes-window/focus";
const SMALLEST: (f64, f64) = (320.0, 300.0);
const LARGEST: (f64, f64) = (1600.0, 1600.0);
const GAP: f64 = 24.0;

/// How the user left the window.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(default)]
struct Saved {
    /// The upper left corner on all screens together, in physical pixels.
    at: Option<(i32, i32)>,
    /// In logical pixels: as large on a screen with another scale.
    width: f64,
    height: f64,
    /// Whether it stays above the other windows.
    pinned: bool,
}

impl Default for Saved {
    fn default() -> Self {
        Self {
            at: None,
            width: 420.0,
            height: 520.0,
            pinned: false,
        }
    }
}

impl Saved {
    /// What was saved, as far as it makes sense.
    fn read(saved: &str) -> Self {
        let saved: Self = serde_json::from_str(saved).unwrap_or_default();
        Self {
            width: saved.width.clamp(SMALLEST.0, LARGEST.0),
            height: saved.height.clamp(SMALLEST.1, LARGEST.1),
            ..saved
        }
    }
}

/// How much of a window is on this screen.
fn shared(screen: &Screen, spot: Spot) -> i64 {
    let along = |from: i32, size: u32, start: i32, room: u32| {
        let end = (i64::from(from) + i64::from(size)).min(i64::from(start) + i64::from(room));
        (end - i64::from(from.max(start))).max(0)
    };
    along(spot.x, spot.width, screen.x, screen.width)
        * along(spot.y, spot.height, screen.y, screen.height)
}

/// Where the window opens: where it was, and all of it on a screen that is
/// there now. Without one it had, on the right of `here`, the screen the user
/// is on.
fn place(saved: &Saved, screens: &[Screen], here: Screen) -> Spot {
    let on = |screen: &Screen, at: Option<(i32, i32)>| {
        let gap = (GAP * screen.scale).round() as i32;
        let (room_width, room_height) = (screen.width as i32, screen.height as i32);
        let width = ((saved.width * screen.scale).round() as i32).min(room_width);
        let height = ((saved.height * screen.scale).round() as i32).min(room_height);
        let (x, y) = at.unwrap_or((
            screen.x + room_width - width - gap,
            screen.y + (room_height - height) / 2,
        ));
        Spot {
            x: x.clamp(screen.x, screen.x + room_width - width),
            y: y.clamp(screen.y, screen.y + room_height - height),
            width: width as u32,
            height: height as u32,
        }
    };
    let before = saved.at.and_then(|at| {
        // Before it is known on which screen, by the scale of each.
        screens
            .iter()
            .map(|screen| {
                let spot = Spot {
                    x: at.0,
                    y: at.1,
                    width: (saved.width * screen.scale) as u32,
                    height: (saved.height * screen.scale) as u32,
                };
                (shared(screen, spot), screen)
            })
            .filter(|(shared, _)| *shared > 0)
            .max_by_key(|(shared, _)| *shared)
            .map(|(_, screen)| on(screen, Some(at)))
    });
    before.unwrap_or_else(|| on(&here, None))
}

fn place_file<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    Some(app.path().app_local_data_dir().ok()?.join(PLACE_FILE))
}

fn saved(app: &AppHandle) -> Saved {
    let saved = place_file(app).and_then(|file| fs::read_to_string(file).ok());
    Saved::read(&saved.unwrap_or_default())
}

/// For the next time. What cannot be saved is no reason to say so.
fn save(app: &AppHandle, saved: &Saved) {
    if let (Some(file), Ok(text)) = (place_file(app), serde_json::to_string(saved)) {
        let _ = fs::write(file, text);
    }
}

/// How the window is now.
fn as_it_is(app: &AppHandle, window: &WebviewWindow) -> Saved {
    let before = saved(app);
    // Win+Down does it all the same, and it says nothing about its place then.
    if window.is_minimized().unwrap_or(false) || window.is_maximized().unwrap_or(false) {
        return before;
    }
    let (Ok(size), Ok(scale)) = (window.inner_size(), window.scale_factor()) else {
        return before;
    };
    let at = window.outer_position().ok().filter(|_| places_windows());
    Saved {
        at: at.map(|at| (at.x, at.y)),
        width: (f64::from(size.width) / scale).round(),
        height: (f64::from(size.height) / scale).round(),
        ..before
    }
}

/// Where the user came from: there the focus goes back to.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Before {
    /// The main window, and how often another app had been in front by then
    /// (`target::others`).
    Main(u32),
    Other,
}

static BEFORE: Mutex<Before> = Mutex::new(Before::Other);

/// Whether the user goes back to the main window. Not once another app was in
/// front since, also the one from before.
fn goes_to_main(before: Before, others: u32) -> bool {
    before == Before::Main(others)
}

fn came_from(before: Before) {
    *BEFORE.lock().unwrap_or_else(PoisonError::into_inner) = before;
}

fn existing(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(LABEL)
}

fn is_in_front(window: &WebviewWindow) -> bool {
    window.is_visible().unwrap_or(false) && window.is_focused().unwrap_or(false)
}

fn make(app: &AppHandle, saved: &Saved) -> tauri::Result<WebviewWindow> {
    let window = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App(PAGE.into()))
        .title("Sonolect")
        .inner_size(saved.width, saved.height)
        .min_inner_size(SMALLEST.0, SMALLEST.1)
        .decorations(false)
        .shadow(true)
        .always_on_top(saved.pinned)
        .maximizable(false)
        .visible(false)
        // See `bubble::page_takes_keys`.
        .focused(cfg!(target_os = "linux"))
        .build()?;
    let (app, asked) = (app.clone(), window.clone());
    window.on_window_event(move |event| match event {
        // Alt+F4 closes it as its cross does: it stays for the next time.
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            let _ = hide(&app, &asked);
        }
        WindowEvent::Focused(is_in_front) => {
            // Only Windows says which app was in front since then. Elsewhere,
            // who left this window does not come from the main one any more.
            if !is_in_front && !cfg!(target_os = "windows") {
                came_from(Before::Other);
            }
            let _ = app.emit_to(MAIN, FOCUS_EVENT, *is_in_front);
        }
        _ => {}
    });
    // Into the main window and back here with a click. Elsewhere, nothing would
    // tell that an app was in front in between.
    #[cfg(target_os = "windows")]
    if let Some(main) = window.app_handle().get_webview_window(MAIN) {
        main.on_window_event(|event| {
            if matches!(event, WindowEvent::Focused(true)) {
                came_from(Before::Main(crate::target::others()));
            }
        });
    }
    Ok(window)
}

/// Where it was, unless the system places windows itself.
fn put(app: &AppHandle, window: &WebviewWindow, saved: &Saved) {
    if !places_windows() {
        return;
    }
    let screens: Vec<Screen> = app
        .available_monitors()
        .unwrap_or_default()
        .iter()
        .map(screen_of)
        .collect();
    let Some(here) = bubble::target_monitor(app).map(|monitor| screen_of(&monitor)) else {
        return;
    };
    let spot = place(saved, &screens, here);
    let (at, size) = (
        PhysicalPosition::new(spot.x, spot.y),
        PhysicalSize::new(spot.width, spot.height),
    );
    // On a screen with another scale, the window also changes its own size
    // when it arrives. The second time, it is there already.
    for _ in 0..2 {
        let _ = window.set_position(at);
        let _ = window.set_size(size);
        if window.inner_size().is_ok_and(|now| now == size) {
            break;
        }
    }
}

/// What is there already, or else a new one. Two who ask for the first time at
/// once, the shortcut and the tray, get the same: a second window with this
/// name would be one that nobody can close any more.
fn one_only<T, E>(
    making: &Mutex<()>,
    find: impl Fn() -> Option<T>,
    make: impl FnOnce() -> Result<T, E>,
) -> Result<T, E> {
    let _making = making.lock().unwrap_or_else(PoisonError::into_inner);
    find().map_or_else(make, Ok)
}

/// Only taken by commands, which do not run on the main thread: that one has
/// to be free while a window is made.
static MAKING: Mutex<()> = Mutex::new(());

fn show(app: &AppHandle) -> Result<(), String> {
    const NO_WINDOW: &str = "The window for notes could not be opened.";
    let from_main = app
        .get_webview_window(MAIN)
        .is_some_and(|main| is_in_front(&main));
    let saved = saved(app);
    let window =
        one_only(&MAKING, || existing(app), || make(app, &saved)).map_err(|_| NO_WINDOW)?;
    if !is_in_front(&window) {
        came_from(if from_main {
            Before::Main(crate::target::others())
        } else {
            Before::Other
        });
    }
    if window.is_minimized().unwrap_or(false) {
        window.unminimize().map_err(|_| NO_WINDOW)?;
    }
    let opens = !window.is_visible().unwrap_or(false);
    if opens {
        put(app, &window, &saved);
        bubble::show_as_private(&window, bubble::Keyboard::Comes)?;
        // Some window managers drop the flag while the window is hidden.
        let _ = window.set_always_on_top(saved.pinned);
    }
    window.set_focus().map_err(|_| NO_WINDOW)?;
    bubble::page_takes_keys(&window);
    // A page that is made only now asks what is open by itself.
    let _ = app.emit_to(LABEL, OPENED_EVENT, opens);
    Ok(())
}

fn hide(app: &AppHandle, window: &WebviewWindow) -> Result<(), String> {
    if window.is_visible().unwrap_or(false) {
        save(app, &as_it_is(app, window));
    }
    if is_in_front(window) {
        // Before it is hidden: only the window in front may say which comes
        // next. Windows would take another one of Sonolect.
        let before = *BEFORE.lock().unwrap_or_else(PoisonError::into_inner);
        // It may have been closed to the tray meanwhile.
        let main = app
            .get_webview_window(MAIN)
            .filter(|main| {
                main.is_visible().unwrap_or(false) && !main.is_minimized().unwrap_or(false)
            })
            .filter(|_| goes_to_main(before, crate::target::others()));
        if let Some(main) = main {
            let _ = main.set_focus();
        } else if let Some(other) = crate::target::last_other() {
            crate::target::give_back(other);
        }
    }
    window.hide().map_err(|e| e.to_string())
}

/// Opens the window, or brings it to the front, with the keyboard.
///
/// Async, because a window made in a command that blocks the main thread
/// would never come (on Windows).
#[tauri::command]
pub async fn notes_window_show(app: AppHandle) -> Result<(), String> {
    show(&app)
}

/// The shortcut: away with it if the user is in it, and otherwise here.
#[tauri::command]
pub async fn notes_window_toggle(app: AppHandle) -> Result<(), String> {
    match existing(&app).filter(is_in_front) {
        Some(window) => hide(&app, &window),
        None => show(&app),
    }
}

#[tauri::command]
pub async fn notes_window_hide(app: AppHandle) -> Result<(), String> {
    existing(&app).map_or(Ok(()), |window| hide(&app, &window))
}

/// Whether the user is in it, for a main page that is only loaded now.
#[tauri::command]
pub async fn notes_window_in_front(app: AppHandle) -> bool {
    existing(&app).is_some_and(|window| is_in_front(&window))
}

/// Keeps it above the other windows, or lets them cover it. Answers how it is.
#[tauri::command]
pub async fn notes_window_pin(app: AppHandle, on: Option<bool>) -> Result<bool, String> {
    let saved_before = saved(&app);
    let Some(pinned) = on else {
        return Ok(saved_before.pinned);
    };
    if let Some(window) = existing(&app) {
        window
            .set_always_on_top(pinned)
            .map_err(|e| e.to_string())?;
    }
    save(
        &app,
        &Saved {
            pinned,
            ..saved_before
        },
    );
    Ok(pinned)
}

/// Forgets its place, with everything else the user deletes.
#[tauri::command]
pub async fn notes_window_forget(app: AppHandle) -> Result<(), String> {
    let Some(file) = place_file(&app) else {
        return Ok(());
    };
    match fs::remove_file(file) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.to_string()),
        _ => Ok(()),
    }
}

/// How it is at the end of the app, for the next start.
pub fn before_exit(app: &AppHandle) {
    if let Some(window) = existing(app).filter(|window| window.is_visible().unwrap_or(false)) {
        save(app, &as_it_is(app, &window));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const LEFT: Screen = Screen {
        x: 0,
        y: 0,
        width: 1920,
        height: 1040,
        scale: 1.0,
    };
    const RIGHT: Screen = Screen {
        x: 1920,
        y: -200,
        width: 2560,
        height: 1400,
        scale: 1.5,
    };

    fn at(x: i32, y: i32) -> Saved {
        Saved {
            at: Some((x, y)),
            ..Saved::default()
        }
    }

    fn is_inside(screen: &Screen, spot: Spot) -> bool {
        spot.x >= screen.x
            && spot.y >= screen.y
            && spot.x + spot.width as i32 <= screen.x + screen.width as i32
            && spot.y + spot.height as i32 <= screen.y + screen.height as i32
    }

    #[test]
    fn comes_back_where_it_was() {
        let spot = place(&at(300, 120), &[LEFT, RIGHT], RIGHT);
        assert_eq!(
            (spot.x, spot.y, spot.width, spot.height),
            (300, 120, 420, 520)
        );
        // On the other screen it has the same size for the eye.
        let spot = place(&at(2100, 100), &[LEFT, RIGHT], LEFT);
        assert_eq!(
            (spot.x, spot.y, spot.width, spot.height),
            (2100, 100, 630, 780)
        );
    }

    #[test]
    fn opens_on_the_screen_of_the_user_when_its_own_is_gone() {
        let gone = at(2600, 300);
        let spot = place(&gone, &[LEFT], LEFT);
        assert!(is_inside(&LEFT, spot), "{spot:?}");
        assert_eq!((spot.x, spot.y), (1920 - 420 - 24, 260));
        // As at the very first time.
        assert_eq!(place(&Saved::default(), &[LEFT, RIGHT], LEFT), spot);
        // Nothing is known about the screens: still somewhere to be seen.
        assert!(is_inside(&LEFT, place(&gone, &[], LEFT)));
    }

    #[test]
    fn is_all_on_the_screen_whatever_was_saved() {
        let small = Screen {
            width: 400,
            height: 300,
            ..LEFT
        };
        let huge = Saved {
            width: 1600.0,
            height: 1600.0,
            ..at(-50, 900)
        };
        for screen in [LEFT, RIGHT, small] {
            for saved in [huge, at(screen.x - 30, screen.y + 5), Saved::default()] {
                let spot = place(&saved, &[screen], screen);
                assert!(is_inside(&screen, spot), "{saved:?} {spot:?}");
            }
        }
        // Between two screens, it goes to the one that has more of it.
        let spot = place(&at(1800, 100), &[LEFT, RIGHT], LEFT);
        assert!(is_inside(&RIGHT, spot), "{spot:?}");
    }

    #[test]
    fn remembers_what_makes_sense() {
        assert_eq!(Saved::read(""), Saved::default());
        assert_eq!(Saved::read("{\"width\":\"a\"}"), Saved::default());
        let saved = Saved {
            width: 600.0,
            pinned: true,
            ..at(-40, 7)
        };
        assert_eq!(Saved::read(&serde_json::to_string(&saved).unwrap()), saved);
        let odd = Saved::read("{\"width\":2.0,\"height\":99999.0,\"new\":1}");
        assert_eq!((odd.width, odd.height), (SMALLEST.0, LARGEST.1));
    }

    #[test]
    fn two_who_open_it_at_once_get_the_same_window() {
        let (making, there) = (Mutex::new(()), Mutex::new(None));
        let made = std::sync::atomic::AtomicUsize::new(0);
        let open = || {
            one_only(
                &making,
                || *there.lock().unwrap(),
                || {
                    // As long as a window takes to come.
                    std::thread::sleep(std::time::Duration::from_millis(30));
                    let number = made.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                    *there.lock().unwrap() = Some(number);
                    Ok::<_, ()>(number)
                },
            )
        };
        std::thread::scope(|scope| {
            let asked: Vec<_> = (0..4).map(|_| scope.spawn(open)).collect();
            for one in asked {
                assert_eq!(one.join().unwrap(), Ok(0));
            }
        });
        // One that could not be made is made the next time.
        assert_eq!(one_only(&making, || None, || Err::<u8, _>(1)), Err(1));
        assert_eq!(one_only(&making, || None, || Ok::<_, u8>(2)), Ok(2));
    }

    #[test]
    fn gives_the_focus_back_to_where_the_user_came_from() {
        assert!(!goes_to_main(Before::Other, 3));
        assert!(goes_to_main(Before::Main(3), 3));
        // From the main window here, then to an app, and back here: also when
        // it is the app from before the main window.
        assert!(!goes_to_main(Before::Main(3), 4));
    }
}
