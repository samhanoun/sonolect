/**
 * From the pieces of text that a PDF draws, wherever it wants, to the lines
 * of a page in reading order.
 */

/** What pdf.js says about one piece. */
export type PdfItem = {
  str: string;
  dir: string;
  /** Scale and turn in the first four, then the place of the first letter. */
  transform: readonly number[];
  width: number;
  height: number;
};

export type Line = {
  text: string;
  /** The left and right ends; mirrored when the page reads from the right. */
  x: number;
  end: number;
  /** The baseline, from the bottom of the page. */
  y: number;
  size: number;
  /** The edges of its column. */
  left: number;
  right: number;
  /** A large first letter that stands before the text. */
  initial?: string;
  /** The raised numbers and signs in it, which can be those of notes. */
  marks?: string[];
};

export type PageLines = {
  page: number;
  bottom: number;
  height: number;
  lines: Line[];
};

/** Heads, feet and page numbers are in these parts of the height of a page. */
export const EDGE = 0.1;

type Box = readonly [number, number, number, number];

/** A piece of text with its letters upright. */
type Piece = {
  text: string;
  x: number;
  end: number;
  y: number;
  size: number;
  rightToLeft: boolean;
  /** A space was drawn before it, however narrow. */
  spaced: boolean;
};

/** Pieces that follow each other on one baseline without a wide gap. */
type Segment = {
  pieces: Piece[];
  x: number;
  end: number;
  y: number;
  size: number;
};

export function readPageLines(
  page: number,
  view: readonly number[],
  items: readonly PdfItem[],
): PageLines {
  const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = view;
  const turn = commonTurn(items);
  const box = turnBox([x0, y0, x1, y1], turn);
  const pieces = mirrorRightToLeft(uprightPieces(items, turn, box));
  const { initials, others } = splitInitials(pieces);
  const segments = joinSegments(others);
  const lines = inColumns(segments).flatMap(columnLines);
  attachInitials(lines, initials);
  return { page, bottom: box[1], height: box[3] - box[1], lines };
}

/** Quarter turns: 0 for upright text, 1 when it runs up the page. */
function turnOf(item: PdfItem): number | undefined {
  const [a = 1, b = 0] = item.transform;
  const turn = Math.atan2(b, a) / (Math.PI / 2);
  const whole = Math.round(turn);
  // A slanted stamp across the page is not part of the text.
  return Math.abs(turn - whole) < 0.1 ? (whole + 4) % 4 : undefined;
}

/** The turn of most letters: a landscape page is often a turned one. */
function commonTurn(items: readonly PdfItem[]): number {
  const letters = [0, 0, 0, 0];
  for (const item of items) {
    const turn = turnOf(item);
    if (turn !== undefined) letters[turn]! += item.str.trim().length;
  }
  return letters.indexOf(Math.max(...letters));
}

function turnPoint(x: number, y: number, turn: number): [number, number] {
  if (turn === 1) return [y, -x];
  if (turn === 2) return [-x, -y];
  if (turn === 3) return [-y, x];
  return [x, y];
}

function turnBox([x0, y0, x1, y1]: Box, turn: number): Box {
  const [ax, ay] = turnPoint(x0, y0, turn);
  const [bx, by] = turnPoint(x1, y1, turn);
  return [
    Math.min(ax, bx),
    Math.min(ay, by),
    Math.max(ax, bx),
    Math.max(ay, by),
  ];
}

function uprightPieces(
  items: readonly PdfItem[],
  turn: number,
  [left, bottom, right, top]: Box,
): Piece[] {
  const pieces: Piece[] = [];
  const drawn = new Map<string, Piece[]>();
  let spaced = false;
  for (const item of items) {
    if (item.str.trim() === "") {
      spaced ||= item.str !== "";
      continue;
    }
    if (turnOf(item) !== turn) continue;
    const [x, y] = turnPoint(
      item.transform[4] ?? 0,
      item.transform[5] ?? 0,
      turn,
    );
    const size = item.height || 1;
    const middle = x + item.width / 2;
    // Outside the page: the printer's marks.
    if (middle < left || middle > right || y < bottom || y > top) continue;
    const piece: Piece = {
      text: item.str,
      x,
      end: x + item.width,
      y,
      size,
      rightToLeft: item.dir === "rtl",
      spaced,
    };
    spaced = false;
    // Drawn twice, almost at the same place, to look bold.
    const twins = drawn.get(item.str) ?? [];
    if (twins.some((twin) => near(twin, piece, size * 0.15))) continue;
    if (twins.length < MOST_TWINS) twins.push(piece);
    drawn.set(item.str, twins);
    pieces.push(piece);
  }
  return pieces;
}

