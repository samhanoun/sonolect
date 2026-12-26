//! Notices that another app begins a call, so that Sonolect can ask whether
//! to record it. It never records by itself, and it only looks while the user
//! wants to be asked.
//!
//! An app in a call has a microphone open. Windows keeps a list of the sounds
//! of every device and says which are active
//! (<https://learn.microsoft.com/windows/win32/api/audiopolicy/nn-audiopolicy-iaudiosessionenumerator>
//! and
//! <https://learn.microsoft.com/windows/win32/api/audiopolicy/nf-audiopolicy-iaudiosessioncontrol-getstate>).
//! The microphone itself is not opened, and what the app is called goes to
//! the page and nowhere else.
#![cfg_attr(not(target_os = "windows"), allow(dead_code))]
use std::{
    collections::HashMap,
    time::{Duration, Instant},
};

/// How often the list is read.
const LOOK_EVERY: Duration = Duration::from_secs(3);
/// An app that tries the microphone, for its settings say, is no call yet.
const LONG_ENOUGH: Duration = Duration::from_secs(5);
/// Some apps let go of the microphone while the user is muted. After this
/// long, it is another call.
const OVER_AFTER: Duration = Duration::from_secs(60);

/// What is known of an app that uses the microphone.
struct Use {
    since: Instant,
    last: Instant,
    asked: bool,
}

#[derive(Default)]
struct Watch(HashMap<String, Use>);

impl Watch {
    /// Takes note of who uses the microphone now. Returns the app that has
    /// just begun a call, once for each call.
    fn look(&mut self, using: &[String], now: Instant) -> Option<String> {
        self.0
            .retain(|_, used| now.duration_since(used.last) < OVER_AFTER);
        for app in using {
            let used = self.0.entry(app.clone()).or_insert(Use {
                since: now,
                last: now,
                asked: false,
            });
            // It had let go: the seconds count from here.
            if !used.asked && now.duration_since(used.last) > 2 * LOOK_EVERY {
                used.since = now;
            }
            used.last = now;
        }
        let (app, used) = self
            .0
            .iter_mut()
            .filter(|(_, used)| !used.asked && used.last == now)
            .find(|(_, used)| now.duration_since(used.since) >= LONG_ENOUGH)?;
        used.asked = true;
        Some(app.clone())
    }
}

#[cfg(target_os = "windows")]
mod watching {
    use super::{Watch, LOOK_EVERY};
    use crate::{media::WindowsSound, streaming, target};
    use std::sync::{
        mpsc::{self, RecvTimeoutError, Sender},
        Mutex,
    };
    use std::time::Instant;
    use tauri::Emitter;

    /// Dropped to end the thread that looks.
    static WATCHING: Mutex<Option<Sender<()>>> = Mutex::new(None);

    pub fn set(app: tauri::AppHandle, on: bool) {
        let Ok(mut watching) = WATCHING.lock() else {
            return;
        };
        if !on {
            *watching = None;
            return;
        }
        if watching.is_some() {
            return;
        }
        let (open, closed) = mpsc::channel::<()>();
        *watching = Some(open);
        std::thread::spawn(move || {
            // Its COM objects stay on this thread.
            let sound = WindowsSound::new();
            let mut watch = Watch::default();
            while closed.recv_timeout(LOOK_EVERY) == Err(RecvTimeoutError::Timeout) {
                let mut using: Vec<String> = sound
                    .listeners()
                    .into_iter()
                    .filter_map(target::name_of)
                    .collect();
                using.sort();
                using.dedup();
                let begun = watch.look(&using, Instant::now());
                if let Some(name) = begun.filter(|_| !streaming::calls::is_on()) {
                    let _ = app.emit("call-noticed", name);
                }
            }
        });
    }
}

/// Starts or stops looking for calls of other apps. `call-noticed` names the
/// app. Only Windows says who uses the microphone.
#[tauri::command(async)]
pub fn watch_for_calls(app: tauri::AppHandle, on: bool) {
    #[cfg(target_os = "windows")]
    watching::set(app, on);
    #[cfg(not(target_os = "windows"))]
    let _ = (app, on);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn apps(names: &[&str]) -> Vec<String> {
        names.iter().map(|name| (*name).to_owned()).collect()
    }

    /// Looks every three seconds, as long as `using` says, from `start` on.
    fn looks(watch: &mut Watch, start: Instant, using: &[&[&str]]) -> Vec<Option<String>> {
        using
            .iter()
            .enumerate()
            .map(|(count, names)| watch.look(&apps(names), start + LOOK_EVERY * count as u32))
            .collect()
    }

    #[test]
    fn asks_once_for_an_app_that_keeps_the_microphone() {
        let found = looks(
            &mut Watch::default(),
            Instant::now(),
            &[&[], &["Meet"], &["Meet"], &["Meet"], &["Meet"], &["Meet"]],
        );
        assert_eq!(found[..3], [None, None, None]);
        assert_eq!(found[3].as_deref(), Some("Meet"));
        assert_eq!(found[4..], [None, None]);
    }

    #[test]
    fn a_short_try_of_the_microphone_is_no_call() {
        let found = looks(
            &mut Watch::default(),
            Instant::now(),
            &[&["Settings"], &[], &[], &[], &["Settings"], &["Settings"]],
        );
        assert!(found.iter().all(Option::is_none));
    }

    #[test]
    fn a_muted_user_is_in_the_same_call_and_an_hour_later_it_is_another() {
        let start = Instant::now();
        let mut watch = Watch::default();
        let call: &[&[&str]] = &[&["Meet"], &["Meet"], &["Meet"]];
        assert_eq!(looks(&mut watch, start, call)[2].as_deref(), Some("Meet"));
        let muted = start + Duration::from_secs(40);
        assert!(looks(&mut watch, muted, call).iter().all(Option::is_none));
        let later = start + Duration::from_secs(3_600);
        assert_eq!(looks(&mut watch, later, call)[2].as_deref(), Some("Meet"));
    }

    #[test]
    fn two_apps_are_two_calls() {
        let found = looks(
            &mut Watch::default(),
            Instant::now(),
            &[&["A"], &["A", "B"], &["A", "B"], &["A", "B"], &["A", "B"]],
        );
        let asked: Vec<_> = found.into_iter().flatten().collect();
        assert_eq!(asked, ["A", "B"]);
    }
}
