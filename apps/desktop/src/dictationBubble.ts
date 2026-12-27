/**
 * Floating dictation bubble: the always-on-top glass pill that shows the
 * dictation state while you talk in any app, then pastes the result into the
 * app that has focus.
 *
 * The main window owns the microphone, the speech engine and insertion. The
 * bubble window (label "recorder") only renders what the main window sends it
 * and sends back button presses. This module holds the shared protocol and the
 * pure helpers so both sides (and the tests) agree on it.
 */

import type { LocaleKeys, SupportedLocale, Translator } from "./i18n";
import type { RecordingState } from "./store/appStore";
import { cutAt } from "./wholeSigns";

export const BUBBLE_WINDOW_LABEL = "recorder";
export const MAIN_WINDOW_LABEL = "main";

/** main → bubble: full state snapshot (sent on every change). */
export const BUBBLE_STATE_EVENT = "sonolect://bubble/state";
/** main → bubble: microphone level frames while listening. */
export const BUBBLE_LEVEL_EVENT = "sonolect://bubble/level";
/** bubble → main: button presses. */
export const BUBBLE_ACTION_EVENT = "sonolect://bubble/action";
/** bubble → main: the bubble mounted and wants the current state. */
export const BUBBLE_READY_EVENT = "sonolect://bubble/ready";

export type BubbleVisibility = "always" | "dictating" | "off";
export const BUBBLE_VISIBILITY_KEY = "sonolect.bubbleVisibility";
export const DEFAULT_BUBBLE_VISIBILITY: BubbleVisibility = "dictating";

export const BUBBLE_TEXTS = ["off", "line", "panel"] as const;
/** How much of what is heard the bubble shows during a dictation. */
export type BubbleText = (typeof BUBBLE_TEXTS)[number];

export type BubblePhase =
  | "idle"
  | "listening"
  | "transcribing"
  /** A text model rewrites what is selected in the app in front. */
  | "rewriting"
  | "inserted"
  | "copied"
  | "error"
  /** The user cancelled a dictation, and can still bring it back. */
  | "cancelled"
  /** A word the user corrected went into the dictionary. */
  | "learned"
  /** A shortcut chose another language for the next dictation. */
  | "language"
  /** A call is recorded, with both sides. Never with a text of it. */
  | "call"
  /** Its last words are being written down. */
  | "callEnding"
  /** Another app seems to be in a call: whether to record it. */
  | "callNoticed"
  /** Something to know that is about no dictation. Said once. */
  | "message";

export type DictationSource = "app" | "hotkey" | "bubble";

/** The edge of the screen the bubble sits on. */
export const BUBBLE_EDGES = ["bottom", "top", "left", "right"] as const;
export type BubbleEdge = (typeof BUBBLE_EDGES)[number];

export function isBubbleEdge(value: unknown): value is BubbleEdge {
  return (BUBBLE_EDGES as readonly unknown[]).includes(value);
}

/**
 * What happened to the last bubble dictation once it was transcribed. `note`
 * is what the bubble says about it when the usual line would not do.
 */
export type DictationOutcome =
  /** `secret`: it went into a password field, and its text is not told. */
  | { kind: "inserted"; text: string; note?: string; secret?: true }
  | {
      kind: "copied";
      text: string;
      reason: string;
      note?: string;
      secret?: true;
    }
  /** `soft`: somebody whispered, and nothing was understood. */
  | { kind: "empty"; soft?: true }
  /** It was a question: the window of the assistant has the answer. */
  | { kind: "asked" }
  | { kind: "error"; message: string };

