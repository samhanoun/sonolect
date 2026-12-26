import type { Block, Chapter } from "../types";
import { BlockList, isFull, SENTENCE_END } from "./blocks";
import {
  chaptersFrom,
  chapterTitles,
  isChapterTitle,
  outlineEntries,
  placeChapters,
  plainNumber,
  titleKey,
  type OutlineItem,
} from "./headings";
import { countWords, joinLines, wordKey, type Vocabulary } from "./hyphens";
import { commonSize, type Line, type PageLines } from "./pdfLayout";
import type { Steps } from "./steps";
import { SPEECH } from "./text";

/** Where an entry of the table of contents points. */
export type PdfPlace = { page: number; top: number | undefined };

/** What the lines of a document have in common. */
type Measures = {
  /** The size of ordinary text. */
  size: number;
  /** From one line of a paragraph to the next. */
  spacing: number;
  /** The sizes of headings on several pages, from the largest. */
  headings: number[];
  vocabulary: Vocabulary;
};

/** The paragraphs, headings and notes of a PDF, from its lines. */
export function* pdfBlocks(
  pages: readonly PageLines[],
  outline: readonly OutlineItem<PdfPlace>[],
  title: string,
): Steps<{ blocks: Block[]; chapters: Chapter[] }> {
  const entries = outlineEntries(outline);
  const size = commonSize(linesOf(pages));
  yield;
  yield* repairLines(pages);
  yield* removeRunningLines(pages, size, [
    title,
    ...entries.map((entry) => entry.title),
  ]);
  const vocabulary: Vocabulary = new Map();
  for (const page of pages) {
    for (const line of page.lines) countWords(vocabulary, line.text);
    yield;
  }
  const paragraphs = yield* joinParagraphs(pages, {
    size,
    spacing: commonSpacing(pages, size),
    headings: headingSizes(pages, size),
    vocabulary,
  });
  const list = new BlockList();
  const starts: Start[] = [];
  const titles = chapterTitles(
    paragraphs.map(({ kind, text, lines }) => ({
      text,
      alone: kind === "paragraph" && lines === 1,
    })),
  );
  for (const [at, { kind, text, level, page, y }] of paragraphs.entries()) {
    list.add(
      kind === "heading" || titles.has(at)
        ? { kind: "heading", level: level ?? 1, text, page }
        : { kind, text, page },
    );
    while (starts.length < list.length) starts.push({ page, y });
    yield;
  }
  const { blocks } = list;
  const chapters = placeChapters(
    blocks,
    entries.flatMap((entry) => {
      const block = findBlock(blocks, starts, entry);
      return block === undefined ? [] : [{ title: entry.title, block }];
    }),
  );
  // One entry for the whole file is not a table of contents.
  return {
    blocks,
    chapters: chapters.length >= 2 ? chapters : chaptersFrom(blocks, title),
  };
}

function* linesOf(pages: readonly PageLines[]): Generator<Line> {
  for (const page of pages) yield* page.lines;
}

const ACCENTS: Record<string, string> = {
  "\u00b4": "\u0301",
  "`": "\u0300",
  "\u02c6": "\u0302",
  "\u00a8": "\u0308",
  "\u02dc": "\u0303",
  "\u02c7": "\u030c",
  "\u02d8": "\u0306",
  "\u02d9": "\u0307",
  "\u02da": "\u030a",
};

