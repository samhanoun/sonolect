//! A program of the user's own that each dictation goes through before it is
//! pasted. It gets the text as its input and answers with the new one.
//!
//! Only the file dialog of the system chooses it, so no page can say what is
//! run. No shell reads its path, and the text is never part of a command.

use std::{
    io::{Read, Write},
    path::{Path, PathBuf},
    process::{Child, Command, ExitStatus, Stdio},
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};

use serde::{Deserialize, Serialize};
use serde_json::json;
use tauri::Manager;

use super::{ai_tools::write_whole, diagnostics::line, file_import};

const FILE: &str = "own-program.json";
/// A dictation waits for it: nobody wants to wait longer.
const LONGEST: Duration = Duration::from_secs(5);
const MOST_BYTES: u64 = 1_000_000;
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

#[derive(Debug, PartialEq, Serialize, Deserialize)]
pub struct OwnProgram {
    path: PathBuf,
    /// Whether it is still there.
    #[serde(default)]
    found: bool,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", tag = "how", content = "what")]
pub enum Answer {
    Text(String),
    /// It is no longer where it was, or is none.
    NotStarted(String),
    Slow,
    /// It ended with an error, and said this.
    Failed(String),
    /// No text, or more than anybody dictates, or not UTF-8.
    Unusable,
}

fn read(folder: &Path) -> Option<OwnProgram> {
    let bytes = std::fs::read(folder.join(FILE)).ok()?;
    let mut program: OwnProgram = serde_json::from_slice(&bytes).ok()?;
    program.found = program.path.is_file();
    Some(program)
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

#[tauri::command]
pub fn own_program_state(app: tauri::AppHandle) -> Result<Option<OwnProgram>, String> {
    Ok(read(&folder(&app)?))
}

/// Lets the user choose one. `kind` is what the dialog calls them. The one
/// from before stays if the dialog is closed.
#[tauri::command]
pub async fn own_program_choose(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    kind: String,
) -> Result<Option<OwnProgram>, String> {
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
    let folder = folder(&app)?;
    if let Some(path) = chosen.first() {
        #[cfg(windows)]
        if !path.extension().is_some_and(|kind| {
            PROGRAMS
                .iter()
                .any(|known| kind.eq_ignore_ascii_case(known))
        }) {
            return Err("Choose a program (.exe) or a PowerShell script (.ps1).".into());
        }
        std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
        write_whole(&folder.join(FILE), &json!({ "path": path })).map_err(|e| e.to_string())?;
    }
    Ok(read(&folder))
}

#[tauri::command]
pub fn own_program_forget(app: tauri::AppHandle) -> Result<(), String> {
    forget(&folder(&app)?).map_err(|e| e.to_string())
}

/// The text as the user's program gives it back. Nothing without a program.
#[tauri::command]
pub async fn own_program_run(
    app: tauri::AppHandle,
    text: String,
    language: String,
    into: String,
) -> Result<Option<Answer>, String> {
    let Some(program) = read(&folder(&app)?) else {
        return Ok(None);
    };
    tauri::async_runtime::spawn_blocking(move || {
        let started = Instant::now();
        let about = [
            ("SONOLECT_LANGUAGE", language.as_str()),
            ("SONOLECT_APP", into.as_str()),
        ];
        let answer = run(&program.path, &text, about, LONGEST);
        line("own program")
            .word(
                "result",
                match &answer {
                    Answer::Text(_) => "text",
                    Answer::NotStarted(_) => "not-started",
                    Answer::Slow => "slow",
                    Answer::Failed(_) => "failed",
                    Answer::Unusable => "unusable",
                },
            )
            .ms("ms", started.elapsed())
            .write();
        Some(answer)
    })
    .await
    .map_err(|e| e.to_string())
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

    #[test]
    fn it_is_kept_until_it_is_forgotten_and_missed_when_it_is_gone() {
        let folder = tempfile::tempdir().unwrap();
        let folder = folder.path();
        assert_eq!(read(folder), None);
        let path = folder.join("mine");
        std::fs::write(&path, "x").unwrap();
        write_whole(&folder.join(FILE), &json!({ "path": path })).unwrap();
        assert!(read(folder).unwrap().found);
        std::fs::remove_file(&path).unwrap();
        assert!(!read(folder).unwrap().found);
        assert!(matches!(
            run(&path, "one", ABOUT, PATIENT),
            Answer::NotStarted(_)
        ));
        forget(folder).unwrap();
        forget(folder).unwrap();
        assert_eq!(read(folder), None);
    }
}
