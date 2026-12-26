//! The calendar of the user, for the titles of calls and the names of those
//! who take part. Either a file, or the private address that Google, Outlook
//! and others give out for reading.
//!
//! Who has such an address can read the calendar: it is kept in the key store
//! of the system, and the page never gets it back. It is only asked when the
//! user has allowed online processing. Nothing is ever written to a calendar,
//! and nothing of it is in the log.

use std::{
    io::Read,
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard},
    time::{Duration, Instant},
};

use reqwest::{
    blocking::{Client, ClientBuilder},
    redirect::Policy,
    Url,
};
use serde::{Deserialize, Serialize};
use tauri::Manager;

use super::{ai_tools::write_whole, file_import, keychain, online};

const FILE: &str = "calendar.json";
/// Years of a full calendar are far smaller.
const MOST_BYTES: u64 = 30 * 1024 * 1024;
/// For everything, from the connection to the last byte.
const LONGEST: Duration = Duration::from_secs(20);
/// How long what an address gave is good enough: a page that is loaded again
/// in a call, or a call that is started a second time, asks nothing.
const FRESH: Duration = Duration::from_secs(5 * 60);

const NOT_READ: &str = "The calendar could not be read.";
const FILE_GONE: &str = "The calendar file is no longer there. Choose it again.";
const NO_CALENDAR: &str = "This is not a calendar in the .ics format.";
const TOO_LARGE: &str = "The calendar is too large.";
const NO_ANSWER: &str = "The calendar did not answer.";
const NO_ADDRESS: &str = "Enter an address that begins with https:// or webcal://.";
const LOCAL_ONLY: &str =
    "A calendar address is read online, and Local only is on. Choose a file instead, or turn Local only off.";
const NO_STORE: &str = "OS credential storage is unavailable.";

/// Which calendar is used. The host is no secret, the rest of the address is.
#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
enum Chosen {
    Path(PathBuf),
    Host(String),
}

/// The same for the page.
#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum CalendarState {
    File { name: String, found: bool },
    Address { host: String },
}

/// What the address gave last. Only in memory.
#[derive(Default)]
struct Kept {
    /// Goes up whenever another calendar is chosen, or none: what was asked
    /// for before then is not kept, nor used.
    changes: u64,
    last: Option<(Instant, String)>,
}

impl Kept {
    fn changed(&mut self) {
        self.changes += 1;
        self.last = None;
    }
}

static KEPT: Mutex<Kept> = Mutex::new(Kept {
    changes: 0,
    last: None,
});

struct Calendar<'a> {
    folder: PathBuf,
    /// Where the address is. A system without a key store can use a file.
    secret: Option<keyring::Entry>,
    kept: &'a Mutex<Kept>,
}

