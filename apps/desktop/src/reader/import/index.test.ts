import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  ACCEPTED_FILES,
  importFileWith,
  importPastedText,
  MAX_FILE_BYTES,
  type ImportOptions,
  type ImportPlatform,
} from "./index";
import { MAX_CHARACTERS } from "./limits";
import { assertCanBeKept, failsWith, outline } from "./testing/expectations";
import { makePdf } from "./testing/makePdf";
import { makeZip } from "./testing/makeZip";
import { nodePdfEngine } from "./testing/nodePdfEngine";
import { testParsers } from "./testing/parseMarkup";

const FRENCH =
  "Il était tard quand il revint à la maison, et il n’y avait aucune lumière aux fenêtres.";

/** Counts how often the PDF engine is asked for. */
function platform(more: Partial<ImportPlatform> = {}) {
  const calls = { pdf: 0 };
  const parts: ImportPlatform = {
    ...testParsers,
    loadPdfEngine: () => {
      calls.pdf += 1;
      return nodePdfEngine();
    },
    ...more,
  };
  return { parts, calls };
}

const fileOf = (content: string | Uint8Array, name: string) =>
  new File([content as BlobPart], name);

function open(
  file: File,
  options: Partial<ImportOptions> = {},
  parts = platform().parts,
) {
  return importFileWith(parts, file, {
    signal: new AbortController().signal,
    ...options,
  });
}

/** The container of Word 97, with the names of these parts in it. */
function oldOffice(...names: string[]): Uint8Array {
  return new Uint8Array(
    Buffer.concat([
      Buffer.from("d0cf11e0a1b11ae1", "hex"),
      Buffer.alloc(1_000),
      ...names.map((name) => Buffer.from(`${name}\0`, "utf16le")),
      Buffer.alloc(100),
    ]),
  );
}

const docx = makeZip({
  "[Content_Types].xml": "<Types/>",
  "word/document.xml": `<w:document><w:body><w:p><w:r><w:t>${FRENCH}</w:t></w:r></w:p></w:body></w:document>`,
});
const epub = makeZip({
  "META-INF/container.xml":
    '<container><rootfiles><rootfile full-path="b.opf"/></rootfiles></container>',
  "b.opf":
    '<package><metadata><dc:title>Un livre</dc:title></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>',
  "a.xhtml": `<html><body><p>${FRENCH}</p></body></html>`,
});
const pdf = makePdf({
  pages: [
    [{ x: 40, y: 500, text: "Une page de texte tout à fait ordinaire." }],
  ],
});

