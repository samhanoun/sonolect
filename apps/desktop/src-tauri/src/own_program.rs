//! Programs of the user's own. One of them can get each dictation before it is
//! pasted, and each can be started from the menu of the bubble for what is
//! selected. It gets the text as its input and answers with the new one.
//!
//! Only the file dialog of the system chooses them, so no page can say what is
//! run. No shell reads a path, and the text is never part of a command. A file
//! that is another one than was chosen does not run until the user says so.

use std::{
    fs::File,
    io::{Read, Write},
    path::{Path, PathBuf},
    process::{Child, Command, ExitStatus, Stdio},
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};

use serde::{Deserialize, Serialize};
use serde_json::json;
use sha2::{Digest, Sha256};
use tauri::Manager;

use super::{ai_tools::write_whole, diagnostics::line, file_import};

const FILE: &str = "own-program.json";
/// A dictation waits for it: nobody wants to wait longer.
const LONGEST: Duration = Duration::from_secs(5);
const MOST_BYTES: u64 = 1_000_000;
/// More would be a menu nobody reads.
const MOST_PROGRAMS: usize = 5;
/// How much of what it complains about is shown.
const COMPLAINT: usize = 200;

/// What the dialog offers. Elsewhere, any file may be a program.
#[cfg(windows)]
const PROGRAMS: [&str; 2] = ["exe", "ps1"];

/// PowerShell reads and writes the code page of the system unless it is told
/// otherwise, and a script that fails would go on.
#[cfg(windows)]
const SCRIPT: &str = "$ErrorActionPreference='Stop';\
    $utf8=[Text.UTF8Encoding]::new($false);\
    [Console]::InputEncoding=$utf8;[Console]::OutputEncoding=$utf8;$OutputEncoding=$utf8;\
    $text=[Console]::In.ReadToEnd();\
    $text | & $env:SONOLECT_PROGRAM;\
    exit $LASTEXITCODE";

/// What is kept of a program that was chosen.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Chosen {
    id: String,
    path: PathBuf,
    /// The SHA-256 of the file as the user chose it. Without one, it does not
    /// run until the user says so.
    #[serde(default)]
    sum: Option<String>,
    /// Each dictation goes through it: one at most.
    #[serde(default)]
    each: bool,
}

#[derive(Default, Serialize, Deserialize)]
struct Kept {
    #[serde(default)]
    programs: Vec<Chosen>,
    /// As long as there could be only one, and nobody looked what is in it.
    #[serde(default, skip_serializing)]
    path: Option<PathBuf>,
}

