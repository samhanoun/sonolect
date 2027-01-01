//! The shortcuts Windows cannot register as a hotkey: a modifier alone (Right
//! Ctrl), modifiers without another key (Ctrl+Win), Caps Lock and the mouse
//! buttons. Everything else goes through the global-shortcut plugin, which
//! also works while a window with administrator rights is in front.
//!
//! A thread of its own listens to the keyboard, only while such a shortcut is
//! set, and to the mouse only when one of them is a mouse button. Windows
//! drops a listener that answers late, so it decides and queues, nothing more.

/// Replaces the shortcuts to listen for and returns those that work. The main
/// window hears about them in `sonolect://shortcut` events. `recording` keeps
/// the Start menu closed while the user picks a new shortcut.
#[tauri::command(async)]
pub fn shortcut_hook_set(
    window: tauri::WebviewWindow,
    accelerators: Vec<String>,
    recording: bool,
) -> Vec<String> {
    #[cfg(target_os = "windows")]
    {
        use tauri::Manager;
        // The bubble has no shortcuts to set.
        if window.label() != listener::MAIN_LABEL {
            return Vec::new();
        }
        listener::set(window.app_handle().clone(), &accelerators, recording)
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (window, accelerators, recording);
        Vec::new()
    }
}

/// The page that set them is gone: every key and button reaches the other apps
/// again, until a new page sets its own.
pub fn let_go(app: &tauri::AppHandle) {
    #[cfg(target_os = "windows")]
    listener::set(app.clone(), &[], false);
    #[cfg(not(target_os = "windows"))]
    let _ = app;
}

/// What a key means to the shortcuts, apart from Windows itself.
#[cfg(target_os = "windows")]
mod keys {
    use serde::Serialize;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::*;

    const LEFT_CTRL: u8 = 1;
    const RIGHT_CTRL: u8 = 1 << 1;
    const LEFT_SHIFT: u8 = 1 << 2;
    const RIGHT_SHIFT: u8 = 1 << 3;
    const LEFT_ALT: u8 = 1 << 4;
    const RIGHT_ALT: u8 = 1 << 5;
    const LEFT_WIN: u8 = 1 << 6;
    const RIGHT_WIN: u8 = 1 << 7;
    const WIN: u8 = LEFT_WIN | RIGHT_WIN;
    /// Pressed alone, these open the Start menu or the menu of the app.
    const OPENS_A_MENU: u8 = WIN | LEFT_ALT | RIGHT_ALT;

    pub const MODIFIERS: [(u16, u8); 8] = [
        (VK_LCONTROL, LEFT_CTRL),
        (VK_RCONTROL, RIGHT_CTRL),
        (VK_LSHIFT, LEFT_SHIFT),
        (VK_RSHIFT, RIGHT_SHIFT),
        (VK_LMENU, LEFT_ALT),
        (VK_RMENU, RIGHT_ALT),
        (VK_LWIN, LEFT_WIN),
        (VK_RWIN, RIGHT_WIN),
    ];

    /// Another key pressed this soon after a modifier shortcut means the user
    /// is after a normal shortcut, such as Ctrl+Win+Left.
    const OTHER_KEY_CANCELS_MS: u32 = 1000;

    fn modifier_bit(key: u16) -> Option<u8> {
        MODIFIERS
            .iter()
            .find(|(modifier, _)| *modifier == key)
            .map(|(_, bit)| *bit)
    }

    pub fn is_mouse_button(key: u16) -> bool {
        [VK_MBUTTON, VK_XBUTTON1, VK_XBUTTON2].contains(&key)
    }

    #[derive(Clone, Debug, PartialEq)]
    pub struct Shortcut {
        accelerator: String,
        /// For each modifier, the keys that count as it.
        modifiers: Vec<u8>,
        /// None: the modifiers are the shortcut.
        pub key: Option<u16>,
    }

    impl Shortcut {
        /// Reads an accelerator as shortcuts.ts writes it.
        pub fn parse(accelerator: &str) -> Option<Self> {
            let mut modifiers = Vec::new();
            let mut key = None;
            for part in accelerator.split('+') {
                let name = part.replace(' ', "").to_ascii_lowercase();
                let modifier = match name.as_str() {
                    "commandorcontrol" => LEFT_CTRL | RIGHT_CTRL,
                    "shift" => LEFT_SHIFT | RIGHT_SHIFT,
                    "alt" => LEFT_ALT | RIGHT_ALT,
                    "win" => WIN,
                    "leftctrl" => LEFT_CTRL,
                    "rightctrl" => RIGHT_CTRL,
                    "leftalt" => LEFT_ALT,
                    "rightalt" => RIGHT_ALT,
                    _ => {
                        if key.replace(key_code(&name)?).is_some() {
                            return None;
                        }
                        continue;
                    }
                };
                modifiers.push(modifier);
            }
            Some(Self {
                accelerator: accelerator.to_owned(),
                modifiers,
                key,
            })
        }

