/**
 * The numbers of the user's dictations, which stay when recordings are
 * deleted. They are in a small file on this computer; the native side writes
 * it (`local_history/usage.rs`). The words are counted here, where the day and
 * the hour of the user are known.
 */
import { create } from "zustand";
import type { SavedCapture } from "./captureStorage";
import {
  countDays,
  countWords,
  dayKey,
  isDictated,
  type Usage,
} from "./insights";
import type { NativeCall } from "./privacyControls";

/** What is shown: nothing until the file was read. */
export const useUsage = create<{ usage: Usage | undefined }>(() => ({
  usage: undefined,
}));

/** A dictation can end while the library is counted: then once more. */
const TRIES = 3;

/**
 * Reads the numbers. The first time, they begin with what is in the library,
 * before the user's own time limits take some of it away.
 */
export async function readUsage(
  call: NativeCall,
  list: () => Promise<SavedCapture[]>,
): Promise<Usage | undefined> {
  let usage = await call<Usage | null>("usage_counts");
  for (let tries = 0; !usage && tries < TRIES; tries += 1) {
    const dictated = (await list())
      .filter(isDictated)
      .sort((one, other) => other.createdAtMs - one.createdAtMs);
    const begun = await call<boolean>("usage_begin", {
      days: countDays(dictated),
      seen: dictated.map(({ id }) => id),
    });
    if (begun) usage = await call<Usage | null>("usage_counts");
  }
  useUsage.setState({ usage: usage ?? undefined });
  return usage ?? undefined;
}

/**
 * Counts a dictation that has ended, once. The native side leaves out one that
 * is not in the library: nothing of it is to stay.
 */
export function countDictation(
  call: NativeCall,
  id: string,
  {
    said,
    written = said,
    app,
    now = new Date(),
  }: {
    said: string;
    /** After the clean-up. */
    written?: string | undefined;
    app?: string | undefined;
    now?: Date;
  },
): Promise<void> {
  // Nothing was said: there is nothing to count until it has a text.
  if (!said.trim()) return Promise.resolve();
  return call<void>("count_dictation", {
    id,
    ended: {
      day: dayKey(now),
      hour: now.getHours(),
      words: countWords(written),
      said: countWords(said),
      app: app ?? null,
    },
  });
}

/** Removes the numbers. They go on from nothing. */
export async function forgetUsage(call: NativeCall): Promise<void> {
  await call("usage_forget");
  const usage = await call<Usage | null>("usage_counts");
  useUsage.setState({ usage: usage ?? undefined });
}
