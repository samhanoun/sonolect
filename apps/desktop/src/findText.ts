/**
 * Finds what the user types among the names of things and among long texts.
 * Capitals, accents and the kind of apostrophe never matter.
 */

/** Above ASCII: only there an accent can be. */
const ACCENTS = /[^\p{ASCII}]/u;

/** `text` the way it is compared: "Réglages" becomes "reglages". */
export function fold(text: string): string {
  const lower = text.toLowerCase();
  // Most texts have none, and taking them off is the slow part.
  if (!ACCENTS.test(lower)) return lower;
  return lower
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .replace(/[‘’]/g, "'")
    .replaceAll("œ", "oe")
    .replaceAll("æ", "ae")
    .replaceAll("ß", "ss");
}

/** The words of what was typed, folded. All of them have to be found. */
export const queryWords = (query: string): string[] =>
  fold(query).split(/\s+/).filter(Boolean);

/** A place in `text` where a word that starts with `part` begins, or -1. */
function wordStart(text: string, part: string): number {
  let at = text.indexOf(part);
  while (at > 0 && /[\p{L}\p{N}]/u.test(text[at - 1]!))
    at = text.indexOf(part, at + 1);
  return at;
}

/** How well `part` fits: 0 for not at all. The name counts before the rest. */
function fit(part: string, name: string, more: string): number {
  if (name.startsWith(part)) return 5;
  if (wordStart(name, part) >= 0) return 4;
  if (wordStart(more, part) >= 0) return 2;
  // Two letters are inside almost everything.
  if (part.length < 3) return 0;
  if (name.includes(part)) return 3;
  return more.includes(part) ? 1 : 0;
}

/** Whether `typed` is the start of `word` but for a slip or two. */
function almost(typed: string, word: string): boolean {
  const slips = typed.length >= 8 ? 2 : typed.length >= 4 ? 1 : 0;
  if (!slips || word.length < typed.length - slips) return false;
  // The distance of Damerau and Levenshtein to every start of the word.
  let before: number[] = [];
  let row = Array.from({ length: word.length + 1 }, (_, i) => i);
  for (let i = 1; i <= typed.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= word.length; j += 1) {
      const same = typed[i - 1] === word[j - 1];
      next[j] = Math.min(
        row[j]! + 1,
        next[j - 1]! + 1,
        row[j - 1]! + (same ? 0 : 1),
        i > 1 &&
          j > 1 &&
          typed[i - 1] === word[j - 2] &&
          typed[i - 2] === word[j - 1]
          ? before[j - 2]! + 1
          : Infinity,
      );
    }
    before = row;
    row = next;
  }
  return Math.min(...row) <= slips;
}

export type Findable = {
  id: string;
  /** What it is called, as it is shown. */
  title: string;
  /** Other words it can be found by. */
  words?: string | undefined;
};

/** A thing with its texts folded, so that a key press only compares. */
export type Prepared<Item extends Findable> = {
  item: Item;
  title: string;
  words: string;
};

export const prepare = <Item extends Findable>(
  items: readonly Item[],
): Prepared<Item>[] =>
  items.map((item) => ({
    item,
    title: fold(item.title),
    words: fold(item.words ?? ""),
  }));

type Points<Item extends Findable> = (
  part: string,
  one: Prepared<Item>,
) => number;

function rank<Item extends Findable>(
  prepared: readonly Prepared<Item>[],
  query: string,
  last: readonly string[],
  points: Points<Item>,
): Item[] {
  const parts = queryWords(query);
  const whole = parts.join(" ");
  return prepared
    .flatMap((one, place) => {
      let sum = 0;
      for (const part of parts) {
        const own = points(part, one);
        if (!own) return [];
        sum += own;
      }
      const extra =
        one.title === whole ? 2 : one.title.startsWith(whole) ? 1 : 0;
      const used = last.indexOf(one.item.id);
      return [
        {
          item: one.item,
          points: sum / parts.length + extra,
          used: used < 0 ? last.length : used,
          place,
        },
      ];
    })
    .sort((a, b) => b.points - a.points || a.used - b.used || a.place - b.place)
    .map(({ item }) => item);
}

/**
 * The things that fit `query`, best first. Equally good ones keep their order,
 * those used `last` first.
 */
