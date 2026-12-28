/**
 * Privacy controls from the product spec: configurable retention for saved
 * recordings and a one-click "Delete all my data".
 *
 * Recordings live in the native capture folder, so deletion happens in Rust
 * (`purge_local_captures`), and so do the reader's documents, in a folder of
 * their own (`reader_purge_books`). Preferences, the dictionary, snippets and
 * drafts live in localStorage under the `sonolect.` prefix. Provider API keys
 * live in the operating system's credential store.
 */

import { getT, type LocaleKeys } from "./i18n";
import { localizeNativeMessage } from "./nativeMessages";
import { KEY_OWNERS } from "./speechServices";

/** 0 keeps recordings until the user deletes them. */
export const RETENTION_DAY_CHOICES = [0, 1, 7, 30, 90] as const;
export type RetentionDays = (typeof RETENTION_DAY_CHOICES)[number];

export const CAPTURE_RETENTION_KEY = "sonolect.captureRetentionDays";

/**
 * How long the sound of a recording stays, when that is not as long as its
 * text. 0 is "as long as the text", and what every version before did.
 */
export const SOUND_RETENTION_SETTING = "sonolect.soundRetentionDays";
const STORAGE_PREFIX = "sonolect.";
/** What the native side says when the system keeps no keys. */
const NO_KEYRING = "OS credential storage is unavailable.";

type StorageLike = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem" | "key" | "length"
>;
export type NativeCall = <T>(
  command: string,
  args?: Record<string, unknown>,
) => Promise<T>;

function browserStorage(): StorageLike | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export function retentionLabel(days: RetentionDays) {
  const t = getT();
  return days === 0
    ? t("studio.retention.forever")
    : t.count("studio.retention.days", days);
}

export function loadCaptureRetentionDays(
  storage: StorageLike | undefined = browserStorage(),
): RetentionDays {
  try {
    const value = Number(storage?.getItem(CAPTURE_RETENTION_KEY));
    return (RETENTION_DAY_CHOICES as readonly number[]).includes(value)
      ? (value as RetentionDays)
      : 0;
  } catch {
    return 0;
  }
}

export function saveCaptureRetentionDays(
  days: RetentionDays,
  storage: StorageLike | undefined = browserStorage(),
) {
  try {
    storage?.setItem(CAPTURE_RETENTION_KEY, String(days));
  } catch {
    // Storage can be unavailable or full; the default (keep) still applies.
  }
}

/** The choices for the sound: those that end before the text does. */
export const soundChoices = (text: RetentionDays): readonly RetentionDays[] =>
  RETENTION_DAY_CHOICES.filter(
    (days) => days === 0 || text === 0 || days < text,
  );

/** 0 when the sound stays as long as the text. */
export function loadSoundRetentionDays(
  text: RetentionDays = loadCaptureRetentionDays(),
  storage: StorageLike | undefined = browserStorage(),
): RetentionDays {
  try {
    const value = Number(storage?.getItem(SOUND_RETENTION_SETTING));
    return (soundChoices(text) as readonly number[]).includes(value)
      ? (value as RetentionDays)
      : 0;
  } catch {
    return 0;
  }
}

export function saveSoundRetentionDays(
  days: RetentionDays,
  storage: StorageLike | undefined = browserStorage(),
) {
  try {
    storage?.setItem(SOUND_RETENTION_SETTING, String(days));
  } catch {
    // As with the recordings: the sound stays then.
  }
}

const DAY_MS = 86_400_000;

/**
 * How many of these recordings a retention of `days` deletes now: those
 * made more than that many days ago, except pinned ones, as
 * `purge_local_captures` picks them. It also deletes old system-audio files
 * that an earlier version left without a record. The library does not list
 * them, so they are not counted here.
 */
export function countExpiredCaptures(
  captures: readonly {
    createdAtMs: number;
    addedAtMs?: number | undefined;
    pinned?: boolean | undefined;
  }[],
  days: RetentionDays,
  nowMs = Date.now(),
): number {
  if (days === 0) return 0;
  const cutoffMs = nowMs - days * DAY_MS;
  return captures.filter(
    ({ pinned, createdAtMs, addedAtMs = createdAtMs }) =>
      pinned !== true && addedAtMs < cutoffMs,
  ).length;
}

/** How many of these recordings lose their sound now, and keep their text. */
export const countExpiredSounds = (
  captures: readonly {
    createdAtMs: number;
    addedAtMs?: number | undefined;
    pinned?: boolean | undefined;
    hasAudio?: boolean | undefined;
  }[],
  days: RetentionDays,
  nowMs = Date.now(),
): number =>
  countExpiredCaptures(
    captures.filter(({ hasAudio }) => hasAudio !== false),
    days,
    nowMs,
  );

