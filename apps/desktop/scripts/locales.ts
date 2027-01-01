/**
 * Looks after the texts of the interface: what a language lacks, what looks
 * wrong in it, which texts nothing shows, and which sentences of the native
 * side have no text. `pnpm locales` prints it all, src/locales.test.ts keeps
 * it that way.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { localizeNativeMessage } from "../src/nativeMessages";
import {
  LAUNCH_LOCALES,
  translatorFor,
  type SupportedLocale,
} from "../src/i18n";
import { ar } from "../src/locales/ar";
import { de } from "../src/locales/de";
import { en, type LocaleKeys } from "../src/locales/en";
import { es } from "../src/locales/es";
import { fr } from "../src/locales/fr";
import { it } from "../src/locales/it";
import { pt } from "../src/locales/pt";

export type Texts = Readonly<Record<string, string>>;
export type Finding = { key: string; why: string };

export const TEXTS: Record<SupportedLocale, Texts> = {
  en,
  fr,
  de,
  es,
  it,
  pt,
  ar,
};

const placeholders = (text: string) =>
  [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join(" ");

/** Names and units that every language writes the same way. */
const SAME_EVERYWHERE =
  /\{\w+\}|https?:\S+|\.md\b|\b(Sonolect|OpenAI|OpenRouter|OpenCode( Zen)?|Groq|Deepgram|Ollama|LM Studio|llama\.cpp|Whisper|Edge|Windows( Terminal)?|Linux|Wayland|macOS|Word|Slack|Discord|Teams|Telegram|WhatsApp|Outlook|Gmail|Thunderbird|Google Docs|VS Code|Markdown|Notion|Obsidian|Excel|Claude|Cursor|MP3|WAV|Opus|FLAC|M4A|CSV|JSON|PCM|SRT|VTT|TXT|PDF|EPUB|API|GPU|CPU|URL|QR|IBAN|GB|MB|kHz|Hz|dB|Ctrl|Alt|Win|Esc|Shift|Enter|AltGr|Ada|Lovelace|example\.com)\b/g;

