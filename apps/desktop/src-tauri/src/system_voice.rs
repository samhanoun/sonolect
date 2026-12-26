//! The voices the system comes with, for text to speech without a network and
//! without a download.
//!
//! - Windows: the voices of the Settings app ("OneCore") and those installed
//!   by other software (SAPI 5), both through the Windows API in this process.
//!   The text and the sound stay in memory.
//! - macOS: `say`, the voices of System Settings. The text goes in through a
//!   pipe; the sound comes out in a file, deleted as soon as it is read.
//! - Linux: `espeak-ng` (or `espeak`) when it is installed, through pipes.
use serde::Serialize;
use std::{path::Path, time::Duration};

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemVoice {
    pub id: String,
    pub name: String,
    /// A tag such as "fr-FR"; empty when the system does not say.
    pub language: String,
}

/// Speech in one channel.
#[derive(Debug, Clone, PartialEq)]
pub struct Sound {
    pub rate: u32,
    pub samples: Vec<i16>,
}

const NO_VOICES: &str = "Could not read installed system voices.";
pub const EMPTY: &str = "Local speech produced empty audio.";
const NOT_INSTALLED: &str = "This system voice is no longer installed. Choose another voice.";

/// One answer never takes this long, even for the longest text allowed.
const LONGEST_WAIT: Duration = Duration::from_secs(60);

/// Every installed voice, once each.
pub fn installed() -> Result<Vec<SystemVoice>, String> {
    platform::installed()
}

/// A voice ready to speak. It belongs to the thread that opened it.
pub struct Voice(platform::Voice);

impl Voice {
    /// Opens the voice `id`, or the one the system prefers when `id` is empty.
    pub fn open(id: &str) -> Result<Self, String> {
        platform::Voice::open(id).map(Self)
    }

    /// Says `text`. `speed` is 1 for the pace of the voice. `folder` is where
    /// a sound that has to be a file for a moment is written.
    pub fn speak(&self, text: &str, speed: f64, folder: &Path) -> Result<Sound, String> {
        // A line break or a null character would end the text for some voices.
        let text: String = text
            .chars()
            .map(|c| if c.is_control() { ' ' } else { c })
            .collect();
        let sound = self.0.speak(&text, speed, folder)?;
        if sound.samples.is_empty() || sound.rate == 0 {
            return Err(EMPTY.into());
        }
        Ok(sound)
    }
}

/// "Microsoft Hortense" for "Microsoft Hortense Desktop": the older copy of a
/// Windows voice, whose name was the id of the voice before.
fn plain_name(name: &str) -> String {
    let name = name.trim();
    let name = name.strip_suffix(" Desktop").unwrap_or(name);
    name.to_lowercase()
}

/// Whether `voice` is the one asked for, by its id or by its name.
fn is_asked_for(voice: &SystemVoice, id: &str) -> bool {
    voice.id == id || plain_name(&voice.name) == plain_name(id)
}

/// The place of the voice asked for: the id decides, the name helps out.
fn find(voices: &[SystemVoice], id: &str) -> Result<usize, String> {
    voices
        .iter()
        .position(|voice| voice.id == id)
        .or_else(|| voices.iter().position(|voice| is_asked_for(voice, id)))
        .ok_or_else(|| NOT_INSTALLED.into())
}

/// A WAV file of 16-bit samples in one channel.
pub fn wav(rate: u32, samples: &[i16]) -> Vec<u8> {
    let size = (samples.len() * 2) as u32;
    let mut file = Vec::with_capacity(44 + samples.len() * 2);
    file.extend(b"RIFF");
    file.extend((36 + size).to_le_bytes());
    file.extend(b"WAVEfmt ");
    file.extend(16u32.to_le_bytes());
    file.extend(1u16.to_le_bytes());
    file.extend(1u16.to_le_bytes());
    file.extend(rate.to_le_bytes());
    file.extend((rate * 2).to_le_bytes());
    file.extend(2u16.to_le_bytes());
    file.extend(16u16.to_le_bytes());
    file.extend(b"data");
    file.extend(size.to_le_bytes());
    file.extend(samples.iter().flat_map(|sample| sample.to_le_bytes()));
    file
}