/**
 * Deletes recordings older than the user keeps them, and the sound of those
 * whose text stays longer. Returns how many recordings went.
 */
export async function applyCaptureRetention(
  call: NativeCall,
  days: RetentionDays = loadCaptureRetentionDays(),
  soundDays: RetentionDays = loadSoundRetentionDays(days),
): Promise<number> {
  const removed = days
    ? await call<number>("purge_local_captures", { olderThanDays: days })
    : 0;
  if (soundDays) await call("purge_local_sounds", { olderThanDays: soundDays });
  return removed;
}

export type DeleteAllResult = {
  recordingsRemoved: number;
  settingsRemoved: number;
  /** Steps that could not be completed, in plain language. */
  problems: string[];
};

/** What still works with the user's data, and stops before it is deleted. */
const workers = new Set<() => void>();

/**
 * Asks to be told before "Delete all my data" deletes anything, to stop what
 * could bring some of it back. Returns the way out.
 */
export function beforeDeletingAll(stop: () => void): () => void {
  workers.add(stop);
  return () => void workers.delete(stop);
}

function stopWorkers() {
  for (const stop of workers)
    try {
      stop();
    } catch {
      // The native side stops its own work all the same, and the rest has to
      // be deleted whatever happens here.
    }
}

/**
 * Deletes everything Sonolect keeps about the user on this device: recordings
 * and transcripts, the reader's documents, saved API keys, the access of AI
 * tools, the dictionary, snippets, drafts, preferences and the log. Downloaded
 * speech models and reading voices are not personal data and are kept.
 * What `beforeDeletingAll` was given runs first.
 * In a build with sync, `forgetSync` forgets the sync key and the sync state
 * first, so that nothing syncs to or from this device again.
 */
export async function deleteAllLocalData(
  call: NativeCall,
  storage: StorageLike | undefined = browserStorage(),
  options: { forgetSync?: () => Promise<void> } = {},
): Promise<DeleteAllResult> {
  const problems: string[] = [];
  stopWorkers();
  if (options.forgetSync) {
    try {
      await options.forgetSync();
    } catch (error) {
      problems.push(
        getT()("studio.privacy.problemSync", {
          reason: error instanceof Error ? error.message : String(error),
        }),
      );
    }
  }
  let recordingsRemoved = 0;
  try {
    recordingsRemoved = await call<number>("purge_local_captures", {
      olderThanDays: null,
    });
  } catch (error) {
    problems.push(
      getT()("studio.privacy.problemRecordings", {
        reason: error instanceof Error ? error.message : String(error),
      }),
    );
  }
  try {
    await call("reader_purge_books");
  } catch (error) {
    // The native sentence itself says that it is about the documents.
    problems.push(error instanceof Error ? error.message : String(error));
  }
  for (const provider of KEY_OWNERS) {
    try {
      await call("delete_provider_key", { provider });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      // Without a keyring there is no key to delete. That is no problem, in
      // whichever language it is said.
      if (
        !/requires Windows|unavailable/i.test(reason) &&
        reason !== localizeNativeMessage(NO_KEYRING)
      ) {
        problems.push(
          getT()("studio.privacy.problemKey", { provider, reason }),
        );
      }
    }
  }
  try {
    await call("forget_ai_tools");
  } catch (error) {
    problems.push(
      getT()("studio.privacy.problemSettings", {
        reason: error instanceof Error ? error.message : String(error),
      }),
    );
  }
  const rest: [LocaleKeys, () => Promise<unknown>][] = [
    ["studio.privacy.problemSettings", () => call("own_program_forget")],
    // The address in the key store opens the calendar to whoever has it.
    ["studio.privacy.problemSettings", () => call("calendar_forget")],
    ["studio.privacy.problemLog", () => call("diagnostics_clear")],
    // The places of the bubble name the screens of this computer.
    [
      "studio.privacy.problemSettings",
      () => call("bubble_put", { edge: "bottom", follows: "window" }),
    ],
    ["studio.privacy.problemSettings", () => call("assistant_forget")],
    ["studio.privacy.problemSettings", () => call("notes_window_forget")],
  ];
  for (const [problem, work] of rest) {
    try {
      await work();
    } catch (error) {
      problems.push(
        getT()(problem, {
          reason: error instanceof Error ? error.message : String(error),
        }),
      );
    }
  }
  let settingsRemoved = 0;
  try {
    if (storage) {
      const keys: string[] = [];
      for (let index = 0; index < storage.length; index++) {
        const key = storage.key(index);
        if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
      }
      for (const key of keys) storage.removeItem(key);
      settingsRemoved = keys.length;
    }
  } catch (error) {
    problems.push(
      getT()("studio.privacy.problemSettings", {
        reason: error instanceof Error ? error.message : String(error),
      }),
    );
  }
  return { recordingsRemoved, settingsRemoved, problems };
}
