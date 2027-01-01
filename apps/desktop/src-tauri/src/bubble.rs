//! Floating dictation bubble: the always-on-top "recorder" window.
//!
//! The window is declared in tauri.conf.json as hidden, undecorated,
//! transparent and non-focusable, and shown so that it never takes keyboard
//! focus away from where the user is dictating: another app, or a window of
//! Sonolect (`inactive`). These commands size it and
//! put it on an edge of the screen with the window in front or, if the user
//! wants that, with the mouse pointer: where he dragged it on that screen
//! (`bubble_place.rs`), or else bottom-centre.
//!
//! The page tells when a drag starts and ends. In between, a thread keeps the
//! window under the pointer: the move that Windows offers does not show a
//! window without focus until it is let go.

use crate::bubble_place::{
    held, nearest, on_the_way, spot, under, Edge, Follows, Place, Places, Screen, Spot,
};
use crate::tray::TrayItem;
use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};
use tauri::menu::{ContextMenu, Menu};
use tauri::plugin::TauriPlugin;
use tauri::{AppHandle, Manager, Monitor, RunEvent, Runtime, WebviewWindow, WindowEvent, Wry};

pub const BUBBLE_LABEL: &str = "recorder";
const MAIN_LABEL: &str = "main";
const PLACES_FILE: &str = "bubble-place.json";
/// About the time between two pictures of a fast screen.
const STEP: Duration = Duration::from_millis(7);
const GLIDE: Duration = Duration::from_millis(170);
/// The page always says when a drag is over. Should it crash, this ends it.
const LONGEST_DRAG: Duration = Duration::from_secs(120);

struct Bubble {
    /// In logical pixels, as the page asked for it last.
    size: (f64, f64),
    places: Places,
}

static BUBBLE: Mutex<Bubble> = Mutex::new(Bubble {
    size: (132.0, 40.0),
    places: Places {
        follows: Follows::Window,
        edge: Edge::Bottom,
        screens: std::collections::BTreeMap::new(),
    },
});
static DRAGGED: AtomicBool = AtomicBool::new(false);
/// Who moves the bubble takes the next number. A thread that finds another
/// number than its own stops.
static TURN: AtomicU64 = AtomicU64::new(0);

fn bubble() -> MutexGuard<'static, Bubble> {
    BUBBLE.lock().unwrap_or_else(PoisonError::into_inner)
}

fn next_turn() -> u64 {
    TURN.fetch_add(1, Ordering::SeqCst) + 1
}

fn is_turn(turn: u64) -> bool {
    TURN.load(Ordering::SeqCst) == turn
}

fn bubble_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    app.get_webview_window(BUBBLE_LABEL)
        .ok_or_else(|| "The dictation bubble window is missing".to_owned())
}

/// Wayland places windows itself, and says nothing about where they are.
pub(crate) fn places_windows() -> bool {
    let set = |name| std::env::var_os(name).is_some_and(|value| !value.is_empty());
    let through_x11 = std::env::var("GDK_BACKEND").is_ok_and(|used| used.starts_with("x11"));
    !cfg!(target_os = "linux") || !set("WAYLAND_DISPLAY") || through_x11
}

/// The screen the bubble comes up on. Without a window to go by, such as with
/// the desktop in front, the pointer says where the user is.
pub(crate) fn target_monitor(app: &AppHandle) -> Option<Monitor> {
    let by_window = bubble().places.follows == Follows::Window;
    by_window
        .then(crate::target::screen_in_front)
        .flatten()
        .and_then(|(x, y)| app.monitor_from_point(x, y).ok().flatten())
        .or_else(|| pointer_monitor(app))
}

fn pointer_monitor(app: &AppHandle) -> Option<Monitor> {
    app.cursor_position()
        .ok()
        .and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten())
}

fn name_of(monitor: &Monitor) -> String {
    monitor.name().cloned().unwrap_or_default()
}

pub(crate) fn screen_of(monitor: &Monitor) -> Screen {
    let area = monitor.work_area();
    Screen {
        x: area.position.x,
        y: area.position.y,
        width: area.size.width,
        height: area.size.height,
        scale: monitor.scale_factor(),
    }
}

