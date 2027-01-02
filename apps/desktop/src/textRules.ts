/** How a dictation is written down: what the user can switch on and off. */

export type TextRules = {
  /** A capital at the start of each sentence. Without: small letters. */
  capitals: boolean;
  /** The full stop at the very end: always, not after one sentence, never. */
  finalStop: "always" | "several" | "never";
  /** Leaves out "um" and "euh", and words said twice by accident. */
  fillers: boolean;
  /** More words to leave out, such as "basically". */
  moreFillers: string;
  /** "comma" and "question mark", said by name, become the marks. */
  punctuation: boolean;
  /** "number one …, number two …" becomes a list. */
  lists: boolean;
  /** "twenty-five" becomes 25, from 10 up. */
  digits: boolean;
  /** "camel case user name" becomes userName. */
  codeNames: boolean;
};

export const DEFAULT_TEXT_RULES: TextRules = {
  capitals: true,
  finalStop: "always",
  fillers: true,
  moreFillers: "",
  punctuation: true,
  lists: true,
  digits: false,
  codeNames: true,
};

/** Ready-made sets of rules. What the user added to leave out stays. */
export const RULE_PRESETS = {
  written: { ...DEFAULT_TEXT_RULES },
  chat: { ...DEFAULT_TEXT_RULES, finalStop: "several" },
  small: { ...DEFAULT_TEXT_RULES, capitals: false, finalStop: "never" },
  asSaid: {
    ...DEFAULT_TEXT_RULES,
    fillers: false,
    punctuation: false,
    lists: false,
    codeNames: false,
  },
} as const satisfies Record<string, TextRules>;

export type RulePreset = keyof typeof RULE_PRESETS;

/** These rules with another ready-made set, and what the user added. */
export const withPreset = (
  { moreFillers }: TextRules,
  name: RulePreset,
): TextRules => ({ ...RULE_PRESETS[name], moreFillers });

const RULES = Object.keys(DEFAULT_TEXT_RULES) as (keyof TextRules)[];

/** Which ready-made set these rules are, if they are one. */
export function presetOf(rules: TextRules): RulePreset | undefined {
  return (Object.keys(RULE_PRESETS) as RulePreset[]).find((name) =>
    RULES.every(
      (rule) =>
        rule === "moreFillers" || RULE_PRESETS[name][rule] === rules[rule],
    ),
  );
}

/** Reads each saved rule by itself. */
export function parseTextRules(saved: unknown): TextRules {
  const found = (saved && typeof saved === "object" ? saved : {}) as Record<
    string,
    unknown
  >;
  const { finalStop } = found;
  return {
    ...(Object.fromEntries(
      RULES.map((rule) => [
        rule,
        typeof found[rule] === typeof DEFAULT_TEXT_RULES[rule]
          ? found[rule]
          : DEFAULT_TEXT_RULES[rule],
      ]),
    ) as TextRules),
    finalStop:
      finalStop === "several" || finalStop === "never" ? finalStop : "always",
  };
}

/** Before and after a whole word. The first is matched, not looked behind. */
const START = "(^|[^\\p{L}\\p{M}\\p{N}_'’-])";
const END = "(?![\\p{L}\\p{M}\\p{N}_'’-])";

/**
 * Said twice, these are a stumble. "Very very" and "nous nous" are not, nor
 * are words that a sentence can hold twice in a row: "what it is is", "the one
 * I log in in", "pour elle elle est", "die, die".
 */
const STUMBLES =
  "a|an|and|at|but|for|from|i|if|my|of|the|to|we|with|" +
  "au|ce|dans|de|des|du|et|il|je|le|les|mais|ma|mon|où|par|pour|que|" +
  "qui|sur|un|une|los|las|und|ich|os|uma";
/** Said again and again on purpose. */
const ON_PURPOSE =
  "no|yes|very|really|bye|ha|he|hey|go|la|na|non|oui|si|très|sí|nein|ja|muy";
const STUMBLE = new RegExp(
  `${START}(?:(${STUMBLES})(?:[ ,]+\\2)+|(?!(?:${ON_PURPOSE})${END})(\\p{L}+)(?:[ ,]+\\3){2,})${END}`,
  "giu",
);