impl Calendar<'_> {
    fn kept(&self) -> MutexGuard<'_, Kept> {
        self.kept
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn chosen(&self) -> Option<Chosen> {
        let bytes = std::fs::read(self.folder.join(FILE)).ok()?;
        serde_json::from_slice(&bytes).ok()
    }

    fn state(&self) -> Option<CalendarState> {
        self.chosen().map(|chosen| match chosen {
            Chosen::Path(path) => CalendarState::File {
                name: path
                    .file_name()
                    .map(|name| name.to_string_lossy().into_owned())
                    .unwrap_or_default(),
                found: path.is_file(),
            },
            Chosen::Host(host) => CalendarState::Address { host },
        })
    }

    fn write(&self, chosen: &Chosen) -> Result<(), String> {
        std::fs::create_dir_all(&self.folder).map_err(|e| e.to_string())?;
        let chosen = serde_json::to_value(chosen).map_err(|e| e.to_string())?;
        write_whole(&self.folder.join(FILE), &chosen).map_err(|e| e.to_string())
    }

    fn secret(&self) -> Result<&keyring::Entry, String> {
        self.secret.as_ref().ok_or_else(|| NO_STORE.into())
    }

    fn address(&self) -> Result<Url, String> {
        let address = self.secret()?.get_password().map_err(|_| NO_STORE)?;
        Url::parse(&address).map_err(|_| NOT_READ.into())
    }

    /// Without an address, a key store that does not work is no problem.
    fn forget_address(&self) -> Result<(), String> {
        let had_one = matches!(self.chosen(), Some(Chosen::Host(_)));
        let gone = self
            .secret()
            .and_then(|secret| match secret.delete_credential() {
                Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
                Err(_) => Err(NO_STORE.into()),
            });
        gone.or_else(|error| if had_one { Err(error) } else { Ok(()) })
    }

    fn use_file(&self, path: PathBuf) -> Result<(), String> {
        read_file(&path)?;
        let mut kept = self.kept();
        kept.changed();
        self.forget_address()?;
        self.write(&Chosen::Path(path))
    }

    /// Keeps an address that has given `text`. It was asked at the time of
    /// `changes`: the user can have deleted everything since then.
    fn use_address(&self, address: &Url, text: String, changes: u64) -> Result<(), String> {
        let mut kept = self.kept();
        if kept.changes != changes {
            return Err(NOT_READ.into());
        }
        let secret = self.secret()?;
        #[cfg(target_os = "windows")]
        let saved = super::sync::local_credential::save(secret, address.as_str());
        #[cfg(not(target_os = "windows"))]
        let saved = secret.set_password(address.as_str());
        saved.map_err(|_| NO_STORE)?;
        let host = address.host_str().unwrap_or_default().to_owned();
        self.write(&Chosen::Host(host)).inspect_err(|_| {
            let _ = secret.delete_credential();
        })?;
        kept.changed();
        kept.last = Some((Instant::now(), text));
        Ok(())
    }

    fn forget(&self) -> Result<(), String> {
        let mut kept = self.kept();
        kept.changed();
        self.forget_address()?;
        match std::fs::remove_file(self.folder.join(FILE)) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.to_string()),
            _ => Ok(()),
        }
    }

    /// The calendar as it is written. Nothing without one, and nothing from an
    /// address while only this computer may be used.
    fn read(
        &self,
        cloud: bool,
        ask: impl FnOnce(Url) -> Result<String, String>,
    ) -> Result<Option<String>, String> {
        match self.chosen() {
            None => return Ok(None),
            Some(Chosen::Path(path)) => return read_file(&path).map(Some),
            Some(Chosen::Host(_)) if !cloud => return Ok(None),
            Some(Chosen::Host(_)) => {}
        }
        let changes = {
            let kept = self.kept();
            if let Some((at, text)) = &kept.last {
                if at.elapsed() < FRESH {
                    return Ok(Some(text.clone()));
                }
            }
            kept.changes
        };
        // Not under the lock: forgetting the calendar must not wait for this.
        let text = ask(self.address()?)?;
        let mut kept = self.kept();
        if kept.changes != changes {
            return Ok(None);
        }
        kept.last = Some((Instant::now(), text.clone()));
        Ok(Some(text))
    }
}

/// The address as it can be asked. Apple writes `webcal` for `https`.
fn checked(address: &str) -> Result<Url, String> {
    let address = address.trim();
    let address = match address.split_once("://") {
        Some((kind, rest)) if kind.eq_ignore_ascii_case("webcal") => format!("https://{rest}"),
        _ => address.to_owned(),
    };
    Url::parse(&address)
        .ok()
        .filter(|url| {
            // The key store of Windows takes no more.
            url.as_str().len() <= 1200
                && url.scheme() == "https"
                && url.has_host()
                && url.username().is_empty()
                && url.password().is_none()
        })
        .ok_or_else(|| NO_ADDRESS.into())
}

fn is_calendar(text: &str) -> bool {
    text.trim_start_matches('\u{feff}')
        .trim_start()
        .get(..15)
        .is_some_and(|start| start.eq_ignore_ascii_case("BEGIN:VCALENDAR"))
}

fn text_of(source: impl Read) -> Result<String, String> {
    let mut bytes = Vec::new();
    source
        .take(MOST_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| NOT_READ)?;
    if bytes.len() as u64 > MOST_BYTES {
        return Err(TOO_LARGE.into());
    }
    let text = String::from_utf8_lossy(&bytes).into_owned();
    if is_calendar(&text) {
        Ok(text)
    } else {
        Err(NO_CALENDAR.into())
    }
}

fn read_file(path: &Path) -> Result<String, String> {
    let file = std::fs::File::open(path).map_err(|error| {
        if error.kind() == std::io::ErrorKind::NotFound {
            FILE_GONE
        } else {
            NOT_READ
        }
    })?;
    text_of(file)
}

/// How an address is asked, but for the encryption, which tests cannot offer.
fn asking(longest: Duration) -> ClientBuilder {
    // The limit of the blocking client begins again with each part of the
    // answer, so that a slow server would never be given up.
    ClientBuilder::from(reqwest::Client::builder().timeout(longest))
        .redirect(Policy::limited(3))
        // It would tell the next host the whole address.
        .referer(false)
}

