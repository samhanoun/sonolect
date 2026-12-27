import {
  HELD,
  applyKnownWords,
  applySpokenCommands,
  escapeRegex,
  holdSnippets,
  releaseSnippets,
  wholeWord,
  type SpokenText,
} from "./dictationText";
import { numbersAsDigits } from "./spokenNumbers";
import {
  DEFAULT_TEXT_RULES,
  applyLists,
  applySpokenPunctuation,
  withoutStumbles,
  type TextRules,
} from "./textRules";
import {
  fillSnippet,
  takeCursor,
  type SnippetValues,
} from "./snippetVariables";
import { fitToCursor, keepsCapital, type CursorText } from "./cursorFit";
import { mistakenForms, withForms } from "./dictionaryForms";

export type DictionaryEntry = {
  id: string;
  /** What is heard. The same as `replacement` for a word to know. */
  spoken: string;
  replacement: string;
  /** What else is heard in its place. */
  heard?: string[];
  /** The speech engine is told of these first. */
  starred?: boolean;
  /** Sonolect put it there after a correction, and nobody changed it since. */
  learned?: boolean;
};

export type Snippet = {
  id: string;
  trigger: string;
  body: string;
};

/** Languages in which "um" is a common word. */
const UM_IS_A_WORD = new Set(["de", "pt", "lb", "is", "fo"]);
/** Words that give German and Portuguese away. "Número um" begins a list. */
const GERMAN_OR_PORTUGUESE =
  /(?:^|\s)(?:und|nicht|ist|wir|ich|uhr|não|uma|você|muito|número)(?=[\s,.!?]|$)/i;
const PORTUGUESE = /(?:^|\s)(?:não|uma|você|muito|estão)(?=[\s,.!?]|$)/i;
/** Words that give French away, and are not German or Catalan. */
const FRENCH =
  /(?:^|\s)(?:j['’]ai|c['’]est|une|vous|très|oui|est|dans|avec|pour|ça)(?=[\s,.!?]|$)/i;

/**
 * Fillers that stand as whole words, one or several in a row, with the
 * punctuation around them. "uh-huh" is an answer, not a filler.
 */
function fillerPattern(
  text: string,
  language: string | undefined,
  more: string,
): RegExp {
  const known =
    language && language !== "auto"
      ? language.toLowerCase().split("-")[0]
      : undefined;
  const fillers = ["uh+", "erm+", "euh+", "ehm+", "äh+m*"];
  if (!(known ? UM_IS_A_WORD.has(known) : GERMAN_OR_PORTUGUESE.test(text)))
    fillers.push("um+");
  // Hay in German, and a common verb in Catalan.
  if (known ? known === "fr" : FRENCH.test(text)) fillers.push("heu+");
  // A verb in English.
  if (known ? known === "pt" : PORTUGUESE.test(text)) fillers.push("hum+");
  // The user's own, the longest first: "you know what" before "you know".
  fillers.push(
    ...more
      .split(/[,;\n]/)
      .map((filler) => filler.trim())
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)
      .map((filler) => escapeRegex(filler).replace(/ +/g, "[ \\t]+")),
  );
  return new RegExp(
    `(^|[,\\t ]+|[^\\p{L}\\p{M}\\p{N}_-])(?:(?:${fillers.join("|")})(?![\\p{L}\\p{M}\\p{N}_-])[,.!?…\\t ]*)+`,
    "giu",
  );
}

/**
 * Takes the fillers out. A sentence that ended in one keeps its end, and loses
 * the comma before it.
 */