/// The screen the bubble is on, or would come to, and its place there. None
/// where windows cannot be placed.
pub(crate) fn whereabouts(app: &AppHandle) -> Option<(Screen, Place)> {
    if !places_windows() {
        return None;
    }
    let monitor = bubble_window(app)
        .ok()
        .filter(|window| window.is_visible().unwrap_or(false))
        .and_then(|window| window.current_monitor().ok().flatten())
        .or_else(|| target_monitor(app))?;
    let place = bubble().places.on(&name_of(&monitor));
    Some((screen_of(&monitor), place))
}

fn places_file<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    let folder = app.path().app_local_data_dir().ok()?;
    Some(folder.join(PLACES_FILE))
}

/// For the next start.
fn save(app: &AppHandle, places: &Places) -> Result<(), String> {
    let written = serde_json::to_vec(places)
        .map_err(std::io::Error::other)
        .and_then(|text| match places_file(app) {
            Some(file) => fs::write(file, text),
            None => Err(std::io::ErrorKind::NotFound.into()),
        });
    written.map_err(|e| {
        let error = format!("Cannot save the place of the bubble: {e}");
        crate::diagnostics::line("problem").error(&error).write();
        error
    })
}

/// The window itself, for a thread that moves it. Asking for it each time
/// would wait for the main thread each time.
#[cfg(target_os = "windows")]
#[derive(Clone, Copy)]
pub(crate) struct Frame(isize);

#[cfg(not(target_os = "windows"))]
pub(crate) struct Frame(WebviewWindow);

#[cfg(target_os = "windows")]
impl Frame {
    pub(crate) fn of(window: &WebviewWindow) -> Result<Self, String> {
        let handle = window.hwnd().map_err(|e| e.to_string())?;
        Ok(Self(handle.0 as isize))
    }

    pub(crate) fn spot(&self) -> Option<Spot> {
        use windows_sys::Win32::Foundation::RECT;
        use windows_sys::Win32::UI::WindowsAndMessaging::GetWindowRect;
        let mut now = RECT::default();
        // SAFETY: accepts any window and only writes into `now`.
        (unsafe { GetWindowRect(self.0 as _, &mut now) } != 0).then_some(Spot {
            x: now.left,
            y: now.top,
            width: (now.right - now.left).max(0) as u32,
            height: (now.bottom - now.top).max(0) as u32,
        })
    }

    /// The bubble grows and moves in one step, so nobody sees it at its old
    /// place with its new size.
    pub(crate) fn put(&self, spot: Spot) -> Result<(), String> {
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            SetWindowPos, HWND_TOPMOST, SWP_NOACTIVATE,
        };
        // On a screen with another scale, the window also changes its own
        // size when it arrives. The second time, it is there already.
        for _ in 0..2 {
            // SAFETY: accepts any window and says when there is none.
            let done = unsafe {
                SetWindowPos(
                    self.0 as _,
                    HWND_TOPMOST,
                    spot.x,
                    spot.y,
                    spot.width as i32,
                    spot.height as i32,
                    SWP_NOACTIVATE,
                )
            };
            if done == 0 {
                return Err("Windows did not move the bubble.".to_owned());
            }
            if self.spot() == Some(spot) {
                break;
            }
        }
        Ok(())
    }

    /// Only another position, for a window that is under way. Does not wait.
    fn move_to(&self, (x, y): (i32, i32)) {
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            SetWindowPos, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOSIZE, SWP_NOZORDER,
        };
        const FLAGS: u32 = SWP_ASYNCWINDOWPOS | SWP_NOACTIVATE | SWP_NOSIZE | SWP_NOZORDER;
        // SAFETY: accepts any window and says when there is none.
        unsafe { SetWindowPos(self.0 as _, std::ptr::null_mut(), x, y, 0, 0, FLAGS) };
    }
}

#[cfg(not(target_os = "windows"))]
impl Frame {
    pub(crate) fn of(window: &WebviewWindow) -> Result<Self, String> {
        Ok(Self(window.clone()))
    }

    pub(crate) fn spot(&self) -> Option<Spot> {
        let (at, size) = (self.0.outer_position().ok()?, self.0.outer_size().ok()?);
        Some(Spot {
            x: at.x,
            y: at.y,
            width: size.width,
            height: size.height,
        })
    }

