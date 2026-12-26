import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { readPageLines } from "./pdfLayout";

describe("the lines of a page", () => {
  it("are found when the page says that it is a kilometre wide", () => {
    const width = 1e12;
    const items = Array.from({ length: 40 }, (_, at) => ({
      str: "Un mot",
      dir: "ltr",
      transform: [10, 0, 0, 10, at % 2 ? width - 100 : 0, 1_000 - at * 12],
      width: 60,
      height: 10,
    }));
    const started = performance.now();
    const { lines } = readPageLines(1, [0, 0, width, 1_000], items);
    assert.equal(lines.length, 40);
    assert.ok(performance.now() - started < 5_000);
  });
});