/** Accents drawn apart from their letter, as TeX does: "´ecole", "gar¸con". */
export function repairAccents(text: string): string {
  return text
    .replace(
      /([\u00b4`\u02c6\u00a8\u02dc\u02c7\u02d8\u02d9\u02da]) ?(\p{L})/gu,
      (found, accent: string, letter: string) => {
        const plain = letter === "ı" ? "i" : letter === "ȷ" ? "j" : letter;
        return composed(plain + (ACCENTS[accent] ?? "")) ?? found;
      },
    )
    .replace(
      /(\p{L}) ?\u00b8|\u00b8 ?(\p{L})/gu,
      (found, before: string | undefined, after: string | undefined) =>
        composed(`${before ?? after ?? ""}\u0327`) ?? found,
    );
}

/** The letter with its accent, when Unicode has that letter. */
function composed(pair: string): string | undefined {
  const letter = pair.normalize("NFC");
  return Array.from(letter).length === 1 ? letter : undefined;
}

function* repairLines(pages: readonly PageLines[]): Steps<void> {
  for (const { lines } of pages) {
    for (const line of lines) {
      if (/[\u00b4\u02c6\u00a8\u02dc\u02c7\u02da\u00b8]/.test(line.text))
        line.text = repairAccents(line.text);
      // A title with its letters set apart.
      if (/^\p{L}(?: \p{L}){3,}$/u.test(line.text))
        line.text = line.text.replace(/ /g, "");
    }
    yield;
  }
}

/** Heads, feet and page numbers are in these parts of the page. */
const EDGE = 0.1;

const PAGE_NUMBER =
  /^[\s|—–-]*(?:page\s*|p\.\s*)?(\d{1,4}|[ivxlc]{1,7})(?:\s*(?:\/|sur|of|von|de|di|van)\s*\d{1,4})?[\s|—–-]*$/iu;

type EdgeLine = {
  line: Line;
  page: number;
  key: string;
  /** Inside the top or the bottom part, and not only the first or last line. */
  inside: boolean;
  first: boolean;
};

/** Drops what is printed on every page around the text. */
function* removeRunningLines(
  pages: readonly PageLines[],
  size: number,
  titles: readonly string[],
): Steps<void> {
  const edges = pages.flatMap(edgeLines);
  yield;
  const byKey = new Map<string, EdgeLine[]>();
  for (const edge of edges) {
    const same = byKey.get(edge.key);
    if (same) same.push(edge);
    else byKey.set(edge.key, [edge]);
  }
  const offsets = commonOffsets(edges);
  const known = new Set(titles.map(titleKey));
  for (const line of linesOf(pages))
    if (line.size > size * 1.15) known.add(titleKey(line.text));
  known.delete("");
  const dropped = new Set<Line>();
  for (const edge of edges) {
    if (
      isRepeated(edge, byKey.get(edge.key) ?? []) ||
      isPageNumber(edge, offsets, size) ||
      // The title of a short chapter is over one or two of its pages only.
      (edge.inside &&
        edge.line.size < size * 1.15 &&
        known.has(titleKey(edge.line.text.replace(/^\d+\s|\s\d+$/g, ""))))
    )
      dropped.add(edge.line);
    yield;
  }
  for (const page of pages)
    page.lines = page.lines.filter((line) => !dropped.has(line));
}

function edgeLines({ page, bottom, height, lines }: PageLines): EdgeLine[] {
  const top = Math.max(...lines.map((line) => line.y));
  const low = Math.min(...lines.map((line) => line.y));
  return lines.flatMap((line) => {
    const place = (line.y - bottom) / height;
    const inside = place < EDGE || place > 1 - EDGE;
    const first = line.y === top;
    if (!inside && !first && line.y !== low) return [];
    const key = line.text
      .toLowerCase()
      .replace(/\d+|(?<!\p{L})[ivxlc]+(?!\p{L})/gu, "#")
      .replace(/\s+/g, " ");
    return [{ line, page, key, inside, first }];
  });
}

/** The same text at the same height on three pages that are close. */
function isRepeated(edge: EdgeLine, same: readonly EdgeLine[]): boolean {
  // Short chapters open each page with "Chapter 1", "Chapter 2": not the same.
  const exact = !edge.inside && isChapterTitle(edge.line.text);
  let times = 0;
  // They are in the order of the pages.
  for (let at = firstFrom(same, edge.page - 10); at < same.length; at += 1) {
    const other = same[at];
    if (!other || other.page > edge.page + 10) break;
    if (exact && other.line.text !== edge.line.text) continue;
    if (Math.abs(other.line.y - edge.line.y) <= 4) times += 1;
    if (times >= 3) return true;
  }
  return false;
}

/** The first one on this page or after it, in a list in page order. */
function firstFrom(places: readonly { page: number }[], page: number): number {
  let low = 0;
  let high = places.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((places[middle]?.page ?? 0) < page) low = middle + 1;
    else high = middle;
  }
  return low;
}

function pageNumberOf(edge: EdgeLine): number {
  const number = PAGE_NUMBER.exec(edge.line.text)?.[1];
  if (!number) return Number.NaN;
  return /^\d/.test(number) ? Number(number) : plainNumber(number);
}

/** How far the printed numbers are from the pages of the file. */
function commonOffsets(edges: readonly EdgeLine[]): Set<number> {
  const times = new Map<number, number>();
  for (const edge of edges) {
    const offset = pageNumberOf(edge) - edge.page;
    if (!Number.isNaN(offset)) times.set(offset, (times.get(offset) ?? 0) + 1);
  }
  return new Set(
    [...times].flatMap(([offset, count]) => (count >= 3 ? [offset] : [])),
  );
}

/** A number at the top, or a large one, can also be the one of a chapter. */
function isPageNumber(
  edge: EdgeLine,
  offsets: ReadonlySet<number>,
  size: number,
): boolean {
  if (!PAGE_NUMBER.test(edge.line.text)) return false;
  const large = edge.line.size > size * 1.15;
  // Chapter 1 often opens page 1.
  if (large && edge.first) return false;
  if (offsets.has(pageNumberOf(edge) - edge.page)) return true;
  return !large && (edge.inside || !edge.first);
}

function commonSpacing(pages: readonly PageLines[], size: number): number {
  const times = new Map<number, number>();
  for (const { lines } of pages)
    for (let at = 1; at < lines.length; at += 1) {
      const gap = (lines[at - 1]?.y ?? 0) - (lines[at]?.y ?? 0);
      if (gap < size * 0.8 || gap > size * 3) continue;
      const key = Math.round(gap * 2) / 2;
      times.set(key, (times.get(key) ?? 0) + 1);
    }
  const [common] = [...times].sort((a, b) => b[1] - a[1]);
  return common?.[0] ?? size * 1.2;
}

function headingSizes(pages: readonly PageLines[], size: number): number[] {
  const lastPage = new Map<number, number>();
  const repeated = new Set<number>();
  for (const { page, lines } of pages)
    for (const line of lines) {
      if (!isHeading(line, size)) continue;
      const key = Math.round(line.size);
      if ((lastPage.get(key) ?? page) !== page) repeated.add(key);
      lastPage.set(key, page);
    }
  return [...repeated].sort((a, b) => b - a);
}

function isHeading(line: Line, size: number): boolean {
  return line.size > size * 1.15 && /[\p{L}\p{N}]/u.test(line.text);
}

/** A title page has sizes of its own: they do not push the chapters down. */
function headingLevel(size: number, headings: readonly number[]): 1 | 2 | 3 {
  const larger = headings.filter((one) => one > Math.round(size)).length;
  return larger === 0 ? 1 : larger === 1 ? 2 : 3;
}

type Paragraph = {
  kind: Block["kind"];
  text: string;
  level: 1 | 2 | 3 | undefined;
  page: number;
  y: number;
  lines: number;
};

type OpenParagraph = Paragraph & {
  last: Line;
  lastPage: PageLines;
  /** How many of the last lines start at the same place. */
  aligned: number;
};

function* joinParagraphs(
  pages: readonly PageLines[],
  measures: Measures,
): Steps<Paragraph[]> {
  const done: Paragraph[] = [];
  let open: OpenParagraph | undefined;
  // The notes under a paragraph that goes on at the next page come after it.
  let notes: Paragraph[] = [];
  const close = () => {
    if (open) done.push(withoutLongHeading(open));
    done.push(...notes);
    open = undefined;
    notes = [];
  };
  for (const page of pages) {
    const noteLines = findNotes(page.lines, measures.size);
    let note: OpenParagraph | undefined;
    for (const line of page.lines) {
      if (noteLines.has(line)) {
        if (note && !startsNote(note, line, page, measures))
          extend(note, line, page, measures);
        else notes.push((note = openParagraph("note", line, page, measures)));
        continue;
      }
      const kind = isHeading(line, measures.size) ? "heading" : "paragraph";
      if (open?.kind === kind && !startsParagraph(open, line, page, measures)) {
        extend(open, line, page, measures);
        continue;
      }
      close();
      open = openParagraph(kind, line, page, measures);
    }
    yield;
  }
  close();
  return done;
}

function openParagraph(
  kind: Block["kind"],
  line: Line,
  page: PageLines,
  { vocabulary, headings }: Measures,
): OpenParagraph {
  return {
    kind,
    text: withInitial(line, vocabulary),
    level: kind === "heading" ? headingLevel(line.size, headings) : undefined,
    page: page.page,
    y: line.y,
    lines: 1,
    last: line,
    lastPage: page,
    aligned: 1,
  };
}

function extend(
  open: OpenParagraph,
  line: Line,
  page: PageLines,
  { vocabulary }: Measures,
) {
  const aligned = Math.abs(indentOf(line) - indentOf(open.last)) < 1.5;
  open.text = joinLines(open.text, line.text, vocabulary);
  open.lines += 1;
  open.aligned = aligned ? open.aligned + 1 : 1;
  open.last = line;
  open.lastPage = page;
}

/** "I" + "l était" is one word, "A" + "man" are two. */
function withInitial(line: Line, vocabulary: Vocabulary): string {
  if (!line.initial) return line.text;
  const [word = ""] = /^[\p{L}’']+/u.exec(line.text) ?? [];
  const joined = wordKey(line.initial + word);
  const apart =
    /^[AÀIOÔY]$/u.test(line.initial) &&
    !vocabulary.has(joined) &&
    vocabulary.has(wordKey(word)) &&
    word.length > 1;
  return line.initial + (apart ? " " : "") + line.text;
}

/** A page in large letters is not one long heading. */
function withoutLongHeading(paragraph: Paragraph): Paragraph {
  return paragraph.kind === "heading" && paragraph.text.length > 200
    ? { ...paragraph, kind: "paragraph", level: undefined }
    : paragraph;
}

/** "Chapter 3 ........ 41", in a table of contents. "Well....." is speech. */
const LEADER =
  /(?:\s?[.·_]){4,}\s*(?:[a-z]-?)?(?:\d{1,4}|[ivxlc]{1,7})$|(?:\s?[.·_]){12,}$/i;

/**
 * The lines that are shown and not read aloud: the small ones under the text
 * of their column, and those of a table of contents.
 */
function findNotes(lines: readonly Line[], size: number): Set<Line> {
  const notes = new Set<Line>();
  for (const line of lines)
    if (line.text.length < 300 && LEADER.test(line.text)) notes.add(line);
  // A page with small text only is ordinary text: an annex, a letter.
  if (!lines.some((line) => line.size >= size * 0.88)) return notes;
  let column: Line | undefined;
  let under = true;
  for (const line of [...lines].reverse()) {
    if (line.left !== column?.left || line.right !== column.right) under = true;
    column = line;
    under &&= line.size < size * 0.88;
    if (under) notes.add(line);
  }
  return notes;
}

function startsNote(
  open: OpenParagraph,
  line: Line,
  page: PageLines,
  measures: Measures,
): boolean {
  if (
    /^(?:[[(]?\d{1,3}[\])]?[.\s]|[*†‡])/.test(line.text) &&
    !LEADER.test(line.text)
  )
    return !endsInWord(open);
  return (
    LEADER.test(open.last.text) || startsParagraph(open, line, page, measures)
  );
}

const BULLET = /^[•▪◦‣●○■□◆➢✓]\s*/u;

function endsInWord({ last }: OpenParagraph): boolean {
  return /[-\u2010\u00ad]$/.test(last.text);
}

function indentOf(line: Line): number {
  return line.x - line.left;
}

/** Whether a line opens a paragraph, or goes on with the one above. */
function startsParagraph(
  open: OpenParagraph,
  line: Line,
  page: PageLines,
  { size, spacing }: Measures,
): boolean {
  const { last } = open;
  const together = open.lastPage === page && last.left === line.left;
  const gap = last.y - line.y;
  if (open.kind === "heading")
    return (
      !together ||
      Math.abs(last.size - line.size) > 0.6 ||
      gap > last.size * 1.9
    );
  // Half a word: the other half is here.
  if (endsInWord(open) && /^\p{Ll}/u.test(line.text)) return false;
  if (isFull(open.text)) return true;
  if (line.initial || BULLET.test(line.text)) return true;
  if (together && gap > spacing * 1.35 && gap > size * 1.25) return true;
  const ended = SENTENCE_END.test(open.text.slice(-20));
  if (ended && SPEECH.test(line.text)) return true;
  if (ended && !together && endsHighOnPage(open)) return true;
  if (wasCutShort(last, line, ended)) return true;
  const indent = indentOf(line) - indentOf(last);
  // Lists of books have it the other way round: every line but the first.
  if (indent > size * 0.6) return ended || open.aligned > 1;
  if (indent < -size * 0.6) return ended && open.aligned > 1;
  // One line each, all of them indented: what several people say.
  return ended && open.lines === 1 && indentOf(line) > size * 0.6;
}

/** The last page of a chapter leaves its lower part empty. */
function endsHighOnPage({ last, lastPage }: OpenParagraph): boolean {
  return last.y - lastPage.bottom > lastPage.height * 0.4;
}

/** The first word of the next line would still have fitted in this one. */
function wasCutShort(last: Line, next: Line, ended: boolean): boolean {
  const room = last.right - last.end;
  const letter = (next.end - next.x) / Math.max(1, next.text.length);
  const word = (/^\S+/.exec(next.text)?.[0].length ?? 0) * letter;
  return ended
    ? room > word * 1.2 + last.size
    : room > word * 2 + last.size * 3;
}

/** Where a block starts. */
type Start = { page: number; y: number };

/** The block an entry of the table of contents points to. */
function findBlock(
  blocks: readonly Block[],
  starts: readonly Start[],
  { title, target }: { title: string; target: PdfPlace },
): number | undefined {
  const from = firstFrom(starts, target.page);
  if (from === starts.length) return undefined;
  const key = titleKey(title);
  let under: number | undefined;
  for (let at = from; starts[at]?.page === target.page; at += 1) {
    const text = titleKey(blocks[at]?.text.slice(0, 200) ?? "");
    if (text !== "" && ` ${key} `.includes(` ${text} `)) return at;
    if (key !== "" && ` ${text} `.startsWith(` ${key} `)) return at;
    const { y } = starts[at] ?? { y: 0 };
    if (target.top !== undefined && y <= target.top + 2) under ??= at;
  }
  return under ?? from;
}
