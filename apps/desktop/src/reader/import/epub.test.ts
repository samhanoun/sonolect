import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { readEpub } from "./epub";
import type { MarkupElement } from "./markup";
import type { ImportProgress } from "./steps";
import { failsWith, outline } from "./testing/expectations";
import { makeZip, type ZipPart } from "./testing/makeZip";
import { testParsers } from "./testing/parseMarkup";
import { ZipFile } from "./zip";

const never = new AbortController().signal;

const CONTAINER =
  '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>';

type Book = {
  /** File names in "OEBPS/", in reading order. */
  chapters: Record<string, string>;
  /** Other items of the manifest. */
  items?: string;
  spine?: string;
  spineAttributes?: string;
  metadata?: string;
  files?: Record<string, string | Uint8Array | ZipPart>;
};

const page = (body: string) =>
  `<?xml version="1.0" encoding="utf-8"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>À ne pas lire</title><style>p { color: red }</style></head><body>${body}</body></html>`;

function epub(book: Book) {
  const names = Object.keys(book.chapters);
  const items = names.map(
    (name, at) =>
      `<item id="c${at}" href="${encodeURI(name)}" media-type="application/xhtml+xml"/>`,
  );
  const spine =
    book.spine ?? names.map((_, at) => `<itemref idref="c${at}"/>`).join("");
  return new ZipFile(
    makeZip({
      mimetype: { content: "application/epub+zip", stored: true },
      "META-INF/container.xml": CONTAINER,
      "OEBPS/content.opf": `<package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">${book.metadata ?? "<dc:title>Le Livre</dc:title>"}</metadata><manifest>${items.join("")}${book.items ?? ""}</manifest><spine ${book.spineAttributes ?? ""}>${spine}</spine></package>`,
      ...Object.fromEntries(
        names.map((name) => [`OEBPS/${name}`, book.chapters[name] ?? ""]),
      ),
      ...book.files,
    }),
  );
}

const NAV_ITEM =
  '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>';
const read = (
  book: Book,
  onProgress: (at: ImportProgress) => void = () => undefined,
) => readEpub(epub(book), testParsers, never, onProgress);

describe("the text of an EPUB", () => {
  it("follows the spine, not the archive or the names", async () => {
    const steps: ImportProgress[] = [];
    const found = await read(
      {
        chapters: {
          "z.xhtml": page("<p>Un.</p>"),
          "a.xhtml": page("<p>Deux.</p>"),
          "perdu.xhtml": page("<p>Jamais dans le livre.</p>"),
        },
        spine: '<itemref idref="c0"/><itemref idref="c1"/>',
        metadata:
          "<dc:title>L’Île</dc:title><dc:creator>Zoé</dc:creator><dc:creator>Max</dc:creator><dc:language>fr</dc:language>",
      },
      (step) => steps.push(step),
    );
    assert.deepEqual(outline(found), ["Un.", "Deux."]);
    assert.deepEqual(
      [found.title, found.author, found.language],
      ["L’Île", "Zoé, Max", "fr"],
    );
    assert.deepEqual(steps, [
      { stage: "reading", done: 0, total: 2 },
      { stage: "reading", done: 1, total: 2 },
    ]);
  });

  it("has a block for each paragraph on the page", async () => {
    const found = await read({
      chapters: {
        "un.xhtml": page(
          `<section><h1>Chapitre <em>1</em><br/>La mer</h1>
          <p>Il était
             <b>une</b> fois<br/>un roi.</p>
          <blockquote>Une <i>citation</i></blockquote>
          <ul><li>Un</li><li><p>Deux</p></li></ul>
          <table><tr><td>Nom</td><td>Âge</td></tr></table>
          <pre>  vers un
  vers deux</pre>
          <div>Sans balise<p>puis avec</p>et après</div>
          <script>alert(1)</script><svg><text>dessin</text></svg>
          <p hidden="hidden">caché</p><img src="x.png" alt="photo"/></section>`,
        ),
      },
    });
    assert.deepEqual(outline(found), [
      "# Chapitre 1 La mer",
      "Il était une fois\nun roi.",
      "Une citation",
      "Un",
      "Deux",
      "Nom",
      "Âge",
      "vers un\nvers deux",
      "Sans balise",
      "puis avec",
      "et après",
    ]);
  });

  it("puts the notes apart and drops the numbers that call them", async () => {
    const found = await read({
      chapters: {
        "un.xhtml": page(
          `<p>Un mot<sup><a href="#n1">1</a></sup> et<a epub:type="noteref" href="#n2">2</a>, voir le chapitre <a href="deux.xhtml#a">3</a> et 10<sup>3</sup>.<a href="#n3">[4]</a></p>
          <aside epub:type="footnote" id="n1"><p>Une note.</p></aside>
          <div role="doc-endnotes"><p>À la fin.</p></div><span epub:type="pagebreak" id="p2">12</span><p>La suite.</p>`,
        ),
        "notes.xhtml": page("<p>Un fichier à part.</p>"),
      },
      spine: '<itemref idref="c0"/><itemref idref="c1" linear="no"/>',
    });
    assert.deepEqual(outline(found), [
      "Un mot et, voir le chapitre 3 et 103.",
      "^ Une note.",
      "^ À la fin.",
      "La suite.",
      "^ Un fichier à part.",
    ]);
  });

  it("can be one file for a whole novel", async () => {
    const text = "Il marcha longtemps dans la neige, sans un mot. ".repeat(4);
    const times = Math.ceil(6_000_000 / text.length);
    const { blocks } = await read({
      chapters: {
        "un.xhtml": page(`<p class="texte">${text}</p>`.repeat(times)),
      },
    });
    assert.equal(blocks.length, times);
  });
});

