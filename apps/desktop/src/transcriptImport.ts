/**
 * Reads transcripts that were made somewhere else: subtitles (SRT and VTT),
 * text and Markdown, and JSON, of Sonolect itself, OpenWhispr, Otter,
 * Fireflies, Whisper and others. Only what a file says is kept: no time and
 * no speaker is made up.
 */
import { withoutEntities } from "./htmlText";

export type ImportedSegment = {
  startMs: number;
  endMs: number;
  text: string;
  speaker?: string;
};

export type ImportedTranscript = {
  title: string;
  /** When it was recorded, if the file or its name says so. */
  createdAtMs?: number;
  durationMs: number;
  language?: string;
  transcript: string;
  /** Empty for a text without times and speakers. */
  segments: ImportedSegment[];
  /** Whether the segments have times. Speakers can come without. */
  timed: boolean;
  speakers: string[];
};

/** Why nothing was found: said to the user by the page. */
export type TranscriptProblem = "empty" | "not-a-transcript" | "too-long";
export type TranscriptsRead =
  | { transcripts: ImportedTranscript[]; problem?: undefined }
  | { transcripts: []; problem: TranscriptProblem };

export const LARGEST_TRANSCRIPT_FILE = 50 * 1024 * 1024;
/** As local_history.rs has them: more is refused there. */
const MOST_SEGMENTS = 20_000;
const LONGEST_TEXT_BYTES = 2_000_000;
const LONGEST_SPEAKER = 80;
const LONGEST_TITLE = 200;

type Found = Partial<Omit<ImportedTranscript, "segments" | "speakers">> & {
  segments?: ImportedSegment[];
};

/* Times, dates and names */

const CLOCK = String.raw`(?:\d{1,3}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?`;

/** "1:02:03.5", "02:03" and "00:02:03,456" in milliseconds. */
function clockMs(text: string): number {
  const [time = "", fraction = ""] = text.trim().split(/[.,]/);
  const seconds = time
    .split(":")
    .reduce((sum, part) => sum * 60 + Number(part), 0);
  return seconds * 1000 + Number(fraction.padEnd(3, "0").slice(0, 3) || 0);
}

const MONTHS = new Map(
  ["en", "fr", "de", "es", "it", "pt", "nl"].flatMap((locale) =>
    Array.from({ length: 12 }, (_, month) => [month, locale] as const).flatMap(
      ([month, locale]) =>
        (["long", "short"] as const).map(
          (length) =>
            [
              new Intl.DateTimeFormat(locale, { month: length, day: "numeric" })
                .formatToParts(new Date(2026, month, 5))
                .find(({ type }) => type === "month")!
                .value.replace(/\.$/, "")
                .toLowerCase(),
              month,
            ] as const,
        ),
    ),
  ),
);

/**
 * The moment a text names, in local time. Not "05/03/2026": that is March for
 * some and May for others.
 */
