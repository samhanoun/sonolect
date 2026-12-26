/** What the reader shows of times, sizes, places and voices. No React here. */
import { formatSize } from "../../captureStorage";
import { isWindowsPlatform } from "../../desktopNative";
import type { LocaleKeys, Translator } from "../../i18n";
import type { PlayerState, SleepTimer } from "../../reader/player";
import { baseLanguage, spokenCharacters } from "../../reader/sentences";
import type {
  Block,
  BookSummary,
  DocumentFormat,
  Position,
  ReaderVoice,
} from "../../reader/types";

const RIGHT_TO_LEFT =
  /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;
/** What is looked at for the first letter of a text. */
const FIRST_CHARACTERS = 500;

/**
 * The direction of a text, from its first letter. For a field that may hold a
 * whole book: with `dir="auto"`, the web engine looks for it at each key, and
 * a line of a million characters then takes seconds.
 */
export function textDirection(text: string): "ltr" | "rtl" {
  const letter = /\p{L}/u.exec(text.slice(0, FIRST_CHARACTERS))?.[0] ?? "";
  return RIGHT_TO_LEFT.test(letter) ? "rtl" : "ltr";
}

/** "227 MB": a download, to the nearest megabyte. */
export function downloadSize(bytes: number, locale: string): string {
  return formatSize(Math.round(bytes / 1_000_000) * 1_000_000, locale);
}

/** "3 h 12 min left". */
export function timeLeftText(t: Translator, ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return t("studio.reader.timeLeft.soon");
  if (minutes < 60) return t.count("studio.reader.timeLeft.minutes", minutes);
  return t("studio.reader.timeLeft.hours", {
    hours: Math.floor(minutes / 60).toLocaleString(t.locale),
    minutes: String(minutes % 60).padStart(2, "0"),
  });
}

/** "1.25×". */
export function speedText(speed: number, locale: string): string {
  return `${speed.toLocaleString(locale, { maximumFractionDigits: 2 })}×`;
}

/** Without the dust of adding 0.1 again and again. */
export function changedSpeed(speed: number, by: number): number {
  return Math.round((speed + by) * 100) / 100;
}

/** How much of a document is read, from 0 to 1. */
export function shareRead(
  book: Pick<BookSummary, "characters" | "charactersRead">,
): number {
  if (book.characters <= 0) return 0;
  return Math.min(1, book.charactersRead / book.characters);
}

/** "42%". Only a document read to its end says 100. */
export function percentText(share: number, locale: string): string {
  const shown = share >= 1 ? 1 : Math.min(0.99, share);
  return shown.toLocaleString(locale, {
    style: "percent",
    maximumFractionDigits: 0,
  });
}

/**
 * The position after this many characters read aloud: where a place on the
 * progress bar leads.
 */
export function positionAfter(
  blocks: readonly Block[],
  characters: number,
): Position {
  let low = 0;
  let high = Math.max(0, blocks.length - 1);
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    const before = spokenCharacters(blocks, { block: middle, offset: 0 });
    if (before <= characters) low = middle;
    else high = middle - 1;
  }
  const start = spokenCharacters(blocks, { block: low, offset: 0 });
  return { block: low, offset: Math.max(0, Math.round(characters - start)) };
}

const STATES: Record<PlayerState, LocaleKeys> = {
  idle: "studio.reader.state.ready",
  preparing: "studio.reader.state.preparing",
  playing: "studio.reader.state.playing",
  paused: "studio.reader.state.paused",
  waiting: "studio.reader.state.waiting",
  ended: "studio.reader.state.ended",
  error: "studio.reader.state.error",
};

export const stateText = (t: Translator, state: PlayerState) =>
  t(STATES[state]);

/** The voice is reading, or about to: the button then says "Pause". */
export const isReading = (state: PlayerState) =>
  state === "playing" || state === "preparing" || state === "waiting";

/** "Stops in 12 min", "At the end of the chapter"; "" without a timer. */
export function sleepText(
  t: Translator,
  sleep: SleepTimer | null,
  nowMs: number,
): string {
  if (!sleep) return "";
  if (sleep.kind === "chapter") return t("studio.reader.sleep.chapter");
  const minutes = Math.max(1, Math.ceil((sleep.endsAtMs - nowMs) / 60_000));
  return t.count("studio.reader.sleep.in", minutes);
}

const FORMATS: Record<DocumentFormat, LocaleKeys> = {
  paste: "studio.reader.format.paste",
  text: "studio.reader.format.text",
  markdown: "studio.reader.format.markdown",
  docx: "studio.reader.format.docx",
  pdf: "studio.reader.format.pdf",
  epub: "studio.reader.format.epub",
};

export const formatName = (t: Translator, format: DocumentFormat) =>
  t(FORMATS[format]);

export type VoiceGroup = {
  /** A base tag, "" when the voices do not say. */
  language: string;
  voices: ReaderVoice[];
};

const ENGINES = ["natural", "system", "online"];

/**
 * The voices by language, the wanted one first. In a language, the natural
 * voices come first, then those of the system.
 */
export function voiceGroups(
  voices: readonly ReaderVoice[],
  wanted: string | null | undefined,
  nameOf: (language: string) => string,
): VoiceGroup[] {
  const groups = new Map<string, ReaderVoice[]>();
  for (const voice of voices) {
    const language = baseLanguage(voice.language);
    groups.set(language, [...(groups.get(language) ?? []), voice]);
  }
  const first = baseLanguage(wanted);
  const rank = ({ language }: VoiceGroup) =>
    language === first ? 0 : language ? 1 : 2;
  return [...groups]
    .map(([language, voices]) => ({
      language,
      voices: voices.sort(
        (a, b) =>
          ENGINES.indexOf(a.engine) - ENGINES.indexOf(b.engine) ||
          a.name.localeCompare(b.name),
      ),
    }))
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        nameOf(a.language).localeCompare(nameOf(b.language)),
    );
}

/** Where the user adds a voice to the system, as Windows names the places. */
export const howToAddVoice = (t: Translator) =>
  t(
    isWindowsPlatform()
      ? "studio.reader.addVoiceWindows"
      : "studio.reader.addVoice",
  );

/**
 * The voice to offer for download when none is ready for a language: the one
 * that is the smallest to get.
 */
export function voiceToDownload(
  voices: readonly ReaderVoice[],
  language: string | null | undefined,
): ReaderVoice | undefined {
  const wanted = baseLanguage(language);
  return voices
    .filter(
      (voice) => !voice.installed && baseLanguage(voice.language) === wanted,
    )
    .sort((a, b) => a.downloadBytes - b.downloadBytes)[0];
}
