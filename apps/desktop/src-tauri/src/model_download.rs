//! Models the app installs when the user asks for them. Each one is pinned in
//! the code by its size and SHA-256: a download is written to a `.part` file
//! and only moved into place once both match. Only the model itself is
//! requested; no audio or transcript is sent.
//!
//! The pin is checked again at load time only where a caller uses
//! `read_verified`. Today that is the speaker model alone, which is hashed
//! before every load and parsed from the checked bytes. The Whisper model is
//! checked against its pin when it is downloaded; when it is loaded,
//! `local_engine` only checks its size and GGML magic number before
//! whisper.cpp opens the file.
//!
//! A download can be stopped at any moment. What came until then stays in the
//! `.part` file, and the next download goes on from there; `discard` throws it
//! away. A connection that is lost on the way is tried again without asking.
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{self, Read, Seek, Write},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::{self, RecvTimeoutError},
        Mutex,
    },
    time::{Duration, Instant},
};
use tauri::Emitter;

/// A published model file and what it must be once it is on disk.
pub struct PinnedModel {
    pub url: &'static str,
    pub sha256: &'static str,
    pub size: u64,
}

/// Destinations being downloaded right now: two downloads of the same model
/// would write the same `.part` file.
static DOWNLOADING: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());

/// Marks a destination as being downloaded until it is dropped.
struct Downloading(PathBuf);

impl Downloading {
    fn start(dest: &Path) -> Result<Self, String> {
        let mut busy = DOWNLOADING
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if busy.iter().any(|path| path == dest) {
            return Err("A model download is already running.".into());
        }
        busy.push(dest.to_path_buf());
        Ok(Self(dest.to_path_buf()))
    }
}

impl Drop for Downloading {
    fn drop(&mut self) {
        DOWNLOADING
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .retain(|path| *path != self.0);
    }
}

/// Downloads `model` to `dest`, announcing the percentage done with `event`.
pub fn download_verified(
    app: &tauri::AppHandle,
    model: &PinnedModel,
    dest: &Path,
    event: &str,
) -> Result<(), String> {
    let mut told = None;
    let mut progress = |done: u64| {
        let percent = (done * 100 / model.size) as u32;
        if told != Some(percent) {
            told = Some(percent);
            let _ = app.emit(event, percent);
        }
    };
    let never = AtomicBool::new(false);
    download_resumable(&model.into(), dest, &never, &mut progress).map_err(String::from)
}

fn partial_path(dest: &Path) -> PathBuf {
    let mut name = dest.file_name().unwrap_or_default().to_os_string();
    name.push(".part");
    dest.with_file_name(name)
}

