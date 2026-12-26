import type { Block } from "../types";
import { BlockList, cutLongText, SENTENCE_END } from "./blocks";
import { ImportError } from "./errors";
import { chaptersFrom } from "./headings";
import { MAX_BLOCK_CHARACTERS, MAX_CHARACTERS } from "./limits";
import type { ReadDocument } from "./metadata";
import type { Steps } from "./steps";

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]|$)/;
const UNDERLINE = /^ {0,3}(=+|-+)[ \t]*$/;
const RULE = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const LINK_ADDRESS = /^ {0,3}\[[^\]^][^\]]*\]:\s*\S/;
const NOTE = /^ {0,3}\[\^[^\]]+\]:\s*/;
const ITEM = /^\s*(?:[-*+]|(\d{1,9}[.)]))[ \t]+(?:\[[ xX]\][ \t]+)?/;
const TABLE_RULE = /^[\s|:-]+$/;

/** The text of a Markdown file, without its marks and its code. */
export function* readMarkdown(source: string): Steps<ReadDocument> {
  if (source.length > MAX_CHARACTERS) throw new ImportError("tooLarge");
  const { body, title, author, language } = splitProperties(
    source.replace(/\r\n?/g, "\n"),
  );
  const reader = new MarkdownReader();
  for (const line of withoutComments(body).split("\n")) {
    const pieces =
      line.length > MAX_BLOCK_CHARACTERS ? cutLongText(line) : [line];
    for (const piece of pieces) {
      reader.read(piece);
      yield;
    }
  }
  const { blocks, skipped } = reader.end();
  const first = blocks.find((block) => block.kind === "heading");
  const documentTitle = title ?? (first?.level === 1 ? first.text : undefined);
  return {
    format: "markdown",
    title: documentTitle,
    author,
    language,
    blocks,
    chapters: chaptersFrom(blocks, documentTitle ?? ""),
    warnings: skipped > 0 ? [{ code: "partsSkipped", count: skipped }] : [],
  };
}

function withoutComments(source: string): string {
  let text = "";
  let at = 0;
  for (;;) {
    const start = source.indexOf("<!--", at);
    const end = start < 0 ? -1 : source.indexOf("-->", start + 4);
    if (end < 0) return text + source.slice(at);
    text += source.slice(at, start);
    at = end + 3;
  }
}

