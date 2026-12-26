//! The natural voices: Pocket TTS, a small speech model by Kyutai that runs
//! on the processor. The user downloads them; nothing is said over the
//! network.
//!
//! Each language has one model (weights and tokenizer), shared by its voices.
//! A voice is the state in which that model is left after it listened to a
//! few seconds of somebody: what follows is said in the same way. Kyutai
//! publishes these states ready made, one for each model.
//!
//! The `ptts` crate has a simpler way in, `Synth`, which does not take these
//! files: it refuses weights that hold a tensor it does not know, and wants a
//! voice as a recording. So the model is driven step by step here, as
//! Kyutai's own program does. One step gives a frame of 80 ms; another thread
//! turns the frames into sound meanwhile.
//!
//! The code of Pocket TTS is under the MIT licence, its weights under
//! CC BY 4.0. The voices are CC0, but for Alba (CC BY 4.0, Alba MacKenna).
use super::{
    model_download::{FileHash, PinnedFile},
    reader_voices::Failure,
    spoken_text::{self, Language},
};
use ptts::{
    flow_lm::{FlowLMState, NormalRng, StepInput},
    transformer::{LayerAttentionState, StreamingMHAState, StreamingTransformerState},
    tts_model::{TTSConfig, TTSModel, TTSState},
};
use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    sync::{mpsc, Once},
};
use xn::{CpuDevice, Tensor, Unquantized};

type Numbers = Unquantized<f32, CpuDevice>;
type State = StreamingTransformerState<f32, CpuDevice>;

/// What the model speaks at.
pub const RATE: u32 = 24_000;

/// How the published models are built. Kyutai describes it in `french.yaml`
/// and `english.yaml`, alike for both; the crate reads this form. Where the
/// original looks back 250 positions, itself included, the crate counts 249
/// before it.
const CONFIG: &str = r#"{
  "flow_lm": {
    "d_model": 1024, "num_heads": 16, "num_layers": 6, "dim_feedforward": 4096,
    "max_period": 10000.0, "n_bins": 4000, "lut_dim": 1024,
    "flow_dim": 512, "flow_depth": 6, "ldim": 32
  },
  "mimi": {
    "channels": 1, "sample_rate": 24000, "frame_rate": 12.5, "dimension": 512,
    "quantizer_dimension": 32, "quantizer_output_dimension": 512,
    "n_filters": 64, "n_residual_layers": 1, "ratios": [6, 5, 4],
    "kernel_size": 7, "last_kernel_size": 3, "residual_kernel_size": 3,
    "dilation_base": 2, "compress": 2,
    "transformer_d_model": 512, "transformer_num_heads": 8,
    "transformer_num_layers": 2, "transformer_layer_scale": 0.01,
    "transformer_context": 249, "transformer_max_period": 10000.0,
    "transformer_dim_feedforward": 2048, "downsample_channel_wise": false,
    "inner_dim": 32
  },
  "lsd_decode_steps": 1,
  "eos_threshold": -4.0,
  "model_id": null,
  "audio_prompt_min_duration": 10.0,
  "audio_prompt_max_duration": 10.0,
  "cfg_null_audio_empty": false,
  "speaker_mimi": null,
  "conditioners": [],
  "fuser": null,
  "voices": []
}"#;
/// Of the transformer above, for the states of the voices.
const LAYERS: usize = 6;
const HEADS: usize = 16;
const HEAD_SIZE: usize = 64;

/// What Kyutai's program uses: how much the model may vary, and the tokens it
/// learned to say in one go.
const TEMPERATURE: f32 = 0.3;
const MOST_TOKENS: usize = 50;
/// The model may announce the end too early, before it said anything.
const FIRST_FRAMES: usize = 6;

const NOT_INSTALLED: &str = "This voice is not installed. Download it first.";
const DAMAGED: &str =
    "This voice could not be loaded. Remove the downloaded voices and download them again.";

