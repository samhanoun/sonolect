//! The reader's library: the documents the user listens to, on this device.
//!
//! Each book is two private files in the `reader` folder: `{id}.book`, its
//! text, written once, and `{id}.json`, its card (title, position, dates),
//! small and rewritten at each change. The list reads the cards alone, and a
//! saved position never rewrites a text. The types match
//! `src/reader/types.ts`.
use super::local_history::{create_private_dir, replace_file};
use serde::{Deserialize, Deserializer, Serialize};
use std::{
    cmp::Reverse,
    fs,
    io::{self, ErrorKind, Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard},
    time::Duration,
};
use tauri::Manager;

// Characters are counted as JavaScript counts them (UTF-16).
const MAX_CHARACTERS: usize = 20_000_000;
const TOO_LONG: &str = "This document is longer than 20 million characters.";
const MAX_BLOCKS: usize = 500_000;
const TOO_MANY_BLOCKS: &str = "This document has more than 500,000 paragraphs.";
const MAX_BOOKS: usize = 500;
const LIBRARY_FULL: &str =
    "Your library already has 500 documents: delete one before you add another.";
const MAX_TITLE: usize = 300;
const BAD_TITLE: &str = "Choose a title of 1 to 300 characters.";
const NO_TEXT: &str = "This document has no text to read.";
const BAD_LANGUAGE: &str = "Choose a valid language.";
const BAD_BOOK: &str = "This document could not be saved because its content is not valid.";
const BAD_POSITION: &str = "This position is not in the document.";
const NOT_IN_LIBRARY: &str = "This document is no longer in your library.";
const DAMAGED: &str = "This document is damaged and cannot be opened: import it again.";

