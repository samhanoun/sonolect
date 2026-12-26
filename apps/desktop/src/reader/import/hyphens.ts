/**
 * Words cut at the end of a line, in a PDF or in a text with fixed line
 * lengths. The hyphen of "con-/seiller" goes, the one of "peut-/être" stays:
 * the rest of the document says which form is used, and a few French and
 * English patterns decide when it says nothing.
 */

/** Hyphens that belong to the word: "peut-être", "dit-il", "là-bas". */
const KEPT = new RegExp(
  "^(?:" +
    [
      "peut-être",
      "(?:est|vis)-à-.*",
      "(?:là|non|demi|quelques|avant|après|sous)-.*",
      "ci-(?:contre|dessous|dessus|devant|joint|gît).*",
      "mi-(?:chemin|temps|hauteur|voix|course|journée|clos).*",
      "dix-(?:sept|huit|neuf).*",
      "(?:vingt|trente|quarante|cinquante|soixante|quatre)-.*",
      "(?:arrière|grande?s?|beaux?|belles?|petite?s?)-(?:pères?|mères?|parents?|frères?|sœurs?|fils|filles?|enfants?)",
      "(?:self|well|half|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)-.*",
      ".*-(?:t|t-(?:ils?|elles?|on)|ils?|elles?|je|tu|nous|vous|moi|toi|lui|leur|là|mêmes?|dessus|dessous|devant|delà|like|based)",
    ].join("|") +
    ")$",
  "iu",
);

/** "Donne-le", "est-ce": but "cel-/les" and "mer-/ci" are cut words. */
const KEPT_AFTER_WORD = /^(.+)-(?:les?|la|ce|ci|en|on|y)$/iu;

const WORD = "[\\p{L}’']+(?:[-\\u2010\\u2011][\\p{L}’']+)*";
const WORDS = new RegExp(WORD, "gu");
const CUT_WORD = new RegExp(`(${WORD})[-\\u2010]$`, "u");
const FIRST_WORD = new RegExp(`^${WORD}`, "u");

/** No word is longer: the rest of a long paragraph need not be searched. */
const LONGEST_WORD = 80;

export type Vocabulary = Map<string, number>;

/** How a word is counted: "l’automne" and "d’automne" are the same one. */
export function wordKey(word: string): string {
  return word
    .toLowerCase()
    .replace(/[\u2010\u2011]/g, "-")
    .replace(/^(?:[cdjlmnst]|qu|jusqu|lorsqu|puisqu|quoiqu)[’'](?=\p{L})/u, "");
}

/** Counts the words of the lines. The word at each end may be half a word. */
export function countWords(vocabulary: Vocabulary, line: string) {
  const words = line.match(WORDS) ?? [];
  const cutAtEnd = /[-\u00ad\u2010]\s*$/u.test(line.slice(-LONGEST_WORD));
  words.forEach((word, at) => {
    if (cutAtEnd && at === words.length - 1) return;
    const key = wordKey(word);
    vocabulary.set(key, (vocabulary.get(key) ?? 0) + 1);
  });
}

/** One line after another, in the same paragraph. */
export function joinLines(
  text: string,
  line: string,
  vocabulary: Vocabulary,
): string {
  if (text === "") return line;
  if (text.endsWith("\u00ad")) return text.slice(0, -1) + line;
  // "1914-/1918".
  if (/\d[-\u2010\u2013]$/.test(text) && /^\d/.test(line)) return text + line;
  const cut = CUT_WORD.exec(text.slice(-LONGEST_WORD))?.[1];
  const start = FIRST_WORD.exec(line)?.[0];
  if (!cut || !start) return `${text} ${line}`;
  // "Jean-/Pierre": the capital says that the hyphen is part of the name.
  if (!/^\p{Ll}/u.test(line)) return text + line;
  const joinedCount = vocabulary.get(wordKey(cut + start)) ?? 0;
  const hyphened = wordKey(`${cut}-${start}`);
  const hyphenedCount = vocabulary.get(hyphened) ?? 0;
  const keep =
    joinedCount === hyphenedCount
      ? isKept(hyphened, vocabulary)
      : hyphenedCount > joinedCount;
  return keep ? text + line : text.slice(0, -1) + line;
}

function isKept(word: string, vocabulary: Vocabulary): boolean {
  const before = KEPT_AFTER_WORD.exec(word)?.[1];
  return KEPT.test(word) || (!!before && vocabulary.has(before));
}