        /// Whether Windows has no hotkey for it. The others are refused here:
        /// what is typed is never listened for key by key.
        pub fn needs_the_listener(&self) -> bool {
            let sided = |modifier: &u8| modifier.count_ones() == 1;
            match self.key {
                None => !self.modifiers.is_empty(),
                Some(VK_CAPITAL) => true,
                Some(key) => {
                    is_mouse_button(key)
                        || self.modifiers.contains(&WIN)
                        || self.modifiers.iter().any(sided)
                }
            }
        }

        fn has_its_modifiers(&self, held: u8) -> bool {
            self.modifiers.iter().all(|modifier| held & modifier != 0)
        }

        /// The modifiers of this shortcut are held, and no other.
        fn matches(&self, key: Option<u16>, held: u8) -> bool {
            self.key == key && self.has_its_modifiers(held) && held & !self.own_modifiers() == 0
        }

        fn own_modifiers(&self) -> u8 {
            self.modifiers.iter().fold(0, |all, one| all | one)
        }
    }

    fn key_code(name: &str) -> Option<u16> {
        if let [letter @ (b'a'..=b'z' | b'0'..=b'9')] = name.as_bytes() {
            // A virtual key is named after what the layout has on it.
            return Some(letter.to_ascii_uppercase().into());
        }
        let numbered = |prefix: &str, first: u16, from: u16, to: u16| {
            let number: u16 = name.strip_prefix(prefix)?.parse().ok()?;
            (from..=to)
                .contains(&number)
                .then(|| first + (number - from))
        };
        if let Some(code) =
            numbered("f", VK_F1, 1, 24).or_else(|| numbered("numpad", VK_NUMPAD0, 0, 9))
        {
            return Some(code);
        }
        Some(match name {
            "space" => VK_SPACE,
            "escape" => VK_ESCAPE,
            "enter" => VK_RETURN,
            "tab" => VK_TAB,
            "backspace" => VK_BACK,
            "delete" => VK_DELETE,
            "insert" => VK_INSERT,
            "up" => VK_UP,
            "down" => VK_DOWN,
            "left" => VK_LEFT,
            "right" => VK_RIGHT,
            "home" => VK_HOME,
            "end" => VK_END,
            "pageup" => VK_PRIOR,
            "pagedown" => VK_NEXT,
            "capslock" => VK_CAPITAL,
            "middlemouse" => VK_MBUTTON,
            "mouse4" => VK_XBUTTON1,
            "mouse5" => VK_XBUTTON2,
            _ => return None,
        })
    }

    #[derive(Clone, Copy, Debug, PartialEq, Serialize)]
    #[serde(rename_all = "lowercase")]
    pub enum State {
        Down,
        Up,
        /// It was the start of another shortcut, or Escape was pressed.
        Cancelled,
    }

    #[derive(Clone, Debug, PartialEq, Serialize)]
    #[serde(rename_all = "camelCase")]
    pub struct News {
        pub accelerator: String,
        pub state: State,
        /// When the key moved, not when the news arrives.
        pub at_ms: u32,
    }

    #[derive(Debug, Default, PartialEq)]
    pub struct Answer {
        /// The apps do not get this key.
        pub swallow: bool,
        /// The release of this Windows or Alt key was swallowed: it has to be
        /// released again after another key, or its menu opens.
        pub release: Option<u16>,
        pub news: Vec<News>,
    }

    struct Active {
        shortcut: Shortcut,
        since: u32,
    }

    #[derive(Default)]
    pub struct Machine {
        shortcuts: Vec<Shortcut>,
        recording: bool,
        held: u8,
        active: Vec<Active>,
        /// Keys whose press the apps did not get: nor should they get the
        /// repeats and the release.
        swallowed: Vec<u16>,
        /// Windows and Alt keys that took part in a shortcut.
        menu_to_keep_closed: u8,
        /// Held modifiers that Windows said are up the last time it was asked.
        doubted: u8,
    }

    impl Machine {
        /// A shortcut that is held and stays in the list goes on.
        pub fn set(&mut self, shortcuts: Vec<Shortcut>, recording: bool, at: u32) -> Vec<News> {
            let news = self.end(State::Up, at, |a| !shortcuts.contains(&a.shortcut));
            self.shortcuts = shortcuts;
            self.recording = recording;
            news
        }

        /// Whether a key of a shortcut is down.
        pub fn is_busy(&self) -> bool {
            !self.active.is_empty() || !self.swallowed.is_empty()
        }

        pub fn press(&mut self, key: u16, at: u32) -> Answer {
            let mut answer = Answer::default();
            if let Some(bit) = modifier_bit(key) {
                // Held keys are pressed again and again.
                if self.held & bit == 0 {
                    answer.news = self.another_key(at);
                    self.held |= bit;
                    if self.recording {
                        self.menu_to_keep_closed |= bit & WIN;
                    }
                    self.start(None, self.held, at, &mut answer.news);
                }
                return answer;
            }
            if self.swallowed.contains(&key) {
                answer.swallow = true;
                return answer;
            }
            if key == VK_ESCAPE && self.active.iter().any(|a| a.shortcut.key.is_none()) {
                // A registered Escape does not react while modifiers are held,
                // and Ctrl+Escape would open the Start menu.
                answer.news = self.end(State::Cancelled, at, |a| a.shortcut.key.is_none());
                answer.swallow = true;
                self.swallowed.push(key);
                return answer;
            }
            // Without the modifiers of a shortcut that is held: a mouse button
            // that cancels has to work during Ctrl+Win.
            let free = self
                .active
                .iter()
                .fold(self.held, |held, a| held & !a.shortcut.own_modifiers());
            answer.news = self.another_key(at);
            if self.start(Some(key), self.held, at, &mut answer.news)
                || self.start(Some(key), free, at, &mut answer.news)
            {
                answer.swallow = true;
                self.swallowed.push(key);
            }
            answer
        }

