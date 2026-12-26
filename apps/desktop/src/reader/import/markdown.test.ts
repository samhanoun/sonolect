import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { readMarkdown } from "./markdown";
import { runAtOnce } from "./steps";
import { outline } from "./testing/expectations";

const read = (source: string) => runAtOnce(readMarkdown(source));
const lines = (source: string) => outline(read(source));

describe("the text of a Markdown file", () => {
  it("has its headings, of both kinds", () => {
    assert.deepEqual(
      lines(
        "# Un #\n\nTexte\n===\n\n## Deux\nÀ la suite.\n\nTrois\n---\n\n#### Quatre\n\n#pas un titre",
      ),
      [
        "# Un",
        "# Texte",
        "## Deux",
        "À la suite.",
        "## Trois",
        "### Quatre",
        "#pas un titre",
      ],
    );
  });

  it("joins the lines of a paragraph but for those that end on purpose", () => {
    assert.deepEqual(lines("Un\ndeux  \ntrois\\\nquatre\n\ncinq"), [
      "Un deux\ntrois\nquatre",
      "cinq",
    ]);
  });

  it("loses its marks and keeps its words", () => {
    assert.deepEqual(
      lines(
        "Un **mot *très* fort**, _un autre_, ~~barré~~, `du code`, un [lien](https://exemple.fr/a_b), une image ![photo](x.png) et <b>du HTML</b>.",
      ),
      [
        "Un mot très fort, un autre, barré, du code, un lien, une image et du HTML.",
      ],
    );
  });

  it("does not touch what only looks like a mark", () => {
    assert.deepEqual(
      lines(
        "2 * 3 * 4, snake_case_name, \\*pas gras\\*, 5 < 6, AT&T &amp; &eacute;cole &#233;t&#xe9;",
      ),
      [
        "2 * 3 * 4, snake_case_name, *pas gras*, 5 < 6, AT&T & &eacute;cole été",
      ],
    );
  });

  it("gives whole characters only, whatever the numbers say", () => {
    assert.deepEqual(
      lines("a&#xD83D;b &#x1F600; &#55357; &#0; &#9999999; fin"),
      ["ab 😀 fin"],
    );
  });

  it("reads lists, quotes and tables, and counts the code it skips", () => {
    const { blocks, warnings } = read(
      [
        "- Un",
        "- [x] Deux",
        "  suite",
        "1. Trois",
        "",
        "> Une citation",
        "> sur deux lignes",
        "",
        "```js",
        "# pas un titre",
        "```",
        "",
        "| Nom | Âge |",
        "| --- | :-: |",
        "| Zoé | 12 |",
        "",
        "***",
        "Fin",
      ].join("\n"),
    );
    assert.deepEqual(outline({ blocks }), [
      "Un",
      "Deux suite",
      "1. Trois",
      "Une citation sur deux lignes",
      "Nom, Âge",
      "Zoé, 12",
      "Fin",
    ]);
    assert.deepEqual(warnings, [{ code: "partsSkipped", count: 1 }]);
  });

  it("has notes, and no comments or addresses of links", () => {
    assert.deepEqual(
      lines(
        "Un mot[^1]<!-- à revoir\n\n# caché --> ici, [lien][a].\n\n[^1]: La note.\n[a]: https://exemple.fr",
      ),
      ["Un mot ici, lien.", "^ La note."],
    );
  });

  it("has a title: from its properties, else its first heading", () => {
    const { title, author, language, blocks } = read(
      '---\ntitle: "L’Île"\nauthor: Zoé\nlang: fr\n---\n# Un\n\nTexte',
    );
    assert.deepEqual([title, author, language], ["L’Île", "Zoé", "fr"]);
    assert.equal(blocks.length, 2);
    assert.equal(read("# Un\n\nTexte").title, "Un");
    assert.equal(read("Texte\n\n# Un").title, "Un");
    assert.deepEqual(lines("---\nUn texte entre deux traits\n---\nFin"), [
      "## Un texte entre deux traits",
      "Fin",
    ]);
  });

  it("is cleaned part by part when a whole book is one paragraph", () => {
    const line = "Il marcha **longtemps** dans la neige, sans un mot.";
    for (const between of [" ", "\n"]) {
      const steps = readMarkdown(Array(20_000).fill(line).join(between));
      let step = steps.next();
      let count = 1;
      for (; !step.done; step = steps.next()) count += 1;
      assert.ok(count > 40);
      const texts = outline(step.value);
      for (const text of texts) assert.ok(text.endsWith("sans un mot."));
      assert.equal(
        texts.join(" "),
        Array(20_000).fill(line.replace(/\*/g, "")).join(" "),
      );
    }
  });

  it("is read fast even when its marks never end", () => {
    const started = performance.now();
    for (const mark of [
      "*a ",
      "[",
      "_a b_c ",
      "<a ",
      "` a `` b ",
      "![",
      "~~a ",
    ])
      read(mark.repeat(100_000));
    assert.ok(performance.now() - started < 5_000);
  });
});