    pub(crate) fn put(&self, spot: Spot) -> Result<(), String> {
        self.0
            .set_size(tauri::PhysicalSize::new(spot.width, spot.height))
            .and_then(|()| {
                self.0
                    .set_position(tauri::PhysicalPosition::new(spot.x, spot.y))
            })
            .map_err(|e| e.to_string())
    }

    fn move_to(&self, (x, y): (i32, i32)) {
        let _ = self.0.set_position(tauri::PhysicalPosition::new(x, y));
    }
}

/// Where the pointer is. On Windows without waiting for the main thread.
#[cfg(target_os = "windows")]
fn pointer(_app: &AppHandle) -> Option<(i32, i32)> {
    use windows_sys::Win32::Foundation::POINT;
    use windows_sys::Win32::UI::WindowsAndMessaging::GetCursorPos;
    let mut at = POINT::default();
    // SAFETY: only writes into `at`.
    (unsafe { GetCursorPos(&mut at) } != 0).then_some((at.x, at.y))
}

#[cfg(not(target_os = "windows"))]
fn pointer(app: &AppHandle) -> Option<(i32, i32)> {
    let at = app.cursor_position().ok()?;
    Some((at.x.round() as i32, at.y.round() as i32))
}

/// Shows the bubble in this size, or changes it. Returns the edge it is on:
/// the page draws the pill on that side of its window.
#[tauri::command]
pub fn bubble_show(app: AppHandle, width: f64, height: f64) -> Result<Edge, String> {
    let window = bubble_window(&app)?;
    let size = (width.clamp(40.0, 480.0), height.clamp(24.0, 240.0));
    let before = std::mem::replace(&mut bubble().size, size);
    let visible = window.is_visible().unwrap_or(false);
    let resized = || {
        window
            .set_size(tauri::LogicalSize::new(size.0, size.1))
            .map_err(|e| e.to_string())
    };
    let edge = if DRAGGED.load(Ordering::SeqCst) {
        // It is placed when it is let go.
        resized()?;
        edge_now()
    } else {
        // In the middle of a dictation, it stays on its screen.
        let goes_on = visible && before.1 > 40.0 && size.1 > 40.0;
        let monitor = goes_on
            .then(|| window.current_monitor().ok().flatten())
            .flatten()
            .or_else(|| target_monitor(&app));
        match monitor {
            Some(monitor) => {
                let place = bubble().places.on(&name_of(&monitor));
                next_turn();
                let spot = spot(&screen_of(&monitor), place, size.0, size.1);
                Frame::of(&window)?.put(spot)?;
                shown_on(place.edge)
            }
            // At least all of it can be seen.
            None => {
                resized()?;
                edge_now()
            }
        }
    };
    if !visible {
        show_as_private(&window, Keyboard::Stays)?;
    }
    // Some window managers drop the flag while the window is hidden.
    let _ = window.set_always_on_top(true);
    Ok(edge)
}

/// What becomes of the keyboard when a window of Sonolect is shown.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum Keyboard {
    /// The window gets it.
    Comes,
    /// It stays where the user is writing.
    Stays,
}

/// Shows a window that was hidden, out of screen sharing if the user wants
/// the bubble there.
pub(crate) fn show_as_private(window: &WebviewWindow, keyboard: Keyboard) -> Result<(), String> {
    // Before anybody can see it, and again after: some versions of Windows
    // forget it while the window is hidden. No window at all is better than
    // one that everybody in the meeting sees.
    let private = HIDDEN_FROM_SHARING.load(Ordering::Relaxed);
    let done = hide_from_sharing(window, private);
    if private {
        done?;
    }
    match keyboard {
        Keyboard::Comes => window.show().map_err(|e| e.to_string())?,
        Keyboard::Stays => show_beside(window)?,
    }
    if private {
        hide_from_sharing(window, true).inspect_err(|_| {
            let _ = window.hide();
        })?;
    }
    Ok(())
}

