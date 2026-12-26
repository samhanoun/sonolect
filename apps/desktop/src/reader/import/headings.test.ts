import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import type { Block } from "../types";
import {
  chaptersFrom,
  chapterTitles,
  isChapterTitle,
  outlineEntries,
  placeChapters,
  plainNumber,
  shorten,
} from "./headings";

const heading = (text: string, level: 1 | 2 | 3 = 1): Block => ({
  kind: "heading",
  text,
  level,
});
const paragraph = (text: string): Block => ({ kind: "paragraph", text });

describe("the title of a chapter in a plain text", () => {
  it("is known in several languages", () => {
    for (const title of [
      "Chapitre 4",
      "CHAPITRE IV",
      "Chapitre premier",
      "Chapitre 12 : La mer",
      "Première partie",
      "Chapter Twenty-One",
      "Part Two: The Sea",
      "Kapitel 3",
      "Capítulo 7",
      "Hoofdstuk 2",
      "الفصل الأول",
      "Prologue",
      "Épilogue",
    ])
      assert.equal(isChapterTitle(title), true, title);
  });

  it("is not a sentence that starts in the same way", () => {
    for (const text of [
      "Chapter 4 shows that it works.",
      "Chapitre 4 de ce livre raconte la suite",
      "Part of the crowd left",
      "Partie de rien, elle finit en triomphe.",
      "introduction",
      "12",
      "Livre",
      `Chapitre 4 ${"très ".repeat(40)}long`,
    ])
      assert.equal(isChapterTitle(text), false, text);
  });

  it("can be a number alone when the numbers count the chapters", () => {
    const texts = ["1", "Texte.", "2", "Texte.", "3", "Texte."];
    const titles = chapterTitles(texts.map((text) => ({ text, alone: true })));
    assert.deepEqual([...titles].sort(), [0, 2, 4]);
    const years = ["1", "Texte.", "7", "Texte.", "4"];
    assert.equal(
      chapterTitles(years.map((text) => ({ text, alone: true }))).size,
      0,
    );
  });

  it("is not a line of a table of contents", () => {
    const texts = [
      ...["Chapitre 1", "Chapitre 2", "Chapitre 3", "Chapitre 4"],
      "Voici le texte.",
      "Chapitre 1",
      "Il était une fois.",
    ];
    assert.deepEqual(
      [...chapterTitles(texts.map((text) => ({ text, alone: true })))],
      [5],
    );
  });

  it("reads Roman numbers", () => {
    assert.equal(plainNumber("XIV."), 14);
    assert.equal(plainNumber("xlix"), 49);
    assert.equal(plainNumber("7"), 7);
    assert.ok(Number.isNaN(plainNumber("mille")));
  });
});

describe("shortening a title", () => {
  it("cuts at a word, without the mark before it", () => {
    assert.equal(shorten("Le vieil homme, et la mer", 16), "Le vieil homme");
    assert.equal(shorten("Le vieil homme", 14), "Le vieil homme");
    assert.equal(shorten(" Le\n vieil  homme ", 60), "Le vieil homme");
  });

  it("always leaves something, in whole characters", () => {
    assert.equal(shorten("— " + "a".repeat(90), 60), "— " + "a".repeat(58));
    assert.equal(shorten("😀".repeat(50), 7), "😀😀😀");
  });
});

describe("chapters from headings", () => {
  it("takes the highest level that has at least two", () => {
    const blocks = [
      heading("Le livre", 1),
      paragraph("Avant."),
      heading("Un", 2),
      paragraph("Texte."),
      heading("Un a", 3),
      heading("Deux", 2),
      paragraph("Texte."),
    ];
    assert.deepEqual(chaptersFrom(blocks, "Autre"), [
      { title: "Le livre", block: 0 },
      { title: "Un", block: 2 },
      { title: "Deux", block: 5 },
    ]);
  });

  it("joins a number and the name under it", () => {
    const blocks = [
      heading("Chapitre 1"),
      heading("La mer"),
      paragraph("Texte."),
      heading("Chapitre 2"),
      heading("Le port"),
      paragraph("Texte."),
    ];
    assert.deepEqual(chaptersFrom(blocks, ""), [
      { title: "Chapitre 1 – La mer", block: 0 },
      { title: "Chapitre 2 – Le port", block: 3 },
    ]);
  });

  it("leaves the title of the book out when a chapter follows it", () => {
    const blocks = [
      heading("L’Île"),
      heading("Chapitre 1"),
      paragraph("Texte."),
      heading("Chapitre 2"),
    ];
    assert.deepEqual(
      chaptersFrom(blocks, "l’île").map((chapter) => chapter.block),
      [1, 3],
    );
  });
});

describe("chapters from the table of contents of a file", () => {
  it("are sorted, one for each block, and never outside the text", () => {
    const blocks = [paragraph("a"), paragraph("b"), paragraph("c")];
    assert.deepEqual(
      placeChapters(blocks, [
        { title: "Fin", block: 2 },
        { title: "Couverture", block: 0 },
        { title: "Début", block: 0 },
        { title: "Nulle part", block: 3 },
        { title: " \u00ad ", block: 1 },
      ]),
      [
        { title: "Début", block: 0 },
        { title: "Fin", block: 2 },
      ],
    );
  });

  it("have whole characters only", () => {
    const [chapter] = placeChapters(
      [paragraph("a")],
      [{ title: `Un\ud83d titre\u0000 ${"😀".repeat(200)}`, block: 0 }],
    );
    assert.match(chapter?.title ?? "", /^Un titre/);
    assert.doesNotMatch(chapter?.title ?? "", /\p{Cs}|\u0000/u);
  });

  it("make headings of their titles in the text", () => {
    const blocks = [
      paragraph("CHAPITRE 1"),
      paragraph("La mer"),
      paragraph("Il pleut."),
    ];
    placeChapters(blocks, [{ title: "Chapitre 1 : La mer", block: 0 }]);
    assert.deepEqual(
      blocks.map((block) => block.kind),
      ["heading", "heading", "paragraph"],
    );
  });

  it("have two levels, or one when that is too many", () => {
    const leaf = (title: string) => ({ title, target: title, children: [] });
    const item = (title: string, children: ReturnType<typeof leaf>[]) => ({
      title,
      target: title,
      children,
    });
    const few = outlineEntries([item("I", [leaf("1"), leaf("2")]), leaf("II")]);
    assert.deepEqual(
      few.map((entry) => entry.title),
      ["I", "1", "2", "II"],
    );
    const many = Array.from({ length: 500 }, (_, at) => leaf(String(at)));
    assert.equal(outlineEntries([item("I", many)]).length, 1);
  });

  it("have a limit: the page shows them all", () => {
    const blocks = Array.from({ length: 5_000 }, (_, at) =>
      heading(`Partie ${at}, la mer`),
    );
    assert.equal(chaptersFrom(blocks, "Un livre").length, 2_000);
    const found = blocks.map(({ text }, block) => ({ title: text, block }));
    assert.equal(placeChapters(blocks, found).length, 2_000);
  });
});