        pub fn release(&mut self, key: u16, at: u32) -> Answer {
            let mut answer = Answer::default();
            if let Some(bit) = modifier_bit(key) {
                answer.news = self.lift(bit, at);
                if self.menu_to_keep_closed & bit != 0 {
                    self.menu_to_keep_closed &= !bit;
                    answer.swallow = true;
                    answer.release = Some(key);
                }
                return answer;
            }
            if let Some(index) = self.swallowed.iter().position(|down| *down == key) {
                self.swallowed.swap_remove(index);
                answer.swallow = true;
            }
            answer.news = self.end(State::Up, at, |a| a.shortcut.key == Some(key));
            answer
        }

        /// Before a press: forgets the modifiers whose release was missed.
        /// `down` are those Windows says are down.
        pub fn forget_lost(&mut self, down: u8, at: u32) -> Vec<News> {
            let lost = self.held & !down;
            self.menu_to_keep_closed &= !lost;
            self.lift(lost, at)
        }

        /// The same from time to time during a shortcut. A paste lifts keys
        /// for an instant, so a key has to be up twice in a row.
        pub fn check(&mut self, down: u8, at: u32) -> Vec<News> {
            let up = self.held & !down;
            let lost = up & self.doubted;
            self.doubted = up;
            self.forget_lost(!lost, at)
        }

        /// The keyboard went elsewhere, to the lock screen for instance:
        /// releases are not heard there.
        pub fn let_go(&mut self, at: u32) -> Vec<News> {
            self.held = 0;
            self.menu_to_keep_closed = 0;
            self.swallowed.clear();
            self.end(State::Up, at, |_| true)
        }

        fn lift(&mut self, bits: u8, at: u32) -> Vec<News> {
            self.held &= !bits;
            let held = self.held;
            self.end(State::Up, at, |a| {
                a.shortcut.key.is_none() && !a.shortcut.has_its_modifiers(held)
            })
        }

        fn another_key(&mut self, at: u32) -> Vec<News> {
            self.end(State::Cancelled, at, |a| {
                a.shortcut.key.is_none() && at.wrapping_sub(a.since) < OTHER_KEY_CANCELS_MS
            })
        }

        fn start(&mut self, key: Option<u16>, held: u8, at: u32, news: &mut Vec<News>) -> bool {
            let Some(shortcut) = self.shortcuts.iter().find(|s| s.matches(key, held)) else {
                return false;
            };
            news.push(News {
                accelerator: shortcut.accelerator.clone(),
                state: State::Down,
                at_ms: at,
            });
            self.active.push(Active {
                shortcut: shortcut.clone(),
                since: at,
            });
            self.menu_to_keep_closed |= self.held & OPENS_A_MENU;
            true
        }

        fn end(&mut self, state: State, at: u32, which: impl Fn(&Active) -> bool) -> Vec<News> {
            let mut news = Vec::new();
            self.active.retain(|active| {
                let ends = which(active);
                if ends {
                    news.push(News {
                        accelerator: active.shortcut.accelerator.clone(),
                        state,
                        at_ms: at,
                    });
                }
                !ends
            });
            news
        }
    }
}

/// Whether the user is at the computer, and not its lock screen. Elsewhere
/// than on Windows nothing tells that, so the answer is no.
pub fn desktop_is_ours() -> bool {
    #[cfg(target_os = "windows")]
    return listener::desktop_is_ours();
    #[cfg(not(target_os = "windows"))]
    false
}

#[cfg(target_os = "windows")]
mod listener {
    use super::keys::{is_mouse_button, Machine, News, Shortcut, MODIFIERS};
    use std::cell::RefCell;
    use std::ptr::null_mut;
    use std::sync::mpsc::{channel, Receiver, Sender};
    use std::sync::{Mutex, PoisonError};
    use std::time::Duration;
    use tauri::{AppHandle, Emitter};
    use windows_sys::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::System::StationsAndDesktops::{
        CloseDesktop, OpenInputDesktop, DESKTOP_SWITCHDESKTOP,
    };
    use windows_sys::Win32::System::SystemInformation::{GetTickCount, GetTickCount64};
    use windows_sys::Win32::System::Threading::{
        GetCurrentThread, GetCurrentThreadId, SetThreadPriority, THREAD_PRIORITY_HIGHEST,
    };
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::*;
    use windows_sys::Win32::UI::WindowsAndMessaging::*;