/// Shows a window while the user goes on writing in another one of Sonolect.
#[cfg(target_os = "windows")]
fn show_beside(window: &WebviewWindow) -> Result<(), String> {
    let (tell, told) = std::sync::mpsc::channel();
    let shown = window.clone();
    // Where its window lives. From there, this runs at once.
    window
        .run_on_main_thread(move || {
            let done = shown
                .hwnd()
                .and_then(|handle| inactive(handle.0 as isize, || shown.show()));
            let _ = tell.send(done);
        })
        .map_err(|e| e.to_string())?;
    told.recv()
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[cfg(not(target_os = "windows"))]
fn show_beside(window: &WebviewWindow) -> Result<(), String> {
    window.show().map_err(|e| e.to_string())
}

/// Runs `show`, in which this window of the same thread does not become the
/// active one.
///
/// Windows makes a window active when it is shown, also one that a click does
/// not activate. It keeps the keyboard with another app, but not with another
/// window of the same one: whoever spoke into a note went on typing into the
/// bubble. Tauri has no way to show a window without that.
#[cfg(target_os = "windows")]
fn inactive<T>(window: isize, show: impl FnOnce() -> T) -> T {
    use std::sync::atomic::AtomicIsize;
    use windows_sys::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::System::Threading::GetCurrentThreadId;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, SetWindowsHookExW, UnhookWindowsHookEx, HCBT_ACTIVATE, WH_CBT,
    };
    static SHOWN: AtomicIsize = AtomicIsize::new(0);
    unsafe extern "system" fn asked(code: i32, window: WPARAM, more: LPARAM) -> LRESULT {
        if code == HCBT_ACTIVATE as i32 && window as isize == SHOWN.load(Ordering::Relaxed) {
            return 1;
        }
        // SAFETY: hands on what Windows gave, the first argument is not used.
        unsafe { CallNextHookEx(std::ptr::null_mut(), code, window, more) }
    }
    SHOWN.store(window, Ordering::Relaxed);
    // SAFETY: only for this thread, and `asked` lives as long as the program.
    let hook = unsafe {
        SetWindowsHookExW(
            WH_CBT,
            Some(asked),
            std::ptr::null_mut(),
            GetCurrentThreadId(),
        )
    };
    let done = show();
    if !hook.is_null() {
        // SAFETY: set above, and removed only here.
        unsafe { UnhookWindowsHookEx(hook) };
    }
    done
}

static EDGE: Mutex<Edge> = Mutex::new(Edge::Bottom);

fn edge_now() -> Edge {
    *EDGE.lock().unwrap_or_else(PoisonError::into_inner)
}

fn shown_on(edge: Edge) -> Edge {
    *EDGE.lock().unwrap_or_else(PoisonError::into_inner) = edge;
    edge
}

/// The user drags the bubble: it follows the pointer until `bubble_drop`.
#[tauri::command]
pub fn bubble_drag(app: AppHandle) -> Result<(), String> {
    let frame = Frame::of(&bubble_window(&app)?)?;
    let Some((from, at)) = pointer(&app).zip(frame.spot()) else {
        return Ok(());
    };
    if !places_windows() || DRAGGED.swap(true, Ordering::SeqCst) {
        return Ok(());
    }
    let part = held(from, at);
    let turn = next_turn();
    std::thread::spawn(move || {
        let since = Instant::now();
        let mut last = (at.x, at.y);
        while is_turn(turn) && since.elapsed() < LONGEST_DRAG {
            if let Some((now, window_now)) = pointer(&app).zip(frame.spot()) {
                let to = under(now, (window_now.width, window_now.height), part);
                if to != last {
                    last = to;
                    frame.move_to(to);
                }
            }
            std::thread::sleep(STEP);
        }
        if is_turn(turn) {
            DRAGGED.store(false, Ordering::SeqCst);
        }
    });
    Ok(())
}