fn client() -> Result<Client, String> {
    asking(LONGEST)
        .https_only(true)
        .build()
        .map_err(|_| NOT_READ.into())
}

/// Asks the address. What went wrong never names it.
fn download(client: &Client, address: Url) -> Result<String, String> {
    let answer = client.get(address).send().map_err(|_| NO_ANSWER)?;
    if !answer.status().is_success() {
        return Err(format!(
            "The calendar refused the address (HTTP {}).",
            answer.status().as_u16()
        ));
    }
    text_of(answer)
}

fn calendar(app: &tauri::AppHandle) -> Result<Calendar<'static>, String> {
    Ok(Calendar {
        folder: app.path().app_local_data_dir().map_err(|e| e.to_string())?,
        secret: keychain::entry("calendar", "address").ok(),
        kept: &KEPT,
    })
}

/// The bubble has no business with it.
fn only_the_studio(window: &tauri::WebviewWindow) -> Result<(), String> {
    if window.label() == "main" {
        Ok(())
    } else {
        Err("This is changed in Settings.".into())
    }
}

#[tauri::command(async)]
pub fn calendar_state(app: tauri::AppHandle) -> Result<Option<CalendarState>, String> {
    Ok(calendar(&app)?.state())
}

/// Lets the user choose a calendar file. `kind` is what the dialog calls them.
/// The calendar from before stays if the dialog is closed.
#[tauri::command]
pub async fn calendar_choose(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    kind: String,
) -> Result<Option<CalendarState>, String> {
    only_the_studio(&window)?;
    let picked = file_import::ask(&window, move |dialog| {
        let file = dialog.add_filter(kind, &["ics", "ical"]).pick_file();
        async { file.await.into_iter().collect() }
    })
    .await?;
    let calendar = calendar(&app)?;
    if let Some(path) = picked.into_iter().next() {
        calendar.use_file(path)?;
    }
    Ok(calendar.state())
}

/// Keeps a private address, once it has given a calendar.
#[tauri::command(async)]
pub fn calendar_set_address(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    address: String,
) -> Result<Option<CalendarState>, String> {
    only_the_studio(&window)?;
    let address = checked(&address)?;
    if !online::cloud_enabled() {
        return Err(LOCAL_ONLY.into());
    }
    let calendar = calendar(&app)?;
    let changes = calendar.kept().changes;
    let text = download(&client()?, address.clone())?;
    calendar.use_address(&address, text, changes)?;
    Ok(calendar.state())
}

#[tauri::command(async)]
pub fn calendar_forget(app: tauri::AppHandle) -> Result<(), String> {
    calendar(&app)?.forget()
}