/// Reads the 16-bit WAV files the system gives. One written into a pipe has
/// no true size in its header, so what is there counts.
fn read_wav(file: &[u8]) -> Option<Sound> {
    if file.get(..4)? != b"RIFF" || file.get(8..12)? != b"WAVE" {
        return None;
    }
    let number = |at: usize, size: usize| -> Option<u32> {
        let bytes = file.get(at..at + size)?;
        Some(
            bytes
                .iter()
                .rev()
                .fold(0, |n, &byte| n << 8 | u32::from(byte)),
        )
    };
    let (mut at, mut format) = (12, None);
    loop {
        let name = file.get(at..at + 4)?;
        let size = number(at + 4, 4)? as usize;
        let start = at + 8;
        if name == b"fmt " {
            let (channels, rate) = (number(start + 2, 2)?, number(start + 4, 4)?);
            if number(start + 14, 2)? != 16 || channels == 0 {
                return None;
            }
            format = Some((channels as usize, rate));
        } else if name == b"data" {
            let (channels, rate) = format?;
            let end = start.saturating_add(size).min(file.len());
            let samples = file[start..end]
                .chunks_exact(2 * channels)
                .map(|frame| i16::from_le_bytes([frame[0], frame[1]]))
                .collect();
            return Some(Sound { rate, samples });
        }
        at = start.checked_add(size)?.checked_add(size % 2)?;
    }
}

#[cfg(target_os = "windows")]
mod platform {
    use super::*;
    use std::sync::{mpsc, Mutex, MutexGuard, Once};
    use windows::{
        core::{w, Interface, GUID, HSTRING, PCWSTR, PWSTR},
        Media::SpeechSynthesis::{
            SpeechAppendedSilence, SpeechSynthesisStream, SpeechSynthesizer, VoiceInformation,
        },
        Storage::Streams::DataReader,
        Win32::{
            Globalization::LCIDToLocaleName,
            Media::{
                Audio::WAVEFORMATEX,
                Speech::{
                    ISpObjectToken, ISpObjectTokenCategory, ISpStream, ISpVoice,
                    SpObjectTokenCategory, SpStream, SpVoice, SPCAT_VOICES, SPF_IS_NOT_XML,
                },
            },
            System::Com::{
                CoCreateInstance, CoIncrementMTAUsage, CoTaskMemFree, CLSCTX_ALL, STREAM_SEEK_SET,
            },
            UI::Shell::SHCreateMemStream,
        },
    };

    /// `SPDFID_WaveFormatEx` of `sapi.h`: a stream described by its format.
    const WAVE_FORMAT: GUID = GUID::from_u128(0xc31adbae_527f_4ff5_a230_f62bb61ff70c);

    /// Taken by everything that touches a voice: used by two threads at once,
    /// the speech library of Windows brings the whole app down.
    ///
    /// The first time, COM starts for every thread that has not chosen a mode,
    /// and for as long as the app runs. Were it to stop with the last thread
    /// that uses it, Windows would unload that library, while `windows` keeps
    /// pointers into it for the next call.
    fn alone() -> MutexGuard<'static, ()> {
        static ALONE: Mutex<()> = Mutex::new(());
        static COM: Once = Once::new();
        COM.call_once(|| {
            // On a failure the first use of a voice fails too, and says so.
            let _ = unsafe { CoIncrementMTAUsage() };
        });
        ALONE
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    enum Engine {
        OneCore(VoiceInformation),
        Sapi(ISpObjectToken),
    }

    fn failed(error: windows::core::Error) -> String {
        let label = "Windows";
        format!("Local speech failed ({label}): {}", error.message())
    }

    pub fn installed() -> Result<Vec<SystemVoice>, String> {
        let _alone = alone();
        let mut voices: Vec<SystemVoice> = vec![];
        for (voice, _) in all()? {
            // Windows installs some of its voices twice, once for each engine.
            let known = |other: &SystemVoice| {
                plain_name(&other.name) == plain_name(&voice.name)
                    && other.language == voice.language
            };
            if !voices.iter().any(known) {
                voices.push(voice);
            }
        }
        Ok(voices)
    }