/** Enough for a page of words; a drawing made of dots has many more. */
const MOST_TWINS = 500;

function near(a: Piece, b: Piece, distance: number): boolean {
  return Math.abs(a.x - b.x) < distance && Math.abs(a.y - b.y) < distance;
}

/** A page in Arabic is read in a mirror: then every other rule holds. */
function mirrorRightToLeft(pieces: Piece[]): Piece[] {
  let letters = 0;
  for (const { text, rightToLeft } of pieces)
    letters += rightToLeft ? text.length : -text.length;
  if (letters <= 0) return pieces;
  return pieces.map((piece) => ({ ...piece, x: -piece.end, end: -piece.x }));
}

/** The large first letters of chapters, two lines high or more. */
function splitInitials(pieces: readonly Piece[]) {
  const usual = commonSize(pieces);
  const initials: Piece[] = [];
  const others: Piece[] = [];
  for (const piece of pieces) {
    const large =
      piece.size > usual * 1.8 &&
      /^[«“"]?\s?\p{Lu}[’']?$/u.test(piece.text.trim());
    (large ? initials : others).push(piece);
  }
  return { initials, others };
}

/** The size that most letters have, to half a point. */
export function commonSize(
  texts: Iterable<{ text: string; size: number }>,
): number {
  const letters = new Map<number, number>();
  for (const { text, size } of texts) {
    const key = Math.round(size * 2) / 2;
    letters.set(key, (letters.get(key) ?? 0) + text.length);
  }
  let common = 0;
  let most = 0;
  for (const [size, count] of letters)
    if (count > most) [common, most] = [size, count];
  return common || 1;
}

function joinSegments(pieces: readonly Piece[]): Segment[] {
  const segments: Segment[] = [];
  for (const piece of pieces) {
    const last = segments.at(-1);
    const size = Math.max(last?.size ?? 0, piece.size);
    const gap = piece.x - (last?.end ?? 0);
    if (
      last &&
      Math.abs(piece.y - last.y) <= size * 0.6 &&
      gap > -size * 0.5 &&
      gap < size
    ) {
      last.pieces.push(piece);
      last.end = Math.max(last.end, piece.end);
      last.size = size;
      continue;
    }
    const { x, end, y } = piece;
    segments.push({ pieces: [piece], x, end, y, size: piece.size });
  }
  return segments;
}

/** The segments of one height, whatever their column. */
type Row = { y: number; segments: Segment[] };

function toRows(segments: readonly Segment[]): Row[] {
  const rows: Row[] = [];
  for (const segment of [...segments].sort((a, b) => b.y - a.y)) {
    const row = rows.at(-1);
    if (row && row.y - segment.y <= segment.size * 0.5)
      row.segments.push(segment);
    else rows.push({ y: segment.y, segments: [segment] });
  }
  return rows;
}

/** Fewer lines side by side are a table or two dates, not columns. */
const COLUMN_ROWS = 5;

/**
 * The segments in groups, each to be read from top to bottom before the next
 * one: a title over the page, the left column, the right one.
 */
function inColumns(segments: Segment[], depth = 0): Segment[][] {
  const rows = toRows(segments);
  const gutter = depth < 3 ? findGutter(segments, rows) : undefined;
  if (!gutter) return segments.length > 0 ? [segments] : [];
  const groups: Segment[][] = [];
  const over = rows.slice(0, gutter.start).flatMap((row) => row.segments);
  if (over.length > 0) groups.push(...inColumns(over, depth + 1));
  const beside = rows
    .slice(gutter.start, gutter.end)
    .flatMap((row) => row.segments);
  groups.push(
    ...inColumns(
      beside.filter((one) => one.end <= gutter.x),
      depth + 1,
    ),
    ...inColumns(
      beside.filter((one) => one.end > gutter.x),
      depth + 1,
    ),
  );
  const under = rows.slice(gutter.end).flatMap((row) => row.segments);
  if (under.length > 0) groups.push(...inColumns(under, depth + 1));
  return groups;
}

/** No page in columns has more: these are the labels of a plan. */
const MOST_ROWS = 5_000;

/** Rows `start` to `end` (excluded) have text on both sides of `x`. */
type Gutter = { x: number; start: number; end: number };

function findGutter(
  segments: readonly Segment[],
  rows: readonly Row[],
): Gutter | undefined {
  if (rows.length < COLUMN_ROWS || rows.length > MOST_ROWS) return undefined;
  const size = commonSize(segments.flatMap((segment) => segment.pieces));
  const left = Math.min(...segments.map((one) => one.x));
  const right = Math.max(...segments.map((one) => one.end));
  const width = right - left;
  if (width < size * 20) return undefined;
  // A page can say that it is a kilometre wide.
  const step = Math.max(1, size / 4, width / 2_000);
  let best: (Gutter & { rows: number; until: number }) | undefined;
  for (let x = left + width * 0.2; x < left + width * 0.8; x += step) {
    const found = columnsAt(x, size, rows, left, right);
    if (!found) continue;
    if (best && found.rows === best.rows && x - best.until <= step * 1.5)
      best.until = x;
    else if (!best || found.rows > best.rows) best = { ...found, x, until: x };
  }
  return best && { ...best, x: (best.x + best.until) / 2 };
}

type Side = { rows: number; width: number };

/** The longest run of rows that leave a wide enough band around `x` empty. */
function columnsAt(
  x: number,
  size: number,
  rows: readonly Row[],
  left: number,
  right: number,
): { start: number; end: number; rows: number } | undefined {
  const band = size * 0.55;
  let best: { start: number; end: number; rows: number } | undefined;
  let start = 0;
  let before: Side = { rows: 0, width: 0 };
  let after: Side = { rows: 0, width: 0 };
  const close = (end: number) => {
    const count = Math.min(before.rows, after.rows);
    // Text fills its column; the cells of a table do not.
    const full =
      before.width > before.rows * (x - left) * 0.5 &&
      after.width > after.rows * (right - x) * 0.5;
    if (count >= COLUMN_ROWS && full && count > (best?.rows ?? 0))
      best = { start, end, rows: count };
    start = end + 1;
    before = { rows: 0, width: 0 };
    after = { rows: 0, width: 0 };
  };
  rows.forEach(({ segments }, at) => {
    if (segments.some((one) => one.x < x + band && one.end > x - band)) {
      close(at);
      return;
    }
    before = withRow(
      before,
      segments.filter((one) => one.end <= x),
    );
    after = withRow(
      after,
      segments.filter((one) => one.end > x),
    );
  });
  close(rows.length);
  return best;
}

function withRow(side: Side, segments: readonly Segment[]): Side {
  if (segments.length === 0) return side;
  const width = segments.reduce((sum, one) => sum + one.end - one.x, 0);
  return { rows: side.rows + 1, width: side.width + width };
}

/** The lines of one column, from top to bottom. */
function columnLines(segments: readonly Segment[]): Line[] {
  const lines = toRows(segments).map((row) =>
    lineFrom(row.segments.flatMap((segment) => segment.pieces)),
  );
  const size = commonSize(lines);
  const usual = lines.filter((line) => Math.abs(line.size - size) < 1);
  const left = commonLeft(usual, size);
  const right = commonRight(usual.length > 0 ? usual : lines);
  for (const line of lines) Object.assign(line, { left, right });
  return lines.filter((line) => line.text !== "");
}

/** Where most lines start; with few lines, where the first of them does. */
function commonLeft(lines: readonly Line[], size: number): number {
  const starts = lines.map((line) => line.x).sort((a, b) => a - b);
  const near = size * 0.3;
  const enough = Math.max(2, starts.length * 0.25);
  // The starts near this one are those from `first` until `end`.
  let first = 0;
  let end = 0;
  for (const [at, start] of starts.entries()) {
    while (first < at && start - (starts[first] ?? 0) >= near) first += 1;
    while (end < starts.length && (starts[end] ?? 0) - start < near) end += 1;
    if (end - first >= enough) return start;
  }
  return starts[0] ?? 0;
}

/** Where the longest lines end, but for one that sticks out. */
function commonRight(lines: readonly Line[]): number {
  const ends = lines.map((line) => line.end).sort((a, b) => b - a);
  return ends[Math.floor(ends.length * 0.08)] ?? 0;
}

/** Units and numbers keep their raised digit: "m²" is not a note. */
const NOT_BEFORE_NOTE = /(?:\d|(?:^|[\s\d])(?:[ckdhm]?m|km))$/;

function lineFrom(pieces: Piece[]): Line {
  const ordered = inReadingOrder(pieces);
  const size = commonSize(ordered);
  const main = ordered.filter((piece) => piece.size > size * 0.75);
  const y = (main[0] ?? ordered[0])?.y ?? 0;
  let text = "";
  let end = Number.NEGATIVE_INFINITY;
  let last: Piece | undefined;
  const marks: string[] = [];
  for (const piece of ordered) {
    const raised = piece.size < size * 0.8 && piece.y > y + size * 0.15;
    const mark =
      raised &&
      text !== "" &&
      /^(?:\d{1,3}|[*†‡])(?:[,\s]\d{1,3})*$/.test(piece.text.trim());
    if (mark) marks.push(...(piece.text.match(/\d+|[*†‡]/g) ?? []));
    if (!mark || NOT_BEFORE_NOTE.test(text)) {
      const gap = last
        ? Math.max(piece.x - last.end, last.x - piece.end)
        : Number.NEGATIVE_INFINITY;
      const apart =
        (gap > size * 0.2 || (piece.spaced && gap > 0)) && !/\s$/.test(text);
      text += (text !== "" && apart ? " " : "") + piece.text;
    }
    last = piece;
    end = Math.max(end, piece.end);
  }
  return {
    text: text.trim(),
    x: ordered[0]?.x ?? 0,
    end,
    y,
    size,
    left: 0,
    right: 0,
    ...(marks.length > 0 ? { marks } : {}),
  };
}

/**
 * From left to right, and in a mirrored page back again for the words in
 * Latin letters: an Arabic sentence has those from left to right.
 */
function inReadingOrder(pieces: Piece[]): Piece[] {
  const ordered = [...pieces].sort((a, b) => a.x - b.x);
  if (!ordered.some((piece) => piece.rightToLeft)) return ordered;
  const result: Piece[] = [];
  let latin: Piece[] = [];
  for (const piece of ordered) {
    if (piece.rightToLeft) {
      result.push(...latin.reverse(), piece);
      latin = [];
    } else latin.push(piece);
  }
  return [...result, ...latin.reverse()];
}

/** A large first letter goes before the first of the lines beside it. */
function attachInitials(lines: Line[], initials: readonly Piece[]) {
  for (const initial of initials) {
    const beside = lines.filter(
      (line) =>
        line.x > initial.x &&
        line.x < initial.end + initial.size &&
        line.y > initial.y - line.size * 0.5 &&
        line.y < initial.y + initial.size,
    );
    const [first] = beside.sort((a, b) => b.y - a.y);
    if (first && beside.length >= 2) {
      first.initial = initial.text.trim();
      first.x = first.left;
      continue;
    }
    const { text, x, end, y, size } = initial;
    const under = lines.findIndex((line) => line.y < y);
    lines.splice(under < 0 ? lines.length : under, 0, {
      text: text.trim(),
      x,
      end,
      y,
      size,
      left: x,
      right: end,
    });
  }
}

/** The first word of the next line would still have fitted in this one. */
export function wasCutShort(last: Line, next: Line, ended: boolean): boolean {
  const room = last.right - last.end;
  const letter = (next.end - next.x) / Math.max(1, next.text.length);
  const word = (/^\S+/.exec(next.text)?.[0].length ?? 0) * letter;
  return ended
    ? room > word * 1.2 + last.size
    : room > word * 2 + last.size * 3;
}
