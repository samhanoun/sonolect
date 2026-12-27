//! Tells which engine a model file is for, before one of them gets it.
//!
//! The files of Whisper and of Parakeet begin with the same mark and have the
//! same name at the end, so the sizes in their headers decide. Those of
//! Parakeet are also read to their end: its loader takes a file that breaks
//! off, or numbers that make no sense, for good.
use std::{
    fs::{self, File},
    io::{self, BufReader, Read, Seek},
    path::Path,
};

const MARK: u32 = 0x6767_6d6c;
/// The smallest model there is has 30 MB. Test files are not offered.
const SMALLEST: u64 = 1_000_000;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    Whisper,
    Parakeet,
}

/// The numbers behind the mark. Parakeet has fifteen, Whisper eleven: then
/// comes the rest of the file.
type Header = [i32; 15];

/// What each number of a Parakeet header is at most, by its place. The engine
/// is built for these sizes and takes smaller ones, which tests have.
const PARAKEET: Header = [
    8192, // words and parts of words
    5000, // the longest stretch in one go, in 10 ms
    1024,
    8,
    LAYERS_AT_MOST,
    128,      // bands of the sound
    i32::MAX, // how the weights are stored
    512,
    8, // its steps are this many times 10 ms
    256,
    9,
    640,
    2,
    5,
    10,
];
const LAYERS_AT_MOST: i32 = 24;

fn number(file: &mut impl Read) -> io::Result<i32> {
    let mut bytes = [0; 4];
    file.read_exact(&mut bytes)?;
    Ok(i32::from_le_bytes(bytes))
}

fn header(file: &mut impl Read) -> io::Result<Option<Header>> {
    if number(file)? as u32 != MARK {
        return Ok(None);
    }
    let mut header = [0; 15];
    for place in &mut header {
        *place = number(file)?;
    }
    Ok(Some(header))
}

fn kind_by(header: &Header) -> Option<Kind> {
    // Whisper has far more words.
    let fits = |(is, most): (&i32, &i32)| (1..=*most).contains(is);
    let mut sizes = header.iter().zip(&PARAKEET).enumerate();
    if header[8] == PARAKEET[8] && sizes.all(|(place, size)| place == 6 || fits(size)) {
        return Some(Kind::Parakeet);
    }
    // Every Whisper writes at most 448 tokens at a time, and reads 80 or 128
    // bands of the sound.
    (header[5] == 448 && matches!(header[9], 80 | 128)).then_some(Kind::Whisper)
}

/// The engine this file is for by its header alone.
pub fn engine_for(path: &Path) -> Option<Kind> {
    kind_by(&header(&mut BufReader::new(File::open(path).ok()?)).ok()??)
}

/// The languages a model hears, or nothing when it hears all that Sonolect
/// offers. The Parakeet of 1,024 words is the one before, for English alone.
pub fn languages(path: &Path) -> Option<&'static [&'static str]> {
    let mut file = BufReader::new(File::open(path).ok()?);
    let header = header(&mut file).ok()??;
    match kind_by(&header)? {
        Kind::Whisper => None,
        Kind::Parakeet if header[0] < PARAKEET[0] => Some(&["en"]),
        Kind::Parakeet => Some(&PARAKEET_LANGUAGES),
    }
}

/// As its makers list them, on 26 December 2026:
/// https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3
pub const PARAKEET_LANGUAGES: [&str; 25] = [
    "bg", "hr", "cs", "da", "nl", "en", "et", "fi", "fr", "de", "el", "hu", "it", "lv", "lt", "mt",
    "pl", "pt", "ro", "sk", "sl", "es", "sv", "ru", "uk",
];

/// The engine this file is for, if it is a speech model at all. A look at its
/// size and its first bytes, so it can be asked often.
pub fn kind_of(path: &Path) -> Option<Kind> {
    let about = fs::metadata(path).ok()?;
    if !about.is_file() || about.len() <= SMALLEST {
        return None;
    }
    engine_for(path)
}

/// Whether its engine takes a language to listen for and words to expect.
pub fn takes_hints(path: &Path) -> bool {
    engine_for(path) != Some(Kind::Parakeet)
}

/// The numbers of a Whisper model, if it is one.
fn whisper(path: &Path) -> Option<Header> {
    let mut file = BufReader::new(File::open(path).ok()?);
    let header = header(&mut file).ok()??;
    (kind_by(&header)? == Kind::Whisper).then_some(header)
}

