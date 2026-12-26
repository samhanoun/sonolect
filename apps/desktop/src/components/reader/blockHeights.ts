/**
 * How high each block of a document is on the page, and where it starts.
 *
 * Only the blocks near the view are in the page. The others count with a
 * height guessed from their length, until they are shown and measured. The
 * sums are kept in a tree, so that a book of half a million blocks answers as
 * fast as a page of text.
 */
import type { Block } from "../../reader/types";

export class BlockHeights {
  private readonly heights: Float64Array;
  /** A Fenwick tree: each place holds the sum of the blocks it covers. */
  private readonly tree: Float64Array;

  constructor(heights: ArrayLike<number>) {
    this.heights = Float64Array.from(heights);
    this.tree = new Float64Array(this.heights.length + 1);
    for (let place = 1; place < this.tree.length; place += 1) {
      this.tree[place]! += this.heights[place - 1]!;
      const parent = place + (place & -place);
      if (parent < this.tree.length) this.tree[parent]! += this.tree[place]!;
    }
  }

  get count(): number {
    return this.heights.length;
  }

  get total(): number {
    return this.top(this.count);
  }

  /** Where a block starts: the height of all those before it. */
  top(block: number): number {
    let sum = 0;
    let place = Math.min(Math.max(block, 0), this.count);
    for (; place > 0; place -= place & -place) sum += this.tree[place]!;
    return sum;
  }

  height(block: number): number {
    return this.heights[block] ?? 0;
  }

  /** Keeps a measured height, and gives how much it changed. */
  measured(block: number, height: number): number {
    const change = height - this.height(block);
    if (block < 0 || block >= this.count || Math.abs(change) < 0.01) return 0;
    this.heights[block] = height;
    for (
      let place = block + 1;
      place < this.tree.length;
      place += place & -place
    )
      this.tree[place]! += change;
    return change;
  }

  /** The block at a height: the first one above the top, the last one below. */
  at(y: number): number {
    let place = 0;
    let left = y;
    for (let step = highestBit(this.count); step > 0; step >>= 1) {
      const next = place + step;
      if (next <= this.count && this.tree[next]! <= left) {
        place = next;
        left -= this.tree[next]!;
      }
    }
    return Math.max(0, Math.min(place, this.count - 1));
  }
}

const highestBit = (count: number) =>
  count ? 1 << (31 - Math.clz32(count)) : 0;

/** The space under a block, as in reader.css, for the size of the text. */
export const GAP_EM = 0.9;
export const LINE_HEIGHT = 1.75;
const HEADING_SIZES = [1.6, 1.35, 1.15];

/** About how high the blocks are in a column of this width, in pixels. */
export function guessHeights(
  blocks: readonly Block[],
  textSize: number,
  width: number,
): number[] {
  return blocks.map(({ kind, level, text }) => {
    const size =
      kind === "heading"
        ? textSize * HEADING_SIZES[(level ?? 1) - 1]!
        : textSize;
    // A character is about half as wide as it is high.
    const perLine = Math.max(1, width / (size * 0.5));
    const lines = Math.max(1, Math.ceil(text.length / perLine));
    return lines * size * LINE_HEIGHT + textSize * GAP_EM;
  });
}

export type BlockRange = {
  first: number;
  /** Included. */
  last: number;
};

/** The blocks of the view, with some more on each side. */
export function rangeAround(
  heights: BlockHeights,
  scrollTop: number,
  viewHeight: number,
  margin: number,
): BlockRange {
  return {
    first: heights.at(scrollTop - margin),
    last: heights.at(scrollTop + viewHeight + margin),
  };
}
