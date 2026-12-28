/**
 * One text out of two that were made from the same one: the page Notes and the
 * small window can write in the same note at the same time.
 */
import { sameTag } from "./tags";
import { common } from "./textDiff";

/** Words, and what is between them. Together they are the text. */
const piecesOf = (text: string) => text.match(/\s+|\S+/gu) ?? [];
const isWord = (piece: string | undefined) =>
  piece !== undefined && /\S/u.test(piece);

/** What a text did to the one it was made from. */
type Changes = {
  /** Which pieces are gone. */
  gone: boolean[];
  /** What comes before the piece with this number, or after the last one. */
  put: Map<number, string[]>;
};

/** The equal pieces of two texts, by their numbers. */
function pairsOf(one: string[], other: string[]): [number, number][] {
  let start = 0;
  while (start < one.length && one[start] === other[start]) start += 1;
  let end = 0;
  while (
    end < Math.min(one.length, other.length) - start &&
    one[one.length - 1 - end] === other[other.length - 1 - end]
  )
    end += 1;
  // Words count, and not how many blanks are the same.
  const [inOne, inOther] = [one, other].map((pieces) =>
    pieces
      .map((_, at) => at)
      .slice(start, pieces.length - end)
      .filter((at) => isWord(pieces[at])),
  ) as [number[], number[]];
  const words = common(
    inOne.map((at) => one[at]!),
    inOther.map((at) => other[at]!),
  );
  const middle: [number, number][] = [];
  const pair = (x: number, y: number) => {
    const last = middle.at(-1) ?? [start - 1, start - 1];
    const free = x > last[0] && y > last[1];
    const fits = x < one.length - end && y < other.length - end;
    if (free && fits && one[x] === other[y]) middle.push([x, y]);
  };
  // Too different to compare: all of it is new.
  for (const [at, to] of words ?? []) {
    const [x, y] = [inOne[at]!, inOther[to]!];
    for (const beside of [-1, 0, 1]) pair(x + beside, y + beside);
  }
  return [
    ...Array.from({ length: start }, (_, at): [number, number] => [at, at]),
    ...middle,
    ...Array.from({ length: end }, (_, at): [number, number] => [
      one.length - end + at,
      other.length - end + at,
    ]),
  ];
}

function changesOf(base: string[], text: string[]): Changes {
  const gone = base.map(() => true);
  const put = new Map<number, string[]>();
  let at = 0;
  let next = 0;
  const add = (until: number) => {
    if (until > next) put.set(at, text.slice(next, until));
  };
  for (const [inBase, inText] of pairsOf(base, text)) {
    add(inText);
    gone[inBase] = false;
    at = inBase + 1;
    next = inText + 1;
  }
  add(text.length);
  return { gone, put };
}

const isSame = (one: string[], other: string[]) =>
  one.length === other.length &&
  one.every((piece, index) => piece === other[index]);

/**
 * `mine` and `theirs`, both made from `base`: what either of them added is in
 * it once, and what either of them took away is not. At the same place, theirs
 * comes first.
 */
export function mergeTexts(base: string, mine: string, theirs: string): string {
  if (mine === base || mine === theirs) return theirs;
  if (theirs === base) return mine;
  const pieces = piecesOf(base);
  const [ours, others] = [mine, theirs].map((text) =>
    changesOf(pieces, piecesOf(text)),
  ) as [Changes, Changes];
  const merged: string[] = [];
  const add = (piece: string) => {
    // Two words from two people are two words.
    if (isWord(piece) && isWord(merged.at(-1))) merged.push(" ");
    merged.push(piece);
  };
  for (let at = 0; at <= pieces.length; at += 1) {
    const [one, other] = [others.put.get(at) ?? [], ours.put.get(at) ?? []];
    one.forEach(add);
    // The same word made of the same word is one change: a box ticked twice.
    const once = isSame(one, other) && others.gone[at] && ours.gone[at];
    if (!once) other.forEach(add);
    if (at < pieces.length && !others.gone[at] && !ours.gone[at])
      add(pieces[at]!);
  }
  return merged.join("");
}

/**
 * Where a cursor at `at` in `before` is once the text is `after`: behind the
 * same letter, so that somebody who types goes on where they were.
 */
export function moveCursor(before: string, after: string, at: number): number {
  if (before === after || at <= 0)
    return Math.max(0, Math.min(at, after.length));
  const [one, other] = [piecesOf(before), piecesOf(after)];
  let index = 0;
  let start = 0;
  while (start + one[index]!.length < at && index < one.length - 1) {
    start += one[index]!.length;
    index += 1;
  }
  const pairs = pairsOf(one, other);
  const last = pairs.filter(([piece]) => piece <= index).at(-1);
  const until = last ? last[1] : -1;
  const lengthOf = (pieces: string[]) =>
    pieces.reduce((total, piece) => total + piece.length, 0);
  if (last?.[0] === index)
    return (
      lengthOf(other.slice(0, until)) + Math.min(at, before.length) - start
    );
  // Of two equal words side by side the other one is gone.
  const twin = pairs.find(
    ([piece]) => Math.abs(piece - index) === 2 && one[piece] === one[index],
  );
  if (twin && isWord(one[index]))
    return lengthOf(other.slice(0, twin[1])) + at - start;
  const place = lengthOf(other.slice(0, until + 1));
  // The word the cursor was in is gone, or it is another one now: then as far
  // as the two are the same.
  if (pairs.some(([, piece]) => piece === until + 1)) return place;
  let shared = 0;
  while (
    shared < at - start &&
    before[start + shared] === after[place + shared]
  )
    shared += 1;
  return place + shared;
}

/** The tags after both changed them. */
export function mergeTags(
  base: readonly string[],
  mine: readonly string[],
  theirs: readonly string[],
): string[] {
  const has = (tags: readonly string[], tag: string) =>
    tags.some((one) => sameTag(one, tag));
  return [
    ...theirs.filter((tag) => has(mine, tag) || !has(base, tag)),
    ...mine.filter((tag) => !has(theirs, tag) && !has(base, tag)),
  ];
}