    pub const MAIN_LABEL: &str = "main";
    /// Three for each action is what the settings allow.
    const MOST_SHORTCUTS: usize = 12;
    const SHORTCUT_EVENT: &str = "sonolect://shortcut";
    /// AltGr comes with a Left Ctrl nobody pressed, told by its scan code.
    const ALTGR_CTRL_SCAN: u32 = 0x21D;
    /// Assigned to nothing: it only tells Windows that a key was pressed.
    const UNASSIGNED: u16 = 0xE8;
    /// How often to look around while a shortcut is held, and otherwise.
    const BUSY_CHECK_MS: u32 = 200;
    const IDLE_CHECK_MS: u32 = 15_000;
    /// Windows removes a listener that was slow, without a word, and some
    /// computers lose it in their sleep. One that heard nothing for this long
    /// is set again.
    const SILENT_FOR_MS: u64 = 60_000;

    enum Out {
        News(News),
        Release(u16),
    }

    struct Command {
        shortcuts: Vec<Shortcut>,
        recording: bool,
        /// Answers whether the keyboard, and the mouse, are listened to.
        listening: Sender<(bool, bool)>,
    }

    struct Listener {
        machine: Machine,
        keyboard: HHOOK,
        mouse: HHOOK,
        out: Sender<Out>,
        timer: usize,
        busy: bool,
        heard_at: u64,
    }

    thread_local! {
        /// Lives on the listening thread, where Windows also calls the hooks.
        static LISTENER: RefCell<Option<Listener>> = const { RefCell::new(None) };
    }

    /// The listening thread, once started: how to reach it.
    static THREAD: Mutex<Option<(Sender<Command>, u32)>> = Mutex::new(None);

    pub fn set(app: AppHandle, accelerators: &[String], recording: bool) -> Vec<String> {
        let wanted: Vec<(&String, Shortcut)> = accelerators
            .iter()
            .filter_map(|accelerator| Some((accelerator, Shortcut::parse(accelerator)?)))
            .filter(|(_, shortcut)| shortcut.needs_the_listener())
            .take(MOST_SHORTCUTS)
            .collect();
        let mut thread = THREAD.lock().unwrap_or_else(PoisonError::into_inner);
        if thread.is_none() {
            if wanted.is_empty() && !recording {
                return Vec::new();
            }
            *thread = start(app);
        }
        let Some((commands, id)) = thread.as_ref() else {
            return Vec::new();
        };
        let (listening, answer) = channel();
        let command = Command {
            shortcuts: wanted
                .iter()
                .map(|(_, shortcut)| shortcut.clone())
                .collect(),
            recording,
            listening,
        };
        let sent = commands.send(command).is_ok()
            // SAFETY: takes a thread id and plain numbers; a thread that is
            // gone makes it fail.
            && unsafe { PostThreadMessageW(*id, WM_APP, 0, 0) } != 0;
        let answer = answer.recv_timeout(Duration::from_secs(2));
        let (true, Ok((keyboard, mouse))) = (sent, answer) else {
            return Vec::new();
        };
        wanted
            .into_iter()
            .filter(|(_, shortcut)| {
                keyboard && (mouse || !shortcut.key.is_some_and(is_mouse_button))
            })
            .map(|(accelerator, _)| accelerator.clone())
            .collect()
    }

    fn start(app: AppHandle) -> Option<(Sender<Command>, u32)> {
        let (commands, inbox) = channel();
        let (ready, started) = channel();
        let (out, outbox) = channel();
        std::thread::Builder::new()
            .name("shortcut-news".to_owned())
            .spawn(move || deliver(&app, &outbox))
            .ok()?;
        std::thread::Builder::new()
            .name("shortcuts".to_owned())
            .spawn(move || listen(&inbox, &ready, out))
            .ok()?;
        let id = started.recv_timeout(Duration::from_secs(2)).ok()?;
        Some((commands, id))
    }

    /// Everything that may take a moment happens here, not in the hooks.
    fn deliver(app: &AppHandle, outbox: &Receiver<Out>) {
        for out in outbox {
            match out {
                Out::News(news) => {
                    let _ = app.emit_to(MAIN_LABEL, SHORTCUT_EVENT, news);
                }
                Out::Release(key) => release_quietly(key),
            }
        }
    }

    /// Lets go of a Windows or Alt key without opening its menu.
    fn release_quietly(key: u16) {
        let input = |key: u16, flags: KEYBD_EVENT_FLAGS| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: key,
                    // SAFETY: takes a key code and returns its scan code, or 0.
                    wScan: unsafe { MapVirtualKeyW(key.into(), MAPVK_VK_TO_VSC) } as u16,
                    dwFlags: flags,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        let extended = if key == VK_LMENU {
            0
        } else {
            KEYEVENTF_EXTENDEDKEY
        };
        let inputs = [
            input(UNASSIGNED, 0),
            input(UNASSIGNED, KEYEVENTF_KEYUP),
            input(key, KEYEVENTF_KEYUP | extended),
        ];
        // SAFETY: the pointer and the length are those of a live array, and
        // the size is that of its elements.
        unsafe {
            SendInput(
                inputs.len() as u32,
                inputs.as_ptr(),
                std::mem::size_of::<INPUT>() as i32,
            );
        }
    }

