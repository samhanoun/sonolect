import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import type { CalendarEvent } from "../../src/calendar";
import type { CalendarState } from "../../src/calendarNative";
import type { Book, ReaderVoice } from "../../src/reader/types";

export type MockCapture = {
  id: string;
  createdAtMs: number;
  durationMs: number;
  transcript: string | null;
  error: string | null;
  language: string | null;
  segments?: {
    startMs: number;
    endMs: number;
    text: string;
    speaker?: string;
    track?: string;
  }[];
  /** False for a note that came through sync: it has no recording here. */
  hasAudio?: boolean;
  title?: string;
  origin?: string;
  conflictOf?: string;
  hlc?: { t: number; c: number; d: string };
  /** A pinned recording is never deleted by the retention setting. */
  pinned?: boolean;
  /** What only this computer knows, as local_history.rs keeps it. */
  kind?: "dictation" | "recording" | "file" | "call";
  /** What the user wrote during a call. */
  ownNotes?: string;
  /** The event of the calendar that a call belongs to. */
  event?: CalendarEvent;
  addedAtMs?: number;
  composed?: boolean;
  finalText?: string;
  finalIsOlder?: boolean;
  app?: string;
  outcome?: "pasted" | "copied";
  writing?: string;
  byProgram?: boolean;
  asCommand?: boolean;
  words?: number;
  tookOver?: boolean;
  refinedText?: string;
  /** All languages in it, if there are several, and whether the text is a
   * translation of them by the speech model. */
  languages?: string[];
  inEnglish?: boolean;
  previous?: {
    transcript: string;
    refinedText?: string;
    finalIsOlder?: boolean;
    final?: { text?: string; writing?: string; words?: number };
  };
  /** Its tags and its summary, among what syncs. */
  extra?: { dictated?: boolean; tags?: string[]; summary?: unknown };
};

/** A note of the page "Notes". */
export type MockNote = {
  id: string;
  text: string;
  createdAtMs: number;
  updatedAtMs: number;
  tags?: string[];
};

/** Something in the trash, and when it was deleted. */
export type MockTrashed = { deletedAtMs: number } & (
  | { capture: MockCapture; note?: undefined }
  | { note: MockNote; capture?: undefined }
);

/** The speech services, and the user's own server among them. */
export type MockSpeechServices = {
  /** The providers that have a key already. */
  keys?: string[];
  /** The models of the server at any address. Absent: nobody answers. */
  serverModels?: string[];
  /** How long the own server takes to answer. */
  serverTakesMs?: number;
  /** Why the test of a service fails. Absent: it works. */
  testFails?: string;
  /** true: the local model has to do the recordings. */
  tookOver?: boolean;
};

/** The calendar of the user, and what choosing another one gives. */
export type MockCalendar = {
  /** The one that is used already. None by default. */
  used?: CalendarState;
  /** Its text, in the .ics format. */
  text?: string;
  /** Why it cannot be read, or an address not be used. */
  fails?: string;
};

/** Commands the `hold` option can stop halfway. */
export type HeldCommand =
  | "download_local_model"
  | "download_speaker_model"
  | "detect_speakers"
  | "capture_finish"
  | "call_finish"
  | "calendar_read"
  | "retry_local_capture"
  | "transcribe_audio"
  | "audio_file_transcribe"
  | "reader_save_book"
  | "reader_speak"
  | "reader_download_voice"
  | "reader_export"
  | "text_engine_run"
  | "update_failed"
  | "update_look"
  | "list_local_captures"
  | "save_summary"
  | "add_local_transcripts"
  | "update_local_capture"
  | "insert_text_into_active_app"
  | "notes_folder_read";

/** A request the page sends to the sync server, answered by the test. */
export type MockSyncRequest = {
  method: "GET" | "POST" | "DELETE";
  path: string;
  headers: Record<string, string>;
  body?: string;
};

/** The function a test exposes to answer the page's sync requests. */
export const SYNC_REQUEST_HOOK = "__sonolectE2eSyncRequest";

/** Where the mock keeps the native sync key and state across a reload (session storage). */
export const SYNC_NATIVE_KEY = "__sonolectE2eSyncNative";

/** The sync key and state the native side holds now. */
export function nativeSyncState(page: Page) {
  return page.evaluate((key) => {
    const saved = JSON.parse(window.sessionStorage.getItem(key) ?? "null") as {
      key: string | null;
      state: [string, string][];
    } | null;
    return { key: saved?.key ?? null, stateKeys: saved?.state.length ?? 0 };
  }, SYNC_NATIVE_KEY);
}

/** What the native side says about the graphics cards. */
export type MockGraphicsCards = {
  names: string[];
  chosen: string | null;
  problem: "failed" | "noRoom" | "stopped" | "restart" | null;
};

/** What the reader finds on this computer: its voices and its documents. */
export type MockReader = {
  /** One French and one English system voice by default. */
  voices?: ReaderVoice[];
  /** The documents already in the library, last opened first. */
  books?: Book[];
  /** How long a voice takes to say a sentence, whatever its length. */
  sentenceMs?: number;
  /** The voice fails on the sentences that hold this text. */
  failOn?: string;
};

/** The call that is recorded here: there is one at a time. */
export const CALL_ID = "1700000000009-1";

/** An audio or video file on the user's computer. */
export type MockFile = { id: string; name: string; sizeBytes: number };

/** A model that cleans up and rewrites texts, as Ollama lists it. */
export type MockTextModel = {
  id: string;
  /** It runs on somebody else's computer. */
  online?: boolean;
  /** Whether it understands pictures. */
  sees?: boolean;
};

/** One answer of the text model in a conversation with the assistant. */
export type MockChatAnswer = {
  /** What it tells while it works. */
  tells?: ({ doing: string } | { text: string })[];
  text?: string;
  complete?: boolean;
  /** The tools it asks for, with their arguments. */
  asks?: { name: string; arguments: unknown }[];
  withoutTools?: boolean;
  /** Why there is no answer. */
  fails?: string;
  /** true: it goes on until it is cancelled. */
  endless?: boolean;
};

/** Gets what a page sends to another window, when a test exposes it. */
export const EMIT_HOOK = "__sonolectE2eEmitTo";

/**
 * Answers what is about notes for several pages alike, when a test exposes it
 * (see `support/notes.ts`).
 */
export const NOTES_HOOK = "__sonolectE2eNotes";

/** What GitHub has to offer. */
export type MockUpdate =
  | { state: "newest" }
  | { state: "unknown" }
  | { state: "ready"; version: string; notes: string }
  | { fails: string };

export type MockTauriCall = { command: string; args: unknown };

/** Who speaks from `startMs` to `endMs`, as speaker detection reports it. */
export type MockSpeakerTurn = {
  startMs: number;
  endMs: number;
  speaker: number;
};

/** A voice of the operating system, for the reader. */
export const systemVoice = (name: string, language: string): ReaderVoice => ({
  id: `system:${name}`,
  name,
  language,
  engine: "system",
  installed: true,
  downloadBytes: 0,
});

const toneWav = readFileSync(
  new URL("../fixtures/tone.wav", import.meta.url),
).toString("base64");
/** The same tone as the app compresses it. */
const toneOpus = readFileSync(
  new URL("../fixtures/tone.opus", import.meta.url),
).toString("base64");

/**
 * Makes the page believe it runs inside the desktop app: native commands are
 * answered from an in-page library of saved recordings, and every recording
 * plays the one-second tone fixture. A compressed recording sends it as Ogg
 * Opus when the page asks for Ogg, as the app does, and as WAV otherwise.
 *
 * Live recordings are imitated too: audio sent with `capture_append` is
 * counted, and every three seconds of it produces one segment of live text
 * ("Part 1.", "Part 2." and so on) as a `capture-partial` event. A piece is
 * 16 kHz mono unless its headers give another rate and channel count, as a
 * high-quality recording's do; such a recording is kept as Opus once it ends.
 * `read_local_capture_audio` with the format "file" sends what a recording
 * is kept as: Ogg Opus once compressed, WAV before.
 *
 * With `recorderLimitMs`, the recorder is full after that much audio and
 * refuses more, as the real one does after four hours.
 *
 * `transcribe_audio` (the short path, for a recording the live recorder did
 * not take) has no speech model either, unless `transcribeAudio` gives the
 * text it hears: it then saves the recording and answers with its id.
 *
 * `compress_local_captures` compresses each saved recording once and reports
 * what that freed; `compressed` lists recordings that already are. With
 * `unplayableOpus`, the Ogg Opus audio sent is damaged, so the page cannot
 * play it, as in a webview without Opus. With `holdWavReads`, audio asked for
 * as WAV is only sent once `releaseHeldReads` is called, as a long compressed
 * recording takes a while to decode. Pasting into another app always
 * succeeds.
 *
 * With `systemAudio`, the computer's sound can be recorded: once started it
 * adds a second of audio to the live recording every 100 ms, with a level.
 *
 * With `sync`, the build has a sync server: the sync key, the sync state and
 * the notes are kept in the page as the native side keeps them, and each
 * `sync_request` goes to the function the test exposed as
 * `SYNC_REQUEST_HOOK` (sync-core's memory server, say). Without it the
 * build has no sync, as by default.
 *
 * Speaker detection answers with `speakerTurns` for the recording it is
 * about, after reporting progress. With `speakerModel: false` the speaker
 * model has to be downloaded first. A command named in `hold` stops halfway
 * until `releaseNative` lets it finish; a held detection also ends when it
 * is cancelled.
 *
 * The reader keeps the documents it is given, and its voices say each sentence
 * as `sentenceMs` of silence. A download of a voice and an export report half
 * of their progress, then can be held; both end when they are cancelled.
 *
 * `audio_files_pick` answers with `pickedFiles`. A file is transcribed as a
 * recording of its own, beside a live one: `fileSeconds` of it, one part
 * every three seconds, saved under its name. One called "broken" cannot be
 * read. `hold` stops it after its first part.
 *
 * With `textModels`, a text model server runs on this computer and answers
 * every request with `textAnswer`. Without them there is none. The assistant
 * gets one answer of `chat` after the other, and the last one again and
 * again; its tools get what `library` has for them.
 *
 * Transcribing a recording again reports half of its progress. Held, it waits
 * there until it is released or stopped. It gives `heardAgain`.
 *
 * What is deleted goes to the trash, which begins with `trash`; `usage` are
 * the numbers that were counted before. Without it they begin with the
 * library.
 *
 * With `models`, only these speech models are on this computer: an empty list
 * is a computer where Sonolect was never used. A download reports its
 * progress. With `keepSettings`, the settings survive a reload of the page.
 *
 * A call is recorded as `CALL_ID` until it is stopped. What is heard, and the
 * levels, come from the test with `emitNativeEvent` ("capture-partial" and
 * "call-state"); at the end the call has the segments that were sent.
 *
 * The file dialog for calendars answers with "Work.ics". Any address gives a
 * calendar, unless it `fails`. As in the app, only its host is told, and one
 * that is read online is left alone while "Local only" is on.
 *
 * A search for updates finds `update`, or that this is the newest version.
 *
 * The dictation shortcuts register with the global-shortcut plugin as they
 * do in the app; `pressShortcut` fires them.
 */
