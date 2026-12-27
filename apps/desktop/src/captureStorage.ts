/**
 * How saved recordings are kept on disk, and what is asked of the native side
 * about them.
 *
 * A recording is always made as a 16 kHz mono WAV, the speech engine's
 * format, which survives a crash mid-recording. With compressed storage,
 * each finished recording is then turned into Ogg Opus on the native side
 * (`compress_local_captures`), about a tenth of the size. In high quality, a
 * live recording also writes a 48 kHz Opus copy while it is made (stereo
 * when its source is), which takes the WAV's place when it ends. Playback
 * and transcribing again work the same with every format.
 */
import type { CalendarEvent } from "./calendar";
import type { NativeCall } from "./privacyControls";
import type { DictationOutcome } from "./dictationBubble";
import { countWords } from "./insights";
import type { SavedCaptureSegment } from "./segmentEditor";
import type { CaptureVersion } from "./store/appStore";

export type CaptureKind = "dictation" | "recording" | "file" | "call";

/** A saved recording as `list_local_captures` lists it. */
export type SavedCapture = {
  id: string;
  createdAtMs: number;
  durationMs: number;
  /** What was said, as the engine wrote it or as it was edited since. */
  transcript: string | null;
  error: string | null;
  language: string | null;
  /** Timed segments; recordings saved by older versions have none. */
  segments?: SavedCaptureSegment[];
  /** False for a note that came through sync: its recording stays on the device that made it. */
  hasAudio?: boolean;
  /** Fields a note synced from another device may carry. */
  title?: string;
  refinedText?: string;
  pinned?: boolean;
  /** The app that made the note ("desktop" or "mobile"); absent: this one. */
  origin?: string;
  /** On a conflict copy: the note it was copied from. */
  conflictOf?: string;
  updatedAtMs?: number;
  /** Its version for sync, while sync is on. */
  hlc?: CaptureVersion;
  /** What synced notes carry beyond the fields of their format. */
  extra?: {
    dictated?: boolean;
    /** The user's own words to find it by (see `tags.ts`). */
    tags?: unknown;
    /** Its summary (see `savedSummary.ts`). */
    summary?: unknown;
  };

  // What only this device knows; none of it syncs.
  /** Absent on recordings from before it was kept, and on synced ones. */
  kind?: CaptureKind;
  /** A transcript from a file, and when it came in: it never had a sound. */
  addedAtMs?: number;
  /** Put together or typed in the Studio: it never had a sound either. */
  composed?: boolean;
  /** The text as it was pasted or copied. */
  finalText?: string;
  /** The transcript was changed after `finalText` was made from it. */
  finalIsOlder?: boolean;
  /** The name of the app the text went to. */
  app?: string;
  outcome?: "pasted" | "copied";
  /** How the text was written: "rules", or the level of the clean-up. */
  writing?: string;
  /** A program of the user's own changed it after that. */
  byProgram?: boolean;
  /** It was written as a command, into a terminal. */
  asCommand?: boolean;
  /** How many words `finalText` has. */
  words?: number;
  /** What the user wrote down during a call. */
  ownNotes?: string;
  /** The event of the user's calendar that a call belongs to. */
  event?: CalendarEvent;
  /**
   * All languages of a recording with more than one, the main one first. That
   * one is its `language`: a version that does not know this list reads it.
   */
  languages?: string[];
  /** The speech model wrote down in English what was said in `language`. */
  inEnglish?: boolean;
  /** The speech service did not answer, and the local model wrote it down. */
  tookOver?: boolean;
  /**
   * The text before the recording was last transcribed again, or before an
   * edit took the place of a refined text.
   */
  previous?: {
    transcript: string;
    refinedText?: string;
    segments?: SavedCaptureSegment[];
    language?: string;
    finalIsOlder?: boolean;
    /** What went out then, where a new text took its place too. */
    final?: {
      text?: string;
      writing?: string;
      byProgram?: boolean;
      words?: number;
    };
  };
};

/**
 * A note that came through sync: it has no recording here (recordings do not
 * sync) and names the app that made it, which recordings made here do not.
 * A recording made here whose audio is gone is not one.
 */
export function cameThroughSync(capture: SavedCapture): boolean {
  return capture.hasAudio === false && capture.origin !== undefined;
}

/**
 * Keeps what was pasted or copied beside what was said, on this device only.
 * Never fails, as the text is where it should be already. Says whether the
 * recording changed.
 */