/// A place in a book: a block, and a character offset in its text.
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Position {
    block: u32,
    offset: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DocumentFormat {
    Paste,
    Text,
    Markdown,
    Docx,
    Pdf,
    Epub,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum BlockKind {
    Heading,
    Paragraph,
    Note,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Block {
    kind: BlockKind,
    text: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    level: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    page: Option<u32>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Chapter {
    title: String,
    block: u32,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum ImportWarning {
    PagesWithoutText { pages: u32 },
    PartsSkipped { count: u32 },
}

/// A book in the list, without its text.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BookSummary {
    id: String,
    title: String,
    author: Option<String>,
    language: Option<String>,
    format: DocumentFormat,
    characters: u64,
    characters_read: u64,
    chapters: usize,
    created_at_ms: u64,
    opened_at_ms: u64,
    position: Position,
}

/// What `{id}.json` holds.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Card {
    #[serde(flatten)]
    summary: BookSummary,
    /// The size of `{id}.book`, so the list can leave out a book whose text
    /// is missing or cut short without reading it.
    text_bytes: u64,
}

/// What `{id}.book` holds, after the lengths of its blocks (see `encode`).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Text {
    blocks: Vec<Block>,
    chapter_list: Vec<Chapter>,
    warnings: Vec<ImportWarning>,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Book {
    #[serde(flatten)]
    summary: BookSummary,
    #[serde(flatten)]
    text: Text,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct NewBook {
    title: String,
    author: Option<String>,
    language: Option<String>,
    format: DocumentFormat,
    blocks: Vec<Block>,
    chapter_list: Vec<Chapter>,
    warnings: Vec<ImportWarning>,
    characters: u64,
}

/// A book as the page sent it, `None` when it does not have the right shape.
/// The reason is dropped here: serde quotes the value it refuses, and a piece
/// of the user's text does not belong in an error message.
pub struct SentBook(Option<NewBook>);

impl<'de> Deserialize<'de> for SentBook {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        Ok(Self(NewBook::deserialize(deserializer).ok()))
    }
}

/// One change to the library at a time, so that a saved position and a new
/// title never undo each other.
static BOOKS: Mutex<()> = Mutex::new(());

fn lock() -> MutexGuard<'static, ()> {
    BOOKS
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

// The kind of an I/O error, not its text: Windows writes that one in its own
// language, with brackets the page would not recognise.
fn not_saved(error: io::Error) -> String {
    format!("This document could not be saved. ({})", error.kind())
}

fn not_opened(error: io::Error) -> String {
    format!("This document could not be opened. ({})", error.kind())
}

fn not_listed(error: io::Error) -> String {
    format!("Your documents could not be listed. ({})", error.kind())
}

fn not_deleted(error: io::Error) -> String {
    format!("This document could not be deleted. ({})", error.kind())
}

/// Removes a file that may be gone already.
fn remove(path: &Path) -> io::Result<()> {
    match fs::remove_file(path) {
        Err(error) if error.kind() != ErrorKind::NotFound => Err(error),
        _ => Ok(()),
    }
}

/// A title on one line.
fn one_line(text: &str) -> String {
    text.trim().replace(char::is_control, " ")
}

/// A title that came with the document, cut to the limit: a very long one is
/// no reason to refuse the book.
fn cut(text: &str) -> String {
    one_line(text).chars().take(MAX_TITLE).collect()
}

/// A language tag such as "fr" or "pt-BR".
fn is_language(tag: &str) -> bool {
    (2..=35).contains(&tag.len()) && tag.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
}

/// Checks a new book: the length of each block, or why it is refused.
fn check(book: &NewBook) -> Result<Vec<u32>, String> {
    if book.blocks.len() > MAX_BLOCKS {
        return Err(TOO_MANY_BLOCKS.into());
    }
    let lengths: Vec<usize> = book
        .blocks
        .iter()
        .map(|block| block.text.encode_utf16().count())
        .collect();
    if lengths.iter().sum::<usize>() > MAX_CHARACTERS {
        return Err(TOO_LONG.into());
    }
    if book.blocks.iter().all(|block| block.text.trim().is_empty()) {
        return Err(NO_TEXT.into());
    }
    if one_line(&book.title).is_empty() {
        return Err(BAD_TITLE.into());
    }
    let valid = book.chapter_list.len() <= MAX_BLOCKS
        && book
            .chapter_list
            .iter()
            .all(|chapter| (chapter.block as usize) < lengths.len())
        && book
            .blocks
            .iter()
            .all(|block| block.level.is_none_or(|level| (1..=3).contains(&level)));
    if !valid {
        return Err(BAD_BOOK.into());
    }
    // None is longer than the limit on the whole book.
    Ok(lengths.into_iter().map(|length| length as u32).collect())
}

/// The bytes of `{id}.book`: how many blocks there are and the length of
/// each, as 4-byte little-endian numbers, then the text as JSON. A position
/// is checked against the lengths alone (see `Library::holds`).
fn encode(text: &Text, lengths: &[u32]) -> Result<Vec<u8>, String> {
    let characters: usize = lengths.iter().map(|&length| length as usize).sum();
    let mut bytes = Vec::with_capacity(4 + 64 * lengths.len() + characters);
    bytes.extend((lengths.len() as u32).to_le_bytes());
    bytes.extend(lengths.iter().flat_map(|length| length.to_le_bytes()));
    serde_json::to_writer(&mut bytes, text).map_err(|_| BAD_BOOK)?;
    Ok(bytes)
}

/// The text in the bytes of `{id}.book`; `None` when they are damaged.
fn decode(bytes: &[u8]) -> Option<Text> {
    let blocks = u32::from_le_bytes(*bytes.first_chunk()?) as usize;
    let json = bytes.get(4 + 4 * blocks..)?;
    let text: Text = serde_json::from_slice(json).ok()?;
    (text.blocks.len() == blocks).then_some(text)
}

/// The two files of a book, and what an interruption can leave half written.
const CARD: &str = "json";
const TEXT: &str = "book";
/// A crash can leave a text without a card, or a temporary file. The list
/// clears them once they are this old: a younger one may belong to another
/// window of the app that is saving right now.
const LEFTOVER_AGE: Duration = Duration::from_secs(60 * 60);

struct Library {
    folder: PathBuf,
}

impl Library {
    fn open(app: &tauri::AppHandle) -> Result<Self, String> {
        let folder = app
            .path()
            .app_local_data_dir()
            .map_err(|e| e.to_string())?
            .join("reader");
        create_private_dir(&folder).map_err(not_listed)?;
        Ok(Self { folder })
    }

    /// A file of a book. Every path goes through here, and only an id made
    /// by `new_id` gives one (digits and '-'), so the page can never name a
    /// file.
    fn file(&self, id: &str, extension: &str) -> Result<PathBuf, String> {
        let ours = (1..=40).contains(&id.len())
            && id.starts_with(|c: char| c.is_ascii_digit())
            && id.bytes().all(|b| b.is_ascii_digit() || b == b'-');
        if !ours {
            return Err(NOT_IN_LIBRARY.into());
        }
        Ok(self.folder.join(format!("{id}.{extension}")))
    }

    /// Writes a file of a book whole or not at all.
    fn write(&self, id: &str, extension: &str, bytes: &[u8]) -> Result<(), String> {
        let path = self.file(id, extension)?;
        let temp = self.file(id, &format!("{extension}.tmp"))?;
        replace_file(&temp, &path, bytes).map_err(|error| {
            // A full disk: give back what the half-written file takes.
            let _ = fs::remove_file(&temp);
            not_saved(error)
        })
    }

    fn write_card(&self, card: &Card) -> Result<(), String> {
        let bytes = serde_json::to_vec(card).map_err(|_| BAD_BOOK)?;
        self.write(&card.summary.id, CARD, &bytes)
    }

    fn read_card(&self, id: &str) -> Result<Card, String> {
        let bytes = fs::read(self.file(id, CARD)?).map_err(|error| match error.kind() {
            ErrorKind::NotFound => NOT_IN_LIBRARY.into(),
            _ => not_opened(error),
        })?;
        serde_json::from_slice(&bytes)
            .ok()
            .filter(|card: &Card| card.summary.id == id)
            .ok_or_else(|| DAMAGED.into())
    }

    fn read_text(&self, id: &str) -> Result<Text, String> {
        let bytes = fs::read(self.file(id, TEXT)?).map_err(|error| match error.kind() {
            ErrorKind::NotFound => DAMAGED.into(),
            _ => not_opened(error),
        })?;
        decode(&bytes).ok_or_else(|| DAMAGED.into())
    }

    /// Whether a position is in the book: reads two numbers, not the text.
    fn holds(&self, id: &str, position: Position) -> Result<bool, String> {
        let path = self.file(id, TEXT)?;
        let read = || -> io::Result<bool> {
            let mut file = fs::File::open(path)?;
            let mut number = [0; 4];
            file.read_exact(&mut number)?;
            if position.block >= u32::from_le_bytes(number) {
                return Ok(false);
            }
            file.seek(SeekFrom::Start(4 + 4 * u64::from(position.block)))?;
            file.read_exact(&mut number)?;
            Ok(position.offset <= u32::from_le_bytes(number))
        };
        read().map_err(not_opened)
    }

    fn save(&self, book: SentBook, now_ms: u64) -> Result<BookSummary, String> {
        let book = book.0.ok_or(BAD_BOOK)?;
        let lengths = check(&book)?;
        let characters = lengths.iter().map(|&length| u64::from(length)).sum();
        let text = Text {
            blocks: book.blocks,
            chapter_list: book
                .chapter_list
                .into_iter()
                .map(|chapter| Chapter {
                    title: cut(&chapter.title),
                    ..chapter
                })
                .collect(),
            warnings: book.warnings,
        };
        let bytes = encode(&text, &lengths)?;

        let _books = lock();
        if self.files()?.iter().filter(|path| is(path, CARD)).count() >= MAX_BOOKS {
            return Err(LIBRARY_FULL.into());
        }
        let card = Card {
            summary: BookSummary {
                id: self.new_id(now_ms)?,
                title: cut(&book.title),
                author: book.author.map(|name| cut(&name)).filter(|n| !n.is_empty()),
                language: book.language.filter(|tag| is_language(tag)),
                format: book.format,
                characters: book.characters.min(characters),
                characters_read: 0,
                chapters: text.chapter_list.len(),
                created_at_ms: now_ms,
                opened_at_ms: now_ms,
                position: Position::default(),
            },
            text_bytes: bytes.len() as u64,
        };
        // The card last: a book is in the library once all of it is saved.
        let id = &card.summary.id;
        self.write(id, TEXT, &bytes)?;
        if let Err(error) = self.write_card(&card) {
            let _ = fs::remove_file(self.file(id, TEXT)?);
            return Err(error);
        }
        Ok(card.summary)
    }

    /// An id no book has: the time, and a number for books saved in the same
    /// millisecond.
    fn new_id(&self, now_ms: u64) -> Result<String, String> {
        let mut number = 0;
        loop {
            let id = format!("{now_ms}-{number}");
            if !self.file(&id, CARD)?.exists() && !self.file(&id, TEXT)?.exists() {
                return Ok(id);
            }
            number += 1;
        }
    }

    /// The files of the folder; those that cannot be named are left out.
    fn files(&self) -> Result<Vec<PathBuf>, String> {
        let entries = fs::read_dir(&self.folder).map_err(not_listed)?;
        Ok(entries.flatten().map(|entry| entry.path()).collect())
    }

    /// The books, last opened first. One that is damaged is left out.
    fn list(&self) -> Result<Vec<BookSummary>, String> {
        let _books = lock();
        let mut books = vec![];
        for path in self.files()? {
            if is(&path, CARD) {
                books.extend(self.whole_book(&path));
            } else if is(&path, "tmp") || (is(&path, TEXT) && !path.with_extension(CARD).exists()) {
                clear_leftover(&path);
            }
        }
        books.sort_by_key(|book| Reverse((book.opened_at_ms, book.created_at_ms)));
        Ok(books)
    }

    /// The book of a card, when both its files look whole.
    fn whole_book(&self, card: &Path) -> Option<BookSummary> {
        let card = self.read_card(card.file_stem()?.to_str()?).ok()?;
        let text = self.file(&card.summary.id, TEXT).ok()?;
        let whole = fs::metadata(text).ok()?.len() == card.text_bytes;
        whole.then_some(card.summary)
    }

    fn open_book(&self, id: &str, now_ms: u64) -> Result<Book, String> {
        self.read_card(id)?;
        // Without the lock: a long text takes a moment to read.
        let text = self.read_text(id)?;
        let _books = lock();
        let mut card = self.read_card(id)?;
        card.summary.opened_at_ms = now_ms;
        // A full disk only costs the order of the list, not the reading.
        let _ = self.write_card(&card);
        Ok(Book {
            summary: card.summary,
            text,
        })
    }

    /// Changes the card of a book, and writes it when that makes a
    /// difference. A book that was deleted meanwhile does not come back.
    fn change(
        &self,
        id: &str,
        change: impl FnOnce(&mut BookSummary) -> Result<(), String>,
    ) -> Result<(), String> {
        let _books = lock();
        let before = self.read_card(id)?;
        let mut card = before.clone();
        change(&mut card.summary)?;
        if card == before {
            return Ok(());
        }
        self.write_card(&card)
    }

    fn save_position(
        &self,
        id: &str,
        position: Position,
        characters_read: u64,
    ) -> Result<(), String> {
        self.change(id, |book| {
            if !self.holds(id, position)? {
                return Err(BAD_POSITION.into());
            }
            book.position = position;
            book.characters_read = characters_read.min(book.characters);
            Ok(())
        })
    }

    fn rename(&self, id: &str, title: &str) -> Result<(), String> {
        let title = one_line(title);
        if !(1..=MAX_TITLE).contains(&title.chars().count()) {
            return Err(BAD_TITLE.into());
        }
        self.change(id, |book| {
            book.title = title;
            Ok(())
        })
    }

    fn set_language(&self, id: &str, language: Option<String>) -> Result<(), String> {
        if language.as_deref().is_some_and(|tag| !is_language(tag)) {
            return Err(BAD_LANGUAGE.into());
        }
        self.change(id, |book| {
            book.language = language;
            Ok(())
        })
    }

    /// Removes the files of a book, the card last: a book that could not be
    /// removed whole can be deleted again.
    fn remove_book(&self, id: &str) -> Result<(), String> {
        for extension in ["json.tmp", "book.tmp", TEXT, CARD] {
            remove(&self.file(id, extension)?).map_err(not_deleted)?;
        }
        Ok(())
    }

    fn delete(&self, id: &str) -> Result<(), String> {
        let _books = lock();
        self.remove_book(id)
    }

    /// Removes every file here, damaged and half-written ones too. One that
    /// cannot be removed does not keep the others.
    fn purge(&self) -> Result<(), String> {
        let _books = lock();
        let mut failed = None;
        for path in self.files()?.iter().filter(|path| !path.is_dir()) {
            failed = remove(path).err().or(failed);
        }
        match failed {
            Some(error) => Err(format!(
                "Some documents of your library could not be deleted. ({})",
                error.kind()
            )),
            None => Ok(()),
        }
    }
}

fn is(path: &Path, extension: &str) -> bool {
    path.extension().is_some_and(|found| found == extension)
}

fn clear_leftover(path: &Path) {
    let old = fs::metadata(path)
        .and_then(|file| file.modified())
        .is_ok_and(|time| time.elapsed().is_ok_and(|age| age > LEFTOVER_AGE));
    if old {
        let _ = fs::remove_file(path);
    }
}

#[tauri::command(async)]
pub fn reader_save_book(app: tauri::AppHandle, book: SentBook) -> Result<BookSummary, String> {
    Library::open(&app)?.save(book, super::sync::now_ms())
}

#[tauri::command(async)]
pub fn reader_list_books(app: tauri::AppHandle) -> Result<Vec<BookSummary>, String> {
    Library::open(&app)?.list()
}

#[tauri::command(async)]
pub fn reader_open_book(app: tauri::AppHandle, id: String) -> Result<Book, String> {
    Library::open(&app)?.open_book(&id, super::sync::now_ms())
}

#[tauri::command(async)]
pub fn reader_save_position(
    app: tauri::AppHandle,
    id: String,
    position: Position,
    characters_read: u64,
) -> Result<(), String> {
    Library::open(&app)?.save_position(&id, position, characters_read)
}

#[tauri::command(async)]
pub fn reader_rename_book(app: tauri::AppHandle, id: String, title: String) -> Result<(), String> {
    Library::open(&app)?.rename(&id, &title)
}

/// Without a language, it is unknown again.
#[tauri::command(async)]
pub fn reader_set_language(
    app: tauri::AppHandle,
    id: String,
    language: Option<String>,
) -> Result<(), String> {
    Library::open(&app)?.set_language(&id, language)
}

#[tauri::command(async)]
pub fn reader_delete_book(app: tauri::AppHandle, id: String) -> Result<(), String> {
    Library::open(&app)?.delete(&id)
}

/// Part of "Delete all my data". A reading or an export that went on would keep
/// the words of the books, so both have ended before the first one goes.
#[tauri::command(async)]
pub fn reader_purge_books(app: tauri::AppHandle) -> Result<(), String> {
    let _nothing_is_read = super::reader_voices::stop_all();
    Library::open(&app)?.purge()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{json, Value};
    use std::time::{Instant, SystemTime};

    const NOW: u64 = 1_800_000_000_000;

    /// A library in a fresh folder that is removed when the test ends.
    fn library() -> (tempfile::TempDir, Library) {
        let folder = tempfile::tempdir().unwrap();
        let library = Library {
            folder: folder.path().join("reader"),
        };
        create_private_dir(&library.folder).unwrap();
        (folder, library)
    }

    /// A book as the page sends it.
    fn sent(book: Value) -> SentBook {
        serde_json::from_value(book).unwrap()
    }

    fn paragraphs(title: &str, texts: &[&str]) -> Value {
        json!({
            "title": title,
            "format": "paste",
            "blocks": texts
                .iter()
                .map(|text| json!({ "kind": "paragraph", "text": text }))
                .collect::<Vec<_>>(),
            "chapterList": [],
            "warnings": [],
            "characters": texts.iter().map(|text| text.encode_utf16().count()).sum::<usize>(),
        })
    }

    fn add(library: &Library, title: &str, now_ms: u64) -> String {
        let book = sent(paragraphs(title, &["Once upon a time.", "The end."]));
        library.save(book, now_ms).unwrap().id
    }

    fn titles(library: &Library) -> Vec<String> {
        let books = library.list().unwrap();
        books.into_iter().map(|book| book.title).collect()
    }

    fn at(block: u32, offset: u32) -> Position {
        Position { block, offset }
    }

    fn names(library: &Library) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(&library.folder)
            .unwrap()
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .collect();
        names.sort();
        names
    }

    fn make_old(path: &Path) {
        let file = fs::File::options().write(true).open(path).unwrap();
        file.set_modified(SystemTime::now() - 2 * LEFTOVER_AGE)
            .unwrap();
    }

    #[test]
    fn a_book_comes_back_as_it_was_saved() {
        let (_folder, library) = library();
        let blocks = json!([
            { "kind": "heading", "text": "Chapitre 1\u{a0}: l'été", "level": 1, "page": 3 },
            { "kind": "paragraph", "text": "« Où ? » \"dit\"-il.\nمرحبا 🙂", "page": 3 },
            { "kind": "note", "text": "1. A note." }
        ]);
        let chapters = json!([{ "title": "Chapitre 1\u{a0}: l'été", "block": 0 }]);
        let warnings = json!([
            { "code": "pagesWithoutText", "pages": 2 },
            { "code": "partsSkipped", "count": 1 }
        ]);
        let summary = library
            .save(
                sent(json!({
                    "title": "Le livre", "author": "A. Auteur", "language": "fr",
                    "format": "pdf", "blocks": blocks, "chapterList": chapters,
                    "warnings": warnings, "characters": 42
                })),
                NOW,
            )
            .unwrap();
        let expected = json!({
            "id": "1800000000000-0", "title": "Le livre", "author": "A. Auteur",
            "language": "fr", "format": "pdf", "characters": 42, "charactersRead": 0,
            "chapters": 1, "createdAtMs": NOW, "openedAtMs": NOW,
            "position": { "block": 0, "offset": 0 }
        });
        assert_eq!(serde_json::to_value(&summary).unwrap(), expected);
        assert_eq!(library.list().unwrap()[0], summary);

        let book = library.open_book(&summary.id, NOW + 5).unwrap();
        let mut expected = expected;
        expected["openedAtMs"] = json!(NOW + 5);
        expected["blocks"] = blocks;
        expected["chapterList"] = chapters;
        expected["warnings"] = warnings;
        assert_eq!(serde_json::to_value(&book).unwrap(), expected);
        // The time it was opened is saved.
        assert_eq!(library.list().unwrap(), [book.summary]);
    }

    #[test]
    fn what_the_page_does_not_know_is_null() {
        let (_folder, library) = library();
        let mut book = paragraphs("A title", &["Some text."]);
        book["language"] = json!("not a language!");
        book["author"] = json!("  ");
        let saved = library.save(sent(book.clone()), NOW).unwrap();
        let saved = serde_json::to_value(saved).unwrap();
        assert_eq!(saved["author"], Value::Null);
        assert_eq!(saved["language"], Value::Null);
        book["language"] = Value::Null;
        book["author"] = Value::Null;
        assert!(library.save(sent(book), NOW).is_ok());
    }

    #[test]
    fn the_last_opened_book_comes_first() {
        let (_folder, library) = library();
        let first = add(&library, "first", NOW);
        add(&library, "second", NOW + 1);
        add(&library, "third", NOW + 2);
        assert_eq!(titles(&library), ["third", "second", "first"]);
        library.open_book(&first, NOW + 3).unwrap();
        assert_eq!(titles(&library), ["first", "third", "second"]);
        // Listening or renaming does not move a book.
        let second = &library.list().unwrap()[2].id;
        library.save_position(second, at(1, 0), 17).unwrap();
        library.rename(second, "renamed").unwrap();
        assert_eq!(titles(&library), ["first", "third", "renamed"]);
    }

    #[test]
    fn books_saved_at_the_same_time_are_both_kept() {
        let (_folder, library) = library();
        let ids: Vec<String> = ["a", "b", "c"]
            .into_iter()
            .map(|title| add(&library, title, NOW))
            .collect();
        assert_eq!(library.list().unwrap().len(), 3);
        for (id, title) in ids.iter().zip(["a", "b", "c"]) {
            assert_eq!(library.open_book(id, NOW).unwrap().summary.title, title);
        }
    }

    #[test]
    fn a_position_is_checked_and_does_not_rewrite_the_text() {
        let (_folder, library) = library();
        // "🙂" counts as two characters, as in JavaScript.
        let book = sent(paragraphs("t", &["Hello 🙂", "", "The end."]));
        let id = library.save(book, NOW).unwrap().id;
        let text = library.file(&id, TEXT).unwrap();
        make_old(&text);
        let written = fs::metadata(&text).unwrap().modified().unwrap();

        for (position, read) in [(at(0, 8), 8), (at(1, 0), 8), (at(2, 8), 16)] {
            library.save_position(&id, position, read).unwrap();
            let book = &library.list().unwrap()[0];
            assert_eq!((book.position, book.characters_read), (position, read));
        }
        for position in [at(0, 9), at(1, 1), at(2, 9), at(3, 0), at(u32::MAX, 0)] {
            assert_eq!(
                library.save_position(&id, position, 0).unwrap_err(),
                BAD_POSITION
            );
        }
        // More than there is to read is all of it; a refused position
        // changed nothing.
        library.save_position(&id, at(2, 8), 9_999).unwrap();
        let book = library.open_book(&id, NOW).unwrap();
        assert_eq!(book.summary.position, at(2, 8));
        assert_eq!(book.summary.characters_read, 16);

        assert_eq!(fs::metadata(&text).unwrap().modified().unwrap(), written);
        assert!(
            fs::metadata(library.file(&id, CARD).unwrap())
                .unwrap()
                .len()
                < 1024
        );
    }

    #[test]
    fn a_book_can_be_renamed_and_given_a_language() {
        let (_folder, library) = library();
        let id = add(&library, "before", NOW);
        library.rename(&id, "  Après\nle titre  ").unwrap();
        library.set_language(&id, Some("pt-BR".into())).unwrap();
        let book = &library.list().unwrap()[0];
        assert_eq!(book.title, "Après le titre");
        assert_eq!(book.language.as_deref(), Some("pt-BR"));
        library.set_language(&id, None).unwrap();
        assert_eq!(library.list().unwrap()[0].language, None);

        library.rename(&id, &"é".repeat(MAX_TITLE)).unwrap();
        for title in ["", " \n ", &"é".repeat(MAX_TITLE + 1)] {
            assert_eq!(library.rename(&id, title).unwrap_err(), BAD_TITLE);
        }
        for tag in ["", "f", "fr/../..", "français", &"a".repeat(36)] {
            let refused = library.set_language(&id, Some(tag.into()));
            assert_eq!(refused.unwrap_err(), BAD_LANGUAGE);
        }
    }

    #[test]
    fn changes_from_several_threads_are_all_kept() {
        let (_folder, library) = library();
        let id = add(&library, "before", NOW);
        std::thread::scope(|scope| {
            scope.spawn(|| {
                for offset in 0..=8 {
                    library.save_position(&id, at(1, offset), 17).unwrap();
                }
            });
            scope.spawn(|| library.rename(&id, "after").unwrap());
            scope.spawn(|| library.set_language(&id, Some("en".into())).unwrap());
            scope.spawn(|| library.open_book(&id, NOW + 9).unwrap());
        });
        let book = &library.list().unwrap()[0];
        assert_eq!(book.title, "after");
        assert_eq!(book.language.as_deref(), Some("en"));
        assert_eq!(book.position, at(1, 8));
        assert_eq!(book.opened_at_ms, NOW + 9);
    }

    #[test]
    fn an_id_that_is_not_ours_never_reaches_the_disk() {
        let (folder, library) = library();
        add(&library, "kept", NOW);
        // What a path from the page would aim at, beside the library.
        for name in ["secret.json", "secret.book", "1.json", "1.book"] {
            fs::write(folder.path().join(name), b"private").unwrap();
        }
        let outside = folder.path().join("secret");
        let long = "1".repeat(41);
        for id in [
            "",
            "-",
            ".",
            "..",
            "../secret",
            "..\\secret",
            "../1",
            "..\\1",
            "1/../../1",
            "1800000000000-0.json",
            "1800000000000-0\0",
            "1800000000000-0 ",
            "1:stream",
            "CON",
            "NUL",
            "١",
            &long,
            outside.to_str().unwrap(),
        ] {
            let gone = Err(NOT_IN_LIBRARY.to_owned());
            assert_eq!(library.open_book(id, NOW).map(drop), gone, "{id}");
            assert_eq!(library.save_position(id, at(0, 0), 0), gone, "{id}");
            assert_eq!(library.rename(id, "title"), gone, "{id}");
            assert_eq!(library.set_language(id, None), gone, "{id}");
            assert_eq!(library.delete(id), gone, "{id}");
        }
        for name in ["secret.json", "secret.book", "1.json", "1.book"] {
            assert_eq!(fs::read(folder.path().join(name)).unwrap(), b"private");
        }
        assert_eq!(titles(&library), ["kept"]);
    }

    #[test]
    fn a_deleted_book_is_gone_and_does_not_come_back() {
        let (_folder, library) = library();
        let id = add(&library, "deleted", NOW);
        add(&library, "kept", NOW + 1);
        fs::write(library.file(&id, "json.tmp").unwrap(), b"half").unwrap();
        library.delete(&id).unwrap();
        // Deleting it twice is not an error.
        library.delete(&id).unwrap();
        assert_eq!(
            names(&library),
            ["1800000000001-0.book", "1800000000001-0.json"]
        );

        let gone = Err(NOT_IN_LIBRARY.to_owned());
        assert_eq!(library.save_position(&id, at(0, 1), 1), gone);
        assert_eq!(library.rename(&id, "again"), gone);
        assert_eq!(library.open_book(&id, NOW).map(drop), gone);
        assert_eq!(titles(&library), ["kept"]);
    }

    #[test]
    fn a_damaged_book_is_left_out_of_the_list() {
        let (_folder, library) = library();
        let good = add(&library, "good", NOW);
        // What each kind of damage does to the files of a book.
        type Damage = fn(&Path, &Path);
        let damages: [(&str, Damage); 7] = [
            ("an empty card", |card, _| fs::write(card, b"").unwrap()),
            ("a card cut short", |card, _| {
                let bytes = fs::read(card).unwrap();
                fs::write(card, &bytes[..bytes.len() / 2]).unwrap();
            }),
            ("a card that is not text", |card, _| {
                fs::write(card, [0xff; 300]).unwrap()
            }),
            ("the card of another book", |card, _| {
                let other = card.with_file_name(format!("{NOW}-0.json"));
                fs::copy(other, card).unwrap();
            }),
            ("a text cut short", |_, text| {
                let bytes = fs::read(text).unwrap();
                fs::write(text, &bytes[..bytes.len() - 1]).unwrap();
            }),
            ("an empty text", |_, text| fs::write(text, b"").unwrap()),
            ("no text", |_, text| fs::remove_file(text).unwrap()),
        ];
        for (index, (name, damage)) in damages.into_iter().enumerate() {
            let id = add(&library, name, NOW + 1 + index as u64);
            damage(
                &library.file(&id, CARD).unwrap(),
                &library.file(&id, TEXT).unwrap(),
            );
            assert_eq!(titles(&library), ["good"], "{name}");
            let refused = library.open_book(&id, NOW).unwrap_err();
            assert_eq!(refused, DAMAGED, "{name}");
        }
        // Files that are none of ours change nothing either.
        fs::write(library.folder.join("notes.txt"), b"?").unwrap();
        fs::write(library.folder.join("other.json"), b"{}").unwrap();
        fs::create_dir(library.folder.join("9-9.json")).unwrap();
        assert_eq!(titles(&library), ["good"]);
        assert!(library.open_book(&good, NOW).is_ok());
    }

    #[test]
    fn a_text_damaged_without_changing_size_is_found_when_opened() {
        let (_folder, library) = library();
        let id = add(&library, "scrambled", NOW);
        let text = library.file(&id, TEXT).unwrap();
        let bytes = fs::read(&text).unwrap();
        for damaged in [
            vec![0; bytes.len()],
            vec![0xff; bytes.len()],
            [&bytes[..bytes.len() - 5], b"#####"].concat(),
        ] {
            fs::write(&text, damaged).unwrap();
            assert_eq!(library.open_book(&id, NOW).unwrap_err(), DAMAGED);
        }
    }

    #[test]
    fn what_a_crash_leaves_is_not_listed_and_goes_later() {
        let (_folder, library) = library();
        let id = add(&library, "whole", NOW);
        // Stopped while its card was being replaced, and while two other
        // books were being saved: before the rename, and before the card.
        let left = [
            library.file(&id, "json.tmp").unwrap(),
            library.file("7-0", "book.tmp").unwrap(),
            library.file("8-0", TEXT).unwrap(),
        ];
        for path in &left {
            fs::write(path, b"half").unwrap();
        }
        assert_eq!(titles(&library), ["whole"]);
        // Too recent: another window of the app could be writing them.
        assert!(left.iter().all(|path| path.exists()));
        left.iter().for_each(|path| make_old(path));
        // The age of a book itself does not matter.
        make_old(&library.file(&id, TEXT).unwrap());
        make_old(&library.file(&id, CARD).unwrap());
        assert_eq!(titles(&library), ["whole"]);
        assert_eq!(
            names(&library),
            [format!("{id}.book"), format!("{id}.json")]
        );
        assert!(library.open_book(&id, NOW).is_ok());
    }

    #[test]
    fn a_write_that_fails_keeps_the_book_as_it_was() {
        let (_folder, library) = library();
        let id = add(&library, "before", NOW);
        // A folder where the temporary file goes makes the write fail.
        fs::create_dir(library.file(&id, "json.tmp").unwrap()).unwrap();
        let refused = library.rename(&id, "after").unwrap_err();
        assert!(refused.starts_with("This document could not be saved. ("));
        assert_eq!(titles(&library), ["before"]);
        // It can still be read.
        assert!(library.open_book(&id, NOW + 1).is_ok());
    }

    #[test]
    fn a_book_that_cannot_be_saved_whole_leaves_nothing() {
        let (_folder, library) = library();
        for (now_ms, extension) in [(NOW, "book.tmp"), (NOW + 1, "json.tmp")] {
            let blocked = format!("{now_ms}-0.{extension}");
            fs::create_dir(library.folder.join(&blocked)).unwrap();
            let refused = library.save(sent(paragraphs("t", &["text"])), now_ms);
            assert!(refused.is_err());
            // The folder in the way is all there is.
            assert_eq!(names(&library), [blocked.as_str()]);
            fs::remove_dir(library.folder.join(&blocked)).unwrap();
        }
    }

    /// The real thing: another process saves books and positions without a
    /// pause and is killed in the middle. It runs this same test, told apart
    /// by the variable.
    #[test]
    fn every_book_is_whole_after_the_app_is_killed() {
        const CHILD: &str = "SONOLECT_TEST_READER_FOLDER";
        let cards = |library: &Library| {
            let names = names(library);
            names.iter().filter(|name| name.ends_with(".json")).count()
        };
        let text = "A sentence that fills the file. ".repeat(20_000);
        if let Some(folder) = std::env::var_os(CHILD) {
            let library = Library {
                folder: folder.into(),
            };
            // It ends by itself if nobody kills it.
            let started = Instant::now();
            for now_ms in NOW.. {
                let book = sent(paragraphs("t", &[&text]));
                let id = library.save(book, now_ms).unwrap().id;
                for offset in 0..5 {
                    library.save_position(&id, at(0, offset), 1).unwrap();
                }
                if started.elapsed() > Duration::from_secs(10) {
                    return;
                }
            }
        }
        for _ in 0..3 {
            let (_folder, library) = library();
            let mut child = std::process::Command::new(std::env::current_exe().unwrap())
                .args(["--exact", "--test-threads=1"])
                .arg("reader_books::tests::every_book_is_whole_after_the_app_is_killed")
                .env(CHILD, &library.folder)
                .stdout(std::process::Stdio::null())
                .spawn()
                .unwrap();
            let started = Instant::now();
            while cards(&library) < 3 {
                assert!(started.elapsed() < Duration::from_secs(10));
                std::thread::sleep(Duration::from_millis(5));
            }
            child.kill().unwrap();
            child.wait().unwrap();

            let books = library.list().unwrap();
            assert!(books.len() >= 3);
            // No card is damaged, and every listed book opens whole.
            assert_eq!(cards(&library), books.len());
            for book in books {
                let book = library.open_book(&book.id, NOW).unwrap();
                assert_eq!(book.text.blocks[0].text, text);
            }
        }
    }

    #[test]
    fn a_book_has_limits() {
        let refused = |book: Value| check(&sent(book).0.unwrap()).unwrap_err();
        // Counted as the page counts: "🙂" is two characters.
        let faces = "🙂".repeat(MAX_CHARACTERS / 4);
        let letters = "a".repeat(MAX_CHARACTERS / 2);
        let mut book = sent(paragraphs("t", &[&faces, &letters])).0.unwrap();
        assert_eq!(check(&book).unwrap(), [10_000_000, 10_000_000]);
        book.blocks[1].text.push('a');
        assert_eq!(check(&book).unwrap_err(), TOO_LONG);

        let mut book = sent(paragraphs("t", &vec!["a"; MAX_BLOCKS])).0.unwrap();
        assert!(check(&book).is_ok());
        book.blocks.push(book.blocks[0].clone());
        assert_eq!(check(&book).unwrap_err(), TOO_MANY_BLOCKS);

        assert_eq!(refused(paragraphs("t", &[])), NO_TEXT);
        assert_eq!(refused(paragraphs("t", &["", " \n"])), NO_TEXT);
        assert_eq!(refused(paragraphs(" ", &["text"])), BAD_TITLE);

        let mut book = paragraphs("t", &["text"]);
        book["chapterList"] = json!([{ "title": "c", "block": 1 }]);
        assert_eq!(refused(book), BAD_BOOK);
        let mut book = paragraphs("t", &["text"]);
        book["blocks"][0]["level"] = json!(4);
        assert_eq!(refused(book), BAD_BOOK);
    }

    #[test]
    fn long_titles_of_a_document_are_cut() {
        let (_folder, library) = library();
        let long = "é".repeat(MAX_TITLE + 50);
        let mut book = paragraphs(&long, &["text"]);
        book["author"] = json!(long);
        book["chapterList"] = json!([{ "title": long, "block": 0 }]);
        book["characters"] = json!(1_000);
        let id = library.save(sent(book), NOW).unwrap().id;
        let book = library.open_book(&id, NOW).unwrap();
        let cut = "é".repeat(MAX_TITLE);
        assert_eq!(book.summary.title, cut);
        assert_eq!(book.summary.author.as_ref(), Some(&cut));
        assert_eq!(book.text.chapter_list[0].title, cut);
        // Nor can there be more to read than there is text.
        assert_eq!(book.summary.characters, 4);
    }

    #[test]
    fn a_library_has_a_limit() {
        let (_folder, library) = library();
        let id = add(&library, "first", NOW);
        for number in 1..MAX_BOOKS {
            fs::write(library.file(&number.to_string(), CARD).unwrap(), b"{}").unwrap();
        }
        let one_more = || library.save(sent(paragraphs("t", &["text"])), NOW + 1);
        assert_eq!(one_more().unwrap_err(), LIBRARY_FULL);
        library.delete(&id).unwrap();
        assert!(one_more().is_ok());
    }

    #[test]
    fn a_book_of_the_wrong_shape_is_refused_without_quoting_it() {
        let (_folder, library) = library();
        let mut wrong_kind = paragraphs("t", &["text"]);
        wrong_kind["blocks"][0]["kind"] = json!("my private words");
        let mut wrong_count = paragraphs("t", &["text"]);
        wrong_count["characters"] = json!("my private words");
        for book in [
            wrong_kind,
            wrong_count,
            json!({}),
            json!("private"),
            json!(null),
        ] {
            assert_eq!(library.save(sent(book), NOW).unwrap_err(), BAD_BOOK);
        }
        assert!(names(&library).is_empty());
    }

    #[test]
    fn a_purge_removes_every_book() {
        let (_folder, library) = library();
        let id = add(&library, "one", NOW);
        add(&library, "two", NOW + 1);
        // Damaged and half-written files hold private text too.
        fs::write(library.file("3-0", CARD).unwrap(), b"damaged").unwrap();
        fs::write(library.file("4-0", "book.tmp").unwrap(), b"half").unwrap();
        library.purge().unwrap();
        assert!(names(&library).is_empty());
        assert!(library.list().unwrap().is_empty());
        // The player may still save where it was: the book stays deleted.
        assert_eq!(
            library.save_position(&id, at(0, 1), 1).unwrap_err(),
            NOT_IN_LIBRARY
        );
        assert!(names(&library).is_empty());
        // An empty library can be purged, and used again.
        library.purge().unwrap();
        add(&library, "three", NOW);
        assert_eq!(titles(&library), ["three"]);
    }

    #[test]
    fn two_hundred_books_are_listed_without_reading_their_text() {
        let (_folder, library) = library();
        let text = "A sentence that fills the file. ".repeat(4_000);
        for index in 0..200 {
            let book = sent(paragraphs(&format!("book {index}"), &[&text]));
            let id = library.save(book, NOW + index).unwrap().id;
            // The list would lose this book if it read its text.
            let path = library.file(&id, TEXT).unwrap();
            let size = fs::metadata(&path).unwrap().len() as usize;
            fs::write(&path, vec![0; size]).unwrap();
        }
        let started = Instant::now();
        let books = library.list().unwrap();
        let elapsed = started.elapsed();
        assert_eq!(books.len(), 200);
        assert_eq!(books[0].title, "book 199");
        println!("200 books listed in {elapsed:?}");
        // Far more than it takes, for a slow machine.
        assert!(elapsed < Duration::from_secs(2), "{elapsed:?}");
    }
}
