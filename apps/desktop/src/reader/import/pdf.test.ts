import { strict as assert } from "node:assert";
import { before, describe, it } from "node:test";
import type { ImportedDocument } from "../types";
import type { ImportErrorCode } from "./errors";
import { importFileWith, type ImportOptions } from "./index";
import { assertCanBeKept, failsWith, outline } from "./testing/expectations";
import {
  justified,
  makePdf,
  type PdfSource,
  type PdfText,
} from "./testing/makePdf";
import { nodePdfEngine, type TestPdfEngine } from "./testing/nodePdfEngine";
import { testParsers } from "./testing/parseMarkup";

let engine: TestPdfEngine;
before(async () => {
  engine = await nodePdfEngine();
});

type Settings = Partial<ImportOptions> & {
  name?: string;
  engine?: TestPdfEngine;
  pageTimeoutMs?: number;
};

async function open(
  bytes: Uint8Array,
  settings: Settings = {},
): Promise<ImportedDocument> {
  const {
    name = "essai.pdf",
    engine: used = engine,
    pageTimeoutMs = 5_000,
    ...options
  } = settings;
  const { started, stopped } = used;
  const file = new File([bytes as BlobPart], name);
  try {
    const document = await importFileWith(
      { ...testParsers, loadPdfEngine: async () => used, pageTimeoutMs },
      file,
      { signal: new AbortController().signal, ...options },
    );
    assertCanBeKept(document);
    return document;
  } finally {
    // Whatever happened, no worker is left behind.
    assert.equal(used.stopped - stopped, used.started - started);
  }
}

const read = (source: PdfSource, settings?: Settings) =>
  open(makePdf(source), settings);

const WORDS =
  "Le vieux marin regardait la mer sans rien dire pendant que le vent tournait lentement vers le nord et que la nuit venait";

/** A paragraph of about `words` words that ends with a full stop. */
function sentence(words: number, start = 0): string {
  const all = WORDS.split(" ");
  const text = Array.from(
    { length: words },
    (_, at) => all[(at + start) % all.length],
  ).join(" ");
  return `${text[0]?.toUpperCase()}${text.slice(1)}.`;
}

const BODY = { x: 40, width: 320 };