const REPOSITORY: &str = "https://huggingface.co/kyutai/pocket-tts-without-voice-cloning/resolve";
const STATES_REVISION: &str = "0fc18535ef60b43603130f82832a2b6dbbe6b04b";

/// Somebody who lent their voice.
#[derive(Debug, PartialEq)]
struct Speaker {
    key: &'static str,
    name: &'static str,
    /// The size of the state, the same in both languages, and its SHA-256.
    size: u64,
    french: &'static str,
    english: &'static str,
}

/// Only voices whose licence is clear. "cosette" and "jean" come from
/// recordings that must not be used in a product. From the voice made for
/// French to those of English speakers.
const SPEAKERS: [Speaker; 9] = [
    Speaker {
        key: "estelle",
        name: "Estelle",
        size: 7_571_256,
        french: "d9efd55657f74ba9483caec23f9fd1d155e121b058feef86af3760d54ea8aa15",
        english: "20c008682e0ffff57fc642fa8c61f711b1789bd0f42c50d0d0c5e55ae09fbc67",
    },
    Speaker {
        key: "marius",
        name: "Marius",
        size: 6_244_152,
        french: "f2b741148f2bc01f617e0aedfc5767f477b150b36f98490fa49f8ed0a39556fd",
        english: "05621a1fa88bfe110063dd6fd206d0262891e374a36a04edc309317e961f14c9",
    },
    Speaker {
        key: "javert",
        name: "Javert",
        size: 6_145_848,
        french: "de53da3263a749289bfed884faab4aba87541133828af506412f88becd3adbc1",
        english: "2bfe465c053195e9650cbdee889de3c941971ced3f2c69f71ad3e91cde202948",
    },
    Speaker {
        key: "juergen",
        name: "Jürgen",
        size: 6_096_696,
        french: "e511d635b210ca69ca8be39bce6e6dc0f269d6fb1eca7b5c2ccb2e2fd6fde1c8",
        english: "9ef4461c8ba702d1928ae5e75272035a7117efccf6c9fa2378b1da92b252f78f",
    },
    Speaker {
        key: "bill_boerst",
        name: "Bill Boerst",
        size: 6_539_064,
        french: "acf6b6911e12f9e46b35971cdefb5d2a63b9308834a06477b2cc22ec4003ee61",
        english: "a4510681c5ca6ac978b9fee83fc8a0d6569f7627b380caab0c5d23c53e4c0607",
    },
    Speaker {
        key: "peter_yearsley",
        name: "Peter Yearsley",
        size: 3_639_088,
        french: "ecd54a21b65e9d94964756421b0b2d2742be3075409aeb52806da2ea15b90880",
        english: "f0eb3f23bb8e2ce5203a27ee4369ebeba07eda564cecebd84ccbdb4d9507cbca",
    },
    Speaker {
        key: "stuart_bell",
        name: "Stuart Bell",
        size: 5_064_504,
        french: "7d5442a128569a5e81e20e1e43866a7773b989438ee2e0f7e2f0a7904672944d",
        english: "5f1131db588c711127179a65f9eaaeb23b1ff0f5d460352e066c447858abdeb8",
    },
    Speaker {
        key: "caro_davy",
        name: "Caro Davy",
        size: 5_064_504,
        french: "40db2cb5e47bb98f151d7a3591ae269fd437682c08e4762a231009ac516bb66d",
        english: "90309a130521328aa79f33b5ccc6008ba26163f621967455c0ed5c7b9e2854fd",
    },
    Speaker {
        key: "alba",
        name: "Alba",
        size: 6_244_152,
        french: "4c80b1438668290542068bbc9515abd2c267f4cc86764c6633fcde395d1b2681",
        english: "5850f417028fb2bf6de31e5e395e56ee7a21ac0e52ef31aebd4a6a2847d72e9c",
    },
];

const LANGUAGES: [Language; 2] = [Language::French, Language::English];

/// The folder of a language, here and in the repository.
fn names_of(language: Language) -> (&'static str, &'static str) {
    match language {
        Language::French => ("fr", "french"),
        Language::English => ("en", "english"),
    }
}

