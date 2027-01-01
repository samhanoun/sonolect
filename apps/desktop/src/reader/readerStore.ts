/**
 * The reader as the interface sees it: the library, the open document, the
 * voices, what plays, and the preferences. It lives outside the pages, so the
 * reading goes on when the user goes elsewhere in the app.
 *
 * Nothing here starts a sound by itself: only `play`, `toggle`, `skip` and
 * `previewVoice` do.
 */
import { create } from "zustand";
import { getLocale, getT } from "../i18n";
import { loadSettings, saveSettings } from "../persistence";
import { beforeDeletingAll } from "../privacyControls";
import {
  setProviderMode,
  speakUsingProvider,
  useProviderStore,
} from "../providerSettings";
import { useDesktopStore } from "../store/appStore";
import { ImportError, type ImportErrorCode } from "./import/errors";
import {
  createReaderPlayer,
  MAX_SPEED,
  MIN_SPEED,
  MS_PER_CHARACTER,
  type PlayerFailure,
  type PlayerSnapshot,
  type SpeechRequest,
} from "./player";
import { problemText } from "./problems";
import * as native from "./readerNative";
import { sampleFor } from "./samples";
import { LATIN, scriptOfBlocks, scriptOfLanguage } from "./scripts";
import {
  baseLanguage,
  nextSentence,
  piecesFrom,
  sentenceText,
  spokenCharacters,
} from "./sentences";
import type {
  Book,
  BookSummary,
  Chapter,
  ImportedDocument,
  Position,
  ReaderVoice,
  SpokenPiece,
} from "./types";

export const READER_PREFERENCES_KEY = "sonolect.reader.v1";
/** While it plays, the position is saved at most this often. */
const SAVE_EVERY_MS = 5_000;
const ONLINE = "online:";
/** Above those of the player: what it cancels is never a preview. */
const PREVIEW_GENERATION = 2 ** 32 - 1;

// Preferences.

export const MIN_TEXT_SIZE = 16;
export const MAX_TEXT_SIZE = 26;

export type ReaderPreferences = {
  speed: number;
  volume: number;
  /**
   * The voice the user chose for each language, by base tag ("fr"). The one
   * for documents of an unknown language is under "", or under their script
   * when it is not the Latin one ("cyrl").
   */
  voices: Record<string, string>;
  /** Of the text in the reading view, in pixels. */
  textSize: number;
  /** Whether the page scrolls along with the voice. */
  follow: boolean;
};

/** What was saved, with the default for anything missing or out of bounds. */
export function parseReaderPreferences(raw: string | null): ReaderPreferences {
  let saved: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(raw ?? "{}");
    if (parsed && typeof parsed === "object")
      saved = parsed as Record<string, unknown>;
  } catch {
    // Not ours: the defaults.
  }
  const number = (name: string, low: number, high: number, usual: number) => {
    const value = saved[name];
    return typeof value === "number" && value >= low && value <= high
      ? value
      : usual;
  };
  const voices = Object.entries(saved.voices ?? {}).filter(
    ([language, voice]) =>
      /^[a-z]{0,8}$/.test(language) &&
      typeof voice === "string" &&
      voice.length <= 300,
  );
  return {
    speed: number("speed", MIN_SPEED, MAX_SPEED, 1),
    volume: number("volume", 0, 1, 1),
    voices: Object.fromEntries(voices) as Record<string, string>,
    textSize: number("textSize", MIN_TEXT_SIZE, MAX_TEXT_SIZE, 19),
    follow: saved.follow !== false,
  };
}

// Voices.

/** Better voices first, among those that speak the same language. */
const BY_QUALITY = ["natural", "system"];

/**
 * The language a voice has to speak for a document, as a base tag; "" when
 * nobody knows it. Files often say "en" whatever they are in: one that is not
 * written with these letters is not believed.
 */
export function languageToRead({
  blocks,
  language,
}: Pick<Book, "blocks" | "language">): string {
  const said = baseLanguage(language);
  const script = scriptOfBlocks(blocks);
  const usual = scriptOfLanguage(said);
  // Every language can be written with Latin letters, and every voice reads
  // them somehow.
  return script === LATIN || !usual || usual === script ? said : "";
}

/** Without a language, that of the interface, if it has the same letters. */
const orInterface = (language: string, script: string, own: string) =>
  language || (script === LATIN ? own : "");