fn hex(digest: &[u8]) -> String {
    digest.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// A file for `download_resumable`. The address can be put together while the
/// app runs, for models of many files.
pub struct PinnedFile {
    pub url: String,
    pub sha256: &'static str,
    pub size: u64,
}

impl From<&PinnedModel> for PinnedFile {
    fn from(model: &PinnedModel) -> Self {
        Self {
            url: model.url.into(),
            sha256: model.sha256,
            size: model.size,
        }
    }
}

impl PinnedFile {
    /// Whether `bytes` are the whole file, unchanged.
    pub fn matches(&self, bytes: &[u8]) -> bool {
        bytes.len() as u64 == self.size && hex(&Sha256::digest(bytes)) == self.sha256
    }
}

#[derive(Debug, PartialEq)]
pub enum DownloadError {
    /// `cancel` was set. Each caller has its own words for it.
    Cancelled,
    Failed(String),
}

impl From<String> for DownloadError {
    fn from(message: String) -> Self {
        Self::Failed(message)
    }
}

impl From<DownloadError> for String {
    fn from(error: DownloadError) -> Self {
        match error {
            DownloadError::Cancelled => "The download was stopped.".into(),
            DownloadError::Failed(message) => message,
        }
    }
}

impl From<&str> for DownloadError {
    fn from(message: &str) -> Self {
        Self::Failed(message.into())
    }
}

const NO_CONNECTION: &str =
    "The download server cannot be reached. Check your internet connection and try again.";
const INTERRUPTED: &str = "The download was interrupted. Try again: it goes on where it stopped.";
const DISK_FULL: &str = "There is not enough free space on the disk for this download.";
const BAD_CHECKSUM: &str = "Model checksum failed. Please retry the download.";

/// Without an answer or new data for this long, the connection is lost. There
/// is no limit on the whole download: a slow line is no failure.
const NO_DATA: Duration = Duration::from_secs(30);
/// How often `cancel` is looked at while nothing arrives.
const CANCEL_CHECK: Duration = Duration::from_millis(100);
/// The pauses before a connection that was lost on the way is tried again. A
/// router that starts again and a computer that wakes up need about that long.
const TRY_AGAIN_AFTER: [Duration; 4] = [
    Duration::from_secs(1),
    Duration::from_secs(4),
    Duration::from_secs(15),
    Duration::from_secs(40),
];
/// What stays free on the disk: a computer without any space misbehaves.
const LEFT_FREE: u64 = 100_000_000;

/// Downloads `file` to `dest` until `cancel` is set, telling `progress` how
/// many bytes are there. What came until then, or before a lost connection, is
/// kept in the `.part` file and is not asked for again, also when the server
/// refuses for a while. `dest` only ever appears whole and checked.
pub fn download_resumable(
    file: &PinnedFile,
    dest: &Path,
    cancel: &AtomicBool,
    progress: &mut dyn FnMut(u64),
) -> Result<(), DownloadError> {
    let _downloading = Downloading::start(dest)?;
    let folder = dest.parent().ok_or("Invalid model directory")?;
    fs::create_dir_all(folder).map_err(disk_error)?;
    if let Some(free) = free_space(folder) {
        enough_space(file.size - partial_size(dest).min(file.size), free)?;
    }
    let client = reqwest::blocking::Client::builder()
        .https_only(true)
        .connect_timeout(NO_DATA)
        // For each operation, not for the whole answer.
        .timeout(NO_DATA)
        .build()
        .map_err(|e| e.to_string())?;
    let attempt = |progress: &mut dyn FnMut(u64)| {
        let (client, url) = (client.clone(), file.url.clone());
        let open = move |start| open_at(&client, &url, start);
        receive(open, file, &partial_path(dest), cancel, progress)
    };
    let received = patiently(attempt, &TRY_AGAIN_AFTER, cancel, progress);
    put_in_place(received, dest)
}

/// Makes `attempt` again after a lost connection, with a pause from `pauses`
/// before each. They start over whenever more of the file has arrived than ever
/// before. Before anything has, there is no second attempt: whoever has no
/// connection wants to know it at once.
fn patiently(
    mut attempt: impl FnMut(&mut dyn FnMut(u64)) -> Result<(), Unfinished>,
    pauses: &[Duration],
    cancel: &AtomicBool,
    progress: &mut dyn FnMut(u64),
) -> Result<(), Unfinished> {
    let mut furthest = None;
    let mut left = [].iter();
    loop {
        let mut further = false;
        let result = attempt(&mut |done| {
            further |= furthest.is_some_and(|furthest| done > furthest);
            furthest = furthest.max(Some(done));
            progress(done);
        });
        if further {
            left = pauses.iter();
        }
        match (result, left.next()) {
            (Err(Unfinished::Interrupted(_)), Some(pause)) => {
                let since = Instant::now();
                while since.elapsed() < *pause {
                    if cancel.load(Ordering::SeqCst) {
                        return Err(Unfinished::Stopped);
                    }
                    std::thread::sleep(CANCEL_CHECK.min(*pause));
                }
            }
            (result, _) => return result,
        }
    }
}

/// How much of `dest` an earlier download has left.
pub fn partial_size(dest: &Path) -> u64 {
    fs::metadata(partial_path(dest)).map_or(0, |metadata| metadata.len())
}

/// Throws away what a stopped download has left of `dest`.
pub fn discard(dest: &Path) -> Result<(), String> {
    let _not_now = Downloading::start(dest)?;
    match fs::remove_file(partial_path(dest)) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => Err(disk_error(error)),
        _ => Ok(()),
    }
}

/// Whether `needed` more bytes fit where `free` are free.
fn enough_space(needed: u64, free: u64) -> Result<(), String> {
    match (needed + LEFT_FREE).saturating_sub(free) {
        0 => Ok(()),
        missing => Err(format!(
            "This download needs {} MB more free space on the disk.",
            missing.div_ceil(1_000_000)
        )),
    }
}

/// How many bytes this user can still write into `folder`; nothing if the
/// system does not say.
#[cfg(windows)]
fn free_space(folder: &Path) -> Option<u64> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    let name: Vec<u16> = folder.as_os_str().encode_wide().chain([0]).collect();
    let mut free = 0u64;
    let told = unsafe {
        GetDiskFreeSpaceExW(
            name.as_ptr(),
            &mut free,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
        )
    };
    (told != 0).then_some(free)
}