    fn listen(inbox: &Receiver<Command>, ready: &Sender<u32>, out: Sender<Out>) {
        LISTENER.set(Some(Listener {
            machine: Machine::default(),
            keyboard: null_mut(),
            mouse: null_mut(),
            out,
            timer: 0,
            busy: false,
            heard_at: 0,
        }));
        // SAFETY: a message is plain data that may be zero.
        let mut message: MSG = unsafe { std::mem::zeroed() };
        // SAFETY: `message` outlives the calls. The first one gives the thread
        // its message queue, before anyone posts to it. A busy speech engine
        // must not make the hooks late, hence the priority.
        unsafe {
            PeekMessageW(&mut message, null_mut(), WM_APP, WM_APP, PM_NOREMOVE);
            SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST);
            if ready.send(GetCurrentThreadId()).is_err() {
                return;
            }
        }
        // SAFETY: as above.
        while unsafe { GetMessageW(&mut message, null_mut(), 0, 0) } > 0 {
            LISTENER.with_borrow_mut(|listener| {
                let Some(listener) = listener else { return };
                match message.message {
                    WM_APP => {
                        for command in inbox.try_iter() {
                            listener.obey(command);
                        }
                    }
                    WM_TIMER => listener.look_around(),
                    _ => {}
                }
            });
        }
    }

    impl Listener {
        fn obey(&mut self, command: Command) {
            let keyboard = command.recording || !command.shortcuts.is_empty();
            let mouse = command
                .shortcuts
                .iter()
                .any(|shortcut| shortcut.key.is_some_and(is_mouse_button));
            // SAFETY: takes nothing.
            let now = unsafe { GetTickCount() };
            let news = self.machine.set(command.shortcuts, command.recording, now);
            self.tell(news);
            if keyboard && self.keyboard.is_null() {
                // Keys may have moved while nobody listened.
                let news = self.machine.let_go(now);
                self.tell(news);
            }
            self.hook(keyboard, mouse, false);
            self.pace(true);
            let _ = command
                .listening
                .send((!self.keyboard.is_null(), !self.mouse.is_null()));
        }

        /// Starts and stops listening. `again` also replaces what is there,
        /// the new one first, so that no key falls in between.
        fn hook(&mut self, keyboard: bool, mouse: bool, again: bool) {
            let hooks: [(&mut HHOOK, bool, WINDOWS_HOOK_ID, HOOKPROC); 2] = [
                (&mut self.keyboard, keyboard, WH_KEYBOARD_LL, Some(on_key)),
                (&mut self.mouse, mouse, WH_MOUSE_LL, Some(on_mouse)),
            ];
            for (hook, wanted, kind, callback) in hooks {
                if wanted == !hook.is_null() && !(wanted && again) {
                    continue;
                }
                let old = std::mem::replace(hook, null_mut());
                if wanted {
                    // SAFETY: the callback has the signature this kind of hook
                    // asks for and lives as long as the program.
                    *hook = unsafe {
                        SetWindowsHookExW(kind, callback, GetModuleHandleW(std::ptr::null()), 0)
                    };
                }
                if !old.is_null() {
                    // SAFETY: a handle this thread got and has not given back.
                    unsafe { UnhookWindowsHookEx(old) };
                }
            }
            // SAFETY: takes nothing.
            self.heard_at = unsafe { GetTickCount64() };
        }

        fn look_around(&mut self) {
            // SAFETY: these take nothing.
            let (now, ticks) = unsafe { (GetTickCount(), GetTickCount64()) };
            if self.machine.is_busy() {
                let news = if desktop_is_ours() {
                    self.machine.check(modifiers_down(), now)
                } else {
                    self.machine.let_go(now)
                };
                self.tell(news);
            } else if ticks.saturating_sub(self.heard_at) >= SILENT_FOR_MS {
                self.hook(!self.keyboard.is_null(), !self.mouse.is_null(), true);
            }
            self.pace(false);
        }

        /// Looks around often while a shortcut is held, and rarely otherwise.
        fn pace(&mut self, start: bool) {
            let busy = self.machine.is_busy();
            if !start && busy == self.busy {
                return;
            }
            self.busy = busy;
            // SAFETY: a timer without a window belongs to this thread, and
            // ends with it.
            unsafe {
                if self.timer != 0 {
                    KillTimer(null_mut(), self.timer);
                    self.timer = 0;
                }
                if !self.keyboard.is_null() {
                    let every = if busy { BUSY_CHECK_MS } else { IDLE_CHECK_MS };
                    self.timer = SetTimer(null_mut(), 0, every, None);
                }
            }
        }

        fn tell(&self, news: Vec<News>) {
            for news in news {
                let _ = self.out.send(Out::News(news));
            }
        }

        /// Returns whether to keep the key from the apps.
        fn key(&mut self, key: u16, down: bool, at: u32) -> bool {
            // SAFETY: takes nothing.
            self.heard_at = unsafe { GetTickCount64() };
            let answer = if down {
                let lost = self.machine.forget_lost(modifiers_down(), at);
                self.tell(lost);
                self.machine.press(key, at)
            } else {
                self.machine.release(key, at)
            };
            self.tell(answer.news);
            if let Some(key) = answer.release {
                if self.out.send(Out::Release(key)).is_err() {
                    return false;
                }
            }
            self.pace(false);
            answer.swallow
        }
    }

    fn modifiers_down() -> u8 {
        MODIFIERS
            .iter()
            // SAFETY: takes a key code and only reads the state of the keyboard.
            .filter(|(key, _)| unsafe { GetAsyncKeyState((*key).into()) } < 0)
            .fold(0, |down, (_, bit)| down | bit)
    }

    /// Not while the lock screen or a question from Windows has the keyboard.
    pub fn desktop_is_ours() -> bool {
        // SAFETY: opens the desktop that has the keyboard, which fails when it
        // is not one of the user's, and closes it again.
        unsafe {
            let desktop = OpenInputDesktop(0, 0, DESKTOP_SWITCHDESKTOP);
            if desktop.is_null() {
                return false;
            }
            CloseDesktop(desktop);
        }
        true
    }

    fn handle(key: u16, down: bool, at: u32) -> bool {
        LISTENER.with(|listener| {
            // Never waits: Windows holds the keyboard until this returns.
            let Ok(mut listener) = listener.try_borrow_mut() else {
                return false;
            };
            listener
                .as_mut()
                .is_some_and(|listener| listener.key(key, down, at))
        })
    }

    unsafe extern "system" fn on_key(code: i32, message: WPARAM, data: LPARAM) -> LRESULT {
        if code == HC_ACTION as i32 {
            // SAFETY: Windows passes a pointer to this structure with HC_ACTION.
            let event = unsafe { &*(data as *const KBDLLHOOKSTRUCT) };
            // Keys typed by programs, our own paste among them, are none of
            // the user's.
            let typed = event.flags & (LLKHF_INJECTED | LLKHF_LOWER_IL_INJECTED) == 0;
            let key = event.vkCode as u16;
            let of_altgr = key == VK_LCONTROL && event.scanCode == ALTGR_CTRL_SCAN;
            if typed && !of_altgr && handle(key, event.flags & LLKHF_UP == 0, event.time) {
                return 1;
            }
        }
        // SAFETY: passes on what Windows gave.
        unsafe { CallNextHookEx(null_mut(), code, message, data) }
    }

    unsafe extern "system" fn on_mouse(code: i32, message: WPARAM, data: LPARAM) -> LRESULT {
        // Every movement of the mouse comes through here.
        let button = matches!(
            message as u32,
            WM_MBUTTONDOWN | WM_MBUTTONUP | WM_XBUTTONDOWN | WM_XBUTTONUP
        );
        if code == HC_ACTION as i32 && button {
            // SAFETY: Windows passes a pointer to this structure with HC_ACTION.
            let event = unsafe { &*(data as *const MSLLHOOKSTRUCT) };
            let message = message as u32;
            let key = match (message, (event.mouseData >> 16) as u16) {
                (WM_MBUTTONDOWN | WM_MBUTTONUP, _) => VK_MBUTTON,
                (_, XBUTTON1) => VK_XBUTTON1,
                _ => VK_XBUTTON2,
            };
            let down = matches!(message, WM_MBUTTONDOWN | WM_XBUTTONDOWN);
            let pressed = event.flags & (LLMHF_INJECTED | LLMHF_LOWER_IL_INJECTED) == 0;
            if pressed && handle(key, down, event.time) {
                return 1;
            }
        }
        // SAFETY: passes on what Windows gave.
        unsafe { CallNextHookEx(null_mut(), code, message, data) }
    }
}