/// The user let go of the bubble: it goes to the nearest edge of that screen
/// and has its place there from now on. Without `keep`, it goes back to the
/// place it had. `glide`: it is seen moving there.
#[tauri::command]
pub fn bubble_drop(app: AppHandle, keep: bool, glide: bool) -> Result<Edge, String> {
    if !DRAGGED.swap(false, Ordering::SeqCst) {
        return Ok(edge_now());
    }
    let turn = next_turn();
    let frame = Frame::of(&bubble_window(&app)?)?;
    let monitor = pointer_monitor(&app).ok_or("There is no screen for the bubble.")?;
    let screen = screen_of(&monitor);
    let at = frame.spot().ok_or("The bubble cannot be found.")?;
    let (place, end, saved) = {
        let mut bubble = bubble();
        let mut saved = Ok(());
        if keep {
            let place = nearest(&screen, at);
            bubble.places.screens.insert(name_of(&monitor), place);
            saved = save(&app, &bubble.places);
        }
        let place: Place = bubble.places.on(&name_of(&monitor));
        let (width, height) = bubble.size;
        (place, spot(&screen, place, width, height), saved)
    };
    if glide {
        std::thread::spawn(move || {
            let since = Instant::now();
            while is_turn(turn) && since.elapsed() < GLIDE {
                let done = since.elapsed().as_secs_f64() / GLIDE.as_secs_f64();
                frame.move_to(on_the_way((at.x, at.y), (end.x, end.y), done));
                std::thread::sleep(STEP);
            }
            if is_turn(turn) {
                let _ = frame.put(end);
            }
        });
    } else {
        frame.put(end)?;
    }
    shown_on(place.edge);
    // The bubble is there, also when that could not be saved.
    saved.map(|()| place.edge)
}

/// Where the bubble sits, for the settings.
#[derive(Serialize)]
pub struct Placement {
    movable: bool,
    /// Its edge on every screen, or none when the user dragged it somewhere.
    edge: Option<Edge>,
    /// The screen it comes up on. Only Windows tells where the window in front
    /// is; elsewhere it follows the pointer, and there is no choice.
    follows: Option<Follows>,
}

fn placement() -> Placement {
    let places = &bubble().places;
    Placement {
        movable: places_windows(),
        edge: places.screens.is_empty().then_some(places.edge),
        follows: cfg!(target_os = "windows").then_some(places.follows),
    }
}

#[tauri::command(async)]
pub fn bubble_place() -> Placement {
    placement()
}

/// Puts the bubble in the middle of this edge, on every screen, and says which
/// screen it comes up on. It goes there when it is shown next.
#[tauri::command(async)]
pub fn bubble_put(
    app: AppHandle,
    edge: Option<Edge>,
    follows: Option<Follows>,
) -> Result<Placement, String> {
    let places = bubble().places.clone().with(edge, follows);
    save(&app, &places)?;
    bubble().places = places;
    Ok(placement())
}

/// Runs this on the main thread, outside of its event loop. A menu blocks for
/// as long as it is open, and in the loop every event would wait for it: those
/// of a dictation too.
#[cfg(target_os = "windows")]
fn beside_the_loop(work: impl FnOnce() + Send + 'static) {
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::UI::WindowsAndMessaging::{KillTimer, SetTimer};
    static WORK: Mutex<Option<Box<dyn FnOnce() + Send>>> = Mutex::new(None);
    unsafe extern "system" fn now(_: HWND, _: u32, timer: usize, _: u32) {
        // SAFETY: the timer that calls this, and it is done.
        unsafe { KillTimer(std::ptr::null_mut(), timer) };
        let work = WORK.lock().unwrap_or_else(PoisonError::into_inner).take();
        if let Some(work) = work {
            work();
        }
    }
    *WORK.lock().unwrap_or_else(PoisonError::into_inner) = Some(Box::new(work));
    // SAFETY: a timer without a window calls `now` on this thread.
    unsafe { SetTimer(std::ptr::null_mut(), 0, 0, Some(now)) };
}

#[cfg(not(target_os = "windows"))]
fn beside_the_loop(work: impl FnOnce() + Send + 'static) {
    work();
}

/// The menu on screen. Some systems return before it is closed.
static MENU: Mutex<Option<Menu<Wry>>> = Mutex::new(None);

