/**
 * What is decided about a call while it is recorded: what each side has
 * said, whether a side is silent that should not be, and when to ask whether
 * it is over. The recording itself is made on the native side.
 */
import { isCallTrack, type CallTrack } from "./segmentEditor";
import type { TranscriptSegment } from "./segmentEditor";

/** How one side is doing, as the native side says several times a second. */
export type SideState = {
  /** The loudest moment since the last time, from 0 to 1. */
  level: number;
  /** How long nobody has spoken on it. */
  quietMs: number;
  /** How long there has been no sound at all, not even that of a room. */
  deadMs: number;
  /** There was a sound since the call began. */
  heard: boolean;
};

export type CallStateEvent = {
  captureId: string;
  elapsedMs: number;
  /** It is as long as it may be: nothing more is recorded. */
  full: boolean;
  you: SideState;
  others: SideState;
  /** Why the sound of the computer is not recorded right now. */
  othersProblem?: string;
};

/** Why the microphone gives nothing right now. */
export const MIC_PROBLEMS = [
  "blocked",
  "missing",
  "busy",
  "gone",
  "muted",
  "failed",
] as const;
export type CallMicProblem = (typeof MIC_PROBLEMS)[number];

export const SILENT_SIDE: SideState = {
  level: 0,
  quietMs: 0,
  deadMs: 0,
  heard: false,
};

/** A microphone that is on hears at least the room. */
const NEVER_HEARD_MS: Record<CallTrack, number> = {
  you: 10_000,
  // The others may be waiting to be let in.
  others: 20_000,
};
/** Call apps send nothing at all while nobody speaks, for a while. */
const STOPPED_MS: Record<CallTrack, number> = { you: 60_000, others: 120_000 };

export type SideProblem = "never" | "stopped";

/**
 * Whether a side is silent in a way the user should know about. Somebody who
 * only listens is no problem.
 */
export function sideProblem(
  track: CallTrack,
  side: SideState,
): SideProblem | undefined {
  if (!side.heard)
    return side.deadMs >= NEVER_HEARD_MS[track] ? "never" : undefined;
  return side.deadMs >= STOPPED_MS[track] ? "stopped" : undefined;
}

/** After so long without a voice on either side, the call may be over. */
export const CALL_QUIET_MS = 60_000;

export const isQuiet = ({
  you,
  others,
}: Pick<CallStateEvent, "you" | "others">): boolean =>
  Math.min(you.quietMs, others.quietMs) >= CALL_QUIET_MS;

/**
 * Whether to ask if the call is over. Once the user has said that it goes
 * on, not before somebody has spoken again.
 */
export function silenceQuestion(
  asked: "no" | "asking" | "goesOn",
  quiet: boolean,
): "no" | "asking" | "goesOn" {
  if (!quiet) return "no";
  return asked === "no" ? "asking" : asked;
}

/** A warning before the time limit ends the call. */
const ENDS_SOON_MS = 5 * 60_000;
export function minutesLeft(
  elapsedMs: number,
  longestMinutes: number,
): number | undefined {
  const left = longestMinutes * 60_000 - elapsedMs;
  return left <= ENDS_SOON_MS
    ? Math.max(1, Math.ceil(left / 60_000))
    : undefined;
}

export type HeardSegment = {
  startMs: number;
  endMs: number;
  text: string;
  speaker?: string | null;
  track?: string;
};

/**
 * Puts what was just understood where it belongs: the two sides are written
 * down one after the other, and not in the order they spoke.
 */
