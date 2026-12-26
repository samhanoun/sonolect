import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { countWords, joinLines, type Vocabulary } from "./hyphens";

const nothing: Vocabulary = new Map();

function wordsOf(...lines: string[]): Vocabulary {
  const vocabulary: Vocabulary = new Map();
  for (const line of lines) countWords(vocabulary, line);
  return vocabulary;
}

describe("joining two lines", () => {
  it("puts a space between two words", () => {
    assert.equal(
      joinLines("la mer", "était calme", nothing),
      "la mer était calme",
    );
  });

  it("joins the two halves of a word", () => {
    const cut: [string, string, string][] = [
      ["le con-", "seiller parla", "le conseiller parla"],
      ["le mi-", "nistre", "le ministre"],
      ["un ci-", "toyen", "un citoyen"],
      ["l’au-", "tomne", "l’automne"],
      ["cel-", "les-ci", "celles-ci"],
      ["the be-", "ginning", "the beginning"],
      ["die Ge-", "schichte", "die Geschichte"],
      ["ex\u00ad", "pliquer", "expliquer"],
      ["ex\u2010", "pliquer", "expliquer"],
    ];
    for (const [text, line, joined] of cut)
      assert.equal(joinLines(text, line, nothing), joined);
  });

  it("keeps the hyphen that belongs to the word", () => {
    const kept: [string, string, string][] = [
      ["peut-", "être", "peut-être"],
      ["c’est-à-", "dire", "c’est-à-dire"],
      ["vis-à-", "vis", "vis-à-vis"],
      ["dit-", "il", "dit-il"],
      ["a-t-", "elle", "a-t-elle"],
      ["a-", "t-elle", "a-t-elle"],
      ["rendez-", "vous", "rendez-vous"],
      ["dix-", "sept", "dix-sept"],
      ["grand-", "mère", "grand-mère"],
      ["Jean-", "Pierre", "Jean-Pierre"],
      ["twenty-", "one", "twenty-one"],
      ["en 1914-", "1918, il", "en 1914-1918, il"],
    ];
    for (const [text, line, joined] of kept)
      assert.equal(joinLines(text, line, nothing), joined);
  });

  it("follows the rest of the document before its own rules", () => {
    const words = wordsOf("un porte-avions", "la ville-lumière brille encore");
    assert.equal(joinLines("ville-", "lumière", words), "ville-lumière");
    assert.equal(
      joinLines("sous-", "traiter", wordsOf("il faut soustraiter cela")),
      "soustraiter",
    );
    assert.equal(
      joinLines("donne-", "le", wordsOf("il donne du pain")),
      "donne-le",
    );
  });

  it("does not count a word that a line cuts", () => {
    assert.equal(wordsOf("le grand con-").has("con"), false);
    assert.equal(wordsOf("le grand con").has("con"), true);
  });

  it("does not take a dash for a hyphen", () => {
    assert.equal(joinLines("il vint -", "enfin", nothing), "il vint - enfin");
  });
});
