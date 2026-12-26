import { SENTENCE_END } from "./blocks";
import { isNumberedTitle, plainNumber, titleKey } from "./headings";
import { EDGE, wasCutShort, type Line, type PageLines } from "./pdfLayout";
import { isCalledNote } from "./pdfNotes";
import type { Steps } from "./steps";

const PAGE_NUMBER =
  /^[\s|—–-]*(?:page\s*|p\.\s*)?(\d{1,4}|[ivxlc]{1,7})(?:\s*(?:\/|sur|of|von|de|di|van)\s*\d{1,4})?[\s|—–-]*$/iu;

/** A title that the file gives apart from its text: its own, or a chapter's. */
export type KnownTitle = {
  title: string;
  /** Where the chapter starts. */
  page?: number;
};

type EdgeLine = {
  line: Line;
  page: number;
  /** All those of its page. */
  lines: readonly Line[];
  key: string;
  /** Inside the top or the bottom part, and not only the first or last line. */
  inside: boolean;
  first: boolean;
  /** Just over a line in large letters. */
  overTitle: boolean;
};

/** What says whether a line is around the text or a part of it. */
type Clues = {
  /** The size of ordinary text. */
  size: number;
  /** For each line, those like it at the same height on close pages. */
  like: ReadonlyMap<EdgeLine, readonly EdgeLine[]>;
  /** The lines between the two halves of a sentence. */
  inSentence: ReadonlySet<EdgeLine>;
  /** How far the numbers in those are from the pages of the file. */
  headOffsets: ReadonlySet<number>;
  /** The same for the numbers that stand alone. */
  offsets: ReadonlySet<number>;
  titles: Titles;
};

type Titles = {
  /** The keys of all of them, and of those in large letters. */
  known: ReadonlySet<string>;
  large: ReadonlySet<string>;
  /** The lines that chapters start with. */
  starts: ReadonlySet<Line>;
};

/** Drops what is printed on every page around the text. */
export function* removeRunningLines(
  pages: readonly PageLines[],
  size: number,
  titles: readonly KnownTitle[],
): Steps<void> {
  const edges = pages.flatMap((page) => edgeLines(page, size));
  yield;
  const like = yield* findLikeLines(edges);
  const inSentence = findInSentence(pages, like, size);
  yield;
  const clues: Clues = {
    size,
    like,
    inSentence,
    headOffsets: commonOffsets(inSentence, numbersAtEnds, 2),
    offsets: commonOffsets(edges, (text) => [pageNumberOf(text)], 3),
    titles: findTitles(pages, size, titles),
  };
  const dropped = new Set<Line>();
  for (const edge of edges) {
    if (
      !clues.titles.starts.has(edge.line) &&
      (isRepeated(edge, clues) ||
        isPageNumber(edge, clues) ||
        isHeadOfChapter(edge, clues, edge.page === pages[0]?.page))
    )
      dropped.add(edge.line);
    yield;
  }
  for (const page of pages)
    page.lines = page.lines.filter((line) => !dropped.has(line));
}

function edgeLines(
  { page, bottom, height, lines }: PageLines,
  size: number,
): EdgeLine[] {
  const top = Math.max(...lines.map((line) => line.y));
  const low = Math.min(...lines.map((line) => line.y));
  return lines.flatMap((line, at) => {
    const place = (line.y - bottom) / height;
    const inside = place < EDGE || place > 1 - EDGE;
    const first = line.y === top;
    if (!inside && !first && line.y !== low) return [];
    if (endsSentence(line, lines[at - 1], size)) return [];
    const key = line.text
      .toLowerCase()
      .replace(/\d+|(?<!\p{L})[ivxlc]+(?!\p{L})/gu, "#")
      .replace(/\s+/g, " ");
    const next = lines[at + 1];
    const gap = line.y - (next?.y ?? 0);
    const overTitle =
      !!next && isLarge(next, size) && gap > 0 && gap < next.size * 3;
    return [{ line, page, lines, key, inside, first, overTitle }];
  });
}

/** The last words of a page, right under the line they go on from. */
function endsSentence(
  line: Line,
  above: Line | undefined,
  size: number,
): boolean {
  const gap = (above?.y ?? 0) - line.y;
  return (
    !!above &&
    gap > 0 &&
    gap < line.size * 2 &&
    Math.abs(line.size - above.size) < size * 0.05 &&
    Math.abs(line.x - above.x) < size * 3 &&
    goesOnOver(above, line, size)
  );
}

function isLarge(line: Line, size: number): boolean {
  return line.size > size * 1.15;
}

/** More of them say nothing new. */
const MOST_LIKE = 50;

