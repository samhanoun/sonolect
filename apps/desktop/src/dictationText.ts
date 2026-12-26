/**
 * What a dictation says about itself: "new line", "scratch that", "press
 * enter", the name of a snippet, a word from the dictionary the engine
 * nearly got right. All of it runs on this device, with no model.
 */
import type { DictionaryEntry, Snippet } from "./wisprWorkflow";

type SpokenCommand = "newParagraph" | "newLine" | "scratch" | "pressEnter";

/**
 * The words of each command. A command counts only when it stands on its own,
 * between two pauses: the engine writes those as punctuation. "We need a new
 * line of products" is a sentence, not a command.
 */
const COMMAND_PHRASES: Record<SpokenCommand, readonly string[]> = {
  newParagraph: [
    "new paragraph",
    "next paragraph",
    "nouveau paragraphe",
    "nuevo párrafo",
    "neuer absatz",
    "nuovo paragrafo",
    "novo parágrafo",
  ],
  newLine: [
    "new line",
    "newline",
    "next line",
    "nouvelle ligne",
    "à la ligne",
    "retour à la ligne",
    "nueva línea",
    "neue zeile",
    "nuova riga",
    "nova linha",
  ],
  scratch: [
    "scratch that",
    "delete that",
    "efface ça",
    "effacez ça",
    "supprime ça",
    "borra eso",
    "streich das",
    "cancella questo",
    "apaga isso",
    "apague isso",
  ],
  pressEnter: [
    "press enter",
    "hit enter",
    "appuie sur entrée",
    "appuyez sur entrée",
    "pulsa enter",
    "pulsa intro",
    "drücke enter",
    "premi invio",
    "pressione enter",
    "aperte enter",
  ],
};

const COMMAND_OF = new Map<string, SpokenCommand>(
  (
    Object.entries(COMMAND_PHRASES) as [SpokenCommand, readonly string[]][]
  ).flatMap(([command, phrases]) =>
    phrases.map((phrase) => [phrase, command] as const),
  ),
);

/** Scripts written without spaces: a word there may stand anywhere. */
const UNSPACED =
  "\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Thai}";
const STARTS_UNSPACED = new RegExp(`^[${UNSPACED}]`, "u");
const ENDS_UNSPACED = new RegExp(`[${UNSPACED}]$`, "u");
/** A letter, mark, digit or underscore of a script that has spaces. */
const WORD_CHARACTER = `(?![${UNSPACED}])[\\p{L}\\p{M}\\p{N}_]`;

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * A pattern for `said` as a whole word. Unlike `\b`, which knows only ASCII
 * letters, a word may start or end with an accented letter ("café", "Éric")
 * or a symbol ("C++"). The character before is matched, in a group of its
 * own, rather than looked behind, which older WebKit cannot do.
 */
export function wholeWord(said: string, pattern = escapeRegex(said)): string {
  const before = STARTS_UNSPACED.test(said)
    ? "()"
    : `(^|[^\\p{L}\\p{M}\\p{N}_]|[${UNSPACED}])`;
  const after = ENDS_UNSPACED.test(said) ? "" : `(?!${WORD_CHARACTER})`;
  return `${before}${pattern}${after}`;
}

/** Longest first, so "new paragraph" is never read as part of another. */
const COMMANDS = new RegExp(
  `(^|[.,;:!?…\\n])([ \\t]*)(${[...COMMAND_OF.keys()]
    .sort((a, b) => b.length - a.length)
    .map((phrase) => escapeRegex(phrase).replace(/ /g, "[ \\t]+"))
    .join("|")})(?=[ \\t]*(?:[.,;:!?…\\n]|$))[ \\t]*[.,;:!?…]*[ \\t]*`,
  "iu",
);

export type SpokenText = {
  text: string;
  /** The dictation ended with "press enter". */
  pressEnter: boolean;
  /** Where a snippet wants the cursor, when that is not the end. */
  cursorAt?: number;
};