/// How many layers the encoder of a Whisper model has: 6 in base, 12 in small,
/// 24 in medium and 32 in large. None in another engine's.
pub fn layers(path: &Path) -> i32 {
    whisper(path).map_or(0, |header| header[4])
}

/// The models for English alone have one word less.
const WORDS_OF_ALL_LANGUAGES: i32 = 51_865;

/// Whether a model can write down in English what is said in another language.
/// All of OpenAI's for all languages learned it, but not the turbo ones: those
/// "will return the original language even if `--task translate` is specified"
/// (https://github.com/openai/whisper, "Available models and languages"). They
/// are the large model with most layers of the decoder taken out, and so are
/// the models others have made smaller that way.
pub fn translates(path: &Path) -> bool {
    whisper(path)
        .is_some_and(|header| header[0] >= WORDS_OF_ALL_LANGUAGES && header[8] == header[4])
}

/// Whether nothing is missing from a Parakeet file, and nothing in it is out
/// of place. It reads the names and the sizes, not the weights: 10 ms.
pub fn is_whole_parakeet(path: &Path) -> bool {
    File::open(path)
        .and_then(|file| {
            let length = file.metadata()?.len();
            reads_to_the_end(&mut BufReader::new(file), length)
        })
        .unwrap_or(false)
}

/// The steps of the models there are: 0 to 4 pieces of 80 ms.
const LONGEST_STEP: i32 = 4;

fn reads_to_the_end(file: &mut BufReader<impl Read + Seek>, length: u64) -> io::Result<bool> {
    let Some(header) = header(file)? else {
        return Ok(false);
    };
    if kind_by(&header) != Some(Kind::Parakeet) {
        return Ok(false);
    }
    // Skips so many bytes, if they are there.
    let skip = |file: &mut BufReader<_>, bytes: u64| -> io::Result<bool> {
        let there = length.saturating_sub(file.stream_position()?) >= bytes;
        if there {
            file.seek_relative(bytes as i64)?;
        }
        Ok(there)
    };
    let size = |number: i32| u64::try_from(number).map_err(|_| io::ErrorKind::InvalidData);

    // The filters for the bands, the window, and how far a word can reach.
    let (bands, bins) = (number(file)?, number(file)?);
    if (bands, bins) != (header[5], header[7] / 2 + 1) || !skip(file, size(bands * bins)? * 4)? {
        return Ok(false);
    }
    let window = number(file)?;
    if !(1..=header[7]).contains(&window) || !skip(file, size(window)? * 4)? {
        return Ok(false);
    }
    // The engine goes on by one of these steps behind each word. It trusts
    // them, and one that goes back or far away ends the program, or never ends.
    for _ in 0..header[13] {
        if !(0..=LONGEST_STEP).contains(&number(file)?) {
            return Ok(false);
        }
    }
    // The words.
    if number(file)? != header[0] {
        return Ok(false);
    }
    for _ in 0..header[0] {
        let letters = number(file)?;
        if !(0..=1_000).contains(&letters) || !skip(file, size(letters)?)? {
            return Ok(false);
        }
    }
    // The weights, each with its name.
    let mut names = std::collections::HashSet::new();
    while file.stream_position()? < length {
        let (dimensions, letters, kind) = (number(file)?, number(file)?, number(file)?);
        // A number on its own has no dimensions.
        if !(0..=4).contains(&dimensions) || !(1..=100).contains(&letters) {
            return Ok(false);
        }
        let mut amount = 1u64;
        for _ in 0..dimensions {
            amount = amount.saturating_mul(size(number(file)?)?);
        }
        let mut name = vec![0; letters as usize];
        file.read_exact(&mut name)?;
        let bytes = bytes_of(kind, amount);
        if !bytes.is_some_and(|bytes| bytes > 0) || !names.insert(name) {
            return Ok(false);
        }
        if !skip(file, bytes.unwrap_or(0))? {
            return Ok(false);
        }
    }
    Ok(names.len() == tensors(&header))
}

/// How many parts the weights come in: before the layers, in each of them, and
/// in what makes words of the sound.
fn tensors(header: &Header) -> usize {
    12 + 29 * header[4] as usize + 1 + 3 * header[12] as usize + 6
}

