//! Keeps other apps quiet while a dictation is recorded: pauses what plays,
//! or mutes the apps that make a sound, and puts back what was there. Never
//! Sonolect's own sounds, nor an app that uses the microphone itself: that is
//! a call. The page decides when (`mediaWhileDictating.ts`).

use serde::Deserialize;
use tauri::{AppHandle, Runtime};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum How {
    Pause,
    Mute,
}

/// A dictation is starting. Not `async`, so that it is in line before the
/// `media_restore` that follows it; the work itself is done elsewhere and
/// never holds up the recording.
#[tauri::command]
pub fn media_quiet(how: How) {
    quiet::begin(how);
}

/// The recording is over, however it ended.
#[tauri::command]
pub fn media_restore() {
    quiet::restore();
}

/// Sonolect starts: apps that it muted and could not give back, since it was
/// ended by force, are heard again. What it had paused stays so: music that
/// starts by itself much later would be a surprise.
pub fn after_crash<R: Runtime>(app: &AppHandle<R>) {
    quiet::after_crash(app);
}

/// Sonolect ends, perhaps in the middle of a dictation.
pub fn before_exit() {
    quiet::before_exit();
}

#[cfg(not(target_os = "windows"))]
mod quiet {
    use super::{AppHandle, How, Runtime};

    /// Only offered on Windows.
    pub fn begin(_how: How) {}
    pub fn restore() {}
    pub fn after_crash<R: Runtime>(_app: &AppHandle<R>) {}
    pub fn before_exit() {}
}

#[cfg(target_os = "windows")]
mod quiet {
    use super::windows_sound::WindowsSound;
    use super::{AppHandle, How, Runtime};
    use serde::{Deserialize, Serialize};
    use std::collections::HashSet;
    use std::path::PathBuf;
    use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
    use std::sync::OnceLock;
    use std::time::{Duration, Instant};
    use tauri::Manager;

    /// The apps that are muted now, for the next start after a crash.
    const NOTE_FILE: &str = "muted-apps.json";
    /// A player says "paused" for a moment after it was told to go on. A
    /// dictation that follows at once must pause it again all the same.
    const JUST_RESUMED: Duration = Duration::from_secs(3);
    /// How often Sonolect looks whether an app that was closed while it was
    /// muted is there again.
    const LOOK_AGAIN: Duration = Duration::from_secs(5);

    /// An app's sound in the volume mixer. `instance` is this very one, `app`
    /// is the same after the app was started again, and so is its muting.
    #[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
    pub struct AppSound {
        pub instance: String,
        pub app: String,
    }

    /// What Windows can do, apart from the bookkeeping, which has tests.
    pub trait Sound {
        /// A media player. Two windows of one browser are two of them.
        type Player: Clone;
        /// The ones that play now.
        fn playing(&self) -> Vec<Self::Player>;
        fn pause(&self, player: &Self::Player) -> bool;
        fn resume(&self, player: &Self::Player);
        /// The other apps that make a sound now and are not muted.
        fn audible(&self) -> Vec<AppSound>;
        fn mute(&self, sound: &AppSound);
        /// False when the app is not there at the moment.
        fn unmute(&self, sound: &AppSound) -> bool;
    }

    /// What Sonolect made quiet, and only that is given back.
    struct Quiet<S: Sound> {
        sound: S,
        note: Option<PathBuf>,
        paused: Vec<S::Player>,
        resumed: Option<(Instant, Vec<S::Player>)>,
        muted: Vec<AppSound>,
    }

    impl<S: Sound> Quiet<S> {
        fn new(sound: S) -> Self {
            Quiet {
                sound,
                note: None,
                paused: Vec::new(),
                resumed: None,
                muted: Vec::new(),
            }
        }

        /// Asked for again before it was given back, it adds what is new and
        /// keeps what it knows.
        fn begin(&mut self, how: How, now: Instant) {
            match how {
                How::Pause => self.pause(now),
                How::Mute => self.mute(),
            }
        }

