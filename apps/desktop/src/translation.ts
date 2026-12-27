/**
 * Translates a finished transcript with the text model, one part after the
 * other. Every part keeps its times and its speaker, for only its text is new.
 */
import { languageOf, translationFault } from "./cleanup";
import type { DraftOpenedVersion } from "./persistence";
import type { TranscriptSegment } from "./segmentEditor";
import { getLanguageByCode } from "./sttLanguages";
import type { TextRunner } from "./textEngine";
import {
  SYSTEM,
  TransformError,
  answerOf,
  textParts,
  transformText,
} from "./transforms";

/** A translation in the editor, instead of what was said. */
export type Translated = {
  /** The language it is in. */
  to: string;
  /** Its own entry in the library, once it was saved. */
  savedAs?: string;
  /**
   * The version of that entry that this text is, when known: a save keeps
   * what sync wrote since.
   */
  savedVersion?: DraftOpenedVersion["hlc"];
  /**
   * What was said. Kept here too, for the way back: the steps that can be
   * undone are limited, and are gone after a restart.
   */
  original?: Original;
};

export type Original = {
  transcript: string;
  transcriptSegments: TranscriptSegment[];
  openedVersion?: DraftOpenedVersion | null;
  /** Which text it is, as long as the app runs (the store's `textNumber`). */
  textNumber?: number;
};

export type TranslateOptions = {
  to: string;
  run: TextRunner;
  /** The name of the task, to cancel it by. */
  job: string;
  /** How many parts are done. */
  onPart?: (done: number, all: number) => void;
  /** Asked before each request. */
  stopped?: () => boolean;
};

/**
 * Short parts go to the model together: a sentence is translated better with
 * those around it, and a call of an hour is done in a fraction of the time.
 */
const MOST_TOGETHER = 10;
const LONGEST_TOGETHER = 1200;

/**
 * The parts that are translated in one go, by their place in the list. One
 * with several lines goes alone: they would look like other parts.
 */
export function togetherIn(
  texts: readonly string[],
  /** Which of them are to be translated at all. */
  wanted: readonly number[],
): number[][] {
  const groups: number[][] = [];
  const several = (index: number) => texts[index]!.trim().includes("\n");
  let length = 0;
  for (const index of wanted) {
    const last = groups.at(-1);
    length += texts[index]!.length;
    if (
      last &&
      !several(index) &&
      !several(last[0]!) &&
      last.length < MOST_TOGETHER &&
      last.at(-1) === index - 1 &&
      length <= LONGEST_TOGETHER
    )
      last.push(index);
    else {
      groups.push([index]);
      length = texts[index]!.length;
    }
  }
  return groups;
}

const NUMBERED = /^\s*\[(\d+)\]\s*(.*)$/;

/** The lines of an answer without their numbers, if none is missing. */
export function numberedLines(
  answer: string,
  count: number,
): string[] | undefined {
  const lines = answer.split("\n").filter((line) => line.trim());
  const texts = lines.map((line, index) => {
    const [, number, text] = NUMBERED.exec(line) ?? [];
    return Number(number) === index + 1 ? text?.trim() : undefined;
  });
  return texts.length === count && texts.every(Boolean)
    ? (texts as string[])
    : undefined;
}

/** Several parts at once, or nothing when the model mixed them up. */
async function translateTogether(
  texts: readonly string[],
  { to, run, job }: TranslateOptions,
): Promise<string[] | undefined> {
  const name = getLanguageByCode(to)?.name ?? "English";
  const lines = texts.map((text, index) => `[${index + 1}] ${text.trim()}`);
  try {
    const answer = await answerOf(lines.join("\n"), {
      run,
      job,
      system: SYSTEM,
      wanted: `Translate it into ${name}. Each line is a part of a conversation and starts with its number in brackets. Write one line for each, in the same order, with the same number. Keep names, numbers and links.`,
      growth: 2.5,
    });
    const found = numberedLines(answer, texts.length);
    const right = found?.every(
      (text, index) => !translationFault(texts[index]!, text, to),
    );
    return right ? found : undefined;
  } catch (error) {
    // What the model wrote was of no use. Anything else stays an error.
    if (error instanceof TransformError) return undefined;
    throw error;
  }
}

/** One part, however long it is, or nothing when the model fails at it. */
async function translateOne(
  text: string,
  { to, run, job, stopped }: TranslateOptions,
): Promise<string | undefined> {
  let result = "";
  for (const part of textParts(text)) {
    if (stopped?.()) return undefined;
    if (!/\p{L}/u.test(part)) {
      result += part;
      continue;
    }
    try {
      result += await transformText(part, "translate", {
        own: [],
        translateTo: to,
        run,
        job,
      });
    } catch (error) {
      if (error instanceof TransformError) return undefined;
      throw error;
    }
  }
  return result;
}

/** Whether there is anything to translate in it. */
const needsIt = (text: string, to: string) =>
  /\p{L}/u.test(text) && languageOf(text) !== to;

/**
 * The texts in the other language. A part that is in it already stays as it
 * is, and so does one that the model fails at: `failed` says how many.
 */
export async function translateTexts(
  texts: readonly string[],
  options: TranslateOptions,
): Promise<{ texts: string[]; changed: number; failed: number }> {
  const { to, onPart, stopped } = options;
  const result = [...texts];
  const wanted = texts.flatMap((text, index) =>
    needsIt(text, to) ? [index] : [],
  );
  let done = 0;
  let failed = 0;
  for (const group of togetherIn(texts, wanted)) {
    if (stopped?.()) break;
    onPart?.(done, wanted.length);
    const all = group.map((index) => texts[index]!);
    const together =
      group.length > 1 ? await translateTogether(all, options) : undefined;
    for (const [place, index] of group.entries()) {
      if (stopped?.()) break;
      const text =
        together?.[place] ?? (await translateOne(all[place]!, options));
      if (text) result[index] = text;
      else failed += 1;
      done += 1;
      if (!together) onPart?.(done, wanted.length);
    }
  }
  const changed = result.filter((text, index) => text !== texts[index]).length;
  return { texts: result, changed, failed };
}
