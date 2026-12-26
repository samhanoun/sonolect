import type { Block } from "../types";
import { BlockList, cutLongText, isFull, SENTENCE_END } from "./blocks";
import { ImportError } from "./errors";
import { chapterTitles } from "./headings";
import { countWords, joinLines, type Vocabulary } from "./hyphens";
import { MAX_CHARACTERS } from "./limits";
import type { Steps } from "./steps";

/**
 * The text of a file whose encoding nobody wrote down: a byte order mark,
 * then UTF-8, then UTF-16 by its zero bytes, then Windows-1252.
 */
export function decodeText(bytes: Uint8Array): string {
  // Three bytes for a character at most: no need to make the text to know.
  if (bytes.length > MAX_CHARACTERS * 3 + 3) throw new ImportError("tooLarge");
  const encoding = markedEncoding(bytes);
  if (encoding) return new TextDecoder(encoding).decode(bytes);
  const wide = wideEncoding(bytes);
  if (wide) return new TextDecoder(wide).decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return decodeDamaged(bytes);
  }
}

function markedEncoding(bytes: Uint8Array): string | undefined {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf)
    return "utf-8";
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
  return undefined;
}

/**
 * UTF-16 without a mark: in Latin text, every other byte is zero. In Arabic
 * only the spaces have one, but nothing else puts them all on the same side.
 */
function wideEncoding(bytes: Uint8Array): string | undefined {
  const sample = bytes.subarray(0, 65_536);
  const zeros = [0, 0];
  sample.forEach((byte, at) => {
    if (byte === 0) zeros[at % 2]! += 1;
  });
  const [even = 0, odd = 0] = zeros;
  const many = sample.length * 0.02;
  if (odd > many && even < odd / 4) return "utf-16le";
  if (even > many && odd < even / 4) return "utf-16be";
  return undefined;
}

/**
 * Not valid UTF-8. A few bad bytes in a text that has many good accents are
 * a damaged UTF-8 file; anything else is Windows-1252, which gives a letter
 * to every byte.
 */
function decodeDamaged(bytes: Uint8Array): string {
  const text = new TextDecoder("utf-8").decode(bytes);
  let bad = 0;
  let good = 0;
  for (let at = 0; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    if (code === 0xfffd) bad += 1;
    else if (code > 0x7f) good += 1;
  }
  return bad * 10 < good ? text : new TextDecoder("windows-1252").decode(bytes);
}

/**
 * Refuses a picture or a program renamed to ".txt". Old text files may have
 * form feeds, an end mark (1A) and colours (1B).
 */
export function checkIsText(text: string) {
  const sample = text.slice(0, 20_000);
  const odd = sample.match(/[\u0000-\u0008\u000e-\u0019\u001c-\u001f]/g);
  if (odd && odd.length > sample.length / 100)
    throw new ImportError("unsupported");
}

type Line = { text: string; indented: boolean };

/**
 * The paragraphs of a plain text. Many text files cut their lines at a fixed
 * length: those are joined again. In the others, a line is a paragraph.
 */
export function* textBlocks(source: string): Steps<Block[]> {
  if (source.length > MAX_CHARACTERS) throw new ImportError("tooLarge");
  const groups = groupLines(
    source.replace(/\r\n?|[\u0085\u2028\u2029]/g, "\n"),
  );
  yield;
  const width = lineWidth(groups);
  const vocabulary: Vocabulary = new Map();
  for (const group of width ? groups : [])
    for (const line of group) {
      countWords(vocabulary, line.text);
      yield;
    }
  const paragraphs: { text: string; alone: boolean }[] = [];
  for (const group of groups) {
    const texts = width
      ? yield* joinWrapped(group, width, vocabulary)
      : group.map((line) => line.text);
    texts.forEach((text, at) =>
      paragraphs.push({ text, alone: at === 0 || texts.length === 1 }),
    );
    yield;
  }
  const list = new BlockList();
  const titles = chapterTitles(paragraphs);
  for (const [at, { text }] of paragraphs.entries()) {
    if (titles.has(at)) list.add({ kind: "heading", level: 1, text });
    // Cut before the cleaning: a whole book can be one line.
    else
      for (const piece of cutLongText(text)) {
        list.add({ kind: "paragraph", text: piece });
        yield;
      }
    yield;
  }
  return list.blocks;
}

/** Lines between two blank lines. */
function groupLines(text: string): Line[][] {
  const groups: Line[][] = [];
  let group: Line[] = [];
  const close = () => {
    if (group.length > 0) groups.push(group);
    group = [];
  };
  for (const raw of text.split(/\n|(?=\f)/)) {
    if (raw.startsWith("\f")) close();
    const line = raw.trim();
    if (line === "") close();
    else group.push({ text: line, indented: /^\f?(?: {2,}|\t)/.test(raw) });
  }
  close();
  return groups;
}

/**
 * The length lines are cut at, or undefined when they are not. Only lines
 * that another one follows count: the last line of a paragraph is short.
 */
function lineWidth(groups: readonly Line[][]): number | undefined {
  const lengths = groups
    .flatMap((group) => group.slice(0, -1).map((line) => line.text.length))
    .sort((a, b) => a - b);
  if (lengths.length < 3) return undefined;
  const width = lengths[Math.floor(lengths.length * 0.95)] ?? 0;
  if (width < 40 || width > 120) return undefined;
  const full = lengths.filter((length) => length >= width * 0.75).length;
  return full >= lengths.length * 0.6 ? width : undefined;
}

/** The dash before what somebody says. */
export const SPEECH = /^[—–-]\s/u;

function* joinWrapped(
  group: readonly Line[],
  width: number,
  vocabulary: Vocabulary,
): Steps<string[]> {
  // Verse, a title page, an address: the line breaks mean something.
  if (group.every((line) => line.text.length < width * 0.6))
    return group.map((line) => line.text);
  const paragraphs: string[] = [];
  let before: Line | undefined;
  for (const line of group) {
    const last = paragraphs.length - 1;
    const starts =
      !before ||
      isFull(paragraphs[last] ?? "") ||
      (line.indented && !before.indented) ||
      (SENTENCE_END.test(before.text) &&
        (before.text.length < width * 0.7 || SPEECH.test(line.text)));
    if (starts) paragraphs.push(line.text);
    else
      paragraphs[last] = joinLines(
        paragraphs[last] ?? "",
        line.text,
        vocabulary,
      );
    before = line;
    yield;
  }
  return paragraphs;
}
