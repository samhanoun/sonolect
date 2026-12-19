//! System tray icon so closing the main window keeps Sonolect running in the
//! background (visible under "Show hidden icons" on Windows).

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{MenuBuilder, MenuItemBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Runtime};

const TRAY_ID: &str = "sonolect-tray";
const MENU_OPEN: &str = "tray-open";
const MENU_DICTATE: &str = "tray-dictate";
const MENU_QUIT: &str = "tray-quit";
const MAIN_LABEL: &str = "main";

/// Event sent to the main window when the user toggles dictation from the tray.
pub const TRAY_TOGGLE_DICTATION_EVENT: &str = "sonolect://tray/toggle-dictation";

static TRAY_AVAILABLE: AtomicBool = AtomicBool::new(false);
static QUITTING: AtomicBool = AtomicBool::new(false);

pub fn is_available() -> bool {
    TRAY_AVAILABLE.load(Ordering::SeqCst)
}

pub fn is_quitting() -> bool {
    QUITTING.load(Ordering::SeqCst)
}

/// Closing the main window hides it instead of exiting whenever the tray icon
/// is available and the user did not explicitly choose Quit.
pub fn should_hide_on_close(quitting: bool, tray_available: bool) -> bool {
    !quitting && tray_available
}

/// Installs the system tray icon and menu. On headless environments without a
/// status notifier daemon, leaves `TRAY_AVAILABLE` false so closing still exits.
pub fn install<R: Runtime>(app: &AppHandle<R>) {
    let menu = (|| -> tauri::Result<_> {
        let open = MenuItemBuilder::with_id(MENU_OPEN, "Open Sonolect").build(app)?;
        let dictate =
            MenuItemBuilder::with_id(MENU_DICTATE, "Start / stop dictation").build(app)?;
        let quit = MenuItemBuilder::with_id(MENU_QUIT, "Quit Sonolect").build(app)?;
        MenuBuilder::new(app)
            .item(&open)
            .item(&dictate)
            .separator()
            .item(&quit)
            .build()
    })();

    let Ok(menu) = menu else {
        return;
    };

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("Sonolect")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            MENU_OPEN => {
                let _ = crate::bubble::show_main(app);
            }
            MENU_DICTATE => {
                let _ = app.emit_to(MAIN_LABEL, TRAY_TOGGLE_DICTATION_EVENT, ());
            }
            MENU_QUIT => {
                QUITTING.store(true, Ordering::SeqCst);
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            }
            | TrayIconEvent::DoubleClick {
                button: MouseButton::Left,
                ..
            } = event
            {
                let _ = crate::bubble::show_main(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    if builder.build(app).is_ok() {
        TRAY_AVAILABLE.store(true, Ordering::SeqCst);
    }
}

#[cfg(test)]
mod tests {
    use super::should_hide_on_close;

    #[test]
    fn hides_on_close_only_when_tray_is_available_and_not_quitting() {
        assert!(should_hide_on_close(false, true));
        assert!(!should_hide_on_close(true, true));
        assert!(!should_hide_on_close(false, false));
        assert!(!should_hide_on_close(true, false));
    }
}
