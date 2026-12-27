/**
 * Which text answers best to a few words. The search of the library and what
 * the assistant finds there are put in order by the same rules: a word that
 * few texts have says more than one that nearly all have, a word in a title
 * more than one in the text, and words near each other more than words that
 * only happen to be in the same text.
 */

export type WeighedWord = {
  /** As the texts are written here: folded, or in small letters. */
  word: string;
  weight: number;
};

export type RankedText = {
  title: string;
  text: string;
  /** Words it is known to have, although what is given here does not show them. */
  has?: ReadonlySet<string>;
};

/** What a word says that `found` of `all` texts have. */
export function rarity(found: number, all: number): number {
  return Math.log(1 + Math.max(all, found, 1) / Math.max(1, found));
}

/**
 * The same for texts that have only some of the words. It falls much faster:
 * four words of every day must not say more than the one word that hardly any
 * other text has.
 */
export function rarityAmongSome(found: number): number {
  return Math.max(1, found) ** -1.5;
}

const IN_TITLE = 3;
/** A word that begins inside another one: "art" in "party". */
const INSIDE = 0.5;
/** Said again, a word says a little more, up to a point. */
const AGAIN = 0.12;
const MOST_TIMES = 5;
/** So many places of a word are enough to see what is near it. */
const MOST_PLACES = 40;
/** Words this many letters apart count half as near as those side by side. */
const NEAR = 60;

const LETTER = /[\p{L}\p{N}]/u;

type Places = { places: number[]; begins: boolean };

function placesOf(text: string, word: string): Places {
  const places: number[] = [];
  let begins = false;
  for (
    let at = text.indexOf(word);
    at >= 0 && places.length < MOST_PLACES;
    at = text.indexOf(word, at + word.length)
  ) {
    places.push(at);
    begins ||= at === 0 || !LETTER.test(text.charAt(at - 1));
  }
  return { places, begins };
}

/** The shortest stretch that has one place of each word, in letters. */
function shortestStretch(all: readonly number[][]): number {
  const next = all.map(() => 0);
  let shortest = Infinity;
  for (;;) {
    let first = 0;
    let from = Infinity;
    let to = -Infinity;
    for (const [index, places] of all.entries()) {
      const at = places[next[index]!]!;
      if (at < from) {
        from = at;
        first = index;
      }
      to = Math.max(to, at);
    }
    shortest = Math.min(shortest, to - from);
    next[first]! += 1;
    if (next[first]! >= all[first]!.length) return shortest;
  }
}

/** How well a text answers to the words. Nothing for one that has none. */
export function matchScore(
  words: readonly WeighedWord[],
  { title, text, has }: RankedText,
): number {
  let score = 0;
  const near: number[][] = [];
  for (const { word, weight } of words) {
    const inTitle = placesOf(title, word);
    const inText = placesOf(text, word);
    const times = inTitle.places.length + inText.places.length;
    if (!times && !has?.has(word)) continue;
    const whole = !times || inTitle.begins || inText.begins ? 1 : INSIDE;
    score +=
      weight *
      whole *
      (inTitle.places.length ? IN_TITLE : 1) *
      (1 + AGAIN * (Math.min(Math.max(times, 1), MOST_TIMES) - 1));
    if (inText.places.length) near.push(inText.places);
  }
  return near.length > 1
    ? score * (1 + NEAR / (NEAR + shortestStretch(near)))
    : score;
}

/**
 * The best match first. Those that answer equally well stay in the order in
 * which they were given.
 */
export function bestFirst<Item>(
  items: readonly Item[],
  words: readonly WeighedWord[],
  read: (item: Item) => RankedText,
): Item[] {
  return items
    .map((item) => ({ item, score: matchScore(words, read(item)) }))
    .sort((one, other) => other.score - one.score)
    .map(({ item }) => item);
}