export function withHeard(
  segments: readonly TranscriptSegment[],
  heard: readonly HeardSegment[],
  captureId: string,
): TranscriptSegment[] {
  const next = [...segments];
  for (const { startMs, endMs, text, speaker, track } of heard) {
    if (!text.trim()) continue;
    const segment: TranscriptSegment = {
      id: `call-${track ?? ""}-${startMs}-${next.length}`,
      startMs,
      endMs: Math.max(startMs, endMs),
      text: text.trim(),
      captureId,
      ...(speaker?.trim() ? { speaker: speaker.trim() } : {}),
      ...(isCallTrack(track) ? { track } : {}),
    };
    let at = next.length;
    while (at > 0 && next[at - 1]!.startMs > startMs) at -= 1;
    next.splice(at, 0, segment);
  }
  return next;
}

/** The words of a side that are still being spoken. */
export type OpenWords = Partial<
  Record<CallTrack, { startMs: number; text: string }>
>;

/** Leaves out what has been written down for good meanwhile. */
export function stillOpen(
  open: OpenWords,
  segments: readonly TranscriptSegment[],
): OpenWords {
  const next: OpenWords = {};
  for (const track of ["you", "others"] as const) {
    const words = open[track];
    if (!words?.text.trim()) continue;
    const written = segments.some(
      (segment) => segment.track === track && segment.startMs >= words.startMs,
    );
    if (!written) next[track] = words;
  }
  return next;
}

export type CallTurn = {
  key: string;
  startMs: number;
  endMs: number;
  track: CallTrack | undefined;
  speaker: string;
  text: string;
  /** How many characters at its end are still being spoken. */
  open?: number;
};

/** A longer turn is easier to read, and to find a moment in, in parts. */
const LONGEST_TURN = 600;
const TURN_PAUSE_MS = 30_000;

/** Whether somebody only goes on with what they were saying. */
const goesOnWith = (
  turn: CallTurn | undefined,
  next: Pick<CallTurn, "speaker" | "track" | "startMs">,
): turn is CallTurn =>
  turn !== undefined &&
  turn.speaker === next.speaker &&
  turn.track === next.track &&
  turn.text.length < LONGEST_TURN &&
  next.startMs - turn.endMs < TURN_PAUSE_MS;

/** What was said, one block for each time somebody speaks. */
export function callTurns(segments: readonly TranscriptSegment[]): CallTurn[] {
  const turns: CallTurn[] = [];
  for (const segment of segments) {
    const { id, startMs, endMs, track } = segment;
    const speaker = segment.speaker?.trim() ?? "";
    const text = segment.text.trim();
    const last = turns.at(-1);
    if (goesOnWith(last, { speaker, track, startMs })) {
      last.text += ` ${text}`;
      last.endMs = endMs;
    } else turns.push({ key: id, startMs, endMs, track, speaker, text });
  }
  return turns;
}

/** What the voices of the others are called, in the order they spoke. */
export const othersIn = (turns: readonly CallTurn[]): string[] => [
  ...new Set(
    turns.flatMap(({ track, speaker }) => (track === "you" ? [] : speaker)),
  ),
];

/**
 * The turns with what is being spoken right now, where it will stay once it
 * is finished. `nameOf` is for a side that has not said anything yet.
 */
export function withSpoken(
  turns: readonly CallTurn[],
  spoken: Partial<Record<CallTrack, { startMs: number; text: string }>>,
  nameOf: (track: CallTrack) => string,
): CallTurn[] {
  const all = [...turns];
  const now = (["you", "others"] as const)
    .flatMap((track) => {
      const words = spoken[track];
      return words ? [{ track, ...words }] : [];
    })
    .sort((a, b) => a.startMs - b.startMs);
  for (const { track, startMs, text } of now) {
    const before = turns.filter((turn) => turn.track === track).at(-1);
    const speaker = before?.speaker || nameOf(track);
    const last = all.at(-1);
    if (goesOnWith(last, { speaker, track, startMs }))
      all[all.length - 1] = {
        ...last,
        text: `${last.text} ${text}`,
        open: text.length,
      };
    else
      all.push({
        key: track,
        startMs,
        endMs: startMs,
        track,
        speaker,
        text,
        open: text.length,
      });
  }
  return all;
}
