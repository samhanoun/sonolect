import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { readDocx } from "./docx";
import { assertCanBeKept, failsWith, outline } from "./testing/expectations";
import { makeZip } from "./testing/makeZip";
import { testParsers } from "./testing/parseMarkup";
import { ZipFile } from "./zip";

const never = new AbortController().signal;
const NAMES =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

type Parts = {
  body: string;
  styles?: string;
  footnotes?: string;
  endnotes?: string;
  core?: string;
  others?: Record<string, string>;
};

function docx({ body, styles, footnotes, endnotes, core, others }: Parts) {
  const xml = (name: string, content: string) =>
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:${name} ${NAMES}>${content}</w:${name}>`;
  return new ZipFile(
    makeZip({
      "[Content_Types].xml": "<Types/>",
      "word/document.xml": xml("document", `<w:body>${body}</w:body>`),
      ...(styles ? { "word/styles.xml": xml("styles", styles) } : {}),
      ...(footnotes
        ? { "word/footnotes.xml": xml("footnotes", footnotes) }
        : {}),
      ...(endnotes ? { "word/endnotes.xml": xml("endnotes", endnotes) } : {}),
      ...(core
        ? {
            "docProps/core.xml": `<cp:coreProperties xmlns:cp="cp" xmlns:dc="dc">${core}</cp:coreProperties>`,
          }
        : {}),
      ...others,
    }),
  );
}

const read = (parts: Parts) => readDocx(docx(parts), testParsers, never);
const run = (text: string, properties = "") =>
  `<w:r>${properties ? `<w:rPr>${properties}</w:rPr>` : ""}<w:t xml:space="preserve">${text}</w:t></w:r>`;
const p = (content: string, style = "") =>
  `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}${content}</w:p>`;
const style = (id: string, name: string, more = "") =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/>${more}</w:style>`;

describe("the text of a Word document", () => {
  it("joins the runs of a paragraph, with tabs and line breaks", async () => {
    const { blocks } = await read({
      body: [
        p(run("Il é") + run("tait ") + run("une fois", "<w:b/>") + run(".")),
        p(
          run("Un") +
            "<w:r><w:tab/></w:r>" +
            run("deux") +
            "<w:r><w:br/></w:r>" +
            run("trois"),
        ),
        p(
          run("a") +
            '<w:r><w:br w:type="textWrapping"/></w:r>' +
            run("b") +
            '<w:r><w:br w:type="page"/></w:r>' +
            run("c"),
        ),
        p(run("peut") + "<w:r><w:noBreakHyphen/></w:r>" + run("être")),
        p(""),
      ].join(""),
    });
    assert.deepEqual(outline({ blocks }), [
      "Il était une fois.",
      "Un deux\ntrois",
      "a\nb c",
      "peut-être",
    ]);
  });

  it("leaves out what Word does not show", async () => {
    const { blocks } = await read({
      body: [
        p(
          run("Avant ") +
            `<w:del>${run("effacé ")}<w:r><w:delText>parti</w:delText></w:r></w:del><w:ins>${run("ajouté ")}</w:ins>` +
            run("après"),
        ),
        p(`<w:moveFrom>${run("ici")}</w:moveFrom>`),
        p(
          run("vu") +
            run(" caché", "<w:vanish/>") +
            run(" revu", '<w:vanish w:val="0"/>'),
        ),
        p(
          '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> PAGE </w:instrText></w:r>' +
            run("Voir page 3"),
        ),
        p(
          "<w:r><w:drawing><wp:posOffset>12345</wp:posOffset></w:drawing></w:r>" +
            run("Une image"),
        ),
        "<w:sectPr><w:pgSz w:w='11906'/></w:sectPr>",
      ].join(""),
    });
    assert.deepEqual(outline({ blocks }), [
      "Avant ajouté après",
      "vu revu",
      "Voir page 3",
      "Une image",
    ]);
  });

  it("reads tables, links and text boxes once each", async () => {
    const box = `<w:txbxContent>${p(run("Dans le cadre"))}</w:txbxContent>`;
    const { blocks } = await read({
      body: [
        `<w:tbl><w:tr><w:tc>${p(run("Nom"))}</w:tc><w:tc>${p(run("Âge"))}</w:tc></w:tr></w:tbl>`,
        p(`<w:hyperlink r:id="r1">${run("Un lien")}</w:hyperlink>`),
        p(
          `<w:r><mc:AlternateContent><mc:Choice><w:drawing>${box}</w:drawing></mc:Choice><mc:Fallback><w:pict>${box}</w:pict></mc:Fallback></mc:AlternateContent></w:r>` +
            run("Autour du cadre"),
        ),
        `<w:sdt><w:sdtContent>${p(run("Un champ"))}</w:sdtContent></w:sdt>`,
      ].join(""),
    });
    assert.deepEqual(outline({ blocks }), [
      "Nom",
      "Âge",
      "Un lien",
      "Dans le cadre",
      "Autour du cadre",
      "Un champ",
    ]);
  });
});