describe("opening a file", () => {
  it("knows its format by its content and not by its name", async () => {
    const cases: [Uint8Array | string, string, string][] = [
      [docx, "un.docx", "docx"],
      [docx, "un.txt", "docx"],
      [epub, "un.zip", "epub"],
      [pdf, "un", "pdf"],
      [Buffer.concat([Buffer.from("\r\n junk \n"), pdf]), "un.pdf", "pdf"],
      [FRENCH, "un.txt", "text"],
      [FRENCH, "UN.TXT", "text"],
      [FRENCH, "un", "text"],
      [`# Un\n\n${FRENCH}`, "un.markdown", "markdown"],
    ];
    for (const [content, name, format] of cases) {
      const document = await open(fileOf(content, name));
      assert.equal(document.format, format, name);
      assertCanBeKept(document);
    }
  });

  it("asks for the PDF engine for a PDF only", async () => {
    const { parts, calls } = platform();
    await open(fileOf(docx, "a.docx"), {}, parts);
    await open(fileOf(epub, "a.epub"), {}, parts);
    await open(fileOf(FRENCH, "a.txt"), {}, parts);
    assert.equal(calls.pdf, 0);
    await open(fileOf(pdf, "a.pdf"), {}, parts);
    assert.equal(calls.pdf, 1);
  });

  it("says why another kind of file cannot be opened", async () => {
    const sheet = makeZip({ "[Content_Types].xml": "", "xl/workbook.xml": "" });
    const cases = [
      [oldOffice("Root Entry", "WordDocument"), "vieux.doc", "legacyWord"],
      [oldOffice("Root Entry", "WordDocument"), "vieux.docx", "legacyWord"],
      ["{\\rtf1 un texte}", "vieux.doc", "legacyWord"],
      [oldOffice("Workbook"), "vieux.xls", "unsupported"],
      [oldOffice("EncryptedPackage"), "secret.docx", "protected"],
      [sheet, "tableau.xlsx", "unsupported"],
      [makeZip({ "a.txt": "a" }), "archive.zip", "unsupported"],
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47]), "photo.png", "unsupported"],
      [new Uint8Array(500), "photo.txt", "unsupported"],
      ["Bonjour", "faux.pdf", "damaged"],
      ["Bonjour", "faux.docx", "damaged"],
      [docx.subarray(0, 60), "coupé.docx", "damaged"],
      ["", "vide.txt", "empty"],
      ["\ufeff \n\t\n", "blanc.txt", "empty"],
      ["— * —\n\n***", "traits.txt", "empty"],
      ["```\ncode\n```", "code.md", "empty"],
    ] as const;
    for (const [content, name, code] of cases)
      await assert.rejects(open(fileOf(content, name)), failsWith(code), name);
  });

  it("offers in the file picker what it can open, and old Word files", () => {
    assert.equal(ACCEPTED_FILES, ".pdf,.epub,.docx,.txt,.md,.markdown,.doc");
  });

  it("refuses a file over 200 MiB without reading it", async () => {
    const file = fileOf("un", "grand.pdf");
    Object.defineProperty(file, "size", { value: MAX_FILE_BYTES + 1 });
    file.arrayBuffer = () => assert.fail("read");
    file.slice = () => assert.fail("read");
    await assert.rejects(open(file), failsWith("tooLarge"));
  });

  it("refuses more than 20,000,000 characters", async () => {
    const most = "a ".repeat(MAX_CHARACTERS / 2 + 1);
    await assert.rejects(open(fileOf(most, "a.txt")), failsWith("tooLarge"));
    await assert.rejects(open(fileOf(most, "a.md")), failsWith("tooLarge"));
  });

  it("never repeats words of the document in an error", async () => {
    const { parts } = platform({
      parseXml: (text) => {
        throw new Error(`Unexpected token in ${text}`);
      },
    });
    await assert.rejects(open(fileOf(docx, "a.docx"), {}, parts), (error) => {
      assert.ok(error instanceof Error);
      failsWith("damaged")(error);
      assert.doesNotMatch(
        [error.message, error.stack, String(error.cause)].join("\n"),
        /fenêtres/,
      );
      return true;
    });
  });
});

describe("cancelling", () => {
  it("before the start reads nothing", async () => {
    const file = fileOf(FRENCH, "a.txt");
    file.slice = () => assert.fail("read");
    await assert.rejects(
      open(file, { signal: AbortSignal.abort() }),
      failsWith("cancelled"),
    );
  });

  it("does not wait for a disk that does not answer", async () => {
    const controller = new AbortController();
    const file = fileOf(FRENCH, "a.txt");
    file.arrayBuffer = () => new Promise(() => undefined);
    const reading = open(file, { signal: controller.signal });
    setTimeout(() => controller.abort(), 10);
    await assert.rejects(reading, failsWith("cancelled"));
  });

  it("stops in the middle of a long text", async () => {
    const controller = new AbortController();
    const file = fileOf(`${FRENCH}\n\n`.repeat(100_000), "a.txt");
    const reading = open(file, { signal: controller.signal });
    setTimeout(() => controller.abort(), 60);
    await assert.rejects(reading, failsWith("cancelled"));
  });
});

describe("a long text", () => {
  it("leaves the page time to answer while it is read", async () => {
    const file = fileOf(`${FRENCH}\n\n`.repeat(100_000), "a.txt");
    let turns = 0;
    const beat = setInterval(() => (turns += 1), 1);
    const { blocks } = await open(file);
    clearInterval(beat);
    assert.equal(blocks.length, 100_000);
    assert.ok(turns >= 5, `${turns} turns`);
  });
});