/** The language to look for a voice in, as a base tag; "" for any. */
export const languageToLookFor = (book: Book, interfaceLanguage: string) =>
  orInterface(
    languageToRead(book),
    scriptOfBlocks(book.blocks),
    interfaceLanguage,
  );

/** Where the voice the user chooses for a document is kept. */
function choiceKey(book: Book): string {
  const script = scriptOfBlocks(book.blocks);
  return languageToRead(book) || (script === LATIN ? "" : script);
}

/**
 * The voice for a document in this language ("": not known) and with these
 * letters: the one the user chose, else a voice of this computer that speaks
 * it. When there is only one to download, `null`: a wrong accent is worse
 * than a question. When no voice at all speaks it, one of a language with the
 * same letters. One of another alphabet may be silent all along, so it is
 * never taken without asking: then `null`. Nor is an online voice.
 */
export function pickVoice(
  voices: readonly ReaderVoice[],
  language: string | null | undefined,
  chosen: string | undefined,
  interfaceLanguage: string,
  script = LATIN,
): ReaderVoice | null {
  const ready = voices.filter((voice) => voice.installed);
  const own = ready.find((voice) => voice.id === chosen);
  if (own) return own;
  const local = ready
    .filter((voice) => voice.engine !== "online")
    .sort(
      (a, b) => BY_QUALITY.indexOf(a.engine) - BY_QUALITY.indexOf(b.engine),
    );
  const speaks = (tag: string) => (voice: ReaderVoice) =>
    baseLanguage(voice.language) === baseLanguage(tag);
  const wanted = orInterface(baseLanguage(language), script, interfaceLanguage);
  if (wanted) {
    const same = local.find(speaks(wanted));
    if (same) return same;
    if (voices.some((voice) => !voice.installed && speaks(wanted)(voice)))
      return null;
  }
  // A voice that does not say its language is taken for a Latin one.
  const sameLetters = local.filter(
    (voice) => (scriptOfLanguage(voice.language) || LATIN) === script,
  );
  return sameLetters.find(speaks(interfaceLanguage)) ?? sameLetters[0] ?? null;
}

const cloudAllowed = () => useDesktopStore.getState().privacyLevel === "cloud";

/** The model for online voices, chosen on the Models page. */
function onlineModel() {
  const { preferences, models } = useProviderStore.getState();
  const { provider, model } = preferences.tts;
  if (provider !== "openrouter" || !model) return null;
  const known = models.openrouter.find(({ id }) => id === model);
  return { choice: preferences.tts, known, typed: preferences.voice };
}

/** The voices of the online model, in online mode only. */
function onlineVoices(): ReaderVoice[] {
  const model = cloudAllowed() ? onlineModel() : null;
  if (!model) return [];
  const names = model.known?.voices.length
    ? model.known.voices
    : [model.typed].filter(Boolean);
  return names.map((name) => ({
    id: `${ONLINE}${name}`,
    name,
    language: "",
    engine: "online",
    installed: true,
    downloadBytes: 0,
  }));
}

/**
 * Says sentences with an online voice, through the same path and the same
 * consent as the rest of the app. `stillChosen`: whether the user still wants
 * this voice, asked again just before anything is sent. The answer has no
 * timings.
 */
async function speakOnline(
  voice: string,
  sentences: string[],
  stillChosen: () => boolean,
): Promise<SpokenPiece> {
  const model = onlineModel();
  const formats = model?.known?.formats ?? [];
  const format =
    !formats.length || formats.includes("mp3")
      ? "mp3"
      : formats.includes("wav")
        ? "wav"
        : "pcm";
  try {
    const audio = await speakUsingProvider(
      sentences.join(" "),
      model?.choice ?? { provider: "local", model: "" },
      voice.slice(ONLINE.length),
      () => cloudAllowed() && stillChosen(),
      format,
      model?.choice.model.startsWith("heygen/") ? 44_100 : 24_000,
    );
    return { audio, durationMs: 0, sentences: [] };
  } catch (error) {
    // A refusal at the last moment turns online mode off on the native side.
    // When only the voice changed, the rest of the app still wants it.
    if (cloudAllowed() && !stillChosen())
      await setProviderMode(true).catch(() => undefined);
    throw error;
  }
}

// The state.

export type ReaderProblem = {
  /** What went wrong, in the interface language, ready to show. */
  text: string;
  /**
   * Why a file could not be imported: "passwordNeeded" asks for one. Or that
   * no voice reads the document, until there is one.
   */
  code?: ImportErrorCode | "noVoice";
};

