//! Floating dictation bubble: the always-on-top "recorder" window.
//!
//! The window is declared in tauri.conf.json as hidden, undecorated,
//! transparent and non-focusable, so showing it never takes keyboard focus
//! away from the app the user is dictating into. These commands size it and
//! pin it bottom-centre on the monitor under the mouse pointer.

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::plugin::TauriPlugin;
use tauri::{
    AppHandle, LogicalSize, Manager, Monitor, PhysicalPosition, RunEvent, Runtime, WebviewWindow,
    WindowEvent,
};

pub const BUBBLE_LABEL: &str = "recorder";
const MAIN_LABEL: &str = "main";
/// Gap between the bubble and the bottom of the work area (taskbar/dock edge).
const BOTTOM_MARGIN: f64 = 18.0;

fn bubble_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    app.get_webview_window(BUBBLE_LABEL)
        .ok_or_else(|| "The dictation bubble window is missing".to_owned())
}

/// Top-left corner (physical pixels) that puts a `win_w`×`win_h` window
/// bottom-centre inside the given work area.
pub fn bubble_origin(
    area_x: i32,
    area_y: i32,
    area_w: u32,
    area_h: u32,
    win_w: u32,
    win_h: u32,
    margin: u32,
) -> (i32, i32) {
    let x = area_x + (area_w as i32 - win_w as i32) / 2;
    let y = area_y + area_h as i32 - win_h as i32 - margin as i32;
    (x, y.max(area_y))
}

fn target_monitor(app: &AppHandle) -> Option<Monitor> {
    app.cursor_position()
        .ok()
        .and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten())
}

#[tauri::command]
pub fn bubble_show(app: AppHandle, width: f64, height: f64) -> Result<(), String> {
    let window = bubble_window(&app)?;
    let width = width.clamp(40.0, 480.0);
    let height = height.clamp(24.0, 240.0);
    window
        .set_size(LogicalSize::new(width, height))
        .map_err(|e| e.to_string())?;
    if let Some(monitor) = target_monitor(&app) {
        let scale = monitor.scale_factor();
        let area = monitor.work_area();
        let (x, y) = bubble_origin(
            area.position.x,
            area.position.y,
            area.size.width,
            area.size.height,
            (width * scale).round() as u32,
            (height * scale).round() as u32,
            (BOTTOM_MARGIN * scale).round() as u32,
        );
        window
            .set_position(PhysicalPosition::new(x, y))
            .map_err(|e| e.to_string())?;
    }
    if !window.is_visible().unwrap_or(false) {
        // Before anybody can see it, and again after: some versions of
        // Windows forget it while the window is hidden. No bubble at all is
        // better than one that everybody in the meeting sees.
        let private = HIDDEN_FROM_SHARING.load(Ordering::Relaxed);
        if private {
            hide_from_sharing(&window, true)?;
        }
        window.show().map_err(|e| e.to_string())?;
        if private {
            hide_from_sharing(&window, true).inspect_err(|_| {
                let _ = window.hide();
            })?;
        }
    }
    // Some window managers drop the flag while the window is hidden.
    let _ = window.set_always_on_top(true);
    Ok(())
}

/// What the user wants, also when Windows did not do it.
static HIDDEN_FROM_SHARING: AtomicBool = AtomicBool::new(false);

/// Keeps the bubble out of screen sharing, recordings and screenshots, or
/// lets it be seen there again. Windows 10 before version 2004 shows a black
/// box in its place.
#[tauri::command]
pub fn bubble_hide_from_sharing(app: AppHandle, on: bool) -> Result<(), String> {
    HIDDEN_FROM_SHARING.store(on, Ordering::Relaxed);
    hide_from_sharing(&bubble_window(&app)?, on)
}

/// Tauri can do this too, but does not say when Windows refuses.
#[cfg(target_os = "windows")]
fn hide_from_sharing(window: &WebviewWindow, on: bool) -> Result<(), String> {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE, WDA_NONE,
    };
    let affinity = if on { WDA_EXCLUDEFROMCAPTURE } else { WDA_NONE };
    let handle = window.hwnd().map_err(|e| e.to_string())?;
    // SAFETY: the bubble is a window of this process and is never closed.
    let done = unsafe { SetWindowDisplayAffinity(handle.0.cast(), affinity) } != 0;
    done.then_some(())
        .ok_or_else(|| "Windows did not let Sonolect change who sees the bubble.".to_owned())
}

#[cfg(not(target_os = "windows"))]
fn hide_from_sharing(window: &WebviewWindow, on: bool) -> Result<(), String> {
    window.set_content_protected(on).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn bubble_hide(app: AppHandle) -> Result<(), String> {
    bubble_window(&app)?.hide().map_err(|e| e.to_string())
}

/// Bring the main Sonolect window to the front (double-click on the bubble or tray).
pub fn show_main<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    let main = app
        .get_webview_window(MAIN_LABEL)
        .ok_or_else(|| "The main window is missing".to_owned())?;
    let _ = main.unminimize();
    main.show().map_err(|e| e.to_string())?;
    main.set_focus().map_err(|e| e.to_string())
}

/// Bring the main Sonolect window to the front (double-click on the bubble).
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

#[cfg(test)]
mod tests {
    use super::bubble_origin;

    #[test]
    fn centres_the_bubble_above_the_bottom_edge() {
        // 1920×1040 work area (taskbar at the bottom), 300×92 bubble, 18px gap.
        assert_eq!(bubble_origin(0, 0, 1920, 1040, 300, 92, 18), (810, 930));
    }

    #[test]
    fn respects_monitor_offsets() {
        // Second monitor to the left of the primary one.
        assert_eq!(
            bubble_origin(-2560, 0, 2560, 1400, 600, 184, 36),
            (-1580, 1180)
        );
    }

    #[test]
    fn never_goes_above_the_work_area() {
        assert_eq!(bubble_origin(0, 100, 400, 50, 300, 92, 18), (50, 100));
    }
}
