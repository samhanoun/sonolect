//! What the driver of a graphics card has made of the engine's shaders, kept
//! from one version of the app to the next.
//!
//! A driver turns each shader into a program of its card the first time it is
//! needed. For the large model that takes 26 s in all: most of it while the
//! model is loaded, and up to 6 s in the middle of a dictation, when a piece is
//! longer or has more words to expect than those before. NVIDIA's driver keeps
//! what it made, but for each program file on its own, so it began again after
//! every update of the app. Here the engine keeps it too, in a file that has
//! nothing to do with the version: with it, the same takes 0.15 s.
//!
//! What is still missing is made ahead, once (see `needs_the_rest`): after the
//! first start, and when the driver or the shaders are new. A driver takes
//! only what it has made itself for this card, and says so in the first bytes.
use super::graphics_card;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs, io,
    path::{Path, PathBuf},
};

/// Tells the process of the engine where the file is.
pub const KEPT_IN: &str = "SONOLECT_CARD_PROGRAMS";
pub const FILE: &str = "graphics-card-programs";

/// What this is. The checksum of all that follows comes next: a driver need
/// not notice that a file is damaged.
const MARK: &[u8; 8] = b"SNLCARD1";
/// The Vulkan standard says what these first bytes are: the maker, the card
/// and the driver.
const OF_THE_DRIVER: usize = 32;
/// The app can be closed before the rest is made. More often than this, it is
/// the driver that ends the engine.
pub const MOST_ATTEMPTS: u32 = 3;

/// A model, by the size of its file.
type Model = u64;

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
struct Notes {
    /// What made the programs: their first bytes.
    driver: Vec<u8>,
    /// The models everything is there for.
    complete: Vec<Model>,
    /// How often it was begun for one that is not complete.
    attempts: Vec<(Model, u32)>,
}

fn packed(notes: &Notes, programs: &[u8]) -> io::Result<Vec<u8>> {
    let notes = serde_json::to_vec(notes)?;
    let mut rest = (notes.len() as u32).to_le_bytes().to_vec();
    rest.extend(notes);
    rest.extend(programs);
    let mut bytes = MARK.to_vec();
    bytes.extend(Sha256::digest(&rest));
    bytes.extend(rest);
    Ok(bytes)
}

fn unpacked(bytes: &[u8]) -> Option<(Notes, &[u8])> {
    let (sum, rest) = bytes.strip_prefix(MARK)?.split_at_checked(32)?;
    if Sha256::digest(rest)[..] != *sum {
        return None;
    }
    let (length, rest) = rest.split_first_chunk::<4>()?;
    let (notes, programs) = rest.split_at_checked(u32::from_le_bytes(*length) as usize)?;
    Some((serde_json::from_slice(notes).ok()?, programs))
}

/// Writes it beside the old one first: half a file is never there.
fn write(file: &Path, notes: &Notes, programs: &[u8]) -> io::Result<()> {
    let half = file.with_extension("part");
    fs::write(&half, packed(notes, programs)?)?;
    fs::rename(&half, file)
}

/// The card, as far as this file needs it.
pub trait Driver {
    fn give(&self, programs: &[u8]);
    /// How many bytes it has now: more once it had to make another one.
    fn size(&self, card: i32) -> usize;
    fn take(&self, card: i32) -> Vec<u8>;
}

pub struct RealDriver;

impl Driver for RealDriver {
    fn give(&self, programs: &[u8]) {
        graphics_card::give_programs(programs);
    }

    fn size(&self, card: i32) -> usize {
        graphics_card::size_of_programs(card)
    }

    fn take(&self, card: i32) -> Vec<u8> {
        graphics_card::take_programs(card)
    }
}

/// The file, in the process of an engine that may use a card.
pub struct Kept<D = RealDriver> {
    driver: D,
    file: Option<PathBuf>,
    notes: Notes,
    /// How many bytes there were when the file was written last, or read.
    size: usize,
}