/** What a language must not write, and why. */
type Rule = readonly [RegExp, string];
const EVERYWHERE: readonly Rule[] = [
  [/^\s|\s$/, "a space at the start or the end"],
  [/ {2}/, "two spaces"],
  [/\.\.\./, "three dots instead of …"],
  [/—/, "a long dash"],
];
const RULES: Partial<Record<SupportedLocale, readonly Rule[]>> = {
  fr: [
    [/ [?!;:»%]|« /, "a space that can break before or after a sign"],
    [/"/, "a straight quote"],
  ],
  de: [
    [/"|“[^“”]*”|«/, "quotes that are not „…“"],
    [/'/, "a straight apostrophe"],
    [/\s[?!;:](?!\S)/, "a space before a sign"],
    [/[\d}] %/, "a space that can break before %"],
    [/\b(du|dir|dich|dein(e[mnrs]?)?)\b/i, "du instead of Sie"],
  ],
  es: [
    [/"|“|”|„/, "quotes that are not «…»"],
    [/'/, "a straight apostrophe"],
    [/\s[?!;:](?!\S)/, "a space before a sign"],
    [/[\d}] %/, "a space that can break before %"],
    [/^[^¿]*\?/, "a question without ¿"],
    [/^[^¡]*!/, "an exclamation without ¡"],
    [/(?<![\p{L}])(tú|tus?|tuy[oa]s?|te|ti|contigo)(?![\p{L}])/iu, "tú"],
  ],
  it: [
    [/"|“|”|„/, "quotes that are not «…»"],
    [/'/, "a straight apostrophe"],
    [/\s[?!;:](?!\S)/, "a space before a sign"],
    [/[\d}]\s%/, "a space before %"],
    [
      /(?<!\p{L})(perchè|poichè|finchè|pò|qual’è|E’)(?!\p{L})/u,
      "a wrong accent",
    ],
  ],
  pt: [
    [/"|«|»|„/, "quotes that are not “…”"],
    [/'/, "a straight apostrophe"],
    [/\s[?!;:](?!\S)/, "a space before a sign"],
    [/[\d}]\s%/, "a space before %"],
    [/(?<!\p{L})(tu|teus?|tuas?|contigo)(?!\p{L})/iu, "tu instead of você"],
    [
      /(?<!\p{L})(ficheiros?|ecrã|utilizador|telemóvel|eliminar|guardar)(?!\p{L})/iu,
      "a word of Portugal",
    ],
  ],
};

/** The sign a text ends with: a translation keeps it. */
const endOf = (text: string) =>
  /[.…:?!]?[)”“»]?$/
    .exec(text.trim())![0]
    .replace(/[)”“»]/, "")
    .replace("!", ".");

/** What is missing in a language, and what looks wrong. */
export function checkLocale(
  locale: SupportedLocale,
  texts: Texts,
  english: Texts = en,
  /** Texts that are right although they are the same as in English. */
  same: readonly string[] = SAME[locale] ?? [],
): Record<"missing" | "extra" | "suspicious", Finding[]> {
  const missing: Finding[] = [];
  const suspicious: Finding[] = [];
  const extra = Object.keys(texts)
    .filter((key) => !Object.hasOwn(english, key))
    .map((key) => ({ key, why: "English has no such text" }));
  for (const [key, original] of Object.entries(english)) {
    const text = texts[key];
    if (!text?.trim()) {
      missing.push({ key, why: original });
      continue;
    }
    const doubt = (why: string) =>
      suspicious.push({ key, why: `${why}: ${text}` });
    if (placeholders(text) !== placeholders(original))
      doubt(`placeholders, English has ${placeholders(original) || "none"}`);
    if (
      text === original &&
      /\p{L}{2}/u.test(original.replace(SAME_EVERYWHERE, "")) &&
      !same.includes(key)
    )
      doubt("the same as in English");
    // French was there before this check and ends some texts in its own way.
    if (locale !== "fr" && endOf(text) !== endOf(original))
      doubt(`another end than “${original.slice(-12)}”`);
    for (const [pattern, why] of [...EVERYWHERE, ...(RULES[locale] ?? [])])
      if (pattern.test(text)) doubt(why);
  }
  for (const key of same)
    if (texts[key] !== english[key])
      suspicious.push({ key, why: "listed as the same, but it is not" });
  return { missing, extra, suspicious };
}

/** Words that a language really shares with English, looked at one by one. */
export const SAME: Partial<Record<SupportedLocale, readonly LocaleKeys[]>> = {
  fr: [
    "studio.nav.notes",
    "studio.version",
    "studio.notes.title",
    "studio.capture.oneMinute",
    "studio.capture.minutes",
    "studio.segments.viewSegments",
    "studio.library.pause",
    "studio.mic.title",
    "studio.mic.numbered",
    "studio.speakers.auto",
    "studio.speakers.segments.one",
    "studio.speakers.segments.other",
    "studio.snippets.variable.date",
    "studio.tray.microphone",
    "studio.sounds.volume",
    "studio.styles.documents",
    "studio.palette.actions",
    "studio.palette.pages",
    "studio.reader.library",
    "studio.reader.page",
    "studio.reader.volume",
    "studio.reader.exportFormat",
    "studio.modelDownload.pause",
    "studio.assistant.title",
    "assistant.title",
    "studio.trash.note",
  ],
  de: [
    "studio.version",
    "studio.group.system",
    "studio.library.retryOnline",
    "studio.segments.viewText",
    "studio.library.pause",
    "studio.rules.chat",
    "studio.shortcuts.sheetSonolect",
    "studio.look.size.100",
    "studio.updates.title",
    "studio.startup.title",
    "studio.styles.chat",
    "studio.styles.tone.neutral",
    "studio.transforms.own.name",
    "studio.summary.template.meeting",
    "studio.summary.template.interview",
    "studio.reader.format.text",
    "studio.reader.pause",
    "studio.reader.sleep.minutes",
    "studio.reader.engine.system",
    "studio.reader.engine.online",
    "studio.modelDownload.pause",
    "studio.filters.app",
  ],
  es: [
    "studio.rules.chat",
    "studio.keys.insert",
    "studio.look.size.100",
    "studio.styles.chat",
    "studio.styles.tone.formal",
    "studio.transforms.formal",
    "studio.summary.template.general",
    "studio.reader.exportFormat",
    "studio.reader.engine.natural",
    "assistant.add.no",
  ],
  it: [
    "studio.nav.home",
    "studio.library.kindFile",
    "studio.transcripts.files.one",
    "studio.library.retryOnline",
    "studio.rules.chat",
    "studio.keys.backspace",
    "studio.shortcuts.sheetSonolect",
    "studio.sounds.volume",
    "studio.startup.title",
    "studio.reader.password",
    "studio.reader.volume",
    "studio.reader.exportFormat",
    "studio.reader.engine.online",
    "assistant.add.no",
    "studio.filters.app",
  ],
  pt: [
    "studio.library.retryOnline",
    "studio.rules.chat",
    "studio.keys.backspace",
    "studio.keys.delete",
    "studio.keys.insert",
    "studio.keys.home",
    "studio.keys.end",
    "studio.keys.pageUp",
    "studio.keys.pageDown",
    "studio.keys.capsLock",
    "studio.paste.method.shiftInsert",
    "studio.sounds.volume",
    "studio.look.size.100",
    "studio.styles.chat",
    "studio.styles.tone.formal",
    "studio.transforms.formal",
    "studio.reader.volume",
    "studio.reader.engine.natural",
    "studio.reader.engine.online",
  ],
};

const here = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(path, "utf8");

/** Every file of the interface that can show a text. */
function pageSources(folder = join(here, "src")): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory())
      return entry.name === "locales" || entry.name === "testing"
        ? []
        : pageSources(path);
    return /(?<!\.test)\.tsx?$/.test(entry.name) ? [read(path)] : [];
  });
}

