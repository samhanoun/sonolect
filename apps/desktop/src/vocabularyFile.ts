/**
 * The dictionary and the snippets as files: written for a spreadsheet and for
 * Wispr Flow, and read from those, from OpenFlow, from OpenWhispr, from a
 * plain list and from any table.
 */
import {
  formsOf,
  openDictionary,
  type RowState,
  type WordRow,
} from "./dictionaryForms";
import { htmlToText, looksFormatted } from "./htmlText";
import {
  normalizeDictionaryEntry,
  normalizeSnippet,
  type DictionaryEntry,
  type Snippet,
} from "./wisprWorkflow";

export const LARGEST_FILE = 10 * 1024 * 1024;
/** What the app stays fast with. */
export const MOST_ENTRIES = 5000;
const LONGEST_WORD = 120;
const LONGEST_BODY = 4000;
/** With its formatting, which takes more room than the words in it. */
const LONGEST_FORMATTED = 5 * LONGEST_BODY;

export type { WordRow };
export type SnippetRow = Pick<Snippet, "trigger" | "body">;

/** Where a table keeps what is read from it. */
export type Columns = {
  /** The word, or what a snippet is called. */
  first: number;
  /** What is heard in its place, or the text of a snippet. */
  second: number | undefined;
  /** Whether the first line names the columns. */
  heading: boolean;
};

/** What a file holds, before it is compared with what is there. */
export type ReadRows<Row> = {
  rows: Row[];
  /** Lines that are no entry: too long, or not understood. */
  skipped: number;
  /** A table of several columns, and those that were read. */
  table?: { cells: string[][]; width: number; columns: Columns };
  /** Whether some texts carry formatting, as a web page does. */
  formatted?: boolean;
};

export type ReadOptions = {
  /** Those the user chose, where the first guess was wrong. */
  columns?: Columns | undefined;
  /** Leave the formatting of a text as it is written. */
  keepTags?: boolean | undefined;
};