describe("the paragraphs of a PDF", () => {
  it("are joined over lines and pages, with their cut words", async () => {
    const line = (y: number, text: string, x = 40): PdfText => ({ x, y, text });
    const { blocks } = await read({
      pages: [
        [
          line(500, "Il marchait depuis des heures dans la neige et la gran-"),
          line(488, "de maison ne se montrait toujours pas. C’est peut-"),
          line(476, "être le brouillard, se disait-il, ou bien la fatigue."),
          line(464, "Un autre jour, le ciel était clair et tout le monde", 55),
          line(452, "voyait la maison de très loin, et le con-"),
        ],
        [
          line(550, "seiller lui-même montrait le chemin aux voyageurs qui"),
          line(538, "passaient."),
          line(526, "La suite est connue de tous.", 55),
        ],
      ],
    });
    assert.deepEqual(outline({ blocks }), [
      "Il marchait depuis des heures dans la neige et la grande maison ne se montrait toujours pas. C’est peut-être le brouillard, se disait-il, ou bien la fatigue.",
      "Un autre jour, le ciel était clair et tout le monde voyait la maison de très loin, et le conseiller lui-même montrait le chemin aux voyageurs qui passaient.",
      "La suite est connue de tous.",
    ]);
    assert.deepEqual(
      blocks.map((block) => block.page),
      [1, 1, 2],
    );
  });

  it("start again at a dialogue and after a wider space", async () => {
    const { blocks } = await read({
      pages: [
        [
          ...justified(sentence(20), { ...BODY, y: 500 }),
          { x: 40, y: 440, text: "— Tu viens ?" },
          { x: 40, y: 428, text: "— Bientôt." },
          ...justified(sentence(20, 3), { ...BODY, y: 396 }),
        ],
      ],
    });
    assert.deepEqual(outline({ blocks }), [
      sentence(20),
      "— Tu viens ?",
      "— Bientôt.",
      sentence(20, 3),
    ]);
  });

  it("lose what is printed on every page", async () => {
    const texts = Array.from({ length: 8 }, (_, at) => sentence(60, at * 3));
    const { blocks, title } = await read({
      info: { Title: "Le Vieux Marin", Author: "Zoé Martin" },
      pages: texts.map((text, at) => [
        at % 2 === 0
          ? { x: 160, y: 575, text: "LE VIEUX MARIN", size: 8 }
          : { x: 170, y: 575, text: "Zoé Martin", size: 8 },
        ...justified(text, { ...BODY, y: 540, indent: 15 }),
        { x: 190, y: 25, text: `– ${at + 11} –`, size: 8 },
      ]),
    });
    assert.deepEqual(outline({ blocks }), texts);
    assert.equal(title, "Le Vieux Marin");
  });

  it("keep their last words when several pages end with the same", async () => {
    const texts = ["le mât", "la rame", "la voile", "la barre"].map(
      (name) =>
        `Mesurer avec soin ${name} du bateau, puis comparer les nombres que vous avez trouvés.`,
    );
    const pages = texts.map((text, at) => [
      ...justified(sentence(40, at), { ...BODY, y: 530 }),
      ...justified(text, { ...BODY, y: 52 }),
    ]);
    assert.deepEqual(
      outline(await read({ pages })),
      texts.flatMap((text, at) => [sentence(40, at), text]),
    );
  });

  it("lose the numbers of pages, and keep those of chapters", async () => {
    const page = (number: number, chapter?: string): PdfText[] => [
      ...(chapter ? [{ x: 195, y: 560, text: chapter, size: 20 }] : []),
      ...justified(sentence(40, number), { ...BODY, y: 500 }),
      { x: 195, y: 25, text: `Page ${number} sur 90`, size: 8 },
    ];
    // Chapter 1 has the number of its page.
    const long = [page(1, "1"), page(2), page(3), page(4, "2"), page(5)];
    assert.deepEqual(outline(await read({ pages: long })), [
      "# 1",
      ...[1, 2, 3].map((number) => sentence(40, number)),
      "# 2",
      ...[4, 5].map((number) => sentence(40, number)),
    ]);
    // Two pages are too few to see that something is on all of them.
    assert.deepEqual(outline(await read({ pages: [page(1), page(2)] })), [
      sentence(40, 1),
      sentence(40, 2),
    ]);
  });

  it("keep a number that is not the one of a page", async () => {
    const { blocks } = await read({
      pages: [
        [
          { x: 40, y: 500, text: "En tout, ils étaient" },
          { x: 40, y: 440, text: "1914" },
          { x: 40, y: 380, text: "et personne ne le savait." },
        ],
      ],
    });
    assert.match(outline({ blocks }).join(" "), /1914/);
  });

  it("have the two columns of a page one after the other", async () => {
    const column = (x: number, start: number) =>
      justified(sentence(70, start), { x, y: 520, width: 150, size: 9 });
    const left = column(40, 0);
    const right = column(210, 5);
    // Drawn row by row, across both columns.
    const rows = [...left, ...right].sort((a, b) => b.y - a.y || a.x - b.x);
    const { blocks } = await read({
      pages: [
        [{ x: 100, y: 560, text: "Le Journal du Port", size: 18 }, ...rows],
      ],
    });
    assert.deepEqual(outline({ blocks }), [
      "# Le Journal du Port",
      sentence(70, 0),
      sentence(70, 5),
    ]);
  });

  it("are read on a page that is turned", async () => {
    const upright = justified(sentence(40), { x: 40, y: 340, width: 500 });
    const { blocks } = await read({
      // The page of a landscape table, bound with the others.
      pages: [
        upright.map(({ x, y, text }) => ({ x: 400 - y, y: x, text, turn: 1 })),
      ],
    });
    assert.deepEqual(outline({ blocks }), [sentence(40)]);
  });

  it("do not have a word twice when it is drawn twice", async () => {
    const twice = (x: number, y: number, text: string) => [
      { x, y, text },
      { x: x + 0.4, y, text },
    ];
    const { blocks } = await read({
      pages: [[...twice(40, 500, "Attention"), ...twice(100, 500, "danger")]],
    });
    assert.deepEqual(outline({ blocks }), ["Attention danger"]);
  });

  it("begin with their large first letter", async () => {
    const { blocks } = await read({
      pages: [
        [
          { x: 40, y: 488, text: "I", size: 26 },
          { x: 58, y: 500, text: "l était une fois un marin qui ne parlait" },
          { x: 58, y: 488, text: "à personne et que personne ne regardait" },
          {
            x: 40,
            y: 476,
            text: "jamais, sauf la mer et les oiseaux du port.",
          },
        ],
      ],
    });
    assert.deepEqual(outline({ blocks }), [
      "Il était une fois un marin qui ne parlait à personne et que personne ne regardait jamais, sauf la mer et les oiseaux du port.",
    ]);
  });
});

