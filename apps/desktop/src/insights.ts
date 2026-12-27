/** The numbers of the user's dictations. They stay when recordings go. */
import type { SavedCapture } from "./captureStorage";
import { captureTexts } from "./libraryView";

/** How fast the user types, in words a minute; most people come near 40. */
export const TYPING_SPEEDS = [20, 30, 40, 50, 60, 80, 100] as const;
export const USUAL_TYPING_SPEED = 40;

/** The days an overview looks back; 0 is everything. */
export const INSIGHT_PERIODS = [7, 30, 90, 365, 0] as const;
export type InsightPeriod = (typeof INSIGHT_PERIODS)[number];

// Scripts that put no spaces between words.
const UNSPACED =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

let segmenter: Intl.Segmenter | undefined;

function splitWords(text: string): string[] {
  if (UNSPACED.test(text)) {
    segmenter ??= new Intl.Segmenter(undefined, { granularity: "word" });
    return [...segmenter.segment(text)]
      .filter((part) => part.isWordLike)
      .map((part) => part.segment);
  }
  // A sign between two spaces, such as a French " ?", is no word.
  return text.split(/\s+/).filter((part) => /[\p{L}\p{N}]/u.test(part));
}

export function countWords(text: string): number {
  return splitWords(text).length;
}

/**
 * Whether a recording is something the user dictated here. The kind is only
 * known on the computer that made it. A recording from before it was kept can
 * be a dictation, unless several people speak or another device made it.
 */
export function isDictated(capture: SavedCapture): boolean {
  if (capture.conflictOf || !capture.transcript?.trim()) return false;
  if (capture.kind) return capture.kind === "dictation";
  if (capture.origin) return false;
  if (capture.extra?.dictated !== undefined) return capture.extra.dictated;
  const speakers = new Set(
    capture.segments?.map((segment) => segment.speaker).filter(Boolean),
  );
  return speakers.size < 2;
}

/** The words that went out, or would have been typed. */
function wordsWritten(capture: SavedCapture): number {
  if (capture.finalText !== undefined && !capture.finalIsOlder)
    return capture.words ?? countWords(capture.finalText);
  return countWords(capture.transcript ?? "");
}

/** How long somebody spoke: without the silence before and after, if known. */
export function speakingMs(capture: SavedCapture): number {
  const spoken = (capture.segments ?? []).reduce(
    (total, segment) => total + Math.max(0, segment.endMs - segment.startMs),
    0,
  );
  return spoken > 0 && spoken < capture.durationMs
    ? spoken
    : Math.max(0, capture.durationMs);
}

export type Share = { name: string; words: number; dictations: number };

type Count = { dictations: number; words: number };

/** What was dictated on one day. There is no text in it, and no title. */
export type DayCounts = Count & {
  /** Words as they were said, before the clean-up. */
  said: number;
  speakingMs: number;
  apps: Record<string, Count>;
  languages: Record<string, Count>;
  /** Words by the hour, "0" to "23". */
  hours: Record<string, number>;
};

/**
 * The numbers that stay when recordings are deleted, as the native side keeps
 * them (`local_history/usage.rs`): by "2026-03-01", in the user's own days.
 */
export type Usage = {
  /** When the user removed the numbers before these. */
  sinceMs?: number;
  days: Record<string, DayCounts>;
};

export type InsightDay = {
  atMs: number;
  words: number;
  dictations: number;
};

export type Insights = {
  dictations: number;
  /** Words that were written. */
  words: number;
  speakingMs: number;
  /** How fast they were said; absent when too little was said to tell. */
  wordsPerMinute?: number;
  /** Against typing the same words, never less than nothing. */
  savedMs: number;
  /** Every day of the period up to today, also those without a dictation. */
  days: InsightDay[];
  /** Where the text went, the most words first. Only as far as it is known. */
  apps: Share[];
  /** By language code. */
  languages: Share[];
  /** Words by weekday, Monday first. */
  weekdays: number[];
  /** Words by hour of the day. */
  hours: number[];
  /** As far as it is still in the library. */
  longest?: SavedCapture;
  /** As many days before the period, when something was dictated then. */
  before?: Count;
};

