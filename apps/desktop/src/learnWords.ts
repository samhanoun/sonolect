/** Finds the words to remember in what the user corrected. */
import { applyKnownWords, foldWord, isEveryday } from "./dictationText";
import { formsOf } from "./dictionaryForms";
import type { DictionaryEntry } from "./wisprWorkflow";

export type LearnedWord = Pick<DictionaryEntry, "spoken" | "replacement">;

type Word = { text: string; startsSentence: boolean };

const WORD = /[\p{L}\p{N}][\p{L}\p{M}\p{N}_'’.+#&-]*/gu;

function wordsOf(text: string): Word[] {
  return [...text.matchAll(WORD)].map((match) => ({
    // The full stop of a sentence is not part of its last word.
    text: match[0].replace(/[.'’-]+$/, ""),
    startsSentence: /(?:^|[.!?…:\n]["'“”«»()\s]*)$/u.test(
      text.slice(Math.max(0, match.index - 8), match.index),
    ),
  }));
}

/** Longer stretches than this were rewritten, not corrected. */
const LONGEST_CHANGE = 300;
const LONGEST_NAME = 3;

/** `at` is the place of the first word of `from` in the text before. */
type Change = { at: number; from: Word[]; to: Word[] };

/** The stretches in which two texts differ, word by word. */
function changesBetween(before: Word[], after: Word[]): Change[] | undefined {
  let start = 0;
  while (
    start < before.length &&
    start < after.length &&
    before[start]!.text === after[start]!.text
  )
    start += 1;
  let end = 0;
  while (
    end < before.length - start &&
    end < after.length - start &&
    before[before.length - 1 - end]!.text ===
      after[after.length - 1 - end]!.text
  )
    end += 1;
  const from = before.slice(start, before.length - end);
  const to = after.slice(start, after.length - end);
  if (from.length > LONGEST_CHANGE || to.length > LONGEST_CHANGE)
    return undefined;
  // The longest run of words both have, from each pair of places on.
  const common = Array.from({ length: from.length + 1 }, () =>
    new Array<number>(to.length + 1).fill(0),
  );
  for (let i = from.length - 1; i >= 0; i -= 1)
    for (let j = to.length - 1; j >= 0; j -= 1)
      common[i]![j] =
        from[i]!.text === to[j]!.text
          ? common[i + 1]![j + 1]! + 1
          : Math.max(common[i + 1]![j]!, common[i]![j + 1]!);
  const changes: Change[] = [];
  let change: Change = { at: start, from: [], to: [] };
  let i = 0;
  let j = 0;
  while (i < from.length || j < to.length) {
    if (from[i] && to[j] && from[i]!.text === to[j]!.text) {
      changes.push(change);
      i += 1;
      j += 1;
      change = { at: start + i, from: [], to: [] };
    } else if (
      j >= to.length ||
      (i < from.length && common[i + 1]![j]! >= common[i]![j + 1]!)
    )
      change.from.push(from[i++]!);
    else change.to.push(to[j++]!);
  }
  return [...changes, change].filter(
    ({ from, to }) => from.length > 0 && to.length > 0,
  );
}

/** How many letters to add, drop or change to get from one to the other. */
function distance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1)
      row.push(
        Math.min(
          previous[j]! + 1,
          row[j - 1]! + 1,
          previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
        ),
      );
    previous = row;
  }
  return previous[b.length]!;
}

/** Whether a word is spelled as only names and terms are. */
function looksLikeName(word: Word): boolean {
  return (
    /\p{N}|[+#&]/u.test(word.text) ||
    /^.+\p{Lu}/u.test(word.text) ||
    (/^\p{Lu}/u.test(word.text) && !word.startsSentence)
  );
}

function learned({ from, to }: Change): LearnedWord | undefined {
  if (from.length > LONGEST_NAME || to.length > LONGEST_NAME) return undefined;
  const heard = from.map(({ text }) => text).join(" ");
  const written = to.map(({ text }) => text).join(" ");
  const [said, meant] = [foldWord(heard), foldWord(written)];
  if (meant.length < 3 || to.some(({ text }) => isEveryday(text)))
    return undefined;
  // "sono lect" made one word is a term, whatever its letters.
  const joined = from.length > to.length;
  if (!joined && !to.some(looksLikeName)) return undefined;
  // Another word altogether is a change of mind. A term heard as several
  // words is further from them: "cube control" is kubectl.
  const most = joined ? said.length * 0.5 : meant.length * 0.4;
  if (distance(said, meant) > Math.floor(most)) return undefined;
  const word = { spoken: written, replacement: written };
  // Taught alone, it already catches near spellings.
  if (applyKnownWords(heard, [{ id: "", ...word }]) === written) return word;
  return from.every(({ text }) => isEveryday(text))
    ? undefined
    : { spoken: heard, replacement: written };
}

/** Where the words of one part stand in a row in the whole text. */
function placesOf(part: Word[], whole: Word[]): number[] {
  if (part.length === 0) return [];
  return whole.flatMap((_, at) =>
    part.every(({ text }, index) => whole[at + index]?.text === text)
      ? [at]
      : [],
  );
}

/**
 * The names and terms a correction teaches: near spellings only, never a
 * sentence put another way. Nothing when the text was largely rewritten.
 * With `within`, only what stood in that part counts: a dictation, not what
 * the user typed around it.
 */
export function wordsToLearn(
  before: string,
  after: string,
  known: readonly DictionaryEntry[] = [],
  within?: string,
): LearnedWord[] {
  const [from, to] = [wordsOf(before), wordsOf(after)];
  const changes = changesBetween(from, to);
  if (!changes) return [];
  const changed = changes.reduce((sum, { from }) => sum + from.length, 0);
  if (from.length > 6 && changed > from.length / 2) return [];
  const has = new Set(known.flatMap(formsOf).map((form) => form.toLowerCase()));
  const found = new Map<string, LearnedWord>();
  const part = within === undefined ? undefined : wordsOf(within);
  const places = part && placesOf(part, from);
  for (const change of changes) {
    const end = change.at + change.from.length;
    if (
      part &&
      !places?.some((at) => at <= change.at && end <= at + part.length)
    )
      continue;
    const word = learned(change);
    const said = word?.spoken.toLowerCase();
    if (word && said && !has.has(said)) found.set(said, word);
  }
  return [...found.values()];
}
