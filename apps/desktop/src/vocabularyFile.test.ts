import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { formsOf } from "./dictionaryForms";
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
  readWords(content).rows.flatMap((row) =>
    formsOf(row).map((form) =>
      form === row.replacement ? form : `${form}>${row.replacement}`,
    ),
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

  it("finds several forms in one cell of a larger table", () => {
    const table = 'Team;Product;Slips\nVoice;Sonolect;"sono lect, sonnet lect"';
    const columns = { first: 1, second: 2, heading: true };
    assert.deepEqual(readWords(table, { columns }).rows, [
      {
        spoken: "sono lect",
        replacement: "Sonolect",
        heard: ["sonnet lect"],
      },
    ]);
  });

  it("reads a table of many columns, with those that were chosen", () => {
    const file =
      "id;Word;Sounds like;Added\n1;Sonolect;sono lect, sonnet lect;2026\n2;Ada;;2026\n3;;;";
    const read = readWords(file);
    assert.deepEqual(read.rows, [
      { spoken: "sono lect", replacement: "Sonolect", heard: ["sonnet lect"] },
      { spoken: "Ada", replacement: "Ada" },
    ]);
    assert.equal(read.skipped, 1);
    assert.equal(read.table?.width, 4);
    assert.deepEqual(read.table?.columns, {
      first: 1,
      second: 2,
      heading: true,
    });
    // Nothing says what is what: as Wispr Flow has it, until it is chosen.
    const unnamed = "Sonolect,x,sono lect\nAda,y,ade a";
    assert.deepEqual(pairs(unnamed), ["Sonolect>x", "Ada>y"]);
    const columns = { first: 0, second: 2, heading: false };
    assert.deepEqual(
      readWords(unnamed, { columns }).rows.map(({ spoken }) => spoken),
      ["sono lect", "ade a"],
    );
    assert.deepEqual(
      readWords(unnamed, { columns: { ...columns, second: undefined } }).rows,
      [
        { spoken: "Sonolect", replacement: "Sonolect" },
        { spoken: "Ada", replacement: "Ada" },
      ],
    );
    // A plain list leaves nothing to choose.
    assert.equal(readWords("Title\nAda").table, undefined);
    assert.deepEqual(pairs("Title\nAda"), ["Title", "Ada"]);
  });

  it("reads the words of a setup, with every way to hear them", () => {
    const rows = [
      { spoken: "Ada", replacement: "Ada", heard: ["ade a"], starred: true },
    ];
    assert.deepEqual(readWords(JSON.stringify({ words: rows })).rows, rows);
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

describe("snippets with formatting, or in a table", () => {
  it("makes plain text of what a web page would show", () => {
    const text =
      '<p>Dear&nbsp;Ada &amp; Grace,<br>see <a href="https://example.com/a">the page</a></p>\n<ul><li>one</li><li><b>two</b></li></ul>';
    const file = JSON.stringify([{ name: "mail", text }]);
    const read = readSnippets(file);
    assert.equal(read.formatted, true);
    assert.equal(
      read.rows[0]?.body,
      "Dear\u00a0Ada & Grace,\nsee the page (https://example.com/a)\n\n- one\n- two",
    );
    assert.equal(
      readSnippets(file, { keepTags: true }).rows[0]?.body,
      text.trim(),
    );
    // Not every "<" is a tag.
    const plain = readSnippets('[{"name":"a","text":"1 < 2 and x<y>z"}]');
    assert.equal(plain.formatted, undefined);
    assert.equal(plain.rows[0]?.body, "1 < 2 and x<y>z");
  });

  it("leaves out what is far too long before it looks inside", () => {
    // Short once it is read, but nobody would write a snippet like that.
    const padded = (length: number) =>
      `<p>hi</p>${"<b></b>".repeat(Math.ceil(length / 7))}`;
    const read = readSnippets(
      JSON.stringify([
        { name: "fine", text: padded(10_000) },
        { name: "far", text: padded(20_000) },
      ]),
    );
    assert.deepEqual(read.rows, [{ trigger: "fine", body: "hi" }]);
    assert.equal(read.skipped, 1);
  });

  it("finds the two columns by their names", () => {
    assert.deepEqual(readSnippets("Text,Shortcut,Used\nYours,bye,3\n").rows, [
      { trigger: "bye", body: "Yours" },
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

  it("adds to a word what else it is heard as, and says so", () => {
    const merged = mergeWords(
      [...list, word("sonnet", "Sonnet")],
      [
        { spoken: "sono lect", replacement: "Sonolect", heard: ["Sonnet"] },
        { spoken: "ADA", replacement: "Ada" },
      ],
    );
    assert.deepEqual(merged.states, ["changed", "same"]);
    // "sonnet" has one meaning, and its former word had no other form.
    assert.deepEqual(
      merged.list.map((entry) => [entry.id, ...formsOf(entry)]),
      [
        ["id-ada", "ada"],
        ["id-Sonolect", "Sonolect", "sono lect", "Sonnet"],
      ],
    );
  });

  it("stays fast with thousands of words", () => {
    const rows = Array.from({ length: 5200 }, (_, index) => ({
      spoken: `said ${index}`,
      replacement: `Word ${index}`,
      heard: [`sad ${index}`],
    }));
    const started = performance.now();
    const full = mergeWords([], rows);
    assert.deepEqual([full.added, full.left], [5000, 200]);
    assert.equal(mergeWords(full.list, rows).same, 5000);
    assert.equal(readWords(wordsAsCsv(full.list)).rows.length, 5000);
    assert.ok(performance.now() - started < 1500);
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
    const after = [list[1]!];
    assert.deepEqual(
      putBack(
        [...after, later, word("ADA", "Ada B.")],
        { before: list, after },
        (w) => w.spoken,
      ),
      [...list, later],
    );
    // What a file brought goes again, and what was added since stays.
    const brought = [...list, word("Linus")];
    assert.deepEqual(
      putBack(
        [...brought, later],
        { before: list, after: brought },
        (w) => w.spoken,
      ),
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