        fn pause(&mut self, now: Instant) {
            let mut players = self.sound.playing();
            if let Some((at, resumed)) = self.resumed.take() {
                if now.duration_since(at) < JUST_RESUMED {
                    players.extend(resumed);
                }
            }
            // One that is in here twice is told to go on twice: no harm.
            players.retain(|player| self.sound.pause(player));
            self.paused.append(&mut players);
        }

        fn mute(&mut self) {
            let new: Vec<AppSound> = self
                .sound
                .audible()
                .into_iter()
                .filter(|sound| !self.muted.contains(sound))
                .collect();
            if new.is_empty() {
                return;
            }
            self.muted.extend(new.iter().cloned());
            // Noted first: a crash in between leaves nothing muted for good.
            self.save_note();
            for sound in &new {
                self.sound.mute(sound);
            }
        }

        fn restore(&mut self, now: Instant) {
            if !self.paused.is_empty() {
                let paused = std::mem::take(&mut self.paused);
                for player in &paused {
                    self.sound.resume(player);
                }
                self.resumed = Some((now, paused));
            }
            self.unmute();
        }

        fn unmute(&mut self) {
            if self.muted.is_empty() {
                return;
            }
            // Windows keeps an app muted that was closed meanwhile. It is
            // given back when it is there again, once for each app.
            let before = self.muted.len();
            let mut waiting = HashSet::new();
            let sound = &self.sound;
            self.muted
                .retain(|muted| !sound.unmute(muted) && waiting.insert(muted.app.clone()));
            if self.muted.len() != before {
                self.save_note();
            }
        }

        fn after_crash(&mut self, note: PathBuf, now: Instant) {
            if let Some(muted) = std::fs::read(&note)
                .ok()
                .and_then(|json| serde_json::from_slice::<Vec<AppSound>>(&json).ok())
            {
                self.muted.extend(muted);
            }
            self.note = Some(note);
            self.restore(now);
        }

        fn save_note(&self) {
            let Some(note) = &self.note else { return };
            if self.muted.is_empty() {
                let _ = std::fs::remove_file(note);
            } else if let Ok(json) = serde_json::to_vec(&self.muted) {
                let _ = std::fs::write(note, json);
            }
        }
    }

    enum Job {
        Begin(How),
        Restore,
        AfterCrash(PathBuf),
        End(Sender<()>),
    }

    static WORKER: OnceLock<Sender<Job>> = OnceLock::new();

    /// One thread does it all, in the order it was asked for. Between two
    /// dictations it looks for the apps it still has to give back.
    fn work<S: Sound>(jobs: &Receiver<Job>, quiet: &mut Quiet<S>, look_again: Duration) {
        let mut dictating = false;
        loop {
            let job = if dictating || quiet.muted.is_empty() {
                jobs.recv().map_err(RecvTimeoutError::from)
            } else {
                jobs.recv_timeout(look_again)
            };
            let now = Instant::now();
            match job {
                Err(RecvTimeoutError::Timeout) => quiet.unmute(),
                Err(RecvTimeoutError::Disconnected) => return,
                Ok(Job::Begin(how)) => {
                    dictating = true;
                    quiet.begin(how, now);
                }
                Ok(Job::Restore) => {
                    dictating = false;
                    quiet.restore(now);
                }
                Ok(Job::AfterCrash(note)) => quiet.after_crash(note, now),
                Ok(Job::End(done)) => {
                    dictating = false;
                    quiet.restore(now);
                    let _ = done.send(());
                }
            }
        }
    }

    fn ask(job: Job) {
        let worker = WORKER.get_or_init(|| {
            let (jobs, queue) = channel();
            std::thread::spawn(move || {
                work(&queue, &mut Quiet::new(WindowsSound::new()), LOOK_AGAIN);
            });
            jobs
        });
        let _ = worker.send(job);
    }

    pub fn begin(how: How) {
        ask(Job::Begin(how));
    }

    pub fn restore() {
        // Nothing was made quiet when nobody works here yet.
        if WORKER.get().is_some() {
            ask(Job::Restore);
        }
    }

    pub fn after_crash<R: Runtime>(app: &AppHandle<R>) {
        if let Ok(folder) = app.path().app_local_data_dir() {
            let _ = std::fs::create_dir_all(&folder);
            ask(Job::AfterCrash(folder.join(NOTE_FILE)));
        }
    }