/// One speaker in one language.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Voice {
    language: Language,
    speaker: &'static Speaker,
}

/// Every voice, those made for a language first.
pub fn voices() -> Vec<Voice> {
    let of = |language: Language| {
        let voice = move |speaker| Voice { language, speaker };
        let mut voices: Vec<_> = SPEAKERS.iter().map(voice).collect();
        if language == Language::English {
            voices.reverse();
        }
        voices
    };
    LANGUAGES.into_iter().flat_map(of).collect()
}

impl Voice {
    /// The voice of an id such as "fr:estelle".
    pub fn parse(id: &str) -> Option<Self> {
        voices().into_iter().find(|voice| voice.id() == id)
    }

    pub fn id(&self) -> String {
        format!("{}:{}", self.tag(), self.speaker.key)
    }

    pub fn name(&self) -> &'static str {
        self.speaker.name
    }

    pub fn tag(&self) -> &'static str {
        names_of(self.language).0
    }

    /// What this voice needs and where it is kept, the smallest files first:
    /// a full disk or a lost network shows before the long download.
    pub fn files(&self, folder: &Path) -> [(PathBuf, PinnedFile); 3] {
        let [tokenizer, weights] = model_files(self.language, folder);
        [tokenizer, self.state_file(folder), weights]
    }

    fn state_file(&self, folder: &Path) -> (PathBuf, PinnedFile) {
        let Speaker { key, size, .. } = *self.speaker;
        let (tag, name) = names_of(self.language);
        let hash = match self.language {
            Language::French => self.speaker.french,
            Language::English => self.speaker.english,
        };
        let file = PinnedFile {
            url: format!(
                "{REPOSITORY}/{STATES_REVISION}/languages/{name}/embeddings/{key}.safetensors"
            ),
            size,
            hash: FileHash::Sha256(hash),
        };
        (folder.join(tag).join(format!("{key}.safetensors")), file)
    }

    /// The files that are not there yet.
    pub fn missing(&self, folder: &Path) -> Vec<(PathBuf, PinnedFile)> {
        let is_missing = |(path, file): &(PathBuf, PinnedFile)| !is_there(path, file);
        self.files(folder).into_iter().filter(is_missing).collect()
    }
}

/// A file only gets its name once it is whole and checked, so its size is
/// enough to tell that it is there.
fn is_there(path: &Path, file: &PinnedFile) -> bool {
    fs::metadata(path).is_ok_and(|found| found.is_file() && found.len() == file.size)
}

/// The tokenizer and the weights of a language.
fn model_files(language: Language, folder: &Path) -> [(PathBuf, PinnedFile); 2] {
    let (tokenizer, tokenizer_size, tokenizer_hash, weights, weights_hash) = match language {
        Language::French => (
            "8843db76457a91db32077edf8dfcd1c0e3e755fd",
            246_403,
            "1b1771e8304a781fef547c86026ad2528cd9ba30",
            "1e08e6a23401048648a9fdcfde2f89348215c2a7",
            "56366cfed6c25bfcd3bf4c61e66e06efaf52e78a5d06e1dcade1c588495bc699",
        ),
        Language::English => (
            "00eac05ed3d16bdc3f6b5d598874019c34a89214",
            245_020,
            "fe3e7fe6185e4a3bc218fa8f5ed993ecb098201c",
            "a7056f505a4a8ca72d8b5fb1440071d6f1a35739",
            "4c56cbd171c63e8a26ea61f5d48b8a0cd8f3c51f4652c0ab9a19bfcced8c931d",
        ),
    };
    let (tag, name) = names_of(language);
    let file = |revision: &str, file: &str, size: u64, hash: FileHash| {
        let url = format!("{REPOSITORY}/{revision}/languages/{name}/{file}");
        (folder.join(tag).join(file), PinnedFile { url, size, hash })
    };
    [
        // Hugging Face publishes no SHA-256 for a file this small.
        file(
            tokenizer,
            "tokenizer.json",
            tokenizer_size,
            FileHash::GitBlob(tokenizer_hash),
        ),
        file(
            weights,
            "model.safetensors",
            219_029_196,
            FileHash::Sha256(weights_hash),
        ),
    ]
}

