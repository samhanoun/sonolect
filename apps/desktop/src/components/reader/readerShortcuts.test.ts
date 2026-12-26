import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isTaken, shortcutFor, type ReaderKey } from "./readerShortcuts";

const press = (key: string, more: Partial<ReaderKey> = {}) =>
  shortcutFor({
    key,
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...more,
  });

describe("the keys of the reader", () => {
  it("moves by sentence, by paragraph and by chapter", () => {
    assert.equal(press("ArrowRight"), "nextSentence");
    assert.equal(press("ArrowLeft"), "previousSentence");
    assert.equal(press("ArrowRight", { shiftKey: true }), "nextParagraph");
    assert.equal(press("ArrowLeft", { shiftKey: true }), "previousParagraph");
    assert.equal(press("ArrowRight", { ctrlKey: true }), "nextChapter");
    assert.equal(press("ArrowLeft", { metaKey: true }), "previousChapter");
  });

  it("plays, changes the speed and finds the voice again", () => {
    assert.equal(press(" "), "toggle");
    // ">" is written with Shift on some keyboards, without on others.
    assert.equal(press(">", { shiftKey: true }), "faster");
    assert.equal(press(">"), "faster");
    assert.equal(press("<"), "slower");
    assert.equal(press("r"), "backToVoice");
  });

  it("leaves the keys of the browser and of the app alone", () => {
    assert.equal(press("r", { ctrlKey: true }), null);
    assert.equal(press("k", { ctrlKey: true }), null);
    assert.equal(press(" ", { ctrlKey: true }), null);
    assert.equal(press("R", { shiftKey: true }), null);
    assert.equal(press("ArrowLeft", { altKey: true }), null);
    assert.equal(press("ArrowRight", { ctrlKey: true, shiftKey: true }), null);
    assert.equal(press("ArrowDown"), null);
    assert.equal(press("a"), null);
  });

  it("leaves what AltGr writes alone", () => {
    assert.equal(press("<", { ctrlKey: true, altKey: true }), null);
  });
});

describe("a key that belongs to where it is pressed", () => {
  /** An element inside others, given as the selectors they answer to. */
  const inside = (...selectors: string[]) => ({
    closest: (list: string) =>
      list.split(", ").some((selector) => selectors.includes(selector))
        ? ({} as Element)
        : null,
  });

  it("is never taken from a field, a window or a panel", () => {
    for (const place of [
      "input",
      "textarea",
      "select",
      "[contenteditable]",
      "dialog",
      ".reader-flyout-panel",
    ])
      for (const key of [" ", "ArrowRight", "r"])
        assert.equal(isTaken(inside(place) as never, key), true, place);
  });

  it("lets Space press a button, and the other keys move", () => {
    assert.equal(isTaken(inside("button") as never, " "), true);
    assert.equal(isTaken(inside("button") as never, "ArrowRight"), false);
  });

  it("is for the reader everywhere else", () => {
    assert.equal(isTaken(inside() as never, " "), false);
    assert.equal(isTaken(null, " "), false);
  });
});
