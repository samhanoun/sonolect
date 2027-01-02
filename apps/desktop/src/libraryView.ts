/** What the library shows: the filter, the order, the days and the search. */
import type { CaptureKind, SavedCapture } from "./captureStorage";
import { bestFirst, rarity } from "./ranking";
import { transcriptClipboard } from "./richClipboard";
import { languagesOf } from "./sttLanguages";
import { sameTag, tagsOf } from "./tags";
import { plainHeadings } from "./transcriptExport";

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

/** "best" is for a search: without one there is nothing to answer to. */
export const LIBRARY_SORTS = ["best", "newest", "oldest", "longest"] as const;
export type LibrarySort = (typeof LIBRARY_SORTS)[number];

export const LIBRARY_TIMES = ["today", "week", "month", "days"] as const;
export type LibraryTime = (typeof LIBRARY_TIMES)[number];

/** What narrows the library down, beside its filters and the search. */
export type LibraryNarrow = {
  /** A recording has to have all of them. */
  tags?: readonly string[];
  app?: string;
  /** A language without its country: "en". */
  language?: string;
  time?: LibraryTime;
  /** With "days": the first and the last one, "2026-03-01". Either can be open. */
  from?: string;
  to?: string;
};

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

/** The start of a day such as "2026-03-01", or of one near it. */
function dayStart(day: string, daysAfter = 0): number | undefined {
  const [, year, month, date] = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day) ?? [];
  return year
    ? new Date(+year, +month! - 1, +date! + daysAfter).getTime()
    : undefined;
}

/** From when until when: the second moment is not part of it any more. */
function timesOf(
  { time, from, to }: LibraryNarrow,
  now: Date,
): { from: number; to: number } {
  const ago = (days: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - days).getTime();
  const first =
    time === "today"
      ? ago(0)
      : time === "week"
        ? ago(6)
        : time === "month"
          ? ago(29)
          : time === "days" && from
            ? dayStart(from)
            : undefined;
  const last = time === "days" && to ? dayStart(to, 1) : undefined;
  return { from: first ?? -Infinity, to: last ?? Infinity };
}

function isWithin(
  narrow: LibraryNarrow,
  now: Date,
): (capture: SavedCapture) => boolean {
  const { from, to } = timesOf(narrow, now);
  const { tags = [], app, language } = narrow;
  return (capture) =>
    capture.createdAtMs >= from &&
    capture.createdAtMs < to &&
    (app === undefined || capture.app === app) &&
    (language === undefined || languagesOf(capture).includes(language)) &&
    (!tags.length ||
      tags.every((tag) => tagsOf(capture).some((one) => sameTag(one, tag))));
}

export type Choice = { value: string; count: number };

/** What there is to choose from, the most frequent first. */
function choices(values: Iterable<string | undefined>): Choice[] {
  const counts = new Map<string, number>();
  for (const value of values)
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts]
    .map(([value, count]) => ({ value, count }))
    .sort(
      (one, other) =>
        other.count - one.count || one.value.localeCompare(other.value),
    );
}

export const appChoices = (captures: readonly SavedCapture[]) =>
  choices(captures.map(({ app }) => app));

export const languageChoices = (captures: readonly SavedCapture[]) =>
  choices(captures.flatMap(languagesOf));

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
  if (previous) add("previous", textBefore(capture, previous));
  return texts;
}

/** The text from before a recording was transcribed again, as it was shown. */
export function textBefore(
  capture: SavedCapture,
  previous: NonNullable<SavedCapture["previous"]>,
): string {
  const final = previous.finalIsOlder ? undefined : previous.final?.text;
  return final ?? previous.refinedText ?? whatWasSaid(capture, previous);
}

/** The text of a recording that the library shows, copies and exports. */
export function shownText(capture: SavedCapture): string {
  return captureTexts(capture)[0]?.text ?? "";
}

/**
 * What the list shows of a recording: its text. While something is searched
 * for, the one that has it, which can be an older text or the user's notes.
 */
