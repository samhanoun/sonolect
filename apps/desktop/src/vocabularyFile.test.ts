import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  decodeText,
  mergeSnippets,
  mergeWords,
  putBack,
  readSnippets,
  readWords,
  snippetsAsJson,
  wordsAsCsv,
} from "./vocabularyFile";
import type { DictionaryEntry } from "./wisprWorkflow";

const word = (spoken: string, replacement = spoken): DictionaryEntry => ({
  id: `id-${spoken}`,
  spoken,
  replacement,
});
const pairs = (content: string) =>
  readWords(content).rows.map(({ spoken, replacement }) =>
    spoken === replacement ? spoken : `${spoken}>${replacement}`,
  );

describe("a dictionary read from a file", () => {
  it("reads a table of one or two columns, as Wispr Flow has it", () => {
    assert.deepEqual(
      pairs('Sonolect\r\nsono lect,Sonolect\r\n"a, b","c ""d"""\r\n\r\nword,'),
      ["Sonolect", "sono lect>Sonolect", 'a, b>c "d"', "word"],
    );
  });

  it("reads what a French spreadsheet writes, with its headings", () => {
    assert.deepEqual(pairs("Entendu;Écrit\nchaque jour;Chaque Jour, SA"), [
      "chaque jour>Chaque Jour, SA",
    ]);
  });

  it("reads a list, and arrows", () => {
    assert.deepEqual(pairs("Ada, Grace, Linus"), ["Ada", "Grace", "Linus"]);
    assert.deepEqual(pairs("sono lect -> Sonolect\nada → Ada"), [
      "sono lect>Sonolect",
      "ada>Ada",
    ]);
    // One word that merely holds an arrow is no list of arrows.
    assert.deepEqual(pairs("a->b\nplain"), ["a->b", "plain"]);
  });

  it("reads OpenFlow's words with all the ways they are heard", () => {
    const file = [{ word: "Sonolect", sounds_like: ["sono lect", 4] }, "Ada"];
    const expected = ["Sonolect", "sono lect>Sonolect", "Ada"];
    assert.deepEqual(pairs(JSON.stringify(file)), expected);
    assert.deepEqual(pairs(JSON.stringify({ dictionary: file })), expected);
  });

  it("counts what is no entry, and keeps the last of two", () => {
    const { rows, skipped } = readWords(
      `a,b,c\n${"x".repeat(121)}\nada,Ada\nADA,Ada L.`,
    );
    assert.deepEqual(rows, [{ spoken: "ADA", replacement: "Ada L." }]);
    assert.equal(skipped, 2);
    assert.equal(readWords("[3, null, {}]").skipped, 3);
    assert.deepEqual(readWords("").rows, []);
  });

  it("reads files that are not UTF-8", () => {
    assert.equal(decodeText(new Uint8Array([0xc9, 0x72, 0x69, 0x63])), "Éric");
    assert.equal(
      decodeText(new Uint8Array([0xff, 0xfe, 0xc9, 0, 0x72, 0])),
      "Ér",
    );
    assert.equal(decodeText(new TextEncoder().encode("\ufeffÉric")), "Éric");
  });
});

describe("snippets read from a file", () => {
  it("reads both forms, and leaves out what has no text", () => {
    const file = '[{"name":"sign","text":"Ada\\nL."},{"trigger":"x"},7]';
    assert.deepEqual(readSnippets(file), {
      rows: [{ trigger: "sign", body: "Ada\nL." }],
      skipped: 2,
    });
    assert.deepEqual(readSnippets('sign,"Ada\nL."\nx').rows, [
      { trigger: "sign", body: "Ada\nL." },
    ]);
  });
});

describe("what a file changes", () => {
  const list = [word("ada", "Ada"), word("Sonolect")];

  it("tells new, changed and known apart, and keeps the ids", () => {
    const merged = mergeWords(list, [
      { spoken: "Ada", replacement: "Ada L." },
      { spoken: "Sonolect", replacement: "Sonolect" },
      { spoken: "Grace", replacement: "Grace" },
    ]);
    const { added, changed, same, left } = merged;
    assert.deepEqual([added, changed, same, left], [1, 1, 1, 0]);
    assert.equal(merged.list[0]!.id, "id-ada");
    assert.equal(merged.list[0]!.replacement, "Ada L.");
    assert.equal(list[0]!.replacement, "Ada");
  });

  it("stops at what the app stays fast with", () => {
    const rows = Array.from({ length: 5200 }, (_, index) => ({
      trigger: `t${index}`,
      body: "x",
    }));
    const started = performance.now();
    const { added, left } = mergeSnippets([], rows);
    assert.deepEqual([added, left], [5000, 200]);
    assert.ok(performance.now() - started < 500);
  });

  it("can be undone, without losing what was added since", () => {
    const later = word("Grace");
    assert.deepEqual(
      putBack([list[1]!, later, word("ADA", "Ada B.")], list, (w) => w.spoken),
      [...list, later],
    );
  });

  it("writes files that it reads back the same", () => {
    const all = [
      ...list,
      word("=SUM(A1)"),
      word('say "a, b"', "two\nlines"),
      word("-ing"),
    ];
    const csv = wordsAsCsv(all);
    // Nothing a spreadsheet would run.
    assert.doesNotMatch(csv, /^[=+\-@]/m);
    assert.equal(mergeWords(all, readWords(csv).rows).same, all.length);
    const snippets = [{ id: "s", trigger: "/sign", body: " =Ada\n" }];
    assert.equal(
      mergeSnippets(
        [{ ...snippets[0]!, body: "=Ada" }],
        readSnippets(snippetsAsJson(snippets)).rows,
      ).same,
      1,
    );
  });
});