    pub fn before_exit() {
        if WORKER.get().is_some() {
            let (done, ended) = channel();
            ask(Job::End(done));
            let _ = ended.recv_timeout(Duration::from_secs(2));
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;
        use std::cell::{Cell, RefCell};

        /// A computer with a few apps on it and no sound at all.
        #[derive(Default)]
        struct Pretend {
            playing: RefCell<Vec<String>>,
            /// What makes a sound, and whether it is muted.
            apps: RefCell<Vec<(AppSound, bool)>>,
            /// How often the apps are looked for before they are there.
            away: Cell<u32>,
        }

        fn app(name: &str, instance: u32) -> AppSound {
            AppSound {
                instance: format!("{name}|{instance}"),
                app: name.to_owned(),
            }
        }

        impl Pretend {
            fn with(apps: &[(AppSound, bool)]) -> Self {
                Pretend {
                    apps: RefCell::new(apps.to_vec()),
                    ..Default::default()
                }
            }

            fn muted(&self) -> Vec<bool> {
                self.apps.borrow().iter().map(|(_, muted)| *muted).collect()
            }

            fn set(&self, wanted: impl Fn(&AppSound) -> bool, muted: bool) -> bool {
                let mut found = false;
                for (app, state) in self.apps.borrow_mut().iter_mut() {
                    if wanted(app) {
                        *state = muted;
                        found = true;
                    }
                }
                found
            }
        }

        impl Sound for Pretend {
            type Player = String;
            fn playing(&self) -> Vec<String> {
                self.playing.borrow().clone()
            }
            fn pause(&self, player: &String) -> bool {
                self.playing.borrow_mut().retain(|name| name != player);
                player != "stubborn"
            }
            fn resume(&self, player: &String) {
                self.playing.borrow_mut().push(player.clone());
            }
            fn audible(&self) -> Vec<AppSound> {
                let apps = self.apps.borrow();
                apps.iter()
                    .filter(|(_, muted)| !muted)
                    .map(|(app, _)| app.clone())
                    .collect()
            }
            fn mute(&self, sound: &AppSound) {
                self.set(|app| app == sound, true);
            }
            fn unmute(&self, sound: &AppSound) -> bool {
                if self.away.get() > 0 {
                    self.away.set(self.away.get() - 1);
                    return false;
                }
                self.set(|app| app == sound, false) || self.set(|app| app.app == sound.app, false)
            }
        }

        #[test]
        fn only_what_played_goes_on() {
            let now = Instant::now();
            let mut quiet = Quiet::new(Pretend::default());
            *quiet.sound.playing.borrow_mut() = vec!["music".into(), "stubborn".into()];
            quiet.begin(How::Pause, now);
            assert!(quiet.sound.playing().is_empty());
            quiet.restore(now);
            assert_eq!(quiet.sound.playing(), ["music"]);
            // Paused by the user meanwhile: it stays so after the next one.
            quiet.sound.playing.borrow_mut().clear();
            quiet.begin(How::Pause, now + JUST_RESUMED);
            quiet.restore(now + JUST_RESUMED);
            assert!(quiet.sound.playing().is_empty());
        }

        #[test]
        fn a_dictation_right_after_another_pauses_again() {
            let now = Instant::now();
            let mut quiet = Quiet::new(Pretend::default());
            quiet.sound.playing.borrow_mut().push("music".into());
            quiet.begin(How::Pause, now);
            quiet.restore(now);
            // It was told to go on, and does not say so yet.
            quiet.sound.playing.borrow_mut().clear();
            quiet.begin(How::Pause, now + Duration::from_millis(80));
            assert_eq!(quiet.paused, ["music"]);
            quiet.restore(now + Duration::from_secs(9));
            assert_eq!(quiet.sound.playing(), ["music"]);
        }

        #[test]
        fn what_was_muted_before_stays_muted() {
            let now = Instant::now();
            let mut quiet = Quiet::new(Pretend::with(&[
                (app("music", 1), false),
                (app("game", 1), true),
            ]));
            quiet.begin(How::Mute, now);
            // Started twice: the second time nothing is taken for the usual.
            quiet.begin(How::Mute, now);
            assert_eq!(quiet.sound.muted(), [true, true]);
            quiet.restore(now);
            assert_eq!(quiet.sound.muted(), [false, true]);
            quiet.restore(now);
            assert_eq!(quiet.sound.muted(), [false, true]);
        }

        #[test]
        fn an_app_closed_meanwhile_is_given_back_when_it_returns() {
            let now = Instant::now();
            let mut quiet = Quiet::new(Pretend::with(&[(app("music", 1), false)]));
            quiet.begin(How::Mute, now);
            quiet.sound.apps.borrow_mut().clear();
            quiet.restore(now);
            assert_eq!(quiet.muted.len(), 1);
            // Windows remembers that it was muted.
            quiet.sound.apps.borrow_mut().push((app("music", 2), true));
            quiet.restore(now);
            assert_eq!(quiet.sound.muted(), [false]);
            assert!(quiet.muted.is_empty());
        }

        #[test]
        fn an_app_that_comes_back_is_heard_without_another_dictation() {
            let muted_after = |jobs: Vec<Job>| {
                let mut quiet = Quiet::new(Pretend::with(&[(app("music", 1), false)]));
                quiet.sound.away.set(2);
                let (asks, queue) = channel();
                for job in jobs {
                    asks.send(job).unwrap();
                }
                let open = std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_millis(300));
                    drop(asks);
                });
                work(&queue, &mut quiet, Duration::from_millis(5));
                open.join().unwrap();
                quiet.sound.muted()
            };
            assert_eq!(
                muted_after(vec![Job::Begin(How::Mute), Job::Restore]),
                [false]
            );
            // Not in the middle of one.
            assert_eq!(muted_after(vec![Job::Begin(How::Mute)]), [true]);
        }

        #[test]
        fn a_crash_leaves_nothing_muted() {
            let now = Instant::now();
            let folder = tempfile::tempdir().unwrap();
            let note = folder.path().join(NOTE_FILE);
            let mut crashed = Quiet::new(Pretend::with(&[
                (app("music", 1), false),
                (app("game", 1), true),
            ]));
            crashed.after_crash(note.clone(), now);
            assert!(!note.exists());
            crashed.begin(How::Mute, now);
            assert!(note.exists());

            let mut next = Quiet::new(crashed.sound);
            next.after_crash(note.clone(), now);
            assert_eq!(next.sound.muted(), [false, true]);
            assert!(!note.exists());
        }

        #[test]
        fn a_damaged_note_is_no_harm() {
            let folder = tempfile::tempdir().unwrap();
            let note = folder.path().join(NOTE_FILE);
            std::fs::write(&note, b"[{\"instance\":").unwrap();
            let mut quiet = Quiet::new(Pretend::default());
            quiet.after_crash(note, Instant::now());
            assert!(quiet.muted.is_empty());
        }
    }
}

