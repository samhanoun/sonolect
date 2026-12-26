import type { Block } from "../types";
import { BlockList } from "./blocks";
import { ImportError } from "./errors";
import { chaptersFrom } from "./headings";
import {
  attribute,
  childElement,
  childElements,
  descendants,
  parseXmlFile,
  textOf,
  visitMarkup,
  type MarkupElement,
  type MarkupParsers,
} from "./markup";
import { usableTitle, type ReadDocument } from "./metadata";
import { runInSlices, type Steps } from "./steps";
import type { ZipFile } from "./zip";

type Level = 1 | 2 | 3;

type Style = {
  name: string;
  basedOn: string | undefined;
  outline: string | undefined;
};

type Styles = {
  byId: Map<string, Style>;
  language: string | undefined;
};

export async function readDocx(
  zip: ZipFile,
  parsers: MarkupParsers,
  signal: AbortSignal,
): Promise<ReadDocument> {
  const xml = async (name: string) => {
    const bytes = await zip.read(name, signal);
    return bytes && parseXmlFile(bytes, parsers);
  };
  const document = await xml(await documentPath(xml));
  const body = childElement(document, "body");
  if (!body) throw new ImportError("damaged");
  const styles = readStyles(await xml("word/styles.xml"));
  const notes = new Map([
    ...readNotes(await xml("word/footnotes.xml"), "footnote"),
    ...readNotes(await xml("word/endnotes.xml"), "endnote"),
  ]);
  const { blocks, title } = await runInSlices(
    bodyBlocks(body, styles, notes),
    signal,
  );
  const properties = await xml("docProps/core.xml");
  const documentTitle =
    usableTitle(textOf(childElement(properties, "title"))) ?? title;
  return {
    format: "docx",
    title: documentTitle,
    author: textOf(childElement(properties, "creator")),
    language: styles.language ?? textOf(childElement(properties, "language")),
    blocks,
    chapters: chaptersFrom(blocks, documentTitle ?? ""),
    warnings: [],
  };
}

