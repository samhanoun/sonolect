import { after, before, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { setLocale } from "../i18n";
import { spokenCharacters } from "./sentences";
import type { Book, BookSummary, Position, ReaderVoice } from "./types";

type Store = typeof import("./readerStore");
type ReaderState = import("./readerStore").ReaderState;
type Invoke = (command: string, args: Record<string, never>) => unknown;

const settle = async () => {
  for (let turn = 0; turn < 5; turn += 1)
    await new Promise((resolve) => setImmediate(resolve));
};

/** Something the native side has not answered yet. */
function held<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

const voice = (
  id: string,
  language: string,
  change: Partial<ReaderVoice> = {},
): ReaderVoice => ({
  id,
  name: id,
  language,
  engine: id.startsWith("natural") ? "natural" : "system",
  installed: true,
  downloadBytes: 0,
  ...change,
});
const ZIRA = voice("system:zira", "en-US");
const HORTENSE = voice("system:hortense", "fr-FR");
const ESTELLE = voice("natural:fr:estelle", "fr", {
  installed: false,
  downloadBytes: 1_000,
});

const NO_MODELS = {
  openrouter: [],
  opencode: [],
  openai: [],
  groq: [],
  deepgram: [],
  server: [],
};

const PARAGRAPHS = [
  "Le premier chapitre commence ici. Il a une deuxième phrase. Et une autre.",
  "Voici un paragraphe de plus. Il est court.",
  "Le deuxième chapitre suit. Il finit le livre.",
];
const FRENCH = PARAGRAPHS.join("\n\n");

/** A document in the library of the fake native side. */
function bookOf(id: string, change: Partial<Book> = {}): Book {
  const blocks = PARAGRAPHS.map((text) => ({
    kind: "paragraph" as const,
    text,
  }));
  return {
    id,
    title: `Livre ${id}`,
    author: null,
    language: "fr",
    format: "paste",
    characters: spokenCharacters(blocks),
    charactersRead: 0,
    chapters: 2,
    createdAtMs: 1,
    openedAtMs: 1,
    position: { block: 0, offset: 0 },
    blocks,
    chapterList: [
      { title: "Un", block: 0 },
      { title: "Deux", block: 2 },
    ],
    warnings: [],
    ...change,
  };
}

function summaryOf(book: Book): BookSummary {
  const { blocks, chapterList, warnings, ...summary } = book;
  return summary;
}

/** What `reader_speak` sends, with 100 ms for each character and each space. */
function speechFor(sentences: string[]): ArrayBuffer {
  let atMs = 0;
  const timings = sentences.map((text) => {
    const startMs = atMs;
    const endMs = startMs + text.length * 100;
    atMs = endMs + 100;
    return { startMs, endMs };
  });
  const json = new TextEncoder().encode(
    JSON.stringify({ durationMs: atMs - 100, sentences: timings }),
  );
  const wav = new TextEncoder().encode("RIFF\0\0\0\0WAVEfmt ");
  const bytes = new Uint8Array(4 + json.length + wav.length);
  new DataView(bytes.buffer).setUint32(0, json.length, true);
  bytes.set(json, 4);
  bytes.set(wav, 4 + json.length);
  return bytes.buffer;
}

/** An audio element that plays only as far as a test says. */
class FakeAudio {
  static all: FakeAudio[] = [];
  static get playing() {
    return FakeAudio.all.filter((audio) => !audio.paused);
  }
  src = "";
  currentTime = 0;
  duration = NaN;
  paused = true;
  ended = false;
  error = null;
  playbackRate = 1;
  defaultPlaybackRate = 1;
  preservesPitch = false;
  volume = 1;
  ontimeupdate: (() => void) | null = null;
  onplaying: (() => void) | null = null;
  onpause: (() => void) | null = null;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor() {
    FakeAudio.all.push(this);
  }
  async play() {
    this.paused = false;
    this.ended = false;
    queueMicrotask(() => this.onplaying?.());
  }
  pause() {
    this.paused = true;
  }
  load() {
    this.currentTime = 0;
    this.paused = true;
  }
  removeAttribute() {
    this.src = "";
  }
  goTo(ms: number) {
    this.currentTime = ms / 1000;
    this.ontimeupdate?.();
  }
  end() {
    this.paused = true;
    this.ended = true;
    this.onended?.();
  }
}

describe("the reader store", () => {
  const globals = globalThis as unknown as Record<string, unknown>;
  const storage = new Map<string, string>();
  const listeners = new Map<number, { event: string; handler: number }>();
  const callbacks = new Map<number, (message: unknown) => void>();
  let serial = 0;
  let pageHides: () => void = () => undefined;

  let calls: [string, Record<string, unknown>][] = [];
  /** What the native side has. */
  let library: Book[] = [];
  let voices: ReaderVoice[] = [];
  /** Answers of one test, before the usual ones. `undefined`: the usual one. */
  let answers: Record<string, Invoke> = {};

  const called = (command: string) =>
    calls.filter(([name]) => name === command).map(([, args]) => args);
  const send = (event: string, payload: unknown) => {
    for (const listener of listeners.values())
      if (listener.event === event)
        callbacks.get(listener.handler)?.({ event, id: 1, payload });
  };
  const find = (id: unknown) => {
    const book = library.find((other) => other.id === id);
    if (!book) throw "This document is no longer in your library.";
    return book;
  };

  const usual: Record<string, (args: Record<string, unknown>) => unknown> = {
    reader_voices: () => voices,
    reader_speak: ({ sentences }) => speechFor(sentences as string[]),
    reader_list_books: () => library.map(summaryOf),
    reader_open_book: ({ id }) => ({ ...find(id) }),
    reader_save_book: ({ book }) => {
      const { chapterList, blocks, warnings, ...rest } = book as Book;
      const saved = {
        ...bookOf(`new-${(serial += 1)}`),
        ...rest,
        chapterList,
        blocks,
        warnings,
        chapters: chapterList.length,
      };
      library.unshift(saved);
      return summaryOf(saved);
    },
    reader_save_position: ({ id, position, charactersRead }) => {
      Object.assign(find(id), { position, charactersRead });
      return null;
    },
    reader_rename_book: ({ id, title }) => {
      Object.assign(find(id), { title });
      return null;
    },
    reader_set_language: ({ id, language }) => {
      Object.assign(find(id), { language });
      return null;
    },
    reader_delete_book: ({ id }) => {
      library.splice(library.indexOf(find(id)), 1);
      return null;
    },
    provider_speak: () => new TextEncoder().encode("mp3").buffer,
  };

  let reader: Store;
  let atStart: ReaderState;
  let desktop: (typeof import("../store/appStore"))["useDesktopStore"];
  let provider: (typeof import("../providerSettings"))["useProviderStore"];
  let privacy: typeof import("../privacyControls");
  let nativeProviderCall: (typeof import("../providerSettings"))["nativeProviderCall"];
  const state = () => reader.useReaderStore.getState();
  const playing = () => state().player.state;
  const at = () => state().player.position;

  /** Lets some time go by for the timers. */
  async function wait(ms: number) {
    mock.timers.tick(ms);
    await settle();
  }
  async function openAndPlay(id = "a", position?: Position) {
    await state().openBook(id);
    await state().play(position);
    await settle();
    assert.equal(playing(), "playing");
  }

  before(async () => {
    globals.window = globalThis;
    globals.document = { documentElement: {} };
    globals.addEventListener = (name: string, run: () => void) => {
      if (name === "pagehide") pageHides = run;
    };
    globals.Audio = FakeAudio;
    globals.localStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
      removeItem: (key: string) => void storage.delete(key),
    };
    globals.__TAURI_INTERNALS__ = {
      transformCallback: (callback: (message: unknown) => void) => {
        callbacks.set((serial += 1), callback);
        return serial;
      },
      unregisterCallback: () => undefined,
      invoke: async (command: string, args: Record<string, unknown> = {}) => {
        if (command === "plugin:event|listen") {
          listeners.set((serial += 1), args as never);
          return serial;
        }
        if (command === "plugin:event|unlisten")
          return void listeners.delete(args.eventId as number);
        calls.push([command, args]);
        const answer = answers[command]?.(command, args as never);
        if (answer !== undefined) return answer;
        return usual[command]?.(args) ?? null;
      },
    };
    globals.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener: () => undefined,
    };
    storage.set(
      "sonolect.reader.v1",
      JSON.stringify({ speed: 1.5, volume: 0.5, textSize: 22, follow: false }),
    );
    mock.timers.enable({ apis: ["setTimeout"] });
    reader = await import("./readerStore");
    atStart = reader.useReaderStore.getState();
    desktop = (await import("../store/appStore")).useDesktopStore;
    provider = (await import("../providerSettings")).useProviderStore;
    privacy = await import("../privacyControls");
    ({ nativeProviderCall } = await import("../providerSettings"));
  });

  after(() => {
    mock.timers.reset();
    for (const name of [
      "window",
      "document",
      "addEventListener",
      "Audio",
      "localStorage",
      "__TAURI_INTERNALS__",
      "__TAURI_EVENT_PLUGIN_INTERNALS__",
    ])
      delete globals[name];
  });

  beforeEach(async () => {
    setLocale("en");
    desktop.setState({ recordingState: "idle", privacyLevel: "local" });
    provider.setState({
      preferences: {
        stt: { provider: "local", model: "" },
        tts: { provider: "local", model: "" },
        text: { provider: "opencode", model: "" },
        voice: "",
      },
      models: NO_MODELS,
    });
    answers = {};
    state().closeBook();
    await settle();
    library = [bookOf("a"), bookOf("b", { language: "en" })];
    voices = [ZIRA, HORTENSE, ESTELLE];
    calls = [];
    reader.useReaderStore.setState({
      books: null,
      voices: null,
      problem: null,
      exportedTo: null,
      exportSkipped: 0,
      preferences: reader.parseReaderPreferences(null),
    });
    state().setPreferences({ speed: 1, volume: 1 });
    await state().load();
    calls = [];
  });

  it("starts with the preferences of the last time", () => {
    const { preferences, player } = atStart;
    assert.deepEqual(preferences, {
      speed: 1.5,
      volume: 0.5,
      voices: {},
      textSize: 22,
      follow: false,
    });
    assert.equal(player.speed, 1.5);
    assert.equal(player.volume, 0.5);
    assert.equal(player.state, "idle");
  });

  describe("documents", () => {
    it("loads the library and the voices", () => {
      assert.deepEqual(
        state().books?.map(({ id }) => id),
        ["a", "b"],
      );
      assert.equal(state().voices?.length, 3);
      assert.equal(state().voice, null, "no document, no voice");
    });

    it("imports a text and opens it, silent", async () => {
      const importing = state().importText(FRENCH, "Mon texte");
      assert.equal(state().importing?.stage, "reading");
      await importing;
      const { book, books } = state();
      assert.equal(state().importing, null);
      assert.equal(state().problem, null);
      assert.equal(book?.title, "Mon texte");
      assert.equal(book?.language, "fr");
      assert.equal(book?.blocks.length, 3);
      assert.equal(books?.[0]?.id, book?.id);
      assert.equal(books?.length, 3);
      assert.equal(state().voice?.id, HORTENSE.id);
      await wait(60_000);
      assert.equal(playing(), "idle");
      assert.deepEqual(called("reader_speak"), [], "nothing is said");
    });

    it("shows the text as it was saved, which can always be sent", async () => {
      await state().importText(
        `Un \ud83d mot.\n\nUn \u{1f600} rire.`,
        "T\udc00",
      );
      const [{ book: sent }] = called("reader_save_book") as [{ book: Book }];
      assert.doesNotMatch(JSON.stringify(sent), /\p{Surrogate}|\\ud/u);
      assert.equal(sent.blocks[1]?.text, "Un \u{1f600} rire.");
      assert.deepEqual(state().book?.blocks, sent.blocks);
      assert.equal(sent.characters, spokenCharacters(sent.blocks));
    });

    it("says why an import failed, in the words of the interface", async () => {
      await state().importText("   ");
      assert.equal(state().problem?.code, "empty");
      assert.ok(state().problem?.text);
      assert.equal(state().importing, null);
      state().clearProblem();
      assert.equal(state().problem, null);

      answers.reader_save_book = () => {
        throw "The disk is full.";
      };
      await state().importText(FRENCH);
      assert.deepEqual(state().problem, { text: "The disk is full." });
      assert.equal(state().book, null);
    });

    it("leaves nothing of an import cancelled while it is saved", async () => {
      const save = held<unknown>();
      answers.reader_save_book = () => save.promise;
      const importing = state().importText(FRENCH);
      await settle();
      assert.equal(state().importing?.stage, "saving");
      state().cancelImport();
      assert.equal(state().importing, null);
      library.push(bookOf("late"));
      save.resolve(summaryOf(bookOf("late")));
      await importing;
      assert.deepEqual(called("reader_delete_book"), [{ id: "late" }]);
      assert.equal(state().book, null);
      assert.equal(state().problem, null);
      assert.equal(state().books?.length, 2);
    });

    it("does not take the user away from a document opened meanwhile", async () => {
      const save = held<unknown>();
      answers.reader_save_book = () => save.promise;
      const importing = state().importText(FRENCH);
      await settle();
      await state().openBook("a");
      save.resolve(summaryOf(bookOf("late")));
      await importing;
      assert.equal(state().book?.id, "a");
      assert.deepEqual(
        state().books?.map(({ id }) => id),
        ["late", "a", "b"],
      );
    });

    it("loads the library when an import comes before it", async () => {
      reader.useReaderStore.setState({ books: null });
      await state().importText(FRENCH);
      await settle();
      assert.equal(state().books?.length, 3);
    });

    it("opens the document asked for last, whichever is read first", async () => {
      const slow = held<Book>();
      answers.reader_open_book = (_, { id }) =>
        id === "a" ? slow.promise : undefined;
      const first = state().openBook("a");
      assert.equal(state().opening, "a");
      await settle();
      await state().openBook("b");
      assert.equal(state().book?.id, "b");
      slow.resolve(bookOf("a"));
      await first;
      assert.equal(state().book?.id, "b");
      assert.equal(state().opening, null);
      assert.deepEqual(
        state().books?.map(({ id }) => id),
        ["b", "a"],
      );
    });

    it("goes on reading when the open document is opened again", async () => {
      await openAndPlay();
      calls = [];
      await state().openBook("a");
      assert.equal(playing(), "playing");
      assert.deepEqual(called("reader_open_book"), []);
    });

    it("keeps the open document when another cannot be opened", async () => {
      await openAndPlay();
      await state().openBook("gone");
      assert.equal(
        state().problem?.text,
        "This document is no longer in your library.",
      );
      assert.equal(state().opening, null);
      assert.equal(state().book?.id, "a");
      assert.equal(playing(), "playing");
    });

    it("renames, and deletes, also the open document", async () => {
      await openAndPlay();
      await state().renameBook("a", "  Nouveau \ud83d ");
      assert.equal(called("reader_rename_book")[0]?.title, "  Nouveau \ufffd ");
      await state().renameBook("a", " Nouveau ");
      assert.equal(state().book?.title, "Nouveau");
      assert.equal(state().books?.[0]?.title, "Nouveau");
      await state().deleteBook("a");
      assert.equal(state().book, null);
      assert.deepEqual(
        state().books?.map(({ id }) => id),
        ["b"],
      );
      assert.equal(FakeAudio.playing.length, 0);
    });

    it("keeps a document that could not be deleted", async () => {
      answers.reader_delete_book = () => {
        throw "Access is denied.";
      };
      await state().deleteBook("a");
      assert.equal(state().problem?.text, "Access is denied.");
      assert.equal(state().books?.length, 2);
    });
  });

  describe("reading", () => {
    it("reads, pauses and goes on", async () => {
      await openAndPlay();
      const [first] = called("reader_speak");
      assert.equal(first?.voice, HORTENSE.id);
      assert.deepEqual(first?.sentences, ["Le premier chapitre commence ici."]);
      assert.equal(FakeAudio.playing.length, 1);
      state().toggle();
      assert.equal(playing(), "paused");
      assert.equal(FakeAudio.playing.length, 0);
      state().toggle();
      await settle();
      assert.equal(playing(), "playing");
      state().stop();
      assert.equal(playing(), "idle");
    });

    it("reads to the end, saves that, and starts again from the top", async () => {
      const urls = new Set<string>();
      const { createObjectURL, revokeObjectURL } = URL;
      URL.createObjectURL = (blob: Blob) => {
        const url = createObjectURL(blob);
        urls.add(url);
        return url;
      };
      URL.revokeObjectURL = (url) => {
        assert.ok(urls.delete(url), "once each");
        revokeObjectURL(url);
      };
      try {
        await openAndPlay();
        for (let piece = 0; playing() === "playing"; piece += 1) {
          assert.ok(piece < 20, "it ends");
          assert.equal(FakeAudio.playing.length, 1);
          FakeAudio.playing[0]!.end();
          await settle();
        }
        assert.equal(playing(), "ended");
        assert.equal(urls.size, 0, "no sound is left in memory");
        const said = called("reader_speak").flatMap(
          ({ sentences }) => sentences as string[],
        );
        assert.equal(said.join(" "), PARAGRAPHS.join(" "));
        assert.equal(library[0]?.charactersRead, library[0]?.characters);
        assert.equal(reader.timeLeftMs(state()), 0);
        await state().play();
        await settle();
        assert.equal(playing(), "playing");
        assert.deepEqual(at(), { block: 0, offset: 0 });
        state().closeBook();
        assert.equal(urls.size, 0, "nor after a close");
      } finally {
        Object.assign(URL, { createObjectURL, revokeObjectURL });
      }
    });

    it("uses and keeps speed, volume and text size within their limits", async () => {
      await openAndPlay();
      state().setPreferences({ speed: 9, volume: 0.25, textSize: 99 });
      const { preferences } = state();
      assert.equal(preferences.speed, 3);
      assert.equal(preferences.volume, 0.25);
      assert.equal(preferences.textSize, reader.MAX_TEXT_SIZE);
      assert.equal(preferences.follow, true);
      assert.equal(FakeAudio.playing[0]?.playbackRate, 3);
      assert.equal(FakeAudio.playing[0]?.volume, 0.25);
      assert.deepEqual(
        reader.parseReaderPreferences(
          storage.get(reader.READER_PREFERENCES_KEY) ?? null,
        ),
        preferences,
      );
    });

    it("pauses when a dictation starts, and does not start again", async () => {
      await openAndPlay();
      desktop.setState({ recordingState: "requesting-permission" });
      assert.equal(playing(), "paused");
      desktop.setState({ recordingState: "recording" });
      desktop.setState({ recordingState: "uploading" });
      desktop.setState({ recordingState: "completed" });
      desktop.setState({ recordingState: "idle" });
      await wait(60_000);
      assert.equal(playing(), "paused");
      assert.equal(FakeAudio.playing.length, 0);
    });

    it("does not start late, once a pause or a dictation came first", async () => {
      const list = held<ReaderVoice[]>();
      reader.useReaderStore.setState({ voices: null });
      await state().openBook("a");
      answers.reader_voices = () => list.promise;
      const play = state().play();
      desktop.setState({ recordingState: "recording" });
      list.resolve(voices);
      await play;
      await settle();
      assert.equal(state().voice?.id, HORTENSE.id);
      assert.equal(FakeAudio.playing.length, 0);
      assert.deepEqual(called("reader_speak"), []);
    });

    it("shows why it stopped, tries again, and can skip the sentence", async () => {
      let broken = true;
      answers.reader_speak = () => {
        if (broken) throw "The voice could not say this sentence.";
        return undefined;
      };
      await state().openBook("a");
      await state().play();
      await settle();
      await wait(1_000);
      assert.equal(playing(), "error");
      assert.equal(
        state().playerError,
        "The voice could not say this sentence.",
      );
      assert.deepEqual(at(), { block: 0, offset: 0 });
      await state().play();
      await settle();
      await wait(1_000);
      assert.equal(playing(), "error", "still broken");
      broken = false;
      state().skip();
      await settle();
      assert.equal(playing(), "playing");
      assert.equal(state().playerError, null);
      assert.equal(at()?.offset, PARAGRAPHS[0]!.indexOf("Il a"));
    });

    it("moves by chapter, without starting the sound", async () => {
      await state().openBook("a");
      state().nextChapter();
      assert.deepEqual(at(), { block: 2, offset: 0 });
      assert.equal(reader.chapterAt(state().book!.chapterList, at()), 1);
      state().nextChapter();
      assert.deepEqual(at(), { block: 2, offset: 0 }, "there is no other");
      state().previousChapter();
      assert.deepEqual(at(), { block: 0, offset: 0 });
      assert.equal(playing(), "idle");
      assert.deepEqual(called("reader_speak"), []);
    });

    it("knows how long the rest takes, from what the voice said", async () => {
      await state().openBook("a");
      const all = state().book!.characters;
      assert.equal(state().msPerCharacter, null);
      await state().play();
      await settle();
      assert.equal(state().msPerCharacter, 100);
      assert.equal(reader.timeLeftMs(state()), all * 100);
      state().setPreferences({ speed: 2 });
      assert.equal(reader.timeLeftMs(state()), all * 50);
      state().seek({ block: 1, offset: 0 });
      assert.equal(reader.charactersRead(state()), PARAGRAPHS[0]!.length);
    });
  });

  describe("voices", () => {
    const pick = (
      list: ReaderVoice[],
      language: string | null,
      chosen?: string,
      script?: string,
    ) => reader.pickVoice(list, language, chosen, "en", script)?.id ?? null;

    it("never reads French with an English voice when a French one exists", () => {
      const installed = { ...ESTELLE, installed: true };
      assert.equal(pick([ZIRA, HORTENSE], "fr"), HORTENSE.id);
      assert.equal(pick([ZIRA, HORTENSE], "fr-CA"), HORTENSE.id);
      assert.equal(pick([ZIRA, HORTENSE, installed], "fr"), installed.id);
      assert.equal(
        pick([ZIRA, HORTENSE, installed], "fr", HORTENSE.id),
        HORTENSE.id,
        "the choice of the user comes first",
      );
      assert.equal(pick([ZIRA, ESTELLE], "fr"), null, "one to download");
      assert.equal(pick([ZIRA], "fr"), ZIRA.id, "there is nothing better");
      assert.equal(pick([], "fr"), null);
    });

    it("takes a voice of the interface when the language is not known", () => {
      assert.equal(pick([HORTENSE, ZIRA], null), ZIRA.id);
      assert.equal(pick([HORTENSE, ZIRA], null, HORTENSE.id), HORTENSE.id);
    });

    it("never takes a voice of another alphabet by itself", () => {
      const irina = voice("system:irina", "ru-RU");
      const huihui = voice("system:huihui", "zh-CN");
      const haruka = voice("system:haruka", "ja-JP");
      const all = [ZIRA, HORTENSE, irina, huihui];
      for (const [language, script] of [
        ["ru", "cyrl"],
        ["el", "grek"],
        ["ar", "arab"],
        ["zh", "hani"],
        ["", "cyrl"],
        ["", "zzzz"],
      ] as const)
        assert.equal(pick([ZIRA, HORTENSE], language, undefined, script), null);
      assert.equal(pick(all, "ru", undefined, "cyrl"), irina.id);
      assert.equal(pick(all, "zh", undefined, "hani"), huihui.id);
      assert.equal(pick([ZIRA, haruka], "zh", undefined, "hani"), null);
      // Nobody knows the language, but this voice has a sound for its letters.
      assert.equal(pick(all, "", undefined, "cyrl"), irina.id);
      assert.equal(pick(all, "uk", undefined, "cyrl"), irina.id);
      assert.equal(pick([irina], "fr"), null, "the other way round too");
      assert.equal(
        pick(all, "el", ZIRA.id, "grek"),
        ZIRA.id,
        "the user may choose any voice by hand",
      );
    });

    it("never takes an online voice by itself", () => {
      const online = voice("online:nova", "", { engine: "online" });
      assert.equal(pick([online], "fr"), null);
      assert.equal(pick([online, ZIRA], "fr"), ZIRA.id);
      assert.equal(pick([online, HORTENSE], "fr", online.id), online.id);
    });

    it("says that no voice is ready instead of reading", async () => {
      voices = [ZIRA, ESTELLE];
      await state().load();
      await state().openBook("a");
      assert.equal(state().voice, null);
      await state().play();
      assert.match(state().problem?.text ?? "", /No voice/);
      assert.deepEqual(called("reader_speak"), []);
      // The user installed one in the settings of the system.
      voices = [ZIRA, HORTENSE];
      await state().play();
      await settle();
      assert.equal(playing(), "playing");
      assert.equal(state().problem, null);
    });

    describe("a document no voice speaks", () => {
      const RUSSIAN = "Старый дом стоял в конце дороги. Там никто не жил.";
      const written = (text: string, language: string | null) => ({
        language,
        blocks: [{ kind: "paragraph" as const, text }],
      });
      const missing = () => reader.languageWithoutVoice(state());

      it("is not read by one of another alphabet, whatever the file says", async () => {
        // Many files say "en" whatever they are in.
        for (const language of ["ru", "en", null]) {
          library = [bookOf("a", written(RUSSIAN, language))];
          voices = [ZIRA, HORTENSE];
          await state().load();
          await state().openBook("a");
          assert.equal(state().voice, null, String(language));
          assert.equal(missing(), language === "ru" ? "ru" : "");
          await state().play();
          assert.match(state().problem?.text ?? "", /^No voice/);
          assert.doesNotMatch(state().problem?.text ?? "", /download/i);
          await state().exportAudio();
          assert.match(state().problem?.text ?? "", /^No voice/);
          assert.deepEqual(called("reader_speak"), []);
          assert.deepEqual(called("reader_export"), []);
          state().closeBook();
        }
      });

      it("is read by any voice the user chooses, and that one only for it", async () => {
        library = [
          bookOf("a", written(RUSSIAN, null)),
          bookOf("b", { language: null }),
          bookOf("c", written("Το παλιό σπίτι στο τέλος του δρόμου.", null)),
        ];
        await state().openBook("a");
        state().chooseVoice(HORTENSE.id);
        assert.equal(state().voice?.id, HORTENSE.id);
        assert.equal(missing(), null, "the user knows");
        assert.deepEqual(state().preferences.voices, { cyrl: HORTENSE.id });
        assert.deepEqual(
          reader.parseReaderPreferences(
            storage.get(reader.READER_PREFERENCES_KEY) ?? null,
          ).voices,
          { cyrl: HORTENSE.id },
        );
        await state().openBook("b");
        assert.equal(state().voice?.id, ZIRA.id, "as before");
        assert.equal(missing(), null);
        await state().openBook("c");
        assert.equal(state().voice, null, "another alphabet, another question");
        await state().openBook("a");
        assert.equal(state().voice?.id, HORTENSE.id);
      });

      it("is read by a voice of the same alphabet, and the page can say so", async () => {
        library = [bookOf("a", { language: "nl" })];
        voices = [HORTENSE, ZIRA];
        await state().load();
        await state().openBook("a");
        assert.equal(state().voice?.id, ZIRA.id);
        assert.equal(missing(), "nl");
        state().chooseVoice(ZIRA.id);
        assert.equal(missing(), null, "now it is a choice");
        // The user added one in the settings of the system.
        voices = [HORTENSE, ZIRA, voice("system:frank", "nl-NL")];
        state().setPreferences({ speed: 1 });
        reader.useReaderStore.setState({
          preferences: reader.parseReaderPreferences(null),
        });
        await state().load();
        assert.equal(state().voice?.id, "system:frank");
        assert.equal(missing(), null);
      });

      it("is not said to have none any more once it has one", async () => {
        library = [
          bookOf("a", written(RUSSIAN, "ru")),
          bookOf("b", written("Το παλιό σπίτι στο τέλος του δρόμου.", "el")),
        ];
        await state().openBook("a");
        await state().play();
        assert.match(state().problem?.text ?? "", /^No voice/);
        state().chooseVoice(ZIRA.id);
        assert.equal(state().problem, null, "the user chose one");

        await state().openBook("b");
        await state().exportAudio();
        assert.match(state().problem?.text ?? "", /^No voice/);
        voices = [ZIRA, voice("system:stefanos", "el-GR")];
        await state().load();
        assert.equal(state().voice?.id, "system:stefanos");
        assert.equal(state().problem, null, "the user added one to the system");
      });

      it("does not blame the voice before for the one just chosen", async () => {
        library = [bookOf("a", written(RUSSIAN, "ru"))];
        await state().openBook("a");
        state().chooseVoice(ZIRA.id);
        answers.reader_export = () => {
          throw "This voice cannot read this language. Choose another voice.";
        };
        await state().exportAudio();
        assert.match(state().problem?.text ?? "", /^This voice cannot read/);
        state().chooseVoice(HORTENSE.id);
        assert.equal(state().problem, null);
      });

      it("does not hide another problem when a voice is found", async () => {
        library = [bookOf("a", written(RUSSIAN, "ru"))];
        await state().openBook("a");
        answers.reader_remove_voices = () => {
          throw "The downloaded voices could not be deleted.";
        };
        voices = [ZIRA, voice("system:irina", "ru-RU")];
        await state().removeVoices();
        assert.equal(state().voice?.id, "system:irina");
        assert.match(state().problem?.text ?? "", /could not be deleted/);
      });

      it("is not said to be one when the voices are not known yet", async () => {
        assert.equal(missing(), null, "no document");
        reader.useReaderStore.setState({ voices: null });
        await state().openBook("a");
        assert.equal(missing(), null, "no voices yet");
      });
    });

    it("remembers one voice for each language", async () => {
      const paul = voice("system:paul", "fr-FR");
      voices = [ZIRA, HORTENSE, paul];
      await state().load();
      await openAndPlay();
      state().chooseVoice(paul.id);
      await settle();
      assert.equal(playing(), "playing");
      assert.equal(called("reader_speak").at(-1)?.voice, paul.id);
      await state().openBook("b");
      assert.equal(state().voice?.id, ZIRA.id);
      await state().openBook("a");
      assert.equal(state().voice?.id, paul.id);
      assert.deepEqual(state().preferences.voices, { fr: paul.id });
    });

    it("takes another voice when the language is corrected", async () => {
      await openAndPlay("b");
      assert.equal(state().voice?.id, ZIRA.id);
      await state().setLanguage("b", "fr");
      await settle();
      assert.equal(state().voice?.id, HORTENSE.id);
      assert.equal(state().book?.language, "fr");
      assert.equal(playing(), "playing");
      assert.equal(called("reader_speak").at(-1)?.voice, HORTENSE.id);
      state().pause();
      await state().setLanguage("b", "en");
      await settle();
      assert.notEqual(playing(), "playing", "it stays silent");
    });

    it("lets the user hear a voice, in its own language", async () => {
      await openAndPlay();
      state().setPreferences({ speed: 2, volume: 0.5 });
      calls = [];
      await state().previewVoice(ZIRA.id);
      assert.equal(playing(), "paused");
      assert.equal(state().previewing, ZIRA.id);
      const [request] = called("reader_speak");
      assert.equal(request?.voice, ZIRA.id);
      assert.match((request?.sentences as string[])[0]!, /^Hello/);
      assert.ok(
        (request?.generation as number) > Date.now() / 1000 + 1_000_000,
        "the player never cancels it",
      );
      const [sound] = FakeAudio.playing;
      assert.equal(sound?.playbackRate, 2);
      assert.equal(sound?.volume, 0.5);
      sound?.end();
      assert.equal(state().previewing, null);
      assert.equal(playing(), "paused", "the reading does not go on alone");
      assert.equal(state().voice?.id, HORTENSE.id, "nothing is chosen");

      await state().previewVoice(HORTENSE.id);
      const { sentences } = called("reader_speak").at(-1)!;
      assert.match((sentences as string[])[0]!, /^Bonjour/);
      assert.equal(FakeAudio.playing.length, 1);
      await state().previewVoice(HORTENSE.id);
      assert.equal(state().previewing, null, "the same button stops it");
      assert.equal(FakeAudio.playing.length, 0);
    });

    it("stops a sample for the reading, a dictation or another voice", async () => {
      await state().openBook("a");
      await state().previewVoice(ZIRA.id);
      desktop.setState({ recordingState: "recording" });
      assert.equal(state().previewing, null);
      assert.equal(FakeAudio.playing.length, 0);

      const late = held<ArrayBuffer>();
      answers.reader_speak = () => late.promise;
      const first = state().previewVoice(ZIRA.id);
      await settle();
      delete answers.reader_speak;
      await state().previewVoice(HORTENSE.id);
      late.resolve(speechFor(["Hello."]));
      await first;
      assert.equal(state().previewing, HORTENSE.id);
      assert.equal(FakeAudio.playing.length, 1, "the late one is dropped");
      await state().play();
      await settle();
      assert.equal(state().previewing, null);
      assert.equal(playing(), "playing");
      assert.equal(FakeAudio.playing.length, 1);
    });

    it("says why a sample cannot be heard", async () => {
      await state().previewVoice(ESTELLE.id);
      assert.deepEqual(called("reader_speak"), [], "not installed");
      answers.reader_speak = () => {
        throw "This voice is not installed any more.";
      };
      await state().previewVoice(ZIRA.id);
      assert.equal(state().previewing, null);
      assert.equal(
        state().problem?.text,
        "This voice is not installed any more.",
      );
    });

    it("downloads a voice and then uses it", async () => {
      await state().openBook("a");
      answers.reader_download_voice = () => {
        send("reader-voice-progress", {
          voice: ESTELLE.id,
          doneBytes: 400,
          totalBytes: 1_000,
        });
        assert.equal(state().downloading?.doneBytes, 400);
        voices = [ZIRA, HORTENSE, { ...ESTELLE, installed: true }];
        return null;
      };
      const download = state().downloadVoice(ESTELLE.id);
      assert.deepEqual(state().downloading, {
        voice: ESTELLE.id,
        doneBytes: 0,
        totalBytes: 1_000,
      });
      await download;
      assert.equal(state().downloading, null);
      assert.equal(state().voice?.id, ESTELLE.id);
      assert.equal(playing(), "idle");

      // Deleted again: the voice of the system takes over.
      voices = [ZIRA, HORTENSE, ESTELLE];
      await state().removeVoices();
      assert.equal(called("reader_remove_voices").length, 1);
      assert.equal(state().voice?.id, HORTENSE.id);
    });

    it("cancels a download, even when the cancel comes too early", async () => {
      const download = held<null>();
      answers.reader_download_voice = () => download.promise;
      const downloading = state().downloadVoice(ESTELLE.id);
      await settle();
      await state().cancelDownload();
      assert.equal(called("reader_cancel_voice_download").length, 1);
      const progress = { voice: ESTELLE.id, doneBytes: 1, totalBytes: 2 };
      send("reader-voice-progress", progress);
      send("reader-voice-progress", progress);
      await settle();
      assert.equal(
        called("reader_cancel_voice_download").length,
        2,
        "again, once it began",
      );
      download.reject("The voice download was cancelled.");
      await downloading;
      assert.equal(state().downloading, null);
      assert.equal(state().problem, null, "the user knows");
      assert.deepEqual(state().preferences.voices, {});
    });

    it("says why a download failed", async () => {
      answers.reader_download_voice = () => {
        throw "The disk is full.";
      };
      await state().downloadVoice(ESTELLE.id);
      assert.equal(state().problem?.text, "The disk is full.");
      assert.equal(state().downloading, null);
    });
  });

  describe("online voices", () => {
    const NOVA = "online:nova";
    function goOnline() {
      provider.setState({
        preferences: {
          ...provider.getState().preferences,
          tts: { provider: "openrouter", model: "some/tts" },
        },
        models: {
          ...NO_MODELS,
          openrouter: [
            {
              id: "some/tts",
              name: "Some",
              capabilities: ["tts"],
              voices: ["nova", "onyx"],
              formats: ["mp3"],
            },
          ],
        },
      });
      desktop.setState({ privacyLevel: "cloud" });
    }
    const online = () =>
      state().voices?.filter(({ engine }) => engine === "online") ?? [];

    it("are there in online mode only, and not chosen by themselves", async () => {
      await state().openBook("a");
      assert.equal(online().length, 0);
      goOnline();
      assert.deepEqual(
        online().map(({ id }) => id),
        [NOVA, "online:onyx"],
      );
      assert.equal(state().voice?.id, HORTENSE.id);
      await state().play();
      await settle();
      assert.deepEqual(called("provider_speak"), []);
    });

    it("read through the provider once the user chose one", async () => {
      goOnline();
      await state().openBook("a");
      state().chooseVoice(NOVA);
      await state().play();
      await settle();
      assert.equal(playing(), "playing");
      const [request] = called("provider_speak");
      assert.equal(request?.voice, "nova");
      assert.equal(request?.model, "some/tts");
      assert.equal(request?.responseFormat, "mp3");
      assert.equal(request?.text, "Le premier chapitre commence ici.");
      assert.deepEqual(called("reader_speak"), []);
    });

    it("send only the sample when the user tries one", async () => {
      goOnline();
      await state().openBook("a");
      await state().previewVoice(NOVA);
      assert.deepEqual(
        called("provider_speak").map(({ text }) => text),
        ["Hello, this is how I read your documents."],
      );
      assert.equal(state().voice?.id, HORTENSE.id);
      state().pause();
    });

    it("give way to a voice of this computer when online mode ends", async () => {
      goOnline();
      await state().openBook("a");
      state().chooseVoice(NOVA);
      await state().play();
      await settle();
      calls = [];
      desktop.setState({ privacyLevel: "local" });
      await settle();
      assert.equal(state().voice?.id, HORTENSE.id);
      assert.equal(playing(), "playing");
      assert.deepEqual(called("provider_speak"), [], "nothing more is sent");
      assert.equal(called("reader_speak")[0]?.voice, HORTENSE.id);
    });

    it("get no text when the user changes the voice at the last moment", async () => {
      goOnline();
      await state().openBook("a");
      state().chooseVoice(NOVA);
      const mode = held<null>();
      answers.set_online_enabled = () => mode.promise;
      await state().play();
      await settle();
      assert.equal(called("set_online_enabled").length, 1);
      state().chooseVoice(HORTENSE.id);
      delete answers.set_online_enabled;
      mode.resolve(null);
      await settle();
      assert.deepEqual(called("provider_speak"), []);
      assert.equal(playing(), "playing");
      assert.equal(
        called("set_online_enabled").at(-1)?.enabled,
        true,
        "the app is still in online mode",
      );
    });

    it("cannot be exported", async () => {
      goOnline();
      await state().openBook("a");
      state().chooseVoice(NOVA);
      await state().exportAudio();
      assert.match(state().problem?.text ?? "", /online voice/);
      assert.deepEqual(called("reader_export"), []);
    });
  });

  describe("the position", () => {
    const saved = () =>
      called("reader_save_position").map(({ position }) => position);
    const secondSentence = PARAGRAPHS[0]!.indexOf("Il a");
    const thirdSentence = PARAGRAPHS[0]!.indexOf("Et une");

    /** The first piece is over, and the next one is at its second sentence. */
    async function readOn() {
      FakeAudio.playing[0]!.end();
      await settle();
      assert.equal(at()?.offset, secondSentence);
    }

    it("is saved every few seconds while it reads, and no more", async () => {
      await openAndPlay();
      await readOn();
      assert.deepEqual(saved(), []);
      await wait(4_000);
      FakeAudio.playing[0]!.goTo(
        (thirdSentence - secondSentence) * 100 + 1_000,
      );
      assert.equal(at()?.offset, thirdSentence);
      assert.deepEqual(saved(), []);
      await wait(1_000);
      assert.deepEqual(saved(), [{ block: 0, offset: thirdSentence }]);
      assert.equal(
        called("reader_save_position")[0]?.charactersRead,
        thirdSentence,
      );
      assert.equal(state().books?.[0]?.charactersRead, thirdSentence);
      await wait(60_000);
      assert.equal(saved().length, 1, "not again without a change");
    });

    it("is saved at once on a pause, a stop, a close and a reload", async () => {
      const second = { block: 0, offset: secondSentence };
      const ends: [string, () => void][] = [
        ["pause", () => state().pause()],
        ["stop", () => state().stop()],
        ["close", () => state().closeBook()],
        ["reload", () => pageHides()],
      ];
      for (const [name, end] of ends) {
        library = [bookOf("a")];
        await openAndPlay();
        await readOn();
        calls = [];
        end();
        await settle();
        assert.deepEqual(saved(), [second], name);
        state().closeBook();
        await settle();
        assert.equal(saved().length, 1, `${name}, then nothing new`);
      }
    });

    it("is saved after a move in silence, when it stops there", async () => {
      await state().openBook("a");
      state().nextSentence();
      state().stop();
      await settle();
      assert.deepEqual(saved(), [{ block: 0, offset: secondSentence }]);
    });

    it("is sent one at a time, and only the newest one waits", async () => {
      await state().openBook("a");
      const first = held<null>();
      let busy = 0;
      answers.reader_save_position = () => {
        busy += 1;
        assert.equal(busy, 1, "one at a time");
        return first.promise.finally(() => (busy -= 1));
      };
      for (let block = 0; block < 3; block += 1) {
        state().seek({ block, offset: PARAGRAPHS[block]!.indexOf(". ") + 2 });
        state().stop();
      }
      await settle();
      assert.equal(saved().length, 1);
      first.resolve(null);
      await settle();
      assert.deepEqual(
        saved().map((position) => (position as Position).block),
        [0, 2],
      );
    });

    it("says nothing when a save fails, and makes up for it", async () => {
      await openAndPlay();
      await readOn();
      answers.reader_save_position = () => {
        throw "The disk is full.";
      };
      state().pause();
      await settle();
      assert.equal(saved().length, 1);
      assert.equal(state().problem, null);
      assert.equal(state().playerError, null);
      delete answers.reader_save_position;
      // The same place, after the document is closed.
      state().closeBook();
      await settle();
      assert.deepEqual(library[0]?.position, {
        block: 0,
        offset: secondSentence,
      });
    });

    it("does not come back to an old place after a failure", async () => {
      await state().openBook("a");
      const first = held<null>();
      answers.reader_save_position = () => first.promise;
      state().nextSentence();
      state().stop();
      await settle();
      state().nextSentence();
      state().stop();
      delete answers.reader_save_position;
      first.reject("The disk is full.");
      await settle();
      assert.equal(library[0]?.position.offset, thirdSentence);
      await state().openBook("b");
      await settle();
      assert.equal(library[0]?.position.offset, thirdSentence);
    });

    it("is there when a document is opened right after it was closed", async () => {
      await state().openBook("a");
      const slow = held<undefined>();
      state().nextSentence();
      answers.reader_save_position = (_, args) =>
        slow.promise.then(() => usual.reader_save_position!(args));
      state().closeBook();
      const again = state().openBook("a");
      await settle();
      assert.deepEqual(called("reader_open_book").length, 1, "it waits");
      slow.resolve(undefined);
      await again;
      assert.equal(at()?.offset, secondSentence);
    });

    it("belongs to its own document when another one opens", async () => {
      await openAndPlay();
      await readOn();
      calls = [];
      await state().openBook("b");
      await wait(60_000);
      assert.deepEqual(
        called("reader_save_position").map(({ id }) => id),
        ["a"],
      );
      assert.deepEqual(library.find(({ id }) => id === "b")?.position, {
        block: 0,
        offset: 0,
      });
      assert.equal(playing(), "idle");
    });

    it("is the last one heard, when an import takes over", async () => {
      await openAndPlay();
      const save = held<unknown>();
      answers.reader_save_book = () => save.promise;
      const importing = state().importText(FRENCH);
      await settle();
      await readOn();
      assert.equal(playing(), "playing", "it goes on until then");
      save.resolve(summaryOf(bookOf("new")));
      await importing;
      await settle();
      assert.equal(state().book?.id, "new");
      assert.equal(playing(), "idle");
      assert.equal(FakeAudio.playing.length, 0);
      assert.deepEqual(called("reader_save_position"), [
        {
          id: "a",
          position: { block: 0, offset: secondSentence },
          charactersRead: secondSentence,
        },
      ]);
    });

    it("on its way does not come after the document is deleted", async () => {
      await openAndPlay();
      await readOn();
      const slow = held<undefined>();
      answers.reader_save_position = (_, args) =>
        slow.promise.then(() => usual.reader_save_position!(args));
      const deleted = state().deleteBook("a");
      await settle();
      assert.deepEqual(called("reader_delete_book"), []);
      slow.resolve(undefined);
      await deleted;
      await wait(60_000);
      assert.equal(calls.at(-1)?.[0], "reader_delete_book");
      assert.equal(state().problem, null);
    });
  });

  describe("the export", () => {
    it("writes the whole document with the voice in use", async () => {
      await state().openBook("a");
      answers.reader_export = () => {
        send("reader-export-progress", { done: 1, total: 3, skipped: 0 });
        assert.deepEqual(state().exporting, { done: 1, total: 3, skipped: 0 });
        return "C:/Downloads/Livre a.ogg";
      };
      await state().exportAudio();
      const [request] = called("reader_export");
      assert.equal(request?.voice, HORTENSE.id);
      assert.equal(
        (request?.pieces as string[][]).flat().join(" "),
        PARAGRAPHS.join(" "),
      );
      assert.equal(state().exportedTo, "C:/Downloads/Livre a.ogg");
      assert.equal(state().exporting, null);
    });

    it("tells how many sentences the voice could not say", async () => {
      await state().openBook("a");
      answers.reader_export = () => {
        send("reader-export-progress", { done: 3, total: 3, skipped: 2 });
        return "C:/Downloads/Livre a.ogg";
      };
      await state().exportAudio();
      assert.equal(state().exportSkipped, 2);

      answers.reader_export = () => "C:/Downloads/Livre a (2).ogg";
      await state().exportAudio();
      assert.equal(state().exportSkipped, 0);
    });

    it("never sends a sentence the native side refuses", async () => {
      const text = `Nom : ${"_".repeat(13_000)}`;
      library = [bookOf("a", { blocks: [{ kind: "paragraph", text }] })];
      await state().openBook("a");
      await state().exportAudio();
      const pieces = called("reader_export")[0]?.pieces as string[][];
      assert.match(pieces[0]![0]!, /^Nom : _+$/);
      assert.ok(pieces.flat().join("").length <= 400);
    });

    it("stops when the user cancels, without an error", async () => {
      await state().openBook("a");
      const file = held<string>();
      answers.reader_export = () => file.promise;
      const exporting = state().exportAudio();
      await settle();
      await state().cancelExport();
      send("reader-export-progress", { done: 0, total: 3, skipped: 0 });
      await settle();
      assert.equal(called("reader_cancel_export").length, 2);
      file.reject("The export was cancelled.");
      await exporting;
      assert.equal(state().exporting, null);
      assert.equal(state().exportedTo, null);
      assert.equal(state().problem, null);
    });
  });

  describe("before everything is deleted", () => {
    /** As the page of the settings does it. */
    async function deleteAll() {
      const { problems } = await privacy.deleteAllLocalData(nativeProviderCall);
      assert.deepEqual(problems, []);
      await settle();
    }
    /** What was asked of the native side until this command. */
    const before = (command: string) => {
      const names = calls.map(([name]) => name);
      return names.slice(0, names.indexOf(command));
    };

    it("falls silent and forgets the document, without saving a place", async () => {
      await openAndPlay();
      FakeAudio.playing[0]!.end();
      await settle();
      assert.equal(playing(), "playing");
      calls = [];
      await deleteAll();
      assert.equal(FakeAudio.playing.length, 0);
      assert.equal(playing(), "idle");
      assert.equal(state().book, null);
      assert.equal(state().books, null, "to be asked for again");
      assert.equal(state().voice, null);
      pageHides();
      await wait(60_000);
      assert.deepEqual(called("reader_save_position"), []);
    });

    it("cancels the sentences the voice is busy with", async () => {
      await state().openBook("a");
      answers.reader_speak = () => new Promise(() => undefined);
      await state().play();
      await settle();
      assert.equal(playing(), "preparing");
      await deleteAll();
      assert.ok(before("reader_purge_books").includes("reader_cancel_speech"));
      assert.equal(playing(), "idle");
    });

    it("forgets the export, whatever it still says", async () => {
      await state().openBook("a");
      const file = held<string>();
      answers.reader_export = () => file.promise;
      const exporting = state().exportAudio();
      await settle();
      send("reader-export-progress", { done: 1, total: 3, skipped: 0 });
      assert.deepEqual(state().exporting, { done: 1, total: 3, skipped: 0 });
      await deleteAll();
      assert.equal(state().exporting, null);
      send("reader-export-progress", { done: 2, total: 3, skipped: 0 });
      assert.equal(state().exporting, null, "a late word changes nothing");
      file.reject("The export was cancelled.");
      await exporting;
      assert.equal(state().exportedTo, null);
      assert.equal(state().problem, null);
    });

    it("does not start an export that was being prepared", async () => {
      await state().openBook("a");
      const exporting = state().exportAudio();
      await deleteAll();
      await exporting;
      assert.deepEqual(called("reader_export"), []);
      assert.equal(state().exporting, null);
    });

    it("brings no document back from an import on its way", async () => {
      const save = held<unknown>();
      answers.reader_save_book = () => save.promise;
      const importing = state().importText(FRENCH);
      await settle();
      await deleteAll();
      assert.equal(state().importing, null);
      library.push(bookOf("late"));
      save.resolve(summaryOf(bookOf("late")));
      await importing;
      assert.deepEqual(called("reader_delete_book"), [{ id: "late" }]);
      assert.equal(state().book, null);
      assert.equal(state().problem, null);
    });
  });

  it("says a failure in French when the interface is French", async () => {
    setLocale("fr");
    answers.reader_list_books = () => {
      // A sentence the app already knows in French.
      throw "There is no playback device to record.";
    };
    await state().load();
    assert.ok(state().problem?.text);
    assert.notEqual(
      state().problem?.text,
      "There is no playback device to record.",
    );
  });
});

describe("saved preferences", () => {
  const usual = {
    speed: 1,
    volume: 1,
    voices: {},
    textSize: 19,
    follow: true,
  };
  let parse: Store["parseReaderPreferences"];
  before(async () => {
    parse = (await import("./readerStore")).parseReaderPreferences;
  });

  it("are the usual ones when nothing useful was saved", () => {
    for (const raw of [null, "", "no json", "null", "3", "[]", '{"speed":"2"}'])
      assert.deepEqual(parse(raw), usual, String(raw));
  });

  it("keep what is right and leave out the rest", () => {
    const voices = { fr: "system:hortense", "": "x", FR: "y", de: 3 };
    assert.deepEqual(
      parse(JSON.stringify({ speed: 2.5, volume: 7, voices, textSize: 24 })),
      {
        ...usual,
        speed: 2.5,
        textSize: 24,
        voices: { fr: "system:hortense", "": "x" },
      },
    );
  });
});
