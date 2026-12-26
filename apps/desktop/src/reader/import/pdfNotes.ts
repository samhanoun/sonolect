import { SENTENCE_END } from "./blocks";
import { EDGE, wasCutShort, type Line, type PageLines } from "./pdfLayout";

/** "Chapter 3 ........ 41", in a table of contents. "Well....." is speech. */
const LEADER =
  /(?:\s?[.·_]){4,}\s*(?:[a-z]-?)?(?:\d{1,4}|[ivxlc]{1,7})$|(?:\s?[.·_]){12,}$/i;

export function isInContents(line: Line): boolean {
  return line.text.length < 300 && LEADER.test(line.text);
}

/** The mark a note starts with: "1. ", "[1]", "¹", "1Text" or "*". */
const NOTE_MARK =
  /^(?:[[(]?(\d{1,3})(?!\d|[.,]\d)[\])]?|([*†‡§]{1,3})|([¹²³⁰⁴-⁹]{1,3}))/;

/**
 * The marks in the middle of a text: a sign, a raised number, one between
 * brackets, or one that touches the word before it. Not the end of "2.1",
 * "2,1" or "8:30".
 */
const MARKS_IN_TEXT =
  /[*†‡§]{1,3}|[¹²³⁰⁴-⁹]{1,3}|(?<=[[(])\d{1,3}(?=[\])])|(?<=[\p{Ll}.,;:!?…»”"’)])(?<!\d[.,:])\d{1,3}(?![\d\p{L}])/gu;

/**
 * The lines that are shown and not read aloud: the notes under the text of
 * their column, and the lines of a table of contents. Small letters are not
 * enough: a quotation, a table or a program at the end of a page has them
 * too, and must be read.
 */
export function findNotes(
  page: PageLines,
  {
    before,
    spacing,
    size,
  }: { before: Line | undefined; spacing: number; size: number },
): Set<Line> {
  const { lines } = page;
  const notes = new Set(lines.filter(isInContents));
  // A page with small text only is ordinary text: an annex, a letter.
  if (lines.every((line) => isSmall(line, size))) return notes;
  let called: Set<string> | undefined;
  let last = before && isInContents(before) ? undefined : before;
  for (const column of columnsOf(lines)) {
    const small = smallLinesUnder(column, size);
    const [first] = small;
    if (!first) continue;
    const all =
      (last && noteGoesOn(last, first)) ||
      isFoot(page, column, small.length, spacing);
    called ??= marksIn(lines);
    const from = all
      ? 0
      : small.findIndex((line) => called?.has(noteMark(line) ?? ""));
    if (from < 0) continue;
    for (const line of small.slice(from)) notes.add(line);
    last = small.at(-1);
  }
  return notes;
}

function isSmall(line: Line, size: number): boolean {
  return line.size < size * 0.88;
}

function columnsOf(lines: readonly Line[]): Line[][] {
  const columns: Line[][] = [];
  for (const line of lines) {
    const column = columns.at(-1);
    if (column?.[0]?.left === line.left && column[0].right === line.right)
      column.push(line);
    else columns.push([line]);
  }
  return columns;
}

function smallLinesUnder(column: readonly Line[], size: number): Line[] {
  let from = column.length;
  while (from > 0 && isSmall(column[from - 1]!, size)) from -= 1;
  return column.slice(from);
}

/** The address of a company, at the very end of a page and far from the text. */
function isFoot(
  { bottom, height }: PageLines,
  column: readonly Line[],
  small: number,
  spacing: number,
): boolean {
  const first = column.at(-small);
  const above = column.at(-small - 1);
  return (
    !!first &&
    first.y < bottom + height * EDGE &&
    (small === column.length || (above?.y ?? 0) - first.y > spacing * 2.5)
  );
}

/** A long note ends under the text of the next page. */
function noteGoesOn(last: Line, first: Line): boolean {
  return (
    !SENTENCE_END.test(last.text) &&
    noteMark(first) === undefined &&
    (/^\p{Ll}/u.test(first.text) || !wasCutShort(last, first, false))
  );
}

function noteMark({ text }: Line): string | undefined {
  const found = NOTE_MARK.exec(text);
  return (found?.[1] ?? found?.[2] ?? found?.[3])?.normalize("NFKC");
}

/** Whether a line starts with a mark that is in the text of its page. */
export function isCalledNote(line: Line, lines: readonly Line[]): boolean {
  const mark = noteMark(line);
  return mark !== undefined && marksIn(lines).has(mark);
}

/** The marks of the notes that a page calls. */
function marksIn(lines: readonly Line[]): Set<string> {
  const marks = new Set<string>();
  for (const { text, marks: raised } of lines) {
    // Not the one it starts with: a note does not call itself.
    const rest = text.replace(NOTE_MARK, "");
    for (const mark of [
      ...(raised ?? []),
      ...(rest.match(MARKS_IN_TEXT) ?? []),
    ])
      marks.add(mark.normalize("NFKC"));
  }
  return marks;
}