/** Usually "word/document.xml", but Word on the web writes "document2.xml". */
async function documentPath(
  xml: (name: string) => Promise<MarkupElement | undefined>,
): Promise<string> {
  const links = await xml("_rels/.rels");
  for (const link of links ? childElements(links, "Relationship") : []) {
    if (!attribute(link, "Type")?.endsWith("/officeDocument")) continue;
    const target = attribute(link, "Target")?.replace(/^\//, "");
    if (target) return target;
  }
  return "word/document.xml";
}

function readStyles(root: MarkupElement | undefined): Styles {
  const byId = new Map<string, Style>();
  let language: string | undefined;
  for (const element of root ? childElements(root) : []) {
    if (element.localName === "docDefaults") {
      const [lang] = descendants(element, "lang");
      language = lang && attribute(lang, "val");
    }
    const id = attribute(element, "styleId");
    if (element.localName !== "style" || !id) continue;
    byId.set(id, {
      name: valueOf(childElement(element, "name")) ?? "",
      basedOn: valueOf(childElement(element, "basedOn")),
      outline: valueOf(
        childElement(childElement(element, "pPr"), "outlineLvl"),
      ),
    });
  }
  return { byId, language };
}

function valueOf(element: MarkupElement | undefined): string | undefined {
  return element && attribute(element, "val");
}

/** The text of the footnotes or endnotes, by the number links use. */
function readNotes(
  root: MarkupElement | undefined,
  kind: "footnote" | "endnote",
): [string, string][] {
  const notes: [string, string][] = [];
  for (const note of root ? childElements(root, kind) : []) {
    // The line drawn above the notes is kept among them.
    const type = attribute(note, "type");
    if (type && type !== "normal") continue;
    // Each link to the note goes through its text again.
    const text = [...childElements(note, "p")]
      .map(paragraphText)
      .filter((line) => line !== "")
      .join("\n");
    notes.push([`${kind} ${attribute(note, "id") ?? ""}`, text]);
  }
  return notes;
}

function paragraphText(paragraph: MarkupElement): string {
  const list = new BlockList();
  const reader = new ParagraphReader(list, { byId: new Map(), language: "" });
  const steps = visitMarkup(paragraph, reader);
  while (!steps.next().done);
  return list.blocks.map((block) => block.text).join("\n");
}

function* bodyBlocks(
  body: MarkupElement,
  styles: Styles,
  notes: ReadonlyMap<string, string>,
): Steps<{ blocks: Block[]; title: string | undefined }> {
  const list = new BlockList();
  const reader = new ParagraphReader(list, styles, notes);
  yield* visitMarkup(body, reader);
  return { blocks: list.blocks, title: reader.title };
}

/** What Word keeps in the file and does not show as text. */
const LEFT_OUT = new Set([
  "del",
  "moveFrom",
  "delText",
  "instrText",
  "sectPr",
  "rPrChange",
  "pPrChange",
  // The same drawing again, for older versions of Word.
  "Fallback",
  // The pronunciation above a word.
  "rt",
]);

type OpenParagraph = {
  text: string;
  style: string | undefined;
  outline: string | undefined;
  notes: string[];
};

/** Collects the paragraphs; one can hold others, in a text box. */
class ParagraphReader {
  /** The first paragraph in the style "Title". */
  title: string | undefined;
  private readonly open: OpenParagraph[] = [];
  private inText = false;

  constructor(
    private readonly list: BlockList,
    private readonly styles: Styles,
    private readonly notes: ReadonlyMap<string, string> = new Map(),
  ) {}

  enter = (element: MarkupElement): boolean => {
    const name = element.localName;
    if (LEFT_OUT.has(name)) return false;
    const paragraph = this.open.at(-1);
    switch (name) {
      case "p":
        this.open.push({
          text: "",
          style: undefined,
          outline: undefined,
          notes: [],
        });
        return true;
      case "pPr":
        if (paragraph) {
          paragraph.style = valueOf(childElement(element, "pStyle"));
          paragraph.outline = valueOf(childElement(element, "outlineLvl"));
        }
        return false;
      case "r":
        return !isHidden(element);
      case "footnoteReference":
      case "endnoteReference":
        paragraph?.notes.push(
          `${name.replace("Reference", "")} ${attribute(element, "id") ?? ""}`,
        );
        return false;
      case "t":
        this.inText = true;
        return true;
      case "tab":
      case "ptab":
        this.write(" ");
        return false;
      case "br":
        // A page or column break says nothing about the text.
        this.write(
          /^(?:page|column)$/.test(attribute(element, "type") ?? "")
            ? " "
            : "\n",
        );
        return false;
      case "cr":
        this.write("\n");
        return false;
      case "noBreakHyphen":
        this.write("-");
        return false;
      default:
        return true;
    }
  };

  leave = (element: MarkupElement) => {
    if (element.localName === "t") this.inText = false;
    if (element.localName !== "p") return;
    const paragraph = this.open.pop();
    if (paragraph) this.close(paragraph);
  };

  text = (value: string) => {
    // Elsewhere there are measures of pictures and the layout of the file.
    if (this.inText) this.write(value.replace(/\s+/g, " "));
  };

  private write(text: string) {
    const paragraph = this.open.at(-1);
    if (paragraph) paragraph.text += text;
  }

  private close(paragraph: OpenParagraph) {
    const kind = this.kindOf(paragraph);
    if (kind === "contents") return;
    if (kind === "title" && paragraph.text.trim() !== "")
      this.title ??= paragraph.text.replace(/\s+/g, " ").trim();
    const level = kind === "title" ? 1 : kind;
    this.list.add(
      level
        ? { kind: "heading", level, text: paragraph.text }
        : { kind: "paragraph", text: paragraph.text },
    );
    for (const id of paragraph.notes)
      this.list.add({ kind: "note", text: this.notes.get(id) ?? "" });
  }

  private kindOf(
    paragraph: OpenParagraph,
  ): Level | "title" | "contents" | undefined {
    const own = outlineLevel(paragraph.outline);
    let id = paragraph.style;
    // A style can be based on another one, and a damaged file on itself.
    for (let depth = 0; id && depth < 10; depth += 1) {
      const style = this.styles.byId.get(id);
      const name = style?.name || id;
      // Built again from the headings: nobody wants to hear it.
      if (/^(?:toc|tm)\s?(?:\d|heading)/i.test(name)) return "contents";
      if (own) return own;
      if (/^(?:title|titre|titel|título|titolo)$/i.test(name)) return "title";
      const heading =
        /^(?:heading|titre|überschrift|berschrift|título|ttulo|titolo|kop)\s?(\d)$/i.exec(
          name,
        )?.[1];
      if (heading) return cappedLevel(Number(heading));
      const level = outlineLevel(style?.outline);
      if (level) return level;
      id = style?.basedOn;
    }
    return own;
  }
}

/** Word counts from 0, and 9 is ordinary text. */
function outlineLevel(value: string | undefined): Level | undefined {
  const level = Number(value ?? "9") + 1;
  return level >= 1 && level <= 9 ? cappedLevel(level) : undefined;
}

function cappedLevel(level: number): Level {
  return level <= 1 ? 1 : level === 2 ? 2 : 3;
}

function isHidden(run: MarkupElement): boolean {
  const vanish = childElement(childElement(run, "rPr"), "vanish");
  return (
    vanish !== undefined && !/^(?:0|false|off)$/.test(valueOf(vanish) ?? "")
  );
}