/// How many bytes so many weights of this kind take. The engine knows it.
fn bytes_of(kind: i32, amount: u64) -> Option<u64> {
    use whisper_rs::whisper_rs_sys as sys;
    // The numbers of C are signed on Windows and unsigned elsewhere.
    if kind < 0 || kind as sys::ggml_type >= sys::ggml_type_GGML_TYPE_COUNT {
        return None;
    }
    // SAFETY: both only look `kind` up in a table, and it is one of its rows.
    let (block, size) = unsafe {
        (
            sys::ggml_blck_size(kind as sys::ggml_type),
            sys::ggml_type_size(kind as sys::ggml_type),
        )
    };
    // A kind that was given up has none.
    let block = u64::try_from(block).ok().filter(|block| *block > 0)?;
    amount
        .is_multiple_of(block)
        .then(|| (amount / block).saturating_mul(size as u64))
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use std::{fs, io::Cursor, path::PathBuf};

    const TURBO: [i32; 11] = [51_866, 1500, 1280, 20, 32, 448, 1280, 20, 4, 128, 1008];
    const BASE: [i32; 11] = [51_865, 1500, 512, 8, 6, 448, 512, 8, 6, 80, 7];
    const PARAKEET_V3: [i32; 15] = [
        8192, 5000, 1024, 8, 24, 128, 2012, 512, 8, 256, 9, 640, 2, 5, 10,
    ];

    const TINY: [i32; 15] = [10, 3200, 8, 2, 1, 16, 0, 64, 8, 4, 3, 8, 1, 2, 5];

    /// A Parakeet that only knows noise and ten letters, from the tests of
    /// whisper.cpp (MIT): it goes through every step of the engine.
    pub fn tiny_parakeet() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("fixtures/for-tests-ggml-parakeet-tdt.bin")
    }

    fn start(numbers: &[i32]) -> Vec<u8> {
        let mut bytes = MARK.to_le_bytes().to_vec();
        bytes.extend(numbers.iter().flat_map(|number| number.to_le_bytes()));
        bytes
    }

    /// A file that passes for a model of this engine at first sight.
    pub fn looks_like(kind: Kind, path: PathBuf) -> PathBuf {
        let mut bytes = match kind {
            Kind::Whisper => start(&BASE),
            Kind::Parakeet => start(&PARAKEET_V3),
        };
        bytes.resize(SMALLEST as usize + 1, 0);
        fs::write(&path, bytes).unwrap();
        path
    }

    #[test]
    fn the_header_tells_which_engine_a_file_is_for() {
        let kind = |numbers: &[i32]| {
            let mut bytes = start(numbers);
            bytes.resize(200, 0);
            kind_by(&header(&mut Cursor::new(bytes)).unwrap().unwrap())
        };
        assert_eq!(kind(&BASE), Some(Kind::Whisper));
        assert_eq!(kind(&TURBO), Some(Kind::Whisper));
        assert_eq!(kind(&PARAKEET_V3), Some(Kind::Parakeet));
        assert_eq!(kind(&TINY), Some(Kind::Parakeet));
        // Larger than the engine can take, or not of its kind.
        for (place, is) in [(0, 51_865), (4, 32), (8, 4), (12, 0), (3, -1)] {
            let mut other = PARAKEET_V3;
            other[place] = is;
            assert_eq!(kind(&other), None, "{is} at {place}");
        }
        assert_eq!(kind(&[]), None, "only zeros");
        assert!(header(&mut Cursor::new(b"GGUF and more of it".to_vec()))
            .unwrap()
            .is_none());
    }

    #[test]
    fn other_files_are_for_no_engine() {
        let folder = tempfile::tempdir().unwrap();
        let path = |name| folder.path().join(name);
        assert_eq!(kind_of(&path("missing.bin")), None);
        assert_eq!(kind_of(folder.path()), None);
        fs::write(path("short.bin"), start(&BASE)).unwrap();
        assert_eq!(kind_of(&path("short.bin")), None, "it breaks off");
        fs::write(path("other.bin"), vec![7; 2_000_000]).unwrap();
        assert_eq!(kind_of(&path("other.bin")), None);
        for kind in [Kind::Whisper, Kind::Parakeet] {
            assert_eq!(
                kind_of(&looks_like(kind, path("good.bin"))),
                Some(kind),
                "{kind:?}"
            );
        }
    }

    #[test]
    fn a_model_says_which_languages_it_hears() {
        let folder = tempfile::tempdir().unwrap();
        let file = |numbers: &[i32]| {
            let path = folder.path().join("model.bin");
            let mut bytes = start(numbers);
            bytes.resize(200, 0);
            fs::write(&path, bytes).unwrap();
            languages(&path)
        };
        assert_eq!(file(&TURBO), None, "every language");
        let heard = file(&PARAKEET_V3).unwrap();
        assert!(heard.contains(&"fr") && !heard.contains(&"ja"));
        let mut english = PARAKEET_V3;
        english[0] = 1024;
        assert_eq!(file(&english), Some(&["en"][..]));
    }

    #[test]
    fn a_model_says_how_large_it_is_and_whether_it_translates() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("model.bin");
        let file = |numbers: &[i32]| {
            let mut bytes = start(numbers);
            bytes.resize(200, 0);
            fs::write(&path, bytes).unwrap();
            (layers(&path), translates(&path))
        };
        assert_eq!(file(&BASE), (6, true));
        assert_eq!(file(&TURBO), (32, false), "it never learned it");
        let mut large = TURBO;
        large[8] = 32;
        assert_eq!(file(&large), (32, true));
        let mut english = BASE;
        english[0] = 51_864;
        assert_eq!(file(&english), (6, false), "it knows no other language");
        assert_eq!(file(&PARAKEET_V3), (0, false));
        assert_eq!(layers(folder.path()), 0);
    }

    #[test]
    fn a_file_that_breaks_off_or_makes_no_sense_is_not_whole() {
        let is_whole = |bytes: Vec<u8>| {
            let length = bytes.len() as u64;
            reads_to_the_end(&mut BufReader::new(Cursor::new(bytes)), length).unwrap_or(false)
        };
        assert!(is_whole_parakeet(&tiny_parakeet()));
        let good = fs::read(tiny_parakeet()).unwrap();
        assert!(is_whole(good.clone()));
        for cut in (0..good.len()).step_by(37).chain([good.len() - 1]) {
            assert!(!is_whole(good[..cut].to_vec()), "cut at {cut}");
        }
        assert!(!is_whole([good.clone(), vec![0; 4]].concat()), "more of it");
        let changed = |at: usize, number: i32| {
            let mut bytes = good.clone();
            bytes[at..at + 4].copy_from_slice(&number.to_le_bytes());
            is_whole(bytes)
        };
        let filters = 64;
        let words = filters + 8 + 16 * 33 * 4 + 4 + 64 * 4 + 2 * 4;
        let weights = words + 4 + 10 * 4 + 5 + 3 + 4 + 7;
        assert_eq!(good[weights..weights + 4], 2i32.to_le_bytes());
        for (at, number, what) in [
            (filters, 1_000_000, "bands"),
            (filters + 4, -1, "bins"),
            (words - 8, -1, "a step back"),
            (words - 4, i32::MIN + 1, "a step far back"),
            (words - 4, 5, "a step longer than any"),
            (words - 4, i32::MAX, "a step far away"),
            (words, 9_000, "words"),
            (words + 4, i32::MAX, "the letters of a word"),
            (words + 4, -5, "fewer than no letters"),
            (weights, 5, "dimensions"),
            (weights + 4, 1 << 30, "the letters of a name"),
            (weights + 8, 99, "a kind that is not"),
            (weights + 8, 4, "a kind that was given up"),
            (weights + 12, -2, "fewer than no weights"),
            (weights + 12, i32::MAX, "more weights than there are"),
        ] {
            assert!(!changed(at, number), "{what}");
        }
        assert!(changed(filters + 8, 7), "the weights are not looked at");
        assert!(changed(words - 4, 4), "a step as in the large models");
    }

    /// `LAB_MODEL` names a model of Parakeet.
    #[test]
    #[ignore = "needs a model"]
    fn the_real_parakeet_is_whole() {
        let path = PathBuf::from(std::env::var("LAB_MODEL").unwrap());
        assert_eq!(kind_of(&path), Some(Kind::Parakeet));
        let started = std::time::Instant::now();
        assert!(is_whole_parakeet(&path));
        println!("read in {} ms", started.elapsed().as_millis());
    }
}