/**
 * The texts whose key stands nowhere in the code, not even with a part that is
 * filled in, as in `studio.cleanup.${level}`. The native side says its own.
 */
export function unusedTexts(
  keys: readonly string[] = Object.keys(en),
  sources: readonly string[] = pageSources(),
): string[] {
  const said = new Set<string>();
  const shapes: RegExp[] = [];
  for (const source of sources) {
    for (const [, key = ""] of source.matchAll(
      /["'`]([\w-]+(?:\.[\w-]+)*)["'`]/g,
    ))
      said.add(key);
    for (const [, key = ""] of source.matchAll(/`([\w.-]*\$\{[^`\s]*)`/g)) {
      const parts = key.split(/\$\{[^}]*\}/);
      if (/[a-z]{3,}\./i.test(parts.join("")))
        shapes.push(
          new RegExp(
            `^${parts.map((part) => part.replaceAll(".", "\\.")).join("[\\w.-]+")}$`,
          ),
        );
    }
  }
  const used = (key: string) =>
    said.has(key) || shapes.some((shape) => shape.test(key));
  return keys.filter(
    (key) =>
      !key.startsWith("native.") &&
      !used(key) &&
      !used(key.replace(/\.(one|other)$/, "")),
  );
}

/** Parts of the native side whose sentences no page shows, and why. */
const NOT_SHOWN: readonly (readonly [RegExp, string])[] = [
  [/^ai_tools\.rs /, "answers to AI tools, which read English"],
  [/^(command_line|startup)\.rs /, "said in the terminal"],
  [
    / Usage: |^speakers\.rs .* is not the speaker model/,
    "said in the terminal",
  ],
  [
    /^diagnostics\.rs (Sonolect \{|\{name\} build|.*the same again)/,
    "lines of the log",
  ],
  [/^clipboard_win\.rs /, "pasteTarget.ts says what became of the text"],
  [/^insertion\.rs /, "pasteTarget.ts says what became of the text"],
  [/^sync\.rs (Invalid sync|The sync (request|server))/, "syncMessages.ts"],
  [/^tray\.rs /, "the menu before the window has told its language"],
  [/^updates\.rs The update was not installed/, "said in the terminal"],
  [/^graphics_card\.rs The graphics card is not used/, "said in the terminal"],
  [/^spoken_text\.rs /, "what a voice says, in its own language"],
  [/^main\.rs Failed to open Accessibility/, "no page asks for it"],
  [
    /^local_history\.rs These are too many files/,
    "the page sends fewer at once",
  ],
  [/^online\.rs Edit the following text/, "what a language model is told"],
];

/**
 * The sentences in a Rust file, without its comments and its tests. What has
 * fewer than three words and no full stop is a name, not a sentence.
 */
export function rustSentences(source: string): string[] {
  const sentences: string[] = [];
  let depth = 0;
  let inTests: number | undefined;
  let testsNext = false;
  // Comments, raw strings, strings, letters, and what opens and closes a block.
  const token =
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|\br(#*)"([\s\S]*?)"\1|"((?:[^"\\]|\\[\s\S])*)"|'(?:[^'\\\n]|\\[^\n]+?)'|#\[cfg\((?:all\()?test\b[^\]]*\]|[{};]/g;
  for (const [all, , raw, quoted] of source.matchAll(token)) {
    if (all.startsWith("#[cfg")) testsNext = true;
    else if (all === "{") {
      depth += 1;
      if (testsNext) {
        inTests ??= depth;
        testsNext = false;
      }
    } else if (all === "}") {
      if (inTests === depth) inTests = undefined;
      depth -= 1;
    } else if (all === ";") testsNext = false;
    else if (inTests === undefined) {
      const text = (raw ?? quoted ?? "")
        // A backslash at the end of a line joins it to the next one.
        .replace(/\\\r?\n\s*/g, "")
        .replace(/\\(["\\])/g, "$1");
      if (
        /^[A-Z{"]/.test(text) &&
        /[a-z]{2}/.test(text) &&
        !/[\\\n]|::/.test(text) &&
        (/\S+ \S+ \S+/.test(text) || /\w{3}[.!?]$/.test(text))
      )
        sentences.push(text);
    }
  }
  return sentences;
}

/** The sentences the native side can answer with that have no text of theirs. */
export function untranslatedSentences(): string[] {
  const folder = join(here, "src-tauri", "src");
  const t = translatorFor("fr");
  return readdirSync(folder)
    .filter((name) => name.endsWith(".rs"))
    .flatMap((name) =>
      rustSentences(read(join(folder, name)))
        .filter(
          (sentence) =>
            !NOT_SHOWN.some(([part]) => part.test(`${name} ${sentence}`)),
        )
        // Only what is fixed counts: a text that is all placeholder is not.
        .filter((sentence) =>
          /[A-Za-z]{3}/.test(sentence.replace(/\{[^}]*\}/g, "")),
        )
        .filter((sentence) => {
          const said = sentence.replace(/\{[^}]*\}/g, "7");
          return localizeNativeMessage(said, t) === said;
        })
        .map((sentence) => `${name}: ${sentence}`),
    );
}

function print() {
  let problems = 0;
  const list = (title: string, lines: readonly string[]) => {
    problems += lines.length;
    if (lines.length) console.log(`\n${title}\n  ${lines.join("\n  ")}`);
  };
  for (const locale of LAUNCH_LOCALES) {
    if (locale === "en") continue;
    const found = checkLocale(locale, TEXTS[locale]);
    for (const [what, findings] of Object.entries(found))
      list(
        `${locale}, ${what}: ${findings.length}`,
        findings.map(({ key, why }) => `${key}  ${why}`),
      );
  }
  list("Texts that nothing shows", unusedTexts());
  list("Native sentences without a text", untranslatedSentences());
  console.log(
    problems
      ? `\n${problems} to look at.`
      : `${LAUNCH_LOCALES.join(", ")}: ${Object.keys(en).length} texts, nothing to look at.`,
  );
  process.exitCode = problems ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) print();
