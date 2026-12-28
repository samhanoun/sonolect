import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addressOpened,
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
    // One that is left open does not reach into the next one.
    for (const sign of ["**", "__"])
      assert.deepEqual(wordsOf(`${sign}a ${sign}b c${sign} d`), [
        { text: `${sign}a ` },
        { text: "b c", bold: true },
        { text: " d" },
      ]);
    // Signs with a blank on each side, and those within a word, belong to it.
    assert.deepEqual(wordsOf("**2 ** 3**, __my__name__"), [
      { text: "2 ** 3", bold: true },
      { text: ", " },
      { text: "my__name", bold: true },
    ]);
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

  it("is quick with a note as large as one can be", () => {
    const many = (line: string) =>
      Array.from({ length: Math.ceil(764_000 / line.length) }, () => line);
    for (const text of [
      `# a${" ".repeat(60_000)}b`,
      many(`# a${" ".repeat(5_900)}b`).join("\n"),
      many(`- ${" ".repeat(5_900)}a\u2028b`).join("\n"),
      many(`https://a${")".repeat(1_900)}`).join("\n"),
      many(`https://a${".".repeat(1_900)}x`).join("\n"),
      many(`https://a${"[".repeat(1_900)}x`).join("\n"),
      many(`https://a${`[${"b".repeat(290)}`.repeat(6)}`).join("\n"),
      many("__a ".repeat(1_400)).join("\n"),
      many("(__a.".repeat(1_100)).join("\n"),
      many("**a ".repeat(1_400)).join("\n"),
      many("**a ** ".repeat(850)).join("\n"),
      many("[a](http://b)".repeat(450)).join("\n"),
    ]) {
      // A computer that is busy for a moment is quick at the next try.
      let took = Infinity;
      for (let tries = 3; tries > 0 && took >= 1500; tries -= 1) {
        const started = performance.now();
        blocksOf(text, { note: true });
        took = performance.now() - started;
      }
      assert.ok(took < 1500, `${text.slice(0, 12)} ${took}`);
    }
  });

  it("takes only the signs of a heading away from its end", () => {
    const heading = (line: string) => plainText(line);
    assert.equal(heading("## Plan ##"), "Plan");
    assert.equal(heading("# Plan #  "), "Plan");
    assert.equal(heading("# Learn C#"), "Learn C#");
    assert.equal(heading("# #"), "#");
    assert.equal(heading(`# a${" ".repeat(9)}b`), `a${" ".repeat(9)}b`);
  });
});

it("a note has boxes to tick, each with its line", () => {
  const text =
    "# To do\n\n- [ ] Milk\n- [x] **Tea**\n  1. [ ]\n- [y] no\n\n[ ] no";
  const boxes = blocksOf(text, { note: true }).flatMap((block) =>
    block.kind === "list" ? block.items.map(({ box }) => box) : [],
  );
  assert.deepEqual(boxes, [
    { line: 2, ticked: false },
    { line: 3, ticked: true },
    { line: 4, ticked: false },
    undefined,
  ]);
  // An answer has none, and its headings are all alike.
  assert.ok(!JSON.stringify(blocksOf(text)).includes("ticked"));
  assert.equal(plainText("- [ ] Milk"), "- [ ] Milk");
});