    /// The voices of both engines, the newer one first. One of them may be
    /// missing: some editions of Windows have no media features.
    fn all() -> Result<Vec<(SystemVoice, Engine)>, String> {
        match (one_core(), sapi()) {
            (Err(_), Err(_)) => Err(NO_VOICES.into()),
            (first, second) => Ok(first
                .into_iter()
                .flatten()
                .chain(second.into_iter().flatten())
                .collect()),
        }
    }

    fn one_core() -> windows::core::Result<Vec<(SystemVoice, Engine)>> {
        let mut voices = vec![];
        for voice in SpeechSynthesizer::AllVoices()? {
            let described = SystemVoice {
                id: voice.Id()?.to_string(),
                name: voice.DisplayName()?.to_string(),
                language: voice.Language()?.to_string(),
            };
            voices.push((described, Engine::OneCore(voice)));
        }
        Ok(voices)
    }

    fn sapi() -> windows::core::Result<Vec<(SystemVoice, Engine)>> {
        let mut voices = vec![];
        unsafe {
            let category: ISpObjectTokenCategory =
                CoCreateInstance(&SpObjectTokenCategory, None, CLSCTX_ALL)?;
            category.SetId(SPCAT_VOICES, false)?;
            let tokens = category.EnumTokens(PCWSTR::null(), PCWSTR::null())?;
            let mut count = 0;
            tokens.GetCount(&mut count)?;
            for at in 0..count {
                let token = tokens.Item(at)?;
                // A broken entry of the registry hides one voice, not all.
                if let Ok(voice) = describe(&token) {
                    voices.push((voice, Engine::Sapi(token)));
                }
            }
        }
        Ok(voices)
    }

    unsafe fn describe(token: &ISpObjectToken) -> windows::core::Result<SystemVoice> {
        let id = owned(token.GetId()?);
        let attributes = token.OpenKey(w!("Attributes"))?;
        let name = attributes
            .GetStringValue(w!("Name"))
            .or_else(|_| token.GetStringValue(PCWSTR::null()))
            .map(|name| owned(name))?;
        let language = attributes.GetStringValue(w!("Language"));
        let language = language.map(|codes| owned(codes)).unwrap_or_default();
        Ok(SystemVoice {
            id,
            name,
            language: language_tag(&language),
        })
    }

    /// Copies a string that COM gave, and frees it.
    unsafe fn owned(text: PWSTR) -> String {
        let copy = text.to_string().unwrap_or_default();
        CoTaskMemFree(Some(text.0 as *const _));
        copy
    }

    /// "fr-FR" for "40C", or for "40C;C" when there are several.
    fn language_tag(codes: &str) -> String {
        let code = codes.split(';').next().unwrap_or_default().trim();
        let Ok(code) = u32::from_str_radix(code, 16) else {
            return String::new();
        };
        let mut name = [0u16; 85];
        let length = unsafe { LCIDToLocaleName(code, Some(&mut name), 0) };
        // The length counts the null at the end.
        String::from_utf16_lossy(&name[..(length.max(1) - 1) as usize])
    }

    /// `None` for the voice Windows prefers.
    pub struct Voice(Option<Engine>);

    impl Voice {
        pub fn open(id: &str) -> Result<Self, String> {
            let _alone = alone();
            if id.is_empty() {
                return Ok(Self(None));
            }
            let (voices, mut engines): (Vec<_>, Vec<_>) = all()?.into_iter().unzip();
            Ok(Self(Some(engines.swap_remove(find(&voices, id)?))))
        }

        pub fn speak(&self, text: &str, speed: f64, _folder: &Path) -> Result<Sound, String> {
            let _alone = alone();
            match &self.0 {
                None => speak_one_core(None, text, speed),
                Some(Engine::OneCore(voice)) => speak_one_core(Some(voice), text, speed),
                Some(Engine::Sapi(token)) => speak_sapi(token, text, speed).map_err(failed),
            }
        }
    }

    impl Drop for Voice {
        fn drop(&mut self) {
            let _alone = alone();
            self.0 = None;
        }
    }