/// Threads for the model: enough for a voice faster than speech, never more
/// than half of the processor. The rest is for the page, the player and
/// whatever else the computer does.
fn start_threads() {
    static STARTED: Once = Once::new();
    STARTED.call_once(|| {
        let all = std::thread::available_parallelism().map_or(1, |count| count.get());
        let config = xn::threadpool::PoolConfig {
            workers: (all / 2).clamp(1, 4) - 1,
            spin_budget: None,
        };
        // By default the threads keep the weights a second time, in another
        // order, and still have them once the model is gone: 256 MB for a
        // gain of a few percent.
        xn_gemm::packed_cache::set_budget_mb(0);
        xn::threadpool::start_pool_with(config, |work| {
            // Without the thread the work would never be done, so a failure
            // here is as final as one of `std::thread::spawn`.
            std::thread::Builder::new()
                .name("reader-voice".into())
                .spawn(work)
                .expect("a thread for the voice");
        });
    });
}

/// The model of a language, with one of its voices.
pub struct NaturalVoice {
    voice: Voice,
    model: TTSModel<Numbers>,
    /// The voice, never changed: each sentence starts from a copy.
    state: State,
}

fn damaged(detail: impl std::fmt::Display) -> String {
    format!("{DAMAGED} ({detail})")
}

impl NaturalVoice {
    pub fn load(voice: Voice, folder: &Path) -> Result<Self, String> {
        if !voice.missing(folder).is_empty() {
            return Err(NOT_INSTALLED.into());
        }
        start_threads();
        let state = load_state(&voice, folder)?;
        let model = load_model(voice.language, folder)?;
        Ok(Self {
            voice,
            model,
            state,
        })
    }

    pub fn voice(&self) -> Voice {
        self.voice
    }

    /// Another speaker of the same language keeps the model.
    pub fn change(&mut self, voice: Voice, folder: &Path) -> Result<(), String> {
        if voice.language != self.voice.language {
            *self = Self::load(voice, folder)?;
        } else if voice != self.voice {
            if !voice.missing(folder).is_empty() {
                return Err(NOT_INSTALLED.into());
            }
            self.state = load_state(&voice, folder)?;
            self.voice = voice;
        }
        Ok(())
    }

    /// The sentence in words the model knows, in as many parts as it takes.
    pub fn prepare(&self, sentence: &str) -> Vec<String> {
        let text = spoken_text::speakable(sentence, self.voice.language);
        spoken_text::parts(&text, &|part| self.tokens(part).len() <= MOST_TOKENS)
    }

    fn tokens(&self, text: &str) -> Vec<u32> {
        let conditioner = &self.model.flow_lm.conditioner;
        conditioner.tokenize(text).unwrap_or_default()
    }

    /// Says `text`. The same `seed` always gives the same sound.
    pub fn say(
        &self,
        text: &str,
        seed: u64,
        stopped: &(dyn Fn() -> bool + Sync),
    ) -> Result<Vec<i16>, Failure> {
        match self.generate(text, seed, stopped) {
            Ok(_) if stopped() => Err(Failure::Cancelled),
            Ok((sound, true)) => Ok(sound.into_iter().map(to_sample).collect()),
            // It went on until it was stopped: babble, or words said twice.
            Ok((_, false)) => Err(Failure::Unusable),
            Err(error) => Err(Failure::Broken(format!(
                "The voice stopped working. Try again. ({error})"
            ))),
        }
    }

