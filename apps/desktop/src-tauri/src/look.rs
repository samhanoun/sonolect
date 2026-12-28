//! The theme of the main window outside its page: the title bar, and the
//! ground that is seen before the page has drawn anything. The page keeps the
//! choice (`src/appearance.ts`); a copy of it is kept here, since the window
//! is there before the page can be asked. The windows of the assistant and for
//! notes follow.

use crate::{assistant_window, notes_window};
use serde::{Deserialize, Serialize};
use std::fs;
use tauri::plugin::TauriPlugin;
use tauri::webview::Color;
use tauri::{AppHandle, Manager, Runtime, Theme, WebviewWindow};

const FILE: &str = "theme";
const MAIN: &str = "main";
/// The small windows that look like the main one.
const SMALL: [&str; 2] = [assistant_window::LABEL, notes_window::LABEL];

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Choice {
    #[default]
    Dark,
    Light,
    System,
}

impl Choice {
    fn read(saved: &str) -> Self {
        match saved.trim() {
            "light" => Choice::Light,
            "system" => Choice::System,
            _ => Choice::Dark,
        }
    }

    fn name(self) -> &'static str {
        match self {
            Choice::Dark => "dark",
            Choice::Light => "light",
            Choice::System => "system",
        }
    }

    /// `None`: as the system.
    fn theme(self) -> Option<Theme> {
        match self {
            Choice::Dark => Some(Theme::Dark),
            Choice::Light => Some(Theme::Light),
            Choice::System => None,
        }
    }
}

/// `--n-bg` of the page in this theme.
fn ground(theme: Theme) -> Color {
    match theme {
        Theme::Light => Color(0xee, 0xf1, 0xea, 0xff),
        _ => Color(0x0d, 0x11, 0x0f, 0xff),
    }
}

fn dress<R: Runtime>(window: &WebviewWindow<R>, choice: Choice) {
    let _ = window.set_theme(choice.theme());
    let shown = choice
        .theme()
        .or_else(|| window.theme().ok())
        .unwrap_or(Theme::Dark);
    let _ = window.set_background_color(Some(ground(shown)));
}

/// A plugin, as the bubble's hooks are: see `bubble::init`. The window is made
/// hidden, and dressed before `startup` shows it.
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::new("sonolect-look")
        .on_webview_ready(|webview| {
            // Not the bubble, which has its own dark glass.
            if webview.label() != MAIN && !SMALL.contains(&webview.label()) {
                return;
            }
            let Some(window) = webview.get_webview_window(webview.label()) else {
                return;
            };
            let folder = webview.path().app_local_data_dir();
            let saved = folder.map(|folder| fs::read_to_string(folder.join(FILE)));
            dress(
                &window,
                Choice::read(&saved.map(Result::unwrap_or_default).unwrap_or_default()),
            );
        })
        .build()
}

/// The page has another theme from now on.
#[tauri::command]
pub fn window_theme(app: AppHandle, theme: Choice) -> Result<(), String> {
    let window = app
        .get_webview_window(MAIN)
        .ok_or("The main window is missing")?;
    dress(&window, theme);
    for small in SMALL {
        if let Some(window) = app.get_webview_window(small) {
            dress(&window, theme);
        }
    }
    let folder = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    let file = folder.join(FILE);
    if fs::read_to_string(&file).is_ok_and(|saved| saved == theme.name()) {
        return Ok(());
    }
    fs::create_dir_all(&folder)
        .and_then(|()| fs::write(file, theme.name()))
        .map_err(|e| format!("Cannot save the theme: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_it_wrote_and_starts_dark() {
        for choice in [Choice::Dark, Choice::Light, Choice::System] {
            assert_eq!(Choice::read(choice.name()), choice);
            assert_eq!(serde_json::to_value(choice).unwrap(), choice.name());
        }
        assert_eq!(Choice::read(""), Choice::Dark);
        assert_eq!(Choice::read("pink"), Choice::Dark);
    }

    /// The window and the page must have one ground, or the start flashes.
    #[test]
    fn has_the_ground_of_the_page() {
        let hex = |Color(r, g, b, _): Color| format!("--n-bg: #{r:02x}{g:02x}{b:02x};");
        let night = include_str!("../../src/studio-night.css");
        let day = include_str!("../../src/studio-day.css");
        assert!(night.contains(&hex(ground(Theme::Dark))));
        assert!(day.contains(&hex(ground(Theme::Light))));
    }
}