export async function keepDictationResult(
  call: NativeCall,
  id: string,
  outcome: DictationOutcome,
  {
    app,
    writing,
    byProgram = false,
    asCommand = false,
  }: {
    /** The name of the app it went to, when that is known. */
    app?: string | undefined;
    /** "rules", or the level of the clean-up. */
    writing: string;
    /** Whether a program of the user's own changed the text. */
    byProgram?: boolean;
    /** Whether it was written as a command. */
    asCommand?: boolean;
  },
): Promise<boolean> {
  if (outcome.kind !== "inserted" && outcome.kind !== "copied") return false;
  const finalText = outcome.text.trim();
  if (!finalText) return false;
  const pasted = outcome.kind === "inserted";
  try {
    await call<void>("save_dictation_result", {
      id,
      result: {
        finalText,
        outcome: pasted ? "pasted" : "copied",
        // Where a copied text went is not known.
        app: pasted ? app : undefined,
        writing,
        ...(byProgram ? { byProgram } : {}),
        ...(asCommand ? { asCommand } : {}),
        words: countWords(finalText),
      },
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Names a recording, marks it as a favourite or changes the notes of a call.
 * An empty title or note removes it.
 */
export function updateCaptureDetails(
  call: NativeCall,
  id: string,
  details: { title?: string; pinned?: boolean; ownNotes?: string },
): Promise<void> {
  return call<void>("update_capture_details", { id, ...details });
}

/**
 * Gives tags to recordings and notes, and takes others from them. Those that
 * could not be changed are answered.
 */
export async function changeTags(
  call: NativeCall,
  {
    recordings = [],
    notes = [],
    add = [],
    remove = [],
  }: Partial<
    Record<"recordings" | "notes" | "add" | "remove", readonly string[]>
  >,
): Promise<string[]> {
  return (
    (await call<string[] | null>("change_tags", {
      recordings,
      notes,
      add,
      remove,
    })) ?? []
  );
}

/** Renames a tag wherever it is. Without a new name it is removed there. */
export function renameTag(
  call: NativeCall,
  tag: string,
  to?: string,
): Promise<number> {
  return call<number>("rename_tag", { tag, to: to ?? null });
}

/**
 * Keeps how a dictation reads after it was transcribed again. The text from
 * before stays with the words it was made from.
 */
export function saveTextAgain(
  call: NativeCall,
  id: string,
  text: string,
  { writing, words }: { writing: string; words: number },
): Promise<void> {
  return call<void>("save_text_again", { id, text, writing, words });
}

/** Swaps the text with the one from before it was transcribed again. */
export function restorePreviousText(
  call: NativeCall,
  id: string,
): Promise<void> {
  return call<void>("restore_previous_text", { id });
}

export const PENDING_DELETES_KEY = "sonolect.pendingDeletes";
/** How long a deletion can be undone. */
export const UNDO_DELETE_MS = 10_000;

export type PendingDeletes = {
  /** The recordings that are about to be deleted: the library hides them. */
  ids: () => ReadonlySet<string>;
  /** Those that can still be brought back. */
  waiting: () => readonly string[];
  /** Deletes recordings, unless `undo` is called in time. */
  remove: (ids: readonly string[]) => void;
  /** Takes the last deletion back. */
  undo: () => void;
  /** Leaves this one there: it was saved again. */
  keep: (id: string) => void;
  /** Deletes at once what is still waiting. */
  flush: () => Promise<void>;
};

/**
 * Deletions that wait a few seconds, so that a wrong click costs nothing. What
 * waits is written down: when the app is closed meanwhile, the deletion the
 * user asked for is carried out at the next start.
 */
export function createPendingDeletes({
  call,
  changed,
  reload,
  failed,
  storage = browserStorage(),
  delayMs = UNDO_DELETE_MS,
}: {
  call: NativeCall;
  /** After `ids` or `waiting` changed. */
  changed: () => void;
  /** Reads the library again. What is gone stays hidden until it has. */
  reload: () => Promise<unknown>;
  /** Without a message when only some could not be deleted. */
  failed: (message?: string) => void;
  storage?: StorageLike | undefined;
  delayMs?: number;
}): PendingDeletes {
  let waiting: string[] = [];
  /** Asked for, not answered yet. */
  let deleting: readonly string[] = [];
  let shown: ReadonlySet<string> = new Set();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const update = () => {
    shown = new Set([...waiting, ...deleting]);
    try {
      storage?.setItem(PENDING_DELETES_KEY, JSON.stringify([...shown]));
    } catch {
      // Only a deletion that the app is closed on would be forgotten.
    }
    changed();
  };

  const flush = async () => {
    clearTimeout(timer);
    if (!waiting.length) return;
    const ids = waiting;
    deleting = [...deleting, ...ids];
    waiting = [];
    changed();
    let kept: string[] = [];
    let message: string | undefined;
    try {
      kept = await call<string[]>("delete_local_captures", { ids });
    } catch (error) {
      kept = ids;
      message = error instanceof Error ? error.message : String(error);
    }
    await reload().catch(() => undefined);
    const done = new Set(ids);
    deleting = deleting.filter((id) => !done.has(id));
    update();
    if (kept.length) failed(message);
  };

  const left = readPendingDeletes(storage);
  if (left.length) {
    waiting = left;
    shown = new Set(left);
    // Not before the caller holds what this returns: `changed` reads it. A
    // deletion asked for until then has sent these off already.
    queueMicrotask(() => {
      if (waiting === left) void flush();
    });
  }

  return {
    ids: () => shown,
    waiting: () => waiting,
    remove: (ids) => {
      // One deletion can be undone at a time: the one before is final now.
      void flush();
      if (!ids.length) return;
      waiting = [...ids];
      timer = setTimeout(() => void flush(), delayMs);
      update();
    },
    undo: () => {
      clearTimeout(timer);
      waiting = [];
      update();
    },
    keep: (id) => {
      if (!waiting.includes(id)) return;
      waiting = waiting.filter((one) => one !== id);
      if (!waiting.length) clearTimeout(timer);
      update();
    },
    flush,
  };
}

function readPendingDeletes(storage: StorageLike | undefined): string[] {
  try {
    const saved: unknown = JSON.parse(
      storage?.getItem(PENDING_DELETES_KEY) ?? "[]",
    );
    return Array.isArray(saved)
      ? saved.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

export const CAPTURE_FORMATS = ["wav", "opus", "hq"] as const;
export type CaptureFormat = (typeof CAPTURE_FORMATS)[number];

/** How a live recording is made: what `capture_begin` takes. */
export type CaptureQuality = "speech" | "high";

/** High quality for the "hq" choice; speech quality otherwise. */
export function captureQuality(
  format: CaptureFormat = loadCaptureFormat(),
): CaptureQuality {
  return format === "hq" ? "high" : "speech";
}

export const CAPTURE_FORMAT_KEY = "sonolect.captureFormat";

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function browserStorage(): StorageLike | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export function isCaptureFormat(value: unknown): value is CaptureFormat {
  return (CAPTURE_FORMATS as readonly unknown[]).includes(value);
}

/** The saved choice; WAV until the user picks another one. */
export function loadCaptureFormat(
  storage: StorageLike | undefined = browserStorage(),
): CaptureFormat {
  try {
    const value = storage?.getItem(CAPTURE_FORMAT_KEY);
    return isCaptureFormat(value) ? value : "wav";
  } catch {
    return "wav";
  }
}

export function saveCaptureFormat(
  format: CaptureFormat,
  storage: StorageLike | undefined = browserStorage(),
) {
  try {
    storage?.setItem(CAPTURE_FORMAT_KEY, format);
  } catch {
    // Storage can be unavailable or full; the default (WAV) still applies.
  }
}

export type CompressResult = {
  /** Recordings compressed by this call. */
  recordings: number;
  bytesFreed: number;
  /** Recordings that could not be compressed; they stay as WAV. */
  failed: number;
};

/** Compresses every finished recording that is still a WAV. */
export function compressCaptures(call: NativeCall): Promise<CompressResult> {
  return call<CompressResult>("compress_local_captures");
}

/**
 * Applies the storage choice after a recording or an import: compresses what
 * is still WAV when the user chose compressed storage or high quality (whose
 * imports and interrupted recordings are kept as Opus too), and does nothing
 * otherwise. Recordings are never expanded back.
 */
export async function applyCaptureFormat(
  call: NativeCall,
  format: CaptureFormat = loadCaptureFormat(),
): Promise<CompressResult | undefined> {
  if (format === "wav") return undefined;
  return compressCaptures(call);
}

/** Opus at 24 kbit/s (speech) and at 96 kbit/s (high quality, stereo). */
const OPUS_BYTES_PER_MS = { opus: 3, hq: 12 } as const;

/**
 * What a finished live recording is saved as. A WAV's size is exact (a
 * 44-byte header, then 32 bytes a millisecond); an Opus file's is its
 * bitrate's, the most it takes.
 */
export function savedCaptureMetadata(
  durationMs: number,
  format: CaptureFormat = loadCaptureFormat(),
): { durationMs: number; mimeType: string; sizeBytes: number } {
  const ms = Math.max(0, Math.round(durationMs));
  return format === "wav"
    ? { durationMs: ms, mimeType: "audio/wav", sizeBytes: 44 + ms * 32 }
    : {
        durationMs: ms,
        mimeType: "audio/ogg",
        sizeBytes: ms * OPUS_BYTES_PER_MS[format],
      };
}

const SIZE_UNITS = ["kilobyte", "megabyte", "gigabyte"] as const;

/** "512 kB", "12.4 MB", "1.2 GB": a size the way the locale writes it. */
export function formatSize(bytes: number, locale: string): string {
  let value = Math.max(0, bytes) / 1000;
  let unit = 0;
  while (value >= 1000 && unit < SIZE_UNITS.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: SIZE_UNITS[unit],
    unitDisplay: "short",
    maximumFractionDigits: value < 100 && unit > 0 ? 1 : 0,
  }).format(value);
}