    /// The sound, and whether the model itself found the end of the text.
    fn generate(
        &self,
        text: &str,
        seed: u64,
        stopped: &(dyn Fn() -> bool + Sync),
    ) -> xn::Result<(Vec<f32>, bool)> {
        let tokens = self.tokens(text);
        if tokens.is_empty() {
            return Ok((vec![], true));
        }
        let most = most_frames(tokens.len());
        let room = filled(&self.state) + tokens.len() + most + 1;
        let mut state = TTSState {
            flow_lm_state: FlowLMState::new(self.state.with_seq_budget(room)?, None),
        };
        self.model.prompt_text_and_bos(&mut state, &tokens)?;
        std::thread::scope(|scope| {
            let (sender, receiver) = mpsc::channel();
            let decoder = scope.spawn(move || self.decode(receiver));
            let tail = frames_after_the_end(text);
            let ended = self.frames(&mut state, most, tail, seed, stopped, sender);
            let sound = decoder
                .join()
                .unwrap_or_else(|_| Err(xn::Error::msg("the decoder failed")))?;
            Ok((sound, ended?))
        })
    }

    /// Makes the frames one after the other, each from those before it.
    fn frames(
        &self,
        state: &mut TTSState<Numbers>,
        most: usize,
        tail: usize,
        seed: u64,
        stopped: &(dyn Fn() -> bool + Sync),
        decoder: mpsc::Sender<Tensor<f32, CpuDevice>>,
    ) -> xn::Result<bool> {
        let mut chance = NormalRng::new(TEMPERATURE, seed)?;
        let mut before: Option<Tensor<f32, CpuDevice>> = None;
        let mut end = None;
        for step in 0..most {
            if stopped() {
                break;
            }
            let input = match &before {
                None => StepInput::Bos { batch: 1 },
                Some(frame) => StepInput::Latent(frame),
            };
            let (frame, is_end) = self.model.generate_step(state, input, &mut chance)?;
            if is_end && step >= FIRST_FRAMES {
                end.get_or_insert(step);
            }
            if end.is_some_and(|end| step >= end + tail) {
                return Ok(true);
            }
            // The decoder only leaves early on an error, which it tells.
            if decoder.send(frame.clone()).is_err() {
                break;
            }
            before = Some(frame);
        }
        Ok(false)
    }

    /// Turns the frames into sound, as many at once as are waiting.
    fn decode(&self, frames: mpsc::Receiver<Tensor<f32, CpuDevice>>) -> xn::Result<Vec<f32>> {
        let mut state = self.model.init_mimi_state(1)?;
        let mut sound = vec![];
        while let Ok(first) = frames.recv() {
            let waiting: Vec<_> = std::iter::once(first).chain(frames.try_iter()).collect();
            let batch = Tensor::cat(&waiting.iter().collect::<Vec<_>>(), 1)?;
            sound.extend(self.model.decode_latent(&batch, &mut state)?.to_vec()?);
        }
        fade_in(&mut sound);
        Ok(sound)
    }
}

/// The decoder starts with a small step, heard as a click: the first 5 ms
/// rise from nothing.
fn fade_in(sound: &mut [f32]) {
    let length = RATE as usize / 200;
    for (at, sample) in sound.iter_mut().take(length).enumerate() {
        *sample *= at as f32 / length as f32;
    }
}

fn to_sample(value: f32) -> i16 {
    (value.clamp(-1.0, 1.0) * f32::from(i16::MAX)).round() as i16
}

/// The model speaks more than three tokens a second: past this it is lost.
fn most_frames(tokens: usize) -> usize {
    ptts::plan::frame_budget(tokens, 12.5)
}

/// Frames to keep once the end is announced, so that the last sound fades. A
/// few words need more: their end is announced early.
fn frames_after_the_end(text: &str) -> usize {
    if text.split_whitespace().count() <= 4 {
        5
    } else {
        3
    }
}

/// Positions a state has filled.
fn filled(state: &State) -> usize {
    match state.layer_states.first() {
        Some(LayerAttentionState::FlowLm(layer)) => layer.current_end,
        _ => 0,
    }
}