    fn speak_one_core(
        voice: Option<&VoiceInformation>,
        text: &str,
        speed: f64,
    ) -> Result<Sound, String> {
        let start = || -> windows::core::Result<_> {
            let synthesizer = SpeechSynthesizer::new()?;
            if let Some(voice) = voice {
                synthesizer.SetVoice(voice)?;
            }
            let options = synthesizer.Options()?;
            options.SetSpeakingRate(speed)?;
            // The reader makes its own pauses. An older Windows has no choice.
            let _ = options.SetAppendedSilence(SpeechAppendedSilence::Min);
            let operation = synthesizer.SynthesizeTextToStreamAsync(&HSTRING::from(text))?;
            Ok((synthesizer, operation))
        };
        let (_synthesizer, operation) = start().map_err(failed)?;
        let (sender, receiver) = mpsc::channel();
        let waiting = operation.clone();
        let thread = std::thread::spawn(move || sender.send(waiting.join()));
        let Ok(stream) = receiver.recv_timeout(LONGEST_WAIT) else {
            let _ = operation.Cancel();
            let label = "Windows";
            return Err(format!("Local speech timed out ({label})."));
        };
        // It lets go of the operation before the next voice may start.
        let _ = thread.join();
        let stream = stream.map_err(failed)?;
        let file = read(&stream).map_err(failed)?;
        read_wav(&file).ok_or_else(|| EMPTY.into())
    }

    fn read(stream: &SpeechSynthesisStream) -> windows::core::Result<Vec<u8>> {
        let size = u32::try_from(stream.Size()?).unwrap_or(u32::MAX);
        let reader = DataReader::CreateDataReader(&stream.GetInputStreamAt(0)?)?;
        let loaded = reader.LoadAsync(size)?.join()?;
        let mut file = vec![0u8; loaded as usize];
        reader.ReadBytes(&mut file)?;
        Ok(file)
    }

    /// The pace of SAPI goes from -10 to 10, in steps of its own.
    pub fn sapi_rate(speed: f64) -> i32 {
        ((speed - 1.0) * 5.0).round().clamp(-10.0, 10.0) as i32
    }

    fn speak_sapi(token: &ISpObjectToken, text: &str, speed: f64) -> windows::core::Result<Sound> {
        const RATE: u32 = 22_050;
        let format = WAVEFORMATEX {
            wFormatTag: 1,
            nChannels: 1,
            nSamplesPerSec: RATE,
            nAvgBytesPerSec: RATE * 2,
            nBlockAlign: 2,
            wBitsPerSample: 16,
            cbSize: 0,
        };
        let mut bytes = vec![];
        unsafe {
            let voice: ISpVoice = CoCreateInstance(&SpVoice, None, CLSCTX_ALL)?;
            voice.SetVoice(token)?;
            voice.SetRate(sapi_rate(speed))?;
            let memory = SHCreateMemStream(None).ok_or_else(windows::core::Error::from_thread)?;
            let output: ISpStream = CoCreateInstance(&SpStream, None, CLSCTX_ALL)?;
            output.SetBaseStream(&memory, &WAVE_FORMAT, &format)?;
            voice.SetOutput(&output.cast::<windows::core::IUnknown>()?, false)?;
            voice.Speak(&HSTRING::from(text), SPF_IS_NOT_XML.0 as u32, None)?;
            memory.Seek(0, STREAM_SEEK_SET, None)?;
            let mut buffer = vec![0u8; 1 << 16];
            loop {
                let mut count = 0;
                let size = buffer.len() as u32;
                memory
                    .Read(buffer.as_mut_ptr().cast(), size, Some(&mut count))
                    .ok()?;
                if count == 0 {
                    break;
                }
                bytes.extend_from_slice(&buffer[..count as usize]);
            }
        }
        let samples = bytes.as_chunks().0.iter();
        let samples = samples.map(|sample| i16::from_le_bytes(*sample)).collect();
        Ok(Sound {
            rate: RATE,
            samples,
        })
    }
}

/// The programs of macOS and Linux.
#[cfg(any(target_os = "macos", target_os = "linux", test))]
mod programs {
    use super::*;
    use std::{
        io::{Read, Write},
        process::{Command, Stdio},
        time::Instant,
    };

    /// No sound a voice gives for the longest text comes near this.
    const LONGEST_OUTPUT: u64 = 256 * 1024 * 1024;