it("a note has links to pages of the web, and an answer none", () => {
  const links = (line: string) =>
    wordsOf(line, { note: true }).flatMap(({ text, link }) =>
      link ? [`${text} -> ${link}`] : [],
    );
  assert.deepEqual(
    links("See https://example.com/a_b_c?d=1, or (http://localhost:80/x(1))."),
    [
      "https://example.com/a_b_c?d=1 -> https://example.com/a_b_c?d=1",
      "http://localhost:80/x(1) -> http://localhost:80/x(1)",
    ],
  );
  assert.deepEqual(links("(See http://a.example/x(1)(2)!)?)."), [
    "http://a.example/x(1)(2) -> http://a.example/x(1)(2)",
  ]);
  assert.deepEqual(links("**[The plan](https://example.com/plan)**"), [
    "The plan -> https://example.com/plan",
  ]);
  // What is a sign elsewhere belongs to an address.
  for (const address of [
    "https://docs.example/object.html#object.__init__",
    "https://x.example/_next_/a",
    "https://x.example/__a__/_b_",
  ]) {
    assert.deepEqual(links(`See ${address}, or _this_`), [
      `${address} -> ${address}`,
    ]);
    assert.deepEqual(links(`**${address}**`), [`${address} -> ${address}`]);
    assert.deepEqual(links(`my__name: ${address}`), [
      `${address} -> ${address}`,
    ]);
  }
  // A link with a name begins where it does, also right after an address.
  for (const between of ["", ",", "!"])
    assert.deepEqual(
      links(`https://a.example/x${between}[b](https://b.example/)`),
      ["https://a.example/x -> https://a.example/x", "b -> https://b.example/"],
    );
  // It says where it leads if it pretends to be something else.
  assert.deepEqual(links("[bank.example](https://other.example/)"), [
    "bank.example (https://other.example/) -> https://other.example/",
  ]);
  for (const name of [
    "bank.example",
    "https://bank.example",
    " bank.example ",
    "www.bank.example/login",
    "Log in at bank.example now",
    "BANK\uFF0EEXAMPLE",
    "bank\u200B.example",
    "https://bank.example@evil.example/",
    // Letters that look like a dot or an "a".
    "bank\uA4F8example",
    "bank\u0702example",
    "bank\u{10A50}example",
    "b\u0430nk.example",
  ])
    for (const link of [
      "https://evil.example/bank.example",
      "https://evil.example/#https://bank.example",
      "https://bank.example.evil.example/",
    ]) {
      const [shown = ""] = links(`[${name}](${link})`);
      assert.ok(shown.includes(`(${link}) -> `), `${name}: ${shown}`);
    }
  // What is said of it has no letters that look like others.
  assert.deepEqual(links("[bank.example](https://b\u0430nk.example/)"), [
    "bank.example (https://xn--bnk-6cd.example/) -> https://b\u0430nk.example/",
  ]);
  // A thin blank does not hide that these are two words.
  for (const blank of ["\u200A", "\u202F", "\u2009"])
    assert.deepEqual(links(`[bank${blank}.example](https://evil.example/)`), [
      "bank .example -> https://evil.example/",
    ]);
  // What is told before the click has no letters that look like others.
  assert.equal(
    addressOpened("https://b\u0430nk.example/plan"),
    "https://xn--bnk-6cd.example/plan",
  );
  assert.equal(addressOpened("https://%zz/"), "https://%zz/");
  // Signs that turn the line round do not turn the address.
  assert.deepEqual(links("[\u202Eelpmaxe.knab](https://evil.example/)"), [
    "elpmaxe.knab (https://evil.example/) -> https://evil.example/",
  ]);
  // Nor does one that is honest read as another site.
  assert.deepEqual(
    links("[\u202Eevil.example/moc.knab](https://evil.example/)"),
    ["evil.example/moc.knab -> https://evil.example/"],
  );
  assert.deepEqual(links("[\u202Eknab](https://evil.example/)"), [
    "knab -> https://evil.example/",
  ]);
  // What holds an emoji together stays.
  const family = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";
  for (const name of [family, `Our trip. ${family}`])
    assert.deepEqual(links(`[${name}](https://example.com/)`), [
      `${name} -> https://example.com/`,
    ]);
  // The same site, or no address at all, is only its name.
  for (const name of [
    "example.com",
    "www.Example.com",
    "https://example.com/other",
    "The plan of Ada",
    "Wait...",
  ])
    assert.deepEqual(links(`[${name}](https://example.com/plan)`), [
      `${name} -> https://example.com/plan`,
    ]);
  for (const line of [
    "[x](javascript:alert(1))",
    "[x](file:///C:/a.exe)",
    "https://ada@other.example/",
    "![x](data:image/png;base64,AA)",
    "`https://example.com`",
    "xhttps://",
  ])
    assert.deepEqual(links(line), [], line);
  assert.ok(wordsOf("https://example.com").every(({ link }) => !link));
});
