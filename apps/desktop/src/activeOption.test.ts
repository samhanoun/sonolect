import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { nextOption } from "./components/useActiveOption";

describe("the arrows in a list under a search field", () => {
  it("go round at both ends", () => {
    assert.equal(nextOption("ArrowDown", 0, 3), 1);
    assert.equal(nextOption("ArrowDown", 2, 3), 0);
    assert.equal(nextOption("ArrowUp", 0, 3), 2);
    assert.equal(nextOption("ArrowUp", 2, 3), 1);
  });

  it("stop at both ends a page at a time", () => {
    assert.equal(nextOption("PageDown", 0, 30), 8);
    assert.equal(nextOption("PageDown", 27, 30), 29);
    assert.equal(nextOption("PageUp", 3, 30), 0);
  });

  it("leave every other key to the field, and all of them without a list", () => {
    assert.equal(nextOption("Home", 1, 3), null);
    assert.equal(nextOption("a", 1, 3), null);
    assert.equal(nextOption("ArrowDown", 0, 0), null);
  });
});
