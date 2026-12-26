/**
 * The letters a document is written in. Most voices have no sound for those
 * of another alphabet: an English voice reads a Russian book as silence. The
 * language alone does not tell: files often give a wrong one, and only a few
 * are known from the text.
 *
 * A script is its ISO 15924 code in lower case: "latn", "cyrl". Chinese is
 * "hani" and Japanese "jpan", whichever way they are written.
 */
import { isReadAloud } from "./sentences";
import type { Block } from "./types";

export const LATIN = "latn";
/** Letters that are in none of the scripts below. */
const OTHER = "zzzz";

const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/gu;
/** Those a voice may be found for, the most common first. */
const LETTERS: [script: string, letter: RegExp][] = [
  [LATIN, /\p{Script=Latin}/gu],
  ["cyrl", /\p{Script=Cyrillic}/gu],
  ["arab", /\p{Script=Arabic}/gu],
  ["hani", /\p{Script=Han}/gu],
  ["jpan", KANA],
  ["kore", /\p{Script=Hangul}/gu],
  ["grek", /\p{Script=Greek}/gu],
  ["hebr", /\p{Script=Hebrew}/gu],
  ["deva", /\p{Script=Devanagari}/gu],
  ["thai", /\p{Script=Thai}/gu],
  ["beng", /\p{Script=Bengali}/gu],
  ["taml", /\p{Script=Tamil}/gu],
  ["telu", /\p{Script=Telugu}/gu],
  ["gujr", /\p{Script=Gujarati}/gu],
  ["knda", /\p{Script=Kannada}/gu],
  ["mlym", /\p{Script=Malayalam}/gu],
  ["guru", /\p{Script=Gurmukhi}/gu],
  ["geor", /\p{Script=Georgian}/gu],
  ["armn", /\p{Script=Armenian}/gu],
  ["ethi", /\p{Script=Ethiopic}/gu],
  ["sinh", /\p{Script=Sinhala}/gu],
  ["khmr", /\p{Script=Khmer}/gu],
  ["laoo", /\p{Script=Lao}/gu],
  ["mymr", /\p{Script=Myanmar}/gu],
];

const count = (text: string, letter: RegExp) => text.match(letter)?.length ?? 0;

/**
 * The script of most letters of a text. Latin when it has no letter: every
 * voice can say a number.
 */
export function scriptOfText(text: string): string {
  const letters = count(text, /\p{L}/gu);
  if (!letters) return LATIN;
  let left = letters;
  let best = OTHER;
  let most = 0;
  for (const [script, letter] of LETTERS) {
    const found = count(text, letter);
    if (found > most) [best, most] = [script, found];
    left -= found;
    // No other script can have more.
    if (most >= left) break;
  }
  if (left > most) return OTHER;
  // Japanese has Chinese characters too, but never without its own.
  return best === "hani" && count(text, KANA) > letters / 20 ? "jpan" : best;
}

/** What is looked at in a document: this many blocks, and this much of each. */
const SAMPLED_BLOCKS = 100;
const SAMPLE_CHARACTERS = 200;

const foundIn = new WeakMap<readonly Block[], string>();

/** The script of what is read aloud in a document, found only once. */
export function scriptOfBlocks(blocks: readonly Block[]): string {
  let script = foundIn.get(blocks);
  if (script === undefined) {
    const step = Math.max(1, Math.floor(blocks.length / SAMPLED_BLOCKS));
    const sample = blocks
      .filter((block, index) => index % step === 0 && isReadAloud(block))
      .map(({ text }) => text.slice(0, SAMPLE_CHARACTERS));
    script = scriptOfText(sample.join(" "));
    foundIn.set(blocks, script);
  }
  return script;
}

/** The script a language is written in; "" when it is not known. */
export function scriptOfLanguage(tag: string): string {
  try {
    const { script } = new Intl.Locale(tag.replace(/_/g, "-")).maximize();
    const code = script?.toLowerCase() ?? "";
    return code === "hans" || code === "hant" ? "hani" : code;
  } catch {
    // Not a tag, or an old web engine that cannot say.
    return "";
  }
}
