import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  formsOf,
  mistakenForms,
  takenFrom,
  withForms,
  withWord,
  withoutWords,
} from "./dictionaryForms";
import {
  applyDictionary,
  normalizeDictionaryEntry,
  polishDictation,
  type DictionaryEntry,
} from "./wisprWorkflow";

const word = (
  id: string,
  replacement: string,
  ...[spoken = replacement, ...heard]: string[]
): DictionaryEntry => ({
  id,
  spoken,
  replacement,
  ...(heard.length ? { heard } : {}),
});
const shown = (list: readonly DictionaryEntry[]) =>
  list.map((entry) => [entry.id, entry.replacement, ...formsOf(entry)]);

describe("the ways a word is heard", () => {
  it("are kept once each, the word itself first", () => {
    const entry = withForms(word("1", "Sonolect", "sono lect"), [
      "sono lect",
      " Sono Lect ",
      "sonolect",
      "",
      "Sonolect",
    ]);
    assert.deepEqual(formsOf(entry!), ["Sonolect", "sono lect"]);
    assert.deepEqual(mistakenForms(entry!), ["sono lect"]);
    assert.equal(withForms(word("1", "Ada"), []), null);
  });

  it("are read from what was saved, whatever is in it", () => {
    assert.deepEqual(
      normalizeDictionaryEntry({
        id: "1",
        spoken: "ade a",
        replacement: "Ada",
        heard: [3, "ade a", "aida"] as string[],
      }),
      { id: "1", spoken: "ade a", replacement: "Ada", heard: ["aida"] },
    );
  });

  it("are all written as the word", () => {
    const entries = [
      word("1", "Sonolect", "sono lect", "sonnet lect"),
      word("2", "Ada Lovelace", "ada", "ada love lace"),
    ];
    assert.equal(
      applyDictionary("Sono lect or sonnet lect, says ada love lace.", entries),
      "Sonolect or Sonolect, says Ada Lovelace.",
    );
    // What is right already is not written out twice.
    assert.equal(
      applyDictionary("Ada Lovelace wrote, and Ada read.", entries),
      "Ada Lovelace wrote, and Ada Lovelace read.",
    );
    assert.equal(
      polishDictation("the sonolekt of ade a", {
        dictionary: [word("1", "Sonolect", "Sonolect", "ade a")],
      }),
      "The Sonolect of Sonolect.",
    );
  });

  it("belong to one word, which has one entry", () => {
    const list = [
      word("1", "Bari", "barry", "berry"),
      word("2", "Kubernetes", "cooper netties"),
    ];
    const added = withWord(list, word("3", "Barri", "Barry"));
    assert.deepEqual(shown(added), [
      ["1", "Bari", "berry"],
      ["2", "Kubernetes", "cooper netties"],
      ["3", "Barri", "Barry"],
    ]);
    // Changed to a word that is there: the two become one, where it stood.
    assert.deepEqual(shown(withWord(added, word("1", "Barri", "berry"))), [
      ["1", "Barri", "Barry", "berry"],
      ["2", "Kubernetes", "cooper netties"],
    ]);
  });

  it("are taken from another word only when that is said before", () => {
    const list = [
      word("1", "Bari", "barry", "berry"),
      word("2", "Kubernetes", "cooper netties"),
    ];
    assert.equal(takenFrom(list, "Berry", "Barri"), "Bari");
    assert.equal(takenFrom(list, "berry", "Bari"), undefined, "its own word");
    assert.equal(takenFrom(list, "bear", "Barri"), undefined);
    // As it is taken then.
    const after = withWord(list, word("3", "Barri", "Berry"));
    assert.equal(takenFrom(after, "berry", "Bari"), "Barri");
  });

  it("keep the mark of a correction until the user changes the word", () => {
    const learned = { ...word("1", "Sonolect", "sono lect"), learned: true };
    const marks = (list: readonly DictionaryEntry[]) =>
      list.map((entry) => entry.learned === true);
    assert.deepEqual(marks(withWord([], learned)), [true]);
    // More of it is learned, or a file has it too.
    const more = withWord([learned], word("2", "Sonolect", "sonnet lect"));
    assert.deepEqual(marks(more), [true]);
    // A word of the user's own stays one.
    const own = withWord([word("1", "Sonolect")], { ...learned, id: "2" });
    assert.deepEqual(marks(own), [false]);
    assert.deepEqual(formsOf(own[0]!), ["Sonolect", "sono lect"]);
    assert.deepEqual(marks(withWord([learned], word("1", "Sonolekt"))), [
      false,
    ]);
    assert.equal(normalizeDictionaryEntry(learned)?.learned, true);
  });

  it("can be unlearned, and leave what was there before", () => {
    const list = [word("1", "Sonolect", "sono lect"), word("2", "Ada")];
    const learned = [
      word("3", "Sonolect", "Sonolect"),
      word("4", "Sonolect", "sonnet lect"),
      word("5", "Grace"),
    ];
    const after = learned.reduce(withWord, list);
    assert.deepEqual(shown(after), [
      ["1", "Sonolect", "Sonolect", "sono lect", "sonnet lect"],
      ["2", "Ada", "Ada"],
      ["5", "Grace", "Grace"],
    ]);
    assert.deepEqual(withoutWords(after, learned), list);
  });
});
