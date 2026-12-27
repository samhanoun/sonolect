//! A folder of Markdown files the user picks, as from Obsidian, to be copied
//! into the notes. This side finds the files and reads them; the page saves
//! what it makes of them.
//!
//! The page never names a path: it gets an id for each file, and can only ask
//! for those of the folder the user chose last. Links are not followed, so
//! nothing outside that folder is read.

use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    },
    time::UNIX_EPOCH,
};

use serde::Serialize;
use sha2::{Digest, Sha256};

use super::file_import;

const ENDINGS: [&str; 2] = ["md", "markdown"];
/// The list of the notes page is not made for more.
const MOST_NOTES: usize = 5_000;
/// As a note may be long (`local_history`).
const LARGEST: u64 = 2_000_000;
/// How many of those left out are named. All are counted.
const MOST_NAMED: usize = 200;

const GONE: &str = "This file is no longer in the list. Add it again.";
const UNREADABLE: &str = "This file cannot be read.";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
enum Why {
    /// It leads somewhere else.
    Link,
    /// A folder such as `.obsidian` or `.trash`: settings, or thrown away.
    Hidden,
    TooLong,
    Unreadable,
    TooMany,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LeftOut {
    /// Where it is in the folder.
    path: String,
    why: Why,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileOfFolder {
    /// The same each time for the same file, so that no note comes twice.
    id: String,
    /// Without its ending: in Obsidian this is the title.
    name: String,
    path: String,
    created_at_ms: u64,
    changed_at_ms: u64,
}

#[derive(Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    name: String,
    files: Vec<FileOfFolder>,
    left_out: Vec<LeftOut>,
    left_out_count: usize,
    /// Pictures, PDFs and all else that is no Markdown.
    others: usize,
}

impl Folder {
    fn leave_out(&mut self, path: String, why: Why) {
        self.left_out_count += 1;
        if self.left_out.len() < MOST_NAMED {
            self.left_out.push(LeftOut { path, why });
        }
    }
}

struct Chosen {
    root: PathBuf,
    /// Id and path of each file.
    files: Vec<(String, PathBuf)>,
}

static CHOSEN: Mutex<Option<Chosen>> = Mutex::new(None);
/// Counts the folders looked at. One that is no longer the last one stops.
static LOOK: AtomicU64 = AtomicU64::new(0);

fn id_of(path: &Path) -> String {
    let digest = Sha256::digest(path.to_string_lossy().as_bytes());
    let hex: String = digest[..16]
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    format!("folder-{hex}")
}

fn is_markdown(path: &Path) -> bool {
    path.extension()
        .and_then(|ending| ending.to_str())
        .is_some_and(|ending| {
            ENDINGS
                .iter()
                .any(|known| known.eq_ignore_ascii_case(ending))
        })
}

/// When a file was made and changed. A copy can be younger than its content.
fn times(details: &fs::Metadata) -> (u64, u64) {
    let ms = |time: std::io::Result<std::time::SystemTime>| {
        time.ok()?
            .duration_since(UNIX_EPOCH)
            .ok()
            .map(|since| since.as_millis() as u64)
    };
    let changed = ms(details.modified()).unwrap_or(0);
    let created = ms(details.created()).unwrap_or(changed);
    (created.min(changed), changed)
}

/// Finds the notes below `root`, a path without links. `None` when `stop`
/// says so meanwhile.
fn look_in(root: &Path, stop: &dyn Fn() -> bool) -> Result<Option<(Folder, Chosen)>, String> {
    let mut found = Folder {
        name: root
            .file_name()
            .map_or_else(String::new, |name| name.to_string_lossy().into_owned()),
        ..Folder::default()
    };
    let mut files = Vec::new();
    // The folder itself has to be readable. What is below it is left out.
    fs::read_dir(root).map_err(|error| error.to_string())?;
    let mut folders = vec![root.to_path_buf()];
    while let Some(folder) = folders.pop() {
        let place = |path: &Path| {
            let inside = path.strip_prefix(root).unwrap_or(path);
            inside.to_string_lossy().replace('\\', "/")
        };
        let Ok(entries) = fs::read_dir(&folder) else {
            found.leave_out(place(&folder), Why::Unreadable);
            continue;
        };
        let mut entries: Vec<_> = entries.filter_map(Result::ok).collect();
        entries.sort_by_key(fs::DirEntry::file_name);
        let mut below = Vec::new();
        for entry in entries {
            if stop() {
                return Ok(None);
            }
            let path = entry.path();
            // Of the entry itself: a link is not followed to ask.
            let Ok(kind) = entry.file_type() else {
                found.leave_out(place(&path), Why::Unreadable);
                continue;
            };
            if kind.is_symlink() {
                found.leave_out(place(&path), Why::Link);
            } else if kind.is_dir() {
                if entry.file_name().to_string_lossy().starts_with('.') {
                    found.leave_out(place(&path), Why::Hidden);
                } else {
                    below.push(path);
                }
            } else if !is_markdown(&path) {
                found.others += 1;
            } else {
                let details = match entry.metadata() {
                    Ok(details) if details.len() > LARGEST => {
                        found.leave_out(place(&path), Why::TooLong);
                        continue;
                    }
                    Ok(_) if files.len() == MOST_NOTES => {
                        found.leave_out(place(&path), Why::TooMany);
                        continue;
                    }
                    Ok(details) => details,
                    Err(_) => {
                        found.leave_out(place(&path), Why::Unreadable);
                        continue;
                    }
                };
                let (created_at_ms, changed_at_ms) = times(&details);
                let id = id_of(&path);
                found.files.push(FileOfFolder {
                    id: id.clone(),
                    name: path
                        .file_stem()
                        .map_or_else(String::new, |name| name.to_string_lossy().into_owned()),
                    path: place(&path),
                    created_at_ms,
                    changed_at_ms,
                });
                files.push((id, path));
            }
        }
        // In the order of their names: the last one is taken first.
        folders.extend(below.into_iter().rev());
    }
    let root = root.to_path_buf();
    Ok(Some((found, Chosen { root, files })))
}

/// The bytes of a file that was found. It may have been put elsewhere, or
/// have become a link, since the folder was looked at.
fn read(chosen: &Chosen, id: &str) -> Result<Vec<u8>, String> {
    let (_, path) = chosen
        .files
        .iter()
        .find(|(known, _)| known == id)
        .ok_or(GONE)?;
    let real = path.canonicalize().map_err(|_| UNREADABLE)?;
    if !real.starts_with(&chosen.root) {
        return Err(UNREADABLE.into());
    }
    let mut bytes = Vec::new();
    fs::File::open(real)
        .and_then(|file| file.take(LARGEST + 1).read_to_end(&mut bytes))
        .map_err(|_| UNREADABLE)?;
    if bytes.len() as u64 > LARGEST {
        return Err("This note is too long to save.".into());
    }
    Ok(bytes)
}

fn chosen() -> std::sync::MutexGuard<'static, Option<Chosen>> {
    CHOSEN.lock().unwrap_or_else(|broken| broken.into_inner())
}