describe("what stands at the top of the pages of a PDF", () => {
  /** Pages of 40 words that end with their sentence, under a title. */
  const lessons = (titles: string[], size: number, y = 570) =>
    titles.map((text, at) => [
      { x: 40, y, text, size },
      ...justified(sentence(40, at), { ...BODY, y: 530 }),
    ]);
  /** One long sentence, without any line that is there twice. */
  const long = sentence(340)
    .split(" ")
    .filter((_, at) => at % 13 !== 5)
    .join(" ");
  /** The long sentence on pages of four full lines, each under a head. */
  const running = (count: number, head: (page: number) => PdfText) => {
    const pages = Array.from({ length: count }, (_, at) => [head(at + 1)]);
    for (const piece of justified(long, { ...BODY, y: 0 })) {
      const line = Math.round(-piece.y / 12);
      const y = 530 - (line % 4) * 12;
      pages[Math.floor(line / 4)]?.push({ ...piece, y });
    }
    return pages;
  };
  const numbered = (name: string) =>
    [1, 2, 3, 4, 5, 6].map((number) => `${name} ${number}`);

  it("stays when it is a title, even one for each page", async () => {
    for (const name of ["Exercice", "Leçon", "Chapitre"])
      for (const size of [10, 11, 16]) {
        const titles = numbered(name);
        const document = await read({ pages: lessons(titles, size) });
        const texts = outline(document).map((text) => text.replace("# ", ""));
        assert.deepEqual(
          texts,
          titles.flatMap((title, at) => [title, sentence(40, at)]),
          `${name}, ${size}`,
        );
        if (name === "Chapitre" || size === 16)
          assert.deepEqual(
            document.chapters.map(({ title }) => title),
            titles,
          );
      }
  });

  it("stays when the table of contents points to it", async () => {
    const titles = ["La mer", "Le port", "Le phare"];
    const { chapters, blocks } = await read({
      info: { Title: "La mer" },
      pages: lessons(titles, 10),
      outline: titles.map((title, at) => ({ title, page: at + 1 })),
    });
    assert.deepEqual(outline({ blocks }), [
      "# La mer",
      sentence(40, 0),
      "# Le port",
      sentence(40, 1),
      "# Le phare",
      sentence(40, 2),
    ]);
    assert.equal(chapters.length, 3);
  });

  it("stays when it is the title of the whole document", async () => {
    // "Exercice 3" is not the title "Exercice" with the number of a page.
    for (const titles of [["Exercice"], numbered("Exercice")])
      assert.deepEqual(
        outline(
          await read({
            info: { Title: "Exercice" },
            pages: lessons(titles, 10),
          }),
        ),
        titles.flatMap((title, at) => [title, sentence(40, at)]),
      );
  });

  it("stays in small print when a larger title is under it", async () => {
    const names = ["La mer", "Le port", "Le phare", "La nuit"];
    const pages = names.map((text, at) => [
      { x: 40, y: 575, text: `Leçon ${at + 1}`, size: 8 },
      { x: 40, y: 555, text, size: 16 },
      ...justified(sentence(40, at), { ...BODY, y: 530 }),
    ]);
    assert.deepEqual(
      outline(await read({ pages })),
      names.flatMap((name, at) => [
        `Leçon ${at + 1}`,
        `# ${name}`,
        sentence(40, at),
      ]),
    );
  });

  it("stays between exercises that start with a letter", async () => {
    const words = (at: number) => sentence(40, at).toLowerCase().slice(0, -1);
    const titles = numbered("Exercice");
    const pages = titles.map((text, at) => [
      { x: 40, y: 570, text },
      // No full stop, and the last line is full.
      ...justified(`a) ${words(at)}`, { ...BODY, y: 530 }).filter(
        ({ y }) => y > 500,
      ),
    ]);
    const texts = outline(await read({ pages }));
    assert.deepEqual(texts.join(" ").match(/Exercice \d/g), titles);
  });

  it("goes when it says that its number is the one of the page", async () => {
    const heads: ((page: number) => PdfText[])[] = [
      (page) => [{ x: 40, y: 570, text: `Rapport – Page ${page}` }],
      (page) => [{ x: 40, y: 570, text: `${page} | Rapport` }],
      // At both ends of the line.
      (page) => [
        { x: 40, y: 570, text: "Rapport" },
        { x: 350, y: 570, text: `${page}` },
      ],
    ];
    for (const head of heads) {
      const pages = [0, 1, 2, 3].map((at) => [
        ...head(at + 1),
        ...justified(sentence(40, at), { ...BODY, y: 530 }),
      ]);
      assert.deepEqual(
        outline(await read({ pages })),
        pages.map((_, at) => sentence(40, at)),
      );
    }
  });

  it("goes when it is a head with the number of the page", async () => {
    const heads: [string, (page: number) => PdfText][] = [
      [
        "in the size of the text",
        (page) => ({ x: 40, y: 575, text: `Le vieux marin ${page + 6}` }),
      ],
      [
        "under the text",
        (page) => ({ x: 40, y: 25, text: `Le vieux marin ${page + 6}` }),
      ],
      [
        "with a chapter",
        (page) => ({
          x: 40,
          y: 575,
          text: `Chapitre ${page < 5 ? 3 : 4} | ${page + 6}`,
          size: 8,
        }),
      ],
      [
        "in large letters",
        () => ({ x: 40, y: 575, text: "Le vieux marin", size: 14 }),
      ],
    ];
    for (const [name, head] of heads)
      assert.equal(
        outline(await read({ pages: running(7, head) })).join(" "),
        long,
        name,
      );
  });

  it("goes when its number is the one of many pages, unless it is a title", async () => {
    const pages = Array.from({ length: 12 }, (_, at) => at + 1);
    for (const size of [10, 14]) {
      const heads = pages.map((page) => `Le vieux marin ${page}`);
      assert.deepEqual(
        outline(await read({ pages: lessons(heads, size) })),
        pages.map((page) => sentence(40, page - 1)),
        `${size}`,
      );
      const titles = pages.map((page) => `Fiche ${page}`);
      assert.deepEqual(
        outline(await read({ pages: lessons(titles, size) }))
          .join(" ")
          .match(/Fiche \d+/g),
        titles,
        `${size}`,
      );
    }
  });

  it("stays when it is a title in small print", async () => {
    for (const name of ["Exercice", "Lettre", "Chapitre"]) {
      const titles = numbered(name);
      assert.deepEqual(
        outline(await read({ pages: lessons(titles, 8) })).filter((text) =>
          text.replace("# ", "").startsWith(name),
        ).length,
        titles.length,
        name,
      );
    }
  });

  it("goes in small print, even when no sentence is cut", async () => {
    const pages = [0, 1, 2, 3, 4].map((at) => [
      { x: 40, y: 575, text: `LE VIEUX MARIN – ${at + 12} / 90`, size: 8 },
      ...justified(sentence(40, at), { ...BODY, y: 530 }),
    ]);
    assert.deepEqual(
      outline(await read({ pages })),
      pages.map((_, at) => sentence(40, at)),
    );
  });
});