#[cfg(unix)]
#[allow(clippy::unnecessary_cast)] // The fields have other sizes on other systems.
fn free_space(folder: &Path) -> Option<u64> {
    use std::os::unix::ffi::OsStrExt;
    let name = std::ffi::CString::new(folder.as_os_str().as_bytes()).ok()?;
    let mut disk = std::mem::MaybeUninit::<libc::statvfs>::uninit();
    let disk = unsafe {
        if libc::statvfs(name.as_ptr(), disk.as_mut_ptr()) != 0 {
            return None;
        }
        disk.assume_init()
    };
    Some(disk.f_bavail as u64 * disk.f_frsize as u64)
}

/// Asks for a file from the byte `start` on. Returns where the answer really
/// starts: a server may ignore the wish and send everything.
fn open_at(
    client: &reqwest::blocking::Client,
    url: &str,
    start: u64,
) -> Result<(u64, reqwest::blocking::Response), String> {
    use reqwest::{header, StatusCode};
    let ask = |start: u64| {
        let request = match start {
            0 => client.get(url),
            start => client
                .get(url)
                .header(header::RANGE, format!("bytes={start}-")),
        };
        request.send().map_err(|error| {
            if error.is_connect() || error.is_timeout() || error.is_request() {
                NO_CONNECTION.to_string()
            } else {
                format!("Model download failed: {}", error.without_url())
            }
        })
    };
    let begins_at = |response: &reqwest::blocking::Response| {
        let range = response.headers().get(header::CONTENT_RANGE)?;
        let from = range.to_str().ok()?.strip_prefix("bytes ")?;
        from.split('-').next()?.parse::<u64>().ok()
    };
    let response = ask(start)?;
    match response.status() {
        StatusCode::PARTIAL_CONTENT if begins_at(&response) == Some(start) => {
            return Ok((start, response));
        }
        StatusCode::RANGE_NOT_SATISFIABLE | StatusCode::PARTIAL_CONTENT if start > 0 => {}
        StatusCode::OK => return Ok((0, response)),
        status => return Err(format!("Model download failed: {status}")),
    }
    // No use of what is there: without this, every next try would end here too.
    let response = ask(0)?;
    match response.status() {
        StatusCode::OK => Ok((0, response)),
        status => Err(format!("Model download failed: {status}")),
    }
}

/// What the thread that reads from the network says.
enum Arrived {
    /// The answer begins at this byte of the file.
    From(u64),
    Bytes(Vec<u8>),
    Failed(String),
    End,
}

/// Reads on a thread of its own: a connection that hangs must not delay a
/// cancel. The thread ends at its next message once nobody listens.
fn arrivals<S: Read>(
    open: impl FnOnce(u64) -> Result<(u64, S), String> + Send + 'static,
    start: u64,
) -> mpsc::Receiver<Arrived> {
    let (sender, receiver) = mpsc::sync_channel(16);
    std::thread::spawn(move || {
        let mut source = match open(start) {
            Ok((from, source)) => {
                if sender.send(Arrived::From(from)).is_err() {
                    return;
                }
                source
            }
            Err(message) => {
                let _ = sender.send(Arrived::Failed(message));
                return;
            }
        };
        loop {
            let mut buffer = vec![0u8; 65536];
            let arrived = match source.read(&mut buffer) {
                Ok(0) => Arrived::End,
                Ok(count) => {
                    buffer.truncate(count);
                    Arrived::Bytes(buffer)
                }
                Err(_) => Arrived::Failed(INTERRUPTED.into()),
            };
            let last = !matches!(arrived, Arrived::Bytes(_));
            if sender.send(arrived).is_err() || last {
                return;
            }
        }
    });
    receiver
}

/// Why the `.part` file is not the whole file yet.
enum Unfinished {
    /// The connection or the server: what came so far is good.
    Interrupted(String),
    /// `cancel` was set: what came so far is good.
    Stopped,
    /// Its content or the disk: the next download starts afresh.
    Lost(String),
}

impl<T: Into<String>> From<T> for Unfinished {
    fn from(error: T) -> Self {
        Self::Lost(error.into())
    }
}