/// Lets the user pick a folder and finds the notes in it. Nothing when they
/// closed the dialog, or stopped it.
#[tauri::command]
pub async fn notes_folder_pick(window: tauri::WebviewWindow) -> Result<Option<Folder>, String> {
    let picked = file_import::ask(&window, |dialog| {
        let folder = dialog.pick_folder();
        async { folder.await.into_iter().collect() }
    })
    .await?;
    let Some(root) = picked.into_iter().next() else {
        return Ok(None);
    };
    let turn = LOOK.fetch_add(1, Ordering::SeqCst) + 1;
    tauri::async_runtime::spawn_blocking(move || {
        let root = root.canonicalize().map_err(|error| error.to_string())?;
        let stop = || LOOK.load(Ordering::SeqCst) != turn;
        Ok(look_in(&root, &stop)?.map(|(found, files)| {
            *chosen() = Some(files);
            found
        }))
    })
    .await
    .map_err(|error| error.to_string())?
}

/// Stops looking, and forgets the folder.
#[tauri::command]
pub fn notes_folder_close() {
    LOOK.fetch_add(1, Ordering::SeqCst);
    *chosen() = None;
}

/// What is in a file of the folder.
#[tauri::command(async)]
pub fn notes_folder_read(id: String) -> Result<tauri::ipc::Response, String> {
    let bytes = read(chosen().as_ref().ok_or(GONE)?, &id)?;
    Ok(tauri::ipc::Response::new(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A folder that is gone after the test.
    struct Vault(PathBuf);

    impl Vault {
        fn new(name: &str) -> Self {
            let path = std::env::temp_dir().join(format!(
                "sonolect-notes-folder-{name}-{}",
                std::process::id()
            ));
            let _ = fs::remove_dir_all(&path);
            fs::create_dir_all(&path).unwrap();
            Self(path.canonicalize().unwrap())
        }

        fn write(&self, name: &str, text: &str) -> PathBuf {
            let path = self.0.join(name);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(&path, text).unwrap();
            path
        }

        fn look(&self) -> (Folder, Chosen) {
            look_in(&self.0, &|| false).unwrap().unwrap()
        }
    }

    impl Drop for Vault {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn finds_markdown_in_all_subfolders_and_says_what_it_leaves_out() {
        let vault = Vault::new("finds");
        vault.write("Zebra.md", "last");
        vault.write("Work/Plan.markdown", "a plan");
        vault.write("Work/2026/Deep.MD", "deep");
        vault.write("Work/picture.png", "no text");
        vault.write(".obsidian/plugins/readme.md", "not mine");
        vault.write("Huge.md", &"x".repeat(LARGEST as usize + 1));

        let (found, chosen) = vault.look();
        let paths: Vec<_> = found.files.iter().map(|file| file.path.as_str()).collect();
        assert_eq!(
            paths,
            ["Zebra.md", "Work/Plan.markdown", "Work/2026/Deep.MD"]
        );
        assert_eq!(found.files[1].name, "Plan");
        assert!(found.files[1].created_at_ms <= found.files[1].changed_at_ms);
        assert_eq!(found.others, 1);
        assert_eq!(
            found.left_out,
            [
                LeftOut {
                    path: ".obsidian".into(),
                    why: Why::Hidden
                },
                LeftOut {
                    path: "Huge.md".into(),
                    why: Why::TooLong
                },
            ]
        );
        assert_eq!(found.left_out_count, 2);
        assert_eq!(read(&chosen, &found.files[1].id).unwrap(), b"a plan");
        assert_eq!(read(&chosen, "folder-00"), Err(GONE.into()));

        // The same file has the same id the next time, and another one not.
        let (again, _) = vault.look();
        assert_eq!(again.files, found.files);
        assert_ne!(found.files[0].id, found.files[1].id);
    }

    #[test]
    fn stops_when_it_is_told_to() {
        let vault = Vault::new("stops");
        vault.write("A.md", "a");
        assert!(look_in(&vault.0, &|| true).unwrap().is_none());
        assert!(look_in(&vault.0.join("gone"), &|| false).is_err());
    }

    /// A junction needs no rights on Windows, unlike a symbolic link.
    fn link(to: &Path, at: &Path) {
        #[cfg(windows)]
        {
            let status = std::process::Command::new("cmd")
                .args(["/c", "mklink", "/J"])
                .arg(at.to_string_lossy().trim_start_matches(r"\\?\"))
                .arg(to.to_string_lossy().trim_start_matches(r"\\?\"))
                .stdout(std::process::Stdio::null())
                .status()
                .unwrap();
            assert!(status.success());
        }
        #[cfg(unix)]
        std::os::unix::fs::symlink(to, at).unwrap();
    }

    #[test]
    fn follows_no_link_out_of_the_folder() {
        let outside = Vault::new("outside");
        outside.write("Secret.md", "not yours");
        let vault = Vault::new("links");
        vault.write("Mine/A.md", "a");
        link(&outside.0, &vault.0.join("Elsewhere"));

        let (found, chosen) = vault.look();
        assert_eq!(found.files.len(), 1);
        assert_eq!(
            found.left_out,
            [LeftOut {
                path: "Elsewhere".into(),
                why: Why::Link
            }]
        );

        // A folder that becomes a link after it was looked at is no way out.
        fs::write(outside.0.join("A.md"), "not yours").unwrap();
        fs::remove_dir_all(vault.0.join("Mine")).unwrap();
        link(&outside.0, &vault.0.join("Mine"));
        assert_eq!(
            read(&chosen, &found.files[0].id),
            Err(UNREADABLE.to_owned())
        );
        // Takes away the links, and not what they lead to.
        for name in ["Mine", "Elsewhere"] {
            let at = vault.0.join(name);
            let _ = fs::remove_dir(&at).or_else(|_| fs::remove_file(&at));
        }
        assert!(outside.0.join("Secret.md").exists());
    }
}