describe("the notes of a PDF", () => {
  /** A page of text with a raised mark in it, down to `y` at the least. */
  const text = (start: number, mark?: string): PdfText[] => [
    ...justified(sentence(60, start), { ...BODY, y: 540 }),
    ...justified(sentence(20, start + 4), { ...BODY, y: 440 }).slice(0, -1),
    ...(mark ? [{ x: 340, y: 444, text: mark, size: 6 }] : []),
  ];
  const small = (words: string, y: number, more = {}) =>
    justified(words, { ...BODY, y, size: 8, ...more });
  const kinds = async (pages: PdfText[][]) =>
    outline(await read({ pages })).filter((one) => !one.startsWith("Le "));

  it("are not a quotation at the bottom of a page", async () => {
    const quote = `Citation ${sentence(70).toLowerCase()}`;
    const words = small(quote, 90, { x: 60, width: 280 });
    // Three lines under the first page, the others over the second one.
    const document = await read({
      pages: [
        [...text(0), ...words.filter(({ y }) => y > 65)],
        [
          ...words
            .filter(({ y }) => y < 65)
            .map((word) => ({ ...word, y: word.y + 490 })),
          ...justified(sentence(60, 7), { ...BODY, y: 480 }),
        ],
      ],
    });
    assert.deepEqual(
      document.blocks.map(({ kind }) => kind),
      document.blocks.map(() => "paragraph"),
    );
    assert.ok(outline(document).includes(quote));
  });

  it("are not a list or a table in small print", async () => {
    const rows = [
      "1 janvier, départ du port",
      "2 janvier, arrivée au phare",
      "3 janvier, retour",
    ];
    assert.deepEqual(
      (
        await read({
          pages: [
            [
              ...text(0),
              ...rows.map((row, at) => ({
                x: 40,
                y: 90 - at * 20,
                text: row,
                size: 8,
              })),
            ],
          ],
        })
      ).blocks
        .slice(-3)
        .map(({ kind, text }) => [kind, text]),
      rows.map((row) => ["paragraph", row]),
    );
  });

  it("are not called by a number with a point or a comma in it", async () => {
    const rows = ["1. Ouvrir la vanne", "2. Attendre", "3. Fermer la vanne"];
    for (const number of ["la version 2.1", "à 8:30", "2,1 millions"]) {
      const { blocks } = await read({
        pages: [
          [
            ...justified(`Selon ${number}, ${sentence(40)}`, {
              ...BODY,
              y: 530,
            }),
            ...rows.map((row, at) => ({
              x: 40,
              y: 90 - at * 12,
              text: row,
              size: 8,
            })),
          ],
        ],
      });
      assert.deepEqual(
        blocks.filter(({ kind }) => kind === "note"),
        [],
        number,
      );
      assert.match(outline({ blocks }).join(" "), /Fermer la vanne/, number);
    }
  });

  it("start with the mark that is in the text, however it is written", async () => {
    const page = (lines: PdfText[], note: string, mark?: PdfText) => [
      ...lines,
      ...(mark ? [mark] : []),
      { x: mark ? mark.x + 3 : 40, y: 60, text: note, size: 8 },
    ];
    const raised = { x: 40, y: 63, text: "1", size: 5 };
    const inText = (mark: string): PdfText[] => [
      ...text(0),
      { x: 40, y: 400, text: `Personne ne parlait${mark} de la guerre.` },
    ];
    const cases: [PdfText[], string][] = [
      // As TeX does it: nothing between the mark and the first word.
      [page(text(0, "1"), "Celle de 1870.", raised), "^ 1Celle de 1870."],
      [page(text(0, "1"), "¹Celle de 1870."), "^ ¹Celle de 1870."],
      [page(text(0, "1"), "1 celle de 1870."), "^ 1 celle de 1870."],
      [page(text(0, "*"), "* Celle de 1870."), "^ * Celle de 1870."],
      [page(inText("*"), "* Celle de 1870."), "^ * Celle de 1870."],
      [page(inText(" (1)"), "(1) Celle de 1870."), "^ (1) Celle de 1870."],
      [page(inText("²"), "2. Celle de 1870."), "^ 2. Celle de 1870."],
    ];
    for (const [lines, note] of cases)
      assert.equal(outline(await read({ pages: [lines] })).at(-1), note);
  });

  it("are apart from the quotation they stand under", async () => {
    const quote = `Citation ${sentence(24).toLowerCase()}`;
    const words = small(quote, 110);
    const { x, y, text: last } = words.at(-1)!;
    const found = await kinds([
      [
        ...text(0),
        ...words,
        { x: x + last.length * 4, y: y + 3, text: "3", size: 5 },
        { x: 40, y: 60, text: "3. Zoé Martin, La mer, p. 12.", size: 8 },
        { x: 40, y: 50, text: "4. Le même, p. 14.", size: 8 },
      ],
    ]);
    assert.deepEqual(found.slice(-3), [
      quote,
      "^ 3. Zoé Martin, La mer, p. 12.",
      "^ 4. Le même, p. 14.",
    ]);
  });

  it("go on under the text of the next page", async () => {
    const document = await read({
      pages: [
        [
          ...text(0, "1"),
          ...small("1. Celle de 1870, dont on parlait encore au port et", 50),
        ],
        [
          ...text(3),
          ...small("dans les villages.", 60),
          ...small("2. Le bateau de Zoé.", 50),
        ],
      ],
    });
    assert.deepEqual(
      document.blocks.filter(({ kind }) => kind === "note").map(noteText),
      [
        "1. Celle de 1870, dont on parlait encore au port et",
        "dans les villages.",
        "2. Le bateau de Zoé.",
      ],
    );
  });

  it("are not the foot of the page when they only differ by their mark", async () => {
    const notes = ["2. Ibid.", "4. Ibid.", "6. Ibid."];
    const { blocks } = await read({
      pages: notes.map((note, at) => [
        ...text(at * 3, note.charAt(0)),
        { x: 40, y: 50, text: note, size: 8 },
      ]),
    });
    assert.deepEqual(
      blocks.filter(({ kind }) => kind === "note").map(noteText),
      notes,
    );
  });

  it("have the small print at the foot of a page with them", async () => {
    const foot = { x: 40, y: 25, text: "Mairie du port, 12 quai", size: 7 };
    const { blocks } = await read({
      pages: [
        [...text(0), foot],
        [...text(3), foot],
      ],
    });
    assert.deepEqual(
      blocks.filter(({ kind }) => kind === "note").map(noteText),
      [foot.text, foot.text],
    );
  });

  it("are apart, after the paragraph they stand under", async () => {
    const { blocks } = await read({
      pages: [
        [
          { x: 40, y: 500, text: "Le port était vide depuis la" },
          { x: 180, y: 504, text: "1", size: 6 },
          { x: 188, y: 500, text: "guerre, et les bateaux" },
          {
            x: 40,
            y: 488,
            text: "restaient au large sans que nul ne sache pourquoi ils",
          },
          {
            x: 40,
            y: 70,
            text: "1. Celle de 1870, dont on parlait encore.",
            size: 7,
          },
        ],
        [{ x: 40, y: 550, text: "ne rentraient pas." }],
      ],
    });
    assert.deepEqual(outline({ blocks }), [
      "Le port était vide depuis la guerre, et les bateaux restaient au large sans que nul ne sache pourquoi ils ne rentraient pas.",
      "^ 1. Celle de 1870, dont on parlait encore.",
    ]);
  });

  it("include the lines of a table of contents", async () => {
    const { blocks } = await read({
      pages: [
        [
          { x: 40, y: 500, text: "La mer . . . . . . . . . . . 12" },
          { x: 40, y: 488, text: "Le port . . . . . . . . . . . 40" },
          { x: 40, y: 440, text: "Et puis....." },
        ],
      ],
    });
    assert.deepEqual(
      blocks.map((block) => block.kind),
      ["note", "note", "paragraph"],
    );
  });
});