/** Reads the bytes of a text file, whatever program wrote it. */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe)
    return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff)
    return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // What Excel writes on Windows in Western Europe.
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** The rows of a table, with the quotes a spreadsheet puts around a cell. */
function readTable(content: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  /** Whether the cell holds nothing yet, or spaces. */
  let blank = true;
  let quoted = false;
  const endCell = () => {
    row.push(cell);
    cell = "";
    blank = true;
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };
  for (let at = 0; at < content.length; at += 1) {
    const character = content[at]!;
    if (quoted) {
      if (character !== '"') cell += character;
      else if (content[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else quoted = false;
    } else if (character === '"' && blank) {
      quoted = true;
      blank = false;
      cell = "";
    } else if (character === separator) endCell();
    else if (character === "\n") endRow();
    else if (character !== "\r") {
      cell += character;
      if (character.trim()) blank = false;
    }
  }
  if (cell || row.length) endRow();
  return rows
    .map((cells) => cells.map(withoutGuard))
    .filter((cells) => cells.some(Boolean));
}

/** A cell that starts like a formula is written with a quote mark before it. */
const FORMULA = /^[=+\-@]/;
const withoutGuard = (cell: string) => cell.trim().replace(/^'(?=[=+\-@])/, "");

/** French and German spreadsheets separate cells with a semicolon. */
function separatorOf(content: string): string {
  const line = content.slice(0, content.search(/\r?\n|$/));
  return ["\t", ";", ","].find((separator) => line.includes(separator)) ?? ",";
}

/** What other apps and spreadsheets call each column, the surest first. */
const WRITTEN = (
  "correction replacement written output to correct correction écrit " +
  "remplacement orthographe word words term vocabulary phrase spelling mot " +
  "mots terme text texte"
).split(" ");
const HEARD = (
  "misspelling misspellings spoken heard from original variants aliases " +
  "alias soundslike soundsas sounds entendu variantes phrase word mot"
).split(" ");
const TRIGGER = (
  "trigger shortcut abbreviation keyword déclencheur raccourci name nom " +
  "phrase from key find title titre"
).split(" ");
const BODY = (
  "body text snippet expansion replacement content value replace to texte " +
  "contenu remplacement"
).split(" ");
const nameOf = (cell: string) => cell.toLowerCase().replace(/[\s_-]+/g, "");
const HEADINGS = new Set([...WRITTEN, ...HEARD, ...TRIGGER, ...BODY]);
/** Over a plain list, where "from" or "title" may well be a word. */
const OVER_A_LIST = /^(?:words?|vocabulary|phrase|term|mots?)$/;
const isHeading = (row: readonly string[], width: number) => {
  const names = row.filter(Boolean).map(nameOf);
  if (width < 2) return names.every((name) => OVER_A_LIST.test(name));
  // A table of many columns has some that nobody here has heard of.
  return width > 2
    ? names.filter((name) => HEADINGS.has(name)).length >= 2
    : names.every((name) => HEADINGS.has(name));
};
/** One cell can hold several ways to hear a word, in a larger table too. */
const HOLDS_SEVERAL =
  /^(?:soundslike|aliases|variants|variantes|misspellings)$/;

const ARROW = /->|=>|→/;

function cellsOf(content: string): string[][] {
  const lines = content.split(/\r?\n/).filter((line) => line.trim());
  // "sono lect -> Sonolect", all the way through.
  const rows = lines.every((line) => ARROW.test(line))
    ? lines.map((line) => line.split(ARROW).map((cell) => cell.trim()))
    : readTable(content, separatorOf(content));
  // "Ada, Grace, Linus" on one line is a list, not a row.
  return rows.length === 1 && rows[0]!.length > 2
    ? rows[0]!.filter(Boolean).map((word) => [word])
    : rows;
}

/** How many columns most lines have, and two at least when some have. */
function widthOf(cells: readonly string[][]): number {
  const counts = new Map<number, number>();
  for (const row of cells) {
    let width = row.length;
    while (width && !row[width - 1]) width -= 1;
    counts.set(width, (counts.get(width) ?? 0) + 1);
  }
  const [most = 1] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [];
  return counts.size > 1 ? Math.max(2, most) : most;
}

/** A column with one of these names, the first name that is there. */
function named(
  headings: readonly string[],
  names: readonly string[],
  but?: number,
): number | undefined {
  for (const name of names) {
    const at = headings.findIndex(
      (heading, column) => heading === name && column !== but,
    );
    if (at >= 0) return at;
  }
  return undefined;
}

/**
 * The columns to begin with: by their names, or else as Wispr Flow has them,
 * what is said and then what to write.
 */
function guessed(
  cells: readonly string[][],
  width: number,
  kind: "words" | "snippets",
): Columns {
  const heading = cells[0] !== undefined && isHeading(cells[0], width);
  const names = heading ? cells[0]!.map(nameOf) : [];
  if (kind === "snippets") {
    const first = named(names, TRIGGER) ?? 0;
    const second =
      named(names, BODY, first) ?? (width > 1 ? (first ? 0 : 1) : undefined);
    return { first, second, heading };
  }
  if (width < 2) return { first: 0, second: undefined, heading };
  if (!heading) return { first: 1, second: 0, heading };
  const first = named(names, WRITTEN) ?? 1;
  return { first, second: named(names, HEARD, first), heading };
}

type Pair = { first: string; second: string; several: boolean };

/** The two columns of a table that count, line by line. */
function pairsOf(
  content: string,
  kind: "words" | "snippets",
  chosen: Columns | undefined,
): {
  pairs: (Pair | undefined)[];
  table?: NonNullable<ReadRows<unknown>["table"]>;
} {
  const cells = cellsOf(content);
  const width = widthOf(cells);
  const columns = chosen ?? guessed(cells, width, kind);
  const { first, second, heading } = columns;
  const several =
    second !== undefined &&
    (width > 2 ||
      (heading && HOLDS_SEVERAL.test(nameOf(cells[0]?.[second] ?? ""))));
  return {
    pairs: cells.slice(heading ? 1 : 0).map((row) =>
      row.slice(width).some(Boolean)
        ? undefined
        : {
            first: row[first] ?? "",
            second: second === undefined ? "" : (row[second] ?? ""),
            several,
          },
    ),
    ...(width > 1 ? { table: { cells, width, columns } } : {}),
  };
}

const asText = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

/** The first of `names` that holds text. */
function field(item: Record<string, unknown>, ...names: string[]): string {
  return names.map((name) => asText(item[name])).find(Boolean) ?? "";
}

/** The items of a JSON file, or nothing when it is not one. */
function jsonItems(content: string, ...lists: string[]): unknown[] | undefined {
  if (!/^\s*[[{]/.test(content)) return undefined;
  try {
    const value: unknown = JSON.parse(content);
    if (Array.isArray(value)) return value;
    const inside = value as Record<string, unknown>;
    return lists.map((name) => inside[name]).find(Array.isArray) ?? [];
  } catch {
    return undefined;
  }
}

function wordOf(item: unknown): WordRow | undefined {
  if (typeof item === "string")
    return { spoken: item.trim(), replacement: item.trim() };
  if (!item || typeof item !== "object") return undefined;
  const entry = item as Record<string, unknown>;
  // A snippet of Wispr Flow: its text is no word.
  if (field(entry, "name", "trigger") && field(entry, "text", "body"))
    return undefined;
  const written = field(
    entry,
    "replacement",
    "correction",
    "written",
    "word",
    "term",
    "text",
  );
  const spoken =
    field(entry, "spoken", "heard", "misspelling", "phrase") || written;
  // OpenFlow keeps a word with all the ways it is heard, and so do we.
  const alike = [entry.sounds_like, entry.heard]
    .flat()
    .map(asText)
    .filter(Boolean);
  if (!spoken) return undefined;
  return {
    spoken,
    replacement: written || spoken,
    ...(alike.length ? { heard: alike } : {}),
    ...(entry.starred === true ? { starred: true } : {}),
    ...(entry.learned === true ? { learned: true } : {}),
  };
}

/** Whether a word can be an entry: a way to hear it is not a whole page. */
const fits = (row: WordRow) =>
  row.spoken !== "" &&
  row.replacement.length <= LONGEST_BODY &&
  formsOf(row).every((form) => form.length <= LONGEST_WORD);

/** Reads a dictionary: a table, JSON, or one word a line. */
export function readWords(
  content: string,
  { columns }: ReadOptions = {},
): ReadRows<WordRow> {
  const items = jsonItems(content, "words", "dictionary", "vocabulary");
  const { pairs, table } = items
    ? { pairs: [], table: undefined }
    : pairsOf(content, "words", columns);
  const found = items
    ? items.map(wordOf)
    : pairs.map((pair): WordRow | undefined => {
        if (!pair) return undefined;
        const { first, second, several } = pair;
        const [spoken = first, ...heard] = (
          several ? second.split(/[|;,]/) : [second]
        )
          .map((form) => form.trim())
          .filter(Boolean);
        return {
          spoken,
          replacement: first || spoken,
          ...(heard.length ? { heard } : {}),
        };
      });
  // One entry for each word, with what the last line said of it.
  const together = openDictionary([]);
  let skipped = 0;
  for (const row of found) {
    const entry = row && fits(row) ? normalizeDictionaryEntry(row) : null;
    if (entry) together.put(entry, entry.id);
    else skipped += 1;
  }
  return {
    rows: together.entries().map(({ id: _id, ...row }) => row),
    skipped,
    ...(table ? { table } : {}),
  };
}

/** Reads snippets: JSON as Wispr Flow has it, or a table. */
export function readSnippets(
  content: string,
  { columns, keepTags = false }: ReadOptions = {},
): ReadRows<SnippetRow> {
  const items = jsonItems(content, "snippets");
  const { pairs, table } = items
    ? { pairs: [], table: undefined }
    : pairsOf(content, "snippets", columns);
  const found = items
    ? items.map((item) => {
        const entry = (item ?? {}) as Record<string, unknown>;
        return {
          trigger: field(entry, "trigger", "name", "shortcut"),
          body: field(entry, "body", "text", "replacement", "expansion"),
        };
      })
    : pairs.map((pair) => ({
        trigger: pair?.first ?? "",
        body: pair?.second ?? "",
      }));
  const formatted = found.some(
    ({ body }) => body.length <= LONGEST_FORMATTED && looksFormatted(body),
  );
  const rows = new Map<string, SnippetRow>();
  let skipped = 0;
  for (const { trigger, body } of found) {
    // Before anything reads it: whoever made the file chose how long it is.
    const text =
      !keepTags && body.length <= LONGEST_FORMATTED && looksFormatted(body)
        ? htmlToText(body)
        : body;
    if (
      trigger &&
      text &&
      trigger.length <= LONGEST_WORD &&
      text.length <= LONGEST_BODY
    )
      // The last of those said the same way.
      rows.set(trigger.toLowerCase(), { trigger, body: text });
    else skipped += 1;
  }
  return {
    rows: [...rows.values()],
    skipped,
    ...(table ? { table } : {}),
    ...(formatted ? { formatted } : {}),
  };
}

/** What a file changes in a list. */
export type Merged<Item> = {
  list: Item[];
  added: number;
  changed: number;
  same: number;
  /** Left out: the list is full. */
  left: number;
  /** What becomes of each row, in their order. */
  states: RowState[];
};

function merged<Item, Row>(
  rows: readonly Row[],
  put: (row: Row) => RowState,
  list: () => Item[],
): Merged<Item> {
  const states = rows.map(put);
  const count = (state: RowState) =>
    states.filter((one) => one === state).length;
  return {
    list: list(),
    added: count("new"),
    changed: count("changed"),
    same: count("same"),
    left: count("left"),
    states,
  };
}

export function mergeWords(
  list: readonly DictionaryEntry[],
  rows: readonly WordRow[],
): Merged<DictionaryEntry> {
  const dictionary = openDictionary(list, MOST_ENTRIES);
  return merged(
    rows,
    (row) => {
      const entry = normalizeDictionaryEntry(row);
      return entry ? dictionary.put(entry, entry.id) : "same";
    },
    dictionary.entries,
  );
}

export function mergeSnippets(
  list: readonly Snippet[],
  rows: readonly SnippetRow[],
): Merged<Snippet> {
  const result = [...list];
  const places = new Map(
    list.map(({ trigger }, place) => [trigger.toLowerCase(), place]),
  );
  return merged(
    rows,
    (row) => {
      const place = places.get(row.trigger.toLowerCase());
      const present = place === undefined ? undefined : result[place];
      if (present?.body === row.body) return "same";
      if (!present && result.length >= MOST_ENTRIES) return "left";
      const snippet = normalizeSnippet({
        ...row,
        ...(present ? { id: present.id } : {}),
      });
      if (!snippet) return "same";
      if (place !== undefined) {
        result[place] = snippet;
        return "changed";
      }
      places.set(snippet.trigger.toLowerCase(), result.length);
      result.push(snippet);
      return "new";
    },
    () => result,
  );
}

/**
 * Undoes the change of a list from `before` to `after`: what it was, with what
 * was added since. What is said the same way as an entry of before stays out.
 */
export function putBack<Item extends { id: string }>(
  now: readonly Item[],
  { before, after }: { before: readonly Item[]; after: readonly Item[] },
  saidAs: (item: Item) => string,
): Item[] {
  const old = new Set([...before, ...after].map(({ id }) => id));
  const said = new Set(before.map((item) => saidAs(item).toLowerCase()));
  return [
    ...before,
    ...now.filter(
      (item) => !old.has(item.id) && !said.has(saidAs(item).toLowerCase()),
    ),
  ];
}

function csvCell(value: string): string {
  // A spreadsheet would run a cell that starts like a formula.
  const safe = FORMULA.test(value) ? `'${value}` : value;
  return /[",;\t\r\n]|^\s|\s$/.test(safe)
    ? `"${safe.replaceAll('"', '""')}"`
    : safe;
}

/** One word a line, or what is heard and what to write. */
export function wordsAsCsv(entries: readonly DictionaryEntry[]): string {
  return entries
    .flatMap((entry) =>
      formsOf(entry).map((form) =>
        form === entry.replacement ? [form] : [form, entry.replacement],
      ),
    )
    .map((cells) => `${cells.map(csvCell).join(",")}\r\n`)
    .join("");
}

/** The form Wispr Flow reads too. */
export function snippetsAsJson(snippets: readonly Snippet[]): string {
  return JSON.stringify(
    snippets.map(({ trigger, body }) => ({ name: trigger, text: body })),
    null,
    2,
  );
}