/// Opens a menu at the pointer. What is chosen goes the way of the tray menu.
#[tauri::command(async)]
pub fn bubble_menu(app: AppHandle, items: Vec<TrayItem>) -> Result<(), String> {
    let window = bubble_window(&app)?;
    let open = move || {
        let Ok(menu) = crate::tray::passing_menu(window.app_handle(), &items) else {
            return;
        };
        *MENU.lock().unwrap_or_else(PoisonError::into_inner) = Some(menu.clone());
        // A menu needs the focus, or a click beside it does not close it.
        let front = crate::target::front();
        let _ = menu.popup(window.as_ref().window());
        if let Some(front) = front {
            crate::target::give_back(front);
        }
    };
    app.run_on_main_thread(move || beside_the_loop(open))
        .map_err(|e| e.to_string())
}

/// What the user wants, also when Windows did not do it.
static HIDDEN_FROM_SHARING: AtomicBool = AtomicBool::new(false);

/// Keeps the bubble, the assistant with its answers and the window for notes
/// out of screen sharing, recordings and screenshots, or lets them be seen
/// there again.
/// Windows 10 before version 2004 shows a black box in their place.
#[tauri::command]
pub fn bubble_hide_from_sharing(app: AppHandle, on: bool) -> Result<(), String> {
    HIDDEN_FROM_SHARING.store(on, Ordering::Relaxed);
    let bubble = hide_from_sharing(&bubble_window(&app)?, on);
    // They may be open already. One that is made later asks when it is shown.
    let others = [crate::assistant_window::LABEL, crate::notes_window::LABEL]
        .into_iter()
        .filter_map(|label| app.get_webview_window(label))
        .map(|window| hide_from_sharing(&window, on))
        .fold(Ok(()), Result::and);
    bubble.and(others)
}

/// Tauri can do this too, but does not say when Windows refuses.
#[cfg(target_os = "windows")]
fn hide_from_sharing(window: &WebviewWindow, on: bool) -> Result<(), String> {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE, WDA_NONE,
    };
    let affinity = if on { WDA_EXCLUDEFROMCAPTURE } else { WDA_NONE };
    let handle = window.hwnd().map_err(|e| e.to_string())?;
    // SAFETY: both are windows of this process that are never closed.
    let done = unsafe { SetWindowDisplayAffinity(handle.0.cast(), affinity) } != 0;
    done.then_some(())
        .ok_or_else(|| "Windows did not let Sonolect change who sees the bubble.".to_owned())
}

#[cfg(not(target_os = "windows"))]
fn hide_from_sharing(window: &WebviewWindow, on: bool) -> Result<(), String> {
    window.set_content_protected(on).map_err(|e| e.to_string())
}

/// As long as it lives, the bubble and the assistant are not in a picture of
/// the screen: they are only there to ask about it.
#[cfg(target_os = "windows")]
pub(crate) struct OutOfPictures(Vec<WebviewWindow>);

#[cfg(target_os = "windows")]
impl OutOfPictures {
    pub(crate) fn new(app: &AppHandle) -> Self {
        let windows = [BUBBLE_LABEL, crate::assistant_window::LABEL]
            .into_iter()
            .filter_map(|label| app.get_webview_window(label))
            .filter(|window| window.is_visible().unwrap_or(false))
            .collect();
        let hidden = Self(windows);
        // Where Windows refuses, they are in the picture: no harm is done.
        hidden.hide(true);
        hidden
    }

    fn hide(&self, on: bool) {
        for window in &self.0 {
            let _ = hide_from_sharing(window, on);
        }
    }
}

#[cfg(target_os = "windows")]
impl Drop for OutOfPictures {
    fn drop(&mut self) {
        // As the user wants it by now.
        if !HIDDEN_FROM_SHARING.load(Ordering::Relaxed) {
            self.hide(false);
        }
    }
}

#[tauri::command]
pub fn bubble_hide(app: AppHandle) -> Result<(), String> {
    if DRAGGED.swap(false, Ordering::SeqCst) {
        next_turn();
    }
    bubble_window(&app)?.hide().map_err(|e| e.to_string())
}

/// Bring the main Sonolect window to the front (double-click on the tray).
pub fn show_main<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    let main = app
        .get_webview_window(MAIN_LABEL)
        .ok_or_else(|| "The main window is missing".to_owned())?;
    crate::page_watch::opened();
    let _ = main.unminimize();
    main.show().map_err(|e| e.to_string())?;
    main.set_focus().map_err(|e| e.to_string())?;
    page_takes_keys(&main);
    Ok(())
}