#[cfg(all(test, target_os = "windows"))]
mod tests {
    use super::keys::{Answer, Machine, News, Shortcut, State};
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::*;

    const LEFT: u16 = VK_LEFT;

    fn machine(accelerators: &[&str]) -> Machine {
        let mut machine = Machine::default();
        machine.set(shortcuts(accelerators), false, 0);
        machine
    }

    fn shortcuts(accelerators: &[&str]) -> Vec<Shortcut> {
        accelerators
            .iter()
            .map(|accelerator| Shortcut::parse(accelerator).expect(accelerator))
            .collect()
    }

    fn states(news: &[News]) -> Vec<(&str, State)> {
        news.iter()
            .map(|news| (news.accelerator.as_str(), news.state))
            .collect()
    }

    const HOLD: &str = "CommandOrControl+Win";

    #[test]
    fn what_is_typed_is_never_listened_for() {
        let listened = |accelerator: &str| {
            Shortcut::parse(accelerator).is_some_and(|shortcut| shortcut.needs_the_listener())
        };
        for shortcut in [HOLD, "Right Ctrl", "Caps Lock", "Mouse 4", "Win+Space"] {
            assert!(listened(shortcut), "{shortcut}");
        }
        for typed in ["a", "Shift+A", "Enter", "CommandOrControl+Shift+M", ""] {
            assert!(!listened(typed), "{typed}");
        }
    }

