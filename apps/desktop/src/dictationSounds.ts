/**
 * Short sounds that say how a dictation is going, for a user who looks at
 * another app. They are made here, note by note: there are no files.
 */
import {
  isDictation,
  type DictationOutcome,
  type DictationSource,
} from "./dictationBubble";
import { useDictationSettings } from "./dictationSettings";
import { useDesktopStore, type RecordingState } from "./store/appStore";

export type SoundName =
  | "start"
  | "startLocked"
  | "locked"
  | "stop"
  | "cancelled"
  | "done"
  | "problem";

/**
 * A tone: its pitch, when it comes and how long it rings, in seconds. `soft`
 * is the part of the volume it gets, all of it when nothing is said.
 */
type Note = { hz: number; at: number; lasts: number; soft?: number };

const START: readonly Note[] = [
  { hz: 587, at: 0, lasts: 0.09 },
  { hz: 880, at: 0.07, lasts: 0.15 },
];
/** The user speaks already: it must not startle, or be heard as a word. */
const locked = (at: number): Note => ({ hz: 698, at, lasts: 0.11, soft: 0.4 });

/**
 * Up for "speak now", down for "that was it", twice the same for "never
 * mind", low for "look here".
 */
export const SOUNDS: Record<SoundName, readonly Note[]> = {
  start: START,
  // The microphone took longer to open than the tap.
  startLocked: [...START, locked(0.3)],
  locked: [locked(0)],
  stop: [
    { hz: 880, at: 0, lasts: 0.09 },
    { hz: 587, at: 0.07, lasts: 0.15 },
  ],
  cancelled: [
    { hz: 440, at: 0, lasts: 0.08 },
    { hz: 440, at: 0.12, lasts: 0.13 },
  ],
  done: [
    { hz: 784, at: 0, lasts: 0.1 },
    { hz: 1175, at: 0.09, lasts: 0.2 },
  ],
  problem: [
    { hz: 330, at: 0, lasts: 0.16 },
    { hz: 262, at: 0.17, lasts: 0.26 },
  ],
};

/** At full volume, well below what the computer can do. */
const LOUDEST = 0.4;
const FADE_IN = 0.012;
/** Bluetooth and other sleeping outputs need a moment before the first tone. */
const LEAD = 0.03;
/** An open output keeps headphones awake: it is let go after a while. */
const REST_AFTER_MS = 1500;
/** A sound that comes much later than what it tells would mislead. */
const TOO_LATE_MS = 700;

/** The strength of a tone for a volume of 0 to 100. The ear hears in steps. */
export function loudness(volume: number): number {
  const part = Math.min(100, Math.max(0, volume || 0)) / 100;
  return LOUDEST * part * part;
}

let output: AudioContext | undefined;
let rest: ReturnType<typeof setTimeout> | undefined;

/**
 * Plays one sound. Never fails: a computer without an output, or one whose
 * output was unplugged, stays silent.
 */
export async function playSound(
  name: SoundName,
  volume: number,
  open: () => AudioContext = () => new AudioContext(),
): Promise<void> {
  const peak = loudness(volume);
  if (peak === 0) return;
  try {
    if (!output || output.state === "closed") output = open();
    const context = output;
    clearTimeout(rest);
    const asked = Date.now();
    if (context.state !== "running") await context.resume();
    clearTimeout(rest);
    rest = setTimeout(
      () => void context.suspend().catch(() => undefined),
      REST_AFTER_MS,
    );
    if (Date.now() - asked > TOO_LATE_MS) return;
    const start = context.currentTime + LEAD;
    for (const { hz, at, lasts, soft = 1 } of SOUNDS[name]) {
      const tone = context.createOscillator();
      const level = context.createGain();
      const from = start + at;
      tone.frequency.value = hz;
      level.gain.setValueAtTime(0, from);
      level.gain.linearRampToValueAtTime(peak * soft, from + FADE_IN);
      level.gain.exponentialRampToValueAtTime(0.0001, from + lasts);
      tone.connect(level).connect(context.destination);
      tone.start(from);
      tone.stop(from + lasts);
    }
  } catch {
    // Opened anew for the next sound.
    output = undefined;
  }
}

/** What the store says about the dictation at one moment. */
export type DictationMoment = {
  recordingState: RecordingState;
  dictationSource: DictationSource;
  dictationOutcome: DictationOutcome | undefined;
  startedByHold?: boolean;
  goesOnWithoutKey?: boolean;
};

/**
 * How a dictation ended, once it has. A text that had to be copied instead of
 * pasted is a problem: the user has to do something. One that was only to be
 * copied has no note.
 */
export function dictationEnd({
  recordingState,
  dictationSource,
  dictationOutcome: outcome,
}: DictationMoment): "done" | "problem" | undefined {
  if (!isDictation(dictationSource)) return undefined;
  if (recordingState === "error") return "problem";
  if (recordingState !== "completed" || !outcome) return undefined;
  if (outcome.kind === "inserted" || outcome.kind === "asked") return "done";
  return outcome.kind === "copied" && !outcome.note ? "done" : "problem";
}

/** Whether it goes on without the key that started it. */
const isLocked = ({ startedByHold, goesOnWithoutKey }: DictationMoment) =>
  startedByHold === true && goesOnWithoutKey === true;

/** The sound between two moments, if any. A Studio recording has none. */
export function soundBetween(
  before: DictationMoment,
  now: DictationMoment,
): SoundName | undefined {
  if (!isDictation(now.dictationSource)) return undefined;
  const wasRecording = before.recordingState === "recording";
  if (now.recordingState === "recording") {
    if (!wasRecording) return isLocked(now) ? "startLocked" : "start";
    return isLocked(now) && !isLocked(before) ? "locked" : undefined;
  }
  // Nothing else ends without a word.
  if (
    now.recordingState === "idle" &&
    (wasRecording || before.recordingState === "uploading")
  )
    return "cancelled";
  const end = dictationEnd(now);
  if (
    end &&
    (!dictationEnd(before) || before.dictationOutcome !== now.dictationOutcome)
  )
    return end;
  return wasRecording ? "stop" : undefined;
}

/** Plays the sounds from the main window. Returns what stops it. */
export function startDictationSounds(play = playSound): () => void {
  return useDesktopStore.subscribe((now, before) => {
    const sound = soundBetween(before, now);
    const { sounds, soundVolume } = useDictationSettings.getState();
    if (sound && sounds) void play(sound, soundVolume);
  });
}