const noVoice = (): ReaderProblem => ({
  code: "noVoice",
  text: problemText("noVoice"),
});

export type ImportProgress = {
  stage: "reading" | "cleaning" | "saving";
  done: number;
  total: number;
};

export type ReaderState = {
  /** The library, last opened first; `null` until it is loaded. */
  books: BookSummary[] | null;
  /** The open document. Its `position` is the one it was opened at. */
  book: Book | null;
  /** The id of the document being opened. */
  opening: string | null;
  importing: ImportProgress | null;

  /**
   * The voices of this computer, those that can be downloaded, and in online
   * mode those of the online model. `null` until they are loaded.
   */
  voices: ReaderVoice[] | null;
  /** The voice for the open document; `null` when none is ready for it. */
  voice: ReaderVoice | null;
  downloading: native.VoiceProgress | null;
  /** The id of the voice whose sample is prepared or heard. */
  previewing: string | null;

  /** What plays, and where: see `PlayerSnapshot`. */
  player: PlayerSnapshot;
  /** Why the reading stopped, when `player.state` is "error". */
  playerError: string | null;
  /** How long this voice takes to say a character; `null`: not known yet. */
  msPerCharacter: number | null;

  /** Pieces done, while a document is saved as audio. */
  exporting: native.ExportProgress | null;
  /** The path of the last audio file that was made. */
  exportedTo: string | null;
  /** How many sentences are only a silence in that file. */
  exportSkipped: number;

  /** The last thing that went wrong, other than the reading itself. */
  problem: ReaderProblem | null;
  preferences: ReaderPreferences;

  /** Loads the library and the voices, for the page of the reader. */
  load(): Promise<void>;
  /** Imports a file, saves it, and opens it, silent. */
  importFile(file: File, password?: string): Promise<void>;
  /** The same with a text; without a title, it is the first line. */
  importText(text: string, title?: string): Promise<void>;
  cancelImport(): void;
  /**
   * Opens a document of the library where it was left, silent. The one before
   * goes on until then. Does nothing when it is the open one.
   */
  openBook(id: string): Promise<void>;
  /** Stops the reading and saves the position. */
  closeBook(): void;
  renameBook(id: string, title: string): Promise<void>;
  /** `null`: the language is not known. */
  setLanguage(id: string, language: string | null): Promise<void>;
  deleteBook(id: string): Promise<void>;

  /** Reads from a position, or goes on; after an error, tries again. */
  play(position?: Position): Promise<void>;
  pause(): void;
  toggle(): void;
  stop(): void;
  /** Moves to the sentence at a position: playing if it was, silent if not. */
  seek(position: Position): void;
  nextSentence(): void;
  previousSentence(): void;
  nextParagraph(): void;
  previousParagraph(): void;
  nextChapter(): void;
  /** The start of this chapter, then the one before. */
  previousChapter(): void;
  /** Goes on after the sentence that failed. */
  skip(): void;
  setSleep(sleep: { minutes: number } | "chapter" | null): void;
  /** Speed, volume, text size and following: kept for the next time. */
  setPreferences(change: Partial<Omit<ReaderPreferences, "voices">>): void;

  /** The voice for documents in the language of the open one. */
  chooseVoice(id: string): void;
  /**
   * Says a short sample with a voice, at the speed of the reading, which
   * pauses. The same voice again stops the sample.
   */
  previewVoice(id: string): Promise<void>;
  /** Downloads a voice, because the user asked, and then uses it. */
  downloadVoice(id: string): Promise<void>;
  cancelDownload(): Promise<void>;
  /** Deletes every downloaded voice. */
  removeVoices(): Promise<void>;

  /** Saves the open document as audio, in Downloads. */
  exportAudio(): Promise<void>;
  cancelExport(): Promise<void>;

  /**
   * Falls silent and lets go of every document, import and export, because
   * all of them are about to be deleted. Saves nothing: `load` starts again.
   */
  forgetDocuments(): void;

  clearProblem(): void;
};

/** The chapter a position is in, as an index; -1 before the first one. */
export function chapterAt(
  chapters: readonly Chapter[],
  position: Position | null,
): number {
  const next = chapters.findIndex(
    ({ block }) => block > (position?.block ?? 0),
  );
  return (next === -1 ? chapters.length : next) - 1;
}

