import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  asksForClipboard,
  fillSnippet,
  stepsBack,
  takeCursor,
  unknownVariables,
} from "./snippetVariables";
import { composeDictation, polishDictation } from "./wisprWorkflow";

const now = new Date(2026, 2, 5, 14, 7);
const english = { now, language: "en-GB", name: "Ada Lovelace" };
const spaces = (text: string) => text.replace(/[\u202f\u00a0]/g, " ");

describe("the variables of a snippet", () => {
  it("writes dates in the language of the dictation", () => {
    assert.equal(
      fillSnippet("{{weekday}} {{date:long}}, {{time}}", english),
      "Thursday 5 March 2026, 14:07",
    );
    assert.equal(
      spaces(fillSnippet("{{weekday}} {{date:long}}", { now, language: "fr" })),
      "jeudi 5 mars 2026",
    );
    assert.equal(
      fillSnippet("{{date}}", { now, language: "fr" }),
      "05/03/2026",
    );
    assert.equal(fillSnippet("{{date:iso}}", english), "2026-03-05");
  });

  it("does not fail on a language it cannot read", () => {
    assert.match(fillSnippet("{{date}}", { now, language: "auto!" }), /\d/);
  });

  it("fills in who the user is, and leaves what it does not know", () => {
    assert.equal(
      fillSnippet("{{ First_Name }}, {{name}}, {{email}}, {{mood}}", english),
      "Ada, Ada Lovelace, {{email}}, {{mood}}",
    );
  });

  it("does not read a value as a variable", () => {
    assert.equal(
      fillSnippet("{{name}}", { ...english, name: "{{email}}", email: "x" }),
      "{{email}}",
    );
  });

  it("puts in what was copied, to the letter", () => {
    assert.equal(asksForClipboard(["{{name}}", "see {{ Clipboard }}"]), true);
    assert.equal(asksForClipboard(["{{name}}", "clipboard"]), false);
    const copied = { ...english, clipboard: "one\r\n{{name}} \uE002two" };
    assert.equal(fillSnippet("<{{clipboard}}>", copied), "<one\n{{name}} two>");
    // Nothing there, and nobody looked.
    assert.equal(
      fillSnippet("<{{clipboard}}>", { ...english, clipboard: "" }),
      "<>",
    );
    assert.equal(fillSnippet("{{clipboard}}", english), "{{clipboard}}");
  });

  it("says where the cursor goes, and how to get there", () => {
    const options = {
      snippets: [
        {
          id: "1",
          trigger: "my link",
          body: "[{{cursor}}](https://a.b){{cursor}}",
        },
      ],
      values: english,
    };
    const said = composeDictation("see my link", options);
    assert.equal(said.text, "See [](https://a.b)");
    assert.equal(said.cursorAt, 5);
    assert.equal(stepsBack(said.text, 5), 14);
    assert.equal(composeDictation("see it", options).cursorAt, undefined);
    // With the space for the next dictation, and in the Studio, without any.
    const spaced = composeDictation("see my link", {
      ...options,
      spaceAfter: true,
    });
    assert.equal(stepsBack(spaced.text, spaced.cursorAt!), 15);
    assert.equal(
      polishDictation("see my link", options),
      "See [](https://a.b)",
    );
    assert.equal(
      fillSnippet("a{{cursor}}b", { ...english, cursor: "|" }),
      "a|b",
    );
    assert.deepEqual(takeCursor("plain"), { text: "plain" });
  });

  it("leaves the cursor at the end where a key press is not a character", () => {
    assert.equal(stepsBack("été", 1), 2);
    assert.equal(stepsBack("a\nb", 0), 3);
    assert.equal(stepsBack("ab", 2), undefined);
    for (const text of [
      "e\u0301",
      "\u{1F469}\u200D\u{1F4BB}",
      "\u{1F1EB}\u{1F1F7}",
      "שלום",
    ])
      assert.equal(stepsBack(text, 0), undefined, text);
    assert.equal(stepsBack("\u{1F600}!", 0), 2);
  });

  it("names what stands for nothing", () => {
    assert.deepEqual(unknownVariables("{{date}} {{mood}} {no} {{TIME}}"), [
      "mood",
    ]);
  });
});