export async function installMockTauri(
  page: Page,
  captures: MockCapture[],
  options: {
    /** false: the recorder cannot start, as when no speech model is installed. */
    recorder?: boolean;
    /** The recorder takes this much audio, then refuses more. */
    recorderLimitMs?: number;
    /** What `transcribe_audio` hears in a recording (see above). */
    transcribeAudio?: string;
    /** true: this computer's sound can be recorded. */
    systemAudio?: boolean;
    /** true: this build syncs notes (see above). */
    sync?: boolean;
    /** Recordings already kept as Opus. */
    compressed?: string[];
    /** true: the Ogg Opus audio sent cannot be played. */
    unplayableOpus?: boolean;
    /** true: audio asked for as WAV waits for `releaseHeldReads`. */
    holdWavReads?: boolean;
    /** false: the speaker model is not on this computer yet. */
    speakerModel?: boolean;
    /** Who speaks when in each saved recording, by its id. */
    speakerTurns?: Record<string, MockSpeakerTurn[]>;
    /** The graphics cards speech can run on. None by default. */
    graphicsCards?: MockGraphicsCards;
    /** These cards cannot run the model once they are chosen. */
    failingCards?: string[];
    /** The files the user picks in the system's dialog. */
    pickedFiles?: MockFile[];
    /** How long each audio file is, in seconds. */
    fileSeconds?: number;
    /** These commands stop halfway until `releaseNative` lets them finish. */
    hold?: HeldCommand[];
    /** The voices and documents of the reader (see above). */
    reader?: MockReader;
    /** The text models on this computer. None by default. */
    textModels?: MockTextModel[];
    /** What the text model answers. Of several, as for `selection`. */
    textAnswer?: string | string[];
    /** Its answers are too long, and end before they are over. */
    textCut?: boolean;
    chat?: MockChatAnswer[];
    library?: Record<string, unknown>;
    /**
     * What is selected in the app in front. Nothing by default. Of several,
     * one is read after the other, and the last one again and again.
     */
    selection?: string | string[];
    /** Why the first selection cannot be read. */
    selectionFails?: string;
    /** Why no picture can be taken of the window in front. */
    pictureFails?: string;
    /** What the speech model writes at the beginnings of speech, one by one. */
    heardStarts?: {
      text?: string;
      starts?: boolean;
      far?: number;
      /** Why it writes nothing. */
      fails?: string;
    }[];
    /** true: a part of each recording is not understood. */
    partMissing?: boolean;
    /** Why a dictation cannot be transcribed. Its recording is kept. */
    speechFails?: string;
    /** What is heard in a recording that is transcribed again. */
    heardAgain?: string;
    /** The text model does not stop when it is told to. */
    answersAnyway?: boolean;
    /** Why the first summary cannot be saved. The next one can. */
    summaryFails?: string;
    /** The languages it hears then, when there are several. */
    heardLanguages?: string[];
    notes?: MockNote[];
    /** What any of them was before, the newest first. */
    noteVersions?: { atMs: number; text: string }[];
    trash?: MockTrashed[];
    usage?: unknown;
    /** What was copied last, as a snippet may ask for it. Nothing by default. */
    copied?: string;
    speechServices?: MockSpeechServices;
    /** false: windows cannot be placed here, as on Wayland. */
    placesWindows?: boolean;
    /** The speech model in memory at the start. */
    modelNow?: { path: string; state: string } | null;
    /** The speech models that are installed. The small one by default. */
    models?: string[];
    /** true: a reload of the page keeps the settings. */
    keepSettings?: boolean;
    /** What a search for updates finds, or why it fails. */
    update?: MockUpdate;
    /** The version that the restart before this one did not bring. */
    updateFailed?: string;
    /** The calendar that gives calls their titles. None by default. */
    calendar?: MockCalendar;
    /** The page before this one crashed, maybe with a recording. */
    lostPage?: { recording: boolean; call?: boolean; files?: boolean };
    /** The app in front says that a password goes into its field. */
    passwordField?: boolean;
    /** The Markdown files of the folder the user picks, by their place in it. */
    notesFolder?: Record<string, string>;
    /** On a Mac: what the user allowed so far. Opening its settings allows it. */
    macAccess?: "missing" | "allowed";
  } = {},
) {
  await page.addInitScript(
    ({
      captures,
      toneWav,
      toneOpus,
      recorder,
      recorderLimitMs,
      transcribeAudio,
      systemAudio,
      sync,
      syncHook,
      syncNativeKey,
      compressedIds,
      unplayableOpus,
      holdWavReads,
      speakerModel,
      speakerTurns,
      graphicsCards,
      failingCards,
      pickedFiles,
      fileSeconds,
      hold,
      reader,
      textModels,
      textAnswer,
      textCut,
      chat,
      library: found,
      emitHook,
      notesHook,
      noteVersions,
      selection,
      selectionFails,
      pictureFails,
      heardStarts,
      partMissing,
      speechFails,
      heardAgain,
      heardLanguages,
      answersAnyway,
      summaryFails,
      notes: writtenNotes,
      trash: trashed,
      usage: counted,
      copied,
      speechServices,
      placesWindows,
      modelNow,
      models,
      keepSettings,
      update,
      updateFailed,
      calendar,
      lostPage,
      passwordField,
      macAccess,
      notesFolder,
      callId,
    }) => {
      if (!keepSettings || !window.sessionStorage.getItem("__sonolectE2eOn"))
        window.localStorage.clear();
      window.sessionStorage.setItem("__sonolectE2eOn", "1");
      const installed = new Set(models);
      const modelFile = (id: string) => `ggml-${id}.bin`;
      const PARAKEET = "parakeet-tdt-0.6b-v3-q4_k";
      /** As model_file.rs: Whisper hears all, and can be told what to expect. */
      const canDo = (id: string) => ({
        languages: id.includes(PARAKEET)
          ? "bg hr cs da nl en et fi fr de el hu it lv lt mt pl pt ro sk sl es sv ru uk".split(
              " ",
            )
          : null,
        takesHints: !id.includes(PARAKEET),
        translates: /base|small/.test(id),
        layers: id.includes("base")
          ? 6
          : id.includes("small")
            ? 12
            : id.includes(PARAKEET)
              ? 0
              : 32,
      });
      const modelSizes: Record<string, number> = {
        "base-q8_0": 81_768_585,
        "small-q8_0": 264_464_607,
        [PARAKEET]: 415_611_879,
        "large-v3-turbo-q5_0": 574_041_195,
      };
      /** What stopped downloads have left, in bytes. */
      const partial = new Map<string, number>();
      let modelStopped = false;
      let stoppedAttempt: unknown;
      const OWN_MODEL = "D:/models/ggml-own.bin";
      const keys = new Set(speechServices.keys);
      // The one of an own server is saved together with its address.
      const keyName = ({ provider, address }: Record<string, unknown>) =>
        [provider, address].filter(Boolean).join(" ");
      const library = structuredClone(captures);
      const notes = structuredClone(writtenNotes);
      const trash = structuredClone(trashed);
      /** The numbers that stay, as usage.rs keeps them. */
      let usage = counted as {
        sinceMs?: number;
        days: Record<
          string,
          {
            dictations: number;
            words: number;
            said: number;
            speakingMs: number;
            apps: Record<string, { dictations: number; words: number }>;
            languages: Record<string, { dictations: number; words: number }>;
            hours: Record<string, number>;
          }
        >;
      } | null;
      const countedIds = new Set<string>();
      const stoppedAttempts = new Set<string>();
      /** Recordings and notes that have tags, also in the trash. */
      const tagged = () => [
        ...library.map((item) => {
          item.extra ??= {};
          return item.extra;
        }),
        ...notes,
        ...trash.map(({ capture, note }) => {
          if (note) return note;
          capture.extra ??= {};
          return capture.extra;
        }),
      ];
      const same = (one: string, other: string) =>
        one.toLowerCase() === other.toLowerCase();
      /** As usage.rs: a dictation with a text of its own. */
      const counts = ({ kind, conflictOf, transcript }: MockCapture) =>
        kind === "dictation" && !conflictOf && Boolean(transcript?.trim());
      // What the native side keeps for sync: the key, the state files. The
      // app's own data survives a reload, so they are kept in the tab's
      // session storage (the page's localStorage is cleared above).
      const saved = JSON.parse(
        window.sessionStorage.getItem(syncNativeKey) ?? "null",
      ) as { key: string | null; state: [string, string][] } | null;
      const syncKey: { value: string | null } = { value: saved?.key ?? null };
      const syncState = new Map<string, string>(saved?.state ?? []);
      const keepSync = () =>
        window.sessionStorage.setItem(
          syncNativeKey,
          JSON.stringify({ key: syncKey.value, state: [...syncState] }),
        );
      type Hlc = { t: number; c: number; d: string };
      const sameHlc = (a?: Hlc, b?: Hlc) =>
        a === undefined || b === undefined
          ? a === b
          : a.t === b.t && a.c === b.c && a.d === b.d;
      const syncable = (id: unknown) =>
        library.find((item) => item.id === id && item.transcript !== null);
      const expectedHere = (
        local: (typeof library)[number] | undefined,
        expected: { exists: boolean; hlc?: Hlc },
      ) =>
        local === undefined
          ? !expected.exists
          : expected.exists && sameHlc(local.hlc, expected.hlc);
      /** Recordings already turned into Opus. */
      const compressed = new Set<string>(compressedIds);
      const calls: { command: string; args: unknown }[] = [];
      /** WAV reads waiting to be answered, with `holdWavReads`. */
      const heldReads: (() => void)[] = [];
      const bytes = (base64: string) =>
        Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)).buffer;
      const audio = (id: unknown, format: unknown) => {
        format ??= "wav";
        if (format !== "wav" && format !== "ogg" && format !== "file")
          throw "Invalid audio format.";
        if (format === "wav" || !compressed.has(id as string))
          return bytes(toneWav);
        // Ogg's signature and nothing a decoder can use.
        if (unplayableOpus)
          return new TextEncoder().encode("OggS" + "\0".repeat(60)).buffer;
        return bytes(toneOpus);
      };
      // Event plumbing, as @tauri-apps/api/event expects it.
      const callbacks = new Map<number, (message: unknown) => void>();
      const listeners = new Map<number, { event: string; handler: number }>();
      let nextId = 1;
      const emit = (event: string, payload: unknown) => {
        for (const [id, listener] of listeners)
          if (listener.event === event)
            callbacks.get(listener.handler)?.({ event, id, payload });
      };
      /** What the test sent before anybody listened, in its order. */
      let early: { event: string; tell: () => void }[] = [];
      const tellEarly = (event: string) => {
        const now = early.filter((one) => one.event === event);
        early = early.filter((one) => one.event !== event);
        for (const { tell } of now) tell();
      };
      type Segment = { startMs: number; endMs: number; text: string };
      /** `bytes` counts the audio as 16 kHz mono 16-bit, 32 bytes a ms. */
      let live:
        | { id: string; bytes: number; segments: Segment[]; high: boolean }
        | undefined;
      /** The one that was cancelled last, while that can be undone. */
      let cancelled: typeof live;
      /** The call that is recorded, with what was heard so far. */
      let call:
        | {
            segments: NonNullable<MockCapture["segments"]>;
            notes: string;
            startedAt: number;
            longestMinutes: number;
            provider: string | undefined;
            event?: CalendarEvent | undefined;
          }
        | undefined;
      /** Which calendar is used. */
      let calendarUsed = calendar.used ?? null;
      let online = false;
      /** Its last words were not waited for. */
      let callGivenUp = false;
      const INTERRUPTED = "Processing was interrupted. Retry this recording.";
      /** The audio files the page knows of. */
      const fileNames = new Map(pickedFiles.map(({ id, name }) => [id, name]));
      const cancelledFiles = new Set<string>();
      /** The dictation shortcuts, by accelerator, as the app registered them. */
      const shortcuts = new Map<string, { channel: number; next: number }>();
      const BYTES_PER_PART = 3 * 32000;
      const hear = (final: boolean) => {
        if (!live) return;
        const heard: Segment[] = [];
        const whole = Math.floor(live.bytes / BYTES_PER_PART);
        const parts =
          final && live.bytes > whole * BYTES_PER_PART ? whole + 1 : whole;
        for (let part = live.segments.length; part < parts; part++)
          heard.push({
            startMs: part * 3000,
            endMs: Math.min((part + 1) * 3000, Math.round(live.bytes / 32)),
            text: `Part ${part + 1}.`,
          });
        if (!heard.length) return;
        live.segments.push(...heard);
        emit("capture-partial", { captureId: live.id, segments: heard });
      };
      let systemFeed: ReturnType<typeof setInterval> | undefined;
      let withWindows = false;
      let aiTools = { enabled: false, dictations: false };
      type Program = {
        id: string;
        path: string;
        each: boolean;
        found: boolean;
        changed: boolean;
      };
      let ownPrograms: Program[] = [];
      /** The dialog names another file each time. */
      const scripts = ["my words.ps1", "to list.exe"];
      Object.assign(window, {
        // What happens to the files outside of Sonolect.
        __sonolectE2ePrograms: (change: Partial<Program>) => {
          ownPrograms = ownPrograms.map((one) => ({ ...one, ...change }));
        },
      });
      let chatRound = 0;
      let cancelChat: () => void = () => undefined;
      /** The bubble's edge on every screen, or null once it was dragged. */
      let bubbleEdge: string | null = "bottom";
      let bubbleFollows = "window";
      let log = [
        "Sonolect 0.1.0, Windows 11 build 26100.4061, x86_64",
        "Report made 2026-11-20 09:31 UTC. All times are in UTC.",
        "",
        "2026-11-20 09:30:01.120  start  version=0.1.0",
        '2026-11-20 09:30:04.871  speech model loaded  on="graphics card"  mb=574  ms=850',
        "2026-11-20 09:31:02.310  dictation  speech_ms=4200  wait_ms=240",
        "2026-11-20 09:31:02.402  pasted  ms=38",
        "",
      ].join("\n");
      // What the speaker model download weighs.
      const SPEAKER_MODEL_BYTES = 28_281_165;
      let speakerModelReady = speakerModel;
      /** What a stopped download has left, in bytes. */
      let speakerModelPart = 0;
      /** As speakers.rs: a stop that comes before its download counts too. */
      let stoppedSpeakerModel: unknown;
      let detectionCancelled = false;
      /** The jobs of the text model that were given up. */
      const cancelledRuns = new Set<string>();
      /** Held commands that wait halfway, with what lets each one finish. */
      const waiting = new Map<string, { job: unknown; go: () => void }[]>();
      let selectionRound = 0;
      let pictureRound = 0;
      const halfway = (command: string, job?: unknown) =>
        hold.includes(command as (typeof hold)[number])
          ? new Promise<void>((go) =>
              waiting.set(command, [
                ...(waiting.get(command) ?? []),
                { job, go },
              ]),
            )
          : undefined;
      /** Those of one job, or all of them. */
      const release = (command: string, job?: unknown) => {
        const held = waiting.get(command) ?? [];
        const others = held.filter(
          (one) => job !== undefined && one.job !== job,
        );
        if (others.length) waiting.set(command, others);
        else waiting.delete(command);
        for (const one of held) if (!others.includes(one)) one.go();
      };
      // The reader (reader_books.rs and reader_voices.rs).
      const readerCancelled = { speech: 0, download: false, export: false };
      /** A silent WAV: 8 kHz, one byte for each sample. */
      const silence = (ms: number) => {
        const size = ms * 8;
        const wav = new Uint8Array(44 + size).fill(128);
        const view = new DataView(wav.buffer);
        const tag = (at: number, text: string) =>
          wav.set(new TextEncoder().encode(text), at);
        tag(0, "RIFF");
        view.setUint32(4, 36 + size, true);
        tag(8, "WAVEfmt ");
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, 8_000, true);
        view.setUint32(28, 8_000, true);
        view.setUint16(32, 1, true);
        view.setUint16(34, 8, true);
        tag(36, "data");
        view.setUint32(40, size, true);
        return wav;
      };
      const spoken = (count: number, isUnsaid: boolean) => {
        const { sentenceMs } = reader;
        const header = new TextEncoder().encode(
          JSON.stringify({
            durationMs: count * sentenceMs,
            sentences: Array.from({ length: count }, (_, index) => ({
              startMs: index * sentenceMs,
              endMs: (index + 1) * sentenceMs,
            })),
            isUnsaid,
          }),
        );
        const wav = silence(count * sentenceMs);
        const answer = new Uint8Array(4 + header.length + wav.length);
        new DataView(answer.buffer).setUint32(0, header.length, true);
        answer.set(header, 4);
        answer.set(wav, 4 + header.length);
        return answer.buffer;
      };
      const readerCommand = async (
        command: string,
        args: Record<string, unknown>,
      ): Promise<unknown> => {
        const { voices, books } = reader;
        const book = books.find(({ id }) => id === args.id);
        switch (command) {
          case "reader_voices":
            return structuredClone(voices);
          case "reader_speak": {
            const sentences = args.sentences as string[];
            await halfway(command);
            if ((args.generation as number) <= readerCancelled.speech)
              throw "Reading was cancelled.";
            if ([...sentences.join("")].length > 12_000)
              throw "This text is too long to be read at once.";
            if (
              reader.failOn &&
              sentences.some((sentence) => sentence.includes(reader.failOn))
            )
              throw "Local speech produced empty audio.";
            // Only the one other alphabet the tests need.
            const { language = "" } =
              voices.find(({ id }) => id === args.voice) ?? {};
            const isUnsaid =
              /^[^\p{Script=Latin}]*\p{Script=Cyrillic}[^\p{Script=Latin}]*$/u.test(
                sentences.join(" "),
              ) && !/^(?:ru|uk)\b/.test(language);
            return spoken(sentences.length, isUnsaid);
          }
          case "reader_cancel_speech":
            readerCancelled.speech = args.generation as number;
            release("reader_speak");
            return null;
          case "reader_download_voice": {
            const voice = voices.find(({ id }) => id === args.voice)!;
            const totalBytes = voice.downloadBytes;
            const progress = (doneBytes: number) =>
              emit("reader-voice-progress", {
                voice: voice.id,
                doneBytes,
                totalBytes,
              });
            readerCancelled.download = false;
            progress(totalBytes / 2);
            await halfway(command);
            if (readerCancelled.download)
              throw "The voice download was cancelled.";
            progress(totalBytes);
            Object.assign(voice, { installed: true, downloadBytes: 0 });
            return null;
          }
          case "reader_cancel_voice_download":
            readerCancelled.download = true;
            release("reader_download_voice");
            return null;
          case "reader_remove_voices":
            for (const voice of voices)
              if (voice.engine === "natural")
                Object.assign(voice, {
                  installed: false,
                  downloadBytes: 227_000_000,
                });
            return null;
          case "reader_list_books":
            return books.map(
              ({ blocks: _, chapterList: __, warnings: ___, ...summary }) =>
                structuredClone(summary),
            );
          case "reader_save_book": {
            await halfway(command);
            const { blocks, chapterList, warnings, ...given } =
              args.book as Book;
            const summary = {
              ...given,
              id: `book-${nextId++}`,
              charactersRead: 0,
              chapters: chapterList.length,
              createdAtMs: Date.now(),
              openedAtMs: Date.now(),
              position: { block: 0, offset: 0 },
            };
            books.unshift({ ...summary, blocks, chapterList, warnings });
            return summary;
          }
          case "reader_open_book":
            if (!book) throw "This document is no longer in your library.";
            books.splice(books.indexOf(book), 1);
            books.unshift(book);
            return structuredClone(book);
          case "reader_save_position":
            if (book)
              Object.assign(book, {
                position: args.position,
                charactersRead: args.charactersRead,
              });
            return null;
          case "reader_rename_book":
            if (book) book.title = (args.title as string).trim();
            return null;
          case "reader_set_language":
            if (book) book.language = args.language as string | null;
            return null;
          case "reader_delete_book":
            if (book) books.splice(books.indexOf(book), 1);
            return null;
          case "reader_purge_books":
            // What is read or exported comes from these documents.
            readerCancelled.export = true;
            release("reader_export");
            books.length = 0;
            return null;
          case "reader_export": {
            const total = (args.pieces as string[][]).length;
            readerCancelled.export = false;
            emit("reader-export-progress", {
              done: total / 2,
              total,
              skipped: 0,
            });
            await halfway(command);
            if (readerCancelled.export) throw "The export was cancelled.";
            return `C:\\Downloads\\${args.title as string}.ogg`;
          }
          case "reader_cancel_export":
            readerCancelled.export = true;
            release("reader_export");
            return null;
          default:
            return null;
        }
      };
      Object.assign(window, {
        __sonolectE2eNativeCalls: calls,
        __sonolectE2eReleaseReads: () => {
          for (const answer of heldReads.splice(0)) answer();
        },
        // Sync writes another device's version of a recording.
        __sonolectE2eSyncWrite: (
          id: string,
          transcript: string,
          hlc: { t: number; c: number; d: string },
        ) => {
          const capture = library.find((item) => item.id === id);
          if (!capture) throw new Error(`No recording ${id}`);
          capture.transcript = transcript;
          capture.segments = [];
          capture.hlc = hlc;
        },
        __sonolectE2eTell: (event: string, payload: unknown) =>
          new Promise<void>((done) => {
            const tell = () => {
              if (event === "audio-files-dropped")
                for (const { id, name } of (payload as { files: MockFile[] })
                  .files)
                  fileNames.set(id, name);
              const heard = payload as {
                captureId?: string;
                segments: NonNullable<MockCapture["segments"]>;
              };
              if (event === "capture-partial" && heard.captureId === callId)
                call?.segments.push(...heard.segments);
              emit(event, payload);
              done();
            };
            const isHeard = [...listeners.values()].some(
              (listener) => listener.event === event,
            );
            // Not before those that still wait.
            if (isHeard && !early.some((one) => one.event === event)) tell();
            else early.push({ event, tell });
          }),
        // The user adds one in the settings of the system.
        __sonolectE2eAddVoice: (voice: ReaderVoice) =>
          void reader.voices.push(voice),
        // Of a job, the start of its name is enough: it goes on with a number.
        __sonolectE2eWaiting: (command: string, job = "") =>
          !!waiting
            .get(command)
            ?.some((one) => String(one.job ?? "").startsWith(job)),
        __sonolectE2eRelease: (command: string, job = "") => {
          const held = waiting.get(command) ?? [];
          for (const one of held)
            if (String(one.job ?? "").startsWith(job))
              release(command, one.job);
        },
        __sonolectE2eShortcuts: () => [...shortcuts.keys()],
        __sonolectE2ePressShortcut: (position: number, state: string) => {
          const [accelerator, shortcut] = [...shortcuts.entries()][position]!;
          callbacks.get(shortcut.channel)?.({
            index: shortcut.next++,
            message: { shortcut: accelerator, id: position, state },
          });
        },
        __TAURI_INTERNALS__: {
          metadata: {
            currentWindow: { label: "main" },
            currentWebview: { label: "main", windowLabel: "main" },
          },
          transformCallback: (callback: (message: unknown) => void) => {
            const id = nextId++;
            callbacks.set(id, callback);
            return id;
          },
          unregisterCallback: (id: number) => callbacks.delete(id),
          convertFileSrc: (path: string) => path,
          invoke: async (
            command: string,
            args: Record<string, unknown>,
            options?: { headers?: Record<string, string> },
          ) => {
            if (command === "capture_append") {
              const pcm = args as unknown as Uint8Array;
              const headers = options?.headers ?? {};
              const capture = headers["x-sonolect-capture"];
              const rate = Number(headers["x-sonolect-rate"] ?? 16000);
              const channels = Number(headers["x-sonolect-channels"] ?? 1);
              calls.push({
                command,
                args: { capture, bytes: pcm.length, rate, channels },
              });
              if (!live || live.id !== capture)
                throw "This recording is no longer in progress.";
              if (pcm.length % (2 * channels))
                throw "Invalid 16-bit PCM audio or frame size.";
              if (recorderLimitMs && live.bytes >= recorderLimitMs * 32)
                throw "The recording reached the four-hour limit.";
              live.bytes += (pcm.length / channels / rate) * 16000;
              hear(false);
              return Math.round(live.bytes / 32);
            }
            if (command === "call_append") {
              const pcm = args as unknown as Uint8Array;
              calls.push({
                command,
                args: {
                  capture: options?.headers?.["x-sonolect-capture"],
                  bytes: pcm.length,
                },
              });
              if (!call) throw "This recording is no longer in progress.";
              return 0;
            }
            if (command === "transcribe_audio") {
              const audio = args as unknown as Uint8Array;
              calls.push({ command, args: { bytes: audio.length } });
              if (transcribeAudio === undefined)
                throw "Install the local speech model in Settings first.";
              await halfway(command);
              // As local_history.rs: the recording is saved, then its text
              // comes back.
              const id = `1700000000002-${nextId++}`;
              const segments = [
                { startMs: 0, endMs: 1000, text: transcribeAudio },
              ];
              library.unshift({
                id,
                createdAtMs: Date.now(),
                durationMs: 1000,
                transcript: transcribeAudio,
                error: null,
                language: "en",
                segments,
              });
              return {
                text: transcribeAudio,
                segments,
                language: "en",
                captureId: id,
              };
            }
            calls.push({ command, args });
            if (command.startsWith("reader_"))
              return readerCommand(command, args);
            const desk = (
              window as unknown as Record<
                string,
                | ((command: string, args: unknown) => Promise<unknown>)
                | undefined
              >
            )[notesHook];
            if (desk && /_notes?$|^note_|^notes_window_/.test(command))
              return await desk(command, args);
            switch (command) {
              case "plugin:event|listen": {
                const id = nextId++;
                const event = args.event as string;
                listeners.set(id, { event, handler: args.handler as number });
                // Others that listen to it too are there a moment later.
                setTimeout(() => tellEarly(event), 20);
                return id;
              }
              case "plugin:event|unlisten":
                listeners.delete(args.eventId as number);
                return null;
              case "capture_begin":
                if (!recorder)
                  throw "Install the local speech model in Settings first.";
                live = {
                  id: `1700000000001-${nextId++}`,
                  bytes: 0,
                  segments: [],
                  high: args.quality === "high",
                  secret: args.secret === true,
                };
                return live.id;
              // Undone, a dictation goes on as one that ended.
              case "capture_cancel_undo":
              case "capture_finish": {
                if (command === "capture_cancel_undo") live = cancelled;
                cancelled = undefined;
                if (!live || live.id !== args.id)
                  throw "This recording is no longer in progress.";
                hear(true);
                const finished = live;
                live = undefined;
                if (!finished.bytes) throw "No audio was recorded.";
                // Transcribing the end of it: the recording is saved after.
                await halfway(command);
                if (speechFails && command === "capture_finish") {
                  library.unshift({
                    id: finished.id,
                    createdAtMs: Date.now(),
                    durationMs: Math.round(finished.bytes / 32),
                    transcript: null,
                    error: speechFails,
                    language: "en",
                    kind: "dictation",
                  });
                  throw speechFails;
                }
                // A high-quality recording ends as its 48 kHz Opus file.
                if (finished.high) compressed.add(finished.id);
                const text = finished.segments
                  .map((segment) => segment.text)
                  .join(" ");
                if (finished.secret)
                  return { text, segments: finished.segments, notKept: true };
                library.unshift({
                  id: finished.id,
                  createdAtMs: Date.now(),
                  durationMs: Math.round(finished.bytes / 32),
                  transcript: text,
                  error: null,
                  language: "en",
                  segments: finished.segments,
                  ...(speechServices.tookOver ? { tookOver: true } : {}),
                });
                return {
                  text,
                  segments: finished.segments,
                  language: "en",
                  captureId: finished.id,
                  ...(partMissing ? { problem: "One part failed." } : {}),
                  ...(speechServices.tookOver ? { tookOver: true } : {}),
                };
              }
              case "capture_cancel":
                // The last words of a call are not waited for.
                if (args.id === callId) {
                  callGivenUp = true;
                  release("call_finish");
                  return true;
                }
                cancelled = args.undo ? live : undefined;
                live = undefined;
                return cancelled !== undefined;
              case "capture_cancel_over":
                cancelled = undefined;
                return null;
              case "call_begin":
                if (!recorder)
                  throw "Install the local speech model in Settings first.";
                call = {
                  segments: [],
                  notes: "",
                  startedAt: Date.now(),
                  longestMinutes: args.longestMinutes as number,
                  provider: args.provider as string | undefined,
                };
                callGivenUp = false;
                return callId;
              case "call_may_last":
                if (!call) throw "This recording is no longer in progress.";
                // As the native side: a limit that is over changes nothing.
                if (
                  (args.longestMinutes as number) * 60_000 >
                  Date.now() - call.startedAt
                )
                  call.longestMinutes = args.longestMinutes as number;
                return call.longestMinutes;
              case "call_in_progress":
                return call
                  ? {
                      captureId: callId,
                      elapsedMs: Date.now() - call.startedAt,
                      segments: call.segments,
                      ownNotes: call.notes,
                      longestMinutes: call.longestMinutes,
                      provider: call.provider ?? null,
                      event: call.event ?? null,
                    }
                  : null;
              case "call_event": {
                const event = (args.event ?? undefined) as
                  CalendarEvent | undefined;
                if (call) {
                  call.event = event;
                  return null;
                }
                const saved = library.find(({ id }) => id === args.id);
                if (!saved) return null;
                // A title that the user gave stays.
                if (!saved.title || saved.title === saved.event?.title)
                  saved.title = event?.title ?? "";
                if (event) saved.event = event;
                else delete saved.event;
                return null;
              }
              case "set_online_enabled":
                online = args.enabled as boolean;
                return null;
              case "calendar_state":
                return calendarUsed;
              case "calendar_choose":
                calendarUsed = { kind: "file", name: "Work.ics", found: true };
                return calendarUsed;
              case "calendar_set_address": {
                if (!online)
                  throw "A calendar address is read online, and Local only is on. Choose a file instead, or turn Local only off.";
                if (calendar.fails) throw calendar.fails;
                const { host } = new URL(
                  (args.address as string).replace(/^webcals?:/, "https:"),
                );
                calendarUsed = { kind: "address", host };
                return calendarUsed;
              }
              case "calendar_forget":
                calendarUsed = null;
                return null;
              case "calendar_read":
                await halfway(command);
                if (!calendarUsed) return null;
                if (calendarUsed.kind === "address" && !online) return null;
                if (calendar.fails) throw calendar.fails;
                return calendar.text ?? "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n";
              case "call_notes": {
                const saved = library.find(({ id }) => id === args.id);
                if (call) call.notes = args.notes as string;
                else if (saved) saved.ownNotes = args.notes as string;
                return null;
              }
              case "call_cancel":
                call = undefined;
                return null;
              case "call_finish": {
                const ended = call;
                if (!ended) throw "This recording is no longer in progress.";
                call = undefined;
                await halfway(command);
                const text = ended.segments
                  .map((segment) => segment.text)
                  .join("\n");
                library.unshift({
                  id: callId,
                  createdAtMs: ended.startedAt,
                  durationMs: ended.segments.at(-1)?.endMs ?? 1000,
                  transcript: text || null,
                  error: callGivenUp ? INTERRUPTED : null,
                  language: "en",
                  segments: ended.segments,
                  kind: "call",
                  ...(ended.notes ? { ownNotes: ended.notes } : {}),
                  ...(ended.event
                    ? { title: ended.event.title, event: ended.event }
                    : {}),
                });
                if (callGivenUp) throw INTERRUPTED;
                return {
                  captureId: callId,
                  text,
                  segments: ended.segments,
                  language: "en",
                };
              }
              case "last_dictation":
                return (
                  library.find(({ finalText }) => finalText)?.finalText ?? null
                );
              case "clipboard_text":
                return copied;
              case "add_local_transcripts":
                await halfway(command);
                return (args.transcripts as Partial<MockCapture>[]).map(
                  (transcript) => {
                    const id = `1700000000002-${nextId++}`;
                    library.unshift({
                      durationMs: 0,
                      createdAtMs: 0,
                      transcript: "",
                      error: null,
                      language: null,
                      ...transcript,
                      kind: transcript.composed ? "recording" : "file",
                      addedAtMs: Date.now(),
                      hasAudio: false,
                      id,
                    });
                    return id;
                  },
                );
              case "audio_files_pick":
                return pickedFiles;
              case "audio_files_forget":
                return null;
              case "audio_file_cancel":
                cancelledFiles.add(args.id as string);
                release("audio_file_transcribe");
                return null;
              case "audio_file_transcribe": {
                const id = args.id as string;
                const name = fileNames.get(id) ?? "";
                if (name.startsWith("broken"))
                  throw "This file cannot be read.";
                const captureId = `1700000000003-${nextId++}`;
                const durationMs = fileSeconds * 1000;
                emit("audio-file-started", { id, captureId, durationMs });
                const segments: Segment[] = [];
                for (let part = 0; part * 3 < fileSeconds; part++) {
                  const segment = {
                    startMs: part * 3000,
                    endMs: Math.min((part + 1) * 3000, durationMs),
                    text: `Part ${part + 1}.`,
                  };
                  segments.push(segment);
                  emit("capture-partial", { captureId, segments: [segment] });
                  if (part === 0) await halfway(command);
                  if (cancelledFiles.has(id))
                    throw "The transcription was cancelled.";
                }
                const text = segments.map((segment) => segment.text).join(" ");
                library.unshift({
                  id: captureId,
                  createdAtMs: Date.now(),
                  durationMs,
                  title: name.replace(/\.[^.]*$/, ""),
                  transcript: text,
                  error: null,
                  language: "en",
                  segments,
                });
                return {
                  text,
                  segments,
                  language: "en",
                  captureId,
                  durationMs,
                  cut: false,
                };
              }
              case "check_system_audio_available":
                return systemAudio;
              case "start_system_audio_capture":
                if (!systemAudio)
                  throw "There is no playback device to record.";
                if (!live || live.id !== args.id)
                  throw "This recording is no longer in progress.";
                clearInterval(systemFeed);
                systemFeed = setInterval(() => {
                  if (!live) return;
                  live.bytes += 32000;
                  hear(false);
                  emit("system-audio-level", 0.6);
                }, 100);
                return null;
              case "stop_system_audio_capture":
                clearInterval(systemFeed);
                systemFeed = undefined;
                return null;
              case "plugin:global-shortcut|register":
                for (const accelerator of args.shortcuts as string[])
                  shortcuts.set(accelerator, {
                    channel: (args.handler as { id: number }).id,
                    next: 0,
                  });
                return null;
              case "shortcut_hook_set":
                return args.accelerators;
              case "start_with_windows":
                withWindows = Boolean(args.on);
              // The state, as it is now.
              case "starts_with_windows":
                return {
                  supported: true,
                  on: withWindows,
                  program:
                    "C:\\Users\\Ada\\AppData\\Local\\Sonolect\\sonolect_desktop.exe",
                };
              case "update_failed":
                return updateFailed;
              case "update_look":
                if ("fails" in update) throw update.fails;
                if (update.state === "ready") {
                  emit("app-update-progress", 0);
                  emit("app-update-progress", 40);
                  await halfway(command);
                }
                return update;
              case "update_restart":
                return null;
              case "set_ai_tools":
                aiTools = args.settings as typeof aiTools;
              // The state, as it is now.
              case "ai_tools_state":
                return {
                  ...aiTools,
                  program: "C:\\Sonolect\\sonolect_desktop.exe",
                  used: aiTools.enabled
                    ? [
                        {
                          atMs: 1_700_000_000_000,
                          client: "Example assistant",
                          tool: "search_recordings",
                        },
                      ]
                    : [],
                };
              case "page_was_lost": {
                const lost = lostPage;
                lostPage = null;
                return lost;
              }
              case "bubble_put":
                if (args.edge) bubbleEdge = args.edge as string;
                if (args.follows) bubbleFollows = args.follows as string;
                return {
                  movable: placesWindows,
                  edge: bubbleEdge,
                  follows: bubbleFollows,
                };
              case "bubble_drop":
                bubbleEdge = null;
                return "right";
              case "bubble_show":
                return bubbleEdge ?? "right";
              case "bubble_place":
                return {
                  movable: placesWindows,
                  edge: bubbleEdge,
                  follows: bubbleFollows,
                };
              case "speech_model_now":
                return modelNow;
              case "free_local_model":
                modelNow = null;
                emit("speech-model-now", null);
                return null;
              case "diagnostics_report":
                return { text: log, day: "2026-11-20" };
              case "diagnostics_clear":
                log = "Sonolect 0.1.0\n";
                return null;
              case "own_program_state":
                return ownPrograms;
              case "own_program_choose": {
                const name = scripts[ownPrograms.length] ?? "more.ps1";
                ownPrograms = [
                  ...ownPrograms,
                  {
                    id: name,
                    path: `C:\\Scripts\\${name}`,
                    each: !ownPrograms.length,
                    found: true,
                    changed: false,
                  },
                ];
                return ownPrograms;
              }
              case "own_program_accept":
                ownPrograms = ownPrograms.map((one) =>
                  one.id === args.id ? { ...one, changed: false } : one,
                );
                return ownPrograms;
              case "own_program_each":
                ownPrograms = ownPrograms.map((one) => ({
                  ...one,
                  each: one.id === args.id,
                }));
                return ownPrograms;
              case "own_program_forget":
                ownPrograms = args.id
                  ? ownPrograms.filter(({ id }) => id !== args.id)
                  : [];
                return ownPrograms;
              case "own_program_run": {
                const text = args.text as string;
                const program = ownPrograms.find((one) =>
                  args.id ? one.id === args.id : one.each,
                );
                if (!program) return null;
                if (program.changed) return { how: "changed" };
                return text.includes("fail")
                  ? { how: "failed", what: "No such word." }
                  : { how: "text", what: text.toUpperCase() };
              }
              case "forget_ai_tools":
                aiTools = { enabled: false, dictations: false };
                return null;
              case "text_engine_status":
                return {
                  running: textModels.length > 0,
                  installed: textModels.length > 0,
                  address: "http://127.0.0.1:11434",
                  unencrypted: false,
                  models: textModels.map(({ id, online = false, sees }) => ({
                    id,
                    sees: sees ?? null,
                    bytes: online ? 400 : 5.2e9,
                    parameters: online ? "" : "8.2B",
                    online,
                    loaded: !online,
                    onCard: online ? 0 : 100,
                  })),
                };
              case "cursor_text":
                return passwordField
                  ? {
                      before: "",
                      after: "",
                      selected: "",
                      oneLine: false,
                      password: true,
                      secret: true,
                      window: 7,
                    }
                  : null;
              case "dictation_target_remember":
                return selectionFails
                  ? {
                      id: 7,
                      window: 7,
                      app: { exe: "notes.exe", name: "Notes", kind: "app" },
                    }
                  : null;
              case "read_selection":
                if (selectionFails && selectionRound++ === 0)
                  throw selectionFails;
                return {
                  text: selection.length > 1 ? selection.shift() : selection[0],
                  app: { exe: "notes.exe", name: "Notes", kind: "app" },
                  target: 7,
                };
              case "text_engine_run":
                cancelledRuns.delete(args.job as string);
                await halfway(command, args.job);
                if (cancelledRuns.has(args.job as string)) throw "Cancelled.";
                return {
                  text:
                    textAnswer.length > 1 ? textAnswer.shift() : textAnswer[0],
                  complete: !textCut,
                  ms: 40,
                };
              case "text_engine_chat": {
                const answer =
                  chat[Math.min(chatRound++, chat.length - 1)] ?? {};
                const { id } = args.onEvent as { id: number };
                (answer.tells ?? []).forEach((message, index) =>
                  callbacks.get(id)?.({ index, message }),
                );
                if (answer.fails) throw answer.fails;
                if (answer.endless)
                  return new Promise((_, stop) => {
                    cancelChat = () => stop("Cancelled.");
                  });
                return {
                  text: answer.text ?? "",
                  complete: answer.complete ?? true,
                  withoutTools: answer.withoutTools ?? false,
                  calls: (answer.asks ?? []).map((ask, index) => ({
                    id: `call-${index}`,
                    name: ask.name,
                    arguments: JSON.stringify(ask.arguments),
                  })),
                };
              }
              case "text_engine_cancel":
                if (args.job === "assistant") cancelChat();
                if (answersAnyway) return null;
                cancelledRuns.add(args.job as string);
                release("text_engine_run", args.job);
                return null;
              case "spoken_start_check":
                if ((args.words as string).replace(/\W/g, "").length < 6)
                  throw "These words are too short: others would start a dictation as well.";
                return null;
              case "spoken_start_hear": {
                const { fails, ...heard } = heardStarts.shift() ?? {};
                if (fails) throw fails;
                return {
                  text: "",
                  starts: false,
                  goesOn: false,
                  far: 1,
                  alone: true,
                  said: "",
                  tookMs: 180,
                  ...heard,
                };
              }
              case "screen_picture_take":
                if (pictureFails) throw pictureFails;
                return {
                  id: (pictureRound += 1),
                  what: args.what,
                  tokens: 1900,
                  target: 7,
                  app: { exe: "maps.exe", name: "Maps", kind: "app" },
                };
              case "screen_picture_small": {
                // A made-up page: a title, lines of text and a drawing.
                const canvas = document.createElement("canvas");
                [canvas.width, canvas.height] = [480, 270];
                const pen = canvas.getContext("2d")!;
                pen.fillStyle = "#f4f6f8";
                pen.fillRect(0, 0, 480, 270);
                pen.fillStyle = "#2f6fdd";
                pen.fillRect(0, 0, 480, 34);
                pen.fillRect(300, 70, 150, 130);
                pen.fillStyle = "#8a94a3";
                for (let line = 0; line < 9; line += 1)
                  pen.fillRect(24, 64 + line * 20, 180 + (line % 3) * 30, 8);
                const file = await new Promise<Blob | null>((done) =>
                  canvas.toBlob(done),
                );
                return await file!.arrayBuffer();
              }
              case "screen_picture_forget":
                return null;
              case "assistant_library":
                return found[args.tool as string] ?? { recordings: [] };
              case "assistant_in_front":
                return false;
              case "plugin:event|emit_to": {
                const hook = (
                  window as unknown as Record<
                    string,
                    | ((event: unknown, payload: unknown) => Promise<void>)
                    | undefined
                  >
                )[emitHook];
                await hook?.(args.event, args.payload);
                return null;
              }
              case "insert_text_into_active_app":
                await halfway(command);
                return {
                  ok: true,
                  method: "native-insert",
                  status: "Inserted dictation into the active app.",
                };
              case "list_local_captures":
                await halfway(command);
                return structuredClone(library);
              case "read_local_capture_audio": {
                const sent = audio(args.id, args.format);
                if (!holdWavReads || (args.format ?? "wav") !== "wav")
                  return sent;
                return new Promise((resolve) =>
                  heldReads.push(() => resolve(sent)),
                );
              }
              case "update_local_capture": {
                await halfway(command);
                const capture = library.find((item) => item.id === args.id);
                if (!capture)
                  throw "This recording is no longer in your library.";
                // As local_history.rs: a version the studio did not open is
                // kept as a conflict copy, and the save is the note.
                const base = args.base as
                  { hlc: MockCapture["hlc"] | null } | undefined;
                let conflictCopy: string | undefined;
                if (
                  base &&
                  JSON.stringify(base.hlc ?? null) !==
                    JSON.stringify(capture.hlc ?? null)
                ) {
                  conflictCopy = `${capture.id}-c${(capture.hlc?.t ?? 0).toString(36)}${capture.hlc?.d.slice(0, 4) ?? ""}`;
                  library.unshift({
                    ...structuredClone(capture),
                    id: conflictCopy,
                    conflictOf: capture.id,
                    hasAudio: false,
                  });
                }
                if (
                  capture.refinedText &&
                  capture.transcript !== args.transcript
                ) {
                  capture.previous = {
                    transcript: capture.transcript ?? "",
                    refinedText: capture.refinedText,
                  };
                  delete capture.refinedText;
                }
                capture.transcript = args.transcript as string;
                capture.segments = args.segments as NonNullable<
                  typeof capture.segments
                >;
                if (capture.hlc)
                  capture.hlc = {
                    t: Math.max(Date.now(), capture.hlc.t + 1),
                    c: 0,
                    d: "desk",
                  };
                return {
                  ...(capture.hlc ? { hlc: capture.hlc } : {}),
                  ...(conflictCopy ? { conflictCopy } : {}),
                };
              }
              case "purge_local_captures": {
                // As local_history.rs: all of them, or those older than the
                // number of days that are not pinned.
                const days = args.olderThanDays as number | null;
                const cutoff = Date.now() - (days ?? 0) * 86_400_000;
                const gone = library.filter(
                  (item) =>
                    days === null ||
                    (!item.pinned && item.createdAtMs < cutoff),
                );
                gone.forEach((item) =>
                  library.splice(library.indexOf(item), 1),
                );
                if (days === null) {
                  trash.length = 0;
                  usage = null;
                  countedIds.clear();
                }
                return gone.length;
              }
              case "purge_local_sounds": {
                const days = args.olderThanDays as number;
                const cutoff = Date.now() - days * 86_400_000;
                const silent = library.filter(
                  (item) =>
                    item.hasAudio !== false &&
                    !item.pinned &&
                    item.createdAtMs < cutoff,
                );
                for (const item of silent) item.hasAudio = false;
                return silent.length;
              }
              case "delete_local_capture": {
                const index = library.findIndex((item) => item.id === args.id);
                if (index !== -1) library.splice(index, 1);
                return null;
              }
              case "delete_local_captures": {
                for (const id of args.ids as string[]) {
                  const index = library.findIndex((item) => item.id === id);
                  if (index === -1) continue;
                  const [capture] = library.splice(index, 1);
                  if (!args.forGood)
                    trash.unshift({
                      deletedAtMs: Date.now(),
                      capture: capture!,
                    });
                }
                return [];
              }
              case "list_trash":
                return trash.map(({ deletedAtMs, capture, note }) =>
                  note
                    ? {
                        id: note.id,
                        kind: "note",
                        deletedAtMs,
                        createdAtMs: note.createdAtMs,
                        pinned: false,
                        durationMs: 0,
                        text: note.text.slice(0, 300),
                        hasAudio: false,
                        bytes: note.text.length,
                      }
                    : {
                        id: capture.id,
                        ...(capture.kind ? { kind: capture.kind } : {}),
                        deletedAtMs,
                        createdAtMs: capture.createdAtMs,
                        pinned: capture.pinned === true,
                        durationMs: capture.durationMs,
                        ...(capture.title ? { title: capture.title } : {}),
                        ...(capture.app ? { app: capture.app } : {}),
                        text: (
                          capture.finalText ??
                          capture.transcript ??
                          ""
                        ).slice(0, 300),
                        hasAudio: capture.hasAudio !== false,
                        bytes: capture.durationMs * 32,
                      },
                );
              case "restore_from_trash":
              case "delete_from_trash": {
                const ids = [
                  ...(args.recordings as string[]),
                  ...(args.notes as string[]),
                ];
                for (const id of ids) {
                  const index = trash.findIndex(
                    ({ capture, note }) => (capture ?? note).id === id,
                  );
                  if (index === -1) continue;
                  const [{ capture, note }] = trash.splice(index, 1) as [
                    (typeof trash)[number],
                  ];
                  if (command === "delete_from_trash") continue;
                  if (note) notes.unshift(note);
                  else {
                    library.push(capture);
                    library.sort((a, b) => b.createdAtMs - a.createdAtMs);
                  }
                }
                return [];
              }
              case "empty_trash":
                trash.length = 0;
                return null;
              case "change_tags": {
                const add = args.add as string[];
                const remove = args.remove as string[];
                const change = (tags: string[] = []) => [
                  ...tags.filter(
                    (tag) => !remove.some((one) => same(one, tag)),
                  ),
                  ...add.filter((tag) => !tags.some((one) => same(one, tag))),
                ];
                const failed: string[] = [];
                for (const item of library) {
                  if (!(args.recordings as string[]).includes(item.id))
                    continue;
                  // As tags.rs: twenty at most, and one that does not fit
                  // is told.
                  const tags = change(item.extra?.tags);
                  if (tags.length > 20) failed.push(item.id);
                  item.extra = { ...item.extra, tags: tags.slice(0, 20) };
                }
                for (const note of notes)
                  if ((args.notes as string[]).includes(note.id))
                    note.tags = change(note.tags);
                return failed;
              }
              case "rename_tag": {
                const tag = args.tag as string;
                const to = args.to as string | null;
                let changed = 0;
                for (const one of tagged()) {
                  if (!one.tags?.some((had) => same(had, tag))) continue;
                  changed += 1;
                  one.tags = [
                    ...one.tags.filter(
                      (had) => !same(had, tag) && !(to && same(had, to)),
                    ),
                    ...(to ? [to] : []),
                  ];
                }
                return changed;
              }
              case "save_summary": {
                await halfway(command);
                if (summaryFails) {
                  const why = summaryFails;
                  summaryFails = "";
                  throw why;
                }
                const capture = library.find((item) => item.id === args.id);
                if (!capture)
                  throw "This recording is no longer in your library.";
                capture.extra = { ...capture.extra, summary: args.summary };
                if (args.summary === null) delete capture.extra.summary;
                return null;
              }
              case "usage_counts":
                return structuredClone(usage);
              case "usage_begin": {
                if (usage) return true;
                // As usage.rs: not while the library has one that the page
                // did not see.
                const seen = args.seen as string[];
                if (
                  library.some((one) => counts(one) && !seen.includes(one.id))
                )
                  return false;
                usage = {
                  days: args.days as NonNullable<typeof usage>["days"],
                };
                for (const id of seen) countedIds.add(id);
                return true;
              }
              case "usage_forget":
                usage = { sinceMs: Date.now(), days: {} };
                return null;
              case "count_dictation": {
                const id = args.id as string;
                const capture = library.find((item) => item.id === id);
                if (!usage || !capture || countedIds.has(id)) return null;
                if (!counts(capture)) return null;
                countedIds.add(id);
                const { day, hour, words, said, app } = args.ended as {
                  day: string;
                  hour: number;
                  words: number;
                  said: number;
                  app: string | null;
                };
                const count = (usage.days[day] ??= {
                  dictations: 0,
                  words: 0,
                  said: 0,
                  speakingMs: 0,
                  apps: {},
                  languages: {},
                  hours: {},
                });
                count.dictations += 1;
                count.words += words;
                count.said += said;
                count.speakingMs += capture.durationMs;
                count.hours[hour] = (count.hours[hour] ?? 0) + words;
                const names: [typeof count.apps, string | null][] = [
                  [count.apps, app],
                  [count.languages, capture.language],
                ];
                for (const [shares, name] of names) {
                  if (!name) continue;
                  const share = (shares[name] ??= { dictations: 0, words: 0 });
                  share.dictations += 1;
                  share.words += words;
                }
                return null;
              }
              case "update_capture_details": {
                const capture = library.find((item) => item.id === args.id);
                if (!capture)
                  throw "This recording is no longer in your library.";
                if (typeof args.title === "string") capture.title = args.title;
                if (typeof args.pinned === "boolean")
                  capture.pinned = args.pinned;
                if (typeof args.ownNotes === "string")
                  capture.ownNotes = args.ownNotes;
                return null;
              }
              case "save_dictation_result": {
                const capture = library.find((item) => item.id === args.id);
                if (!capture)
                  throw "This recording is no longer in your library.";
                Object.assign(capture, args.result, { kind: "dictation" });
                return null;
              }
              case "check_accessibility_permission":
                return {
                  status:
                    macAccess === "allowed" ? "granted" : "not-determined",
                  platform: /Mac/.test(navigator.platform)
                    ? "macos"
                    : "windows",
                };
              case "open_accessibility_settings":
                macAccess = "allowed";
                return null;
              case "retry_local_capture": {
                // As local_history.rs: the text from before is kept.
                const capture = library.find((item) => item.id === args.id);
                if (!capture)
                  throw "This recording is no longer in your library.";
                emit("capture-attempt", {
                  captureId: capture.id,
                  percent: 50,
                  waits: false,
                });
                stoppedAttempts.delete(capture.id);
                await halfway(command);
                if (stoppedAttempts.has(capture.id))
                  throw "This was stopped. The text stays as it was.";
                const text = heardAgain;
                if (capture.transcript && capture.transcript !== text) {
                  capture.previous = {
                    transcript: capture.transcript,
                    refinedText: capture.refinedText,
                    ...(capture.finalIsOlder ? { finalIsOlder: true } : {}),
                  };
                  delete capture.refinedText;
                  if (capture.finalText) capture.finalIsOlder = true;
                }
                capture.transcript = text;
                capture.error = null;
                if (heardLanguages.length > 1)
                  Object.assign(capture, {
                    language: heardLanguages[0],
                    languages: heardLanguages,
                  });
                return {
                  text,
                  segments: [],
                  ...(heardLanguages.length > 1
                    ? {
                        language: heardLanguages[0],
                        languages: heardLanguages,
                      }
                    : {}),
                };
              }
              case "stop_attempt":
                stoppedAttempts.add(args.id as string);
                release("retry_local_capture");
                return true;
              case "save_text_again": {
                const capture = library.find((item) => item.id === args.id);
                if (!capture)
                  throw "This recording is no longer in your library.";
                // The text from before stays with the words it was made from.
                if (
                  capture.finalText !== undefined &&
                  capture.finalText !== args.text
                ) {
                  capture.previous ??= {
                    transcript: capture.transcript ?? "",
                  };
                  capture.previous.final = {
                    text: capture.finalText,
                    ...(capture.writing ? { writing: capture.writing } : {}),
                    ...(capture.byProgram ? { byProgram: true } : {}),
                    ...(capture.words ? { words: capture.words } : {}),
                  };
                }
                capture.finalText = args.text as string;
                capture.writing = args.writing as string;
                capture.words = args.words as number;
                delete capture.finalIsOlder;
                delete capture.byProgram;
                return null;
              }
              case "restore_previous_text": {
                const capture = library.find((item) => item.id === args.id);
                if (!capture?.previous)
                  throw "There is no earlier text for this recording.";
                const { transcript, refinedText, finalIsOlder, final } =
                  capture.previous;
                capture.previous = {
                  transcript: capture.transcript ?? "",
                  refinedText: capture.refinedText,
                  ...(capture.finalIsOlder ? { finalIsOlder: true } : {}),
                  ...(final
                    ? {
                        final: {
                          text: capture.finalText,
                          writing: capture.writing,
                          ...(capture.byProgram ? { byProgram: true } : {}),
                          words: capture.words,
                        },
                      }
                    : {}),
                };
                capture.transcript = transcript;
                capture.refinedText = refinedText;
                delete capture.finalIsOlder;
                if (finalIsOlder) capture.finalIsOlder = true;
                if (final) {
                  capture.finalText = final.text;
                  capture.writing = final.writing;
                  capture.words = final.words;
                  delete capture.byProgram;
                  if (final.byProgram) capture.byProgram = true;
                }
                return null;
              }
              case "list_notes":
                return structuredClone(notes);
              case "note_versions":
                return structuredClone(noteVersions);
              case "save_note": {
                const note = args.note as (typeof notes)[number];
                const index = notes.findIndex((item) => item.id === note.id);
                if (index === -1) notes.push(note);
                else notes[index] = note;
                const deleted = trash.findIndex(
                  (item) => item.note?.id === note.id,
                );
                const was = trash[deleted]?.note;
                // As trash.rs: what the user wrote stays when a file is
                // copied in again.
                if (
                  was &&
                  args.copied &&
                  (was.text !== note.text || was.tags?.length)
                )
                  trash[deleted]!.note = { ...was, id: `${was.id}-before` };
                else if (was) trash.splice(deleted, 1);
                return null;
              }
              case "delete_note": {
                const index = notes.findIndex((item) => item.id === args.id);
                if (index === -1) return null;
                if (args.asItCame !== undefined) {
                  // As local_history.rs: only one that nobody wrote in.
                  const { text, tags } = notes[index]!;
                  if (text === args.asItCame && !tags?.length)
                    notes.splice(index, 1);
                  return null;
                }
                const [note] = notes.splice(index, 1);
                trash.unshift({ deletedAtMs: Date.now(), note: note! });
                return null;
              }
              case "notes_folder_pick":
                return (
                  notesFolder && {
                    name: "Vault",
                    files: Object.keys(notesFolder).map((path) => ({
                      id: `folder-${path}`,
                      name: path.replace(/^.*\/|\.md$/g, ""),
                      path,
                      createdAtMs: Date.UTC(2026, 2, 1),
                      changedAtMs: Date.UTC(2026, 2, 5),
                    })),
                    leftOut: [
                      { path: ".obsidian", why: "hidden" },
                      { path: "Work/Shared", why: "link" },
                      { path: "Archive/Everything.md", why: "tooLong" },
                    ],
                    leftOutCount: 3,
                    others: 12,
                  }
                );
              case "notes_folder_read": {
                await halfway("notes_folder_read");
                const path = String(args.id).replace("folder-", "");
                return new TextEncoder().encode(notesFolder?.[path]).buffer;
              }
              case "compress_local_captures": {
                // A WAV is 32 bytes a millisecond; Opus is about a tenth.
                const fresh = library.filter(
                  (item) => !compressed.has(item.id),
                );
                fresh.forEach((item) => compressed.add(item.id));
                return {
                  recordings: fresh.length,
                  bytesFreed: fresh.reduce(
                    (total, item) => total + item.durationMs * 29,
                    0,
                  ),
                  failed: 0,
                };
              }
              case "provider_key_status":
                return keys.has(keyName(args));
              case "save_provider_key":
                keys.add(keyName(args));
                return null;
              case "delete_provider_key":
                for (const key of [...keys])
                  if (key.split(" ")[0] === args.provider) keys.delete(key);
                return null;
              case "speech_server_status": {
                const address = args.address as string;
                const { hostname } = new URL(address);
                await new Promise((resolve) =>
                  setTimeout(resolve, speechServices.serverTakesMs ?? 0),
                );
                const here = ["127.0.0.1", "localhost"].includes(hostname);
                return {
                  running: speechServices.serverModels !== undefined,
                  address,
                  here,
                  unencrypted: !here && address.startsWith("http:"),
                  models: speechServices.serverModels ?? [],
                };
              }
              case "test_speech_service":
                if (speechServices.testFails) throw speechServices.testFails;
                return 840;
              case "warm_local_model":
              case "set_expected_words":
                return null;
              case "choose_graphics_card":
                graphicsCards.chosen = args.name as string | null;
                graphicsCards.problem = failingCards.includes(
                  args.name as string,
                )
                  ? "failed"
                  : null;
                return { ...graphicsCards };
              case "retry_graphics_cards":
                graphicsCards.problem = "restart";
                return { ...graphicsCards };
              case "graphics_cards":
                return { ...graphicsCards };
              case "local_model_status": {
                const there = Object.keys(modelSizes)
                  .filter((id) => installed.has(id))
                  .map(modelFile);
                const path =
                  (args.modelPath as string) ||
                  (there[0] ?? modelFile("base-q8_0"));
                return {
                  ready: path === OWN_MODEL || there.includes(path),
                  path,
                  ...canDo(path),
                };
              }
              case "list_local_models":
                return Object.entries(modelSizes).map(([id, sizeBytes]) => ({
                  id,
                  filename: modelFile(id),
                  path: modelFile(id),
                  sizeBytes,
                  partialBytes: partial.get(id) ?? 0,
                  installed: installed.has(id),
                  ...canDo(id),
                }));
              case "download_local_model": {
                const preset =
                  typeof args.preset === "string" && args.preset
                    ? args.preset
                    : "base-q8_0";
                const totalBytes = modelSizes[preset]!;
                const tell = (doneBytes: number) =>
                  emit("local-model-progress", {
                    preset,
                    doneBytes,
                    totalBytes,
                  });
                if (args.attempt === stoppedAttempt) return null;
                modelStopped = false;
                tell(partial.get(preset) ?? 0);
                partial.set(preset, totalBytes * 0.4);
                tell(totalBytes * 0.4);
                await halfway(command);
                if (modelStopped) return null;
                tell(totalBytes);
                partial.delete(preset);
                installed.add(preset);
                return {
                  ready: true,
                  path: modelFile(preset),
                  ...canDo(preset),
                };
              }
              case "stop_model_download":
                modelStopped = true;
                stoppedAttempt = args.attempt;
                release("download_local_model");
                return null;
              case "discard_model_download":
                partial.delete(args.preset as string);
                return null;
              case "remove_local_model":
                installed.delete(args.preset as string);
                return null;
              case "choose_local_model":
                return OWN_MODEL;
              case "local_tts_voices":
                return [
                  {
                    id: "Microsoft Hortense Desktop",
                    name: "Microsoft Hortense Desktop",
                    language: "fr-FR",
                  },
                ];
              case "local_tts_synthesize":
                return new ArrayBuffer(46);
              case "speaker_model_status":
                return {
                  ready: speakerModelReady,
                  sizeBytes: SPEAKER_MODEL_BYTES,
                  partialBytes: speakerModelPart,
                };
              case "download_speaker_model": {
                const tell = (doneBytes: number) =>
                  emit("speaker-model-progress", {
                    doneBytes,
                    totalBytes: SPEAKER_MODEL_BYTES,
                  });
                if (args.attempt === stoppedSpeakerModel) return null;
                tell(speakerModelPart);
                speakerModelPart = SPEAKER_MODEL_BYTES / 2;
                tell(speakerModelPart);
                await halfway(command);
                if (args.attempt === stoppedSpeakerModel) return null;
                tell(SPEAKER_MODEL_BYTES);
                speakerModelPart = 0;
                speakerModelReady = true;
                return {
                  ready: true,
                  sizeBytes: SPEAKER_MODEL_BYTES,
                  partialBytes: 0,
                };
              }
              case "stop_speaker_model_download":
                stoppedSpeakerModel = args.attempt;
                release("download_speaker_model");
                return null;
              case "discard_speaker_model_download":
                speakerModelPart = 0;
                return null;
              case "detect_speakers": {
                if (!speakerModelReady)
                  throw "Download the speaker model first.";
                const id = args.id as string;
                const recording = library.find((item) => item.id === id);
                if (!recording)
                  throw "This recording is no longer in your library.";
                // As speakers.rs: a note without its audio here cannot be read.
                if (recording.hasAudio === false)
                  throw "The audio of this recording is no longer on this device.";
                detectionCancelled = false;
                emit("speaker-progress", 0);
                emit("speaker-progress", 40);
                await halfway(command);
                if (detectionCancelled)
                  throw "Speaker detection was cancelled.";
                emit("speaker-progress", 100);
                return structuredClone(speakerTurns[id] ?? []);
              }
              case "cancel_speaker_detection":
                detectionCancelled = true;
                release("detect_speakers");
                return null;
            }
            if (!sync) return null;
            switch (command) {
              case "sync_config":
                return { available: true, server: "sync.example.test" };
              case "sync_key_status":
                return syncKey.value !== null;
              case "sync_key_create":
                if (syncKey.value !== null && syncKey.value !== args.key)
                  throw "Sync is already on with another key. Turn it off first.";
                syncKey.value = args.key as string;
                keepSync();
                return null;
              case "sync_key_import":
                syncKey.value = args.key as string;
                keepSync();
                return null;
              case "sync_key_load":
                return syncKey.value;
              case "sync_key_forget":
                syncKey.value = null;
                keepSync();
                return null;
              case "sync_state_load":
                return Object.fromEntries(syncState);
              case "sync_state_save":
                for (const [key, value] of Object.entries(
                  args.set as Record<string, string>,
                ))
                  syncState.set(key, value);
                for (const key of args.remove as string[])
                  syncState.delete(key);
                keepSync();
                return null;
              case "sync_state_clear":
                syncState.clear();
                keepSync();
                return null;
              case "sync_pending_deletes":
                return [];
              case "sync_pending_deletes_done":
                return null;
              case "list_sync_notes":
                return library
                  .filter((item) => item.transcript !== null)
                  .map(({ id, hlc, createdAtMs }) => ({
                    id,
                    createdAtMs,
                    ...(hlc ? { hlc } : {}),
                  }));
              case "read_sync_note": {
                const note = syncable(args.id);
                if (!note) return null;
                const { hasAudio: _hasAudio, ...stored } =
                  structuredClone(note);
                return stored;
              }
              case "upsert_synced_capture": {
                const capture = args.capture as (typeof library)[number];
                const expected = args.expected as {
                  exists: boolean;
                  hlc?: Hlc;
                } | null;
                const existing = library.find((item) => item.id === capture.id);
                if (expected && !expectedHere(syncable(capture.id), expected))
                  return "changed";
                const next = {
                  ...capture,
                  error: existing?.error ?? null,
                  hasAudio: existing?.hasAudio ?? false,
                };
                if (existing) library[library.indexOf(existing)] = next;
                else {
                  library.push(next);
                  library.sort((a, b) => b.createdAtMs - a.createdAtMs);
                }
                return "written";
              }
              case "apply_remote_delete": {
                const existing = syncable(args.id);
                if (
                  !expectedHere(
                    existing,
                    args.expected as { exists: boolean; hlc?: Hlc },
                  )
                )
                  return "changed";
                if (existing) {
                  library.splice(library.indexOf(existing), 1);
                  trash.unshift({ deletedAtMs: Date.now(), capture: existing });
                }
                return "written";
              }
              case "sync_request": {
                const body = args.body as string | null;
                const bearer = args.bearer as string | null;
                const answer = (
                  window as unknown as Record<
                    string,
                    (request: unknown) => Promise<{
                      status: number;
                      body: string;
                      retryAfter?: string;
                    }>
                  >
                )[syncHook];
                try {
                  return await answer!({
                    method: args.method,
                    path: args.path,
                    headers: {
                      accept: "application/json",
                      ...(body !== null
                        ? { "content-type": "application/json" }
                        : {}),
                      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
                    },
                    ...(body !== null ? { body } : {}),
                  });
                } catch {
                  throw {
                    kind: "network",
                    message: "The sync server could not be reached.",
                  };
                }
              }
              default:
                return null;
            }
          },
        },
        __TAURI_EVENT_PLUGIN_INTERNALS__: {
          unregisterListener: (_event: string, id: number) =>
            listeners.delete(id),
        },
      });
    },
    {
      captures,
      toneWav,
      toneOpus,
      recorder: options.recorder ?? true,
      recorderLimitMs: options.recorderLimitMs,
      transcribeAudio: options.transcribeAudio,
      graphicsCards: options.graphicsCards ?? {
        names: [],
        chosen: null,
        problem: null,
      },
      failingCards: options.failingCards ?? [],
      systemAudio: options.systemAudio ?? false,
      sync: options.sync ?? false,
      syncHook: SYNC_REQUEST_HOOK,
      syncNativeKey: SYNC_NATIVE_KEY,
      compressedIds: options.compressed ?? [],
      unplayableOpus: options.unplayableOpus ?? false,
      holdWavReads: options.holdWavReads ?? false,
      speakerModel: options.speakerModel ?? true,
      speakerTurns: options.speakerTurns ?? {},
      pickedFiles: options.pickedFiles ?? [],
      fileSeconds: options.fileSeconds ?? 9,
      hold: options.hold ?? [],
      reader: {
        voices: [
          systemVoice("Hortense", "fr-FR"),
          systemVoice("Zira", "en-US"),
        ],
        books: [],
        sentenceMs: 1_200,
        failOn: "",
        ...options.reader,
      },
      textModels: options.textModels ?? [],
      textAnswer: [options.textAnswer ?? ""].flat(),
      textCut: options.textCut ?? false,
      chat: options.chat ?? [],
      library: options.library ?? {},
      emitHook: EMIT_HOOK,
      notesHook: NOTES_HOOK,
      noteVersions: options.noteVersions ?? [],
      selection: [options.selection ?? ""].flat(),
      selectionFails: options.selectionFails ?? "",
      pictureFails: options.pictureFails ?? "",
      heardStarts: options.heardStarts ?? [],
      partMissing: options.partMissing ?? false,
      speechFails: options.speechFails ?? "",
      heardAgain: options.heardAgain ?? "Transcribed again.",
      heardLanguages: options.heardLanguages ?? [],
      answersAnyway: options.answersAnyway ?? false,
      summaryFails: options.summaryFails ?? "",
      notes: options.notes ?? [],
      trash: options.trash ?? [],
      usage: options.usage ?? null,
      copied: options.copied ?? null,
      speechServices: options.speechServices ?? {},
      placesWindows: options.placesWindows ?? true,
      modelNow: options.modelNow ?? null,
      models: options.models ?? ["base-q8_0"],
      keepSettings: options.keepSettings ?? false,
      update: options.update ?? { state: "newest" as const },
      updateFailed: options.updateFailed ?? null,
      calendar: options.calendar ?? {},
      lostPage: options.lostPage ?? null,
      passwordField: options.passwordField ?? false,
      macAccess: options.macAccess ?? "allowed",
      notesFolder: options.notesFolder ?? null,
      callId: CALL_ID,
    },
  );
}

