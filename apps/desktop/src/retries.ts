/**
 * Recordings that the user has transcribed again, one after the other. It goes
 * on when the page is left. A dictation goes first: the native side waits for
 * it, and so does the clean-up here.
 */
import { create } from "zustand";
import {
  restorePreviousText,
  saveTextAgain,
  type SavedCapture,
} from "./captureStorage";
import type { CleanupLevel } from "./cleanup";
import { countWords } from "./insights";
import { captureKind } from "./libraryView";
import type { NativeCall } from "./privacyControls";
import { sameWords } from "./studioSave";
import { languagesOf } from "./sttLanguages";

/** Each recording in its own language, as far as that is known. */
export const OWN_LANGUAGE = "own";

/** How recordings are transcribed again. */
export type RetryChoice = {
  modelPath: string | null;
  /** A code, "auto" or `OWN_LANGUAGE`. */
  language: string;
  provider?: string;
  model?: string;
  /** Only for dictations: the text of a recording stays as it was said. */
  cleanup?: CleanupLevel;
};

/** What came of it: the text is new, the same, the first one, or none. */
export type RetryEnd = "new" | "same" | "first" | "silent";

export type Retries = {
  running?:
    | { id: string; percent: number; waits: boolean; cleaning: boolean }
    | undefined;
  /** Those that come after it. */
  waiting: readonly string[];
  /** How many of this row are done, and how many it has in all. */
  done: number;
  all: number;
  /** What came of each, until the user has looked at it. */
  ends: Readonly<Record<string, RetryEnd>>;
};

const NOTHING: Retries = { waiting: [], done: 0, all: 0, ends: {} };
export const useRetries = create<Retries>(() => NOTHING);

/** What the native side answers when the user has stopped it. */
export const STOPPED = "This was stopped. The text stays as it was.";

export type RetryTools = {
  call: NativeCall;
  /** How a dictation reads after the clean-up. */
  cleanUp: (
    capture: SavedCapture,
    said: {
      text: string;
      language: string | undefined;
      /** All of them, when there are several. */
      languages?: string[] | undefined;
    },
    level: CleanupLevel,
  ) => Promise<{ text: string; writing: string }>;
  stopCleaning: () => void;
  /** After each recording: the library is read again. */
  refresh: () => Promise<void>;
  /** After the last one, with what is to be said about all of them. */
  finished: (
    ends: readonly { id: string; end?: RetryEnd; problem?: string }[],
  ) => void;
  /** A dictation that failed has a text now. */
  heard: (capture: SavedCapture, said: string, written?: string) => void;
};

let stopped = false;

/** Without an end when it was stopped: the text is as it was before then. */
async function retryOne(
  capture: SavedCapture,
  { cleanup, language, ...choice }: RetryChoice,
  { call, cleanUp, heard }: RetryTools,
): Promise<RetryEnd | undefined> {
  // One with several languages is heard piece by piece.
  const own = languagesOf(capture);
  const told =
    language === OWN_LANGUAGE
      ? own.length === 1
        ? own[0]!
        : "auto"
      : language;
  const result = await call<{
    text?: string;
    language?: string;
    languages?: string[];
  } | null>("retry_local_capture", {
    id: capture.id,
    language: told,
    ...choice,
  });
  const text = result?.text?.trim() ?? "";
  const before = capture.transcript?.trim();
  const dictated = captureKind(capture) === "dictation";
  const shown = capture.finalIsOlder ? undefined : capture.finalText?.trim();
  /** Whether another text took the place of the one from before. */
  let replaced = Boolean(before && text && !sameWords(before, text));
  let written: string | undefined;
  if (text && dictated && cleanup && !stopped) {
    useRetries.setState(({ running }) => ({
      running: running && { ...running, cleaning: true, waits: false },
    }));
    const spoken = result?.language ?? (told === "auto" ? undefined : told);
    const cleaned = await cleanUp(
      capture,
      { text, language: spoken, languages: result?.languages },
      cleanup,
    ).catch((error: unknown) => {
      if (!stopped) throw error;
      return { text: "", writing: "" };
    });
    written = cleaned.text.trim();
    // Stopped meanwhile, only a first text is kept, as the rules write it.
    if (written && !(stopped && before)) {
      await saveTextAgain(call, capture.id, written, {
        writing: cleaned.writing,
        words: countWords(written),
      });
      replaced ||= Boolean(before) && written !== shown;
    }
  }
  if (stopped && before) {
    // The new text took its place before the clean-up began.
    if (replaced)
      await restorePreviousText(call, capture.id).catch((error: unknown) => {
        throw new NotPutBack(messageOf(error));
      });
    return undefined;
  }
  if (!before) {
    if (text) heard(capture, text, written);
    return text ? "first" : "silent";
  }
  return before === text && (written === undefined || written === shown)
    ? "same"
    : "new";
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** It was stopped, and the new text is there all the same. */
class NotPutBack extends Error {}

/**
 * Transcribes recordings again, one after the other. Nothing happens while
 * another row is going on: its button is off then.
 */
export async function startRetries(
  captures: readonly SavedCapture[],
  choice: RetryChoice,
  tools: RetryTools,
): Promise<void> {
  if (useRetries.getState().running || !captures.length) return;
  stopped = false;
  const ends: { id: string; end?: RetryEnd; problem?: string }[] = [];
  const started = new Set(captures.map(({ id }) => id));
  useRetries.setState((state) => ({
    done: 0,
    all: captures.length,
    ends: Object.fromEntries(
      Object.entries(state.ends).filter(([id]) => !started.has(id)),
    ),
  }));
  for (const [index, capture] of captures.entries()) {
    if (stopped) break;
    const { id } = capture;
    useRetries.setState({
      running: { id, percent: 0, waits: false, cleaning: false },
      waiting: captures.slice(index + 1).map((one) => one.id),
      done: index,
    });
    try {
      const end = await retryOne(capture, choice, tools);
      ends.push(end ? { id, end } : { id });
      if (end)
        useRetries.setState((state) => ({
          ends: { ...state.ends, [id]: end },
        }));
    } catch (error) {
      // The user knows that it was stopped.
      ends.push(
        stopped && !(error instanceof NotPutBack)
          ? { id }
          : { id, problem: messageOf(error) },
      );
    }
    // The new text is there before the next one begins.
    await tools.refresh().catch(() => undefined);
  }
  useRetries.setState({ running: undefined, waiting: [], done: 0, all: 0 });
  tools.finished(ends);
}

/** Stops the one that is going on, and those after it. */
export function stopRetries({ call, stopCleaning }: RetryTools) {
  const { running } = useRetries.getState();
  if (!running) return;
  stopped = true;
  useRetries.setState({ waiting: [] });
  if (running.cleaning) stopCleaning();
  else void call("stop_attempt", { id: running.id }).catch(() => undefined);
}

/** How far the native side is (`streaming/attempt.rs`). */
export function retryProgress({
  captureId,
  percent,
  waits,
}: {
  captureId: string;
  percent: number;
  waits: boolean;
}) {
  useRetries.setState(({ running }) =>
    running?.id === captureId && !running.cleaning
      ? { running: { ...running, percent, waits } }
      : {},
  );
}

/** The user has seen what came of it. */
export const retrySeen = (id: string) =>
  useRetries.setState((state) => ({
    ends: Object.fromEntries(
      Object.entries(state.ends).filter(([one]) => one !== id),
    ),
  }));