/** "The the the report" is "The report". */
export function withoutStumbles(text: string): string {
  return text.replace(
    STUMBLE,
    (_, before: string, small?: string, word?: string) =>
      before + (small ?? word ?? ""),
  );
}

/** Marks said by name, in the languages the app is in. */
const MARKS: [mark: string, names: string][] = [
  [",", "comma|virgule|coma|komma|virgola|vírgula"],
  [
    ".",
    "full stop|period|point|point final|punto|punto final|punkt|ponto|ponto final",
  ],
  [
    "?",
    "question mark|signo de interrogación|fragezeichen|punto interrogativo|ponto de interrogação",
  ],
  [" ?", "point d['’]interrogation"],
  [
    "!",
    "exclamation (?:mark|point)|signo de exclamación|ausrufezeichen|punto esclamativo|ponto de exclamação",
  ],
  [" !", "point d['’]exclamation"],
  [":", "colon|dos puntos|doppelpunkt|due punti|dois pontos"],
  [" :", "deux[- ]points"],
  [
    ";",
    "semi-?colon|punto y coma|semikolon|strichpunkt|punto e virgola|ponto e vírgula",
  ],
  [" ;", "point[- ]virgule"],
  [
    "…",
    "ellipsis|dot dot dot|points de suspension|puntos suspensivos|puntini di sospensione|reticências",
  ],
];
/** What the speaker puts between two pauses, or at the end. */
const SPOKEN_MARK = new RegExp(
  `[ \\t]*[.,;:!?…]*[ \\t]*(?:${MARKS.map(([, names]) => `(${names})`).join("|")})(?=[ \\t]*(?:[.,;:!?…\\n]|$))[ \\t]*[.,;:!?…]*`,
  "giuy",
);

/** Pairs need no pause: nobody says one half without meaning it. */
const PAIRS: [pattern: RegExp, open: string, close: string][] = [
  [
    "open quotes?|open quotation marks?",
    "close quotes?|close quotation marks?|end quote|unquote",
    "“",
    "”",
  ],
  ["ouvre[rz]? les guillemets", "ferme[rz]? les guillemets", "« ", " »"],
  ["abre comillas|abrir comillas", "cierra comillas|cerrar comillas", "«", "»"],
  ["anführungszeichen auf", "anführungszeichen zu", "„", "“"],
  ["apri(?: le)? virgolette", "chiudi(?: le)? virgolette", "«", "»"],
  ["abr(?:e|ir|a) aspas", "fech(?:a|ar|e) aspas", "“", "”"],
  [
    "open (?:parenthes[ie]s|brackets?)",
    "close (?:parenthes[ie]s|brackets?)",
    "(",
    ")",
  ],
  [
    "ouvre[rz]? (?:la |une )?parenthèse",
    "ferme[rz]? (?:la )?parenthèse",
    "(",
    ")",
  ],
  [
    "abre paréntesis|abrir paréntesis",
    "cierra paréntesis|cerrar paréntesis",
    "(",
    ")",
  ],
  ["klammer auf", "klammer zu", "(", ")"],
  ["apri(?: la)? parentesi", "chiudi(?: la)? parentesi", "(", ")"],
  ["abr(?:e|ir|a) parênteses", "fech(?:a|ar|e) parênteses", "(", ")"],
].map(([from, to, open, close]) => [
  new RegExp(
    `${START}(?:${from})${END}[ ,.;:]*(.+?)[ ,;:]*?([ \u00a0]?[!?…]|[.]?)[ ,.;:]*(?:${to})${END}`,
    "giu",
  ),
  open!,
  close!,
]);

/**
 * Writes the marks that were said by name. Only those between two pauses, as
 * with the commands: "the comma is missing" is left as it is.
 */
