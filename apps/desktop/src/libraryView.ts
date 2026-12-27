/** What the library shows: the filter, the order, the days and the search. */
import type { CaptureKind, SavedCapture } from "./captureStorage";
import { transcriptClipboard } from "./richClipboard";

export const LIBRARY_FILTERS = [
  "all",
  "dictations",
  "recordings",
  "calls",
  "files",
  "favourites",
  "failed",
] as const;
export type LibraryFilter = (typeof LIBRARY_FILTERS)[number];

export const LIBRARY_SORTS = ["newest", "oldest", "longest"] as const;
export type LibrarySort = (typeof LIBRARY_SORTS)[number];

/**
 * What a recording is, as far as it says so. Those from before that was kept
 * count as recordings.
 */
export function captureKind(capture: SavedCapture): CaptureKind {
  return capture.kind ?? (capture.extra?.dictated ? "dictation" : "recording");
}

const PASSES: Record<LibraryFilter, (capture: SavedCapture) => boolean> = {
  all: () => true,
  dictations: (capture) => captureKind(capture) === "dictation",
  recordings: (capture) => captureKind(capture) === "recording",
  calls: (capture) => captureKind(capture) === "call",
  files: (capture) => captureKind(capture) === "file",
  favourites: (capture) => capture.pinned === true,
  failed: (capture) => Boolean(capture.error),
};

/** How many recordings each filter shows. */
export function countByFilter(
  captures: readonly SavedCapture[],
): Record<LibraryFilter, number> {
  return Object.fromEntries(
    LIBRARY_FILTERS.map((filter) => [
      filter,
      captures.filter(PASSES[filter]).length,
    ]),
  ) as Record<LibraryFilter, number>;
}

export type CaptureTextView = "final" | "said" | "previous";

/** What was said. In a call, each turn begins with who said it. */
function whatWasSaid(
  capture: SavedCapture,
  { transcript, segments }: Pick<SavedCapture, "transcript" | "segments">,
): string {
  const text = transcript?.trim() ?? "";
  return captureKind(capture) === "call"
    ? transcriptClipboard(text, segments).text
    : text;
}

/**
 * The texts of a recording, the one to show first. What was pasted comes
 * first until the transcript is changed, and a refined text from the phone is
 * shown here as it is there. The same words are not listed twice.
 */
export function captureTexts(
  capture: SavedCapture,
): { view: CaptureTextView; text: string }[] {
  const said = whatWasSaid(capture, capture);
  const texts: { view: CaptureTextView; text: string }[] = [];
  const add = (view: CaptureTextView, text: string | undefined) => {
    const trimmed = text?.trim();
    if (trimmed && !texts.some((known) => known.text === trimmed))
      texts.push({ view, text: trimmed });
  };
  const final = capture.finalText ?? capture.refinedText;
  if (final === undefined || capture.finalIsOlder) {
    add("said", said);
    add("final", final);
  } else {
    // Shown as what was said when the rules changed nothing.
    if (final.trim() !== said) add("final", final);
    add("said", said);
  }
  const { previous } = capture;
  // As it was shown then.
  if (previous)
    add("previous", previous.refinedText ?? whatWasSaid(capture, previous));
  return texts;
}

/** The text of a recording that the library shows, copies and exports. */
export function shownText(capture: SavedCapture): string {
  return captureTexts(capture)[0]?.text ?? "";
}

// The accents of Latin, Greek and Cyrillic. The marks of other scripts are
// letters of their own there.
const ACCENTS = /[\u0300-\u036f]/g;

/** A text as it is searched: without capitals and accents. */
export function foldText(text: string): string {
  return text
    .normalize("NFD")
    .toLowerCase()
    .replace(ACCENTS, "")
    .replaceAll("ς", "σ");
}

export function searchTerms(query: string): string[] {
  return [...new Set(foldText(query).split(/\s+/).filter(Boolean))];
}

const folded = new WeakMap<SavedCapture, string>();

/** Everything a recording is found by, folded once. */
function searchable(capture: SavedCapture): string {
  let text = folded.get(capture);
  if (text === undefined) {
    const texts = captureTexts(capture).map((one) => one.text);
    text = foldText(
      [
        capture.title,
        capture.app,
        capture.ownNotes,
        ...texts,
        texts.length ? undefined : capture.error,
      ]
        .filter(Boolean)
        .join("\n"),
    );
    folded.set(capture, text);
  }
  return text;
}

const ORDER: Record<
  LibrarySort,
  (one: SavedCapture, other: SavedCapture) => number
> = {
  newest: (one, other) => other.createdAtMs - one.createdAtMs,
  oldest: (one, other) => one.createdAtMs - other.createdAtMs,
  longest: (one, other) =>
    other.durationMs - one.durationMs || other.createdAtMs - one.createdAtMs,
};

/** The recordings that pass the filter and have every word of the search. */
export function libraryView(
  captures: readonly SavedCapture[],
  {
    query = "",
    filter = "all",
    sort = "newest",
  }: { query?: string; filter?: LibraryFilter; sort?: LibrarySort } = {},
): SavedCapture[] {
  const terms = searchTerms(query);
  const passes = PASSES[filter];
  return captures
    .filter(
      (capture) =>
        passes(capture) &&
        terms.every((term) => searchable(capture).includes(term)),
    )
    .sort(ORDER[sort]);
}

