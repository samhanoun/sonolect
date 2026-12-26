/**
 * The dictionary and the snippets as files: written for a spreadsheet and for
 * Wispr Flow, and read from those, from OpenFlow and from a plain list.
 */
import {
  normalizeDictionaryEntry,
  normalizeSnippet,
  type DictionaryEntry,
  type Snippet,
} from "./wisprWorkflow";

export const LARGEST_FILE = 3 * 1024 * 1024;
/** What the app stays fast with. */
export const MOST_ENTRIES = 5000;
const LONGEST_WORD = 120;
const LONGEST_BODY = 4000;

/** What a file holds, before it is compared with what is there. */
export type ReadRows<Row> = {
  rows: Row[];
  /** Lines that are no entry: too long, or not understood. */
  skipped: number;
};
export type WordRow = Pick<DictionaryEntry, "spoken" | "replacement"> & {
  starred?: boolean;
};
export type SnippetRow = Pick<Snippet, "trigger" | "body">;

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
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    rows.push(row);
    row = [];
    cell = "";
  };
  for (let at = 0; at < content.length; at += 1) {
    const character = content[at]!;
    if (quoted) {
      if (character !== '"') cell += character;
      else if (content[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else quoted = false;
    } else if (character === '"' && !cell.trim()) {
      quoted = true;
      cell = "";
    } else if (character === separator) {
      row.push(cell);
      cell = "";
    } else if (character === "\n") endRow();
    else if (character !== "\r") cell += character;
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

const HEADINGS = new Set(
  (
    "word words phrase vocabulary misspelling correction spoken heard written " +
    "replacement trigger name text body snippet expansion mot mots entendu " +
    "écrit remplacement déclencheur nom texte"
  ).split(" "),
);
const isHeading = (row: readonly string[]) =>
  row.every((cell) => HEADINGS.has(cell.toLowerCase()));

const ARROW = /\s*(?:->|=>|→)\s*/;

function table(content: string): string[][] {
  // "sono lect -> Sonolect", all the way through.
  const rows = content
    .split(/\r?\n/)
    .every((line) => !line.trim() || ARROW.test(line))
    ? content
        .split(/\r?\n/)
        .map((line) => line.trim().split(ARROW))
        .filter((cells) => cells.some(Boolean))
    : readTable(content, separatorOf(content));
  // "Ada, Grace, Linus" on one line is a list, not a row.
  if (rows.length === 1 && rows[0]!.length > 2)
    return rows[0]!.filter(Boolean).map((word) => [word]);
  return rows[0] && isHeading(rows[0]) ? rows.slice(1) : rows;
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

function wordsOf(item: unknown): WordRow[] {
  if (typeof item === "string")
    return [{ spoken: item.trim(), replacement: item.trim() }];
  if (!item || typeof item !== "object") return [];
  const entry = item as Record<string, unknown>;
  const replacement = field(entry, "replacement", "word", "correction", "text");
  const starred = entry.starred === true ? { starred: true } : {};
  // OpenFlow keeps a word with all the ways it is heard.
  const alike = Array.isArray(entry.sounds_like)
    ? entry.sounds_like.map(asText).filter(Boolean)
    : [];
  const spoken = field(entry, "spoken", "heard", "misspelling") || replacement;
  return [spoken, ...alike].map((heard) => ({
    spoken: heard,
    replacement: replacement || heard,
    ...starred,
  }));
}

/** Keeps what can be an entry, the last of those said the same way. */
function kept<Row>(
  found: (Row | undefined)[],
  said: (row: Row) => string,
): ReadRows<Row> {
  const rows = new Map<string, Row>();
  let skipped = 0;
  for (const row of found) {
    if (row === undefined) skipped += 1;
    else rows.set(said(row).toLowerCase(), row);
  }
  return { rows: [...rows.values()], skipped };
}

const saidWord = (row: WordRow) => row.spoken;
const saidSnippet = (row: SnippetRow) => row.trigger;

/** Reads a dictionary: CSV, JSON, or one word a line. */
export function readWords(content: string): ReadRows<WordRow> {
  const items = jsonItems(content, "words", "dictionary");
  const found = items
    ? items.flatMap((item): (WordRow | undefined)[] => {
        const words = wordsOf(item);
        return words.length ? words : [undefined];
      })
    : table(content).map((cells): WordRow | undefined => {
        const [spoken, replacement = spoken, ...more] = cells.filter(Boolean);
        return spoken && replacement && !more.length
          ? { spoken, replacement }
          : undefined;
      });
  return kept(
    found.map((row) =>
      row?.spoken &&
      row.spoken.length <= LONGEST_WORD &&
      row.replacement.length <= LONGEST_BODY
        ? row
        : undefined,
    ),
    saidWord,
  );
}

/** Reads snippets: JSON as Wispr Flow has it, or a table of two columns. */
export function readSnippets(content: string): ReadRows<SnippetRow> {
  const items = jsonItems(content, "snippets");
  const found = items
    ? items.map((item) => {
        const entry = (item ?? {}) as Record<string, unknown>;
        return {
          trigger: field(entry, "trigger", "name", "shortcut"),
          body: field(entry, "body", "text", "replacement", "expansion"),
        };
      })
    : table(content).map(([trigger = "", body = "", ...more]) => ({
        trigger,
        body: more.some(Boolean) ? "" : body,
      }));
  return kept(
    found.map((row) =>
      row.trigger &&
      row.body &&
      row.trigger.length <= LONGEST_WORD &&
      row.body.length <= LONGEST_BODY
        ? row
        : undefined,
    ),
    saidSnippet,
  );
}

/** What a file changes in a list. */
export type Merged<Item> = {
  list: Item[];
  added: number;
  changed: number;
  same: number;
  /** Left out: the list is full. */
  left: number;
};

function merged<Item extends { id: string }, Row>(
  list: readonly Item[],
  rows: readonly Row[],
  saidItem: (item: Item) => string,
  saidRow: (row: Row) => string,
  isSame: (item: Item, row: Row) => boolean,
  make: (row: Row, id?: string) => Item | null,
): Merged<Item> {
  const result = [...list];
  const places = new Map(
    list.map((item, place) => [saidItem(item).toLowerCase(), place]),
  );
  const counts = { added: 0, changed: 0, same: 0, left: 0 };
  for (const row of rows) {
    const place = places.get(saidRow(row).toLowerCase());
    const present = place === undefined ? undefined : result[place];
    if (present && isSame(present, row)) counts.same += 1;
    else if (!present && result.length >= MOST_ENTRIES) counts.left += 1;
    else {
      const item = make(row, present?.id);
      if (!item) continue;
      if (place === undefined) {
        result.push(item);
        counts.added += 1;
      } else {
        result[place] = item;
        counts.changed += 1;
      }
    }
  }
  return { list: result, ...counts };
}

export function mergeWords(
  list: readonly DictionaryEntry[],
  rows: readonly WordRow[],
): Merged<DictionaryEntry> {
  return merged(
    list,
    rows,
    saidWord,
    saidWord,
    (entry, row) =>
      entry.replacement === row.replacement &&
      (!row.starred || entry.starred === true),
    (row, id) => normalizeDictionaryEntry({ ...row, ...(id ? { id } : {}) }),
  );
}

export function mergeSnippets(
  list: readonly Snippet[],
  rows: readonly SnippetRow[],
): Merged<Snippet> {
  return merged(
    list,
    rows,
    saidSnippet,
    saidSnippet,
    (snippet, row) => snippet.body === row.body,
    (row, id) => normalizeSnippet({ ...row, ...(id ? { id } : {}) }),
  );
}

/**
 * Undoes a change to a list: `before` again, with what was added since. What
 * is said the same way as an entry of before stays out.
 */
export function putBack<Item extends { id: string }>(
  now: readonly Item[],
  before: readonly Item[],
  saidAs: (item: Item) => string,
): Item[] {
  const old = new Set(before.map(({ id }) => id));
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
    .map(({ spoken, replacement }) =>
      (spoken === replacement ? [replacement] : [spoken, replacement])
        .map(csvCell)
        .join(","),
    )
    .map((line) => `${line}\r\n`)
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