/** The characters of the open document read so far. */
export function charactersRead({ book, player }: ReaderState): number {
  return book && player.position
    ? spokenCharacters(book.blocks, player.position)
    : 0;
}

/** How long the rest takes to read, at this speed. A guess, as time goes by. */
export function timeLeftMs(state: ReaderState): number {
  const { book, msPerCharacter, player } = state;
  if (!book) return 0;
  const left = spokenCharacters(book.blocks) - charactersRead(state);
  return (left * (msPerCharacter ?? MS_PER_CHARACTER)) / player.speed;
}

/**
 * The language of the open document when no voice of this computer speaks it
 * and the user did not choose one all the same: a base tag, or "" when nobody
 * knows it. `null` when there is nothing to say about it.
 */
export function languageWithoutVoice(state: ReaderState): string | null {
  const { book, voices, voice, preferences } = state;
  if (!book || !voices) return null;
  const language = languageToRead(book);
  if (!voice) return language;
  const chosen = voice.id === preferences.voices[choiceKey(book)];
  const spoken = baseLanguage(voice.language);
  // A voice that does not say its language may well be the right one.
  return chosen || !language || !spoken || spoken === language
    ? null
    : language;
}

const isReading = ({ state }: PlayerSnapshot) =>
  state === "playing" || state === "preparing" || state === "waiting";

/** Whether a voice of Sonolect is heard now, or in a moment. */
export const readsAloudNow = () => isReading(useReaderStore.getState().player);

const player = createReaderPlayer({
  createAudio: () => new Audio(),
  speak,
  // A cancel that fails only costs speech that nobody hears.
  cancelSpeech: (generation) =>
    void native.cancelSpeech(generation).catch(() => undefined),
  createUrl: (audio) => URL.createObjectURL(audio),
  revokeUrl: (url) => URL.revokeObjectURL(url),
  now: () => Date.now(),
  setTimer: (run, ms) => setTimeout(run, ms),
  clearTimer: (timer) =>
    clearTimeout(timer as ReturnType<typeof setTimeout> | undefined),
  onChange: playerChanged,
  // The native side remembers cancelled generations after the page reloads.
  // Seconds, because it may keep them in 32 bits.
  firstGeneration: Math.floor(Date.now() / 1000),
});