fn load_model(language: Language, folder: &Path) -> Result<TTSModel<Numbers>, String> {
    let [(tokenizer, pin), (weights, _)] = model_files(language, folder);
    let bytes = fs::read(tokenizer).map_err(damaged)?;
    if !pin.matches(&bytes) {
        return Err(DAMAGED.into());
    }
    read_model(&bytes, &weights).map_err(damaged)
}

fn read_model(tokenizer: &[u8], weights: &Path) -> xn::Result<TTSModel<Numbers>> {
    let config: TTSConfig = serde_json::from_str(CONFIG).map_err(xn::Error::wrap)?;
    let tokenizer = Box::new(ptts::tok::Tok::from_bytes(tokenizer)?);
    // The file stays open as long as `weights` lives; the model has its copy.
    let weights = ptts::loader::load_weights::<Numbers>(weights, &xn::CPU)?;
    TTSModel::load(&weights, tokenizer, &config, &HashMap::new())
}

fn load_state(voice: &Voice, folder: &Path) -> Result<State, String> {
    let (path, pin) = voice.state_file(folder);
    let bytes = fs::read(path).map_err(damaged)?;
    if !pin.matches(&bytes) {
        return Err(DAMAGED.into());
    }
    read_state(&bytes).map_err(damaged)
}

