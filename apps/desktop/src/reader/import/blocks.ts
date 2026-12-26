import type { Block } from "../types";
import { ImportError } from "./errors";
import { MAX_BLOCK_CHARACTERS, MAX_CHARACTERS } from "./limits";

/**
 * What no voice says and no page shows: control characters, soft hyphens,
 * zero width spaces, private characters (the bullets of symbol fonts) and
 * halves of characters, which could not be saved. The joiners of Arabic and
 * Persian (U+200C, U+200D) stay.
 */
const UNSEEN =
  /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u200b\u2060\ufeff\ufffd\p{Co}\p{Cs}]/gu;

/**
 * The ends of lines, of every kind. A line break inside a paragraph is a
 * vertical tab when it is copied from PowerPoint or saved as text by Word.
 */
const LINE_END = /\r\n?|[\u000b\u000c\u2028\u2029]/g;

/** The end of a sentence, or of what comes before a quotation. */
export const SENTENCE_END = /[.!?…:؟۔][»”’"')\]\s]*$/u;

/**
 * Joined letters (U+FB01) and the Arabic letter shapes some PDFs store. Not
 * U+FDFA and U+FDFB: each is a whole phrase in one sign.
 */
const LETTER_SHAPES =
  /[\ufb00-\ufb06\ufb50-\ufd3d\ufd50-\ufdf9\ufdfc-\ufdff\ufe70-\ufefc]+/g;

/**
 * One paragraph, as it is shown and read aloud. Line breaks stay; no-break
 * spaces too, since French puts them before "!" and inside "« »".
 */
export function cleanText(text: string): string {
  return text
    .replace(LINE_END, "\n")
    .replace(UNSEEN, "")
    .replace(LETTER_SHAPES, (shapes) => shapes.normalize("NFKC"))
    .normalize("NFC")
    .replace(/[\t ]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .trim();
}

/** The start of a text, without half of a character at the end. */
export function firstCharacters(text: string, most: number): string {
  return text.length <= most
    ? text
    : text.slice(0, most).replace(/[\ud800-\udbff]$/, "");
}

/** The blocks of a document, in order, cleaned and counted as they come. */
export class BlockList {
  readonly blocks: Block[] = [];
  private characters = 0;

  get length(): number {
    return this.blocks.length;
  }

  /** A text with blank lines gives several blocks, one without letters none. */
  add(block: Block) {
    if (block.text.length > MAX_CHARACTERS) throw new ImportError("tooLarge");
    for (const part of block.text
      .replace(LINE_END, "\n")
      .split(/\n[^\S\n]*\n/)) {
      const text = cleanText(part);
      if (text === "") continue;
      if (block.kind === "heading") {
        this.push({ ...block, text: text.replace(/\n/g, " ") });
        continue;
      }
      for (const piece of cutLongText(text))
        this.push({ ...block, text: piece });
    }
  }

  private push(block: Block) {
    this.characters += block.text.length;
    if (this.characters > MAX_CHARACTERS) throw new ImportError("tooLarge");
    this.blocks.push(block);
  }
}

/**
 * Whether lines being joined should start a new paragraph: without this, a
 * text where no paragraph ends would be searched again from its start for
 * each of its lines.
 */
export function isFull(paragraph: string): boolean {
  return (
    paragraph.length > MAX_BLOCK_CHARACTERS * 2 ||
    (paragraph.length > MAX_BLOCK_CHARACTERS &&
      SENTENCE_END.test(paragraph.slice(-20)))
  );
}

/** Cuts a very long paragraph at the end of a sentence, else at a space. */
export function* cutLongText(text: string): Generator<string> {
  let rest = text;
  while (rest.length > MAX_BLOCK_CHARACTERS) {
    const end = cutPlace(rest.slice(0, MAX_BLOCK_CHARACTERS));
    yield rest.slice(0, end).trimEnd();
    rest = rest.slice(end).trimStart();
  }
  if (rest !== "") yield rest;
}

function cutPlace(text: string): number {
  let sentence = 0;
  for (const match of text.matchAll(/[.!?\u2026\u061f\u06d4][»”’"')\]]*\s/g))
    sentence = match.index + match[0].length;
  if (sentence > 0) return sentence;
  const space = text.lastIndexOf(" ");
  return space > 0 ? space : firstCharacters(text, text.length - 1).length;
}