impl Kept {
    /// Gives the driver what is in the file, before the engine starts a card.
    pub fn new(sees_cards: bool) -> Self {
        let file = std::env::var_os(KEPT_IN).filter(|_| sees_cards);
        Self::from(RealDriver, file.map(PathBuf::from))
    }
}

impl<D: Driver> Kept<D> {
    fn from(driver: D, file: Option<PathBuf>) -> Self {
        let bytes = file.as_ref().and_then(|file| fs::read(file).ok());
        let (notes, programs) = bytes.as_deref().and_then(unpacked).unwrap_or_default();
        if !programs.is_empty() {
            driver.give(programs);
        }
        Self {
            size: programs.len(),
            notes,
            driver,
            file,
        }
    }

    /// Writes down what the driver has made since the last time.
    pub fn keep(&mut self, card: i32) {
        if self.size != self.driver.size(card) {
            self.write(card);
        }
    }

    /// The model has heard something on this card. Keeps what the driver made
    /// for it, and says the first time whether the rest is to be made ahead.
    pub fn has_heard(&mut self, card: i32, model: Model, first: bool) -> bool {
        // This looks at what is new since the file was read, so nothing may be
        // kept before it. It keeps that itself.
        if first {
            return self.needs_the_rest(card, model);
        }
        self.keep(card);
        false
    }

    /// The model was loaded on this card, and has heard something. Whether the
    /// driver has more to make for it than that took: not when all of it was
    /// in the file.
    fn needs_the_rest(&mut self, card: i32, model: Model) -> bool {
        if self.file.is_none() {
            return false;
        }
        let programs = self.driver.take(card);
        if programs.is_empty() {
            return false;
        }
        let driver = &programs[..programs.len().min(OF_THE_DRIVER)];
        if driver != self.notes.driver {
            // Another card or another driver: nothing of the file was of use.
            self.notes = Notes {
                driver: driver.to_vec(),
                ..Default::default()
            };
        } else if self.size > 0 && programs.len() != self.size {
            // The shaders are new, or this is another kind of model.
            self.notes.complete.retain(|complete| *complete != model);
            self.notes.attempts.retain(|(of, _)| *of != model);
        }
        self.keep(card);
        !self.notes.complete.contains(&model)
            && self
                .notes
                .attempts
                .iter()
                .all(|(of, attempts)| *of != model || *attempts < MOST_ATTEMPTS)
    }

    /// The rest is made from now on.
    pub fn begins(&mut self, card: i32, model: Model) {
        match self.notes.attempts.iter_mut().find(|(of, _)| *of == model) {
            Some((_, attempts)) => *attempts += 1,
            None => self.notes.attempts.push((model, 1)),
        }
        self.write(card);
    }

    /// All of it is there.
    pub fn is_complete(&mut self, card: i32, model: Model) {
        self.notes.attempts.retain(|(of, _)| *of != model);
        self.notes.complete.push(model);
        self.write(card);
    }

    fn write(&mut self, card: i32) {
        let Some(file) = &self.file else {
            return;
        };
        let programs = self.driver.take(card);
        self.size = programs.len();
        if let Err(error) = write(file, &self.notes, &programs) {
            eprintln!("graphics card programs not kept: {error}");
        }
    }
}

/// The driver has ended the engine. In case this file was the reason, it
/// begins without a program the next time. How often the rest was begun stays:
/// that can have been the reason too.
pub fn forget(folder: &Path) {
    let file = folder.join(FILE);
    let Ok(bytes) = fs::read(&file) else {
        return;
    };
    let mut notes = unpacked(&bytes).map(|(notes, _)| notes).unwrap_or_default();
    notes.complete.clear();
    if write(&file, &notes, &[]).is_err() {
        let _ = fs::remove_file(&file);
    }
}