function noteText({ text }: { text: string }): string {
  return text;
}

describe("the chapters of a PDF", () => {
  const chapter = (title: PdfText, start: number): PdfText[] => [
    title,
    ...justified(sentence(50, start), { ...BODY, y: 480 }),
  ];

  it("come from its outline, at the right place in the page", async () => {
    const { chapters, blocks } = await read({
      pages: [
        chapter({ x: 150, y: 540, text: "CHAPITRE 1" }, 0),
        [
          ...justified(sentence(30, 2), { ...BODY, y: 540 }),
          { x: 40, y: 400, text: "Chapitre 2 : Le port" },
          ...justified(sentence(30, 4), { ...BODY, y: 360 }),
        ],
      ],
      outline: [
        { title: "Chapitre 1", page: 1 },
        { title: "Chapitre 2 : Le port", page: 2, top: 412 },
      ],
    });
    assert.deepEqual(chapters, [
      { title: "Chapitre 1", block: 0 },
      { title: "Chapitre 2 : Le port", block: 3 },
    ]);
    assert.equal(blocks[0]?.kind, "heading");
    assert.equal(blocks[3]?.kind, "heading");
  });

  it("come from the size of the letters when it has no outline", async () => {
    const { chapters, blocks } = await read({
      pages: [
        chapter({ x: 60, y: 540, text: "La mer", size: 20 }, 0),
        chapter({ x: 60, y: 540, text: "Une note du matin", size: 13 }, 2),
        chapter({ x: 60, y: 540, text: "Le port", size: 20 }, 4),
        chapter({ x: 60, y: 540, text: "Une note du soir", size: 13 }, 6),
      ],
    });
    assert.deepEqual(chapters, [
      { title: "La mer", block: 0 },
      { title: "Le port", block: 4 },
    ]);
    assert.deepEqual(
      blocks.flatMap((block) => block.level ?? []),
      [1, 2, 1, 2],
    );
  });

  it("come from their names when nothing else shows them", async () => {
    const { chapters } = await read({
      pages: [1, 2, 3].map((number) =>
        chapter({ x: 160, y: 540, text: `Chapitre ${number}` }, number),
      ),
    });
    assert.deepEqual(
      chapters.map(({ title }) => title),
      ["Chapitre 1", "Chapitre 2", "Chapitre 3"],
    );
  });
});

