//! Opens a link of a note in the browser of the user, once they click on it.
//! Sonolect itself loads nothing from there: its windows stay with its own
//! pages.

use tauri::plugin::TauriPlugin;
use tauri::{Runtime, Url};

/// Whether a window may go there. The menu of the web view on macOS and Linux
/// has an entry that opens a link in the window itself, and then the page with
/// the shortcuts and the dictation would be gone.
fn is_own_page(url: &Url) -> bool {
    match url.scheme() {
        "http" | "https" => match url.host_str() {
            Some("tauri.localhost") => true,
            Some("localhost") => tauri::is_dev(),
            _ => false,
        },
        // `blob` is a file that the page gives to be saved.
        "tauri" | "about" | "blob" => true,
        _ => false,
    }
}

/// A plugin, because a window can be made at any time.
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::new("sonolect-links")
        .on_navigation(|_, url| is_own_page(url))
        .build()
}

/// The address as the system gets it. Only a page of the web: any other kind
/// could start a program, and a name in it could pretend to be the page.
fn web_address(link: &str) -> Option<Url> {
    let url = Url::parse(link.trim()).ok()?;
    let is_page = matches!(url.scheme(), "http" | "https")
        && url.has_host()
        && url.username().is_empty()
        && url.password().is_none();
    is_page.then_some(url)
}

#[cfg(target_os = "windows")]
fn open(url: &Url) -> bool {
    use windows::core::{w, HSTRING};
    use windows::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL};
    // SAFETY: both texts end with a zero and live until the call is over.
    let opened = unsafe {
        ShellExecuteW(
            None,
            w!("open"),
            &HSTRING::from(url.as_str()),
            None,
            None,
            SW_SHOWNORMAL,
        )
    };
    // Up to 32, it is the number of an error.
    opened.0 as usize > 32
}

#[cfg(not(target_os = "windows"))]
fn open(url: &Url) -> bool {
    let opener = if cfg!(target_os = "macos") {
        "/usr/bin/open"
    } else {
        "xdg-open"
    };
    std::process::Command::new(opener)
        .arg(url.as_str())
        .spawn()
        .is_ok()
}

#[tauri::command(async)]
pub fn open_link(url: String) -> Result<(), String> {
    let opened = web_address(&url).is_some_and(|url| open(&url));
    opened
        .then_some(())
        .ok_or_else(|| "The link could not be opened.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opens_pages_of_the_web_and_nothing_else() {
        for page in ["https://example.com/a?b=c#d", " http://localhost:8080 "] {
            assert!(web_address(page).is_some(), "{page}");
        }
        for other in [
            "",
            "example.com",
            "file:///C:/Windows/System32/calc.exe",
            "C:\\Windows\\System32\\calc.exe",
            "\\\\server\\share\\run.exe",
            "javascript:alert(1)",
            "ms-settings:privacy",
            "mailto:ada@example.com",
            "https://",
            "https://bank.example@other.example/",
            "https://a:b@other.example/",
        ] {
            assert!(web_address(other).is_none(), "{other}");
        }
    }

    #[test]
    fn a_window_stays_with_the_pages_of_sonolect() {
        let own = |url: &str| is_own_page(&Url::parse(url).unwrap());
        for page in [
            "tauri://localhost/index.html?window=recorder",
            "http://tauri.localhost/notes.html?window=notes",
            "https://tauri.localhost/",
            "about:blank",
            "blob:tauri://localhost/0b3c",
        ] {
            assert!(own(page), "{page}");
        }
        for other in [
            "https://example.com/",
            "http://tauri.localhost.example/",
            "https://tauri.localhost@other.example/",
            "http://127.0.0.1:8080/",
            "file:///C:/Users/Ada/plan.html",
            "data:text/html,<p>Plan</p>",
        ] {
            assert!(!own(other), "{other}");
        }
    }

    #[test]
    fn nothing_in_an_address_is_read_as_something_else() {
        let url = web_address("https://example.com/\" /k calc.exe & \n<a b>").unwrap();
        assert!(
            !url.as_str().contains([' ', '"', '\n', '<']),
            "{}",
            url.as_str()
        );
    }
}