type ShortcutHooks = {
  __sonolectE2eShortcuts: () => string[];
  __sonolectE2ePressShortcut: (position: number, state: string) => void;
};

/**
 * Presses or releases a dictation shortcut as the global-shortcut plugin
 * reports it: "toggle" is the first one the app registers, "hold" the
 * push-to-talk one, and the others are the one that the test has set.
 * `focused` is what `document.hasFocus()` answers from then on: whether
 * Sonolect is the app in front.
 */
export async function pressShortcut(
  page: Page,
  shortcut: "toggle" | "hold" | "transform" | "nextLanguage" | "notesWindow",
  state: "Pressed" | "Released",
  focused: boolean,
) {
  const position = {
    toggle: 0,
    hold: 1,
    transform: 2,
    nextLanguage: 2,
    notesWindow: 2,
  }[shortcut];
  // The key that cancels comes in between, as soon as a dictation begins.
  await page.waitForFunction(
    (position) =>
      (window as typeof window & ShortcutHooks)
        .__sonolectE2eShortcuts()
        .filter((accelerator) => accelerator !== "Escape").length > position,
    position,
  );
  await page.evaluate(
    ({ position, state, focused }) => {
      const hooks = window as typeof window & ShortcutHooks;
      const all = hooks.__sonolectE2eShortcuts();
      const wanted = all.filter((one) => one !== "Escape")[position]!;
      document.hasFocus = () => focused;
      hooks.__sonolectE2ePressShortcut(all.indexOf(wanted), state);
    },
    { position, state, focused },
  );
}