/// Moves the `.part` file to `dest` once it is `received`.
fn put_in_place(received: Result<(), Unfinished>, dest: &Path) -> Result<(), DownloadError> {
    let partial = partial_path(dest);
    let placed = received
        .and_then(|()| fs::rename(&partial, dest).map_err(|error| disk_error(error).into()));
    placed.map_err(|unfinished| match unfinished {
        Unfinished::Interrupted(message) => message.into(),
        Unfinished::Stopped => DownloadError::Cancelled,
        Unfinished::Lost(message) => {
            let _ = fs::remove_file(&partial);
            message.into()
        }
    })
}

/// Completes the `.part` file and checks it.
fn receive<S: Read>(
    open: impl FnOnce(u64) -> Result<(u64, S), String> + Send + 'static,
    file: &PinnedFile,
    partial: &Path,
    cancel: &AtomicBool,
    progress: &mut dyn FnMut(u64),
) -> Result<(), Unfinished> {
    let (mut output, mut hash, mut done) = already_there(partial, file).map_err(disk_error)?;
    progress(done);
    let arrivals = arrivals(open, done);
    loop {
        if cancel.load(Ordering::SeqCst) {
            // The next download reads it again.
            let _ = output.sync_all();
            return Err(Unfinished::Stopped);
        }
        match arrivals.recv_timeout(CANCEL_CHECK) {
            Ok(Arrived::From(from)) if from != done => {
                output
                    .set_len(0)
                    .and_then(|()| output.rewind())
                    .map_err(disk_error)?;
                hash = Sha256::new();
                done = 0;
            }
            Ok(Arrived::From(_)) | Err(RecvTimeoutError::Timeout) => {}
            Ok(Arrived::Bytes(bytes)) => {
                done += bytes.len() as u64;
                if done > file.size {
                    return Err("Model exceeded its expected size.".into());
                }
                hash.update(&bytes);
                output.write_all(&bytes).map_err(disk_error)?;
                progress(done);
            }
            Ok(Arrived::Failed(message)) => return Err(Unfinished::Interrupted(message)),
            Ok(Arrived::End) => break,
            Err(RecvTimeoutError::Disconnected) => {
                return Err(Unfinished::Interrupted(INTERRUPTED.into()));
            }
        }
    }
    output.sync_all().map_err(disk_error)?;
    if done < file.size {
        return Err(Unfinished::Interrupted(INTERRUPTED.into()));
    }
    if hex(&hash.finalize()) != file.sha256 {
        return Err(BAD_CHECKSUM.into());
    }
    Ok(())
}

/// The `.part` file, open at its end, with the hash and the size of what an
/// earlier download left in it. One that is as long as the file or longer has
/// failed its check: it is emptied.
fn already_there(partial: &Path, file: &PinnedFile) -> io::Result<(fs::File, Sha256, u64)> {
    let mut output = fs::OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(partial)?;
    let mut hash = Sha256::new();
    let mut done = output.metadata()?.len();
    if done >= file.size {
        output.set_len(0)?;
        done = 0;
    }
    let mut buffer = vec![0u8; 1 << 20];
    let mut left = done;
    while left > 0 {
        let count = output.read(&mut buffer)?;
        if count == 0 {
            break;
        }
        hash.update(&buffer[..count]);
        left -= count as u64;
    }
    Ok((output, hash, done))
}

fn disk_error(error: io::Error) -> String {
    match error.kind() {
        io::ErrorKind::StorageFull | io::ErrorKind::QuotaExceeded => DISK_FULL.into(),
        _ => error.to_string(),
    }
}

/// Why a model on disk cannot be used.
#[derive(Debug, PartialEq)]
pub enum Unusable {
    Missing,
    /// Not the pinned file: another size or another hash.
    Mismatch,
    Unreadable(String),
}