export const useReaderStore = create<ReaderState>((set, get) => {
  const preferences = parseReaderPreferences(
    loadSettings(READER_PREFERENCES_KEY),
  );

  function keep(change: Partial<ReaderPreferences>) {
    const preferences = { ...get().preferences, ...change };
    set({ preferences });
    saveSettings(READER_PREFERENCES_KEY, JSON.stringify(preferences));
  }

  function changeBook(id: string, change: Partial<BookSummary>) {
    const { book, books } = get();
    set({
      books: books?.map((b) => (b.id === id ? { ...b, ...change } : b)) ?? null,
      book: book?.id === id ? { ...book, ...change } : book,
    });
  }

  /** Shows a document at the place it was left. It stays silent. */
  function show(book: Book) {
    savePositionNow();
    // A position of the document before must not be taken for one of this one.
    player.close();
    lastKept = book.position;
    set({ book, opening: null, playerError: null, exportedTo: null });
    openInPlayer(book, book.position);
    useVoiceFor(book);
  }

  function openInPlayer({ blocks, chapterList, language }: Book, at: Position) {
    player.open(
      { blocks, chapters: chapterList, language: language ?? undefined },
      at,
    );
  }

  /** The last document the user asked to open: the newest wish wins. */
  let openWish: object | null = null;
  let importRun: AbortController | null = null;

  /** Runs one import; a new one takes the place of the one before. */
  async function runImport(
    read: (signal: AbortSignal) => Promise<ImportedDocument>,
  ) {
    importRun?.abort();
    const run = (importRun = new AbortController());
    const { signal } = run;
    const wishBefore = openWish;
    set({
      importing: { stage: "reading", done: 0, total: 0 },
      problem: null,
    });
    try {
      const document = await read(signal);
      if (signal.aborted) return;
      set({ importing: { stage: "saving", done: 0, total: 0 } });
      const book = await native.saveBook(document);
      // Cancelled while it was being saved: as if it had never come.
      if (signal.aborted && (await deleteQuietly(book.id))) return;
      bookFirst(book);
      if (signal.aborted) return;
      // Unless the user opened another document in the meantime.
      if (openWish && openWish !== wishBefore) return;
      openWish = null;
      show(book);
    } catch (error) {
      if (!signal.aborted) set({ problem: problemOf(error) });
    } finally {
      if (importRun === run) {
        importRun = null;
        set({ importing: null });
      }
    }
  }

  /** Runs a native command; what goes wrong becomes the problem to show. */
  async function attempt(run: () => Promise<unknown>): Promise<boolean> {
    try {
      await run();
      return true;
    } catch (error) {
      set({ problem: problemOf(error) });
      return false;
    }
  }

  const loadBooks = () =>
    attempt(async () => set({ books: await native.listBooks() }));

  /** Puts a document at the top of the library. */
  function bookFirst({ blocks, chapterList, warnings, ...summary }: Book) {
    const { books } = get();
    if (books)
      set({ books: [summary, ...books.filter(({ id }) => id !== summary.id)] });
    // Not loaded yet: one document must not look like the whole library.
    else void loadBooks();
  }

  const deleteQuietly = (id: string) =>
    native.deleteBook(id).then(
      () => true,
      () => false,
    );

  /** The last time the user pressed play, or something made it wait. */
  let playWish = 0;
  function hold() {
    playWish += 1;
    player.pause();
    stopPreview();
  }

  let previewAudio: HTMLAudioElement | null = null;
  let previewUrl = "";
  let previewRun = 0;
  function stopPreview() {
    previewRun += 1;
    previewAudio?.pause();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = "";
    if (get().previewing) set({ previewing: null });
  }

  /** Plays a sample to its end, or until it is stopped. */
  async function playPreview(sound: Blob) {
    const run = previewRun;
    const { speed, volume } = get().preferences;
    const audio = (previewAudio ??= new Audio());
    audio.src = previewUrl = URL.createObjectURL(sound);
    audio.preservesPitch = true;
    audio.playbackRate = speed;
    audio.volume = volume;
    audio.onended = () => {
      if (run === previewRun) stopPreview();
    };
    await audio.play().catch(() => {
      // Stopped before it started: nothing is wrong.
      if (run === previewRun) throw new Error(problemText("sound"));
    });
  }

  let downloadCancelled = false;
  let exportCancelled = false;

  function goToChapter(by: 1 | -1) {
    const { book, player: now } = get();
    if (!book || !now.position) return;
    const { chapterList } = book;
    const here = chapterAt(chapterList, now.position);
    const start = chapterList[here]?.block;
    // Well inside a chapter, its own start comes first.
    const inside = start !== undefined && now.position.block > start + 1;
    const target = chapterList[by === 1 ? here + 1 : inside ? here : here - 1];
    if (target) player.seek({ block: target.block, offset: 0 });
    else if (by === -1) player.seek({ block: 0, offset: 0 });
  }

  return {
    books: null,
    book: null,
    opening: null,
    importing: null,
    voices: null,
    voice: null,
    downloading: null,
    previewing: null,
    player: player.snapshot(),
    playerError: null,
    msPerCharacter: null,
    exporting: null,
    exportedTo: null,
    exportSkipped: 0,
    problem: null,
    preferences,

    async load() {
      await Promise.all([loadBooks(), loadVoices()]);
    },

    importFile: (file, password) =>
      runImport(async (signal) => {
        const { importFile } = await import("./import/index");
        return importFile(file, {
          signal,
          ...(password === undefined ? {} : { password }),
          onProgress: (progress) => {
            if (!signal.aborted) set({ importing: progress });
          },
        });
      }),

    importText: (text, title = "") =>
      runImport(async () => {
        const { importPastedText } = await import("./import/index");
        return importPastedText(text, title);
      }),

    cancelImport() {
      importRun?.abort();
      importRun = null;
      set({ importing: null });
    },

    async openBook(id) {
      const wish = (openWish = {});
      const isOpen = get().book?.id === id;
      set({ opening: isOpen ? null : id, problem: null });
      if (isOpen) return;
      // A document that was just closed has its last position on its way.
      savePositionNow();
      await saving;
      if (wish !== openWish) return;
      try {
        const book = await native.openBook(id);
        if (wish !== openWish) return;
        show(book);
        bookFirst(book);
      } catch (error) {
        if (wish === openWish)
          set({ opening: null, problem: problemOf(error) });
      }
    },

    closeBook() {
      openWish = null;
      savePositionNow();
      player.close();
      set({ book: null, opening: null, voice: null, playerError: null });
    },

    async renameBook(id, title) {
      if (await attempt(() => native.renameBook(id, title)))
        changeBook(id, { title: title.trim() });
    },

    async setLanguage(id, language) {
      if (!(await attempt(() => native.setBookLanguage(id, language)))) return;
      changeBook(id, { language });
      const { book, player: now } = get();
      if (book?.id !== id || !now.position) return;
      // Other sentences and another voice, from the same place.
      openInPlayer(book, now.position);
      useVoiceFor(book);
      if (isReading(now)) await get().play();
    },

    async deleteBook(id) {
      const { book, opening } = get();
      if (book?.id === id || opening === id) get().closeBook();
      // A position on its way would come after the document is gone.
      await saving;
      if (!(await attempt(() => native.deleteBook(id)))) return;
      toSave.delete(id);
      set({ books: get().books?.filter((book) => book.id !== id) ?? null });
    },

    async play(position) {
      const { book } = get();
      if (!book) return;
      const wish = (playWish += 1);
      stopPreview();
      set({ problem: null });
      // The user may have added a voice to the system since the last look.
      if (!get().voice && !(await loadVoices())) return;
      if (wish !== playWish || get().book?.id !== book.id) return;
      if (get().voice) player.play(position);
      else set({ problem: noVoice() });
    },

    pause: hold,
    toggle() {
      if (isReading(get().player)) hold();
      else void get().play();
    },
    stop() {
      hold();
      player.stop();
      savePositionNow();
    },
    seek: (position) => player.seek(position),
    nextSentence: () => player.nextSentence(),
    previousSentence: () => player.previousSentence(),
    nextParagraph: () => player.nextParagraph(),
    previousParagraph: () => player.previousParagraph(),
    nextChapter: () => goToChapter(1),
    previousChapter: () => goToChapter(-1),

    skip() {
      const { book, player: now } = get();
      if (!book || !now.position) return;
      const next = nextSentence(
        book.blocks,
        now.position,
        book.language ?? undefined,
      );
      if (next) void get().play(next);
      else player.stop();
    },

    setSleep: (sleep) => player.setSleep(sleep),

    setPreferences(change) {
      if (change.speed !== undefined) player.setSpeed(change.speed);
      if (change.volume !== undefined) player.setVolume(change.volume);
      const { speed, volume } = player.snapshot();
      const { textSize = get().preferences.textSize } = change;
      keep({
        ...change,
        speed,
        volume,
        textSize: Math.min(MAX_TEXT_SIZE, Math.max(MIN_TEXT_SIZE, textSize)),
      });
    },

    chooseVoice(id) {
      const { book, preferences } = get();
      const key = book ? choiceKey(book) : "";
      keep({ voices: { ...preferences.voices, [key]: id } });
      // What went wrong with the voice before is no longer true.
      set({ problem: null });
      useVoiceFor(book);
    },

    async previewVoice(id) {
      const { voices, previewing } = get();
      const voice = voices?.find((other) => other.id === id);
      hold();
      if (!voice?.installed || previewing === id) return;
      const run = previewRun;
      set({ previewing: id, problem: null });
      const sample = [sampleFor(voice.language, getLocale())];
      try {
        const { audio } =
          voice.engine === "online"
            ? await speakOnline(id, sample, () => get().previewing === id)
            : await native.speakSentences(id, sample, PREVIEW_GENERATION);
        if (run === previewRun) await playPreview(audio);
      } catch (error) {
        if (run !== previewRun) return;
        stopPreview();
        set({ problem: problemOf(error) });
      }
    },

    async downloadVoice(id) {
      if (get().downloading) return;
      const voice = get().voices?.find((other) => other.id === id);
      downloadCancelled = false;
      set({
        downloading: {
          voice: id,
          doneBytes: 0,
          totalBytes: voice?.downloadBytes ?? 0,
        },
        problem: null,
      });
      try {
        await native.downloadVoice(
          id,
          sayAgain(
            () => downloadCancelled,
            native.cancelVoiceDownload,
            (downloading) => set({ downloading }),
          ),
        );
        const language = baseLanguage(voice?.language);
        keep({ voices: { ...get().preferences.voices, [language]: id } });
      } catch (error) {
        if (!downloadCancelled) set({ problem: problemOf(error) });
      } finally {
        set({ downloading: null });
      }
      await loadVoices();
    },

    async cancelDownload() {
      downloadCancelled = true;
      await attempt(native.cancelVoiceDownload);
    },

    async removeVoices() {
      await attempt(native.removeVoices);
      await loadVoices();
    },

    async exportAudio() {
      const { book, voice, exporting } = get();
      if (!book || exporting) return;
      if (!voice) return set({ problem: noVoice() });
      if (voice.engine === "online")
        return set({ problem: { text: problemText("exportVoice") } });
      exportCancelled = false;
      set({
        exporting: { done: 0, total: 0, skipped: 0 },
        exportedTo: null,
        problem: null,
      });
      try {
        const pieces = await textPieces(book, () => exportCancelled);
        if (exportCancelled) return;
        const path = await native.exportAudio(
          book.title,
          voice.id,
          pieces,
          sayAgain(
            () => exportCancelled,
            native.cancelExport,
            (exporting) => set({ exporting }),
          ),
        );
        const exportSkipped = get().exporting?.skipped ?? 0;
        set({ exportedTo: path, exportSkipped });
      } catch (error) {
        if (!exportCancelled) set({ problem: problemOf(error) });
      } finally {
        set({ exporting: null });
      }
    },

    async cancelExport() {
      exportCancelled = true;
      await attempt(native.cancelExport);
    },

    forgetDocuments() {
      openWish = null;
      importRun?.abort();
      importRun = null;
      exportCancelled = true;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = null;
      toSave.clear();
      // Before the player closes: without a document, no place is saved.
      set({
        books: null,
        book: null,
        opening: null,
        importing: null,
        voice: null,
        exporting: null,
        exportedTo: null,
        problem: null,
      });
      hold();
      player.close();
    },

    clearProblem: () => set({ problem: null }),
  };
});