const startOfDay = (date: Date, daysBefore = 0) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() - daysBefore);

/** A day as the numbers name it: "2026-03-01". They sort by themselves. */
export function dayKey(date: Date): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${String(date.getFullYear()).padStart(4, "0")}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

function dayOf(key: string): Date {
  const [year = 0, month = 1, day = 1] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** Where a period starts, in the user's own days. */
export function periodStart(period: InsightPeriod, now: Date): number {
  return period ? startOfDay(now, period - 1).getTime() : 0;
}

/** Less speech than this says nothing about how fast somebody speaks. */
const ENOUGH_SPEECH_MS = 10_000;
/** The most days that are listed one by one. */
const MOST_DAYS = 3_660;

function shares(byName: Map<string, Share>): Share[] {
  return [...byName.values()].sort(
    (one, other) =>
      other.words - one.words || other.dictations - one.dictations,
  );
}

function addTo(
  counts: Record<string, Count>,
  name: string | null | undefined,
  words: number,
) {
  if (!name) return;
  const count = (counts[name] ??= { dictations: 0, words: 0 });
  count.dictations += 1;
  count.words += words;
}

/** Counts the dictations in the library, day by day. */
export function countDays(
  captures: readonly SavedCapture[],
): Record<string, DayCounts> {
  const days: Record<string, DayCounts> = {};
  for (const capture of captures) {
    if (!isDictated(capture)) continue;
    const date = new Date(capture.createdAtMs);
    const words = wordsWritten(capture);
    const day = (days[dayKey(date)] ??= {
      dictations: 0,
      words: 0,
      said: 0,
      speakingMs: 0,
      // A name can be anything, also "constructor".
      apps: Object.create(null) as Record<string, Count>,
      languages: Object.create(null) as Record<string, Count>,
      hours: {},
    });
    day.dictations += 1;
    day.words += words;
    day.said += countWords(capture.transcript ?? "");
    day.speakingMs += speakingMs(capture);
    const hour = date.getHours();
    day.hours[hour] = (day.hours[hour] ?? 0) + words;
    addTo(day.apps, capture.app, words);
    addTo(
      day.languages,
      capture.language === "auto" ? undefined : capture.language,
      words,
    );
  }
  return days;
}

function addShares(
  byName: Map<string, Share>,
  counts: Record<string, Count> = {},
) {
  for (const [name, { words, dictations }] of Object.entries(counts)) {
    const share = byName.get(name) ?? { name, words: 0, dictations: 0 };
    share.words += words;
    share.dictations += dictations;
    byName.set(name, share);
  }
}

/**
 * The numbers of a period: those that were counted when each dictation ended
 * (`usage`), or else those of the recordings that are still there.
 */
export function buildInsights(
  captures: readonly SavedCapture[],
  {
    period = 0,
    now = new Date(),
    typingSpeed = USUAL_TYPING_SPEED,
    usage,
  }: {
    period?: InsightPeriod;
    now?: Date;
    typingSpeed?: number;
    usage?: Usage | undefined;
  } = {},
): Insights {
  const from = periodStart(period, now);
  const today = dayKey(now);
  const firstDay = period ? dayKey(new Date(from)) : "";
  const counted = Object.entries(usage?.days ?? countDays(captures)).filter(
    ([key]) => key <= today,
  );
  const chosen = counted.filter(([key]) => key >= firstDay);
  const byDay = new Map(chosen);
  const apps = new Map<string, Share>();
  const languages = new Map<string, Share>();
  const weekdays = Array<number>(7).fill(0);
  const hours = Array<number>(24).fill(0);
  let dictations = 0;
  let words = 0;
  let said = 0;
  let spoken = 0;
  for (const [key, day] of chosen) {
    dictations += day.dictations;
    words += day.words;
    said += day.said;
    spoken += day.speakingMs;
    weekdays[(dayOf(key).getDay() + 6) % 7]! += day.words;
    for (const [hour, some] of Object.entries(day.hours ?? {}))
      if (Number(hour) in hours) hours[Number(hour)]! += some;
    addShares(apps, day.apps);
    addShares(languages, day.languages);
  }
  let longest: SavedCapture | undefined;
  for (const capture of captures)
    if (
      capture.createdAtMs >= from &&
      capture.createdAtMs <= now.getTime() &&
      capture.durationMs > (longest?.durationMs ?? -1) &&
      isDictated(capture)
    )
      longest = capture;
  const days: InsightDay[] = [];
  const start =
    firstDay ||
    chosen.reduce((first, [key]) => (key < first ? key : first), today);
  for (let before = 0; before < MOST_DAYS; before += 1) {
    const day = startOfDay(now, before);
    const key = dayKey(day);
    if (key < start) break;
    const count = byDay.get(key);
    days.unshift({
      atMs: day.getTime(),
      words: count?.words ?? 0,
      dictations: count?.dictations ?? 0,
    });
  }
  const earlier = { dictations: 0, words: 0 };
  if (period) {
    const start = dayKey(startOfDay(now, 2 * period - 1));
    for (const [key, day] of counted)
      if (key >= start && key < firstDay) {
        earlier.dictations += day.dictations;
        earlier.words += day.words;
      }
  }
  return {
    dictations,
    words,
    speakingMs: spoken,
    ...(spoken >= ENOUGH_SPEECH_MS
      ? { wordsPerMinute: Math.round((said * 60_000) / spoken) }
      : {}),
    savedMs: Math.max(0, (words / typingSpeed) * 60_000 - spoken),
    days,
    apps: shares(apps),
    languages: shares(languages),
    weekdays,
    hours,
    ...(longest ? { longest } : {}),
    ...(earlier.dictations ? { before: earlier } : {}),
  };
}

export type Streak = { current: number; longest: number };

/** Days in a row with a dictation. Today only counts once there is one. */
export function dictationStreak(
  captures: readonly SavedCapture[],
  now = new Date(),
  usage?: Usage,
): Streak {
  const days = new Set(
    Object.entries(usage?.days ?? countDays(captures))
      .filter(([, { dictations }]) => dictations > 0)
      .map(([key]) => dayOf(key).getTime()),
  );
  // One day at a time by the calendar: a day is not always 24 hours.
  const before = (atMs: number) => startOfDay(new Date(atMs), 1).getTime();
  const length = (last: number) => {
    let count = 0;
    for (let day = last; days.has(day); day = before(day)) count += 1;
    return count;
  };
  const today = startOfDay(now).getTime();
  let longest = 0;
  for (const day of days) {
    const next = new Date(day);
    next.setDate(next.getDate() + 1);
    // Counted once, from its last day.
    if (!days.has(next.getTime())) longest = Math.max(longest, length(day));
  }
  return {
    current: length(days.has(today) ? today : before(today)),
    longest,
  };
}

// The words every text has, which say nothing about the one who speaks.
const COMMON_WORDS = new Set(
  `a about after again all also am an and any are as at back be because been
  before being but by can could did do does doing don't down each even few for
  from get go going good got had has have he her here him his how i i'm i've
  i'll if in into is it it's its just know let let's like make me more most much
  my need new no not now of off on one only or other our out over please really
  right same say see she should so some such take than thank that that's the
  their them then there these they thing things think this those through to too
  two up us very want was way we we're well were what when where which while who
  why will with would yes you you're your
  à ai ainsi alors après as au aucun aussi autre autres aux avait avant avec
  avez avoir avons bien c'est ça car ce cela ces cet cette ceux chez comme
  comment d'un d'une dans de des deux dit doit donc dont du elle elles en encore
  entre es est et étaient était été être eu fait faire faut fois il ils j'ai je
  jour jusqu la là le les leur leurs lui ma mais me même mes mieux moi moins mon
  ne ni non nos notre nous on ont ou où oui par parce pas peu peut peux plus
  pour pourquoi près puis qu'il qu'elle qu'on quand que quel quelle qui quoi s'il
  sa sans se sera ses si son sont sous suis sur ta te tes toi ton tous tout toute
  toutes très trop tu un une va vais veux vers voilà vos votre vous vraiment y
  n'est n'a l'on qu'un qu'une`
    .split(/\s+/)
    .filter(Boolean),
);

export type WordCount = { word: string; count: number };

/**
 * The user's own words: said at least three times, without the ones every
 * text has. What could be a code, a number or an address is left out.
 */
export function topWords(
  captures: readonly SavedCapture[],
  {
    period = 0,
    now = new Date(),
    limit = 12,
  }: {
    period?: InsightPeriod;
    now?: Date;
    limit?: number;
  } = {},
): WordCount[] {
  const from = periodStart(period, now);
  const counts = new Map<string, WordCount>();
  for (const capture of captures) {
    if (capture.createdAtMs < from || !isDictated(capture)) continue;
    for (const part of splitWords(
      (capture.transcript ?? "").replaceAll("’", "'"),
    )) {
      const word = part.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
      if (word.length < (UNSPACED.test(word) ? 2 : 3)) continue;
      if (
        /[^\p{L}\p{M}'-]/u.test(
          part.replace(/^[«»"“”„(¿¡]+|[.,;:!?…«»"“”)]+$/gu, ""),
        )
      )
        continue;
      const lower = word.toLowerCase();
      if (COMMON_WORDS.has(lower)) continue;
      const known = counts.get(lower);
      if (!known) counts.set(lower, { word, count: 1 });
      else {
        known.count += 1;
        // A capital that is not always there comes from the start of a sentence.
        if (word === lower) known.word = lower;
      }
    }
  }
  return [...counts.values()]
    .filter(({ count }) => count >= 3)
    .sort(
      (one, other) =>
        other.count - one.count || one.word.localeCompare(other.word),
    )
    .slice(0, limit);
}

