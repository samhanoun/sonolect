//! Reads what is selected in the app the user is in, to work on it.
//!
//! The app is asked to copy its selection, and the user's clipboard comes back
//! right after. A new text then goes over the selection with an ordinary paste
//! into the same window: `target` names it for the paste.
use crate::target::App;
use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Selection {
    /// Empty when nothing is selected.
    pub text: String,
    pub app: Option<App>,
    pub target: u32,
}

#[tauri::command]
pub async fn read_selection() -> Result<Selection, String> {
    tauri::async_runtime::spawn_blocking(system::read)
        .await
        .unwrap_or_else(|_| Err("The selection could not be read.".to_owned()))
}

#[cfg(not(target_os = "windows"))]
mod system {
    use super::Selection;

    pub(super) fn read() -> Result<Selection, String> {
        Err("Reading the selection works on Windows only.".to_owned())
    }
}

#[cfg(target_os = "windows")]
mod system {
    use super::Selection;
    use crate::clipboard_win::copied_by;
    use crate::insertion::{one_at_a_time, press_copy};
    use crate::target::{find, remember_window, Kind};

    /// Why the selection in a window of this kind is not asked for.
    fn refusal(kind: Kind, elevated: bool) -> Option<&'static str> {
        match kind {
            Kind::Shell => Some("No app is in front."),
            Kind::Terminal => Some("A selection in a terminal cannot be changed."),
            _ if elevated => {
                Some("This window has administrator rights, so Sonolect cannot read the selection.")
            }
            _ => None,
        }
    }

    pub(super) fn read() -> Result<Selection, String> {
        let _turn = one_at_a_time();
        let window = find(None, true).map_err(|_| "No app is in front.".to_owned())?;
        if let Some(refusal) = refusal(window.traits().kind, window.is_elevated()) {
            return Err(refusal.to_owned());
        }
        let copied = copied_by(|| press_copy(&window))?;
        Ok(Selection {
            text: copied
                // The line of the cursor is not a selection.
                .filter(|copied| !copied.whole_line)
                .map(|copied| copied.text)
                .unwrap_or_default(),
            app: window.app(),
            target: remember_window(window.handle),
        })
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn only_windows_with_a_selection_to_change_are_asked() {
            assert_eq!(refusal(Kind::App, false), None);
            assert_eq!(refusal(Kind::Editor, false), None);
            assert!(refusal(Kind::App, true).is_some());
            assert!(refusal(Kind::Terminal, false).is_some());
            assert!(refusal(Kind::Shell, false).is_some());
        }
    }
}