describe("a PDF without all of its text", () => {
  const text = justified(sentence(40), { ...BODY, y: 500 });

  it("is refused when it only has pictures of pages", async () => {
    await assert.rejects(
      read({ pages: [[], [], []] }),
      failsWith("scannedPdf"),
    );
    // The mark that a scanner puts on each page is not a text.
    await assert.rejects(
      read({ pages: Array(10).fill([{ x: 40, y: 20, text: "Scan" }]) }),
      failsWith("scannedPdf"),
    );
  });

  it("says how many pages have none", async () => {
    const { warnings } = await read({ pages: [text, [], text, []] });
    assert.deepEqual(warnings, [{ code: "pagesWithoutText", pages: 2 }]);
  });
});

describe("a PDF with a password", () => {
  const locked = makePdf({
    pages: [justified(sentence(20), { ...BODY, y: 500 })],
    password: "sésame".normalize("NFD").replace(/\W/g, ""),
  });

  it("asks for it, refuses a wrong one and opens with the right one", async () => {
    await assert.rejects(open(locked), failsWith("passwordNeeded"));
    await assert.rejects(
      open(locked, { password: "" }),
      failsWith("passwordNeeded"),
    );
    await assert.rejects(
      open(locked, { password: "ouvre-toi" }),
      failsWith("passwordWrong"),
    );
    const { blocks } = await open(locked, { password: "sesame" });
    assert.deepEqual(outline({ blocks }), [sentence(20)]);
  });
});