    #[test]
    fn reads_the_accelerators_of_the_settings() {
        for accelerator in [
            HOLD,
            "Right Ctrl",
            "Right Alt",
            "Caps Lock",
            "Mouse 4",
            "CommandOrControl+Middle Mouse",
            "CommandOrControl+Win+Space",
            "Alt+Win+F24",
            "Win+Shift+Numpad7",
        ] {
            assert!(Shortcut::parse(accelerator).is_some(), "{accelerator}");
        }
        assert_eq!(
            Shortcut::parse("Win+Shift+Q").unwrap().key,
            Some(u16::from(b'Q'))
        );
        assert_eq!(Shortcut::parse("Win+F13").unwrap().key, Some(VK_F13));
        for nonsense in [
            "", "Win+", "Win+F25", "Win+F0", "Win+A+B", "Win+²", "Mouse 9",
        ] {
            assert_eq!(Shortcut::parse(nonsense), None, "{nonsense}");
        }
    }

    #[test]
    fn modifiers_alone_reach_the_apps_and_open_no_menu() {
        let mut machine = machine(&[HOLD]);
        assert_eq!(machine.press(VK_LCONTROL, 10), Answer::default());
        let down = machine.press(VK_LWIN, 20);
        assert!(!down.swallow);
        assert_eq!(states(&down.news), [(HOLD, State::Down)]);
        assert_eq!(down.news[0].at_ms, 20);
        // Held keys repeat.
        assert_eq!(machine.press(VK_LWIN, 500), Answer::default());

        let up = machine.release(VK_LCONTROL, 900);
        assert!(!up.swallow);
        assert_eq!(states(&up.news), [(HOLD, State::Up)]);
        let win = machine.release(VK_LWIN, 950);
        assert!(win.swallow);
        assert_eq!(win.release, Some(VK_LWIN));
        assert!(win.news.is_empty());
        assert!(!machine.is_busy());
        // Next time it is an ordinary Windows key again.
        machine.press(VK_LWIN, 2000);
        assert_eq!(machine.release(VK_LWIN, 2050), Answer::default());
    }

    #[test]
    fn works_in_either_order_and_with_the_keys_on_the_right() {
        let mut machine = machine(&[HOLD]);
        machine.press(VK_RWIN, 0);
        assert_eq!(
            states(&machine.press(VK_RCONTROL, 5).news),
            [(HOLD, State::Down)]
        );
        // Let go and press one of them again: a new press.
        machine.release(VK_RCONTROL, 100);
        assert_eq!(
            states(&machine.press(VK_RCONTROL, 200).news),
            [(HOLD, State::Down)]
        );
    }

    #[test]
    fn another_key_soon_after_makes_it_a_normal_shortcut() {
        let mut machine = machine(&[HOLD]);
        machine.press(VK_LCONTROL, 0);
        machine.press(VK_LWIN, 10);
        let other = machine.press(LEFT, 400);
        assert!(!other.swallow);
        assert_eq!(states(&other.news), [(HOLD, State::Cancelled)]);
        assert_eq!(machine.press(LEFT, 430), Answer::default());
        assert!(machine.release(VK_LCONTROL, 600).news.is_empty());
        machine.release(VK_LWIN, 610);

        // After a second the user is dictating: the key is just a key.
        machine.press(VK_LCONTROL, 2000);
        machine.press(VK_LWIN, 2000);
        assert_eq!(machine.press(LEFT, 3000), Answer::default());
        assert_eq!(
            states(&machine.release(VK_LWIN, 4000).news),
            [(HOLD, State::Up)]
        );
    }

    #[test]
    fn one_modifier_more_is_not_the_shortcut() {
        let mut machine = machine(&[HOLD, "Right Ctrl"]);
        machine.press(VK_LSHIFT, 0);
        machine.press(VK_LCONTROL, 0);
        assert!(machine.press(VK_LWIN, 0).news.is_empty());
        machine.release(VK_LSHIFT, 0);
        machine.release(VK_LCONTROL, 0);
        machine.release(VK_LWIN, 0);
        // The left one is not the right one.
        assert!(machine.press(VK_LCONTROL, 0).news.is_empty());
        machine.release(VK_LCONTROL, 0);
        assert_eq!(
            states(&machine.press(VK_RCONTROL, 0).news),
            [("Right Ctrl", State::Down)]
        );
        // Right Ctrl was only the start of Ctrl+Win.
        assert_eq!(
            states(&machine.press(VK_LWIN, 50).news),
            [("Right Ctrl", State::Cancelled), (HOLD, State::Down)]
        );
    }

    #[test]
    fn caps_lock_and_mouse_buttons_do_not_reach_the_apps() {
        for (accelerator, key) in [
            ("Caps Lock", VK_CAPITAL),
            ("Mouse 4", VK_XBUTTON1),
            ("Middle Mouse", VK_MBUTTON),
        ] {
            let mut machine = machine(&[accelerator]);
            let down = machine.press(key, 0);
            assert!(down.swallow);
            assert_eq!(states(&down.news), [(accelerator, State::Down)]);
            let again = machine.press(key, 30);
            assert!(again.swallow && again.news.is_empty());
            // Typing goes on beside it.
            assert_eq!(machine.press(LEFT, 60), Answer::default());
            let up = machine.release(key, 900);
            assert!(up.swallow);
            assert_eq!(states(&up.news), [(accelerator, State::Up)]);
            // With Shift, the key does what it always did.
            machine.press(VK_LSHIFT, 1000);
            assert_eq!(machine.press(key, 1000), Answer::default());
            assert_eq!(machine.release(key, 1010), Answer::default());
        }
    }

