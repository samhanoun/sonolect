import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cutAt } from "./wholeSigns";

describe("a text that is cut", () => {
  it("ends with a whole sign", () => {
    assert.equal(cutAt("ab😀cd", 2), "ab");
    assert.equal(cutAt("ab😀cd", 3), "ab");
    assert.equal(cutAt("ab😀cd", 4), "ab😀");
    assert.equal(cutAt("ab", 9), "ab");
  });
});