describe("the characters of a PDF", () => {
  it("are whole, whatever the file says", async () => {
    const document = await read({
      // pdf.js cannot read this title: the name of the file is better.
      info: { Title: "Un \ud83dtitre", Author: "Zoé 😀" },
      language: "fr-FR",
      pages: [
        [
          { x: 40, y: 500, text: "Un\ud83d mot 😀 et\ude00 di\ufb03cile." },
          { x: 40, y: 440, text: "Fin\u0001." },
        ],
        [{ x: 40, y: 500, text: "Une autre page de texte." }],
      ],
      outline: [
        { title: `Un ${"😀".repeat(200)}`, page: 1 },
        { title: "Deux", page: 2 },
        { title: "\ude00Trois", page: 2 },
      ],
    });
    assert.equal(document.title, "essai");
    assert.equal(document.author, "Zoé 😀");
    // pdf.js makes another letter of a half one; "open" checks they are whole.
    assert.match(outline(document)[0] ?? "", /^Un.* mot 😀 et.* difficile\.$/u);
    assert.deepEqual(document.chapters.slice(1), [{ title: "Deux", block: 2 }]);
  });

  it("are those of Arabic in their order", async () => {
    const { blocks, language } = await read({
      width: 420,
      pages: [
        [
          "كان الوقت متأخرا عندما عاد إلى البيت",
          "ولم يكن هناك أي ضوء في النوافذ.",
        ].map((text, at) => ({
          // As it is drawn: from the last letter to the first.
          text: Array.from(text).reverse().join(""),
          x: 380 - text.length * 5,
          y: 500 - at * 12,
        })),
      ],
    });
    assert.deepEqual(outline({ blocks }), [
      "كان الوقت متأخرا عندما عاد إلى البيت ولم يكن هناك أي ضوء في النوافذ.",
    ]);
    assert.equal(language, "ar");
  });
});

/** An engine whose worker says nothing more about some pages. */
function silentAbout(pages: readonly number[]): TestPdfEngine {
  const silent: TestPdfEngine = Object.assign(Object.create(engine), {
    started: 0,
    stopped: 0,
    startWorker() {
      const port = engine.startWorker();
      const post = port.postMessage.bind(port) as (...all: unknown[]) => void;
      const stop = port.terminate.bind(port);
      silent.started += 1;
      return Object.assign(port, {
        postMessage(message: Asked, ...rest: unknown[]) {
          const page = (message.data?.pageIndex ?? -1) + 1;
          if (message.action === "GetTextContent" && pages.includes(page))
            return;
          post(message, ...rest);
        },
        terminate() {
          silent.stopped += 1;
          stop();
        },
      });
    },
  });
  return silent;
}

type Asked = { action?: string; data?: { pageIndex?: number } };