/// A program as the settings show it.
#[derive(Debug, PartialEq, Serialize)]
pub struct OwnProgram {
    id: String,
    path: PathBuf,
    each: bool,
    /// Whether it is still there.
    found: bool,
    /// Whether something else is in the file now.
    changed: bool,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", tag = "how", content = "what")]
pub enum Answer {
    Text(String),
    /// It is no longer where it was, or is none.
    NotStarted(String),
    /// The file is not the one that was chosen: the user is asked first.
    Changed,
    Slow,
    /// It ended with an error, and said this.
    Failed(String),
    /// No text, or more than anybody dictates, or not UTF-8.
    Unusable,
}

/// The same path is the same program.
fn id_of(path: &Path) -> String {
    hex(&Sha256::digest(path.as_os_str().as_encoded_bytes())[..8])
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// Opens a program so that, on Windows, nobody can change it until it has
/// been looked at and has ended.
fn hold(path: &Path) -> std::io::Result<File> {
    let mut options = File::options();
    options.read(true);
    #[cfg(windows)]
    std::os::windows::fs::OpenOptionsExt::share_mode(
        &mut options,
        windows_sys::Win32::Storage::FileSystem::FILE_SHARE_READ,
    );
    options.open(path)
}

fn sum_of(mut file: &File) -> std::io::Result<String> {
    let mut hasher = Sha256::new();
    let mut part = vec![0; 1 << 16];
    loop {
        match file.read(&mut part)? {
            0 => return Ok(hex(&hasher.finalize())),
            read => hasher.update(&part[..read]),
        }
    }
}

fn sum_at(path: &Path) -> Option<String> {
    sum_of(&File::open(path).ok()?).ok()
}

fn read(folder: &Path) -> Vec<Chosen> {
    let kept: Kept = std::fs::read(folder.join(FILE))
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default();
    let mut programs = kept.programs;
    if let Some(path) = kept.path.filter(|_| programs.is_empty()) {
        // Chosen before the content counted: it is what is there now, and only
        // now. What comes there later is something the user has not seen.
        programs.push(Chosen {
            id: id_of(&path),
            sum: sum_at(&path),
            path,
            each: true,
        });
        let _ = write(folder, &programs);
    }
    programs
}

fn write(folder: &Path, programs: &[Chosen]) -> std::io::Result<()> {
    if programs.is_empty() {
        return forget(folder);
    }
    std::fs::create_dir_all(folder)?;
    write_whole(&folder.join(FILE), &json!({ "programs": programs }))
}

/// Takes a program in, or one that is known as it is now. The first one gets
/// each dictation, as when there could be only one.
fn take(programs: &mut Vec<Chosen>, path: PathBuf) -> Result<(), String> {
    let sum = Some(
        hold(&path)
            .and_then(|file| sum_of(&file))
            .map_err(|e| e.to_string())?,
    );
    let id = id_of(&path);
    if let Some(known) = programs.iter_mut().find(|one| one.id == id) {
        known.sum = sum;
        return Ok(());
    }
    if programs.len() >= MOST_PROGRAMS {
        return Err("Remove one of your programs first.".into());
    }
    let each = programs.is_empty();
    programs.push(Chosen {
        id,
        path,
        sum,
        each,
    });
    Ok(())
}

/// With `look`, also whether they are what was chosen: a large program takes
/// a moment to read, and nothing else has to wait for that.
fn shown(programs: Vec<Chosen>, look: bool) -> Vec<OwnProgram> {
    programs
        .into_iter()
        .map(
            |Chosen {
                 id,
                 path,
                 sum,
                 each,
             }| {
                let found = path.is_file();
                OwnProgram {
                    changed: look && found && sum_at(&path) != sum,
                    id,
                    path,
                    each,
                    found,
                }
            },
        )
        .collect()
}

fn forget(folder: &Path) -> std::io::Result<()> {
    match std::fs::remove_file(folder.join(FILE)) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error),
        _ => Ok(()),
    }
}

#[cfg(windows)]
fn command(program: &Path) -> Command {
    let is_script = program
        .extension()
        .is_some_and(|kind| kind.eq_ignore_ascii_case("ps1"));
    let mut command = if is_script {
        let windows = std::env::var_os("SystemRoot").unwrap_or_else(|| r"C:\Windows".into());
        let shell = Path::new(&windows).join(r"System32\WindowsPowerShell\v1.0\powershell.exe");
        let mut command = Command::new(shell);
        command
            // Runs what was written here, not what came from the internet.
            .args(["-NoProfile", "-NonInteractive"])
            .args(["-ExecutionPolicy", "RemoteSigned", "-Command", SCRIPT])
            .env("SONOLECT_PROGRAM", program);
        command
    } else {
        Command::new(program)
    };
    std::os::windows::process::CommandExt::creation_flags(
        &mut command,
        windows_sys::Win32::System::Threading::CREATE_NO_WINDOW,
    );
    command
}

#[cfg(not(windows))]
fn command(program: &Path) -> Command {
    let mut command = Command::new(program);
    // A group of its own, so that what it started can be ended with it.
    std::os::unix::process::CommandExt::process_group(&mut command, 0);
    command
}