function withoutFillers(text: string, language?: string, more = ""): string {
  return text.replace(
    fillerPattern(text, language, more),
    (run: string, before: string, offset: number) => {
      const said = text.slice(0, offset);
      const rest = text.slice(offset + run.length);
      // Nothing ends here: it starts the text, follows an opening quote, a
      // colon or a dash, or comes after a sentence that has its end.
      if (
        !/[\p{L}\p{N}]/u.test(said) ||
        !/^[,\s]+$/.test(before) ||
        /[([{«:;–—-]\s*$/.test(said) ||
        ENDED.test(said)
      )
        return before;
      const space = /[\t ]$/.test(run) ? " " : "";
      const last = !rest || /^[\n\])}»”"]/.test(rest);
      const mark = (/\s?[!?]+/.exec(run) ??
        /\s?[.…]+(?=[^.…]*$)/.exec(run))?.[0];
      if (
        mark &&
        (/[!?]/.test(mark) || last || /^[\p{Lu}\p{N}«“„(]/u.test(rest))
      )
        return mark + space;
      return last ? space : before;
    },
  );
}

export function createId(prefix: string, seed = Date.now()): string {
  return `${prefix}-${seed.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeDictionaryEntry(
  entry: Partial<DictionaryEntry>,
): DictionaryEntry | null {
  // One spelling alone is a word to listen for and to write that way.
  const spoken = entry.spoken?.trim() || entry.replacement?.trim();
  const replacement = entry.replacement?.trim() || spoken;
  if (!spoken || !replacement) return null;
  const heard = Array.isArray(entry.heard)
    ? entry.heard.filter((form) => typeof form === "string")
    : [];
  return withForms(
    {
      id: entry.id?.trim() || createId("dict"),
      spoken,
      replacement,
      ...(entry.starred === true ? { starred: true } : {}),
      ...(entry.learned === true ? { learned: true } : {}),
    },
    [spoken, ...heard],
  );
}

export function normalizeSnippet(snippet: Partial<Snippet>): Snippet | null {
  const trigger = snippet.trigger?.trim();
  const body = snippet.body?.trim();
  if (!trigger || !body) return null;
  return {
    id: snippet.id?.trim() || createId("snippet"),
    trigger,
    body,
  };
}

/**
 * Replaces what is heard in the place of each word, where it stands as a
 * whole word. The word itself is left to `applyKnownWords`, which knows it
 * from an everyday one.
 */
export function applyDictionary(
  text: string,
  entries: DictionaryEntry[],
): string {
  let current = text;
  let said = text.toLowerCase();
  for (const entry of entries) {
    // Far cheaper than the pattern, with a dictionary of thousands.
    const heard = mistakenForms(entry).filter((form) =>
      said.includes(form.toLowerCase()),
    );
    if (!heard.length) continue;
    // All in one go, the longest first, so that no form is found in what
    // another one wrote. Nor in the word where it is already right: "Ada"
    // is not written out again in "Ada Lovelace".
    const forms = [...heard, entry.replacement].sort(
      (a, b) => b.length - a.length,
    );
    current = current.replace(
      new RegExp(forms.map((form) => wholeWord(form)).join("|"), "giu"),
      (match, ...groups: unknown[]) => {
        const found = groups.findIndex((group) => typeof group === "string");
        return forms[found] === entry.replacement
          ? match
          : `${String(groups[found])}${entry.replacement}`;
      },
    );
    said = current.toLowerCase();
  }
  return current;
}

export function expandSnippets(text: string, snippets: Snippet[]): string {
  const held = holdSnippets(text, snippets);
  return releaseSnippets(held.text, held.bodies);
}

/** The marks that end a sentence, in Asian and Arabic scripts too. */
const END_MARKS = ".!?…。！？｡؟۔।॥";
/** A sentence that has its end: "Yes.", "Attends…", « Ça va ? ». */
const ENDED = new RegExp(`[${END_MARKS}][\\s\\])}»"'’”“」』）]*$`, "u");

/** The full stop for a sentence that ends like this one. */
function fullStop(sentence: string): string {
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]$/u.test(sentence))
    return "。";
  if (/[\p{Script=Devanagari}]$/u.test(sentence)) return "।";
  return /[\p{Script=Thai}]$/u.test(sentence) ? "" : ".";
}

/** Nothing but a snippet, with the mark the engine put after it. */
const SNIPPET_MARKS = `[,、，${END_MARKS}]`;
const ONLY_A_SNIPPET = new RegExp(`^${HELD.source}${SNIPPET_MARKS}*$`, "u");
const AFTER_A_SNIPPET = new RegExp(`${SNIPPET_MARKS}+$`, "u");
const ENDS_WITH_A_SNIPPET = new RegExp(`${HELD.source}$`, "u");

/**
 * The words that keep their small first letter at the start of a sentence:
 * "iPhone", and a word the dictionary was given alone, such as "npm".
 */
