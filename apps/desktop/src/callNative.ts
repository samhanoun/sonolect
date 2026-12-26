/** The native commands and events of a call. Replaced by a fake in tests. */
import type { CalendarEvent } from "./calendar";
import type { CallStateEvent, HeardSegment } from "./calls";
import type { LiveCaptureNativeResult } from "./liveCapture";
import { captureAppendHeaders } from "./liveCaptureNative";
import { nativeProviderCall } from "./providerSettings";

export type CallSettings = {
  language: string;
  modelPath?: string | undefined;
  /** An online speech service; the local engine when absent. */
  provider?: string | undefined;
  model?: string | undefined;
  /** What the two sides are called in the text. */
  you: string;
  others: string;
  longestMinutes: number;
};

/** A call that went on while the page was loaded again. */
export type CallInProgress = {
  captureId: string;
  elapsedMs: number;
  segments: HeardSegment[];
  ownNotes?: string | null;
  /** The event of the calendar it belongs to. */
  event?: CalendarEvent | null;
  longestMinutes: number;
  /** The online speech service it goes to; none when it stays here. */
  provider?: string | null;
};

export type CallEvents = {
  onState: (event: CallStateEvent) => void;
  onHeard: (event: { captureId: string; segments: HeardSegment[] }) => void;
  onPreview: (event: {
    captureId: string;
    startMs: number;
    text: string;
    track?: string;
  }) => void;
  /** Another app has begun to use the microphone. */
  onNoticed: (app: string) => void;
};

export type CallNative = {
  begin: (settings: CallSettings) => Promise<string>;
  /** Adds 16 kHz mono sound of the microphone. */
  append: (captureId: string, pcm: Uint8Array) => Promise<void>;
  notes: (captureId: string, notes: string) => Promise<void>;
  /**
   * Changes how long the call may last. Returns the minutes that hold now: a
   * time that is over already changes nothing.
   */
  mayLast: (captureId: string, longestMinutes: number) => Promise<number>;
  /** Ends what a page recorded before it was loaded anew. */
  leaveBehind: () => Promise<void>;
  inProgress: () => Promise<CallInProgress | null>;
  finish: (captureId: string) => Promise<LiveCaptureNativeResult>;
  /** Ends the wait for the last words: the call is kept with what it has. */
  stopWaiting: (captureId: string) => Promise<unknown>;
  discard: (captureId: string) => Promise<void>;
  watchForCalls: (on: boolean) => Promise<void>;
  listen: (events: CallEvents) => Promise<() => void>;
};

export const nativeCall: CallNative = {
  begin: (settings) => nativeProviderCall<string>("call_begin", settings),
  append: (captureId, pcm) =>
    nativeProviderCall<void>(
      "call_append",
      pcm,
      captureAppendHeaders(captureId),
    ),
  notes: (id, notes) => nativeProviderCall<void>("call_notes", { id, notes }),
  mayLast: (id, longestMinutes) =>
    nativeProviderCall<number>("call_may_last", { id, longestMinutes }),
  leaveBehind: () => nativeProviderCall<void>("capture_left_behind"),
  inProgress: () =>
    nativeProviderCall<CallInProgress | null>("call_in_progress"),
  finish: (id) =>
    nativeProviderCall<LiveCaptureNativeResult>("call_finish", { id }),
  stopWaiting: (id) => nativeProviderCall("capture_cancel", { id }),
  discard: (id) => nativeProviderCall<void>("call_cancel", { id }),
  watchForCalls: (on) => nativeProviderCall<void>("watch_for_calls", { on }),
  listen: async ({ onState, onHeard, onPreview, onNoticed }) => {
    const { listen } = await import("@tauri-apps/api/event");
    const stops = await Promise.all([
      listen<CallStateEvent>("call-state", ({ payload }) => onState(payload)),
      listen<Parameters<typeof onHeard>[0]>("capture-partial", ({ payload }) =>
        onHeard(payload),
      ),
      listen<Parameters<typeof onPreview>[0]>(
        "capture-preview",
        ({ payload }) => onPreview(payload),
      ),
      listen<string>("call-noticed", ({ payload }) => onNoticed(payload)),
    ]);
    return () => stops.forEach((stop) => stop());
  },
};