/// The process and all that it starts. They end together, at the latest when
/// this is dropped: nothing may stay behind from each dictation.
struct Tree {
    process: Child,
    #[cfg(windows)]
    job: std::os::windows::io::OwnedHandle,
}

#[cfg(windows)]
impl Tree {
    fn grow(command: &mut Command) -> std::io::Result<Self> {
        use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
        use windows_sys::Win32::System::JobObjects::{AssignProcessToJobObject, CreateJobObjectW};
        // SAFETY: a job without a name or rights of its own. The handle is
        // checked and has no other owner.
        let job = unsafe {
            let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            if job.is_null() {
                return Err(std::io::Error::last_os_error());
            }
            OwnedHandle::from_raw_handle(job)
        };
        let process = command.spawn()?;
        // SAFETY: both handles are open. If it fails, only the process itself
        // can be ended.
        unsafe { AssignProcessToJobObject(job.as_raw_handle(), process.as_raw_handle()) };
        Ok(Self { process, job })
    }
}

#[cfg(windows)]
impl Drop for Tree {
    fn drop(&mut self) {
        use std::os::windows::io::AsRawHandle;
        // SAFETY: the handle is open.
        unsafe {
            windows_sys::Win32::System::JobObjects::TerminateJobObject(self.job.as_raw_handle(), 1);
        }
        let _ = self.process.kill();
        let _ = self.process.wait();
    }
}

#[cfg(not(windows))]
impl Tree {
    fn grow(command: &mut Command) -> std::io::Result<Self> {
        command.spawn().map(|process| Self { process })
    }
}

#[cfg(not(windows))]
impl Drop for Tree {
    fn drop(&mut self) {
        // The group has the number of its first process.
        let _ = Command::new("kill")
            .args(["-KILL", "--", &format!("-{}", self.process.id())])
            .stderr(Stdio::null())
            .status();
        let _ = self.process.kill();
        let _ = self.process.wait();
    }
}

/// All that comes out of `pipe`, but no more than anybody could use.
fn all_of(pipe: Option<impl Read + Send + 'static>) -> mpsc::Receiver<Vec<u8>> {
    let (send, all) = mpsc::channel();
    thread::spawn(move || {
        let mut bytes = vec![];
        if let Some(pipe) = pipe {
            let _ = pipe.take(MOST_BYTES + 1).read_to_end(&mut bytes);
        }
        let _ = send.send(bytes);
    });
    all
}

fn ends(process: &mut Child, until: Instant) -> Option<ExitStatus> {
    loop {
        match process.try_wait() {
            Ok(Some(status)) => return Some(status),
            Ok(None) if Instant::now() < until => thread::sleep(Duration::from_millis(5)),
            _ => return None,
        }
    }
}

/// Runs what was chosen, as long as it is that.
fn run_chosen(
    Chosen { path, sum, .. }: &Chosen,
    text: &str,
    about: [(&str, &str); 2],
    longest: Duration,
) -> Answer {
    // Held until it has ended: on Windows, what was looked at is what runs.
    // Elsewhere a file can be replaced in between, by a program that could as
    // well change the list.
    let file = match hold(path) {
        Ok(file) => file,
        Err(error) => return Answer::NotStarted(error.to_string()),
    };
    match sum_of(&file) {
        Ok(now) if Some(&now) == sum.as_ref() => run(path, text, about, longest),
        Ok(_) => Answer::Changed,
        Err(error) => Answer::NotStarted(error.to_string()),
    }
}