/// Reads what the model remembers of a voice: for each layer the keys and the
/// values of its attention, and how many positions are filled.
///
/// The crate skips whole numbers in such a file, and the position is one, so
/// the file is read here. It is a table in JSON, then the numbers.
fn read_state(file: &[u8]) -> xn::Result<State> {
    #[derive(serde::Deserialize)]
    struct Entry {
        dtype: String,
        shape: Vec<usize>,
        data_offsets: [usize; 2],
    }
    let missing = |what: &str| xn::Error::msg(format!("no {what}"));
    let length = file
        .first_chunk::<8>()
        .map(|bytes| u64::from_le_bytes(*bytes))
        .ok_or_else(|| missing("header"))?;
    let (table, numbers) = usize::try_from(length)
        .ok()
        .and_then(|length| file[8..].split_at_checked(length))
        .ok_or_else(|| missing("header"))?;
    let table: HashMap<String, serde_json::Value> =
        serde_json::from_slice(table).map_err(xn::Error::wrap)?;
    let find = |name: &str, dtype: &str| -> xn::Result<(Vec<usize>, &[u8])> {
        let entry = table.get(name).ok_or_else(|| missing(name))?;
        let entry: Entry = serde_json::from_value(entry.clone()).map_err(xn::Error::wrap)?;
        let [start, end] = entry.data_offsets;
        let bytes = numbers.get(start..end).ok_or_else(|| missing(name))?;
        if entry.dtype != dtype {
            return Err(xn::Error::msg(format!("{name} is {}", entry.dtype)));
        }
        Ok((entry.shape, bytes))
    };
    let mut layer_states = Vec::with_capacity(LAYERS);
    for layer in 0..LAYERS {
        let name = format!("transformer.layers.{layer}.self_attn");
        let (_, position) = find(&format!("{name}/offset"), "I64")?;
        let position = <[u8; 8]>::try_from(position).map_err(xn::Error::wrap)?;
        let filled = u64::from_le_bytes(position) as usize;
        let (shape, cache) = find(&format!("{name}/cache"), "F32")?;
        let positions = match shape[..] {
            [2, 1, positions, HEADS, HEAD_SIZE] if (1..=positions).contains(&filled) => positions,
            _ => return Err(xn::Error::msg(format!("{name} is {shape:?}, {filled}"))),
        };
        let row = HEADS * HEAD_SIZE * 4;
        let part = |plane: usize| -> xn::Result<Tensor<f32, CpuDevice>> {
            let start = plane * positions * row;
            let bytes = cache
                .get(start..start + filled * row)
                .ok_or_else(|| missing(&name))?;
            let values = bytes.as_chunks().0.iter();
            let values = values.map(|value| f32::from_le_bytes(*value)).collect();
            Tensor::from_vec(values, (1, filled, HEADS, HEAD_SIZE), &xn::CPU)
        };
        layer_states.push(LayerAttentionState::FlowLm(StreamingMHAState {
            k_cache: part(0)?,
            v_cache: part(1)?,
            current_end: filled,
            ring: None,
        }));
    }
    Ok(StreamingTransformerState { layer_states })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn every_voice_has_its_own_id_and_whole_pins() {
        let voices = voices();
        let ids: HashSet<String> = voices.iter().map(Voice::id).collect();
        assert_eq!(ids.len(), 18);
        assert_eq!(voices[0].id(), "fr:estelle");
        assert_eq!(voices[9].id(), "en:alba");
        for voice in &voices {
            assert_eq!(Voice::parse(&voice.id()), Some(*voice));
            for (_, file) in voice.files(Path::new("folder")) {
                let path = file.url.strip_prefix(REPOSITORY).unwrap();
                let (revision, path) = path[1..].split_once('/').unwrap();
                assert_eq!(revision.len(), 40);
                assert!(path.starts_with("languages/"));
                let (hash, length) = match file.hash {
                    FileHash::Sha256(hash) => (hash, 64),
                    FileHash::GitBlob(hash) => (hash, 40),
                };
                assert_eq!(hash.len(), length);
                assert!((revision.to_owned() + hash)
                    .bytes()
                    .all(|c| c.is_ascii_hexdigit()));
            }
        }
        // Not for a product: their recordings are for research only.
        for id in ["fr:cosette", "en:jean", "de:juergen", "fr:", "estelle", ""] {
            assert_eq!(Voice::parse(id), None);
        }
    }

    #[test]
    fn the_voices_of_a_language_share_their_model() {
        let folder = Path::new("folder");
        let paths = |id: &str| {
            Voice::parse(id)
                .unwrap()
                .files(folder)
                .map(|(path, _)| path)
        };
        let [estelle, marius] = [paths("fr:estelle"), paths("fr:marius")];
        let english = paths("en:estelle");
        assert_eq!((&estelle[0], &estelle[2]), (&marius[0], &marius[2]));
        assert_ne!(estelle[1], marius[1]);
        assert!(english.iter().all(|path| !estelle.contains(path)));
    }

    #[test]
    fn a_voice_is_there_when_all_its_files_are_whole() {
        let folder = tempfile::tempdir().unwrap();
        let voice = Voice::parse("en:peter_yearsley").unwrap();
        let sizes = |folder: &Path| -> Vec<u64> {
            voice.missing(folder).iter().map(|(_, f)| f.size).collect()
        };
        assert_eq!(sizes(folder.path()), [245_020, 3_639_088, 219_029_196]);
        assert_eq!(
            NaturalVoice::load(voice, folder.path()).err(),
            Some(NOT_INSTALLED.into())
        );
        for (at, (path, file)) in voice.files(folder.path()).into_iter().enumerate() {
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            let made = fs::File::create(&path).unwrap();
            made.set_len(file.size - 1).unwrap();
            assert_eq!(sizes(folder.path()).len(), 3 - at);
            made.set_len(file.size).unwrap();
            assert_eq!(sizes(folder.path()).len(), 2 - at);
        }
        // Of the right size, but nothing in it.
        assert_eq!(
            NaturalVoice::load(voice, folder.path()).err(),
            Some(DAMAGED.into())
        );
    }

    #[test]
    fn the_crate_takes_the_configuration() {
        let config: TTSConfig = serde_json::from_str(CONFIG).unwrap();
        assert!(config.validate().is_ok());
        assert_eq!(config.mimi.sample_rate as u32, RATE);
        assert_eq!(config.flow_lm.num_layers, LAYERS);
        assert_eq!(config.flow_lm.num_heads, HEADS);
        assert_eq!(config.flow_lm.d_model, HEADS * HEAD_SIZE);
        assert_eq!(most_frames(3), 38);
    }

    /// A file as Kyutai publishes them: `positions` rows, `filled` of them
    /// used, every number telling where it stands.
    fn state_file(positions: usize, filled: u64, dtype: &str) -> Vec<u8> {
        let row = HEADS * HEAD_SIZE;
        let (mut table, mut numbers) = (serde_json::Map::new(), vec![]);
        let mut add = |name: String, dtype: &str, shape: Vec<usize>, bytes: Vec<u8>| {
            let start = numbers.len();
            numbers.extend(bytes);
            let entry = serde_json::json!({
                "dtype": dtype, "shape": shape, "data_offsets": [start, numbers.len()],
            });
            table.insert(name, entry);
        };
        for layer in 0..LAYERS {
            let name = format!("transformer.layers.{layer}.self_attn");
            add(
                format!("{name}/offset"),
                "I64",
                vec![1],
                filled.to_le_bytes().into(),
            );
            let values = (0..2 * positions * row).map(|at| (layer * 1_000_000 + at) as f32);
            add(
                format!("{name}/cache"),
                dtype,
                vec![2, 1, positions, HEADS, HEAD_SIZE],
                values.flat_map(f32::to_le_bytes).collect(),
            );
        }
        table.insert("__metadata__".into(), serde_json::json!({"format": "pt"}));
        let table = serde_json::to_vec(&table).unwrap();
        let mut file = (table.len() as u64).to_le_bytes().to_vec();
        file.extend(table);
        file.extend(numbers);
        file
    }

    #[test]
    fn the_state_of_a_voice_keeps_the_positions_that_are_filled() {
        let state = read_state(&state_file(3, 2, "F32")).unwrap();
        assert_eq!(state.layer_states.len(), LAYERS);
        assert_eq!(filled(&state), 2);
        let row = HEADS * HEAD_SIZE;
        for (layer, state) in state.layer_states.iter().enumerate() {
            let LayerAttentionState::FlowLm(state) = state else {
                panic!("not a state of the speaking model");
            };
            let keys = state.k_cache.to_vec().unwrap();
            let values = state.v_cache.to_vec().unwrap();
            assert_eq!((keys.len(), values.len()), (2 * row, 2 * row));
            let start = (layer * 1_000_000) as f32;
            assert_eq!(keys[0], start);
            assert_eq!(keys[2 * row - 1], start + (2 * row - 1) as f32);
            // The values come after the keys of all three positions.
            assert_eq!(values[0], start + (3 * row) as f32);
        }
        // A sentence starts from a copy with room for what it adds.
        let copy = state.with_seq_budget(10).unwrap();
        assert_eq!(filled(&copy), 2);
    }

    #[test]
    fn a_broken_state_is_an_error_and_not_a_crash() {
        let whole = state_file(2, 2, "F32");
        assert!(read_state(&whole).is_ok());
        for cut in [0, 7, 8, 100, whole.len() / 2, whole.len() - 1] {
            assert!(read_state(&whole[..cut]).is_err(), "{cut}");
        }
        assert!(read_state(&[0xff; 64]).is_err());
        assert!(read_state(&state_file(2, 3, "F32")).is_err());
        assert!(read_state(&state_file(2, 0, "F32")).is_err());
        assert!(read_state(&state_file(2, 2, "F16")).is_err());
    }

    #[test]
    fn the_sound_starts_softly_and_never_wraps_around() {
        let mut sound = vec![1.0; 240];
        fade_in(&mut sound);
        assert_eq!((sound[0], sound[60], sound[120]), (0.0, 0.5, 1.0));
        fade_in(&mut []);
        assert_eq!(to_sample(0.0), 0);
        assert_eq!(to_sample(1.7), i16::MAX);
        assert_eq!(to_sample(-1.7), -i16::MAX);
    }

    #[test]
    fn a_few_words_get_a_longer_end() {
        assert_eq!(frames_after_the_end("Bonjour."), 5);
        assert_eq!(frames_after_the_end("Il fait beau ce matin."), 3);
    }
}