describe("a PDF that does not answer", () => {
  const pages = Array.from({ length: 9 }, (_, at) =>
    justified(sentence(30, at), { ...BODY, y: 500 }),
  );

  it("goes on after a page that never comes, with a new worker", async () => {
    const silent = silentAbout([3]);
    const { blocks, warnings } = await read(
      { pages },
      { engine: silent, pageTimeoutMs: 150 },
    );
    assert.equal(silent.started, 2);
    assert.deepEqual(warnings, [{ code: "partsSkipped", count: 1 }]);
    assert.deepEqual(
      outline({ blocks }),
      pages.flatMap((_, at) => (at === 2 ? [] : [sentence(30, at)])),
    );
  });

  it("is damaged when too many pages never come", async () => {
    const silent = silentAbout([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    await assert.rejects(
      read({ pages }, { engine: silent, pageTimeoutMs: 40 }),
      failsWith("damaged"),
    );
    assert.equal(silent.started, 6);
  });

  it("can be cancelled while it is silent", async () => {
    const controller = new AbortController();
    const started = performance.now();
    const reading = read(
      { pages },
      {
        engine: silentAbout([2]),
        pageTimeoutMs: 60_000,
        signal: controller.signal,
        onProgress: ({ done }) => {
          if (done === 1) setTimeout(() => controller.abort(), 20);
        },
      },
    );
    await assert.rejects(reading, failsWith("cancelled"));
    assert.ok(performance.now() - started < 5_000);
  });
});

describe("a PDF that cannot be opened", () => {
  const good = makePdf({
    pages: [justified(sentence(20), { ...BODY, y: 500 })],
  });
  const cases: [string, Uint8Array, ImportErrorCode][] = [
    ["only has the first line of one", good.subarray(0, 9), "damaged"],
    [
      "is noise after its first line",
      new Uint8Array([
        ...good.subarray(0, 9),
        ...Array.from({ length: 20_000 }, (_, at) => (at * at * 7) % 251),
      ]),
      "damaged",
    ],
  ];
  for (const [name, bytes, code] of cases)
    it(`${name}: "${code}"`, async () => {
      await assert.rejects(open(bytes), failsWith(code));
    });

  it("is found again when only its table of objects is wrong", async () => {
    const broken = Buffer.from(good)
      .toString("latin1")
      .replace(/startxref\n\d+/, "startxref\n7");
    const { blocks } = await open(
      new Uint8Array(Buffer.from(broken, "latin1")),
    );
    assert.deepEqual(outline({ blocks }), [sentence(20)]);
  });

  it("says when the web engine is too old for it", async () => {
    const failing: TestPdfEngine = Object.assign(Object.create(engine), {
      started: 0,
      stopped: 0,
      startWorker() {
        throw new Error("no module workers");
      },
    });
    await assert.rejects(
      open(good, { engine: failing }),
      failsWith("pdfUnavailable"),
    );
  });
});

describe("a book of 500 pages", () => {
  it("is read in order, with progress, and leaves the page time", async () => {
    const chapters = 25;
    const pagesInChapter = 20;
    const pages: PdfText[][] = [];
    for (let page = 0; page < chapters * pagesInChapter; page += 1) {
      const chapter = Math.floor(page / pagesInChapter) + 1;
      const opening = page % pagesInChapter === 0;
      pages.push([
        { x: 160, y: 575, text: "LE VIEUX MARIN", size: 8 },
        ...(opening
          ? [{ x: 40, y: 530, text: `Chapitre ${chapter}`, size: 18 }]
          : []),
        ...[0, 1, 2].flatMap((at) =>
          justified(`${page + 1}-${at} ${sentence(70, page + at)}`, {
            ...BODY,
            y: (opening ? 490 : 540) - at * 150,
            indent: 15,
          }),
        ),
        { x: 195, y: 25, text: String(page + 1), size: 8 },
      ]);
    }
    const bytes = makePdf({ pages });
    const seen: number[] = [];
    let cleaning = 0;
    const started = performance.now();
    const {
      blocks,
      chapters: found,
      warnings,
    } = await open(bytes, {
      onProgress: ({ stage, done, total }) => {
        if (stage === "cleaning") cleaning += 1;
        else if (total > 1) seen.push(done);
      },
    });
    const took = performance.now() - started;
    assert.deepEqual(
      seen,
      pages.map((_, at) => at),
    );
    assert.equal(cleaning, 1);
    assert.equal(blocks.length, chapters + pages.length * 3);
    assert.equal(found.length, chapters);
    assert.deepEqual(warnings, []);
    const numbers = blocks.flatMap(
      ({ text }) => /^(\d+-\d) /.exec(text)?.[1] ?? [],
    );
    assert.deepEqual(
      numbers,
      pages.flatMap((_, page) => [0, 1, 2].map((at) => `${page + 1}-${at}`)),
    );
    // A few seconds here; the limit is only there to catch a runaway.
    assert.ok(took < 60_000, `${Math.round(took)} ms`);
  });
});