/** The lines that only differ by their numbers, at the same height. */
function* findLikeLines(
  edges: readonly EdgeLine[],
): Steps<Map<EdgeLine, EdgeLine[]>> {
  const byKey = new Map<string, EdgeLine[]>();
  for (const edge of edges) {
    const same = byKey.get(edge.key);
    if (same) same.push(edge);
    else byKey.set(edge.key, [edge]);
  }
  const like = new Map<EdgeLine, EdgeLine[]>();
  for (const edge of edges) {
    const same = byKey.get(edge.key) ?? [];
    const found: EdgeLine[] = [];
    // They are in the order of the pages.
    for (let at = firstFrom(same, edge.page - 10); at < same.length; at += 1) {
      const other = same[at];
      if (!other || other.page > edge.page + 10) break;
      if (Math.abs(other.line.y - edge.line.y) <= 4) found.push(other);
      if (found.length === MOST_LIKE) break;
    }
    like.set(edge, found);
    yield;
  }
  return like;
}

/** The first one on this page or after it, in a list in page order. */
export function firstFrom(
  places: readonly { page: number }[],
  page: number,
): number {
  let low = 0;
  let high = places.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((places[middle]?.page ?? 0) < page) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * The lines at the top and at the bottom of pages where the text goes on from
 * one page to the next as if they were not there: a title never does that.
 */
function findInSentence(
  pages: readonly PageLines[],
  like: ReadonlyMap<EdgeLine, readonly EdgeLine[]>,
  size: number,
): Set<EdgeLine> {
  const around = new Map<Line, EdgeLine>();
  for (const [edge, same] of like)
    if (same.length >= 3 || PAGE_NUMBER.test(edge.line.text))
      around.set(edge.line, edge);
  const found = new Set<EdgeLine>();
  let before: PageLines | undefined;
  let last: Line | undefined;
  for (const page of pages) {
    const text = page.lines.filter(
      (line) => !around.has(line) && line.size >= size * 0.88,
    );
    if (before && last && text[0] && goesOnOver(last, text[0], size)) {
      addHalf(before, false);
      addHalf(page, true);
    }
    before = page;
    last = text.at(-1);
  }
  return found;

  function addHalf({ bottom, height, lines }: PageLines, upper: boolean) {
    for (const line of lines) {
      const edge = around.get(line);
      if (edge && line.y > bottom + height / 2 === upper) found.add(edge);
    }
  }
}

/** Not "a) " or "b. ": exercises start with those, after any other line. */
const GOES_ON = /^[«“"(]?\s?(?!\p{L}[).])[\p{Ll}\p{Lo}]/u;

function goesOnOver(last: Line, next: Line, size: number): boolean {
  return (
    !isLarge(last, size) &&
    !isLarge(next, size) &&
    !SENTENCE_END.test(last.text) &&
    !/[。！？]$/.test(last.text) &&
    GOES_ON.test(next.text) &&
    !wasCutShort(last, next, false)
  );
}

/** The numbers a line starts or ends with, where the one of the page can be. */
function numbersAtEnds(text: string): number[] {
  const numbers = [
    /^\d{1,4}(?!\d)/.exec(text)?.[0],
    /(?<!\d)(\d{1,4})(?:\s*(?:\/|sur|of|von|de|di|van)\s*\d{1,4})?$/iu.exec(
      text,
    )?.[1],
  ];
  return numbers.flatMap((number) => (number ? [Number(number)] : []));
}

function pageNumberOf(text: string): number {
  const number = PAGE_NUMBER.exec(text)?.[1];
  if (!number) return Number.NaN;
  return /^\d/.test(number) ? Number(number) : plainNumber(number);
}

/** How far the printed numbers are from the pages of the file. */
function commonOffsets(
  edges: Iterable<EdgeLine>,
  numbersIn: (text: string) => number[],
  least: number,
): Set<number> {
  const times = new Map<number, number>();
  for (const { line, page } of edges)
    for (const number of new Set(numbersIn(line.text))) {
      const offset = number - page;
      if (!Number.isNaN(offset))
        times.set(offset, (times.get(offset) ?? 0) + 1);
    }
  return new Set(
    [...times].flatMap(([offset, count]) => (count >= least ? [offset] : [])),
  );
}

function findTitles(
  pages: readonly PageLines[],
  size: number,
  titles: readonly KnownTitle[],
): Titles {
  const known = new Set(titles.map(({ title }) => titleKey(title)));
  const large = new Set<string>();
  for (const { lines } of pages)
    for (const line of lines)
      if (isLarge(line, size)) large.add(titleKey(line.text));
  for (const key of large) known.add(key);
  known.delete("");
  const starts = new Set<Line>();
  const byPage = new Map(pages.map(({ page, lines }) => [page, lines]));
  for (const { title, page } of titles) {
    const start = startOfChapter(titleKey(title), byPage.get(page ?? 0) ?? []);
    if (start) starts.add(start);
  }
  return { known, large, starts };
}

/** The title may go on in the next line. A head can be over it: it is small. */
function startOfChapter(
  title: string,
  lines: readonly Line[],
): Line | undefined {
  let start: Line | undefined;
  for (const line of lines) {
    if (line.size <= (start?.size ?? 0) || line.text.length > title.length * 2)
      continue;
    const key = titleKey(line.text);
    if (/\p{L}/u.test(key) && `${title} `.startsWith(`${key} `)) start = line;
  }
  return start;
}

/** The same text at the same height on three pages that are close. */
function isRepeated(
  edge: EdgeLine,
  { size, like, inSentence, headOffsets }: Clues,
): boolean {
  const { text } = edge.line;
  const same = like.get(edge) ?? [];
  if (same.length < 3) return false;
  // "2. Ibid." and "4. Ibid.", under the text of their pages.
  const small = edge.line.size < size * 0.95;
  if (small && !edge.first && isCalledNote(edge.line, edge.lines)) return false;
  if (same.filter((one) => one.line.text === text).length >= 3) return true;
  // Only the numbers differ. "The old sailor 12" is over the page 12, but
  // "Exercise 3" can be the title of the third page and must be read.
  if (showsPage(edge, same) || countsPages(edge, same)) return true;
  const cutting = same.filter((one) => inSentence.has(one)).length;
  if (cutting >= 2 && cutting >= same.length / 4)
    return (
      inSentence.has(edge) ||
      numbersAtEnds(text).some((number) => headOffsets.has(number - edge.page))
    );
  if (!small) return false;
  const numbers = edge.key.split("#").length - 1;
  return numbers > 1 || !(edge.overTitle || isNumberedTitle(text));
}

/** On fewer pages, the number can be the one of a short text on its own page. */
const MANY_PAGES = 8;

/** Whether these lines count the pages, and are not the titles of texts. */
function countsPages(edge: EdgeLine, same: readonly EdgeLine[]): boolean {
  if (isNumberedTitle(edge.line.text)) return false;
  return numbersAtEnds(edge.line.text).some((number) => {
    const isPage = ({ line, page }: EdgeLine) =>
      numbersAtEnds(line.text).includes(number - edge.page + page);
    return same.filter(isPage).length >= MANY_PAGES;
  });
}

/** Whether these lines have the number of their page, and say that it is. */
function showsPage(edge: EdgeLine, same: readonly EdgeLine[]): boolean {
  const offset = shownPage(edge.line) - edge.page;
  return (
    same.filter((one) => shownPage(one.line) - one.page === offset).length >= 3
  );
}

/** "Page 12", "12 | The sea", or a 12 at the other end of a long line. */
function shownPage({ text, x, end, size }: Line): number {
  const number =
    /(?<!\p{L})(?:page|p\.|seite|página|pagina)\s*(\d{1,4})/iu.exec(text) ??
    /^(\d{1,4})\s*[|•]/.exec(text) ??
    /[|•]\s*(\d{1,4})$/.exec(text) ??
    (end - x > text.length * size * 1.2
      ? (/^(\d{1,4})\s/.exec(text) ?? /\s(\d{1,4})$/.exec(text))
      : undefined);
  return number ? Number(number[1]) : Number.NaN;
}

/** A number at the top, or a large one, can also be the one of a chapter. */
function isPageNumber(edge: EdgeLine, { offsets, size }: Clues): boolean {
  if (!PAGE_NUMBER.test(edge.line.text)) return false;
  const large = isLarge(edge.line, size);
  // Chapter 1 often opens page 1.
  if (large && edge.first) return false;
  if (offsets.has(pageNumberOf(edge.line.text) - edge.page)) return true;
  return !large && (edge.inside || !edge.first);
}

/** The title of a short chapter is over one or two of its pages only. */
function isHeadOfChapter(
  { line, page, inside }: EdgeLine,
  { size, headOffsets, titles }: Clues,
  onFirstPage: boolean,
): boolean {
  if (!inside || isLarge(line, size)) return false;
  const text = line.text.replace(/^\d+\s|\s\d+$/g, "");
  const key = titleKey(text);
  if (!titles.known.has(key)) return false;
  // Nothing larger has the title of the document: this line is the title.
  if (onFirstPage && !titles.large.has(key)) return false;
  // "Exercise 3", in a document that is called "Exercise".
  return (
    text === line.text ||
    line.size < size * 0.95 ||
    numbersAtEnds(line.text).some((number) => headOffsets.has(number - page))
  );
}