/** Keeps the constraints of every microphone request from now on. */
export function watchMicrophoneRequests(page: Page) {
  return page.evaluate(() => {
    const devices = navigator.mediaDevices;
    const original = devices.getUserMedia.bind(devices);
    const asked: unknown[] = [];
    Object.assign(window, { __sonolectE2eMicrophoneRequests: asked });
    devices.getUserMedia = (constraints) => {
      asked.push(constraints);
      return original(constraints);
    };
  });
}

/** The constraints of each microphone request since `watchMicrophoneRequests`. */
export function microphoneRequests(page: Page) {
  return page.evaluate(
    () =>
      (window as typeof window & { __sonolectE2eMicrophoneRequests: unknown[] })
        .__sonolectE2eMicrophoneRequests,
  );
}

/** Sends the audio of every WAV read held back with `holdWavReads`. */
export function releaseHeldReads(page: Page) {
  return page.evaluate(() =>
    (
      window as typeof window & { __sonolectE2eReleaseReads: () => void }
    ).__sonolectE2eReleaseReads(),
  );
}

/** Sync writes another device's version of a saved recording. */
export function writeFromSync(
  page: Page,
  id: string,
  transcript: string,
  hlc: { t: number; c: number; d: string },
) {
  return page.evaluate(
    ({ id, transcript, hlc }) =>
      (
        window as typeof window & {
          __sonolectE2eSyncWrite: (
            id: string,
            transcript: string,
            hlc: { t: number; c: number; d: string },
          ) => void;
        }
      ).__sonolectE2eSyncWrite(id, transcript, hlc),
    { id, transcript, hlc },
  );
}