export function textInList(
  capture: SavedCapture,
  terms: readonly string[],
): string {
  const text = shownText(capture);
  if (!terms.length) return text;
  return (
    [
      text,
      ...captureTexts(capture).map((one) => one.text),
      capture.ownNotes ?? "",
    ].find((one) => findTerms(one, terms).length > 0) ?? text
  );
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

type SearchWord = {
  word: string;
  /** Written as the tags are shown: only a tag has it then. */
  tag: boolean;
};

/** The words of a search: "#budget" is the tag of that name. */
export function searchWords(query: string): SearchWord[] {
  const words = foldText(query)
    .split(/\s+/)
    .map((typed) => {
      const word = typed.replace(/^#+/, "");
      return { word, tag: word !== typed };
    });
  // As "budget #budget", the narrower of the two holds.
  const tags = new Set(words.filter(({ tag }) => tag).map(({ word }) => word));
  return [...new Set(words.map(({ word }) => word))]
    .filter(Boolean)
    .map((word) => ({ word, tag: tags.has(word) }));
}

/** The words that are looked for, to mark them in a text. */
export const searchTerms = (query: string): string[] =>
  searchWords(query).map(({ word }) => word);

type Searchable = {
  /** What names it: the title and the tags. */
  title: string;
  text: string;
  /** The tags alone, with a space before each. */
  tags: string;
};

const folded = new WeakMap<SavedCapture, Searchable>();

/** Everything a recording is found by, folded once. */
function searchable(capture: SavedCapture): Searchable {
  let found = folded.get(capture);
  if (found === undefined) {
    const texts = captureTexts(capture).map((one) => one.text);
    const fold = (parts: (string | null | undefined)[]) =>
      foldText(parts.filter(Boolean).join("\n"));
    found = {
      title: fold([capture.title, ...tagsOf(capture)]),
      text: fold([
        ...texts,
        capture.ownNotes,
        capture.app,
        texts.length ? undefined : capture.error,
      ]),
      tags: fold(tagsOf(capture).map((tag) => ` ${tag}`)),
    };
    folded.set(capture, found);
  }
  return found;
}

export const hasWord = (
  { title, text, tags }: Searchable,
  { word, tag }: SearchWord,
) =>
  tag
    ? // As it is typed, "#bud" finds it already.
      tags.includes(` ${word}`)
    : text.includes(word) || title.includes(word);

const ORDER: Record<
  Exclude<LibrarySort, "best">,
  (one: SavedCapture, other: SavedCapture) => number
> = {
  newest: (one, other) => other.createdAtMs - one.createdAtMs,
  oldest: (one, other) => one.createdAtMs - other.createdAtMs,
  longest: (one, other) =>
    other.durationMs - one.durationMs || other.createdAtMs - one.createdAtMs,
};

/**
 * The recordings that pass every filter and have every word of the search.
 * With "best", those that answer best to it come first, and the newest of
 * those that do so equally well.
 */
export function libraryView(
  captures: readonly SavedCapture[],
  {
    query = "",
    filter = "all",
    sort = "newest",
    narrow = {},
    now = new Date(),
  }: {
    query?: string;
    filter?: LibraryFilter;
    sort?: LibrarySort;
    narrow?: LibraryNarrow;
    now?: Date;
  } = {},
): SavedCapture[] {
  const terms = searchWords(query);
  const passes = PASSES[filter];
  const within = isWithin(narrow, now);
  // How rare a word is shows in the whole library, not in a part of it.
  const found = terms.map(() => 0);
  const shown = captures.filter((capture) => {
    let all = true;
    if (terms.length) {
      const text = searchable(capture);
      for (const [index, term] of terms.entries())
        if (hasWord(text, term)) found[index]! += 1;
        else all = false;
    }
    return all && passes(capture) && within(capture);
  });
  if (sort !== "best" || !terms.length)
    return shown.sort(ORDER[sort === "best" ? "newest" : sort]);
  return bestFirst(
    shown.sort(ORDER.newest),
    terms.map(({ word }, index) => ({
      word,
      weight: rarity(found[index]!, captures.length),
    })),
    searchable,
  );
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
 * stands above what the user wrote down during a call, `summary` says what a
 * recording was summed up as.
 */
export function joinCaptures(
  captures: readonly SavedCapture[],
  format: JointFormat,
  heading: (capture: SavedCapture) => string,
  notesHeading = "",
  summary: {
    heading: string;
    of: (capture: SavedCapture) => string | undefined;
  } = { heading: "", of: () => undefined },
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
        ...(tagsOf(capture).length ? { tags: tagsOf(capture) } : {}),
        text: shownText(capture),
        transcript: capture.transcript,
        ...(capture.ownNotes ? { notes: capture.ownNotes } : {}),
        ...(summary.of(capture) ? { summary: summary.of(capture) } : {}),
      })),
      null,
      2,
    );
  const mark = format === "md" ? "## " : "";
  return `${captures
    .map((capture) => {
      const inShort = summary.of(capture);
      return [
        `${mark}${heading(capture)}`,
        ...(inShort
          ? [
              `${mark && "### "}${summary.heading}`,
              // Its parts are a level below.
              mark
                ? inShort.replace(/^## /gm, "#### ")
                : plainHeadings(inShort),
            ]
          : []),
        shownText(capture),
        ...(capture.ownNotes
          ? [`${mark && "### "}${notesHeading}`, capture.ownNotes]
          : []),
      ].join("\n\n");
    })
    .join("\n\n")}\n`;
}
