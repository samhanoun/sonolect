/**
 * A summary that is kept with its recording: what it says, how it was made,
 * and from which text. It is a field of the recording that every version of
 * Sonolect keeps (`local_history/summary.rs`).
 */
import type { SavedCapture } from "./captureStorage";
import type { NativeCall } from "./privacyControls";
import type { SavedCaptureSegment } from "./segmentEditor";
import {
  SUMMARY_TEMPLATES,
  inOrder,
  type AnyTemplate,
  type Summary,
  type SummaryTemplate,
} from "./summaries";

export type SavedSummary = {
  /** One of ours, or the name of one of the user's own. */
  template: string;
  own?: true;
  /** The language that was asked for; empty for that of the recording. */
  language: string;
  model: string;
  madeAtMs: number;
  /** Stands for the text it was made from (see `textMark`). */
  of: string;
  /** In order. The keys are those of `Summary`. */
  parts: { key: string; lines: string[] }[];
  /** The tasks that are ticked. */
  done: string[];
};

/**
 * Stands for the words of a text, so that a summary knows whether they are
 * still the same. The spaces between them do not count.
 */
export function textMark(text: string): string {
  // Two sums of 32 bits: far more than enough to tell two versions apart.
  let one = 0xdeadbeef;
  let two = 0x41c6ce57;
  let length = 0;
  for (const word of text.split(/\s+/)) {
    if (!word) continue;
    for (let at = 0; at <= word.length; at += 1) {
      // A space after each word: "a bc" is not "ab c".
      const letter = at < word.length ? word.charCodeAt(at) : 32;
      one = Math.imul(one ^ letter, 2654435761);
      two = Math.imul(two ^ letter, 1597334677);
    }
    length += word.length + 1;
  }
  one = Math.imul(one ^ (one >>> 16), 2246822507);
  two = Math.imul(two ^ (two >>> 13), 3266489909);
  return [length, one >>> 0, two >>> 0]
    .map((sum) => sum.toString(36))
    .join("-");
}

const texts = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((one): one is string => typeof one === "string")
    : [];

/** The summary of a recording as it was saved, by this version or another. */
export function savedSummary(
  capture: Pick<SavedCapture, "extra"> | undefined,
): SavedSummary | undefined {
  const saved = capture?.extra?.summary as Partial<SavedSummary> | undefined;
  if (!saved || !Array.isArray(saved.parts)) return undefined;
  const parts = saved.parts.flatMap((part: unknown) => {
    const { key, lines } = (part ?? {}) as { key?: unknown; lines?: unknown };
    const said = texts(lines);
    return typeof key === "string" && said.length ? [{ key, lines: said }] : [];
  });
  if (!parts.length) return undefined;
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  return {
    template: text(saved.template),
    ...(saved.own === true ? { own: true } : {}),
    language: text(saved.language),
    model: text(saved.model),
    madeAtMs: Number(saved.madeAtMs) || 0,
    of: text(saved.of),
    parts,
    done: texts(saved.done),
  };
}

/** Its parts as they are written and copied. */
export const summaryOf = ({ parts }: SavedSummary): Summary =>
  Object.fromEntries(parts.map(({ key, lines }) => [key, lines]));

/**
 * A new summary, ready to be saved. Tasks that stay the same stay ticked.
 */
export function toSave(
  summary: Summary,
  {
    template,
    language,
    model,
    text,
    before,
    now = Date.now(),
  }: {
    template: AnyTemplate;
    language: string;
    model: string;
    /** The words it was made from. */
    text: string;
    before?: SavedSummary | undefined;
    now?: number;
  },
): SavedSummary {
  const parts = Object.entries(inOrder(summary, template)).flatMap(
    ([key, lines]) => (lines?.length ? [{ key, lines }] : []),
  );
  const tasks = summary.tasks ?? [];
  return {
    ...(typeof template === "string"
      ? { template }
      : { template: template.name, own: true as const }),
    language,
    model,
    // Later than the one it replaces, also when that comes from a device whose
    // clock is ahead.
    madeAtMs: Math.max(now, (before?.madeAtMs ?? 0) + 1),
    of: textMark(text),
    parts,
    done: before?.done.filter((task) => tasks.includes(task)) ?? [],
  };
}

/** Ticks a task, or takes the tick away. */
export const ticked = (summary: SavedSummary, task: string): SavedSummary => ({
  ...summary,
  done: summary.done.includes(task)
    ? summary.done.filter((one) => one !== task)
    : [...summary.done, task],
});

/** One of our templates, when it was made with one that is still there. */
export const templateOf = ({
  template,
  own,
}: SavedSummary): SummaryTemplate | undefined =>
  !own && template in SUMMARY_TEMPLATES
    ? (template as SummaryTemplate)
    : undefined;

/** Saves the summary of a recording, or removes it. */
export function saveSummary(
  call: NativeCall,
  id: string,
  summary: SavedSummary | null,
): Promise<void> {
  return call<void>("save_summary", { id, summary });
}

/** The words of a text that say what it is about: long ones, and numbers. */
const wordsIn = (text: string) =>
  new Set(text.toLowerCase().match(/[\p{L}\p{M}]{4,}|\p{N}+/gu) ?? []);

/** So many words have to be the same before a moment is sure. */
const LEAST_SHARED = 3;
/** And so many of all those in the sentence. */
const LEAST_PART = 0.6;
/** The next best place may have so many of them at most. */
const MOST_ELSEWHERE = 0.6;

/**
 * Where in the recording a sentence of a summary comes from. Only when one
 * place has most of its words and no other comes near it: a wrong moment is
 * worse than none.
 */
export function momentOf(
  line: string,
  segments: readonly SavedCaptureSegment[],
): number | undefined {
  const words = [...wordsIn(line)];
  if (words.length < LEAST_SHARED) return undefined;
  const said = segments.map(({ text }) => wordsIn(text));
  // A sentence often goes over into the next segment.
  const shared = segments.map((_, index) => {
    const next = said[index + 1];
    return words.filter((word) => said[index]!.has(word) || next?.has(word))
      .length;
  });
  const most = Math.max(0, ...shared);
  if (most < LEAST_SHARED || most < words.length * LEAST_PART) return undefined;
  let best = shared.indexOf(most);
  // The segment itself, not the one before it that adds nothing.
  const next = said[best + 1];
  if (next && words.filter((word) => next.has(word)).length === most) best += 1;
  const elsewhere = shared.some(
    (count, index) =>
      Math.abs(index - best) > 1 && count > most * MOST_ELSEWHERE,
  );
  const { startMs, endMs, approx } = segments[best]! as SavedCaptureSegment & {
    approx?: boolean;
  };
  // A text without times was only cut into pieces.
  return elsewhere || approx || !(endMs > startMs) ? undefined : startMs;
}