export function applySpokenPunctuation(text: string): string {
  let marked = text;
  for (const [pattern, open, close] of PAIRS)
    marked = marked.replace(
      pattern,
      (_, before: string, said: string, end: string) =>
        // The engine ends what is quoted like a sentence of its own.
        before + open + said + (end === "." ? "" : end) + close,
    );
  // A name follows a pause: look only where one ends.
  let result = "";
  let copied = 0;
  for (const pause of marked.matchAll(/[.,;:!?…]+(?=[ \t])/g)) {
    if (pause.index < copied) continue;
    SPOKEN_MARK.lastIndex = pause.index;
    let match = SPOKEN_MARK.exec(marked);
    let end = 0;
    let written = "";
    // "comma, comma" and "question mark, exclamation mark".
    while (match) {
      const found = match.slice(1).findIndex((name) => name !== undefined);
      const mark = MARKS[found]![0];
      if (mark.trim() !== written.trim()) written += mark;
      end = SPOKEN_MARK.lastIndex;
      match = SPOKEN_MARK.exec(marked);
    }
    if (!end) continue;
    result += marked.slice(copied, pause.index) + written;
    copied = end;
  }
  return result + marked.slice(copied);
}

/** "Number one" to "number ten", in the languages the app is in. */
const COUNTED = [
  ["number", "one two three four five six seven eight nine ten"],
  ["numéro", "un deux trois quatre cinq six sept huit neuf dix"],
  ["nummer", "eins zwei drei vier fünf sechs sieben acht neun zehn"],
  ["número", "uno dos tres cuatro cinco seis siete ocho nueve diez"],
  ["numero", "uno due tre quattro cinque sei sette otto nove dieci"],
  ["número", "um dois três quatro cinco seis sete oito nove dez"],
].map(([word = "", names = ""]) => ({ word, names: names.split(" ") }));
const LIST_ITEM = new RegExp(
  `(^|[.,;:!?…\\n])[ \\t]*(?:(?:and|then|et|puis|und|dann|y|luego|e|poi|depois) )?(?:${COUNTED.map(({ word, names }) => `${word} (${names.join("|")}|\\d+)`).join("|")})${END}[ \\t]*[.,;:…]*[ \\t]*`,
  "giu",
);
const BULLET = new RegExp(
  `(^|[.,;:!?…\\n ])[ \\t]*(?:bullet point|nouvelle puce|aufzählungspunkt|nueva viñeta|punto elenco|novo tópico)${END}[ \\t]*[.,;:…]*[ \\t]*`,
  "giu",
);

const small = (item: string) => item.replace(/[\s,;]+$/, "").trim();
const large = (item: string) => item.charAt(0).toUpperCase() + item.slice(1);

/** What stands before a list ends with a colon when it leads up to it. */
function asList(lead: string, items: string[], mark: (at: number) => string) {
  const said = lead.replace(/[\s,;:]+$/, "");
  return [
    ...(said ? [/[.!?…]$/.test(said) ? said : `${said}:`] : []),
    ...items.map((item, at) => `${mark(at)} ${large(small(item))}`),
  ].join("\n");
}

/** "Number one, milk. Number two, eggs." as two numbered lines. */
export function applyLists(text: string): string {
  const numbered = [...text.matchAll(LIST_ITEM)];
  const counted = numbered.map(([, , ...said]) => {
    const at = said.findIndex((name) => name !== undefined);
    const name = said[at]?.toLowerCase() ?? "";
    return Number(name) || (COUNTED[at]?.names.indexOf(name) ?? -1) + 1;
  });
  const inOrder = counted.every((number, at) => number === at + 1);
  const isNumbered = numbered.length > 1 && inOrder;
  const found = isNumbered ? numbered : [...text.matchAll(BULLET)];
  if (found.length < 2) return text;
  const items = found.map((match, at) => {
    const next = found[at + 1];
    const item = text.slice(match.index + match[0].length, next?.index);
    // The mark before the next one ends this one: a question stays one.
    return /[!?…]/.test(next?.[1] ?? "") ? item + next![1] : item;
  });
  // One left empty is no list: "number one, number two" is counting.
  if (!items.every((item) => /[\p{L}\p{N}]/u.test(item))) return text;
  return asList(
    text.slice(0, found[0]!.index) + (found[0]![1] ?? ""),
    items,
    (at) => (isNumbered ? `${at + 1}.` : "-"),
  );
}