fn run(program: &Path, text: &str, about: [(&str, &str); 2], longest: Duration) -> Answer {
    let until = Instant::now() + longest;
    let mut command = command(program);
    command
        .envs(about)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    if let Some(folder) = program.parent() {
        command.current_dir(folder);
    }
    let mut tree = match Tree::grow(&mut command) {
        Ok(tree) => tree,
        Err(error) => return Answer::NotStarted(error.to_string()),
    };
    let (stdin, text) = (tree.process.stdin.take(), text.to_owned());
    thread::spawn(move || {
        // One that does not read its input is no mistake.
        stdin.map(|mut pipe| pipe.write_all(text.as_bytes()));
    });
    let written = all_of(tree.process.stdout.take());
    let complaint = all_of(tree.process.stderr.take());
    let left = || until.saturating_duration_since(Instant::now());
    let Ok(written) = written.recv_timeout(left()) else {
        return Answer::Slow;
    };
    // It stopped being read: it must not wait for that.
    if written.len() as u64 > MOST_BYTES {
        return Answer::Unusable;
    }
    let Some(status) = ends(&mut tree.process, until) else {
        return Answer::Slow;
    };
    if !status.success() {
        let said = complaint.recv_timeout(left()).unwrap_or_default();
        let said = String::from_utf8_lossy(&said);
        let first = said.lines().map(str::trim).find(|line| !line.is_empty());
        return Answer::Failed(first.map_or_else(
            || status.to_string(),
            |line| line.chars().take(COMPLAINT).collect(),
        ));
    }
    let Ok(answer) = String::from_utf8(written) else {
        return Answer::Unusable;
    };
    // Some editors and shells begin a text with a mark of its encoding.
    let answer = answer.trim_start_matches('\u{feff}').replace("\r\n", "\n");
    let answer = answer.trim_end_matches('\n');
    if answer.trim().is_empty() || answer.contains('\0') {
        return Answer::Unusable;
    }
    Answer::Text(answer.to_owned())
}

fn folder(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path().app_local_data_dir().map_err(|e| e.to_string())
}