/**
 * Passes the progress on. A cancel that came just before the native side
 * began is forgotten there: it is sent again with the first progress.
 */
function sayAgain<Progress>(
  isCancelled: () => boolean,
  cancel: () => Promise<unknown>,
  onProgress: (progress: Progress) => void,
) {
  let said = false;
  return (progress: Progress) => {
    if (!isCancelled()) return onProgress(progress);
    if (!said) void cancel().catch(() => undefined);
    said = true;
  };
}

/**
 * Everything to say in a document, piece by piece. A long one takes a moment
 * to cut into sentences: the page keeps its turn in between.
 */
async function textPieces(book: Book, stop: () => boolean) {
  const { blocks } = book;
  const texts: string[][] = [];
  const start = { block: 0, offset: 0 };
  let turn = performance.now();
  for (const piece of piecesFrom(blocks, start, book.language ?? undefined)) {
    const { text } = blocks[piece.block]!;
    texts.push(piece.sentences.map((span) => sentenceText(text, span)));
    if (performance.now() - turn < 12) continue;
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (stop()) break;
    turn = performance.now();
  }
  return texts;
}

function problemOf(error: unknown): ReaderProblem {
  if (error instanceof ImportError)
    return { code: error.code, text: problemText(error.code, error.message) };
  return { text: error instanceof Error ? error.message : String(error) };
}