    #[test]
    fn a_key_with_win_is_swallowed_and_opens_no_menu() {
        let mut machine = machine(&["Alt+Win+F9"]);
        machine.press(VK_LWIN, 0);
        machine.press(VK_LMENU, 0);
        assert!(machine.press(VK_F9, 0).swallow);
        assert_eq!(machine.release(VK_LMENU, 50).release, Some(VK_LMENU));
        // The shortcut lasts as long as its key.
        assert!(machine.is_busy());
        assert_eq!(machine.release(VK_LWIN, 60).release, Some(VK_LWIN));
        assert_eq!(
            states(&machine.release(VK_F9, 70).news),
            [("Alt+Win+F9", State::Up)]
        );
        assert!(!machine.is_busy());
    }

    #[test]
    fn escape_gives_up_a_held_modifier_shortcut_at_any_time() {
        let mut machine = machine(&[HOLD]);
        assert_eq!(machine.press(VK_ESCAPE, 0), Answer::default());
        machine.release(VK_ESCAPE, 0);
        machine.press(VK_LCONTROL, 0);
        machine.press(VK_LWIN, 0);
        let escape = machine.press(VK_ESCAPE, 9000);
        assert!(escape.swallow);
        assert_eq!(states(&escape.news), [(HOLD, State::Cancelled)]);
        assert!(machine.press(VK_ESCAPE, 9030).swallow);
        assert!(machine.release(VK_ESCAPE, 9100).swallow);
        assert!(machine.release(VK_LWIN, 9200).news.is_empty());
    }

    #[test]
    fn a_button_that_cancels_works_while_modifiers_are_held() {
        let mut machine = machine(&[HOLD, "Mouse 5"]);
        machine.press(VK_LCONTROL, 0);
        machine.press(VK_LWIN, 0);
        assert_eq!(
            states(&machine.press(VK_XBUTTON2, 5000).news),
            [("Mouse 5", State::Down)]
        );
    }

    #[test]
    fn keys_whose_release_was_missed_are_forgotten() {
        let mut machine = machine(&[HOLD, "Mouse 4"]);
        // Shift was let go of where nobody listened.
        machine.press(VK_LSHIFT, 0);
        assert!(machine.forget_lost(0, 10).is_empty());
        machine.press(VK_LCONTROL, 20);
        machine.press(VK_LWIN, 20);
        assert!(machine.is_busy());
        // A paste lifts a key for an instant: once is not enough.
        assert!(machine.check(0, 200).is_empty());
        assert!(machine.check(!0, 400).is_empty());
        assert!(machine.check(0, 600).is_empty());
        assert_eq!(states(&machine.check(0, 800)), [(HOLD, State::Up)]);
        assert!(!machine.is_busy());

        machine.press(VK_XBUTTON1, 900);
        assert_eq!(states(&machine.let_go(1000)), [("Mouse 4", State::Up)]);
        assert!(!machine.is_busy());
        assert_eq!(machine.release(VK_XBUTTON1, 1100), Answer::default());
    }

    #[test]
    fn a_held_shortcut_survives_a_change_of_the_others() {
        let mut machine = machine(&[HOLD]);
        machine.press(VK_LCONTROL, 0);
        machine.press(VK_LWIN, 0);
        assert!(machine
            .set(shortcuts(&[HOLD, "Mouse 5"]), false, 50)
            .is_empty());
        assert_eq!(
            states(&machine.set(shortcuts(&["Mouse 5"]), false, 60)),
            [(HOLD, State::Up)]
        );
    }

    #[test]
    fn without_a_page_every_key_reaches_the_apps() {
        let mut machine = machine(&[HOLD, "CapsLock", "Mouse 5"]);
        machine.press(VK_LCONTROL, 0);
        machine.press(VK_LWIN, 0);
        // What `let_go` asks for.
        let ended = machine.set(Vec::new(), false, 50);
        assert_eq!(states(&ended), [(HOLD, State::Up)]);
        assert!(!machine.is_busy());
        machine.release(VK_LWIN, 60);
        machine.release(VK_LCONTROL, 60);
        for key in [VK_CAPITAL, VK_XBUTTON2, VK_ESCAPE] {
            assert_eq!(machine.press(key, 100), Answer::default());
            assert_eq!(machine.release(key, 150), Answer::default());
        }
    }

    #[test]
    fn the_start_menu_stays_closed_while_a_shortcut_is_recorded() {
        let mut machine = Machine::default();
        machine.set(Vec::new(), true, 0);
        assert_eq!(machine.press(VK_LWIN, 0), Answer::default());
        assert_eq!(machine.release(VK_LWIN, 80).release, Some(VK_LWIN));
        // Alt is dealt with by the page that records.
        machine.press(VK_LMENU, 100);
        assert_eq!(machine.release(VK_LMENU, 150), Answer::default());
    }
}
