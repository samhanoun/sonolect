/** Makes a dictation go on from the text around the cursor. */
import { isEveryday } from "./dictationText";

export type CursorText = {
  /** The last characters before the cursor, and the first after it. */
  before: string;
  after: string;
  /** What the dictation replaces. */
  selected: string;
  /** The field takes one line only, as a search box does. */
  oneLine: boolean;
  /** Only words that would touch are kept apart. Nothing else is fitted. */
  spaceOnly?: boolean;
};

export type FitOptions = {
  language?: string | undefined;
  /** Spellings that keep their capital: the user's dictionary. */
  names?: readonly string[];
};

const LETTER = "[\\p{L}\\p{M}\\p{N}]";
/** Written without spaces between words. */
const UNSPACED =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}。、！？」』）]/u;
/** After these no space goes in: "(", an opening quote, a path, an address. */
const OPENS = /[\s([{<«“„‘/\\@#_=-]$/u;
/** Before these no space goes in. French sets some of them apart. */
const CLOSES = /^[\s.,;:!?…)\]}>»”’'"/\\-]/u;
/** Whether a sentence is under way before the cursor. */
const UNDER_WAY = new RegExp(
  `(?:${LETTER}|[,;(–—-])["'’”»)\\]]*[ \\t\\u00a0\\u202f]*$`,
  "u",
);
/** "I", "NASA", "iPhone", "McKay": the capital is the word's own. */
const OWN_CAPITAL =
  /^(?:I(?![\p{L}\p{M}])|\p{Lu}{2}|\p{Lu}[\p{Ll}\p{M}]*\p{Lu}|\p{Lu}\p{N})/u;

/** Whether the first letter of `text` is a capital wherever it stands. */
export function keepsCapital(
  text: string,
  { language, names = [] }: FitOptions,
) {
  // German nouns have one, and no list here knows a noun from a verb.
  if (language?.toLowerCase().split("-")[0] === "de")
    return !isEveryday(/^[\p{L}\p{M}]+/u.exec(text)?.[0] ?? "");
  return (
    OWN_CAPITAL.test(text) ||
    names.some(
      (name) =>
        /^\p{Lu}/u.test(name) &&
        text.startsWith(name) &&
        !new RegExp(`^${LETTER}`, "u").test(text.slice(name.length)),
    )
  );
}

/**
 * Fits `text` in: a small letter and no full stop in the middle of a sentence,
 * one space where words would touch, none where there is one. Words stay as
 * they are.
 */
export function fitToCursor(
  text: string,
  around: CursorText,
  options: FitOptions = {},
): string {
  if (!text.trim() || /^\n|\n$/.test(text)) return text;
  const { before, after, selected, oneLine, spaceOnly } = around;
  const line = /[^\n]*$/.exec(before)![0];
  const rest = /^[^\n]*/.exec(after)![0];
  let fitted = text;

  // One word that takes the place of another looks like the one it replaces.
  const replaced = selected.trim();
  const middle = !spaceOnly && UNDER_WAY.test(line);
  if (middle && !keepsCapital(fitted, options))
    fitted = fitted.charAt(0).toLowerCase() + fitted.slice(1);
  if (replaced && !/\s/.test(fitted.trim()) && /^\p{Lu}/u.test(replaced))
    fitted = fitted.charAt(0).toUpperCase() + fitted.slice(1);

  // The sentence goes on after the cursor, or the field holds no sentence.
  const goesOn = new RegExp(
    `^[ \\t]*(?:[,;:.!?…)]|\\p{Ll}|\\p{N}|[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}])`,
    "u",
  ).test(rest);
  const sentences = fitted.match(/[.!?…。](?=\s|$)/gu)?.length ?? 0;
  if ((goesOn || (oneLine && sentences === 1)) && !/\.\.\s*$/.test(fitted))
    fitted = fitted.replace(/[.。](\s*)$/u, "$1");

  // A dictation may end with a space for the next one: not before another.
  if (CLOSES.test(rest)) fitted = fitted.replace(/[ \t]+$/, "");
  else if (rest && !/\s$/.test(fitted) && !UNSPACED.test(fitted.slice(-1)))
    fitted += " ";
  const touches =
    line &&
    !OPENS.test(line) &&
    !UNSPACED.test(line.slice(-1)) &&
    !UNSPACED.test(fitted.charAt(0)) &&
    !/^[\s.,;:!?…)\]}»”]/u.test(fitted);
  return touches ? ` ${fitted}` : fitted;
}