export type BubbleState = {
  phase: BubblePhase;
  /** Listening, but the microphone is still opening: not the time to speak. */
  starting?: boolean;
  /** Epoch ms when listening, or transcribing, started, for the live timer. */
  startedAt: number | null;
  /** Short status line under the pill (live text, result preview or error). */
  detail: string | null;
  /** So many characters at its end are still being spoken, and can change. */
  provisional?: number;
  /** `detail` is live text in a panel of three lines. */
  panel?: boolean;
  /** Accelerator shown in the idle hint, e.g. "Ctrl+Shift+M". */
  hotkey: string;
  /** Cancel shortcut shown in the cancel tooltip, e.g. "Esc" / "Échap". */
  cancelKey?: string;
  /** It is about a selection that is rewritten, not about a dictation. */
  rewrite?: boolean;
  /** Epoch ms until which a cancelled dictation can be brought back. */
  until?: number;
  /** The recording of the dictation that failed can be tried again. */
  retry?: boolean;
  /** `detail` says that something is wrong. This helps, if anything does. */
  notice?: { action?: string };
  /**
   * The interface language. The bubble is a window of its own, with its own
   * i18n store, so the main window tells it which language to speak.
   */
  locale: SupportedLocale;
  /**
   * The capture is a dictation into the app in front (started from the bubble
   * or a global hotkey), not a recording made in the Studio.
   */
  dictation: boolean;
  /**
   * The language of what is being said, once it is known, or the one that was
   * just chosen. Only for who has more than one.
   */
  language?: string;
  /** The pill sits on this side of its window. */
  edge?: BubbleEdge;
  /** Whether the bubble can be dragged somewhere else. */
  movable?: boolean;
  /** `detail` is a word to put in the dictionary, if the user wants that. */
  asks?: boolean;
};

export type BubbleAction =
  | "toggle"
  | "finish"
  | "cancel"
  | "forget-words"
  | "remember-words"
  | "undo-cancel"
  /** Tries the dictation that failed once more. */
  | "retry"
  | "call-stop"
  /** Does what the notice offers. */
  | "notice"
  /** The right click. */
  | "menu"
  /** The bubble follows the pointer, until one of the two others. */
  | "drag"
  | "drop"
  | "drag-cancel"
  /** Screens came or went, or the taskbar moved. */
  | "screen-changed";

const BUBBLE_ACTIONS: readonly BubbleAction[] = [
  "toggle",
  "finish",
  "cancel",
  "forget-words",
  "remember-words",
  "undo-cancel",
  "retry",
  "call-stop",
  "notice",
  "menu",
  "drag",
  "drop",
  "drag-cancel",
  "screen-changed",
];

/** A hand that clicks moves less than this, in pixels. */
const DRAG_DISTANCE = 4;

export function isDrag(
  from: { x: number; y: number },
  to: { x: number; y: number },
): boolean {
  return Math.hypot(to.x - from.x, to.y - from.y) >= DRAG_DISTANCE;
}

export function isBubbleAction(value: unknown): value is BubbleAction {
  return (
    typeof value === "string" &&
    (BUBBLE_ACTIONS as readonly string[]).includes(value)
  );
}

export function parseBubbleVisibility(
  raw: string | null | undefined,
): BubbleVisibility {
  return raw === "always" || raw === "dictating" || raw === "off"
    ? raw
    : DEFAULT_BUBBLE_VISIBILITY;
}

/** Map the store's capture state plus the last outcome to what the bubble shows. */
export function bubblePhaseFor(
  recordingState: RecordingState,
  outcome: DictationOutcome | undefined,
  source: DictationSource,
): BubblePhase {
  switch (recordingState) {
    case "requesting-permission":
    case "recording":
      return "listening";
    case "uploading":
      return "transcribing";
    case "error":
      return "error";
    case "completed":
      // In-app captures land in the editor; the bubble just goes back to idle.
      if (source === "app") return "idle";
      // Transcribed, still pasting into the focused app.
      return outcome ? phaseOfOutcome(outcome) : "transcribing";
    default:
      return "idle";
  }
}

export function phaseOfOutcome({ kind }: DictationOutcome): BubblePhase {
  if (kind === "asked") return "idle";
  // A failure, or nothing heard: said, so it does not look like a paste that
  // went missing.
  return kind === "inserted" || kind === "copied" ? kind : "error";
}

/** A dictation is pasted into the app in front; a Studio recording is not. */
export function isDictation(source: DictationSource): boolean {
  return source !== "app";
}

/**
 * Whether what the bubble shows can be cancelled from outside the Studio,
 * with Esc or the bubble's ✕. Cancelling throws the audio away, and Esc is a
 * global shortcut that every other app loses while it is registered, so only
 * a dictation in progress qualifies. A recording made in the Studio can be
 * stopped from the bubble, never discarded. A rewrite can always be left: the
 * selection then stays as it is.
 */