describe("the title of a file", () => {
  it("is the one it carries, else its name", async () => {
    assert.equal((await open(fileOf(epub, "x.epub"))).title, "Un livre");
    assert.equal(
      (await open(fileOf(FRENCH, "les_ombres-de-la.ville.txt"))).title,
      "les ombres-de-la.ville",
    );
  });

  it("is never empty or cut in the middle of a character", async () => {
    const nameless = await open(fileOf(FRENCH, ".txt"));
    assert.equal(
      nameless.title,
      "Il était tard quand il revint à la maison, et il n’y avait",
    );
    for (const name of [
      `a${"😀".repeat(300)}.txt`,
      "\ud83d.txt",
      "\u202e\u0007.txt",
      "___.txt",
    ])
      assertCanBeKept(await open(fileOf(FRENCH, name)));
  });
});

describe("a pasted text", () => {
  it("has its first line for title, cut at a word", () => {
    const document = importPastedText(`\n\n${FRENCH}\n\nLa suite.`, "");
    assert.equal(
      document.title,
      "Il était tard quand il revint à la maison, et il n’y avait",
    );
    assert.equal(document.format, "paste");
    assert.equal(document.language, "fr");
    assert.deepEqual(outline(document), [FRENCH, "La suite."]);
    assert.deepEqual(document.chapters, []);
    assert.deepEqual(document.warnings, []);
    assert.equal(importPastedText("Court.", "").title, "Court.");
  });

  it("has the title it is given, on one line", () => {
    assert.equal(importPastedText(FRENCH, " Mon\n texte ").title, "Mon texte");
    assert.equal(importPastedText("Un texte.", "\u00ad \n").title, "Un texte.");
    assertCanBeKept(importPastedText(FRENCH, `a${"😀".repeat(400)}`));
  });

  it("takes a title that the page can show from any first line", () => {
    for (const text of [
      `— ${"a".repeat(300)}`,
      `${"😀".repeat(200)} fin`,
      "***\n\nEnfin un mot",
    ]) {
      const document = importPastedText(text, "");
      assertCanBeKept(document);
      assert.ok(document.title.length <= 60);
    }
    assert.equal(
      importPastedText("***\n\nEnfin un mot", "").title,
      "Enfin un mot",
    );
  });

  it("has chapters when it names them", () => {
    const { chapters } = importPastedText(
      `Chapitre 1\n\n${FRENCH}\n\nChapitre 2\n\n${FRENCH}`,
      "",
    );
    assert.deepEqual(chapters, [
      { title: "Chapitre 1", block: 0 },
      { title: "Chapitre 2", block: 2 },
    ]);
  });

  it("is refused when it is empty or too long", () => {
    assert.throws(() => importPastedText(" \n\u200b", ""), failsWith("empty"));
    assert.throws(
      () => importPastedText("a".repeat(MAX_CHARACTERS + 1), ""),
      failsWith("tooLarge"),
    );
  });
});

describe("any text at all", () => {
  // Always the same numbers, so that a failure can be found again.
  let seed = 20_261_226;
  const random = (below: number) => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor((seed / 2_147_483_648) * below);
  };
  const PIECES = [
    "\ud83d",
    "\ude00",
    "😀",
    "e\u0301",
    "\u00ad",
    "\u0000",
    "\u200d",
    "\ufb03",
    "\n",
    "\n\n",
    "\r",
    "\f",
    "    ",
    "- ",
    "— ",
    "-\n",
    "# ",
    "**",
    "`",
    "&#xD83D;",
    "&#xDE00;",
    "\\",
    "|",
    "[^1]",
    "Chapitre 1\n\n",
    "maison",
    "Il pleut. ",
    "مرحبا ",
    "漢字",
  ];
  const noise = (length: number) =>
    Array.from({ length }, () => PIECES[random(PIECES.length)]).join("");

  it("gives a document that can be kept, or says that it is empty", async () => {
    let kept = 0;
    for (let time = 0; time < 1_500; time += 1) {
      const text = noise(1 + random(120));
      const name = `${noise(random(8)).replace(/[\\/|]/g, "")}.${["txt", "md"][time % 2]}`;
      const wide = new Uint8Array(Buffer.from(`\ufeff${text}`, "utf16le"));
      const attempts = [
        () => importPastedText(text, noise(random(5))),
        () => open(fileOf(wide, name)),
      ];
      for (const attempt of attempts)
        try {
          assertCanBeKept(await attempt());
          kept += 1;
        } catch (error) {
          const { code } = error as { code?: string };
          if (code !== "empty" && code !== "unsupported") throw error;
        }
    }
    assert.ok(kept > 2_000, `${kept} kept`);
  });
});