function smallWords(dictionary: readonly DictionaryEntry[]): string[] {
  return dictionary
    .filter(
      ({ spoken, replacement }) =>
        /^\p{Ll}/u.test(replacement) &&
        (/^\S*\p{Lu}/u.test(replacement) || spoken === replacement),
    )
    .map((entry) => entry.replacement);
}

/** Words whose capital is their own, wherever they stand. */
const OWN_CAPITAL = /^(?:I(?![\p{L}\p{M}])|\S*\p{Ll}\S*\p{Lu}|\p{Lu}{2})/u;

/**
 * A sentence without the capital the engine gave it. German nouns, names from
 * the dictionary, "I" and "NASA" keep theirs.
 */
function withoutCapital(sentence: string, options: PolishOptions): string {
  const german = options.language?.toLowerCase().split("-")[0] === "de";
  const known = options.dictionary?.some(
    ({ replacement }) =>
      sentence.startsWith(replacement) &&
      !/^[\p{L}\p{M}\p{N}]/u.test(sentence.slice(replacement.length)),
  );
  return german || known || OWN_CAPITAL.test(sentence)
    ? sentence
    : sentence.charAt(0).toLowerCase() + sentence.slice(1);
}

/** The full stop that ends a text, and nothing else. */
const LAST_STOP = /(?<![.\s])[.。।](?=\s*$)/u;
/** A line of a list. */
const LIST_LINE = /^(?:\d+\.|-) /;

/**
 * Leaves out the full stops of a list and, of a text that stands `alone`, the
 * one at the very end, as in a chat.
 * One of a short form stays: "etc."
 */
function withoutLastStop(text: string, alone: boolean): string {
  if (/(?:^|[^\p{L}])(?:etc|a\.m|p\.m|e\.g|i\.e)\.$/iu.test(text)) return text;
  return text
    .split("\n")
    .map((line, index, lines) =>
      (alone && index === lines.length - 1) || LIST_LINE.test(line)
        ? line.replace(LAST_STOP, "")
        : line,
    )
    .join("\n");
}

/** Gives one sentence its capital and its end. */
function finishedSentence(
  sentence: string,
  last: boolean,
  small: readonly string[],
): string {
  if (ONLY_A_SNIPPET.test(sentence))
    return sentence.replace(AFTER_A_SNIPPET, "");
  const capitalized = small.some(
    (word) =>
      sentence.startsWith(word) &&
      !/^[\p{L}\p{M}\p{N}]/u.test(sentence.slice(word.length)),
  )
    ? sentence
    : sentence.charAt(0).toUpperCase() + sentence.slice(1);
  if (ENDED.test(capitalized) || ENDS_WITH_A_SNIPPET.test(capitalized))
    return capitalized;
  // "Hello John," and "To do:" end a line as they are.
  if (/[,;:、，；：،؛]$/.test(capitalized)) {
    if (!last || /[:：]$/.test(capitalized)) return capitalized;
    const said = capitalized.slice(0, -1);
    return said + fullStop(said);
  }
  return capitalized + fullStop(capitalized);
}

export type PolishOptions = {
  dictionary?: DictionaryEntry[];
  snippets?: Snippet[];
  language?: string | undefined;
  /** Whether "press enter" at the end asks for the key. */
  spokenEnter?: boolean;
  /** Whether a space follows, so that the next dictation does not touch it. */
  spaceAfter?: boolean;
  /** What the variables of a snippet stand for. */
  values?: SnippetValues;
  /** How it is written down. */
  rules?: TextRules;
  /** What stands around the cursor where it goes, when that is known. */
  cursor?: CursorText | undefined;
  /**
   * One sentence is written like a command: no capital, no full stop and no
   * space after it.
   */
  command?: boolean;
};

/** What was said, without what was not meant to be written. */
export function meant(raw: string, options: PolishOptions): string {
  const { fillers, moreFillers, punctuation } =
    options.rules ?? DEFAULT_TEXT_RULES;
  const said = fillers
    ? withoutStumbles(withoutFillers(raw, options.language, moreFillers))
    : raw;
  return punctuation ? applySpokenPunctuation(said) : said;
}

/**
 * Tidies spoken text without changing its words. `language` is the one it was
 * spoken in, when that is known.
 */
export function polishDictation(
  raw: string,
  options: PolishOptions = {},
): string {
  // Nothing is pasted, so there is no cursor to place.
  return takeCursor(tidy(meant(raw, options), options).text).text;
}