describe("the chapters of an EPUB", () => {
  const chapters = {
    "Texte/un.xhtml": page("<p>CHAPITRE 1</p><p>Il pleut.</p>"),
    "Texte/deux é.xhtml": page(
      '<p>Entre deux.</p><p id="ici">Chapitre 2</p><p>Il neige.</p>',
    ),
  };

  it("come from the navigation of EPUB 3", async () => {
    const found = await read({
      chapters,
      items: NAV_ITEM,
      spine: '<itemref idref="nav"/><itemref idref="c0"/><itemref idref="c1"/>',
      files: {
        "OEBPS/nav.xhtml": page(
          `<nav epub:type="landmarks"><ol><li><a href="Texte/un.xhtml">Couverture</a></li></ol></nav>
          <nav epub:type="toc"><h1>Table</h1><ol>
            <li><span>Première partie</span><ol>
              <li><a href="Texte/un.xhtml">Chapitre 1</a></li>
              <li><a href="Texte/deux%20%C3%A9.xhtml#ici">Chapitre <b>2</b></a></li>
            </ol></li>
            <li><a href="absent.xhtml">Absent</a></li></ol></nav>`,
        ),
      },
    });
    assert.deepEqual(found.chapters, [
      { title: "Chapitre 1", block: 0 },
      { title: "Chapitre 2", block: 3 },
    ]);
    // Neither the table itself nor its title is read aloud.
    assert.deepEqual(outline(found), [
      "# CHAPITRE 1",
      "Il pleut.",
      "Entre deux.",
      "# Chapitre 2",
      "Il neige.",
    ]);
  });

  it("come from the table of EPUB 2, also when the new one is empty", async () => {
    const ncx =
      '<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap><navPoint><navLabel><text>Un</text></navLabel><content src="Texte/un.xhtml"/><navPoint><navLabel><text>Deux</text></navLabel><content src="Texte/deux%20%C3%A9.xhtml#nulle-part"/></navPoint></navPoint></navMap></ncx>';
    const NCX_ITEM =
      '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>';
    for (const items of [NCX_ITEM, NCX_ITEM + NAV_ITEM]) {
      const found = await read({
        chapters,
        items,
        spineAttributes: 'toc="ncx"',
        files: {
          "OEBPS/toc.ncx": ncx,
          "OEBPS/nav.xhtml": page('<nav epub:type="toc"><ol></ol></nav>'),
        },
      });
      assert.deepEqual(found.chapters, [
        { title: "Un", block: 0 },
        // The place does not exist: the start of its file does.
        { title: "Deux", block: 2 },
      ]);
    }
  });

  it("come from the headings when the book has no table", async () => {
    const found = await read({
      chapters: {
        "un.xhtml": page("<h1>Un</h1><p>Texte.</p>"),
        "deux.xhtml": page("<h1>Deux</h1><p>Texte.</p>"),
      },
    });
    assert.deepEqual(found.chapters, [
      { title: "Un", block: 0 },
      { title: "Deux", block: 2 },
    ]);
  });
});