/// The text of the calendar, for the page to find the event of a call in.
#[tauri::command(async)]
pub fn calendar_read(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
) -> Result<Option<String>, String> {
    only_the_studio(&window)?;
    calendar(&app)?.read(online::cloud_enabled(), |address| {
        download(&client()?, address)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use keyring::{mock::MockCredential, Entry};
    use std::{
        io::Write,
        net::TcpListener,
        thread::{self, JoinHandle},
    };

    const CALENDAR: &str = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n";
    const ADDRESS: &str = "https://calendar.example.com/private-1/basic.ics";

    /// Answers one request, and gives it back. `status` may have headers after it.
    fn answers(status: &str, body: &str) -> (Url, JoinHandle<String>) {
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = format!(
            "http://{}/secret-token/basic.ics",
            server.local_addr().unwrap()
        );
        let answer = format!(
            "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        );
        let asked = thread::spawn(move || {
            let (mut stream, _) = server.accept().unwrap();
            let mut request = [0; 2048];
            let read = stream.read(&mut request).unwrap();
            stream.write_all(answer.as_bytes()).unwrap();
            String::from_utf8_lossy(&request[..read]).into_owned()
        });
        (Url::parse(&address).unwrap(), asked)
    }

    /// A calendar of its own, with a key store that is only in memory.
    fn calendar<'a>(folder: &Path, kept: &'a Mutex<Kept>) -> Calendar<'a> {
        let secret = Entry::new_with_credential(Box::new(MockCredential::default()));
        Calendar {
            folder: folder.to_owned(),
            secret: Some(secret),
            kept,
        }
    }

    fn break_the_key_store(calendar: &Calendar) {
        let secret = calendar.secret.as_ref().unwrap();
        let broken = keyring::Error::NoStorageAccess("locked".into());
        secret
            .get_credential()
            .downcast_ref::<MockCredential>()
            .unwrap()
            .set_error(broken);
    }

    fn nobody(_: Url) -> Result<String, String> {
        panic!("the address is not asked")
    }

    #[test]
    fn only_addresses_that_keep_the_secret_are_taken() {
        assert_eq!(checked(&format!("  {ADDRESS} ")).unwrap().as_str(), ADDRESS);
        let apple = ADDRESS.replace("https", "webcal");
        assert_eq!(checked(&apple).unwrap().as_str(), ADDRESS);
        let long = format!("{ADDRESS}?{}", "a".repeat(1200));
        for bad in [
            "",
            "calendar",
            "http://calendar.example.com/basic.ics",
            "file:///C:/calendar.ics",
            "https://ada:word@example.com/basic.ics",
            &long,
        ] {
            assert_eq!(checked(bad).unwrap_err(), NO_ADDRESS, "{bad}");
        }
    }

    #[test]
    fn a_calendar_is_read_and_anything_else_is_not() {
        let client = Client::new();
        let (address, asked) = answers("200 OK", CALENDAR);
        assert_eq!(download(&client, address).unwrap(), CALENDAR);
        assert_eq!(
            asked.join().unwrap().lines().next(),
            Some("GET /secret-token/basic.ics HTTP/1.1")
        );
        let (address, _) = answers("200 OK", "<html>Sign in</html>");
        assert_eq!(download(&client, address).unwrap_err(), NO_CALENDAR);
        let (address, _) = answers("404 Not Found", CALENDAR);
        let refused = download(&client, address).unwrap_err();
        assert_eq!(refused, "The calendar refused the address (HTTP 404).");
        let endless = std::io::repeat(b' ');
        assert_eq!(text_of(endless).unwrap_err(), TOO_LARGE);
    }

    #[test]
    fn no_error_gives_the_address_away() {
        let free = TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap();
        let address = Url::parse(&format!("http://{free}/secret-token/")).unwrap();
        let error = download(&Client::new(), address.clone()).unwrap_err();
        assert_eq!(error, NO_ANSWER);
        // The real one does not even ask without encryption.
        let error = download(&client().unwrap(), address).unwrap_err();
        assert_eq!(error, NO_ANSWER);
    }

    #[test]
    fn another_host_is_not_told_the_address() {
        let (moved, asked) = answers("200 OK", CALENDAR);
        let moved = moved.join("/moved.ics").unwrap();
        let (address, _) = answers(&format!("302 Found\r\nLocation: {moved}"), "");
        let client = asking(LONGEST).build().unwrap();
        assert_eq!(download(&client, address).unwrap(), CALENDAR);
        let asked = asked.join().unwrap();
        assert!(asked.starts_with("GET /moved.ics "), "{asked}");
        assert!(!asked.contains("secret-token"), "{asked}");
    }

    #[test]
    fn a_server_that_sends_slowly_is_given_up() {
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = format!("http://{}/", server.local_addr().unwrap());
        // Two seconds for the calendar, but never long without a part of it.
        thread::spawn(move || {
            let (mut stream, _) = server.accept().unwrap();
            let _ = stream.read(&mut [0; 2048]);
            let length = CALENDAR.len();
            let _ = write!(
                stream,
                "HTTP/1.1 200 OK\r\nContent-Length: {length}\r\n\r\n"
            );
            for byte in CALENDAR.bytes() {
                thread::sleep(Duration::from_millis(50));
                let _ = stream.write_all(&[byte]);
            }
        });
        let client = asking(Duration::from_millis(600)).build().unwrap();
        assert!(download(&client, Url::parse(&address).unwrap()).is_err());
    }

    #[test]
    fn a_file_is_known_by_its_name_and_missed_when_it_is_gone() {
        let folder = tempfile::tempdir().unwrap();
        let folder = folder.path();
        let kept = Mutex::default();
        let calendar = calendar(folder, &kept);
        assert_eq!(calendar.state(), None);
        assert_eq!(calendar.read(true, nobody), Ok(None));
        let path = folder.join("work.ics");
        std::fs::write(&path, "nothing").unwrap();
        assert_eq!(calendar.use_file(path.clone()).unwrap_err(), NO_CALENDAR);
        assert_eq!(calendar.state(), None);

        let text = format!("\u{feff}{CALENDAR}");
        std::fs::write(&path, &text).unwrap();
        calendar.use_file(path.clone()).unwrap();
        let file = |found| {
            let name = "work.ics".into();
            Some(CalendarState::File { name, found })
        };
        assert_eq!(calendar.state(), file(true));
        // It is on this computer: "Local only" changes nothing.
        assert_eq!(calendar.read(false, nobody), Ok(Some(text)));
        std::fs::remove_file(&path).unwrap();
        assert_eq!(calendar.state(), file(false));
        assert_eq!(calendar.read(false, nobody).unwrap_err(), FILE_GONE);
        calendar.forget().unwrap();
        calendar.forget().unwrap();
        assert_eq!(calendar.state(), None);
    }

    #[test]
    fn an_address_shows_only_where_it_is_and_is_asked_when_it_may_be() {
        let folder = tempfile::tempdir().unwrap();
        let kept = Mutex::default();
        let calendar = calendar(folder.path(), &kept);
        let address = checked(ADDRESS).unwrap();
        calendar.use_address(&address, CALENDAR.into(), 0).unwrap();
        assert_eq!(
            calendar.state(),
            Some(CalendarState::Address {
                host: "calendar.example.com".into()
            })
        );
        let written = std::fs::read_to_string(folder.path().join(FILE)).unwrap();
        assert_eq!(written, r#"{"host":"calendar.example.com"}"#);
        // It was asked a moment ago.
        assert_eq!(calendar.read(true, nobody), Ok(Some(CALENDAR.into())));
        assert_eq!(calendar.read(false, nobody), Ok(None));
        calendar.kept().last = None;
        assert_eq!(calendar.read(false, nobody), Ok(None));
        let newer = |asked: Url| {
            assert_eq!(asked.as_str(), ADDRESS);
            Ok("newer".into())
        };
        assert_eq!(calendar.read(true, newer), Ok(Some("newer".into())));
        assert_eq!(calendar.read(true, nobody), Ok(Some("newer".into())));

        // A file takes its place, and the address is forgotten.
        let path = folder.path().join("work.ics");
        std::fs::write(&path, CALENDAR).unwrap();
        calendar.use_file(path).unwrap();
        assert!(calendar.kept().last.is_none());
        assert!(calendar.address().is_err());
    }

    #[test]
    fn a_calendar_that_was_forgotten_meanwhile_does_not_come_back() {
        let folder = tempfile::tempdir().unwrap();
        let kept = Mutex::default();
        let calendar = calendar(folder.path(), &kept);
        let address = checked(ADDRESS).unwrap();
        calendar.use_address(&address, CALENDAR.into(), 0).unwrap();
        calendar.kept().last = None;
        // All data is deleted while the address answers.
        let read = calendar.read(true, |_| {
            calendar.forget().unwrap();
            Ok(CALENDAR.into())
        });
        assert_eq!(read, Ok(None));
        assert!(calendar.kept().last.is_none());
        // The same while a new address is tried.
        let changes = calendar.kept().changes;
        calendar.forget().unwrap();
        assert!(calendar
            .use_address(&address, CALENDAR.into(), changes)
            .is_err());
        assert_eq!(calendar.state(), None);
        assert!(calendar.address().is_err());
    }

    #[test]
    fn a_key_store_that_does_not_work_matters_only_for_an_address() {
        let folder = tempfile::tempdir().unwrap();
        let kept = Mutex::default();
        let mut calendar = calendar(folder.path(), &kept);
        let address = checked(ADDRESS).unwrap();
        calendar.use_address(&address, CALENDAR.into(), 0).unwrap();
        break_the_key_store(&calendar);
        // Still there, so it is said, and tried again the next time.
        assert_eq!(calendar.forget().unwrap_err(), NO_STORE);
        assert!(calendar.state().is_some());
        calendar.forget().unwrap();
        assert_eq!(calendar.state(), None);

        break_the_key_store(&calendar);
        calendar.forget().unwrap();
        calendar.secret = None;
        let changes = calendar.kept().changes;
        let refused = calendar.use_address(&address, CALENDAR.into(), changes);
        assert_eq!(refused.unwrap_err(), NO_STORE);
        assert_eq!(calendar.state(), None);
        let path = folder.path().join("work.ics");
        std::fs::write(&path, CALENDAR).unwrap();
        calendar.use_file(path).unwrap();
        assert!(calendar.state().is_some());
        calendar.forget().unwrap();
    }
}