/**
 * The text of a dictation, ready to be pasted: tidied, and with the commands
 * said in it carried out.
 */
export function composeDictation(
  raw: string,
  options: PolishOptions = {},
): SpokenText {
  const { text, pressEnter } = applySpokenCommands(
    meant(raw, options),
    options,
  );
  // A line break asked for first or last goes in the app too: the dictation
  // may go on where another one stopped.
  const [, start = "", said = "", end = ""] =
    /^((?:[ \t]*\n)*)([^]*?)((?:\n[ \t]*)*)$/.exec(text) ?? [];
  const breaks = (space: string) => space.replace(/[ \t]+/g, "");
  const { text: body, sentences } = tidy(said, options);
  const spaced =
    options.spaceAfter &&
    !(options.command && sentences === 1) &&
    !pressEnter &&
    !end &&
    takesSpaceAfter(said, body, options.snippets);
  const written = breaks(start) + body + breaks(end) + (spaced ? " " : "");
  const { cursor, language, dictionary = [], snippets } = options;
  return {
    ...takeCursor(
      cursor && !isOnlySnippet(said, snippets)
        ? fitToCursor(written, cursor, {
            language,
            names: dictionary.map(({ replacement }) => replacement),
          })
        : written,
    ),
    pressEnter,
  };
}

function isOnlySnippet(said: string, snippets: readonly Snippet[] = []) {
  return ONLY_A_SNIPPET.test(holdSnippets(said, snippets).text.trim());
}

/**
 * Whether what is written next stands apart with a space. Not after Chinese
 * or Japanese, nor after a snippet alone: an email address goes in a form,
 * where a space makes it a wrong one.
 */
function takesSpaceAfter(
  said: string,
  text: string,
  snippets: readonly Snippet[] = [],
): boolean {
  if (!text || /\s$/.test(text)) return false;
  if (isOnlySnippet(said, snippets)) return false;
  return !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}。！？」』）]$/u.test(
    text,
  );
}

function tidy(
  text: string,
  options: PolishOptions,
): { text: string; sentences: number } {
  const cleaned = text
    .replace(/[\t ]+/g, " ")
    // French puts a space before ? ! : and ;. A name such as ".env" keeps
    // the one before its dot.
    .replace(/ +([,.])(?![\p{L}\p{N}])/gu, "$1")
    .trim();
  if (!cleaned) return { text: "", sentences: 0 };

  const dictionary = options.dictionary ?? [];
  const small = smallWords(dictionary);
  const rules = options.rules ?? DEFAULT_TEXT_RULES;
  const { text: marked, bodies } = holdSnippets(
    cleaned,
    options.snippets ?? [],
  );
  const listed = rules.lists ? applyLists(marked) : marked;
  const held = rules.digits ? numbersAsDigits(listed) : listed;
  let count = 0;
  const paragraphs = applyKnownWords(
    applyDictionary(held, dictionary),
    dictionary,
  ).split(/(\n+)/);
  const polished = paragraphs
    .map((paragraph, index) => {
      if (/^\n+$/.test(paragraph)) return paragraph;
      const sentences = paragraph
        // Not before a closing quote, which French sets apart with a space.
        .split(/(?<=[.!?])\s+(?![\])}»”])/)
        .map((sentence) => sentence.trim())
        .filter(Boolean)
        .map((sentence) => {
          count += 1;
          const last = index === paragraphs.length - 1;
          const finished = finishedSentence(sentence, last, small);
          return rules.capitals ? finished : withoutCapital(finished, options);
        });
      return sentences.join(" ");
    })
    .join("");
  const alone = rules.finalStop === "never" || count === 1;
  const { values, language, command } = options;
  const names = dictionary.map(({ replacement }) => replacement);
  const written =
    command && count === 1 && !keepsCapital(polished, { language, names })
      ? polished.charAt(0).toLowerCase() + polished.slice(1)
      : polished;
  const tidied = releaseSnippets(
    rules.finalStop === "always" && !(command && count === 1)
      ? written
      : withoutLastStop(written, alone),
    values ? bodies.map((body) => fillSnippet(body, values)) : bodies,
  );
  return { text: tidied, sentences: count };
}