export type LibraryDay = {
  /** Stays the same for a day, whatever is in it. */
  key: string;
  when: "today" | "yesterday" | "earlier";
  /** A moment of that day, to write its date. */
  atMs: number;
  captures: SavedCapture[];
};

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

/** Groups recordings that are in order of time by the day they were made. */
export function groupByDay(
  captures: readonly SavedCapture[],
  now = new Date(),
): LibraryDay[] {
  const today = dayKey(now);
  const yesterday = dayKey(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1),
  );
  const days: LibraryDay[] = [];
  for (const capture of captures) {
    const key = dayKey(new Date(capture.createdAtMs));
    const last = days.at(-1);
    if (last?.key === key) last.captures.push(capture);
    else
      days.push({
        key,
        when:
          key === today ? "today" : key === yesterday ? "yesterday" : "earlier",
        atMs: capture.createdAtMs,
        captures: [capture],
      });
  }
  return days;
}

export type TextPart = { text: string; hit: boolean };

/** Folds a text and remembers where each letter came from. */
function foldWithPositions(text: string): { folded: string; from: number[] } {
  let folded = "";
  const from: number[] = [];
  let position = 0;
  for (const letter of text) {
    const plain = foldText(letter);
    folded += plain;
    for (let index = 0; index < plain.length; index += 1) from.push(position);
    position += letter.length;
  }
  from.push(position);
  return { folded, from };
}

/** Where the terms are in a text, in order and without overlaps. */
function findTerms(
  text: string,
  terms: readonly string[],
): { start: number; end: number }[] {
  if (!terms.length || !text) return [];
  const { folded, from } = foldWithPositions(text);
  const found: { start: number; end: number }[] = [];
  for (const term of terms)
    for (
      let at = folded.indexOf(term);
      at >= 0;
      at = folded.indexOf(term, at + term.length)
    ) {
      const start = from[at]!;
      let next = at + term.length;
      // A letter that folds into several is marked as a whole.
      while (next < folded.length && from[next] === from[next - 1]) next += 1;
      let end = from[next]!;
      // An accent written as a letter of its own goes with the one before it.
      while (/[\u0300-\u036f]/.test(text.charAt(end))) end += 1;
      found.push({ start, end });
    }
  found.sort((one, other) => one.start - other.start || other.end - one.end);
  const apart: { start: number; end: number }[] = [];
  for (const range of found) {
    const last = apart.at(-1);
    if (last && range.start <= last.end)
      last.end = Math.max(last.end, range.end);
    else apart.push(range);
  }
  return apart;
}

/** A text in parts, those that were searched for marked. */
export function highlight(text: string, terms: readonly string[]): TextPart[] {
  const parts: TextPart[] = [];
  let position = 0;
  const add = (end: number, hit: boolean) => {
    if (end > position) parts.push({ text: text.slice(position, end), hit });
    position = end;
  };
  for (const { start, end } of findTerms(text, terms)) {
    add(start, false);
    add(end, true);
  }
  add(text.length, false);
  return parts;
}

/** The end of the last whole word before `at`, or `at` in a text without spaces. */
function wordBefore(text: string, at: number): number {
  const space = text.lastIndexOf(" ", at);
  const cut = space > at - 40 ? space : at;
  // Never between the two halves of one character.
  return /[\udc00-\udfff]/.test(text.charAt(cut)) ? cut - 1 : cut;
}

/**
 * The part of a text for a list: its beginning, or the place of what was
 * searched for. `cut` says whether there is more.
 */
export function excerpt(
  text: string,
  terms: readonly string[],
  length = 320,
): { text: string; cut: boolean } {
  if (text.length <= length) return { text, cut: false };
  const first = findTerms(text, terms)[0]?.start ?? 0;
  const start =
    first > length * 0.7 ? Math.max(0, wordBefore(text, first - 60)) : 0;
  const end =
    start + length >= text.length
      ? text.length
      : wordBefore(text, start + length);
  return {
    text: `${start > 0 ? "… " : ""}${text.slice(start, end).trim()}${end < text.length ? " …" : ""}`,
    cut: true,
  };
}

/** The forms several recordings can be written to one file in. */
export const JOINT_FORMATS = ["txt", "md", "json"] as const;
export type JointFormat = (typeof JOINT_FORMATS)[number];

/**
 * Several recordings in one file, each under its own heading. `notesHeading`
 * stands above what the user wrote down during a call.
 */
export function joinCaptures(
  captures: readonly SavedCapture[],
  format: JointFormat,
  heading: (capture: SavedCapture) => string,
  notesHeading = "",
): string {
  if (format === "json")
    return JSON.stringify(
      captures.map((capture) => ({
        createdAt: new Date(capture.createdAtMs).toISOString(),
        title: capture.title ?? null,
        durationMs: capture.durationMs,
        language: capture.language,
        ...(capture.languages ? { languages: capture.languages } : {}),
        app: capture.app ?? null,
        text: shownText(capture),
        transcript: capture.transcript,
        ...(capture.ownNotes ? { notes: capture.ownNotes } : {}),
      })),
      null,
      2,
    );
  const mark = format === "md" ? "## " : "";
  return `${captures
    .map((capture) =>
      [
        `${mark}${heading(capture)}`,
        shownText(capture),
        ...(capture.ownNotes
          ? [`${mark && "### "}${notesHeading}`, capture.ownNotes]
          : []),
      ].join("\n\n"),
    )
    .join("\n\n")}\n`;
}