/** The most columns that can still be told apart. */
const MOST_COLUMNS = 62;

export type InsightSpan = InsightDay & { span: "day" | "week" | "month" };

/** Long periods week by week, or month by month, so that a chart stays readable. */
export function groupDays(days: readonly InsightDay[]): InsightSpan[] {
  const span =
    days.length <= MOST_COLUMNS
      ? "day"
      : days.length <= MOST_COLUMNS * 7
        ? "week"
        : "month";
  const spans = new Map<number, InsightSpan>();
  for (const day of days) {
    const date = new Date(day.atMs);
    const atMs =
      span === "day"
        ? day.atMs
        : span === "week"
          ? startOfDay(date, (date.getDay() + 6) % 7).getTime()
          : new Date(date.getFullYear(), date.getMonth(), 1).getTime();
    const known = spans.get(atMs) ?? { span, atMs, words: 0, dictations: 0 };
    known.words += day.words;
    known.dictations += day.dictations;
    spans.set(atMs, known);
  }
  return [...spans.values()];
}

/** Where the most words are, or nothing when there are none. */
export function busiest(counts: readonly number[]): number | undefined {
  const most = Math.max(...counts);
  return most > 0 ? counts.indexOf(most) : undefined;
}

/** What is worth showing of a text that is asked for by its recording. */
export function openingWords(capture: SavedCapture, most = 12): string {
  const words = (captureTexts(capture)[0]?.text ?? "").split(/\s+/);
  return words.length > most
    ? `${words.slice(0, most).join(" ")} …`
    : words.join(" ");
}