function momentIn(text: string): number | undefined {
  const iso =
    /(\d{4})-(\d{2})-(\d{2})(?:[T _]+(\d{2})[:.h-](\d{2})(?:[:.-](\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?/.exec(
      text,
    );
  if (iso) {
    const [whole, year, month, day, hour = "12", minute = "00", second, zone] =
      iso;
    if (zone) {
      const at = Date.parse(whole.replace("_", "T").replace(" ", "T"));
      if (!Number.isNaN(at)) return at;
    }
    return moment(year!, Number(month) - 1, day!, hour, minute, second);
  }
  const year = /\b(\d{4})\b/.exec(text);
  const month = (text.toLowerCase().match(/\p{L}+/gu) ?? [])
    .map((word) => MONTHS.get(word))
    .find((found) => found !== undefined);
  const day = /\b(\d{1,2})\b(?!\s*[:h]\s*\d)/.exec(text);
  if (!year || month === undefined || !day) return undefined;
  const time = /\b(\d{1,2})\s*[:h]\s*(\d{2})(?::\d{2})?\s*([ap])?/i.exec(text);
  const half = time?.[3]?.toLowerCase();
  const hour = time
    ? (Number(time[1]) % (half ? 12 : 24)) + (half === "p" ? 12 : 0)
    : 12;
  return moment(year[1]!, month, day[1]!, hour, time?.[2] ?? 0);
}

function moment(
  year: string | number,
  month: number,
  day: string | number,
  hour: string | number,
  minute: string | number,
  second: string | number = 0,
): number | undefined {
  const date = new Date(
    Number(year),
    month,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
  );
  // The 31st of February is no date.
  return date.getMonth() === month && date.getFullYear() >= 1970
    ? date.getTime()
    : undefined;
}

/** Before a colon, these are not somebody who speaks. */
const NO_SPEAKER = new Set(
  (
    "note notes summary résumé title titre subject objet date time heure " +
    "duration durée language langue attention warning remarque important " +
    "example exemple todo action actions agenda question answer réponse " +
    "http https ps re fwd participants attendees kind url source total"
  ).split(" "),
);

/** Whether this can be the name of who speaks, and not the start of a text. */
function isSpeaker(text: string): boolean {
  const name = text.trim();
  return (
    name.length > 0 &&
    name.length <= 60 &&
    /^[^\p{Ll}\s]/u.test(name) &&
    /\p{L}/u.test(name) &&
    !/[?!,;:"“”«»]|…$|\p{Ll}{3}\.$|\d:\d/u.test(name) &&
    name.split(/\s+/).length <= 4 &&
    !NO_SPEAKER.has(name.toLowerCase())
  );
}

const SAID_BY = /^\s*(?:[-–>]\s+)?([^:：\n]{1,60})\s*[:：]\s*([^]*)$/u;

/** "Ada Lovelace: Good morning" */
function speakerOf(
  text: string,
): { speaker: string; text: string } | undefined {
  const [, name = "", said = ""] = SAID_BY.exec(text) ?? [];
  return isSpeaker(name) && !said.startsWith("//")
    ? { speaker: name.trim(), text: said.trim() }
    : undefined;
}

/**
 * Takes the names out of the lines, when that is what stands before their
 * colons: on most of them, and not just once.
 */
function withSpeakers<Line extends { text: string; speaker?: string }>(
  lines: Line[],
  fewestSpeakers: number,
): Line[] {
  const found = lines.map((line) =>
    line.speaker ? undefined : speakerOf(line.text),
  );
  const named = found.filter((one) => one !== undefined);
  const names = new Set(named.map(({ speaker }) => speaker));
  if (
    named.length < 2 ||
    named.length < lines.length * 0.6 ||
    names.size < fewestSpeakers ||
    // In a conversation somebody speaks twice. In a list nobody does.
    (fewestSpeakers > 1 && names.size === named.length) ||
    // A new name on each line is a list of something else.
    (names.size === named.length && named.length > 3)
  )
    return lines;
  return lines.map((line, index) => ({ ...line, ...found[index] }));
}

/* Subtitles */

const CUE = new RegExp(String.raw`^\s*(${CLOCK})\s*-->\s*(${CLOCK})`);
/** What only a player needs: its styles, and where a word begins. */
const VOICE = /<v(?:\.[^\s<>]*)?\s([^<>]+)>/i;
const MARKS = /<\/?[a-z\d][^<>]*>|\{\\[^{}]*\}/i;
/**
 * The words of a line. What is left of a mark inside another one is text like
 * the rest: the page never takes any of it for HTML.
 */
const inPlain = (text: string) =>
  withoutEntities(text.split(MARKS).join("")).replace(/\s+/g, " ").trim();

function readCues(lines: readonly string[], vtt: boolean): ImportedSegment[] {
  const places = lines.flatMap((line, index) =>
    CUE.test(line) ? [index] : [],
  );
  // Captions made live show each line twice: when it is said, and above the
  // next one.
  const rolling =
    vtt && lines.some((line) => /<\d{1,2}:\d{2}[\d:.]*>/.test(line));
  const cues: ImportedSegment[] = [];
  let above = "";
  places.forEach((place, index) => {
    const [, from = "", to = ""] = CUE.exec(lines[place]!)!;
    const startMs = clockMs(from);
    const endMs = Math.max(startMs, clockMs(to));
    let own = lines.slice(place + 1, places[index + 1] ?? lines.length);
    // The line before the next one is its number, or its name.
    const last = own.at(-1)?.trim();
    if (
      index < places.length - 1 &&
      last &&
      (/^\d+$/.test(last) || (own.length > 1 && !own.at(-2)!.trim()))
    )
      own = own.slice(0, -1);
    if (vtt) {
      // An empty line ends it. One with only a space belongs to it.
      const end = own.indexOf("");
      if (end >= 0) own = own.slice(0, end);
    }
    const speaker = own.map((line) => VOICE.exec(line)?.[1]).find(Boolean);
    let said = own.map(inPlain).filter(Boolean);
    if (rolling && said[0] === above) said = said.slice(1);
    const before = cues.at(-1);
    if (rolling && !said.length && before) {
      before.endMs = Math.max(before.endMs, endMs);
      return;
    }
    above = said.at(-1) ?? above;
    const text = said.join(" ");
    if (text)
      cues.push({
        startMs,
        endMs,
        text,
        ...(speaker ? { speaker: inPlain(speaker) } : {}),
      });
  });
  return withSpeakers(cues, 1);
}

/* Texts */

const RULE = /^\s*(?:[─—–_=*]{5,}|-{3,}|\*{3,})\s*$/;
/** "[00:01:02] Ada: Hello", "0:05 Hello" */
const TIME_FIRST = new RegExp(
  String.raw`^\s*[[(]?(${CLOCK})[\])]?\s*(?:[-–—:|]\s*)?(.*)$`,
);
/** "Ada Lovelace  0:05", "Ada (00:01:02): Hello" */
const TIME_AFTER = new RegExp(
  String.raw`^\s*(.{1,60}?)\s*[-–—|,]?\s*[[(]?(${CLOCK})[\])]?\s*:?(?:\s+(.*))?$`,
);
const PROMOTION = /^\s*transcribed by https?:\/\/\S+\s*$/i;

type Head = {
  /** How the line has it: a file does it one way. */
  form: "in brackets" | "first" | "after";
  startMs: number;
  name: string;
  text: string;
};

function headOf(whole: string): Head | undefined {
  // A long gap would be searched again from each of its spaces.
  const line = whole.replace(/\s+/g, " ");
  const first = TIME_FIRST.exec(line);
  if (first) {
    const rest = first[2]!.trim();
    const said = speakerOf(rest);
    return {
      form: /^\s*[[(]/.test(line) ? "in brackets" : "first",
      startMs: clockMs(first[1]!),
      name: said?.speaker ?? "",
      text: said ? said.text : rest,
    };
  }
  const after = TIME_AFTER.exec(line);
  return after && isSpeaker(after[1]!)
    ? {
        form: "after",
        startMs: clockMs(after[2]!),
        name: after[1]!.trim(),
        text: after[3]?.trim() ?? "",
      }
    : undefined;
}

/**
 * The parts of a text whose lines say when they begin, if they do, and the
 * lines above the first of them.
 */
function readTimedText(lines: readonly string[]): {
  above: string[];
  segments: ImportedSegment[];
} {
  const none = { above: [], segments: [] };
  const all = lines.flatMap((line, place) => {
    const head = headOf(line);
    return head ? [{ ...head, place }] : [];
  });
  const alike = all.filter(({ form }) => form === all[0]!.form);
  let latest = 0;
  // "10:30 is fine" is something that was said.
  const heads = alike.filter(({ startMs }) => {
    if (startMs < latest) return false;
    latest = startMs;
    return true;
  });
  const above = lines
    .slice(0, heads[0]?.place)
    .map((line) => line.trim())
    .filter(Boolean);
  const fewest = above.length ? 3 : heads[0]?.form === "in brackets" ? 1 : 2;
  if (
    heads.length < fewest ||
    heads.length < alike.length * 0.9 ||
    above.length > 3
  )
    return none;
  const bodies = heads.map(({ place }, at) =>
    lines
      .slice(place + 1, heads[at + 1]?.place ?? lines.length)
      .map((line) => line.trim())
      .filter(Boolean)
      .join("\n"),
  );
  // "[00:01:02] Ada" with what she says on the next line.
  const named =
    bodies.every(Boolean) &&
    heads.every(({ name, text }) => name || isSpeaker(text));
  const segments = heads.map(({ startMs, name, text }, at) => {
    const speaker = name || (named ? text : "");
    return {
      startMs,
      // Until the next one begins. Nobody says when the last one ends.
      endMs: heads[at + 1]?.startMs ?? startMs,
      text: [named && !name ? "" : text, bodies[at]].filter(Boolean).join("\n"),
      ...(speaker ? { speaker } : {}),
    };
  });
  return { above, segments: segments.filter(({ text }) => text) };
}

/** Who says what, in a text without times. */
function readDialogue(lines: readonly string[]): ImportedSegment[] {
  const said = lines
    .map((line) => ({ text: line.trim() }))
    .filter(({ text }) => text);
  const found: { text: string; speaker?: string }[] = withSpeakers(said, 2);
  if (found === said) return [];
  const segments: ImportedSegment[] = [];
  for (const { text, speaker } of found) {
    const before = segments.at(-1);
    // A line without a name goes on where the one before it stopped.
    if (!speaker && before) before.text = `${before.text}\n${text}`.trim();
    else
      segments.push({
        startMs: 0,
        endMs: 0,
        text,
        ...(speaker ? { speaker } : {}),
      });
  }
  return segments.filter(({ text }) => text);
}

/** What stands above the transcript itself: its title and its date. */
function readHeader(lines: string[]): { header: Found; body: string[] } {
  const header: Found = {};
  const rule = lines.slice(0, 12).findIndex((line) => RULE.test(line));
  const top = lines.slice(0, Math.max(rule, 0)).filter((line) => line.trim());
  // A long text above a line is a text, not a header.
  if (rule > 0 && top.length <= 4 && top.every((line) => line.length <= 220)) {
    const [title = "", ...more] = top;
    const createdAtMs = more.map(momentIn).find((at) => at !== undefined);
    if (createdAtMs !== undefined || more.length === 0)
      return {
        header: {
          title: title.trim(),
          ...(createdAtMs === undefined ? {} : { createdAtMs }),
        },
        body: lines.slice(rule + 1),
      };
  }
  return { header, body: lines };
}

/** Markdown without its marks: the Library shows texts as they are. */
function withoutMarks(line: string): string {
  return line
    .replace(/^\s{0,3}#{1,6}\s+/, "")
    .replace(/(\*\*|__)(?=\S)(.{0,2000}?\S)\1/g, "$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\\([\\`*_{}[\]()#+\-.!>])/g, "$1");
}

function readText(content: string, markdown: boolean): Found {
  let lines = content.split(/\r\n?|\n/).filter((line) => !PROMOTION.test(line));
  let title: string | undefined;
  if (markdown) {
    const first = lines.findIndex((line) => line.trim());
    const heading = /^\s{0,3}#\s+(.+)$/.exec(lines[first] ?? "");
    lines = lines.map((line) => (RULE.test(line) ? line : withoutMarks(line)));
    if (heading) title = lines[first]!.trim();
  }
  const { header, body } = readHeader(lines);
  if (title && body === lines) {
    const place = lines.findIndex((line) => line.trim());
    lines = lines.slice(place + 1);
  } else lines = body;
  const found: Found = { ...(title ? { title } : {}), ...header };
  const { above, segments: timed } = readTimedText(lines);
  if (above.length) {
    const createdAtMs = above.map(momentIn).find((at) => at !== undefined);
    if (createdAtMs !== undefined) found.createdAtMs ??= createdAtMs;
    const name = above.find((line) => momentIn(line) === undefined);
    if (name) found.title ??= name;
    const rest = above.filter(
      (line) => line !== found.title && momentIn(line) === undefined,
    );
    if (rest.length)
      timed.unshift({ startMs: 0, endMs: 0, text: rest.join("\n") });
  }
  return {
    ...found,
    segments: timed.length ? timed : readDialogue(lines),
    timed: timed.length > 0,
    transcript: lines
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
  };
}

/* JSON */

type Item = Record<string, unknown>;
const isItem = (value: unknown): value is Item =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const firstOf = (item: Item, ...names: string[]): unknown =>
  names
    .map((name) => item[name])
    .find((value) => value !== undefined && value !== null && value !== "");
const textOf = (item: Item, ...names: string[]): string => {
  const value = firstOf(item, ...names);
  return typeof value === "string" ? value.trim() : "";
};

/** A time in seconds, or as a clock. */
function secondsAsMs(value: unknown): number | undefined {
  if (typeof value === "number")
    return Number.isFinite(value) ? value * 1000 : undefined;
  if (typeof value !== "string") return undefined;
  if (new RegExp(`^\\s*${CLOCK}\\s*$`).test(value)) return clockMs(value);
  const number = Number(value.trim() || Number.NaN);
  return Number.isFinite(number) ? number * 1000 : undefined;
}

function timeOf(item: Item, end: boolean): number | undefined {
  const inMs = firstOf(
    item,
    end ? "endMs" : "startMs",
    end ? "end_ms" : "start_ms",
  );
  if (typeof inMs === "number" && Number.isFinite(inMs)) return inMs;
  // whisper.cpp has both ends of a part together.
  const offsets = item.offsets;
  if (isItem(offsets)) {
    const at = offsets[end ? "to" : "from"];
    if (typeof at === "number") return at;
  }
  return secondsAsMs(
    end
      ? firstOf(item, "end", "end_time", "endTime", "endTimestamp")
      : firstOf(item, "start", "start_time", "startTime", "timestamp", "time"),
  );
}

function speakerIn(item: Item): string {
  const value = firstOf(
    item,
    "speaker_name",
    "speakerName",
    "speaker",
    "speaker_label",
  );
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return `Speaker ${value}`;
  return isItem(value) ? textOf(value, "name", "displayName") : "";
}

const PARTS = ["segments", "sentences", "transcription", "transcript"] as const;
const SAID = ["text", "sentence", "content"] as const;

function partsOf(list: readonly unknown[]): Found {
  const parts = list.filter(isItem).flatMap((item) => {
    const text = textOf(item, ...SAID);
    if (!text) return [];
    const speaker = speakerIn(item);
    return [
      {
        start: timeOf(item, false),
        end: timeOf(item, true),
        text,
        ...(speaker ? { speaker } : {}),
      },
    ];
  });
  const timed =
    parts.length > 0 && parts.every(({ start }) => start !== undefined);
  if (!timed && !parts.some((part) => "speaker" in part))
    return { transcript: parts.map(({ text }) => text).join("\n\n") };
  return {
    timed,
    segments: parts.map(({ start = 0, end, ...part }, at) => ({
      ...part,
      startMs: timed ? start : 0,
      endMs: timed ? (end ?? parts[at + 1]?.start ?? start) : 0,
    })),
  };
}

/** One recording, as any of the apps writes it. */
function recordingOf(item: Item): Found | undefined {
  const about = isItem(item.metadata) ? { ...item, ...item.metadata } : item;
  const list = PARTS.map((name) => item[name]).find(Array.isArray);
  const parts = list ? partsOf(list) : {};
  const transcript = textOf(
    item,
    "transcript",
    "text",
    "final_text",
    "finalText",
    "raw_text",
    "original_text",
  );
  if (!parts.segments?.length && !parts.transcript && !transcript)
    return undefined;
  const when = firstOf(
    about,
    "createdAtMs",
    "createdAt",
    "created_at",
    "recordedAt",
    "dateString",
    "date",
    "timestamp",
  );
  // Seconds since 1970, milliseconds, or a text.
  const createdAtMs =
    typeof when === "number"
      ? when > 1e11
        ? when
        : when > 1e8
          ? when * 1000
          : undefined
      : typeof when === "string"
        ? momentIn(when)
        : undefined;
  const lengthMs =
    firstOf(about, "durationMs", "duration_ms") ??
    secondsAsMs(firstOf(about, "duration_seconds", "durationSeconds"));
  const inside = isItem(item.result) ? { ...about, ...item.result } : about;
  const language = textOf(inside, "language");
  const title = textOf(about, "title");
  return {
    ...parts,
    ...(transcript && !list ? { transcript } : {}),
    ...(title ? { title } : {}),
    ...(createdAtMs === undefined ? {} : { createdAtMs }),
    ...(typeof lengthMs === "number" ? { durationMs: lengthMs } : {}),
    ...(language ? { language } : {}),
  };
}

function readJson(value: unknown): Found[] {
  if (isItem(value)) {
    const several = firstOf(
      value,
      "transcripts",
      "transcriptions",
      "recordings",
    );
    if (Array.isArray(several)) return readJson(several);
    const one = recordingOf(value);
    return one ? [one] : [];
  }
  if (!Array.isArray(value)) return [];
  const items = value.filter(isItem);
  // The parts of one recording say when, or who. A recording says which day.
  const isPart = (item: Item) =>
    textOf(item, ...SAID) !== "" &&
    !firstOf(item, "createdAt", "createdAtMs", "created_at", "date") &&
    (timeOf(item, false) !== undefined || speakerIn(item) !== "");
  if (items.length && items.every(isPart)) return [partsOf(items)];
  return items.flatMap((item) => recordingOf(item) ?? []);
}

/* All of them */

/** "GMT20260305-140700_Recording.transcript.vtt" is what Zoom calls one. */
function momentOfName(name: string): number | undefined {
  const zoom = /GMT(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/.exec(name);
  if (!zoom) return momentIn(name);
  const [, ...parts] = zoom;
  const [year, month, day, hour, minute, second] = parts.map(Number);
  return Date.UTC(year!, month! - 1, day, hour, minute, second);
}

const cut = (text: string, most: number) =>
  text.length > most ? [...text].slice(0, most).join("").trim() : text;

/** A language as the engine names it, "fr" and not "Français". */
function languageCode(text: string | undefined): string | undefined {
  const [code = ""] = (text ?? "").toLowerCase().split(/[-_]/);
  return /^[a-z]{2,3}$/.test(code) ? code : undefined;
}

function finished(found: Found, name: string): ImportedTranscript | undefined {
  const segments = (found.segments ?? []).map(({ speaker, ...segment }) => ({
    ...segment,
    startMs: Math.max(0, Math.round(segment.startMs)),
    endMs: Math.max(0, Math.round(segment.startMs), Math.round(segment.endMs)),
    ...(speaker ? { speaker: cut(speaker, LONGEST_SPEAKER) } : {}),
  }));
  const transcript = segments.length
    ? segments.map(({ text }) => text).join("\n\n")
    : (found.transcript ?? "").trim();
  if (!transcript) return undefined;
  const speakers = [
    ...new Set(segments.flatMap(({ speaker }) => speaker ?? [])),
  ];
  const language = languageCode(found.language);
  const createdAtMs = found.createdAtMs ?? momentOfName(name);
  return {
    title: cut(
      found.title?.replace(/\s+/g, " ").trim() ||
        name.replace(/(?:\.transcript)?\.[^.]+$/, "").trim(),
      LONGEST_TITLE,
    ),
    durationMs: Math.max(
      0,
      Math.round(found.durationMs ?? 0),
      ...segments.slice(-1).map(({ endMs }) => endMs),
    ),
    transcript,
    segments,
    timed: segments.length > 0 && (found.timed ?? true),
    speakers,
    // A clock that runs ahead does not make a recording of tomorrow.
    ...(createdAtMs !== undefined && createdAtMs <= Date.now()
      ? { createdAtMs }
      : {}),
    ...(language ? { language } : {}),
  };
}

/** Reads the transcripts of one file: one, or several from a JSON file. */
export function readTranscripts(
  name: string,
  content: string,
): TranscriptsRead {
  const text = content.replace(/^\uFEFF/, "");
  if (!text.trim()) return { transcripts: [], problem: "empty" };
  const nothing: TranscriptsRead = {
    transcripts: [],
    problem: "not-a-transcript",
  };
  let found: Found[];
  if (/\.json$/i.test(name) || /^\s*[[{]\s*["{[]/.test(text)) {
    try {
      found = readJson(JSON.parse(text));
    } catch {
      // "[Music] We begin" is a text that starts with a bracket.
      if (/\.json$/i.test(name)) return nothing;
      found = [readText(text, false)];
    }
  } else {
    // Bytes of a picture or a document, whatever the file is called.
    if (/\0/.test(text.slice(0, 4096))) return nothing;
    const lines = text.split(/\r\n?|\n/);
    const vtt = /^\s*WEBVTT/.test(text);
    if (vtt || lines.some((line) => CUE.test(line))) {
      const language = /^Language:\s*(\S+)/m.exec(text.slice(0, 400))?.[1];
      found = [
        {
          segments: readCues(lines, vtt),
          timed: true,
          ...(language ? { language } : {}),
        },
      ];
    } else found = [readText(text, /\.(?:md|markdown)$/i.test(name))];
  }
  const transcripts = found.flatMap((one) => finished(one, name) ?? []);
  if (!transcripts.length) return nothing;
  const bytes = new TextEncoder();
  return transcripts.some(
    ({ transcript, segments }) =>
      segments.length > MOST_SEGMENTS ||
      bytes.encode(transcript).length > LONGEST_TEXT_BYTES,
  )
    ? { transcripts: [], problem: "too-long" }
    : { transcripts };
}

/* What is there already */

type Known = { createdAtMs: number; transcript: string | null };
const wordsOnly = (text: string) =>
  text.toLowerCase().replace(/\s+/g, " ").trim();
/** Short ones are often said twice: "Yes." is not the "Yes." of last week. */
const SAYS_ENOUGH = 60;

/**
 * Tells of each transcript whether it is in the library already, or was
 * further up in the list.
 */
export function alreadyThere(
  library: readonly Known[],
  added: readonly Known[],
): boolean[] {
  const times = new Map<string, number[]>();
  const note = ({ transcript, createdAtMs }: Known) => {
    const text = wordsOnly(transcript ?? "");
    const others = times.get(text) ?? [];
    times.set(text, [...others, createdAtMs]);
    return text.length >= SAYS_ENOUGH
      ? others.length > 0
      : others.some((at) => Math.abs(at - createdAtMs) < 60_000);
  };
  library.forEach(note);
  return added.map(note);
}