    pub fn words_per_minute(speed: f64) -> u32 {
        (speed * 175.0).round().clamp(80.0, 450.0) as u32
    }

    /// The name these programs know the voice `id` by, if it is installed:
    /// they say nothing of a voice that is not, and use another one.
    pub fn name_of(id: &str, voices: &[SystemVoice]) -> Result<Option<String>, String> {
        if id.is_empty() {
            return Ok(None);
        }
        Ok(Some(voices[find(voices, id)?].id.clone()))
    }

    /// Runs `command` with `input` and returns what it writes.
    pub fn run(mut command: Command, input: &str, label: &str) -> Result<Vec<u8>, String> {
        command
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        let mut child = command
            .spawn()
            .map_err(|e| format!("Local speech failed to start ({label}): {e}"))?;
        let (stdin, stdout) = (child.stdin.take(), child.stdout.take());
        std::thread::scope(|scope| {
            scope.spawn(move || {
                // Closing the pipe tells the program that the text is over.
                stdin.map(|mut stdin| stdin.write_all(input.as_bytes()))
            });
            let output = scope.spawn(move || {
                let mut output = vec![];
                if let Some(stdout) = stdout {
                    let _ = stdout.take(LONGEST_OUTPUT).read_to_end(&mut output);
                }
                output
            });
            let deadline = Instant::now() + LONGEST_WAIT;
            let status = loop {
                match child.try_wait() {
                    Ok(Some(status)) => break status,
                    Ok(None) if Instant::now() < deadline => {
                        std::thread::sleep(Duration::from_millis(5));
                    }
                    ended => {
                        let _ = child.kill();
                        let _ = child.wait();
                        return Err(match ended {
                            Err(e) => format!("Local speech failed ({label}): {e}"),
                            Ok(_) => format!("Local speech timed out ({label})."),
                        });
                    }
                }
            };
            let output = output.join().unwrap_or_default();
            // What the program says of its failure may quote the text.
            if status.success() {
                Ok(output)
            } else {
                Err(format!("Local speech failed ({label})."))
            }
        })
    }

    #[cfg(any(target_os = "macos", test))]
    pub fn parse_say(list: &str) -> Vec<SystemVoice> {
        let voice = |line: &str| {
            let (name, language) = line
                .split('#')
                .next()?
                .trim()
                .rsplit_once(char::is_whitespace)?;
            let name = name.trim();
            (!name.is_empty()).then(|| SystemVoice {
                id: name.into(),
                name: name.into(),
                language: language.replace('_', "-"),
            })
        };
        list.lines().filter_map(voice).collect()
    }

    #[cfg(any(target_os = "linux", test))]
    pub fn parse_espeak(list: &str) -> Vec<SystemVoice> {
        let voice = |line: &str| {
            let mut columns = line.split_whitespace();
            let language = columns.nth(1)?;
            let name = columns.nth(1)?;
            Some(SystemVoice {
                id: language.into(),
                name: name.replace(['_', '-'], " "),
                language: language.into(),
            })
        };
        list.lines().skip(1).filter_map(voice).collect()
    }
}

#[cfg(target_os = "macos")]
mod platform {
    use super::{programs::*, *};
    use std::{
        path::PathBuf,
        process::Command,
        sync::atomic::{AtomicU64, Ordering},
    };

    const SAY: &str = "/usr/bin/say";

    pub fn installed() -> Result<Vec<SystemVoice>, String> {
        let mut command = Command::new(SAY);
        command.args(["-v", "?"]);
        let voices = parse_say(&String::from_utf8_lossy(&run(command, "", "say")?));
        if voices.is_empty() {
            return Err(NO_VOICES.into());
        }
        Ok(voices)
    }

    /// `say` only writes a sound to a file.
    struct SoundFile(PathBuf);

    impl Drop for SoundFile {
        fn drop(&mut self) {
            let _ = std::fs::remove_file(&self.0);
        }
    }

    /// The name of the voice; `None` for the one macOS prefers.
    pub struct Voice(Option<String>);

    impl Voice {
        pub fn open(id: &str) -> Result<Self, String> {
            name_of(id, &installed()?).map(Self)
        }