/** The properties that some programs write above the text, between "---". */
function splitProperties(source: string) {
  const block =
    /^\ufeff?---[ \t]*\n([\s\S]{0,20000}?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(
      source,
    );
  const lines = block?.[1]?.split("\n") ?? [];
  // A text can also open with a rule: then nothing under it is "name: value".
  const found = lines.some((line) => /^[\w-]+:/.test(line));
  const value = (name: string) =>
    lines
      .find((line) => line.toLowerCase().startsWith(`${name}:`))
      ?.slice(name.length + 1)
      .trim()
      .replace(/^(["'])(.*)\1$/, "$2") || undefined;
  return {
    body: block && found ? source.slice(block[0].length) : source,
    title: value("title"),
    author: value("author"),
    language: value("lang") ?? value("language"),
  };
}

class MarkdownReader {
  private readonly list = new BlockList();
  private skipped = 0;
  private paragraph: string[] = [];
  private characters = 0;
  private kind: Block["kind"] = "paragraph";
  /** The mark that ends the code being skipped. */
  private fence: string | undefined;
  private table = false;

  read(source: string) {
    if (this.fence) {
      const end = FENCE.exec(source)?.[1];
      if (end?.startsWith(this.fence)) this.fence = undefined;
      return;
    }
    const line = source.replace(/^(?: {0,3}>[ \t]?)+/, "");
    if (line.trim() === "") {
      this.close();
      return;
    }
    if (this.readSpecial(line)) return;
    if (this.isFull()) {
      const { kind } = this;
      this.close();
      this.kind = kind;
    }
    this.paragraph.push(line);
    this.characters += line.length;
  }

  /** A whole book can be one paragraph: it is cleaned part by part. */
  private isFull(): boolean {
    const end = this.paragraph.at(-1)?.slice(-20) ?? "";
    return (
      this.characters > MAX_BLOCK_CHARACTERS * 2 ||
      (this.characters > MAX_BLOCK_CHARACTERS && SENTENCE_END.test(end))
    );
  }

  end(): { blocks: Block[]; skipped: number } {
    this.close();
    return { blocks: this.list.blocks, skipped: this.skipped };
  }

  /** Lines that are more than the text of a paragraph. */
  private readSpecial(line: string): boolean {
    const fence = FENCE.exec(line)?.[1];
    if (fence) {
      this.close();
      this.fence = fence;
      this.skipped += 1;
      return true;
    }
    const marks = HEADING.exec(line)?.[1];
    if (marks) {
      this.close();
      const text = line.trim().slice(marks.length).trim();
      this.addHeading(text.replace(/(?:^|[ \t])#+$/, ""), marks.length);
      return true;
    }
    if (this.paragraph.length > 0 && UNDERLINE.test(line)) {
      const text = this.paragraph.join(" ");
      this.paragraph = [];
      this.addHeading(text, line.includes("=") ? 1 : 2);
      return true;
    }
    if (this.readTable(line)) return true;
    if (RULE.test(line) || LINK_ADDRESS.test(line)) {
      this.close();
      return true;
    }
    return this.readItem(line);
  }

  private readItem(line: string): boolean {
    const note = NOTE.exec(line);
    const item = ITEM.exec(line);
    if (!note && !item) return false;
    this.close();
    if (note) this.kind = "note";
    const number = item?.[1] ? `${item[1]} ` : "";
    this.paragraph.push(number + line.slice((note ?? item)?.[0].length));
    return true;
  }

  /** The cells of a row are read one after the other. */
  private readTable(line: string): boolean {
    if (!line.includes("|")) {
      this.table = false;
      return false;
    }
    if (TABLE_RULE.test(line) && line.includes("-")) {
      const head = this.paragraph.pop();
      this.close();
      this.table = true;
      if (head !== undefined) this.addRow(head);
      return true;
    }
    if (this.table) this.addRow(line);
    return this.table;
  }

  private addRow(line: string) {
    const cells = line
      .split(/(?<!\\)\|/)
      .map((cell) => cell.trim())
      .filter((cell) => cell !== "");
    this.list.add({ kind: "paragraph", text: plainText(cells.join(", ")) });
  }

  private addHeading(text: string, level: number) {
    this.list.add({
      kind: "heading",
      level: level <= 1 ? 1 : level === 2 ? 2 : 3,
      text: plainText(text),
    });
  }

  private close() {
    this.table = false;
    if (this.paragraph.length > 0)
      this.list.add({
        kind: this.kind,
        text: plainText(joinParagraph(this.paragraph)),
      });
    this.paragraph = [];
    this.characters = 0;
    this.kind = "paragraph";
  }
}

/** Lines follow each other, unless one ends with two spaces or "\". */
function joinParagraph(lines: readonly string[]): string {
  return lines
    .map((line, at) => {
      if (at === lines.length - 1) return line.trim();
      const kept = / {2,}$|\\$/.test(line);
      return line.trim().replace(/\\$/, "") + (kept ? "\n" : " ");
    })
    .join("");
}

const NAMED_CHARACTERS: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  laquo: "«",
  raquo: "»",
};

/** One paragraph without its marks. */
function plainText(source: string): string {
  // A mark after "\" is an ordinary character: out of reach for a moment.
  const kept: string[] = [];
  let text = source
    .replace(/\ue000/g, "")
    .replace(/\\([!-/:-@[-`{-~])/g, (_, character: string) => {
      kept.push(character);
      return "\ue000";
    })
    .replace(/(?<!`)(`{1,3})(?!`)([^`]+)\1(?!`)/g, "$2")
    .replace(/!\[[^[\]]{0,1000}\](?:\([^()]{0,2000}\)|\[[^[\]]{0,200}\])/g, "")
    .replace(/\[\^[^[\]]{1,200}\]/g, "")
    .replace(
      /\[([^[\]]{1,2000})\](?:\([^()]{0,2000}\)|\[[^[\]]{0,200}\])/g,
      "$1",
    )
    .replace(/<((?:https?:\/\/|mailto:)[^<>\s]+)>/g, "$1")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?[a-z][^<>]*>/gi, "")
    .replace(/~~(?=\S)([^~]{1,5000})~~/g, "$1")
    .replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,8}));/gi, readCharacter);
  // Twice: "**bold and *slanted* text**" has one pair in the other.
  for (let time = 0; time < 2; time += 1) text = withoutEmphasis(text);
  return text.replace(/\ue000/g, () => kept.shift() ?? "");
}

function withoutEmphasis(text: string): string {
  return text
    .replace(/(\*{1,3})(?=\S)([^*]{1,5000})(?<=\S)\1/g, "$2")
    .replace(
      /(?<![\p{L}\p{N}_])(_{1,3})(?=\S)([^_]{1,5000})(?<=\S)\1(?![\p{L}\p{N}_])/gu,
      "$2",
    );
}

function readCharacter(
  source: string,
  decimal: string | undefined,
  hexadecimal: string | undefined,
  name: string | undefined,
): string {
  if (name) return NAMED_CHARACTERS[name.toLowerCase()] ?? source;
  const code = decimal ? Number(decimal) : parseInt(hexadecimal ?? "0", 16);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
}
