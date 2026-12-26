import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { fitToCursor, type FitOptions } from "./cursorFit";
import { composeDictation } from "./wisprWorkflow";

/** `field` with "|" at the cursor, or "[…]" around what is selected. */
function type(
  field: string,
  said: string,
  options?: FitOptions,
  oneLine = false,
) {
  const [, before = "", selected = "", after = ""] =
    /^([^]*?)(?:\||\[([^]*?)\])([^]*)$/.exec(field)!;
  return (
    before +
    fitToCursor(said, { before, after, selected, oneLine }, options) +
    after
  );
}

describe("a dictation in the middle of a text", () => {
  it("goes on from the sentence it is in", () => {
    const cases: [string, string, string][] = [
      ["I think|", "We should go. ", "I think we should go. "],
      ["I think |", "We should go. ", "I think we should go. "],
      ["We |, then rest.", "Eat first. ", "We eat first, then rest."],
      ["We | then rest.", "Eat first. ", "We eat first then rest."],
      ["We |then rest.", "Eat first. ", "We eat first then rest."],
      ["Done.|", "Next one. ", "Done. Next one. "],
      ["Done.\n|", "Next one. ", "Done.\nNext one. "],
      ["|", "Next one. ", "Next one. "],
      ["Done. | Later.", "Next one. ", "Done. Next one. Later."],
      ["see (|)", "The report.", "see (the report)"],
      ["Bob said “|”", "Hello.", "Bob said “Hello.”"],
      ["https://example.com/|", "Docs", "https://example.com/Docs"],
      ["Really |?", "Now. ", "Really now?"],
    ];
    for (const [field, said, expected] of cases)
      assert.equal(type(field, said), expected, field);
  });

  it("keeps the capitals that are the word's own", () => {
    assert.equal(type("so |", "I will."), "so I will.");
    assert.equal(type("at |", "NASA today."), "at NASA today.");
    assert.equal(
      type("with |", "Ada today.", { names: ["Ada"] }),
      "with Ada today.",
    );
    assert.equal(
      type("with |", "Adamant people.", { names: ["Ada"] }),
      "with adamant people.",
    );
    const german = { language: "de" };
    assert.equal(type("mit |", "Hunden.", german), "mit Hunden.");
    assert.equal(type("dass |", "Wir gehen.", german), "dass wir gehen.");
  });

  it("fits French, and scripts without spaces", () => {
    const french = { language: "fr" };
    assert.equal(type("Je crois|", "Que oui.", french), "Je crois que oui.");
    assert.equal(type("Il vient | ?", "Demain. ", french), "Il vient demain ?");
    assert.equal(type("« |", "Bonjour.", french), "« Bonjour.");
    assert.equal(type("今日は|", "晴れです。"), "今日は晴れです。");
    assert.equal(type("これは|です", "本。"), "これは本です");
  });

  it("replaces a word by one that looks like it", () => {
    assert.equal(type("[Monday] works.", "tuesday."), "Tuesday works.");
    assert.equal(type("on [monday] we go", "Tuesday."), "on tuesday we go");
  });

  it("writes no full stop in a field of one line", () => {
    assert.equal(
      type("|", "Weather tomorrow. ", {}, true),
      "Weather tomorrow ",
    );
    assert.equal(type("|", "One. Two.", {}, true), "One. Two.");
  });

  it("leaves line breaks that were asked for, and an empty text", () => {
    assert.equal(type("I think|", "\nNext."), "I think\nNext.");
    assert.equal(
      fitToCursor("", { before: "a", after: "", selected: "", oneLine: false }),
      "",
    );
  });
});

describe("a whole dictation at the cursor", () => {
  const cursor = {
    before: "Write to",
    after: "",
    selected: "",
    oneLine: false,
  };

  it("fits in, and keeps the names of the dictionary", () => {
    const dictionary = [{ id: "a", spoken: "Ada", replacement: "Ada" }];
    assert.equal(
      composeDictation("Ada tomorrow.", { cursor, dictionary }).text,
      " Ada tomorrow.",
    );
    assert.equal(
      composeDictation("Them tomorrow.", { cursor, dictionary }).text,
      " them tomorrow.",
    );
  });

  it("leaves a snippet said alone as it was written", () => {
    const snippets = [
      { id: "s", trigger: "my address", body: "Ada@example.com" },
    ];
    assert.equal(
      composeDictation("My address.", { cursor, snippets }).text,
      "Ada@example.com",
    );
  });
});