/// The bytes of the model at `path`, once their size and SHA-256 match the
/// pin. A file of the wrong size is not read at all.
pub fn read_verified(path: &Path, model: &PinnedModel) -> Result<Vec<u8>, Unusable> {
    let size = match fs::metadata(path) {
        Ok(metadata) if metadata.is_file() => metadata.len(),
        Ok(_) => return Err(Unusable::Mismatch),
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Err(Unusable::Missing),
        Err(error) => return Err(Unusable::Unreadable(error.to_string())),
    };
    if size != model.size {
        return Err(Unusable::Mismatch);
    }
    let bytes = fs::read(path).map_err(|error| Unusable::Unreadable(error.to_string()))?;
    if bytes.len() as u64 != model.size || hex(&Sha256::digest(&bytes)) != model.sha256 {
        return Err(Unusable::Mismatch);
    }
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    fn pin(data: &[u8]) -> PinnedModel {
        PinnedModel {
            url: "https://example.invalid/model",
            sha256: hex(&Sha256::digest(data)).leak(),
            size: data.len() as u64,
        }
    }

    fn model_bytes() -> Vec<u8> {
        (0..3_000_000u32).map(|i| (i * 7 % 251) as u8).collect()
    }

    #[test]
    fn a_model_is_checked_again_before_it_is_read() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("model.onnx");
        let data = model_bytes();
        assert_eq!(read_verified(&path, &pin(&data)), Err(Unusable::Missing));
        let mut damaged = data.clone();
        damaged[0] ^= 1;
        fs::write(&path, &damaged).unwrap();
        assert_eq!(read_verified(&path, &pin(&data)), Err(Unusable::Mismatch));
        fs::write(&path, &data[..10]).unwrap();
        assert_eq!(read_verified(&path, &pin(&data)), Err(Unusable::Mismatch));
        assert_eq!(
            read_verified(folder.path(), &pin(&data)),
            Err(Unusable::Mismatch)
        );
    }

    #[test]
    fn one_download_of_a_model_at_a_time() {
        let folder = tempfile::tempdir().unwrap();
        let dest = folder.path().join("model.onnx");
        let first = Downloading::start(&dest).unwrap();
        assert_eq!(
            Downloading::start(&dest).err().unwrap(),
            "A model download is already running."
        );
        // Another model can download meanwhile.
        let other = Downloading::start(&folder.path().join("other.bin")).unwrap();
        drop(first);
        assert!(Downloading::start(&dest).is_ok());
        drop(other);
    }

    /// Gives `data` in small reads, then fails or ends.
    struct Source {
        data: Cursor<Vec<u8>>,
        fails_at_the_end: bool,
    }

    impl Read for Source {
        fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
            let longest = buffer.len().min(10_000);
            match self.data.read(&mut buffer[..longest])? {
                0 if self.fails_at_the_end => Err(io::ErrorKind::ConnectionReset.into()),
                count => Ok(count),
            }
        }
    }

    fn whole(data: &[u8]) -> Source {
        Source {
            data: Cursor::new(data.to_vec()),
            fails_at_the_end: false,
        }
    }

    fn broken_after(data: &[u8], count: usize) -> Source {
        Source {
            data: Cursor::new(data[..count].to_vec()),
            fails_at_the_end: true,
        }
    }

    /// One attempt, as `download_resumable` makes it.
    fn save_resumable(
        open: impl FnOnce(u64) -> Result<(u64, Source), String> + Send + 'static,
        file: &PinnedFile,
        dest: &Path,
        cancel: &AtomicBool,
        progress: &mut dyn FnMut(u64),
    ) -> Result<(), DownloadError> {
        let received = receive(open, file, &partial_path(dest), cancel, progress);
        put_in_place(received, dest)
    }

    fn save(
        open: impl FnOnce(u64) -> Result<(u64, Source), String> + Send + 'static,
        file: &PinnedFile,
        dest: &Path,
    ) -> Result<(), DownloadError> {
        save_resumable(open, file, dest, &AtomicBool::new(false), &mut |_| {})
    }

    fn failed(message: &str) -> Result<(), DownloadError> {
        Err(DownloadError::Failed(message.into()))
    }

    #[test]
    fn a_lost_connection_is_taken_up_where_it_stopped() {
        let folder = tempfile::tempdir().unwrap();
        let dest = folder.path().join("model.bin");
        let data = model_bytes();
        let file = PinnedFile::from(&pin(&data));

        let first = broken_after(&data, 1_234_567);
        assert_eq!(save(|_| Ok((0, first)), &file, &dest), failed(INTERRUPTED));
        assert!(!dest.exists());

        // No connection at all: nothing is lost.
        let offline = save(|_| Err(NO_CONNECTION.into()), &file, &dest);
        assert_eq!(offline, failed(NO_CONNECTION));

        let rest = whole(&data[1_234_567..]);
        let mut seen = vec![];
        save_resumable(
            move |start| {
                assert_eq!(start, 1_234_567);
                Ok((start, rest))
            },
            &file,
            &dest,
            &AtomicBool::new(false),
            &mut |done| seen.push(done),
        )
        .unwrap();
        assert_eq!(seen.first(), Some(&1_234_567));
        assert_eq!(seen.last(), Some(&file.size));
        assert_eq!(fs::read(&dest).unwrap(), data);
        assert!(!partial_path(&dest).exists());
    }

    #[test]
    fn a_refusal_of_the_server_loses_nothing() {
        let folder = tempfile::tempdir().unwrap();
        let dest = folder.path().join("model.bin");
        let data = model_bytes();
        let file = PinnedFile::from(&pin(&data));
        fs::write(partial_path(&dest), &data[..500_000]).unwrap();
        for status in ["503 Service Unavailable", "429 Too Many Requests"] {
            let refusal = format!("Model download failed: {status}");
            let message = refusal.clone();
            assert_eq!(save(|_| Err(message), &file, &dest), failed(&refusal));
            let kept = fs::metadata(partial_path(&dest)).map(|part| part.len());
            assert_eq!(kept.ok(), Some(500_000), "{status}");
        }
        let rest = whole(&data[500_000..]);
        save(move |start| Ok((start, rest)), &file, &dest).unwrap();
        assert_eq!(fs::read(&dest).unwrap(), data);
    }

    #[test]
    fn a_server_that_sends_everything_again_is_understood() {
        let folder = tempfile::tempdir().unwrap();
        let dest = folder.path().join("model.bin");
        let data = model_bytes();
        let file = PinnedFile::from(&pin(&data));
        fs::write(partial_path(&dest), &data[..500_000]).unwrap();
        let everything = whole(&data);
        save(|_| Ok((0, everything)), &file, &dest).unwrap();
        assert_eq!(fs::read(&dest).unwrap(), data);
    }

    #[test]
    fn a_damaged_part_is_thrown_away_and_the_next_download_is_clean() {
        let folder = tempfile::tempdir().unwrap();
        let dest = folder.path().join("model.bin");
        let data = model_bytes();
        let file = PinnedFile::from(&pin(&data));
        fs::write(partial_path(&dest), vec![7u8; 1_000]).unwrap();
        let rest = whole(&data[1_000..]);
        assert_eq!(
            save(move |start| Ok((start, rest)), &file, &dest),
            failed(BAD_CHECKSUM)
        );
        assert!(!dest.exists() && !partial_path(&dest).exists());

        // A `.part` file longer than the model is no beginning of it.
        fs::write(partial_path(&dest), vec![7u8; data.len() + 1]).unwrap();
        let everything = whole(&data);
        save(
            move |start| {
                assert_eq!(start, 0);
                Ok((0, everything))
            },
            &file,
            &dest,
        )
        .unwrap();
        assert_eq!(fs::read(&dest).unwrap(), data);
    }

    #[test]
    fn a_file_too_short_or_too_long_is_never_installed() {
        let folder = tempfile::tempdir().unwrap();
        let dest = folder.path().join("model.bin");
        let data = model_bytes();
        let file = PinnedFile::from(&pin(&data));
        let short = whole(&data[..1_000]);
        assert_eq!(save(|_| Ok((0, short)), &file, &dest), failed(INTERRUPTED));
        fs::remove_file(partial_path(&dest)).unwrap();
        let mut longer = data.clone();
        longer.extend([0; 10]);
        let long = whole(&longer);
        assert_eq!(
            save(|_| Ok((0, long)), &file, &dest),
            failed("Model exceeded its expected size.")
        );
        assert!(!dest.exists() && !partial_path(&dest).exists());
    }

    #[test]
    fn a_cancel_is_heard_while_the_server_says_nothing() {
        let folder = tempfile::tempdir().unwrap();
        let dest = folder.path().join("model.bin");
        let data = model_bytes();
        let file = PinnedFile::from(&pin(&data));
        let cancel = AtomicBool::new(false);
        let start = std::time::Instant::now();
        let result = std::thread::scope(|scope| {
            scope.spawn(|| {
                std::thread::sleep(Duration::from_millis(150));
                cancel.store(true, Ordering::SeqCst);
            });
            save_resumable(
                |_| -> Result<(u64, Source), String> {
                    std::thread::sleep(Duration::from_secs(20));
                    Err("too late".into())
                },
                &file,
                &dest,
                &cancel,
                &mut |_| {},
            )
        });
        assert_eq!(result, Err(DownloadError::Cancelled));
        assert!(start.elapsed() < Duration::from_secs(5));
        assert!(!dest.exists());
        assert_eq!(partial_size(&dest), 0);
    }

    #[test]
    fn a_stopped_download_goes_on_from_there_or_is_thrown_away() {
        let folder = tempfile::tempdir().unwrap();
        let dest = folder.path().join("model.bin");
        let data = model_bytes();
        let file = PinnedFile::from(&pin(&data));
        let stop_after = |bytes: u64| {
            let cancel = AtomicBool::new(false);
            let source = whole(&data);
            save_resumable(
                move |start| Ok((start, source)),
                &file,
                &dest,
                &cancel,
                &mut |done| cancel.store(done >= bytes, Ordering::SeqCst),
            )
        };
        assert_eq!(stop_after(1_000_000), Err(DownloadError::Cancelled));
        let kept = partial_size(&dest);
        assert!((1_000_000..file.size).contains(&kept), "{kept}");

        let rest = whole(&data[kept as usize..]);
        let went_on = move |start| {
            assert_eq!(start, kept);
            Ok((start, rest))
        };
        assert_eq!(save(went_on, &file, &dest), Ok(()));
        assert_eq!(fs::read(&dest).unwrap(), data);

        assert_eq!(stop_after(500_000), Err(DownloadError::Cancelled));
        assert!(partial_size(&dest) > 0);
        let running = Downloading::start(&dest).unwrap();
        assert!(discard(&dest).is_err(), "not while it is being written");
        drop(running);
        discard(&dest).unwrap();
        assert!(!partial_path(&dest).exists());
        // The model from before is still there, and nothing to throw away is fine.
        assert_eq!(fs::read(&dest).unwrap(), data);
        discard(&dest).unwrap();
    }

    const SOON: [Duration; 2] = [Duration::from_millis(1); 2];

    /// Attempts that end as `ends` says: after how many bytes, and whether the
    /// file is whole then. Returns the result and how many were made.
    fn attempts(ends: &[(u64, bool)]) -> (Result<(), DownloadError>, usize) {
        let mut made = 0;
        let mut done = 0;
        let attempt = |progress: &mut dyn FnMut(u64)| {
            let (until, whole) = ends[made];
            made += 1;
            progress(done);
            if until > done {
                progress(until);
                done = until;
            }
            match whole {
                true => Ok(()),
                false => Err(Unfinished::Interrupted(INTERRUPTED.into())),
            }
        };
        let never = AtomicBool::new(false);
        let folder = tempfile::tempdir().unwrap();
        let dest = folder.path().join("model.bin");
        fs::write(partial_path(&dest), b"whole").unwrap();
        let result = patiently(attempt, &SOON, &never, &mut |_| {});
        (put_in_place(result, &dest), made)
    }

    #[test]
    fn a_connection_lost_on_the_way_is_tried_again() {
        // Each time a little more comes, however often it breaks.
        let breaks = [10, 20, 20, 30, 30, 40].map(|until| (until, false));
        let ends = [&breaks[..], &[(50, true)]].concat();
        assert_eq!(attempts(&ends), (Ok(()), 7));
        // Nothing more comes: it is said after the last pause.
        let ends = [(10, false), (10, false), (10, false), (10, true)];
        assert_eq!(attempts(&ends), (failed(INTERRUPTED), 3));
        // Nothing came at all: there is no connection, and no use in waiting.
        assert_eq!(
            attempts(&[(0, false), (10, true)]),
            (failed(INTERRUPTED), 1)
        );
    }

    #[test]
    fn a_stop_is_heard_between_two_attempts() {
        let cancel = AtomicBool::new(false);
        let mut done = 0;
        let attempt = |progress: &mut dyn FnMut(u64)| {
            progress(done);
            done += 10;
            progress(done);
            Err(Unfinished::Interrupted(INTERRUPTED.into()))
        };
        let start = Instant::now();
        let result = std::thread::scope(|scope| {
            scope.spawn(|| {
                std::thread::sleep(Duration::from_millis(150));
                cancel.store(true, Ordering::SeqCst);
            });
            patiently(attempt, &[Duration::from_secs(20)], &cancel, &mut |_| {})
        });
        assert!(matches!(result, Err(Unfinished::Stopped)));
        assert!(start.elapsed() < Duration::from_secs(5));
    }

    #[test]
    fn a_download_that_does_not_fit_is_not_started() {
        assert_eq!(enough_space(500_000_000, 600_000_000), Ok(()));
        assert_eq!(
            enough_space(500_000_000, 187_600_000).unwrap_err(),
            "This download needs 413 MB more free space on the disk."
        );
        let folder = tempfile::tempdir().unwrap();
        assert!(free_space(folder.path()).is_some_and(|free| free > 0));
        assert_eq!(free_space(&folder.path().join("not there")), None);
    }

    #[test]
    fn a_full_disk_has_its_own_words() {
        assert_eq!(disk_error(io::ErrorKind::StorageFull.into()), DISK_FULL);
        assert_ne!(
            disk_error(io::ErrorKind::PermissionDenied.into()),
            DISK_FULL
        );
    }

    #[test]
    fn a_file_is_recognized_by_its_size_and_hash() {
        // `echo "hello" | sha256sum`
        let file = PinnedFile {
            url: String::new(),
            sha256: "5891b5b522d5df086d0ff0b110fbd9d21bb4fc7163af34d08286a2e846f6be03",
            size: 6,
        };
        assert!(file.matches(b"hello\n"));
        assert!(!file.matches(b"hellO\n"));
        assert!(!file.matches(b"hello"));
    }

    /// A server for one file, on this computer. `ranges` says whether it can
    /// send a part of it.
    fn serve(data: Vec<u8>, ranges: bool, answers: usize) -> String {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/model", listener.local_addr().unwrap());
        std::thread::spawn(move || {
            for stream in listener.incoming().take(answers) {
                let mut stream = stream.unwrap();
                let mut request = vec![0u8; 8192];
                let count = stream.read(&mut request).unwrap();
                let request = String::from_utf8_lossy(&request[..count]).to_lowercase();
                let start = request
                    .split("range: bytes=")
                    .nth(1)
                    .and_then(|range| range.split('-').next()?.parse::<usize>().ok())
                    .filter(|_| ranges);
                let (head, body) = match start {
                    Some(start) if start >= data.len() => {
                        ("416 Range Not Satisfiable".to_string(), &data[..0])
                    }
                    Some(start) => {
                        let (last, all) = (data.len() - 1, data.len());
                        let range = format!("Content-Range: bytes {start}-{last}/{all}");
                        (format!("206 Partial Content\r\n{range}"), &data[start..])
                    }
                    None => ("200 OK".to_string(), &data[..]),
                };
                let size = body.len();
                let head = format!(
                    "HTTP/1.1 {head}\r\nContent-Length: {size}\r\nConnection: close\r\n\r\n"
                );
                let _ = stream.write_all(head.as_bytes());
                let _ = stream.write_all(body);
            }
        });
        url
    }

    #[test]
    fn a_part_of_a_file_is_asked_for_and_checked() {
        let client = reqwest::blocking::Client::new();
        let read = |url: &str, start: u64| {
            let (from, mut response) = open_at(&client, url, start).unwrap();
            let mut bytes = vec![];
            response.read_to_end(&mut bytes).unwrap();
            (from, bytes)
        };
        let data = b"0123456789".to_vec();
        let url = serve(data.clone(), true, 4);
        assert_eq!(read(&url, 0), (0, data.clone()));
        assert_eq!(read(&url, 4), (4, b"456789".to_vec()));
        // Past the end, the whole file is asked for instead.
        assert_eq!(read(&url, 10), (0, data.clone()));
        let url = serve(data.clone(), false, 1);
        assert_eq!(read(&url, 4), (0, data));
    }

    #[test]
    fn a_wrong_part_is_given_up_for_the_whole_file() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/model", listener.local_addr().unwrap());
        let answers = [
            "206 Partial Content\r\nContent-Range: bytes 2-9/10\r\nContent-Length: 8",
            "200 OK\r\nContent-Length: 10",
        ];
        std::thread::spawn(move || {
            for (stream, answer) in listener.incoming().zip(answers) {
                let mut stream = stream.unwrap();
                let _ = stream.read(&mut [0u8; 8192]);
                let head = format!("HTTP/1.1 {answer}\r\nConnection: close\r\n\r\n");
                let _ = stream.write_all(head.as_bytes());
                let _ = stream.write_all(b"0123456789");
            }
        });
        let client = reqwest::blocking::Client::new();
        let (from, mut response) = open_at(&client, &url, 4).unwrap();
        let mut bytes = vec![];
        response.read_to_end(&mut bytes).unwrap();
        assert_eq!((from, &bytes[..]), (0, &b"0123456789"[..]));
    }

    #[test]
    fn a_server_that_is_not_there_is_said_plainly() {
        let client = reqwest::blocking::Client::new();
        // A port that was just free, and that nobody listens to any more.
        let port = std::net::TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap()
            .port();
        let error = open_at(&client, &format!("http://127.0.0.1:{port}/model"), 0).unwrap_err();
        assert_eq!(error, NO_CONNECTION);
    }
}