        pub fn speak(&self, text: &str, speed: f64, folder: &Path) -> Result<Sound, String> {
            static COUNTER: AtomicU64 = AtomicU64::new(0);
            crate::local_history::create_private_dir(folder).map_err(|e| e.to_string())?;
            let counter = COUNTER.fetch_add(1, Ordering::Relaxed);
            let name = format!("local-speech-{}-{counter}.wav", std::process::id());
            let file = SoundFile(folder.join(name));
            crate::local_history::create_private_file(&file.0).map_err(|e| e.to_string())?;
            let mut command = Command::new(SAY);
            if let Some(name) = &self.0 {
                command.arg("-v").arg(name);
            }
            command
                .arg("-r")
                .arg(words_per_minute(speed).to_string())
                .args(["-f", "-", "--file-format=WAVE", "--data-format=LEI16@22050"])
                .arg("-o")
                .arg(&file.0);
            run(command, text, "say")?;
            let bytes =
                std::fs::read(&file.0).map_err(|e| format!("Failed to read TTS output: {e}"))?;
            read_wav(&bytes).ok_or_else(|| EMPTY.into())
        }
    }
}

#[cfg(target_os = "linux")]
mod platform {
    use super::{programs::*, *};
    use std::process::{Command, Stdio};

    fn espeak() -> Result<&'static str, String> {
        ["espeak-ng", "espeak"]
            .into_iter()
            .find(|&program| {
                Command::new(program)
                    .arg("--version")
                    .stdin(Stdio::null())
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .status()
                    .is_ok_and(|status| status.success())
            })
            .ok_or_else(|| "Local system speech on Linux requires espeak-ng.".into())
    }

    pub fn installed() -> Result<Vec<SystemVoice>, String> {
        let program = espeak()?;
        let mut command = Command::new(program);
        command.arg("--voices");
        let voices = parse_espeak(&String::from_utf8_lossy(&run(command, "", program)?));
        if voices.is_empty() {
            return Err(NO_VOICES.into());
        }
        Ok(voices)
    }

    pub struct Voice {
        program: &'static str,
        /// `None` for the voice of the program.
        name: Option<String>,
    }

    impl Voice {
        pub fn open(id: &str) -> Result<Self, String> {
            Ok(Self {
                program: espeak()?,
                name: name_of(id, &installed()?)?,
            })
        }

        pub fn speak(&self, text: &str, speed: f64, _folder: &Path) -> Result<Sound, String> {
            let mut command = Command::new(self.program);
            if let Some(name) = &self.name {
                command.arg("-v").arg(name);
            }
            command
                .arg("-s")
                .arg(words_per_minute(speed).to_string())
                .args(["--stdin", "--stdout"]);
            read_wav(&run(command, text, self.program)?).ok_or_else(|| EMPTY.into())
        }
    }
}

#[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
mod platform {
    use super::*;

    pub fn installed() -> Result<Vec<SystemVoice>, String> {
        Ok(vec![])
    }

    pub enum Voice {}

    impl Voice {
        pub fn open(_: &str) -> Result<Self, String> {
            Err("Local system speech is unavailable on this platform.".into())
        }

        pub fn speak(&self, _: &str, _: f64, _: &Path) -> Result<Sound, String> {
            match *self {}
        }
    }
}

/// The voices of this computer that a test can speak with. There may be none:
/// the test then leaves out what it needs them for, and the reason is printed.
#[cfg(all(test, target_os = "windows"))]
pub fn voices_for_a_test() -> Vec<SystemVoice> {
    let mut voices = installed().unwrap_or_default();
    if voices.is_empty() {
        println!("skipped: this computer has no voice");
    }
    voices.retain(|voice| speaks_here(&voice.id));
    voices
}

/// Whether a test can speak with the voice `id`. A server may list a voice
/// without what it takes to speak; on the computer of a person that is a fault.
#[cfg(all(test, target_os = "windows"))]
fn speaks_here(id: &str) -> bool {
    let open = Voice::open(id);
    let Err(error) = open.and_then(|open| open.speak("Hello.", 1.0, Path::new("unused"))) else {
        return true;
    };
    println!("skipped: {id} cannot speak here: {error}");
    let is_missing = [NOT_INSTALLED, NO_VOICES].contains(&error.as_str());
    assert!(is_missing || std::env::var_os("CI").is_some());
    false
}