export function find<Item extends Findable>(
  prepared: readonly Prepared<Item>[],
  query: string,
  last: readonly string[] = [],
): Item[] {
  if (!queryWords(query).length) return prepared.map(({ item }) => item);
  return rank(prepared, query, last, (part, { title, words }) =>
    fit(part, title, words),
  );
}

const WORDS = /[^\p{L}\p{N}]+/u;

/**
 * What fits when a slip of the finger is forgiven. For when nothing fits as it
 * was typed: otherwise it would push the right thing down.
 */
export const findAlmost = <Item extends Findable>(
  prepared: readonly Prepared<Item>[],
  query: string,
): Item[] =>
  rank(prepared, query, [], (part, { title, words }) => {
    const at = title.split(WORDS).findIndex((word) => almost(part, word));
    if (at >= 0) return at ? 2 : 3;
    return words.split(WORDS).some((word) => almost(part, word)) ? 1 : 0;
  });

/** A recording as far as it is searched. */
export type LongText = {
  title?: string | undefined;
  text?: string | null | undefined;
};

/**
 * Looks into many long texts while somebody types. They are folded once and
 * a few at a time, so that thousands of them never hold up a key.
 */
export function createTextSearch<Item extends { id: string }>(
  textOf: (item: Item) => LongText,
) {
  type Folded = { item: Item; title: string; text: string };
  let known = new Map<string, Folded>();
  let list: readonly Item[] = [];
  let ready: Folded[] = [];
  const foldedOf = (item: Item): Folded => {
    const { title, text } = textOf(item);
    const before = known.get(item.id);
    if (before) {
      const was = textOf(before.item);
      if (was.title === title && was.text === text) return { ...before, item };
    }
    return { item, title: fold(title ?? ""), text: fold(text ?? "") };
  };

  return {
    /** The texts to look into from now on, in the order they are shown. */
    take(items: readonly Item[]) {
      if (items === list) return;
      list = items;
      ready = [];
    },
    /** Folds for about `ms`. Whether everything is ready. */
    work(ms: number, now: () => number = () => performance.now()): boolean {
      const until = now() + ms;
      while (ready.length < list.length) {
        ready.push(foldedOf(list[ready.length]!));
        if (ready.length % 20 === 0 && now() >= until) break;
      }
      const done = ready.length === list.length;
      if (done) known = new Map(ready.map((one) => [one.item.id, one]));
      return done;
    },
    /** Those with every word: in the title first, then in the text. */
    find(query: string, most: number): Item[] {
      const parts = queryWords(query);
      if (!parts.length) return [];
      const inTitle = ready.filter(
        ({ title }) => title && parts.every((part) => title.includes(part)),
      );
      const found = inTitle.slice(0, most);
      const seen = new Set(found);
      for (const one of ready) {
        if (found.length >= most) break;
        if (
          !seen.has(one) &&
          parts.every(
            (part) => one.text.includes(part) || one.title.includes(part),
          )
        )
          found.push(one);
      }
      return found.map(({ item }) => item);
    },
  };
}

export type Excerpt = { before: string; match: string; after: string };

/** The part of `text` around the first word of `query`, for one line. */
export function excerpt(text: string, query: string, length = 90): Excerpt {
  const [first = ""] = queryWords(query);
  const flat = text.replace(/\s+/g, " ").trim();
  // Letter by letter: a folded text can be longer than the text itself.
  const folded = [...flat].map(fold);
  let from = -1;
  let to = -1;
  if (first) {
    const at = folded.join("").indexOf(first);
    let passed = 0;
    folded.forEach((part, index) => {
      if (at >= 0 && passed <= at && at < passed + part.length) from = index;
      if (at >= 0 && passed < at + first.length) to = index + 1;
      passed += part.length;
    });
  }
  const letters = [...flat];
  if (from < 0)
    return {
      before:
        letters.slice(0, length).join("").trimEnd() +
        (letters.length > length ? "…" : ""),
      match: "",
      after: "",
    };
  const start = letters.length <= length ? 0 : Math.max(0, from - 24);
  const end = Math.min(letters.length, start + Math.max(length, to - start));
  return {
    before: (start ? "…" : "") + letters.slice(start, from).join(""),
    match: letters.slice(from, to).join(""),
    after: letters.slice(to, end).join("") + (end < letters.length ? "…" : ""),
  };
}
