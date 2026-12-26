import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { BlockList, cleanText, cutLongText, firstCharacters } from "./blocks";
import { MAX_BLOCK_CHARACTERS, MAX_CHARACTERS } from "./limits";
import { failsWith } from "./testing/expectations";

describe("cleaning a paragraph", () => {
  it("removes halves of characters and keeps whole ones", () => {
    assert.equal(cleanText("a\ud83db"), "ab");
    assert.equal(cleanText("a\ude00b"), "ab");
    assert.equal(cleanText("\ude00\ud83d"), "");
    assert.equal(cleanText("Bravo 😀 𝒜 👩‍🚀"), "Bravo 😀 𝒜 👩‍🚀");
  });

  it("removes what no voice says and no page shows", () => {
    assert.equal(
      cleanText("\ufeffim\u00adpos\u00adsible\u0000 \u200bvoyage\ue000\ufffd"),
      "impossible voyage",
    );
  });

  it("breaks the line where Word and PowerPoint do", () => {
    assert.equal(
      cleanText("Première ligne\u000bdeuxième ligne \u000c troisième"),
      "Première ligne\ndeuxième ligne\ntroisième",
    );
  });

  it("takes joined letters apart and puts accents on their letters", () => {
    assert.equal(cleanText("di\ufb03cile, e\u0301te\u0301"), "difficile, été");
  });

  it("gives Arabic its ordinary letters back and keeps the joiners", () => {
    assert.equal(cleanText("\ufe8e\ufedf\ufea4\ufeae"), "الحر");
    assert.equal(cleanText("می\u200cخواهم"), "می\u200cخواهم");
  });

  it("leaves the signs that are a whole phrase as they are", () => {
    // Eighteen letters each: a page of them would be a book.
    assert.equal(cleanText("محمد \ufdfa"), "محمد \ufdfa");
    assert.equal(cleanText("\ufdfb"), "\ufdfb");
  });

  it("keeps the no-break spaces of French and drops the others", () => {
    assert.equal(
      cleanText("  «\u00a0Oui\u202f!\u00a0»  \t dit-il \n  puis  "),
      "«\u00a0Oui\u202f!\u00a0» dit-il\npuis",
    );
  });
});

describe("the list of blocks", () => {
  it("makes a block of each paragraph and none of an empty one", () => {
    const list = new BlockList();
    list.add({ kind: "paragraph", text: "Un.\n \nDeux.\n\n\n\u00ad" });
    list.add({ kind: "heading", level: 2, text: "Une\nville" });
    list.add({ kind: "note", text: "  " });
    assert.deepEqual(list.blocks, [
      { kind: "paragraph", text: "Un." },
      { kind: "paragraph", text: "Deux." },
      { kind: "heading", level: 2, text: "Une ville" },
    ]);
  });

  it("sees a blank line in two breaks of any kind", () => {
    const list = new BlockList();
    list.add({ kind: "paragraph", text: "Un\u000b\u000bDeux\r\n\u000cTrois" });
    assert.deepEqual(
      list.blocks.map(({ text }) => text),
      ["Un", "Deux", "Trois"],
    );
  });

  it("refuses more text than the page can show", () => {
    const list = new BlockList();
    const text = "a".repeat(MAX_CHARACTERS / 2);
    list.add({ kind: "paragraph", text });
    list.add({ kind: "paragraph", text });
    assert.throws(
      () => list.add({ kind: "paragraph", text: "b" }),
      failsWith("tooLarge"),
    );
  });
});

describe("cutting a very long paragraph", () => {
  it("cuts after a sentence and loses nothing", () => {
    const sentence = "Il marcha longtemps dans la neige, sans un mot. ";
    const text = sentence.repeat(2_000).trim();
    const pieces = [...cutLongText(text)];
    assert.ok(pieces.length > 4);
    for (const piece of pieces) {
      assert.ok(piece.length <= MAX_BLOCK_CHARACTERS);
      assert.ok(piece.endsWith("un mot."));
    }
    assert.equal(pieces.join(" "), text);
  });

  it("never cuts a character in two when there is no space", () => {
    // An odd start puts the limit in the middle of a pair.
    const text = `a${"😀".repeat(MAX_BLOCK_CHARACTERS)}`;
    const pieces = [...cutLongText(text)];
    for (const piece of pieces) assert.doesNotMatch(piece, /\p{Cs}/u);
    assert.equal(pieces.join(""), text);
  });
});

describe("the start of a text", () => {
  it("does not end with half of a character", () => {
    assert.equal(firstCharacters("ab😀", 3), "ab");
    assert.equal(firstCharacters("ab😀", 4), "ab😀");
  });
});