describe("the headings of a Word document", () => {
  it("come from styles, in English, in French and based on others", async () => {
    const { blocks, chapters, title, language } = await read({
      styles: [
        '<w:docDefaults><w:rPrDefault><w:rPr><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault></w:docDefaults>',
        style("Titre", "Title"),
        style("Titre1", "heading 1"),
        style("Mien", "Mon style", '<w:basedOn w:val="Titre2"/>'),
        style("Titre2", "heading 2"),
        style("Plan", "Plan", '<w:pPr><w:outlineLvl w:val="0"/></w:pPr>'),
        style("TM1", "toc 1"),
        style("Boucle", "Boucle", '<w:basedOn w:val="Boucle"/>'),
      ].join(""),
      body: [
        p(run("Le Grand Voyage"), "Titre"),
        p(run("Départ ........ 3"), "TM1"),
        p(run("Départ"), "Titre1"),
        p(run("Il pleut."), "Boucle"),
        p(run("La gare"), "Mien"),
        p(run("Il neige."), "Inconnu"),
        p(run("Arrivée"), "Plan"),
        `<w:p><w:pPr><w:outlineLvl w:val="1"/></w:pPr>${run("Le port")}</w:p>`,
      ].join(""),
    });
    assert.deepEqual(outline({ blocks }), [
      "# Le Grand Voyage",
      "# Départ",
      "Il pleut.",
      "## La gare",
      "Il neige.",
      "# Arrivée",
      "## Le port",
    ]);
    assert.equal(title, "Le Grand Voyage");
    assert.equal(language, "fr-FR");
    assert.deepEqual(chapters, [
      { title: "Départ", block: 1 },
      { title: "Arrivée", block: 5 },
    ]);
  });

  it("are known by the names of the styles when the file has none", async () => {
    const { blocks } = await read({
      body: p(run("Un"), "Heading1") + p(run("Deux"), "Titre2"),
    });
    assert.deepEqual(outline({ blocks }), ["# Un", "## Deux"]);
  });

  it("do not include chapter titles made up by a program", async () => {
    const { title, author } = await read({
      body: p(run("Texte")),
      core: "<dc:title>Microsoft Word - rapport.docx</dc:title><dc:creator>Zoé Martin</dc:creator>",
    });
    assert.equal(title, undefined);
    assert.equal(author, "Zoé Martin");
  });
});

describe("the notes of a Word document", () => {
  it("come after the paragraph that calls them", async () => {
    const note = (id: string, text: string, kind = "footnote", more = "") =>
      `<w:${kind} w:id="${id}"${more}>${text}</w:${kind}>`;
    const { blocks } = await read({
      body:
        p(
          run("Un mot") +
            '<w:r><w:footnoteReference w:id="2"/></w:r>' +
            run(" et un autre") +
            '<w:r><w:endnoteReference w:id="2"/></w:r>' +
            run("."),
        ) + p(run("La suite.")),
      footnotes:
        note(
          "0",
          p("<w:r><w:separator/></w:r>"),
          "footnote",
          ' w:type="separator"',
        ) +
        note(
          "2",
          p("<w:r><w:footnoteRef/></w:r>" + run(" Une note.")) +
            p(run("Sa suite.")),
        ),
      endnotes: note("2", p(run("À la fin.")), "endnote"),
    });
    assert.deepEqual(outline({ blocks }), [
      "Un mot et un autre.",
      "^ Une note.\nSa suite.",
      "^ À la fin.",
      "La suite.",
    ]);
  });
});