#[cfg(test)]
mod tests {
    use super::{programs::*, *};

    fn voice(id: &str, name: &str, language: &str) -> SystemVoice {
        SystemVoice {
            id: id.into(),
            name: name.into(),
            language: language.into(),
        }
    }

    #[test]
    fn a_wav_file_is_read_as_it_was_written() {
        let samples = vec![0, 1, -1, i16::MAX, i16::MIN];
        let file = wav(22_050, &samples);
        assert_eq!(file.len(), 44 + 10);
        let sound = Sound {
            rate: 22_050,
            samples,
        };
        assert_eq!(read_wav(&file), Some(sound));
        let reader = hound::WavReader::new(&file[..]).unwrap();
        assert_eq!(reader.spec().sample_rate, 22_050);
        assert_eq!(reader.len(), 5);
    }

    #[test]
    fn a_wav_file_from_a_pipe_or_with_more_in_it_is_read() {
        // espeak-ng writes a size that means "unknown".
        let mut piped = wav(22_050, &[5, 6]);
        piped[40..44].copy_from_slice(&0x7fff_f000u32.to_le_bytes());
        assert_eq!(read_wav(&piped).unwrap().samples, [5, 6]);

        // Another chunk before the sound, of an odd size.
        let plain = wav(16_000, &[7, 8]);
        let mut longer = plain[..36].to_vec();
        longer.extend(b"LIST\x03\0\0\0abc\0");
        longer.extend(&plain[36..]);
        assert_eq!(read_wav(&longer).unwrap().samples, [7, 8]);

        // Two channels: the first one.
        let mut stereo = wav(16_000, &[1, 2, 3, 4]);
        stereo[22] = 2;
        assert_eq!(read_wav(&stereo).unwrap().samples, [1, 3]);

        for broken in [&b""[..], b"RIFF", &plain[..40], &[0; 100]] {
            assert_eq!(read_wav(broken), None);
        }
    }

    #[test]
    fn a_voice_is_found_by_its_id_then_by_its_old_name() {
        let voices = [
            voice("one", "Microsoft Hortense", "fr-FR"),
            voice("two", "Microsoft Zira Desktop", "en-US"),
        ];
        assert_eq!(find(&voices, "two"), Ok(1));
        // What the page kept from an earlier version.
        assert_eq!(find(&voices, "Microsoft Hortense Desktop"), Ok(0));
        assert_eq!(find(&voices, "Microsoft Zira"), Ok(1));
        assert_eq!(
            find(&voices, "Microsoft Paul"),
            Err(NOT_INSTALLED.to_string())
        );
    }

    #[test]
    fn the_lists_of_other_systems_are_read() {
        let say = "Thomas              fr_FR    # Bonjour, je m'appelle Thomas.\nBad News            en_US    # Hello!\n\n# nothing\nAlone";
        assert_eq!(
            parse_say(say),
            [
                voice("Thomas", "Thomas", "fr-FR"),
                voice("Bad News", "Bad News", "en-US"),
            ]
        );
        let espeak = "Pty Language Age/Gender VoiceName          File                 Other Languages\n 5  fr-fr           --/M      French_(France)    roa/fr               \n 5  en-us           --/M      English_(America)  gmw/en-US\n broken";
        assert_eq!(
            parse_espeak(espeak),
            [
                voice("fr-fr", "French (France)", "fr-fr"),
                voice("en-us", "English (America)", "en-us"),
            ]
        );
    }

    #[test]
    fn the_pace_is_told_in_the_unit_of_each_program() {
        assert_eq!(words_per_minute(1.0), 175);
        assert_eq!(words_per_minute(1.5), 263);
        assert_eq!(words_per_minute(0.5), 88);
        #[cfg(target_os = "windows")]
        for (speed, rate) in [(0.5, -3), (1.0, 0), (1.5, 3), (2.0, 5)] {
            assert_eq!(platform::sapi_rate(speed), rate);
        }
    }