export function nativeCalls(page: Page, command: string) {
  return page.evaluate(
    (command) =>
      (
        window as typeof window & {
          __sonolectE2eNativeCalls: MockTauriCall[];
        }
      ).__sonolectE2eNativeCalls.filter((call) => call.command === command),
    command,
  );
}

/**
 * Delivers an event to the page as if the native side had emitted it, once
 * the page listens for it (listeners are registered after the first render).
 * Events arrive in the order they were sent.
 */
export async function emitNativeEvent(
  page: Page,
  event: string,
  payload: unknown,
): Promise<void> {
  type Hooks = {
    __sonolectE2eTell: (event: string, payload: unknown) => Promise<void>;
  };
  // The page itself waits for the listener. `waitForFunction` would hand an
  // object over from it. With two windows, one may be closed while the other
  // still tells it something. While a trace is recorded, as on CI, Playwright
  // 1.66 then fails the test: "Object with guid handle@... was not bound in
  // the connection".
  const tell = () =>
    page.evaluate(
      ({ event, payload }) =>
        (window as typeof window & Hooks).__sonolectE2eTell(event, payload),
      { event, payload },
    );
  for (;;)
    try {
      return await tell();
    } catch (error) {
      // The page was loaded again while the event waited in it.
      if (!String(error).includes("Execution context was destroyed"))
        throw error;
    }
}

/**
 * Lets a command held with the `hold` option finish, once it is waiting, and
 * every other call of it that waits by then. With `job`, only that job of
 * the text model.
 */
export async function releaseNative(
  page: Page,
  command: HeldCommand,
  job?: string,
) {
  type Hooks = {
    __sonolectE2eWaiting: (command: string, job?: string) => boolean;
    __sonolectE2eRelease: (command: string, job?: string) => void;
  };
  await page.waitForFunction(
    ({ command, job }) =>
      (window as typeof window & Hooks).__sonolectE2eWaiting(command, job),
    { command, job },
  );
  await page.evaluate(
    ({ command, job }) =>
      (window as typeof window & Hooks).__sonolectE2eRelease(command, job),
    { command, job },
  );
}