function failureText({ kind, cause }: PlayerFailure): string {
  if (kind === "language") return getT()("native.readerVoiceLanguage");
  return kind === "speech" && cause instanceof Error
    ? cause.message
    : problemText("sound");
}

// Voices and speech.

/** The voices of this computer, from the last time they were asked for. */
let localVoices: ReaderVoice[] | null = null;

async function loadVoices(): Promise<boolean> {
  try {
    localVoices = await native.readerVoices();
  } catch (error) {
    useReaderStore.setState({ problem: problemOf(error) });
    return false;
  }
  voicesChanged();
  // Their names come from the provider, and only in online mode.
  const { busy, refreshModels } = useProviderStore.getState();
  const model = cloudAllowed() ? onlineModel() : null;
  if (model && !model.known && !busy) void refreshModels("openrouter");
  return true;
}

/** Puts the voices together again, and the voice of the open document. */
function voicesChanged() {
  if (!localVoices) return;
  useReaderStore.setState({ voices: [...localVoices, ...onlineVoices()] });
  useVoiceFor(useReaderStore.getState().book);
}

/** Gives the player the voice for a document. */
function useVoiceFor(book: Book | null) {
  const { voices, voice: before, preferences } = useReaderStore.getState();
  if (!book || !voices) return;
  const voice = pickVoice(
    voices,
    languageToRead(book),
    preferences.voices[choiceKey(book)],
    getLocale(),
    scriptOfBlocks(book.blocks),
  );
  if (voice?.id !== before?.id) {
    said = { characters: 0, ms: 0 };
    useReaderStore.setState({ msPerCharacter: null });
  }
  useReaderStore.setState({ voice });
  // Also when the user added one to the system, or corrected the language.
  if (voice && useReaderStore.getState().problem?.code === "noVoice")
    useReaderStore.setState({ problem: null });
  // Without a voice, the one that is gone must not go on.
  if (!voice) player.pause();
  player.setVoice(voice?.id ?? "");
}