describe("a Word document that is not as expected", () => {
  it("can have its text under another name", async () => {
    const { blocks } = await readDocx(
      docx({
        body: p(run("ancien")),
        others: {
          "_rels/.rels":
            '<Relationships><Relationship Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="/word/document2.xml"/></Relationships>',
          "word/document2.xml": `<w:document ${NAMES}><w:body>${p(run("nouveau"))}</w:body></w:document>`,
        },
      }),
      testParsers,
      never,
    );
    assert.deepEqual(outline({ blocks }), ["nouveau"]);
  });

  it("is damaged when its XML is cut or empty", async () => {
    await assert.rejects(
      read({ body: "<w:p><w:r><w:t>Il était" }),
      failsWith("damaged"),
    );
    await assert.rejects(
      readDocx(
        new ZipFile(makeZip({ "word/document.xml": "<w:document/>" })),
        testParsers,
        never,
      ),
      failsWith("damaged"),
    );
  });

  it("cannot make its words grow with entities", async () => {
    const source = `<!DOCTYPE x [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;">]><w:document ${NAMES}><w:body>${p(run("&b;"))}</w:body></w:document>`;
    let given = "";
    const parsers = {
      ...testParsers,
      parseXml: (text: string) => {
        given = text;
        return testParsers.parseXml(text);
      },
    };
    await readDocx(
      new ZipFile(makeZip({ "word/document.xml": source })),
      parsers,
      never,
    ).catch(() => undefined);
    // A real parser would put the words in: it must not be told of them.
    assert.doesNotMatch(given, /ENTITY|aaaa/);
    assert.match(given, /&b;/);
  });

  it("reads a long note without its empty lines, wherever it is named", async () => {
    const { blocks } = await read({
      body: p(run("Mot") + '<w:r><w:footnoteReference w:id="1"/></w:r>').repeat(
        3,
      ),
      footnotes: `<w:footnote w:id="1">${p("").repeat(500)}${p(run("La note."))}${p("").repeat(500)}${p(run("Sa suite."))}</w:footnote>`,
    });
    // The empty lines would be gone through again for each link.
    const once = ["Mot", "^ La note.\nSa suite."];
    assert.deepEqual(outline({ blocks }), [...once, ...once, ...once]);
  });

  it("is refused unread when its tags would freeze the window", async () => {
    // The web engine cannot be stopped once it has the file.
    const parsers = {
      ...testParsers,
      parseXml: () => assert.fail("The file was parsed."),
    };
    for (const [tag, times] of [
      ["<w:p/>", 2_100_000],
      ['<w:p a="" b="" c=""/>', 1_100_000],
    ] as const)
      await assert.rejects(
        readDocx(docx({ body: tag.repeat(times) }), parsers, never),
        failsWith("tooLarge"),
      );
  });

  it("opens when it is a very long novel, heavy with properties", async () => {
    const text = "Il marcha longtemps dans la neige, sans un mot. ".repeat(3);
    const paragraph = `<w:p w:rsidR="00A77B3E" w:rsidRDefault="00A77B3E"><w:pPr><w:jc w:val="both"/><w:rPr><w:lang w:val="fr-FR"/></w:rPr></w:pPr>${run(text, '<w:rFonts w:ascii="Garamond" w:hAnsi="Garamond"/><w:lang w:val="fr-FR"/>').repeat(2)}</w:p>`;
    const times = Math.ceil(9_000_000 / paragraph.length);
    const { blocks } = await read({ body: paragraph.repeat(times) });
    assert.equal(blocks.length, times);
    assert.equal(blocks.at(-1)?.text, text.repeat(2).trim());
  });

  it("stays responsive and can be cancelled", async () => {
    const controller = new AbortController();
    const zip = docx({ body: p(run("Une phrase.")).repeat(60_000) });
    const reading = readDocx(zip, testParsers, controller.signal);
    let turns = 0;
    const beat = setInterval(() => {
      turns += 1;
      if (turns === 5) controller.abort();
    }, 1);
    await assert.rejects(reading, failsWith("cancelled"));
    clearInterval(beat);
  });

  it("gives a document that can be kept, whatever is in it", async () => {
    const found = await read({
      body: p(run("a&#xE000;b&#x1F600;\u0085 c")) + p(run("\u00ad")),
      core: "<dc:title>\u200bVoyage</dc:title>",
    });
    assertCanBeKept({
      title: found.title ?? "",
      format: "docx",
      blocks: found.blocks,
      chapters: found.chapters,
      warnings: found.warnings,
    });
    assert.deepEqual(outline(found), ["ab😀 c"]);
  });
});