/// Works on the list beside the interface: a program can be large.
async fn with_programs<T: Send + 'static>(
    app: &tauri::AppHandle,
    work: impl FnOnce(&Path, Vec<Chosen>) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let folder = folder(app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let programs = read(&folder);
        work(&folder, programs)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Changes the list and gives back what there is now. Only the settings do.
async fn change(
    window: &tauri::WebviewWindow,
    app: &tauri::AppHandle,
    change: impl FnOnce(&mut Vec<Chosen>) -> Result<(), String> + Send + 'static,
) -> Result<Vec<OwnProgram>, String> {
    if window.label() != "main" {
        return Err("This is changed in Settings.".into());
    }
    with_programs(app, move |folder, mut programs| {
        change(&mut programs)?;
        write(folder, &programs).map_err(|e| e.to_string())?;
        Ok(shown(programs, true))
    })
    .await
}

#[tauri::command]
pub async fn own_program_state(
    app: tauri::AppHandle,
    look: bool,
) -> Result<Vec<OwnProgram>, String> {
    with_programs(&app, move |_, programs| Ok(shown(programs, look))).await
}

/// Lets the user choose one more. `kind` is what the dialog calls them.
#[tauri::command]
pub async fn own_program_choose(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    kind: String,
) -> Result<Vec<OwnProgram>, String> {
    if window.label() != "main" {
        return Err("This is changed in Settings.".into());
    }
    let chosen = file_import::ask(&window, move |dialog| {
        #[cfg(windows)]
        let dialog = dialog.add_filter(kind, &PROGRAMS);
        #[cfg(not(windows))]
        let _ = kind;
        let file = dialog.pick_file();
        async { file.await.into_iter().collect() }
    })
    .await?;
    let Some(path) = chosen.into_iter().next() else {
        return own_program_state(app, true).await;
    };
    #[cfg(windows)]
    if !path.extension().is_some_and(|kind| {
        PROGRAMS
            .iter()
            .any(|known| kind.eq_ignore_ascii_case(known))
    }) {
        return Err("Choose a program (.exe) or a PowerShell script (.ps1).".into());
    }
    change(&window, &app, move |programs| take(programs, path)).await
}

/// The file may run as it is now: the user has been asked.
#[tauri::command]
pub async fn own_program_accept(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    id: String,
) -> Result<Vec<OwnProgram>, String> {
    change(&window, &app, move |programs| {
        let known = programs.iter().find(|one| one.id == id);
        match known.map(|one| one.path.clone()) {
            Some(path) => take(programs, path),
            None => Ok(()),
        }
    })
    .await
}

/// Each dictation goes through this one from now on, or through none.
#[tauri::command]
pub async fn own_program_each(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    id: Option<String>,
) -> Result<Vec<OwnProgram>, String> {
    change(&window, &app, move |programs| {
        for program in programs {
            program.each = Some(&program.id) == id.as_ref();
        }
        Ok(())
    })
    .await
}

/// Forgets one of them, or all.
#[tauri::command]
pub async fn own_program_forget(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    id: Option<String>,
) -> Result<Vec<OwnProgram>, String> {
    let Some(id) = id else {
        forget(&folder(&app)?).map_err(|e| e.to_string())?;
        return Ok(vec![]);
    };
    change(&window, &app, move |programs| {
        programs.retain(|one| one.id != id);
        Ok(())
    })
    .await
}

/// The text as a program of the user gives it back: the one with this `id`, or
/// the one for each dictation. Nothing without one.
#[tauri::command]
pub async fn own_program_run(
    app: tauri::AppHandle,
    text: String,
    language: String,
    into: String,
    id: Option<String>,
) -> Result<Option<Answer>, String> {
    with_programs(&app, move |_, programs| {
        let Some(program) = programs.iter().find(|one| match &id {
            Some(id) => one.id == *id,
            None => one.each,
        }) else {
            return Ok(None);
        };
        let started = Instant::now();
        let about = [
            ("SONOLECT_LANGUAGE", language.as_str()),
            ("SONOLECT_APP", into.as_str()),
        ];
        let answer = run_chosen(program, &text, about, LONGEST);
        line("own program")
            .word(
                "result",
                match &answer {
                    Answer::Text(_) => "text",
                    Answer::NotStarted(_) => "not-started",
                    Answer::Changed => "changed",
                    Answer::Slow => "slow",
                    Answer::Failed(_) => "failed",
                    Answer::Unusable => "unusable",
                },
            )
            .ms("ms", started.elapsed())
            .write();
        Ok(Some(answer))
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    const ABOUT: [(&str, &str); 2] = [("SONOLECT_LANGUAGE", "fr"), ("SONOLECT_APP", "notes")];
    /// A computer that tests much at a time starts PowerShell slowly.
    const PATIENT: Duration = Duration::from_secs(60);

    /// A script in a folder with a name that is hard on shells.
    fn script(windows: &str, elsewhere: &str) -> (tempfile::TempDir, PathBuf) {
        let folder = tempfile::tempdir().unwrap();
        let place = folder.path().join("it's & é");
        std::fs::create_dir(&place).unwrap();
        #[cfg(windows)]
        let (file, text) = ("my script.ps1", format!("\u{feff}{windows}"));
        #[cfg(not(windows))]
        let (file, text) = ("my script", format!("#!/bin/sh\n{elsewhere}\n"));
        let _ = (windows, elsewhere);
        let path = place.join(file);
        std::fs::write(&path, text).unwrap();
        #[cfg(unix)]
        std::fs::set_permissions(&path, std::os::unix::fs::PermissionsExt::from_mode(0o755))
            .unwrap();
        (folder, path)
    }

    #[test]
    fn a_text_goes_through_unharmed_and_comes_back_changed() {
        let (_folder, path) = script(
            r#""<" + (@($input) -join "`n") + "> $env:SONOLECT_LANGUAGE $env:SONOLECT_APP""#,
            r#"printf '<%s> %s %s\n' "$(cat)" "$SONOLECT_LANGUAGE" "$SONOLECT_APP""#,
        );
        let text = "Où est l’été ? 😀 \"$(calc)\" & %PATH%\nLigne 2";
        assert_eq!(
            run(&path, text, ABOUT, PATIENT),
            Answer::Text(format!("<{text}> fr notes"))
        );
    }

    #[test]
    fn one_that_fails_says_why() {
        let (_folder, path) = script(
            "throw 'No such word'; 'half a text'",
            "echo 'No such word' >&2; echo 'half a text'; exit 3",
        );
        let Answer::Failed(why) = run(&path, "one", ABOUT, PATIENT) else {
            panic!("it failed");
        };
        assert!(why.contains("No such word"), "{why}");
    }

    #[test]
    fn one_that_hangs_is_ended_with_what_it_started() {
        let (folder, path) = script(
            "powershell -NoProfile -Command \"Start-Sleep 4; 'x' > late.txt\"",
            "(sleep 4; echo x > late.txt)",
        );
        let started = Instant::now();
        let answer = run(&path, "one", ABOUT, Duration::from_secs(2));
        assert_eq!(answer, Answer::Slow);
        assert!(started.elapsed() < Duration::from_secs(4), "nobody waits");
        thread::sleep(Duration::from_secs(5));
        let late = folder.path().join("it's & é").join("late.txt");
        assert!(!late.exists(), "it went on");
    }

    #[test]
    fn what_it_leaves_running_ends_with_it() {
        let (folder, path) = script(
            "$late = 'Start-Sleep 4; ''x'' > late.txt'\nStart-Process powershell -WindowStyle Hidden -ArgumentList '-NoProfile', '-Command', $late\n'changed'",
            "(sleep 4; echo x > late.txt) > /dev/null 2>&1 &\necho changed",
        );
        assert_eq!(
            run(&path, "one", ABOUT, PATIENT),
            Answer::Text("changed".into())
        );
        thread::sleep(Duration::from_secs(7));
        let late = folder.path().join("it's & é").join("late.txt");
        assert!(!late.exists(), "it went on");
    }

    #[test]
    fn no_text_or_far_too_much_is_no_answer() {
        let (_folder, silent) = script("$null = @($input)", "cat > /dev/null");
        assert_eq!(run(&silent, "one", ABOUT, PATIENT), Answer::Unusable);
        let (_folder, endless) = script(
            "$much = 'x' * 100000; while ($true) { $much }",
            "while true; do printf '%01000d' 0; done",
        );
        assert_eq!(run(&endless, "one", ABOUT, PATIENT), Answer::Unusable);
    }

    fn chosen(path: &Path) -> Vec<Chosen> {
        let mut programs = vec![];
        take(&mut programs, path.to_owned()).unwrap();
        programs
    }

    #[test]
    fn programs_are_kept_until_they_are_forgotten_and_missed_when_they_are_gone() {
        let folder = tempfile::tempdir().unwrap();
        let folder = folder.path();
        assert_eq!(read(folder), []);
        let paths: Vec<_> = (0..=MOST_PROGRAMS)
            .map(|name| folder.join(format!("program {name}")))
            .collect();
        for path in &paths {
            std::fs::write(path, "x").unwrap();
        }
        let mut programs = vec![];
        for path in &paths[..MOST_PROGRAMS] {
            take(&mut programs, path.clone()).unwrap();
        }
        assert!(take(&mut programs, paths[MOST_PROGRAMS].clone()).is_err());
        take(&mut programs, paths[1].clone()).unwrap();
        assert_eq!(programs.len(), MOST_PROGRAMS, "the same one once");
        let each: Vec<_> = programs.iter().map(|one| one.each).collect();
        assert_eq!(each, [true, false, false, false, false]);
        write(folder, &programs).unwrap();
        assert_eq!(read(folder), programs);

        std::fs::remove_file(&paths[0]).unwrap();
        let there = shown(read(folder), true);
        assert!(!there[0].found && !there[0].changed);
        assert!(there[1].found && !there[1].changed);
        assert!(matches!(
            run_chosen(&programs[0], "one", ABOUT, PATIENT),
            Answer::NotStarted(_)
        ));
        write(folder, &[]).unwrap();
        forget(folder).unwrap();
        assert_eq!(read(folder), []);
    }

    #[test]
    fn one_from_before_the_content_counted_goes_on_as_it_was() {
        let folder = tempfile::tempdir().unwrap();
        let folder = folder.path();
        let path = folder.join("mine");
        std::fs::write(&path, "first").unwrap();
        write_whole(&folder.join(FILE), &json!({ "path": path })).unwrap();
        let [program] = &read(folder)[..] else {
            panic!("it is gone");
        };
        assert!(program.each && program.sum.is_some());
        assert!(!shown(read(folder), true)[0].changed);
        // From then on, its content counts.
        std::fs::write(&path, "other").unwrap();
        assert!(shown(read(folder), true)[0].changed);
    }

    #[test]
    fn what_comes_to_the_place_of_a_lost_program_is_not_trusted() {
        let (_folder, path) = script("'first'", "echo first");
        let lost = path.with_extension("gone");
        std::fs::rename(&path, &lost).unwrap();
        let folder = tempfile::tempdir().unwrap();
        let folder = folder.path();
        write_whole(&folder.join(FILE), &json!({ "path": path })).unwrap();
        let there = shown(read(folder), true);
        assert!(!there[0].found && !there[0].changed);
        // Nobody has seen what is there now.
        std::fs::rename(&lost, &path).unwrap();
        assert!(shown(read(folder), true)[0].changed);
        let answer = |programs: &[Chosen]| run_chosen(&programs[0], "one", ABOUT, PATIENT);
        let mut programs = read(folder);
        assert_eq!(answer(&programs), Answer::Changed);
        take(&mut programs, path).unwrap();
        assert_eq!(answer(&programs), Answer::Text("first".into()));
    }

    #[test]
    fn a_changed_file_does_not_run_until_the_user_says_so() {
        let (_folder, path) = script("'first'", "echo first");
        let mut programs = chosen(&path);
        let answer = |programs: &[Chosen]| run_chosen(&programs[0], "one", ABOUT, PATIENT);
        assert_eq!(answer(&programs), Answer::Text("first".into()));
        // As long as before, and as old: only its content tells.
        let before = std::fs::metadata(&path).unwrap();
        let text = std::fs::read_to_string(&path).unwrap();
        std::fs::write(&path, text.replace("first", "other")).unwrap();
        let file = File::options().write(true).open(&path).unwrap();
        file.set_modified(before.modified().unwrap()).unwrap();
        drop(file);
        let after = std::fs::metadata(&path).unwrap();
        assert_eq!(after.len(), before.len());
        assert_eq!(after.modified().unwrap(), before.modified().unwrap());
        assert_eq!(answer(&programs), Answer::Changed);
        assert!(shown(programs.clone(), true)[0].changed);
        take(&mut programs, path).unwrap();
        assert_eq!(answer(&programs), Answer::Text("other".into()));
    }

    /// It is open while it runs: that must keep nobody from starting it.
    #[cfg(windows)]
    #[test]
    fn a_program_runs_while_it_is_held() {
        let folder = tempfile::tempdir().unwrap();
        let windows = PathBuf::from(std::env::var_os("SystemRoot").unwrap());
        let path = folder.path().join("sort it.exe");
        std::fs::copy(windows.join(r"System32\sort.exe"), &path).unwrap();
        assert_eq!(
            run_chosen(&chosen(&path)[0], "pear\r\napple\r\n", ABOUT, PATIENT),
            Answer::Text("apple\npear".into())
        );
        let held = hold(&path).unwrap();
        assert!(std::fs::write(&path, "x").is_err(), "it can be changed");
        drop(held);
    }
}
