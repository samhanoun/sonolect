/**
 * A dictation that was cancelled can be brought back for some seconds: Esc is
 * easily pressed for something else. The native side keeps its sound that
 * long and no longer (see cancelled.rs). This is what the page asks of it.
 */
import {
  asLiveResult,
  type LiveCaptureNativeResult,
  type LiveCaptureResult,
} from "./liveCapture";
import type { LiveRecording } from "./liveCaptureNative";
import type { NativeCall } from "./privacyControls";

/** How long it can be brought back. */
export const UNDO_CANCEL_MS = 7_000;

/** What makes the text, chosen anew when a dictation is brought back. */
export type SpeechChoice = {
  language?: string;
  modelPath?: string | undefined;
  provider?: string;
  model?: string;
};

type Finished = LiveCaptureResult & { durationMs: number };

export type CancelledDictation = {
  captureId: string;
  /** Whether it can still be brought back, once that is known. */
  kept: Promise<boolean>;
  /** Brings it back, and gives its text. */
  finish: (choice: SpeechChoice) => Promise<Finished>;
  /** Nobody wants it back: nothing of it stays. */
  forget: () => void;
};

const bringBack = async (
  call: NativeCall,
  id: string,
  durationMs: number,
  { language, modelPath, provider, model }: SpeechChoice,
): Promise<Finished> => ({
  ...asLiveResult(
    await call<LiveCaptureNativeResult>("capture_cancel_undo", {
      id,
      ...(language ? { language } : {}),
      ...(modelPath?.trim() ? { modelPath: modelPath.trim() } : {}),
      ...(provider ? { provider } : {}),
      ...(model ? { model } : {}),
    }),
  ),
  durationMs,
});

/** Cancels a dictation while the user speaks. */
export function cancelSpeaking(
  live: LiveRecording,
  durationMs: number,
  call: NativeCall,
): CancelledDictation {
  const id = live.captureId;
  const kept = live.cancel(true).then(
    (kept) => kept === true,
    () => false,
  );
  return {
    captureId: id,
    kept,
    finish: async (choice) => {
      await kept;
      return await bringBack(call, id, durationMs, choice);
    },
    forget: () =>
      void kept
        .then((kept) => kept && call("capture_cancel_over", { id }))
        .catch(() => undefined),
  };
}

/**
 * Cancels one while its text is being made. When that is as good as done, the
 * text comes anyway: it is shown again, or `discard` deletes its recording.
 */
export function cancelWriting(
  id: string,
  coming: Promise<Finished>,
  durationMs: number,
  call: NativeCall,
  discard: (captureId: string) => void,
): CancelledDictation {
  const stopped = call<boolean>("capture_cancel", { id, undo: true }).then(
    (stopped) => stopped === true,
    () => false,
  );
  return {
    captureId: id,
    kept: Promise.resolve(true),
    finish: async (choice) =>
      (await stopped)
        ? await bringBack(call, id, durationMs, choice)
        : await coming,
    forget: () =>
      void stopped
        .then(async (stopped) => {
          if (stopped) await call("capture_cancel_over", { id });
          else {
            const saved = await coming.catch(() => undefined);
            discard(saved?.captureId ?? id);
          }
        })
        .catch(() => undefined),
  };
}