/** What the voice said so far, to know how fast it speaks. */
let said = { characters: 0, ms: 0 };

async function speak(request: SpeechRequest): Promise<SpokenPiece> {
  const { voice, sentences, generation } = request;
  if (voice.startsWith(ONLINE))
    return speakOnline(
      voice,
      sentences,
      () => useReaderStore.getState().voice?.id === voice,
    );
  const spoken = await native.speakSentences(voice, sentences, generation);
  const isTimed = spoken.durationMs > 0 && !spoken.isUnsaid;
  if (voice === useReaderStore.getState().voice?.id && isTimed) {
    said.characters += sentences.join(" ").length;
    said.ms += spoken.durationMs;
    useReaderStore.setState({ msPerCharacter: said.ms / said.characters });
  }
  return spoken;
}

// The position.

/** The last position of the open document that is saved, or on its way. */
let lastKept: Position | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
/** The newest position of each document that is still to be saved. */
const toSave = new Map<
  string,
  { position: Position; charactersRead: number }
>();
/** The saves in progress: one at a time, or an old one could come last. */
let saving: Promise<void> | null = null;

function savePositionNow() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  const { book, player: now } = useReaderStore.getState();
  const { position } = now;
  if (
    book &&
    position &&
    (position.block !== lastKept?.block || position.offset !== lastKept.offset)
  ) {
    lastKept = position;
    const charactersRead = spokenCharacters(book.blocks, position);
    toSave.set(book.id, { position, charactersRead });
  }
  if (toSave.size) saving ??= saveEach();
}

async function saveEach() {
  const failed: typeof toSave = new Map();
  for (;;) {
    const next = toSave.entries().next().value;
    if (!next) break;
    const [id, place] = next;
    toSave.delete(id);
    try {
      await native.savePosition(id, place.position, place.charactersRead);
      failed.delete(id);
      useReaderStore.setState(({ books }) => ({
        books:
          books?.map((book) =>
            book.id === id ? { ...book, ...place } : book,
          ) ?? null,
      }));
    } catch {
      // Nothing to say about it: the reading goes on, and the next save makes
      // up for this one.
      failed.set(id, place);
    }
  }
  for (const [id, place] of failed) toSave.set(id, place);
  saving = null;
}

function playerChanged(now: PlayerSnapshot) {
  const before = useReaderStore.getState().player;
  useReaderStore.setState({
    player: now,
    playerError: now.failure && failureText(now.failure),
  });
  // Between two documents, a position belongs to neither.
  if (!now.position) return;
  if (isReading(before) && !isReading(now)) savePositionNow();
  else if (now.position !== before.position)
    saveTimer ??= setTimeout(savePositionNow, SAVE_EVERY_MS);
}

// What the rest of the app does. All of it is only read.

useDesktopStore.subscribe((now, before) => {
  // The microphone would hear the voice. It does not start again by itself.
  if (
    now.recordingState !== before.recordingState &&
    (now.recordingState === "requesting-permission" ||
      now.recordingState === "recording")
  )
    useReaderStore.getState().pause();
  if (now.privacyLevel !== before.privacyLevel) voicesChanged();
});

useProviderStore.subscribe((now, before) => {
  if (now.preferences !== before.preferences || now.models !== before.models)
    voicesChanged();
});

{
  const { speed, volume } = useReaderStore.getState().preferences;
  player.setSpeed(speed);
  player.setVolume(volume);
}

beforeDeletingAll(() => useReaderStore.getState().forgetDocuments());

// The window closes, or the page is loaded again.
if (typeof document !== "undefined")
  window.addEventListener("pagehide", savePositionNow);