describe("a protected EPUB", () => {
  const encryption = (algorithm: string, uri: string) =>
    `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="${algorithm}"/><enc:CipherData><enc:CipherReference URI="${uri}"/></enc:CipherData></enc:EncryptedData></encryption>`;
  const chapters = { "un.xhtml": page("<p>Texte.</p>") };

  it("is refused when its text is locked", async () => {
    await assert.rejects(
      read({
        chapters,
        files: {
          "META-INF/encryption.xml": encryption(
            "http://www.w3.org/2001/04/xmlenc#aes128-cbc",
            "OEBPS/un.xhtml",
          ),
        },
      }),
      failsWith("protected"),
    );
  });

  it("is opened when only its fonts are hidden", async () => {
    const found = await read({
      chapters,
      files: {
        "META-INF/encryption.xml": encryption(
          "http://www.idpf.org/2008/embedding",
          "OEBPS/font.otf",
        ),
      },
    });
    assert.deepEqual(outline(found), ["Texte."]);
  });
});

describe("an EPUB that is not as expected", () => {
  it("is refused unread when a chapter would freeze the window", async () => {
    const chapters = { "un.xhtml": page("<p/>".repeat(2_100_000)) };
    const parsers = {
      parseXml: (text: string) =>
        text.includes("<body>")
          ? assert.fail("The chapter was parsed.")
          : testParsers.parseXml(text),
      parseHtml: () => assert.fail("The chapter was parsed."),
    };
    await assert.rejects(
      readEpub(epub({ chapters }), parsers, never, () => undefined),
      failsWith("tooLarge"),
    );
  });

  it("declares entities and attributes that no parser is told of", async () => {
    const declared = `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "x.dtd" [
      <!ATTLIST p a CDATA "x">
      <!ENTITY oe "\u0153"> <!ENTITY eacute "&#xE9;"> <!ENTITY et "&#38;">
      <!ENTITY many "&oe;&oe;"> <!ENTITY long "xxxx"> <!ENTITY not "&#9999999;">
    ]>`;
    const seen: string[] = [];
    const found = await readEpub(
      epub({
        chapters: {
          "un.xhtml": page(
            "<h1>Un</h1><p>Ma s&oe;ur &et; l&eacute;o.</p>",
          ).replace("<!DOCTYPE html>", declared),
        },
      }),
      {
        parseXml: (text) => {
          seen.push(text);
          return testParsers.parseXml(text);
        },
        parseHtml: () => assert.fail("The chapter was read as HTML."),
      },
      never,
      () => undefined,
    );
    assert.doesNotMatch(seen.join(), /ATTLIST|ENTITY|\]\s*>/);
    // Neither the end of the declaration nor the title of the file is read.
    assert.deepEqual(outline(found), ["# Un", "Ma s\u0153ur & l\u00e9o."]);
  });

  it("finds its chapters at anchors on bold words, and leaves notes out", async () => {
    const found = await read({
      chapters: {
        "un.xhtml":
          '<html><body><p><b id="a">Le départ</b></p><p>Le roi<small epub:type="noteref"><a href="#n1">1</a></small> parla.<br></p><p><b id="b">La route</b></p><p>Texte <i epub:type="pagebreak">12</i>deux.</p></body></html>',
      },
      items:
        '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>',
      spineAttributes: 'toc="ncx"',
      files: {
        "OEBPS/toc.ncx": `<ncx><navMap>${["a", "b"]
          .map(
            (id) =>
              `<navPoint><navLabel><text>${id === "a" ? "Le départ" : "La route"}</text></navLabel><content src="un.xhtml#${id}"/></navPoint>`,
          )
          .join("")}</navMap></ncx>`,
      },
    });
    assert.deepEqual(outline(found), [
      "# Le départ",
      "Le roi parla.",
      "# La route",
      "Texte deux.",
    ]);
    assert.deepEqual(found.chapters, [
      { title: "Le départ", block: 0 },
      { title: "La route", block: 2 },
    ]);
  });

  it("is written in capitals, well-formed or not", async () => {
    const text =
      '<HTML><HEAD><TITLE>Mon livre</TITLE><STYLE TYPE="text/css">P { margin: 0 }</STYLE></HEAD><BODY><H1>Un</H1><P>Il pleuvait.</P><P>Il sortit.</P></BODY></HTML>';
    for (const chapter of [text, text.replace("sortit.</P>", "sortit.")]) {
      const found = await read({ chapters: { "un.xhtml": chapter } });
      assert.deepEqual(outline(found), ["# Un", "Il pleuvait.", "Il sortit."]);
    }
  });

  it("has a comment with brackets before its declarations", async () => {
    const found = await read({
      chapters: {
        "un.xhtml": page("<p>A&nbsp;B</p>").replace(
          "<!DOCTYPE html>",
          `<!-- made by [Tool] ${"x".repeat(3_000)} -->\n<!DOCTYPE html [<!ENTITY nbsp "&#160;">]>`,
        ),
      },
    });
    assert.deepEqual(outline(found), ["A B"]);
  });

  it("asks a tag with thousands of attributes for few of them", async () => {
    let asked = 0;
    const attributes = new Proxy(
      Array.from({ length: 20_000 }, (_, at) => ({
        name: `a${at}`,
        localName: `a${at}`,
        value: "",
      })),
      {
        get(list, at) {
          if (/^\d+$/.test(String(at))) asked += 1;
          return Reflect.get(list, at) as unknown;
        },
      },
    );
    const found = await readEpub(
      epub({ chapters: { "un.xhtml": page("Texte.") } }),
      {
        ...testParsers,
        parseXml: (text) => {
          const root = testParsers.parseXml(text);
          return root && text.includes("<body>")
            ? ({ ...root, attributes } as MarkupElement)
            : root;
        },
      },
      never,
      () => undefined,
    );
    assert.deepEqual(outline(found), ["Texte."]);
    assert.ok(asked > 0 && asked < 1_000, `${asked} were asked for`);
  });

  it("is refused unread when it hides its attributes", async () => {
    const parsers = {
      parseXml: (text: string) =>
        text.includes("<body>") ? null : testParsers.parseXml(text),
      parseHtml: () => assert.fail("The chapter was parsed."),
    };
    const chapters = {
      "un.xhtml": page("<p id role type hidden href>".repeat(900_000)),
    };
    await assert.rejects(
      readEpub(epub({ chapters }), parsers, never, () => undefined),
      failsWith("tooLarge"),
    );
  });

  it("does not open what is bold again in every paragraph", async () => {
    let html = "";
    const found = await readEpub(
      epub({
        chapters: {
          "un.xhtml":
            "<html><body><p>Un <b id=1>m<I>o</I>t<br>et<body2/><<b>b id=2>la suite<p>Fin</body></html>",
        },
      }),
      {
        ...testParsers,
        parseHtml: (text) => {
          html = text;
          return testParsers.parseHtml(text);
        },
      },
      never,
      () => undefined,
    );
    assert.doesNotMatch(html, /<\/?[bi][\s/>]/i);
    // The words stay whole, and what only starts the same is left alone.
    assert.match(html, /<p>Un <span id="1">mot<br>et<body2><\/body2>/);
    assert.equal(found.blocks.at(-1)?.text, "Fin");
  });

  it("has chapters that are not quite XML", async () => {
    const found = await read({
      chapters: {
        "un.xhtml":
          "<html><head><title/></head><body><p>L&eacute;ger &nbsp;mal<br>form&#233; & lu<p>Suite</body></html>",
      },
    });
    assert.equal(found.blocks.length, 2);
    assert.match(found.blocks[0]?.text ?? "", /mal\nformé & lu$/);
    assert.equal(found.blocks[1]?.text, "Suite");
  });

  it("has chapters in an old encoding", async () => {
    const source =
      '<?xml version="1.0" encoding="ISO-8859-1"?><html><body><p>D\xe9j\xe0</p></body></html>';
    const found = await read({
      chapters: { "un.xhtml": "" },
      files: {
        "OEBPS/un.xhtml": new Uint8Array(Buffer.from(source, "latin1")),
      },
    });
    assert.deepEqual(outline(found), ["Déjà"]);
  });

  it("is read without the chapters that are missing, and says so", async () => {
    const found = await read({
      chapters: { "un.xhtml": page("<p>Un.</p>") },
      items:
        '<item id="x" href="absent.xhtml" media-type="application/xhtml+xml"/>',
      spine: '<itemref idref="c0"/><itemref idref="x"/>',
    });
    assert.deepEqual(outline(found), ["Un."]);
    assert.deepEqual(found.warnings, [{ code: "partsSkipped", count: 1 }]);
  });

  it("is damaged without its package or without any chapter", async () => {
    await assert.rejects(
      readEpub(
        new ZipFile(makeZip({ "META-INF/container.xml": CONTAINER })),
        testParsers,
        never,
        () => undefined,
      ),
      failsWith("damaged"),
    );
    await assert.rejects(
      read({
        chapters: {},
        items:
          '<item id="x" href="absent.xhtml" media-type="application/xhtml+xml"/>',
        spine: '<itemref idref="x"/>',
      }),
      failsWith("damaged"),
    );
  });

  it("cannot reach outside its own archive", async () => {
    const found = await read({
      chapters: { "un.xhtml": page("<p>Un.</p>") },
      items:
        '<item id="x" href="../../../../un.xhtml" media-type="application/xhtml+xml"/>',
      spine: '<itemref idref="c0"/><itemref idref="x"/>',
      files: { "un.xhtml": page("<p>À la racine.</p>") },
    });
    assert.deepEqual(outline(found), ["Un.", "À la racine."]);
  });

  it("reads a file once, however often its order names it", async () => {
    const found = await read({
      chapters: {
        "un.xhtml": page("<p>Un.</p>"),
        "deux.xhtml": page("<p>Deux.</p>"),
      },
      spine:
        '<itemref idref="c0"/>'.repeat(50_000) +
        '<itemref idref="c1"/><itemref idref="c0"/>',
    });
    assert.deepEqual(outline(found), ["Un.", "Deux."]);
  });

  it("has thousands of tables of contents, of which few are read", async () => {
    const tables = Array.from({ length: 3_000 }, (_, at) => `nav${at}.xhtml`);
    const contents = page(
      '<nav epub:type="toc"><ol><li><a href="un.xhtml">Le début</a></li></ol></nav>',
    );
    let read = 0;
    const found = await readEpub(
      epub({
        chapters: { "un.xhtml": page("<p>Un.</p>") },
        items: tables
          .map(
            (name, at) =>
              `<item id="n${at}" href="${name}" media-type="application/xhtml+xml" properties="nav"/>`,
          )
          .join(""),
        files: Object.fromEntries(
          tables.map((name) => [`OEBPS/${name}`, contents]),
        ),
      }),
      {
        ...testParsers,
        parseXml: (text) => {
          if (text.includes("<nav ")) read += 1;
          return testParsers.parseXml(text);
        },
      },
      never,
      () => undefined,
    );
    assert.deepEqual(found.chapters, [{ title: "Le début", block: 0 }]);
    assert.ok(read <= 4, `${read} were read`);
  });

  it("has links inside links without end", async () => {
    const depth = 2_000;
    const found = await read({
      chapters: {
        "un.xhtml": page(
          `<p>${'<a href="#n">'.repeat(depth)}Un mot.${"</a>".repeat(depth)} <a href="#n">[1]</a></p>`,
        ),
      },
    });
    assert.deepEqual(outline(found), ["Un mot."]);
  });
});