/// The driver has ended the engine while the rest was made for this model. It
/// is not begun again, until the driver or the shaders are new: a dictation
/// makes what it needs. What is there stays, for it was not the reason.
pub fn leave(file: &Path, model: Model) {
    let Ok(bytes) = fs::read(file) else {
        return;
    };
    let Some((mut notes, programs)) = unpacked(&bytes) else {
        return;
    };
    notes.attempts.retain(|(of, _)| *of != model);
    notes.attempts.push((model, MOST_ATTEMPTS));
    if let Err(error) = write(file, &notes, programs) {
        eprintln!("graphics card programs not kept: {error}");
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use std::cell::RefCell;

    /// The file of a driver that has begun the rest for this model once.
    pub fn begun_for(folder: &Path, model: Model) -> PathBuf {
        let mut kept = started(folder, 1);
        assert!(loads(&mut kept, model, &[1]));
        kept.begins(CARD, model);
        folder.join(FILE)
    }

    /// Whether the rest is still made for this model at the next start.
    pub fn is_still_made(folder: &Path, model: Model) -> bool {
        loads(&mut started(folder, 1), model, &[1])
    }

    /// How often the rest was begun for this model without an end. For the
    /// test with a real engine, which only Windows has.
    #[cfg(target_os = "windows")]
    pub fn attempts(file: &Path, model: Model) -> u32 {
        let bytes = fs::read(file).unwrap_or_default();
        let (notes, _) = unpacked(&bytes).unwrap_or_default();
        let of_it = notes.attempts.iter().find(|(of, _)| *of == model);
        of_it.map_or(0, |(_, attempts)| *attempts)
    }

    /// A driver that has made so many programs, each of a byte.
    struct Fake {
        name: u8,
        made: RefCell<Vec<u8>>,
    }

    impl Fake {
        fn makes(&self, program: u8) {
            let mut made = self.made.borrow_mut();
            if !made.contains(&program) {
                made.push(program);
            }
        }
    }

    impl Driver for Fake {
        fn give(&self, programs: &[u8]) {
            // It takes nothing from another one.
            if programs.starts_with(&[self.name; OF_THE_DRIVER]) {
                *self.made.borrow_mut() = programs[OF_THE_DRIVER..].to_vec();
            }
        }

        fn size(&self, _: i32) -> usize {
            OF_THE_DRIVER + self.made.borrow().len()
        }

        fn take(&self, _: i32) -> Vec<u8> {
            let mut programs = vec![self.name; OF_THE_DRIVER];
            programs.extend(self.made.borrow().iter());
            programs
        }
    }

    const CARD: i32 = 1;
    const TURBO: Model = 574_041_195;
    const BASE: Model = 81_768_585;

    fn started(folder: &Path, name: u8) -> Kept<Fake> {
        let driver = Fake {
            name,
            made: RefCell::default(),
        };
        Kept::from(driver, Some(folder.join(FILE)))
    }

    /// Loading a model and hearing a second takes these programs.
    fn loads(kept: &mut Kept<Fake>, model: Model, programs: &[u8]) -> bool {
        for program in programs {
            kept.driver.makes(*program);
        }
        kept.has_heard(CARD, model, true)
    }

    #[test]
    fn the_rest_is_made_once_and_not_again_after_an_update() {
        let folder = tempfile::tempdir().unwrap();
        let mut first = started(folder.path(), 1);
        assert!(loads(&mut first, TURBO, &[1, 2]));
        first.begins(CARD, TURBO);
        first.driver.makes(3);
        first.is_complete(CARD, TURBO);
        let mut second = started(folder.path(), 1);
        assert_eq!(*second.driver.made.borrow(), [1, 2, 3]);
        assert!(!loads(&mut second, TURBO, &[1, 2]));
    }

    #[test]
    fn a_new_driver_new_shaders_and_another_model_need_it_again() {
        let folder = tempfile::tempdir().unwrap();
        let mut first = started(folder.path(), 1);
        loads(&mut first, TURBO, &[1, 2]);
        first.is_complete(CARD, TURBO);
        assert!(loads(&mut started(folder.path(), 1), BASE, &[1, 4]));
        assert!(!loads(&mut started(folder.path(), 1), TURBO, &[1, 2]));
        assert!(loads(&mut started(folder.path(), 1), TURBO, &[1, 9]));
        let mut updated = started(folder.path(), 2);
        assert!(updated.driver.made.borrow().is_empty());
        assert!(loads(&mut updated, TURBO, &[1, 2]));
    }

    #[test]
    fn what_a_later_dictation_makes_is_kept_and_nothing_is_begun_for_it() {
        let folder = tempfile::tempdir().unwrap();
        let mut kept = started(folder.path(), 1);
        assert!(loads(&mut kept, TURBO, &[1]));
        kept.driver.makes(2);
        assert!(!kept.has_heard(CARD, TURBO, false));
        assert_eq!(*started(folder.path(), 1).driver.made.borrow(), [1, 2]);
    }

    #[test]
    fn a_driver_that_ends_the_engine_each_time_is_left_alone() {
        let folder = tempfile::tempdir().unwrap();
        for _ in 0..MOST_ATTEMPTS {
            let mut kept = started(folder.path(), 1);
            assert!(kept.driver.made.borrow().is_empty());
            assert!(loads(&mut kept, TURBO, &[1]));
            kept.begins(CARD, TURBO);
            forget(folder.path());
        }
        let mut kept = started(folder.path(), 1);
        assert!(!loads(&mut kept, TURBO, &[1]));
        // Another one has not failed.
        assert!(loads(&mut started(folder.path(), 2), TURBO, &[1]));
    }

    #[test]
    fn what_ended_the_engine_once_is_not_made_ahead_again() {
        let folder = tempfile::tempdir().unwrap();
        let file = begun_for(folder.path(), TURBO);
        assert!(is_still_made(folder.path(), TURBO), "it was only closed");
        leave(&file, TURBO);
        assert!(!is_still_made(folder.path(), TURBO));
        assert_eq!(*started(folder.path(), 1).driver.made.borrow(), [1]);
        assert!(is_still_made(folder.path(), BASE), "another model");
        let mut updated = started(folder.path(), 2);
        assert!(loads(&mut updated, TURBO, &[1]), "another driver");
    }

    #[test]
    fn an_app_that_is_closed_too_soon_goes_on_where_it_was() {
        let folder = tempfile::tempdir().unwrap();
        let mut first = started(folder.path(), 1);
        loads(&mut first, TURBO, &[1]);
        first.begins(CARD, TURBO);
        first.driver.makes(2);
        first.keep(CARD);
        first.driver.makes(3);
        let mut second = started(folder.path(), 1);
        assert_eq!(*second.driver.made.borrow(), [1, 2]);
        assert!(loads(&mut second, TURBO, &[1]));
    }

    #[test]
    fn what_was_made_in_a_dictation_is_kept_too() {
        let folder = tempfile::tempdir().unwrap();
        let mut kept = started(folder.path(), 1);
        loads(&mut kept, TURBO, &[1]);
        kept.driver.makes(5);
        kept.keep(CARD);
        assert_eq!(*started(folder.path(), 1).driver.made.borrow(), [1, 5]);
    }

    #[test]
    fn a_damaged_file_is_not_given_to_the_driver() {
        let folder = tempfile::tempdir().unwrap();
        loads(&mut started(folder.path(), 1), TURBO, &[1, 2]);
        let file = folder.path().join(FILE);
        let whole = fs::read(&file).unwrap();
        for damaged in [
            &whole[..whole.len() - 1],
            &whole[..20],
            b"",
            b"SNLCARD1",
            &[&whole[..whole.len() - 1], b"\0"].concat(),
        ] {
            fs::write(&file, damaged).unwrap();
            assert!(started(folder.path(), 1).driver.made.borrow().is_empty());
        }
        fs::write(&file, &whole).unwrap();
        assert_eq!(*started(folder.path(), 1).driver.made.borrow(), [1, 2]);
        forget(folder.path());
        assert!(started(folder.path(), 1).driver.made.borrow().is_empty());
    }

    #[test]
    fn nothing_is_kept_without_a_file() {
        let driver = Fake {
            name: 1,
            made: RefCell::default(),
        };
        assert!(!loads(&mut Kept::from(driver, None), TURBO, &[1]));
    }
}
