//! The icon on Windows, in the size that each place draws. Tauri takes one
//! picture of 32 pixels for all of them, and Windows stretches it: to 16 in a
//! title bar and in the tray, to 24 in the taskbar. That is a blur.
//! `icons/icon.ico` has a picture for each size, see `scripts/app-icon.mjs`.

use std::collections::HashMap;
use std::sync::{LazyLock, Mutex, PoisonError};
use tauri::image::Image;
use tauri::plugin::TauriPlugin;
use tauri::utils::platform::WINDOWS_APP_ICON_RESOURCE_ID;
use tauri::{Manager, RunEvent, Runtime, WindowEvent};
use windows_sys::Win32::Foundation::HWND;
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    GetSystemMetrics, LoadImageW, SendMessageW, ICON_BIG, ICON_SMALL, IMAGE_ICON, LR_DEFAULTCOLOR,
    SM_CXSMICON, WM_SETICON,
};

/// In a title bar, and in the taskbar, on a screen at 100 %.
const TITLE_BAR: f64 = 16.0;
const TASKBAR: f64 = 24.0;

fn pixels(side: f64, scale: f64) -> i32 {
    (side * scale).round() as i32
}

/// The icon with sides of that many pixels, `None` if Windows has none to give.
/// Windows show it as long as they live, so it is kept: one for each size that
/// the screens here ask for.
fn icon(side: i32) -> Option<isize> {
    static LOADED: LazyLock<Mutex<HashMap<i32, isize>>> = LazyLock::new(Mutex::default);
    let mut loaded = LOADED.lock().unwrap_or_else(PoisonError::into_inner);
    if let Some(icon) = loaded.get(&side) {
        return Some(*icon);
    }
    // SAFETY: the name is the number of a resource, and nothing else is read.
    let icon = unsafe {
        LoadImageW(
            GetModuleHandleW(std::ptr::null()),
            usize::from(WINDOWS_APP_ICON_RESOURCE_ID) as *const u16,
            IMAGE_ICON,
            side,
            side,
            LR_DEFAULTCOLOR,
        )
    } as isize;
    if icon == 0 {
        return None;
    }
    loaded.insert(side, icon);
    Some(icon)
}

/// Gives a window its icons for a screen of this scale. Without them it keeps
/// the one it has.
fn fit(window: HWND, scale: f64) {
    for (kind, side) in [(ICON_SMALL, TITLE_BAR), (ICON_BIG, TASKBAR)] {
        if let Some(icon) = icon(pixels(side, scale)) {
            // SAFETY: the icon is never destroyed, and a window that is gone
            // only makes the call fail.
            unsafe { SendMessageW(window, WM_SETICON, kind as usize, icon) };
        }
    }
}

/// For the tray, whose size is that of the main screen.
pub fn for_tray() -> Option<Image<'static>> {
    // SAFETY: only reads a number, 0 if there is none.
    let side = unsafe { GetSystemMetrics(SM_CXSMICON) };
    let side = u32::try_from(side).ok().filter(|side| *side > 0)?;
    Image::from_icon_resource(WINDOWS_APP_ICON_RESOURCE_ID, side, side).ok()
}

/// Every window gets its icons when it is made, and others when it moves to a
/// screen of another scale.
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::new("sonolect-app-icon")
        .on_window_ready(|window| {
            if let Ok(handle) = window.hwnd() {
                fit(handle.0, window.scale_factor().unwrap_or(1.0));
            }
        })
        .on_event(|app, event| {
            if let RunEvent::WindowEvent {
                label,
                event: WindowEvent::ScaleFactorChanged { scale_factor, .. },
                ..
            } = event
            {
                let window = app.get_webview_window(label);
                if let Some(Ok(handle)) = window.map(|window| window.hwnd()) {
                    fit(handle.0, *scale_factor);
                }
            }
        })
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn asks_for_the_pixels_of_the_screen() {
        let sides = |scale| (pixels(TITLE_BAR, scale), pixels(TASKBAR, scale));
        assert_eq!(sides(1.0), (16, 24));
        assert_eq!(sides(1.25), (20, 30));
        assert_eq!(sides(1.5), (24, 36));
        assert_eq!(sides(1.75), (28, 42));
        assert_eq!(sides(2.0), (32, 48));
        assert_eq!(sides(2.5), (40, 60));
    }

    /// The same numbers as above, and what Windows asks for by itself: 32 for
    /// the setup file, 48 for a shortcut on the desktop.
    #[test]
    fn the_file_has_a_picture_for_each_of_them() {
        let file = include_bytes!("../icons/icon.ico");
        let count = usize::from(u16::from_le_bytes([file[4], file[5]]));
        let sides: Vec<i32> = (0..count)
            .map(|index| match file[6 + 16 * index] {
                0 => 256,
                side => i32::from(side),
            })
            .collect();
        for scale in [1.0, 1.25, 1.5, 1.75, 2.0, 2.25, 2.5, 3.0] {
            for side in [TITLE_BAR, TASKBAR, 32.0, 48.0] {
                let wanted = pixels(side, scale);
                assert!(sides.contains(&wanted), "{wanted} pixels");
            }
        }
    }
}
