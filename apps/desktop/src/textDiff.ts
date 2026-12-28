/** What changed between two texts, word by word. */
import { countWords } from "./insights";

export type DiffPart = { text: string; changed: boolean };
export type TextDiff = {
  /** The text from before, in pieces. */
  before: DiffPart[];
  after: DiffPart[];
  /** Words that are different, on the side that has more of them. */
  words: number;
  /** False for texts that have too little in common to compare them. */
  compared: boolean;
};

/** More changes than this take too long, and nobody reads them one by one. */
const MOST_CHANGES = 3_000;

/** A word with the space behind it, so that the pieces make up the text. */
const piecesOf = (text: string) => text.match(/\s*\S+\s*/gu) ?? [];

const bare = (piece: string) =>
  piece.trim().replaceAll("’", "'").normalize("NFC");

/**
 * The places of the words both have, in order: the longest such row, by the
 * way that has the fewest changes (Myers). Nothing when they have too little
 * in common to look for it.
 */
export function common(
  one: readonly string[],
  other: readonly string[],
): [number, number][] | undefined {
  const most = Math.min(one.length + other.length, MOST_CHANGES);
  // How far each diagonal got, for each number of changes.
  const trail: Int32Array[] = [];
  let far = new Int32Array(3);
  for (let changes = 0; changes <= most; changes += 1) {
    const next = new Int32Array(2 * changes + 3);
    for (let at = -changes; at <= changes; at += 2) {
      const above = far[at + 1 + changes] ?? 0;
      const left = far[at - 1 + changes] ?? 0;
      let x =
        changes === 0
          ? 0
          : at === -changes || (at !== changes && left < above)
            ? above
            : left + 1;
      while (
        x < one.length &&
        x - at < other.length &&
        one[x] === other[x - at]
      )
        x += 1;
      next[at + changes + 1] = x;
      if (x >= one.length && x - at >= other.length) {
        trail.push(next);
        return wayBack(trail, one.length, other.length);
      }
    }
    trail.push(next);
    far = next;
  }
  return undefined;
}

/** Goes back from the end, along what each number of changes reached. */
function wayBack(
  trail: readonly Int32Array[],
  x: number,
  y: number,
): [number, number][] {
  const pairs: [number, number][] = [];
  for (let changes = trail.length - 1; changes > 0; changes -= 1) {
    const far = trail[changes - 1]!;
    const at = x - y;
    const above = far[at + 1 + changes] ?? 0;
    const left = far[at - 1 + changes] ?? 0;
    const down = at === -changes || (at !== changes && left < above);
    const fromX = down ? above : left;
    const fromY = fromX - (down ? at + 1 : at - 1);
    while (x > fromX && y > fromY) pairs.push([(x -= 1), (y -= 1)]);
    x = fromX;
    y = fromY;
  }
  while (x > 0 && y > 0) pairs.push([(x -= 1), (y -= 1)]);
  return pairs.reverse();
}

function parts(pieces: readonly string[], same: ReadonlySet<number>) {
  const result: DiffPart[] = [];
  for (const [index, text] of pieces.entries()) {
    const changed = !same.has(index);
    const last = result.at(-1);
    if (last?.changed === changed) last.text += text;
    else result.push({ text, changed });
  }
  return result;
}

/** Compares two versions of a text. Only spaces and apostrophes may differ. */
export function diffTexts(before: string, after: string): TextDiff {
  const [one, other] = [piecesOf(before), piecesOf(after)];
  const pairs = common(one.map(bare), other.map(bare));
  if (!pairs)
    return {
      before: [{ text: before, changed: false }],
      after: [{ text: after, changed: false }],
      words: 0,
      compared: false,
    };
  const result = {
    before: parts(one, new Set(pairs.map(([index]) => index))),
    after: parts(other, new Set(pairs.map(([, index]) => index))),
  };
  const changed = (side: readonly DiffPart[]) =>
    side.reduce(
      (total, { text, changed }) => total + (changed ? countWords(text) : 0),
      0,
    );
  return {
    ...result,
    words: Math.max(changed(result.before), changed(result.after)),
    compared: true,
  };
}