/// The windows that begin hidden are made without the focus: on Windows, their
/// page would take itself for the one in front until it loses that again, and
/// the first dictation would stay in Sonolect. A Mac gives the page the
/// keyboard only here, once its window is shown. Windows does that by itself.
///
/// Not on Linux: a window made without the focus comes up there as one that
/// wants no keyboard, so its windows are made with it.
pub fn page_takes_keys<R: Runtime>(window: &WebviewWindow<R>) {
    #[cfg(target_os = "macos")]
    {
        let page: &tauri::Webview<R> = window.as_ref();
        let _ = page.set_focus();
    }
    #[cfg(not(target_os = "macos"))]
    let _ = window;
}

/// Bring the main Sonolect window to the front.
#[tauri::command]
pub fn bubble_open_main(app: AppHandle) -> Result<(), String> {
    show_main(&app)
}

/// The bubble's lifecycle hooks, registered with `.plugin(bubble::init())`.
///
/// They live in a plugin rather than in `Builder::setup` because a second
/// `.setup(...)` on the app builder silently replaces the first one, so two
/// features that each add their own would break one of them without a
/// compile error.
///
/// - On startup, start tracking which other app was last in front (Windows),
///   so a dictation can be pasted back into it, and install the system tray.
/// - Closing the main window hides it to the tray when available (exiting only
///   from the tray's Quit menu or when no tray daemon is running).
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::new("sonolect-bubble")
        // Plugins are set up on the main thread, whose event loop pumps the
        // out-of-context WinEvent messages the window hook relies on.
        .setup(|app, _api| {
            if let Some(saved) = places_file(app).and_then(|file| fs::read_to_string(file).ok()) {
                bubble().places = Places::read(&saved);
            }
            crate::target::watch();
            crate::tray::install(app);
            Ok(())
        })
        .on_event(|app, event| match event {
            RunEvent::WindowEvent {
                label,
                event: WindowEvent::CloseRequested { api, .. },
                ..
            } if label == MAIN_LABEL => {
                if crate::tray::should_hide_on_close(
                    crate::tray::is_quitting(),
                    crate::tray::is_available(),
                ) {
                    api.prevent_close();
                    if let Some(window) = app.get_webview_window(MAIN_LABEL) {
                        let _ = window.hide();
                    }
                    // It is told once where Sonolect went.
                    crate::command_line::tell_page(app, "in-tray");
                } else {
                    app.exit(0);
                }
            }
            RunEvent::Exit => crate::insertion::before_exit(),
            #[cfg(target_os = "macos")]
            RunEvent::Reopen {
                has_visible_windows: false,
                ..
            } => {
                let _ = show_main(app);
            }
            _ => {}
        })
        .build()
}

#[cfg(all(test, target_os = "windows"))]
mod tests {
    use super::*;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::GetActiveWindow;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DestroyWindow, IsWindowVisible, ShowWindow, SW_SHOW, WS_EX_TOOLWINDOW,
        WS_POPUP,
    };

    /// Each thread has an active window of its own. Whoever uses the computer
    /// meanwhile sees nothing: the window is empty and beside every screen.
    #[test]
    fn a_window_that_is_shown_beside_another_one_does_not_become_the_active_one() {
        let class: Vec<u16> = "STATIC\0".encode_utf16().collect();
        // SAFETY: a window of a class that Windows has, destroyed below.
        let window = unsafe {
            CreateWindowExW(
                WS_EX_TOOLWINDOW,
                class.as_ptr(),
                std::ptr::null(),
                WS_POPUP,
                -30000,
                -30000,
                1,
                1,
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                std::ptr::null(),
            )
        };
        assert!(!window.is_null());
        // SAFETY: the window from above, on the thread that made it.
        let (visible, active) = inactive(window as isize, || unsafe {
            ShowWindow(window, SW_SHOW);
            (IsWindowVisible(window) != 0, GetActiveWindow())
        });
        // SAFETY: as above.
        unsafe { DestroyWindow(window) };
        assert!(visible);
        assert!(active.is_null(), "it became the active window");
    }
}
