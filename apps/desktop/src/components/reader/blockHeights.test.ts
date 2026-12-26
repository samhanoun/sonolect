import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Block } from "../../reader/types";
import { BlockHeights, guessHeights, rangeAround } from "./blockHeights";

describe("the heights of the blocks", () => {
  it("gives the top of each block and the block at each height", () => {
    const heights = new BlockHeights([10, 20, 30, 40, 50]);
    assert.equal(heights.total, 150);
    assert.deepEqual(
      [0, 1, 2, 3, 4, 5].map((block) => heights.top(block)),
      [0, 10, 30, 60, 100, 150],
    );
    assert.deepEqual(
      [0, 9.9, 10, 29, 30, 99, 100, 149].map((y) => heights.at(y)),
      [0, 0, 1, 1, 2, 3, 4, 4],
    );
  });

  it("stays within the document, above and below", () => {
    const heights = new BlockHeights([10, 20]);
    assert.equal(heights.at(-500), 0);
    assert.equal(heights.at(9_999), 1);
    assert.equal(heights.top(-1), 0);
    assert.equal(heights.top(99), 30);
    const none = new BlockHeights([]);
    assert.equal(none.total, 0);
    assert.equal(none.at(10), 0);
  });

  it("moves everything below a block that is measured, and nothing above", () => {
    const heights = new BlockHeights([10, 20, 30, 40]);
    assert.equal(heights.measured(1, 25), 5);
    assert.equal(heights.top(1), 10);
    assert.equal(heights.top(2), 35);
    assert.equal(heights.total, 105);
    // The same height again, or a block that is not there, changes nothing.
    assert.equal(heights.measured(1, 25), 0);
    assert.equal(heights.measured(9, 25), 0);
    assert.equal(heights.measured(-1, 25), 0);
    assert.equal(heights.total, 105);
  });

  it("agrees with plain sums after thousands of measures", () => {
    const plain = Array.from(
      { length: 20_000 },
      (_, index) => 20 + (index % 7),
    );
    const heights = new BlockHeights(plain);
    for (let step = 0; step < 5_000; step += 1) {
      const block = (step * 7_919) % plain.length;
      plain[block] = 15 + ((step * 31) % 90);
      heights.measured(block, plain[block]!);
    }
    let sum = 0;
    for (const [block, height] of plain.entries()) {
      if (block % 997 === 0) {
        assert.ok(Math.abs(heights.top(block) - sum) < 1e-6);
        assert.equal(heights.at(sum + height / 2), block);
      }
      sum += height;
    }
    assert.ok(Math.abs(heights.total - sum) < 1e-6);
  });

  it("answers for half a million blocks without going through them all", () => {
    const heights = new BlockHeights(new Float64Array(500_000).fill(50));
    const from = performance.now();
    for (let step = 0; step < 50_000; step += 1) {
      heights.at((step * 499.9) % heights.total);
      heights.measured(step * 9, 40 + (step % 20));
    }
    // Reading 500,000 heights for each of them would take minutes.
    assert.ok(performance.now() - from < 2_000);
  });
});

describe("the guess of a height", () => {
  const block = (text: string, more: Partial<Block> = {}): Block => ({
    kind: "paragraph",
    text,
    ...more,
  });

  it("counts the lines of a text in its column", () => {
    const [one, ten] = guessHeights(
      [block("a"), block("a".repeat(700))],
      20,
      700,
    );
    assert.equal(one, 20 * 1.75 + 18);
    assert.equal(ten, 10 * 20 * 1.75 + 18);
  });

  it("makes titles higher, and is never zero", () => {
    const guesses = guessHeights(
      [1, 2, 3].map((level) =>
        block("Title", { kind: "heading", level: level as 1 | 2 | 3 }),
      ),
      18,
      600,
    );
    assert.ok(guesses[0]! > guesses[1]! && guesses[1]! > guesses[2]!);
    assert.ok(guessHeights([block("")], 14, 0)[0]! > 0);
  });
});

describe("the blocks around the view", () => {
  const heights = new BlockHeights(new Array<number>(1_000).fill(100));

  it("takes those of the view and a margin on each side", () => {
    assert.deepEqual(rangeAround(heights, 50_000, 600, 1_000), {
      first: 490,
      last: 516,
    });
  });

  it("stops at both ends", () => {
    assert.equal(rangeAround(heights, 0, 600, 1_000).first, 0);
    assert.equal(rangeAround(heights, 99_500, 600, 1_000).last, 999);
  });
});
