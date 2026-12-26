import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { fillSnippet, unknownVariables } from "./snippetVariables";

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

  it("names what stands for nothing", () => {
    assert.deepEqual(unknownVariables("{{date}} {{mood}} {no} {{TIME}}"), [
      "mood",
    ]);
  });
});