/** What was said before `text` ends, without its last sentence. */
function withoutLastSentence(text: string): string {
  const said = text.replace(/[\s.,;:!?…]+$/u, "");
  const end = Math.max(
    said.lastIndexOf("\n") + 1,
    ...[...said.matchAll(/[.!?…]+["'’”»)]*\s+/gu)].map(
      (match) => match.index + match[0].length,
    ),
  );
  return said.slice(0, end);
}

/**
 * Carries out the commands said in a dictation, in the order they were said.
 * Without `spokenEnter`, "press enter" is text like any other.
 */
export function applySpokenCommands(
  raw: string,
  { spokenEnter = false }: { spokenEnter?: boolean | undefined } = {},
): SpokenText {
  let before = "";
  let rest = raw;
  let pressEnter = false;
  for (;;) {
    const match = COMMANDS.exec(rest);
    if (!match) break;
    const [whole, mark = "", , phrase = ""] = match;
    const command = COMMAND_OF.get(
      phrase.toLowerCase().normalize("NFC").replace(/\s+/g, " "),
    );
    const said = before + rest.slice(0, match.index) + mark;
    const after = rest.slice(match.index + whole.length);
    if (command === "pressEnter" && (!spokenEnter || after.trim())) {
      // Only at the end: in the middle, it is what somebody was told to do.
      before = said + whole.slice(mark.length);
    } else if (command === "pressEnter") {
      pressEnter = true;
      before = said;
    } else if (command === "scratch") {
      before = withoutLastSentence(said);
    } else {
      // Two in a row leave an empty line between them.
      before =
        said.replace(/[ \t]+$/, "") + (command === "newLine" ? "\n" : "\n\n");
    }
    rest = after;
  }
  return { text: before + rest, pressEnter };
}

/** Private characters that hold the place of a snippet while text is tidied. */
const HOLD_START = "\uE000";
const HOLD_END = "\uE001";
export const HELD = new RegExp(`${HOLD_START}(\\d+)${HOLD_END}`, "gu");

const triggerWords = (trigger: string) =>
  trigger
    .replace(/^\//, "")
    .split(/[\s_-]+/)
    .filter(Boolean);

/**
 * How a snippet is called. Speech has no slash: "/signature" is also "slash
 * signature". A trigger of several words may come back with other spacing or
 * a comma where the speaker paused.
 */
function triggerPattern(trigger: string): string {
  const slash = trigger.startsWith("/");
  const words = triggerWords(trigger).map(escapeRegex).join("[\\s,_-]+");
  return slash ? `(?:/|(?:slash|barre oblique)\\s+)${words}` : words;
}

/**
 * Puts a marker where each snippet is called. The text of a snippet is the
 * user's own, to the letter: nothing that tidies a dictation may touch it.
 */
export function holdSnippets(
  text: string,
  snippets: readonly Snippet[],
): { text: string; bodies: string[] } {
  const clean = text.replaceAll(HOLD_START, "").replaceAll(HOLD_END, "");
  // The longest first: "my email address" before "my email".
  const said = clean.toLowerCase();
  const known = snippets
    .filter(
      ({ trigger }) =>
        /[\p{L}\p{N}]/u.test(trigger) &&
        // Only those that can be there: there may be thousands.
        triggerWords(trigger).every((word) =>
          said.includes(word.toLowerCase()),
        ),
    )
    .sort((a, b) => b.trigger.length - a.trigger.length);
  if (!known.length) return { text: clean, bodies: [] };
  // Two groups each: what stands before, and the trigger.
  const pattern = new RegExp(
    known
      .map(({ trigger }) => wholeWord(trigger, `(${triggerPattern(trigger)})`))
      .join("|"),
    "giu",
  );
  const bodies: string[] = [];
  const held = clean.replace(pattern, (...match: unknown[]) => {
    const called = known.findIndex(
      (_, index) => match[2 * index + 2] !== undefined,
    );
    bodies.push(known[called]!.body);
    return `${String(match[2 * called + 1])}${HOLD_START}${bodies.length - 1}${HOLD_END}`;
  });
  return { text: held, bodies };
}

/** Puts the snippets where their markers are. */
export function releaseSnippets(text: string, bodies: readonly string[]) {
  return text.replace(HELD, (_, index: string) => bodies[Number(index)] ?? "");
}

/** Letters and digits only, without case or accents. */
export function foldWord(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase();
}

/** Whether `a` becomes `b` in at most `most` letters added, lost or changed. */
function within(a: string, b: string, most: number): boolean {
  if (Math.abs(a.length - b.length) > most) return false;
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
    if (Math.min(...row) > most) return false;
    previous = row;
  }
  return previous[b.length]! <= most;
}

/**
 * How many letters may differ. None in a short name: "berry" is one letter
 * from "Barry", and is a word of its own.
 */
function tolerance(length: number): number {
  return length >= 11 ? 2 : length >= 8 ? 1 : 0;
}

const LONGEST_RUN = 3;

/**
 * Everyday words that are also names or abbreviations. Whoever teaches the
 * dictionary "US" or "Will" still says "tell us" and "I will".
 */
const EVERYDAY = new Set(
  (
    "a all am an and any are art as at be bill but by can do for frank get go " +
    "grace grant had has he her him his hope how i if in is it its joy let " +
    "mark may me miles my new no not now of off old on one or our out own pat " +
    "rob rose say see she so sue the to too two up us use was way we who why " +
    "will yes you " +
    "ai au aux avec ce ces claire cote côte dans de des du elle en est et il " +
    "ils je la le les leur lui ma marine mes mon ne nous ou où par pas pierre " +
    "plus pour que qui sa sans se ses si son sont sur ta te tes ton tout tu " +
    "un une vous y à été " +
    "al con del el es las lo los mi nos o os para por su sus una " +
    "auf da das der die ein eine er für im ist mit nur oder sie und von was " +
    "wer wie wir zu"
  ).split(" "),
);

export const isEveryday = (word: string) => EVERYDAY.has(word.toLowerCase());

/** Whether the accents heard are those of `written`, or were left out. */
function accentsFit(heard: string, written: string): boolean {
  const marks = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[^\p{L}\p{M}]/gu, "")
      .toLowerCase();
  return !/\p{M}/u.test(marks(heard)) || marks(heard) === marks(written);
}

/**
 * Writes the words the dictionary teaches (entries spelled as they are said)
 * the way it spells them, also where the engine split one in two or missed a
 * letter of a long one: "sono lect" and "Sonolekt" are both Sonolect.
 */
export function applyKnownWords(
  text: string,
  entries: readonly DictionaryEntry[],
): string {
  const known = entries
    .filter((entry) => entry.spoken === entry.replacement)
    .map((entry) => ({
      written: entry.replacement,
      folded: foldWord(entry.replacement),
    }))
    // One letter is no name, unless symbols make it one: "C++", "C#".
    .filter(
      ({ folded, written }) =>
        folded.length >= (/[\p{L}\p{M}\p{N}]$/u.test(written) ? 2 : 1),
    );
  if (!known.length) return text;
  type Known = (typeof known)[number];
  const spelled = new Map<string, Known[]>();
  // The long ones, where a letter may differ, by their first letter.
  const alike = new Map<string, Known[]>();
  const add = (to: Map<string, Known[]>, key: string, entry: Known) => {
    const others = to.get(key);
    if (others) others.push(entry);
    else to.set(key, [entry]);
  };
  for (const entry of known) {
    add(spelled, entry.folded, entry);
    if (tolerance(entry.folded.length)) add(alike, entry.folded[0]!, entry);
  }
  const words = [
    ...text.matchAll(new RegExp(`(?:(?!_)${WORD_CHARACTER})+`, "gu")),
  ].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
  }));
  let result = "";
  let copied = 0;
  for (let index = 0; index < words.length; index += 1) {
    for (
      let run = Math.min(LONGEST_RUN, words.length - index);
      run >= 1;
      run -= 1
    ) {
      const first = words[index]!;
      const last = words[index + run - 1]!;
      // One name, not two words with a comma between them.
      const together = Array.from({ length: run - 1 }, (_, step) =>
        text.slice(words[index + step]!.end, words[index + step + 1]!.start),
      ).every((gap) => /^[ '’.-]$/.test(gap));
      if (!together) continue;
      const said = text.slice(first.start, last.end);
      const heard = foldWord(said);
      const match =
        spelled.get(heard)?.find(
          (entry) =>
            accentsFit(said, entry.written) &&
            // "C++" is no everyday word, though "c" is.
            !(isEveryday(said) && fits(entry.written)),
        ) ??
        alike
          .get(heard[0] ?? "")
          ?.find(
            (entry) =>
              entry.folded !== heard &&
              within(heard, entry.folded, tolerance(entry.folded.length)),
          );
      if (!match) continue;
      // "C++" folds to "c": what the name has beside its letters is already
      // there, or it is another word.
      const bare = /[^\p{L}\p{M}\p{N}]$/u.exec(match.written);
      if (bare && !text.startsWith(bare[0], last.end)) continue;
      result += text.slice(copied, first.start) + match.written;
      copied = last.end + (bare ? trailing(match.written, text, last.end) : 0);
      index += run - 1;
      break;
    }
  }
  return result + text.slice(copied);
}

/** Letters and digits all through. */
function fits(written: string): boolean {
  return /^[\p{L}\p{M}\p{N}]+$/u.test(written);
}

/** How much of the symbols that end `written` already stands at `at`. */
function trailing(written: string, text: string, at: number): number {
  const symbols = /[^\p{L}\p{M}\p{N}]+$/u.exec(written)?.[0] ?? "";
  let length = 0;
  while (length < symbols.length && text[at + length] === symbols[length])
    length += 1;
  return length;
}

/** The engine reads about 220 tokens of context; names take several each. */
const VOCABULARY_CHARACTERS = 600;

/**
 * The spellings the speech engine should expect: the starred ones, then the
 * newest. The first of them come last, where the engine heeds them most.
 */
export function vocabularyOf(entries: readonly DictionaryEntry[]): string[] {
  const words: string[] = [];
  let length = 0;
  const newest = [...entries].reverse();
  for (const { replacement } of [
    ...newest.filter((entry) => entry.starred),
    ...newest.filter((entry) => !entry.starred),
  ]) {
    const word = replacement.replace(/\s+/g, " ").trim();
    // A replacement that is a whole text is not a word to listen for.
    if (!word || word.length > 60 || words.includes(word)) continue;
    length += word.length + 2;
    if (length > VOCABULARY_CHARACTERS) break;
    words.push(word);
  }
  return words.reverse();
}
