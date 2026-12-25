export type DictionaryEntry = {
  id: string;
  spoken: string;
  replacement: string;
};

export type Snippet = {
  id: string;
  trigger: string;
  body: string;
};

export type OnboardingChecklist = {
  micPermission: boolean;
  shortcutPrimer: boolean;
  whisperSetup: boolean;
  privacyChoice: boolean;
};

export type InsertionPlan = {
  method: "native-insert" | "clipboard-fallback" | "manual-copy";
  text: string;
  status: string;
};

/** Languages in which "um" is a common word. */
const UM_IS_A_WORD = new Set(["de", "pt", "lb", "is", "fo"]);
/** Words that give German and Portuguese away. */
const GERMAN_OR_PORTUGUESE =
  /(?:^|\s)(?:und|nicht|ist|wir|ich|uhr|não|uma|você|muito)(?=[\s,.!?]|$)/i;
/** Words that give French away, and are not German or Catalan. */
const FRENCH =
  /(?:^|\s)(?:j['’]ai|c['’]est|une|vous|très|oui|est|dans|avec|pour|ça)(?=[\s,.!?]|$)/i;

/**
 * Fillers that stand as whole words, one or several in a row, with the
 * punctuation around them. "uh-huh" is an answer, not a filler.
 */
function fillerPattern(text: string, language?: string): RegExp {
  const known =
    language && language !== "auto"
      ? language.toLowerCase().split("-")[0]
      : undefined;
  const fillers = ["uh+", "erm+", "euh+"];
  if (!(known ? UM_IS_A_WORD.has(known) : GERMAN_OR_PORTUGUESE.test(text)))
    fillers.push("um+");
  // Hay in German, and a common verb in Catalan.
  if (known ? known === "fr" : FRENCH.test(text)) fillers.push("heu+");
  return new RegExp(
    `(^|[,\\t ]+|[^\\p{L}\\p{M}\\p{N}_-])(?:(?:${fillers.join("|")})(?![\\p{L}\\p{M}\\p{N}_-])[,.!?…\\t ]*)+`,
    "giu",
  );
}

/**
 * Takes the fillers out. A sentence that ended in one keeps its end, and loses
 * the comma before it.
 */
function withoutFillers(text: string, language?: string): string {
  return text.replace(
    fillerPattern(text, language),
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
  const spoken = entry.spoken?.trim();
  const replacement = entry.replacement?.trim();
  if (!spoken || !replacement) return null;
  return {
    id: entry.id?.trim() || createId("dict"),
    spoken,
    replacement,
  };
}

export function normalizeSnippet(snippet: Partial<Snippet>): Snippet | null {
  const trigger = snippet.trigger?.trim();
  const body = snippet.body?.trim();
  if (!trigger || !body) return null;
  return {
    id: snippet.id?.trim() || createId("snippet"),
    trigger: trigger.startsWith("/") ? trigger : `/${trigger}`,
    body,
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A letter, mark, digit or underscore in any script: part of a word. */
const WORD_CHARACTER = "[\\p{L}\\p{M}\\p{N}_]";

/**
 * Replaces each entry where it stands as a whole word. Unlike `\b`, which
 * knows only ASCII letters, a word may start or end with an accented letter
 * ("café", "Éric") or a symbol ("C++"). The character before is matched
 * rather than looked behind, which older WebKit cannot do.
 */
export function applyDictionary(
  text: string,
  entries: DictionaryEntry[],
): string {
  return entries.reduce((current, entry) => {
    const pattern = new RegExp(
      `(^|[^\\p{L}\\p{M}\\p{N}_])${escapeRegex(entry.spoken)}(?!${WORD_CHARACTER})`,
      "giu",
    );
    return current.replace(
      pattern,
      (_match, before: string) => `${before}${entry.replacement}`,
    );
  }, text);
}

export function expandSnippets(text: string, snippets: Snippet[]): string {
  return snippets.reduce((current, snippet) => {
    const pattern = new RegExp(
      `(^|\\s)${escapeRegex(snippet.trigger)}(?=\\s|$)`,
      "g",
    );
    return current.replace(
      pattern,
      (_match, prefix: string) => `${prefix}${snippet.body}`,
    );
  }, text);
}

/** A sentence that has its end: "Yes.", "Attends…", « Ça va ? ». */
const ENDED = /[.!?…][\s\])}»"'’”“]*$/;

/**
 * Tidies spoken text without changing its words. `language` is the one it was
 * spoken in, when that is known.
 */
export function polishDictation(
  raw: string,
  options: {
    dictionary?: DictionaryEntry[];
    snippets?: Snippet[];
    language?: string | undefined;
  } = {},
): string {
  const cleaned = withoutFillers(raw, options.language)
    .replace(/[\t ]+/g, " ")
    // French puts a space before ? ! : and ;. A name such as ".env" keeps
    // the one before its dot.
    .replace(/ +([,.])(?![\p{L}\p{N}])/gu, "$1")
    .trim();
  if (!cleaned) return "";

  const withDictionary = applyDictionary(cleaned, options.dictionary ?? []);
  const withSnippets = expandSnippets(withDictionary, options.snippets ?? []);
  return withSnippets
    .split(/(\n+)/)
    .map((paragraph) => {
      if (/^\n+$/.test(paragraph)) return paragraph;
      const sentences = paragraph
        // Not before a closing quote, which French sets apart with a space.
        .split(/(?<=[.!?])\s+(?![\])}»”])/)
        .map((sentence) => sentence.trim())
        .filter(Boolean)
        .map((sentence) => {
          const capitalized =
            sentence.charAt(0).toUpperCase() + sentence.slice(1);
          return ENDED.test(capitalized) ? capitalized : `${capitalized}.`;
        });
      return sentences.join(" ");
    })
    .join("");
}

export function buildInsertionPlan(
  text: string,
  clipboardAvailable: boolean,
  nativeInsertionAvailable = false,
): InsertionPlan {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      method: "manual-copy",
      text: "",
      status: "Nothing to insert yet.",
    };
  }
  if (nativeInsertionAvailable) {
    return {
      method: "native-insert",
      text: trimmed,
      status: "Inserted polished dictation into the active app.",
    };
  }
  if (clipboardAvailable) {
    return {
      method: "clipboard-fallback",
      text: trimmed,
      status:
        "Copied polished dictation to clipboard. Paste into the app you were using.",
    };
  }
  return {
    method: "manual-copy",
    text: trimmed,
    status:
      "Clipboard unavailable. Select and copy the polished text manually.",
  };
}

export function onboardingProgress(checklist: OnboardingChecklist): number {
  const values = Object.values(checklist);
  return Math.round((values.filter(Boolean).length / values.length) * 100);
}

export function isOnboardingComplete(checklist: OnboardingChecklist): boolean {
  return onboardingProgress(checklist) === 100;
}