#[cfg(target_os = "windows")]
pub use windows_sound::WindowsSound;

#[cfg(target_os = "windows")]
mod windows_sound {
    use super::quiet::{AppSound, Sound};
    use std::collections::{HashMap, HashSet};
    use std::sync::mpsc::channel;
    use std::time::Duration;
    use windows::core::{Interface, Result, PWSTR};
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession as Player,
        GlobalSystemMediaTransportControlsSessionManager as Players,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
    };
    use windows::Win32::Foundation::{CloseHandle, S_OK};
    use windows::Win32::Media::Audio::{
        eCapture, eRender, AudioSessionStateActive, EDataFlow, IAudioSessionControl2,
        IAudioSessionManager2, IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator,
        DEVICE_STATE_ACTIVE,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, COINIT_MULTITHREADED,
    };
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };

    const PATIENCE: Duration = Duration::from_secs(1);

    /// To be used on the thread it was made on.
    pub struct WindowsSound;

    impl WindowsSound {
        pub fn new() -> Self {
            // SAFETY: this thread is ours and keeps COM until it ends. A
            // failure shows in the calls below, which then find nothing.
            let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
            WindowsSound
        }
    }

    impl Sound for WindowsSound {
        type Player = Player;

        fn playing(&self) -> Vec<Player> {
            let mut players = players().unwrap_or_default();
            players.retain(|player| status(player) == Some(Status::Playing) && !is_ours(player));
            players
        }

        fn pause(&self, player: &Player) -> bool {
            // One that does not answer in time may still pause, and has to be
            // told to go on afterwards. To one that did not, that is nothing.
            player
                .TryPauseAsync()
                .is_ok_and(|asked| answer(|done| asked.when(done)) != Some(false))
        }

        fn resume(&self, player: &Player) {
            // One that was stopped or closed meanwhile is left alone. Asked
            // too early, a player still says that it plays: told all the same.
            if matches!(
                status(player),
                None | Some(Status::Closed | Status::Stopped)
            ) {
                return;
            }
            if let Ok(asked) = player.TryPlayAsync() {
                answer(|done| asked.when(done));
            }
        }

        fn audible(&self) -> Vec<AppSound> {
            let parents = parents();
            let ours = |process: u32| descends(process, std::process::id(), &parents);
            // An app that listens to the microphone too is in a call.
            let calls = on_the_microphone(&ours);
            sessions(eRender)
                .iter()
                .filter(|session| is_active(session) && !is_system(session))
                .filter(|session| {
                    process(session).is_some_and(|id| !ours(id) && !calls.contains(&id))
                })
                .filter(|session| is_muted(session) == Some(false))
                .filter_map(identity)
                .collect()
        }

        fn mute(&self, sound: &AppSound) {
            for session in sessions(eRender) {
                if identity(&session).as_ref() == Some(sound) {
                    set_muted(&session, true);
                }
            }
        }

        fn unmute(&self, sound: &AppSound) -> bool {
            let sessions: Vec<_> = sessions(eRender)
                .into_iter()
                .filter_map(|session| identity(&session).map(|found| (session, found)))
                .collect();
            let give_back = |same: &dyn Fn(&AppSound) -> bool| {
                sessions
                    .iter()
                    .filter(|(_, found)| same(found))
                    .filter(|(session, _)| set_muted(session, false))
                    .count()
                    > 0
            };
            give_back(&|found| found == sound) || give_back(&|found| found.app == sound.app)
        }
    }

    /// The processes that have a microphone open, without those that are
    /// `ours`.
    fn on_the_microphone(ours: &dyn Fn(u32) -> bool) -> HashSet<u32> {
        sessions(eCapture)
            .iter()
            .filter(|session| is_active(session))
            .filter_map(process)
            .filter(|process| !ours(*process))
            .collect()
    }

    impl WindowsSound {
        /// The processes of other apps that listen to a microphone right now.
        pub fn listeners(&self) -> HashSet<u32> {
            let parents = parents();
            on_the_microphone(&|process| descends(process, std::process::id(), &parents))
        }
    }

    /// Waits for what a player answers, but not for one that hangs.
    fn answer<T: Send + 'static>(
        ask: impl FnOnce(Box<dyn FnOnce(Result<T>) + Send>) -> Result<()>,
    ) -> Option<T> {
        let (done, answered) = channel();
        ask(Box::new(move |result| {
            let _ = done.send(result);
        }))
        .ok()?;
        answered.recv_timeout(PATIENCE).ok()?.ok()
    }

    fn players() -> Option<Vec<Player>> {
        let asked = Players::RequestAsync().ok()?;
        let players = answer(|done| asked.when(done))?;
        Some(players.GetSessions().ok()?.into_iter().collect())
    }

    fn is_ours(player: &Player) -> bool {
        player
            .SourceAppUserModelId()
            .is_ok_and(|id| id.to_string().to_lowercase().contains("sonolect"))
    }

    fn status(player: &Player) -> Option<Status> {
        player.GetPlaybackInfo().ok()?.PlaybackStatus().ok()
    }

    /// The sounds in the volume mixer of every playback device (or what every
    /// microphone is used by): not each app plays on the default one.
    fn sessions(flow: EDataFlow) -> Vec<IAudioSessionControl2> {
        let mut found = Vec::new();
        // SAFETY: plain COM calls on objects that live as long as they are
        // used, on a thread that has COM.
        let _ = unsafe { add_sessions(flow, &mut found) };
        found
    }

    unsafe fn add_sessions(flow: EDataFlow, found: &mut Vec<IAudioSessionControl2>) -> Result<()> {
        let devices: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
        let devices = devices.EnumAudioEndpoints(flow, DEVICE_STATE_ACTIVE)?;
        for index in 0..devices.GetCount()? {
            // One that is unplugged right now does not cost the others.
            let Ok(sessions) = devices
                .Item(index)
                .and_then(|device| device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None))
                .and_then(|manager| manager.GetSessionEnumerator())
            else {
                continue;
            };
            for index in 0..sessions.GetCount().unwrap_or(0) {
                if let Ok(session) = sessions
                    .GetSession(index)
                    .and_then(|session| session.cast::<IAudioSessionControl2>())
                {
                    found.push(session);
                }
            }
        }
        Ok(())
    }

    fn is_active(session: &IAudioSessionControl2) -> bool {
        // SAFETY: a COM call on a live object, as in the functions below.
        unsafe { session.GetState() }.is_ok_and(|state| state == AudioSessionStateActive)
    }

    fn is_system(session: &IAudioSessionControl2) -> bool {
        unsafe { session.IsSystemSoundsSession() == S_OK }
    }

    fn process(session: &IAudioSessionControl2) -> Option<u32> {
        unsafe { session.GetProcessId() }.ok()
    }

    fn identity(session: &IAudioSessionControl2) -> Option<AppSound> {
        unsafe {
            Some(AppSound {
                instance: take_text(session.GetSessionInstanceIdentifier().ok()?)?,
                app: take_text(session.GetSessionIdentifier().ok()?)?,
            })
        }
    }

    /// # Safety
    /// `text` was given to us by COM and is not used after this.
    unsafe fn take_text(text: PWSTR) -> Option<String> {
        let copy = text.to_string().ok();
        CoTaskMemFree(Some(text.0.cast_const().cast()));
        copy
    }

    fn is_muted(session: &IAudioSessionControl2) -> Option<bool> {
        let volume = session.cast::<ISimpleAudioVolume>().ok()?;
        unsafe { volume.GetMute() }
            .ok()
            .map(|muted| muted.as_bool())
    }

    fn set_muted(session: &IAudioSessionControl2, muted: bool) -> bool {
        session
            .cast::<ISimpleAudioVolume>()
            .and_then(|volume| unsafe { volume.SetMute(muted, std::ptr::null()) })
            .is_ok()
    }

    /// Every process with the one that started it.
    fn parents() -> HashMap<u32, u32> {
        let mut parents = HashMap::new();
        // SAFETY: the entry says its own size, and the list is closed once.
        unsafe {
            let Ok(list) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
                return parents;
            };
            let mut entry = PROCESSENTRY32W {
                dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
                ..Default::default()
            };
            let mut more = Process32FirstW(list, &mut entry).is_ok();
            while more {
                parents.insert(entry.th32ProcessID, entry.th32ParentProcessID);
                more = Process32NextW(list, &mut entry).is_ok();
            }
            let _ = CloseHandle(list);
        }
        parents
    }

    /// Whether a process is `ancestor` or was started by it, over some steps:
    /// the web view that plays Sonolect's own sounds is a process of its own.
    fn descends(process: u32, ancestor: u32, parents: &HashMap<u32, u32>) -> bool {
        // An ended parent's number can be given out again and make a circle.
        std::iter::successors(Some(process), |id| parents.get(id).copied())
            .take(32)
            .any(|id| id == ancestor)
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn knows_its_own_family() {
            let parents = HashMap::from([(10, 4), (20, 10), (21, 20), (30, 4), (40, 41), (41, 40)]);
            assert!(descends(10, 10, &parents));
            assert!(descends(21, 10, &parents));
            assert!(!descends(30, 10, &parents));
            assert!(!descends(40, 10, &parents));
            assert!(!descends(99, 10, &parents));
        }

        /// Only looks: nothing is paused or muted.
        #[test]
        fn can_look_at_this_computer() {
            let sound = WindowsSound::new();
            let _ = (sound.playing(), sound.audible(), sound.listeners());
            assert!(parents().contains_key(&std::process::id()));
        }
    }
}
