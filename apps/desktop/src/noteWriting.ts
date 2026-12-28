/**
 * Writing a note: headings, bold, lists and boxes to tick are signs of
 * Markdown in a plain text. Each change is given as one replacement, so that
 * the web view can take it back with Ctrl+Z like anything typed.
 */

export type Edit = {
  /** What is replaced, and by what. */
  from: number;
  to: number;
  insert: string;
  /** What is selected afterwards. */
  select: readonly [number, number];
};

export type ListKind = "bullets" | "boxes";

/** "  - [ ] Milk": the indent, the sign, the box, and what is written. */
const ITEM = /^(\s*)(?:([-*+•])|(\d{1,3})([.)]))( +)(\[[ xX]\](?: +|$))?(.*)$/;
const HEADING = /^(\s{0,3})(#{1,6}) +/;
const LARGEST_HEADINGS = 3;

// A search from before the start would find a line break that is the first sign.
const lineStart = (text: string, at: number) =>
  at > 0 ? text.lastIndexOf("\n", at - 1) + 1 : 0;
const lineEnd = (text: string, at: number) => {
  const end = text.indexOf("\n", at);
  return end < 0 ? text.length : end;
};

/** Whole lines, from the one with `start` to the one with `end`. */
function linesAt(text: string, start: number, end: number) {
  const from = lineStart(text, start);
  // A selection that ends at the start of a line has nothing of it.
  const last = end > start && text[end - 1] === "\n" ? end - 1 : end;
  const to = lineEnd(text, Math.max(from, last));
  return { from, to, lines: text.slice(from, to).split("\n") };
}

/**
 * The item of a list in the line that begins at `from`. "24. December" is none:
 * a list begins with 1, or goes on from the item before. A date would be
 * counted on, or lose its day.
 */
function itemAt(text: string, from: number): RegExpExecArray | null {
  const item = ITEM.exec(text.slice(from, lineEnd(text, from)));
  const count = Number(item?.[3] ?? 0);
  if (!item || count <= 1) return item;
  const [, indent = "", , , dot] = item;
  for (let end = from - 1; end >= 0;) {
    const start = lineStart(text, end);
    const line = text.slice(start, end);
    const isPart = !line.trim() || /^\s*/.exec(line)![0].length > indent.length;
    if (!isPart) {
      const before = ITEM.exec(line);
      const goesOn =
        before?.[1] === indent &&
        before[4] === dot &&
        Number(before[3]) === count - 1;
      return goesOn ? item : null;
    }
    end = start - 1;
  }
  return null;
}

/**
 * Replaces the start of each line. The cursor stays with the letter it was
 * before, a selection covers the lines.
 */
function editLines(
  text: string,
  start: number,
  end: number,
  change: (line: string, index: number) => { had: string; gets: string },
): Edit {
  const { from, to, lines } = linesAt(text, start, end);
  const changes = lines.map((line, index) => ({
    line,
    ...change(line, index),
  }));
  const insert = changes
    .map(({ line, had, gets }) => gets + line.slice(had.length))
    .join("\n");
  if (start !== end)
    return { from, to, insert, select: [from, from + insert.length] };
  const { had, gets } = changes[0]!;
  const inLine = Math.max(gets.length, start - from + gets.length - had.length);
  return { from, to, insert, select: [from + inLine, from + inLine] };
}

/** Every line of the selection is an item of this kind, or none is one. */
export function toggleList(
  text: string,
  start: number,
  end: number,
  kind: ListKind,
): Edit {
  const { from, lines } = linesAt(text, start, end);
  let at = from;
  const items = lines.map((line) => {
    const item = itemAt(text, at);
    at += line.length + 1;
    return item;
  });
  // Empty lines between two parts stay what they are.
  const counts = (line: string) => lines.length === 1 || line.trim() !== "";
  const all = lines.every(
    (line, index) =>
      !counts(line) ||
      (items[index] && Boolean(items[index][6]) === (kind === "boxes")),
  );
  return editLines(text, start, end, (line, index) => {
    if (!counts(line)) return { had: "", gets: "" };
    const [
      ,
      indent = "",
      bullet = "",
      number = "",
      dot = "",
      gap = "",
      box = "",
    ] = items[index] ?? [];
    const sign = bullet + number + dot;
    const had = sign
      ? indent + sign + gap + box
      : (/^\s*/.exec(line)?.[0] ?? "");
    const before = sign ? indent : had;
    if (all) return { had, gets: before };
    // A numbered list with boxes keeps its numbers.
    const start = kind === "boxes" && sign ? sign : "-";
    return {
      had,
      gets: `${before}${start} ${kind === "boxes" ? "[ ] " : ""}`,
    };
  });
}

/** Another size with each press, and at last none. */
export function nextHeading(text: string, start: number, end: number): Edit {
  const { lines } = linesAt(text, start, end);
  const before = HEADING.exec(lines[0] ?? "")?.[2]?.length ?? 0;
  const next = before >= LARGEST_HEADINGS ? 0 : before + 1;
  return editLines(text, start, end, (line) => {
    if (lines.length > 1 && !line.trim()) return { had: "", gets: "" };
    const [had = "", indent = ""] = HEADING.exec(line) ?? [];
    return { had, gets: next ? `${indent}${"#".repeat(next)} ` : indent };
  });
}

/** The word the cursor is in. */
function wordAt(text: string, at: number): [number, number] {
  const before = /[\p{L}\p{N}'’-]*$/u.exec(text.slice(0, at))![0].length;
  const after = /^[\p{L}\p{N}'’-]*/u.exec(text.slice(at))![0].length;
  // Behind a word, the next one is meant.
  return before && after ? [at - before, at + after] : [at, at];
}

/** The bold parts of a line: where the two signs of each are. */
function boldIn(line: string): (readonly [number, number])[] {
  const pairs: (readonly [number, number])[] = [];
  let open: number | undefined;
  for (const { 0: stars, index } of line.matchAll(/\*{2,}/g)) {
    const end = index + stars.length;
    const opens = /\S/.test(line[end] ?? " ");
    // "**a****b**": one ends, and the next begins.
    const isTwo = stars.length > 3;
    if (open !== undefined && /\S/.test(line[index - 1]!)) {
      pairs.push([open, isTwo ? index : end - 2]);
      open = isTwo && opens ? end - 2 : undefined;
    } else if (opens) open = index;
  }
  return pairs;
}

const without = (line: string, signs: readonly number[]) =>
  [...signs]
    .sort((one, other) => other - one)
    .reduce((rest, at) => rest.slice(0, at) + rest.slice(at + 2), line);

/** Bold for the word at the cursor or for what comes, or no more. */
function toggleBoldAt(text: string, at: number): Edit {
  const start = lineStart(text, at);
  const line = text.slice(start, lineEnd(text, at));
  const cursor = at - start;
  const around = boldIn(line).find(
    ([open, close]) => open + 2 <= cursor && cursor <= close,
  );
  const [from, to] = around
    ? [start + around[0], start + around[1] + 2]
    : wordAt(text, at);
  const inside = text.slice(from, to);
  if (around)
    return { from, to, insert: inside.slice(2, -2), select: [at - 2, at - 2] };
  if (text.slice(at - 2, at) === "**" && text.slice(at, at + 2) === "**")
    return { from: at - 2, to: at + 2, insert: "", select: [at - 2, at - 2] };
  return { from, to, insert: `**${inside}**`, select: [at + 2, at + 2] };
}

/**
 * Bold for what is selected, for the word at the cursor, or for what comes.
 * Bold ends with the line, so each has signs of its own: if every one is bold
 * already, none is afterwards.
 */
export function toggleBold(text: string, start: number, end: number): Edit {
  if (start === end) return toggleBoldAt(text, start);
  const nothing: Edit = {
    from: start,
    to: start,
    insert: "",
    select: [start, end],
  };
  // The blanks around it stay outside, or it would not be bold.
  while (start < end && /\s/.test(text[start]!)) start += 1;
  while (end > start && /\s/.test(text[end - 1]!)) end -= 1;
  const { from, to, lines } = linesAt(text, start, end);
  let at = from;
  const parts = lines.map((line) => {
    const item = ITEM.exec(line);
    const sign = item
      ? line.length - item[7]!.length
      : (HEADING.exec(line)?.[0].length ?? 0);
    let first = Math.max(start - at, sign);
    let last = Math.min(end - at, line.length);
    while (first < last && /\s/.test(line[first]!)) first += 1;
    while (last > first && /\s/.test(line[last - 1]!)) last -= 1;
    at += line.length + 1;
    const pairs = boldIn(line);
    // Half of a sign is all of it.
    for (const mark of pairs.flat()) {
      if (first === mark + 1) first = mark;
      if (last === mark + 1) last = mark + 2;
    }
    const around = pairs.find(
      ([open, close]) => open <= first && last <= close + 2,
    );
    return { line, first, last, pairs, around };
  });
  const said = parts.filter(({ first, last }) => first < last);
  if (!said.length) return nothing;
  const all = said.every(({ around }) => around);
  let done = "";
  let select: readonly [number, number] | undefined;
  for (const [index, part] of parts.entries()) {
    const { line, first, last, pairs, around } = part;
    let becomes = line;
    let [begin, stop] = [first, last];
    if (first < last && all && around) {
      becomes = without(line, around);
      begin -= around[0] < first ? 2 : 0;
      stop -= (around[0] < last ? 2 : 0) + (around[1] < last ? 2 : 0);
    } else if (first < last && !around) {
      // What is bold in it already is part of one that is longer.
      const isIn = (place: number) =>
        pairs.some(([open, close]) => open + 2 <= place && place <= close);
      const inside = without(
        line.slice(first, last),
        pairs
          .flat()
          .filter((mark) => first <= mark && mark < last)
          .map((mark) => mark - first),
      );
      const bold = `${isIn(first) ? "" : "**"}${inside}${isIn(last) ? "" : "**"}`;
      becomes = line.slice(0, first) + bold + line.slice(last);
      stop = first + bold.length;
    }
    const place = from + done.length;
    if (first < last)
      select = [
        // With the sign of the list, if that was selected too.
        select?.[0] ?? (start < place + first ? start : place + begin),
        place + stop,
      ];
    done += becomes + (index < parts.length - 1 ? "\n" : "");
  }
  return { from, to, insert: done, select: select ?? [start, end] };
}

/**
 * Enter in a list: the next item, or the end of the list if this one is
 * empty. Nothing outside of a list: there it is an Enter like any other, also
 * after a line that begins with a date.
 */
export function enterInList(
  text: string,
  start: number,
  end: number,
): Edit | undefined {
  const from = lineStart(text, start);
  const line = text.slice(from, lineEnd(text, end));
  if (lineStart(text, end) !== from) return undefined;
  const item = itemAt(text, from);
  if (!item) return undefined;
  const [
    ,
    indent = "",
    bullet = "",
    number = "",
    dot = "",
    gap = "",
    box = "",
    said = "",
  ] = item;
  const sign = indent + bullet + number + dot + gap + box;
  // The cursor is still before what is written in it.
  const written = said ? sign : sign.trimEnd();
  if (start - from < written.length) return undefined;
  if (!said.trim() && start === end)
    return { from, to: from + line.length, insert: "", select: [from, from] };
  const next = (count: number) =>
    `${indent}${bullet || `${count}${dot}`}${gap}${box ? "[ ] " : ""}`;
  const insert = `\n${next(Number(number) + 1)}`;
  const at = start + insert.length;
  if (bullet) return { from: start, to: end, insert, select: [at, at] };
  // The numbers after it go on from there, as far as they did before. Another
  // number means something: the day of a date, or a list that begins there.
  let to = lineEnd(text, end);
  let rest = text.slice(end, to);
  for (let count = Number(number) + 2; to < text.length; count += 1) {
    const stop = lineEnd(text, to + 1);
    const other = ITEM.exec(text.slice(to + 1, stop));
    if (other?.[1] !== indent || other[4] !== dot) break;
    if (Number(other[3]) !== count - 1) break;
    rest += `\n${indent}${count}${dot}${other[5]}${other[6] ?? ""}${other[7]}`;
    to = stop;
  }
  return { from: start, to, insert: insert + rest, select: [at, at] };
}

/** The text with the box in this line ticked, or empty again. */
export function tickBox(text: string, line: number): string {
  const lines = text.split("\n");
  const before = lines[line];
  if (before === undefined) return text;
  lines[line] = before.replace(
    /^(\s*(?:[-*+•]|\d{1,3}[.)])\s+\[)([ xX])(?=\])/,
    (_all, start: string, sign: string) => start + (sign === " " ? "x" : " "),
  );
  return lines.join("\n");
}

/** What makes one text of another: no more than what differs. */
export function difference(
  before: string,
  after: string,
): Pick<Edit, "from" | "to" | "insert"> {
  // Both halves of an emoji belong together.
  const isHalf = (text: string, at: number) =>
    /^[\uDC00-\uDFFF]/.test(text.slice(at, at + 1)) &&
    /[\uD800-\uDBFF]$/.test(text.slice(0, at).slice(-1));
  const most = Math.min(before.length, after.length);
  let from = 0;
  while (from < most && before[from] === after[from]) from += 1;
  if (isHalf(before, from) || isHalf(after, from)) from -= 1;
  let end = 0;
  while (
    end < most - from &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  )
    end += 1;
  if (isHalf(before, before.length - end) || isHalf(after, after.length - end))
    end -= 1;
  return {
    from,
    to: before.length - end,
    insert: after.slice(from, after.length - end),
  };
}

/**
 * Does it in the field, as if it was typed. `write` is for a web view that
 * cannot: there it is not taken back with Ctrl+Z.
 */
export function applyEdit(
  field: HTMLTextAreaElement,
  { from, to, insert, select }: Edit,
  write: (text: string) => void,
): void {
  if (document.activeElement !== field) field.focus();
  if (field.value.slice(from, to) !== insert) {
    field.setSelectionRange(from, to);
    const done = insert
      ? document.execCommand("insertText", false, insert)
      : document.execCommand("delete");
    if (!done) {
      field.setRangeText(insert, from, to);
      write(field.value);
    }
  }
  field.setSelectionRange(...select);
}
