import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answerText,
  blocksOf,
  pasteText,
  plainText,
  wordsOf,
} from "./assistantMarkdown";

describe("the Markdown of an answer", () => {
  it("knows bold, italic and code, also inside each other", () => {
    assert.deepEqual(wordsOf("a **b *c* d** `e*f*` g"), [
      { text: "a " },
      { text: "b ", bold: true },
      { text: "c", bold: true, italic: true },
      { text: " d", bold: true },
      { text: " " },
      { text: "e*f*", code: true },
      { text: " g" },
    ]);
  });

  it("leaves signs alone that mark nothing", () => {
    for (const text of [
      "2 * 3 * 4 = 24",
      "snake_case_name",
      "**not closed",
      "a ** b ** c",
      "*",
    ])
      assert.deepEqual(wordsOf(text), [{ text }]);
    assert.deepEqual(wordsOf("\\*kept\\*"), [{ text: "*kept*" }]);
  });

  it("makes no link and no picture, and says where they would lead", () => {
    assert.deepEqual(wordsOf("See [the bank](https://evil.example/x)."), [
      { text: "See the bank (https://evil.example/x)." },
    ]);
    assert.deepEqual(wordsOf("![](https://evil.example/p.png)"), [
      { text: "https://evil.example/p.png" },
    ]);
  });

  it("leaves HTML as the text it is", () => {
    const html = '<img src=x onerror="alert(1)"><script>go()</script>';
    assert.deepEqual(blocksOf(html), [
      { kind: "paragraph", lines: [[{ text: html }]] },
    ]);
  });

  it("knows headings, lists, quotes and code", () => {
    const blocks = blocksOf(
      [
        "## Plan ##",
        "First line",
        "second line",
        "",
        "- one",
        "  - inner",
        "",
        "- two",
        "  goes on",
        "1. first",
        "2) second",
        "> said",
        "---",
        "```ts",
        "a < b",
        "",
        "- no list",
        "```",
        "end",
      ].join("\n"),
    );
    assert.deepEqual(
      blocks.map((block) =>
        block.kind === "list"
          ? block.items.map(
              ({ level, label, words }) =>
                `${level}${label}${words.map(({ text }) => text).join("")}`,
            )
          : block.kind === "code"
            ? block.text
            : [block.kind, block.lines.length],
      ),
      [
        ["heading", 1],
        ["paragraph", 2],
        ["0•one", "1•inner", "0•two goes on"],
        ["01.first", "02.second"],
        ["quote", 1],
        "a < b\n\n- no list",
        ["paragraph", 1],
      ],
    );
  });

  it("shows code that is still being written", () => {
    assert.deepEqual(blocksOf("```\nlet a"), [{ kind: "code", text: "let a" }]);
  });

  it("gives plain words to paste", () => {
    assert.equal(
      plainText("# Hello\n**Dear** `Ada`,\n\n* one\n* two\n\n1. a\n"),
      "Hello\n\nDear Ada,\n\n- one\n- two\n\n1. a",
    );
    assert.equal(pasteText("**Yes**", "a plain text"), "Yes");
    // A text that has marks itself keeps them.
    assert.equal(pasteText("**Yes** ", "a **marked** text"), "**Yes**");
    assert.equal(
      pasteText("## Plan\nRun `npm test`, **then** go.", "Test, then go."),
      "Plan\nRun npm test, then go.",
    );
  });

  it("changes no sign of a text that goes over the selection", () => {
    for (const [selection, answer] of [
      ["C:\\\\server\\share", "\\\\server\\_new\\share"],
      ["def __init__(self):", "def __init__(self, name):"],
      ["_private_ = 1", "_private_ = 2\n_other_ = 3"],
      ["1) one", "1) one\n2) two"],
      ["if a:\n    b()", "# Checks a\nif a:\n    b()\n\n\n    c()"],
      ["'a' + b;", "const x = `a${b}`;"],
      ["x = 2;", "x = 2 ** 3 ** 4; f(**a, **b);"],
      ['"files": [];', '"files": ["a/**/b/**/c"];'],
      ["<p>Hi</p>", "<p>Hello [you](x)</p>"],
      ["<b>*</b>", "<b>\\*</b>"],
    ] as const) {
      assert.equal(pasteText(answer, selection), answer);
      assert.equal(answerText(answer, selection), answer);
    }
  });

  it("takes off what a model puts around a text that had none of it", () => {
    assert.equal(
      pasteText("```python\nif a:\n    b = `c`\n```", "if a: pass"),
      "if a:\n    b = `c`",
    );
    assert.equal(
      pasteText("```\nx\n```", "```\ny\n```"),
      "```\nx\n```",
      "not when the text had it too",
    );
    assert.equal(
      pasteText("Hello **Ada**, x_1 = 2;", "Hello Ada, x_1 = 1;"),
      "Hello Ada, x_1 = 2;",
    );
  });

  it("keeps the space around the selection", () => {
    assert.equal(
      pasteText("if a:\n        b()", "    if a: b()\n"),
      "    if a:\n        b()\n",
    );
    assert.equal(answerText("Hello", "  hi\n"), "Hello");
  });

  it("is quick with a text that tries to be slow", () => {
    const started = performance.now();
    for (const text of [
      "*a ".repeat(8000),
      "[".repeat(20_000),
      "_".repeat(9e3),
      "[a](".repeat(6000),
      "[a](".repeat(1490),
      "[a](b ".repeat(990),
      "**a ".repeat(1490),
    ]) {
      blocksOf(text);
      pasteText(text, "a plain text");
    }
    assert.ok(performance.now() - started < 1500);
  });
});