export function canCancel(phase: BubblePhase, dictation: boolean): boolean {
  return (
    phase === "rewriting" ||
    (dictation && (phase === "listening" || phase === "transcribing"))
  );
}

const DETAIL_MAX = 64;
/** An error gets up to three lines: it says what to do next. */
const ERROR_DETAIL_MAX = 150;
/** One line under the pill. */
const LIVE_DETAIL_MAX = 42;

export function previewDetail(text: string, max = DETAIL_MAX): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${cutAt(flat, max - 1).trimEnd()}…`;
}

/** Chinese, Japanese and Korean characters are about twice as wide. */
const WIDE =
  /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/;

/**
 * The end of the live text, from the start of a word. `max` counts wide
 * characters as two.
 */
export function liveTail(text: string, max: number): string {
  const characters = [...text.replace(/\s+/g, " ").trim()];
  let start = characters.length;
  let width = 0;
  while (start > 0) {
    width += WIDE.test(characters[start - 1]!) ? 2 : 1;
    if (width > max) break;
    start -= 1;
  }
  const tail = characters.slice(start).join("");
  if (start === 0) return tail;
  // Wide characters are not written in words with spaces between them.
  return `…${WIDE.test(tail[0] ?? "") ? tail : tail.slice(tail.indexOf(" ") + 1)}`;
}

/** A bit more than three lines of the panel, which cuts them at the top. */
const LIVE_PANEL_MAX = 220;

/** The last words heard so far, or null before the first ones. */
export function bubbleLiveDetail(
  text: string,
  how: BubbleText = "line",
): string | null {
  if (how === "off") return null;
  return (
    liveTail(text, how === "panel" ? LIVE_PANEL_MAX : LIVE_DETAIL_MAX) || null
  );
}

/**
 * The line under the pill. `pasteKey` is the paste shortcut as this platform
 * shows it: "Ctrl+V", or "⌘V" on macOS.
 */
export function bubbleDetailFor(
  phase: BubblePhase,
  outcome: DictationOutcome | undefined,
  voiceError: string | undefined,
  t: Translator,
  pasteKey = "Ctrl+V",
): string | null {
  if (phase === "inserted" && outcome?.kind === "inserted") {
    return outcome.note ?? previewDetail(outcome.text);
  }
  if (phase === "copied" && outcome?.kind === "copied") {
    return outcome.note ?? t("bubble.copiedDetail", { key: pasteKey });
  }
  if (phase === "error") {
    if (outcome?.kind === "empty") return t("studio.transcribe.noSpeech");
    if (outcome?.kind === "error") {
      return previewDetail(outcome.message, ERROR_DETAIL_MAX);
    }
    if (voiceError) {
      return previewDetail(humanizeVoiceError(voiceError, t), ERROR_DETAIL_MAX);
    }
    return t("bubble.error.generic");
  }
  return null;
}

/** The store's error keys, said short enough for the line under the pill. */
const VOICE_ERROR_KEYS: Record<string, LocaleKeys> = {
  "error.micUnavailable": "bubble.error.micUnavailable",
  "error.micPermissionDenied": "bubble.error.micPermissionDenied",
  "error.mediaRecorderUnsupported": "bubble.error.mediaRecorderUnsupported",
  "error.recordingError": "bubble.error.recordingError",
  "error.sendFailed": "bubble.error.sendFailed",
};

export function humanizeVoiceError(code: string, t: Translator): string {
  const key = Object.hasOwn(VOICE_ERROR_KEYS, code)
    ? VOICE_ERROR_KEYS[code]
    : undefined;
  // Any other error key the store reports, or a message as it arrived.
  return key ? t(key) : t.message(code);
}

/** Whether the bubble window should be on screen. */
export function shouldShowBubble(
  visibility: BubbleVisibility,
  phase: BubblePhase,
): boolean {
  // Only asked by who turned the reminder on, bubble or not. A message comes
  // once, and there is no other place for it while the window is closed.
  if (phase === "callNoticed" || phase === "message") return true;
  if (visibility === "off") return false;
  if (visibility === "always") return true;
  return phase !== "idle";
}

/**
 * How long a finished state stays before idle. An error takes longer to read,
 * and a learned word can be taken back.
 */
export function lingerMsFor(phase: BubblePhase, notice = false): number {
  // Nobody waits for it, so it takes a moment to be noticed.
  if (phase === "message") return 12_000;
  return notice || phase === "error" || phase === "learned" ? 7000 : 2200;
}

/** A transcription shorter than this shows no timer: it would only flash. */
export const TRANSCRIBING_TIMER_DELAY_MS = 1000;

/** Bubble window sizes in logical pixels (the window hugs the pill). */
export const BUBBLE_IDLE_SIZE = { width: 132, height: 40 } as const;
export const BUBBLE_ACTIVE_SIZE = { width: 300, height: 92 } as const;
/** Room for three lines of live text, for who wants to read along. */
export const BUBBLE_PANEL_SIZE = { width: 380, height: 132 } as const;
/** Room for three lines under the pill. */
export const BUBBLE_ERROR_SIZE = { width: 300, height: 124 } as const;
/** And for the button that helps. */
export const BUBBLE_NOTICE_SIZE = { width: 300, height: 156 } as const;

export function bubbleSizeFor(
  phase: BubblePhase,
  notice = false,
  panel = false,
): {
  width: number;
  height: number;
} {
  if (notice) return BUBBLE_NOTICE_SIZE;
  if (panel) return BUBBLE_PANEL_SIZE;
  if (phase === "idle") return BUBBLE_IDLE_SIZE;
  return phase === "error" || phase === "message"
    ? BUBBLE_ERROR_SIZE
    : BUBBLE_ACTIVE_SIZE;
}

/**
 * Root-mean-square of a block of PCM samples, scaled to a 0..1 meter value.
 * `quiet`: for somebody who whispers. That is some 25 dB softer than speech,
 * so the meter goes by decibels, from a silent room to a normal voice.
 */
export function levelFromSamples(
  samples: ArrayLike<number>,
  quiet = false,
): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i] ?? 0;
    sum += s * s;
  }
  const rms = Math.sqrt(sum / samples.length);
  // Speech RMS sits around 0.02–0.2; a soft-knee curve keeps quiet voices visible.
  const scaled = quiet
    ? Math.min(1, Math.max(0, (20 * Math.log10(rms) + 74) / 50))
    : Math.min(1, Math.sqrt(rms * 6));
  return Math.round(scaled * 100) / 100;
}

/** Keep a rolling window of the last `count` levels for the waveform. */
export function pushLevel(
  history: number[],
  level: number,
  count = 18,
): number[] {
  const next = history.length >= count ? history.slice(1) : history.slice();
  next.push(Math.max(0, Math.min(1, level)));
  return next;
}

export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/**
 * "CommandOrControl+Shift+M" → "Ctrl+Shift+M" (or ⌘⇧M on macOS). `names`
 * gives keys their name in the interface language, such as Shift → "Maj".
 */
export function displayAccelerator(
  accelerator: string,
  mac = false,
  names: Readonly<Record<string, string>> = {},
): string {
  const parts = accelerator.split("+").map((p) => p.trim());
  const escapeLabel = names.Escape ?? names.Esc ?? "Esc";
  if (mac) {
    const map: Record<string, string> = {
      CommandOrControl: "⌘",
      Shift: "⇧",
      Alt: "⌥",
      Control: "⌃",
      Escape: escapeLabel,
      Esc: escapeLabel,
    };
    return parts.map((p) => map[p] ?? p).join("");
  }
  return parts
    .map((p) => {
      if (p === "CommandOrControl" || p === "Control")
        return names.Ctrl ?? "Ctrl";
      if (p === "Escape" || p === "Esc") return escapeLabel;
      return Object.hasOwn(names, p) ? (names[p] ?? p) : p;
    })
    .join("+");
}

/**
 * The short form for a small key cap: ⌘⇧M on macOS, "Ctrl ⇧ M" elsewhere.
 */
export function compactAccelerator(
  accelerator: string,
  mac = false,
  names: Record<string, string> = {},
): string {
  if (mac) return displayAccelerator(accelerator, true, names);
  return displayAccelerator(accelerator, false, { ...names, Shift: "⇧" })
    .split("+")
    .join(" ");
}