    #[test]
    fn a_program_is_never_asked_for_a_voice_that_left() {
        let voices = [voice("Thomas", "Thomas", "fr-FR")];
        assert_eq!(name_of("Thomas", &voices), Ok(Some("Thomas".into())));
        assert_eq!(name_of("", &voices), Ok(None));
        assert_eq!(name_of("Amélie", &voices), Err(NOT_INSTALLED.into()));
    }

    #[test]
    fn a_program_gets_its_text_and_its_failure_is_told() {
        use std::process::Command;
        let missing = run(Command::new("sonolect-no-such-program"), "", "none").unwrap_err();
        assert!(missing.starts_with("Local speech failed to start (none): "));
        let (echo, fail) = if cfg!(windows) {
            (["findstr", "/C:text", "/I"], ["cmd", "/C", "exit 3"])
        } else {
            (["sh", "-c", "cat"], ["sh", "-c", "exit 3"])
        };
        let command = |words: [&str; 3]| {
            let mut command = Command::new(words[0]);
            command.args(&words[1..]);
            command
        };
        let output = run(command(echo), "a text with x\n", "echo").unwrap();
        assert!(String::from_utf8_lossy(&output).contains("a text with x"));
        assert_eq!(
            run(command(fail), "secret", "fail"),
            Err("Local speech failed (fail).".into())
        );
    }

    #[cfg(target_os = "windows")]
    fn say(id: &str, text: &str, speed: f64) -> Result<Sound, String> {
        Voice::open(id)?.speak(text, speed, Path::new("unused"))
    }

    /// Every voice of this computer, one after the other.
    #[cfg(target_os = "windows")]
    #[test]
    fn the_voices_of_windows_speak_in_this_process() {
        let voices = voices_for_a_test();
        for voice in &voices {
            println!("{} | {} | {}", voice.id, voice.name, voice.language);
            let start = std::time::Instant::now();
            let open = Voice::open(&voice.id).unwrap();
            println!("  open in {:?}", start.elapsed());
            let start = std::time::Instant::now();
            let text = "Bonjour, one two three.";
            let sound = open.speak(text, 1.0, Path::new("unused")).unwrap();
            let seconds = sound.samples.len() as f64 / f64::from(sound.rate);
            println!("  {seconds:.2} s of sound in {:?}", start.elapsed());
            assert!((0.5..15.0).contains(&seconds), "{seconds}");
            assert!(sound.samples.iter().any(|sample| sample.abs() > 500));
            let fast = open.speak(text, 2.0, Path::new("unused")).unwrap();
            assert!(fast.samples.len() < sound.samples.len());
        }
        let ids: std::collections::HashSet<_> = voices.iter().map(|voice| &voice.id).collect();
        assert_eq!(ids.len(), voices.len());
        if !voices.is_empty() {
            assert_eq!(
                say("Microsoft Nobody", "Bonjour", 1.0),
                Err(NOT_INSTALLED.into())
            );
        }
    }

    /// The page and the reader call at the same time, from threads that may
    /// be gone at the next call. This once brought the whole process down.
    #[cfg(target_os = "windows")]
    #[test]
    fn a_voice_speaks_on_threads_that_come_and_go() {
        let Some(voice) = voices_for_a_test().into_iter().next() else {
            return;
        };
        for _ in 0..8 {
            let threads = [&voice; 3].map(|voice| {
                let id = voice.id.clone();
                std::thread::spawn(move || {
                    installed()?;
                    say(&id, "Bonjour.", 1.0).map(|_| ())
                })
            });
            for thread in threads {
                assert_eq!(thread.join().unwrap(), Ok(()));
            }
        }
    }

    /// The older engine alone: its voices are hidden behind the newer ones.
    #[cfg(target_os = "windows")]
    #[test]
    fn the_older_voices_of_windows_still_speak() {
        let id =
            r"HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Speech\Voices\Tokens\TTS_MS_EN-US_ZIRA_11.0";
        // Not every Windows has this voice.
        if !speaks_here(id) {
            return;
        }
        let sound = say(id, "Hello, one two three.", 1.0).unwrap();
        assert_eq!(sound.rate, 22_050);
        assert!(sound.samples.len() > 10_000);
        assert!(sound.samples.iter().any(|sample| sample.abs() > 500));
    }
}
