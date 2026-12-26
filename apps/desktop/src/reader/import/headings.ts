import type { Block, Chapter } from "../types";
import { cleanText, firstCharacters } from "./blocks";

/** Longer than this, a line is a sentence and not a title. */
const MAX_TITLE = 100;

const NUMBER =
  "(?:\\d{1,3}|[ivxlc]{1,7}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty(?:[- ]\\p{L}+)?|first|second|third|un|une|deux|trois|quatre|cinq|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|dix-(?:sept|huit|neuf)|vingt(?:[- ]\\p{L}+)*|trente(?:[- ]\\p{L}+)*|premier|première|deuxième|troisième|eins|zwei|drei|vier|fünf|sechs|sieben|acht|zehn|elf|zwölf|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|primero|primera|segundo|segunda|tercero|tercera|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|primo|prima|secondo|seconda|terzo|terza|um|dois|três|quatro|sete|oito|dez|primeiro|primeira|terceiro|terceira|een|twee|drie|vijf|zes|zeven|negen|tien)";
const PART =
  "(?:chapitre|chapter|chap\\.|kapitel|capítulo|capitulo|capitolo|hoofdstuk|livre|book|buch|libro|livro|boek|partie|part|teil|parte|deel|tome|acte|act)";
const ORDINAL =
  "(?:première|premier|deuxième|seconde|troisième|quatrième|cinquième|sixième|first|second|third|fourth|fifth|erster|erstes|zweiter|zweites|dritter|drittes|vierter|viertes|primera|segunda|tercera|cuarta|prima|seconda|terza|primeira|terceira|eerste|tweede|derde)";

const NUMBERED_PART = new RegExp(
  `^(?:${PART}\\s+${NUMBER}|${ORDINAL}\\s+${PART})(?![\\p{L}\\p{N}’'-])`,
  "iu",
);
const NUMBER_ONLY = new RegExp(
  `^(?:(?:${PART}\\s+)?${NUMBER}|${ORDINAL}\\s+${PART})\\s*[.:–—-]?$`,
  "iu",
);
const ARABIC_PART = /^(?:الفصل|الباب|الجزء|القسم)\s+\S/u;
const NAMED_PART =
  /^(?:prologue|prolog|prólogo|prologo|proloog|epilogue|épilogue|epilog|epílogo|epilogo|epiloog|preface|préface|vorwort|nachwort|prefacio|prefazione|prefácio|voorwoord|foreword|afterword|avant-propos|postface|introduction|einleitung|introducción|introduzione|introdução|inleiding|conclusion|remerciements|acknowledge?ments|مقدمة|المقدمة|خاتمة|الخاتمة)[.:]?$/iu;

/**
 * Whether a line that stands alone names a chapter ("Chapitre 4", "Part Two:
 * The Sea", "Épilogue"). "Chapter 4 shows that it works." does not.
 */
export function isChapterTitle(text: string): boolean {
  if (text.length > MAX_TITLE) return false;
  if (NAMED_PART.test(text) || NUMBER_ONLY.test(text))
    return !/^\p{Ll}/u.test(text) && !isPlainNumber(text);
  if (/[.,;]$/u.test(text)) return false;
  return (
    ARABIC_PART.test(text) ||
    (NUMBERED_PART.test(text) && !/^\p{Ll}/u.test(text) && titleFollows(text))
  );
}

const NUMBERED_TEXT = new RegExp(
  `^(?:exerci[cs]e|exercício|ejercicio|esercizio|übung|oefening|leçon|lesson|lektion|lección|lezione|lição|les|fiche|lettre|letter|brief|carta|lettera|activité|activity|problème|problem|question|séance|session|unité|unit|jour|day|tag|día|giorno|dia|dag|semaine|week|étape|step|scène|scene|poème|poem|sonnet|module|section|annexe|appendix)\\s+${NUMBER}(?![\\p{L}\\p{N}])`,
  "iu",
);

/** Whether a line names one of many short texts: "Exercice 4", "Letter 12". */
export function isNumberedTitle(text: string): boolean {
  return isChapterTitle(text) || NUMBERED_TEXT.test(text);
}

/** After the number of a title comes a mark or a capital, not a verb. */
function titleFollows(text: string): boolean {
  const rest = text.replace(NUMBERED_PART, "");
  return !/^\s+\p{Ll}/u.test(rest);
}

/** "12", "XII" or "XII.": a chapter number, or anything else. */
function isPlainNumber(text: string): boolean {
  return /^(?:\d{1,3}|[IVXLC]{1,7}|[ivxlc]{1,7})\s*[.:–—-]?$/u.test(text);
}

/** The value of a plain number, or NaN. */
export function plainNumber(text: string): number {
  if (!isPlainNumber(text)) return Number.NaN;
  const digits = text.replace(/[^\p{L}\p{N}]/gu, "").toUpperCase();
  if (/^\d+$/.test(digits)) return Number(digits);
  const values: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
  let total = 0;
  for (let at = 0; at < digits.length; at += 1) {
    const value = values[digits[at] ?? ""] ?? 0;
    const next = values[digits[at + 1] ?? ""] ?? 0;
    total += value < next ? -value : value;
  }
  return total;
}

type Paragraph = {
  text: string;
  /** Whether nothing else stands just above it. */
  alone: boolean;
};

/** The paragraphs of a text without headings that are chapter titles. */
export function chapterTitles(paragraphs: readonly Paragraph[]): Set<number> {
  const titles = new Set<number>(countedTitles(paragraphs));
  for (const [at, { text, alone }] of paragraphs.entries())
    if (alone && isChapterTitle(text)) titles.add(at);
  // Several in a row are a table of contents, not chapters.
  let run: number[] = [];
  for (let at = 0; at <= paragraphs.length; at += 1) {
    if (titles.has(at)) {
      run.push(at);
      continue;
    }
    if (run.length > 3) for (const one of run) titles.delete(one);
    run = [];
  }
  return titles;
}

/** Numbers alone on their line, when they count the chapters: 1, 2, 3. */
function countedTitles(paragraphs: readonly Paragraph[]): number[] {
  const numbers: number[] = [];
  let next = 1;
  for (const [at, { text, alone }] of paragraphs.entries()) {
    if (!alone || text.length > 10 || plainNumber(text) !== next) continue;
    numbers.push(at);
    next += 1;
  }
  return numbers.length >= 3 ? numbers : [];
}

/** Text to compare titles with: no accents of case, marks or spaces. */
export function titleKey(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** The start of a text, cut at a word. */
export function shorten(text: string, most: number): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (line.length <= most) return line;
  const words = line
    .slice(0, line.lastIndexOf(" ", most) + 1)
    .replace(/[\s,;:–—-]+$/u, "");
  return words || firstCharacters(line, most);
}

/** All of them are in the page. What follows belongs to the last one. */
const MOST_CHAPTERS = 2_000;

/**
 * The chapters of a document that only has headings: the highest level that
 * gives at least two, with the levels above it.
 */
export function chaptersFrom(
  blocks: readonly Block[],
  documentTitle: string,
): Chapter[] {
  const headings = blocks.flatMap((block, at) =>
    block.kind === "heading"
      ? [{ block: at, level: block.level ?? 1, title: block.text }]
      : [],
  );
  const deepest =
    [1, 2, 3].find(
      (level) => headings.filter((one) => one.level <= level).length >= 2,
    ) ?? 3;
  const wholeTitle = titleKey(documentTitle.slice(0, 1_000));
  const chapters: Chapter[] = [];
  for (const heading of headings) {
    if (heading.level > deepest) continue;
    if (chapters.length >= MOST_CHAPTERS) break;
    const before = chapters.at(-1);
    const follows = before?.block === heading.block - 1;
    if (before && follows && NUMBER_ONLY.test(before.title)) {
      // "Chapter 4", then its name on the next line.
      if (!NUMBER_ONLY.test(heading.title)) {
        before.title = shorten(`${before.title} – ${heading.title}`, 160);
        continue;
      }
    }
    // The title of the whole document, just above its first chapter.
    if (
      before &&
      follows &&
      chapters.length === 1 &&
      titleKey(before.title) === wholeTitle
    )
      chapters.pop();
    chapters.push({ title: shorten(heading.title, 160), block: heading.block });
  }
  return chapters;
}

/**
 * Chapters that a table of contents gives: sorted, one for each block, and
 * their titles in the text made headings where they were plain paragraphs.
 */
export function placeChapters(
  blocks: Block[],
  found: readonly Chapter[],
): Chapter[] {
  const chapters: Chapter[] = [];
  for (const chapter of [...found].sort((a, b) => a.block - b.block)) {
    const title = shorten(cleanText(chapter.title), 160);
    if (title === "" || chapter.block >= blocks.length) continue;
    // Two at the same place: the first one was a page without text.
    if (chapters.at(-1)?.block === chapter.block) chapters.pop();
    chapters.push({ title, block: chapter.block });
  }
  for (const chapter of chapters) markHeadings(blocks, chapter);
  return chapters.slice(0, MOST_CHAPTERS);
}

/** The chapter's title may take several lines: its number, then its name. */
function markHeadings(blocks: Block[], chapter: Chapter) {
  const title = ` ${titleKey(chapter.title)} `;
  for (let at = chapter.block; at < chapter.block + 3; at += 1) {
    const block = blocks[at];
    if (!block || block.kind === "note" || block.text.length > MAX_TITLE)
      return;
    const text = titleKey(block.text);
    if (text === "" || !title.includes(` ${text} `)) return;
    if (block.kind === "paragraph")
      blocks[at] = { ...block, kind: "heading", level: 1 };
  }
}

/** An entry of the table of contents that a file carries. */
export type OutlineItem<Target> = {
  title: string;
  target: Target | undefined;
  children: OutlineItem<Target>[];
};

const MANY_CHAPTERS = 400;

/**
 * The first two levels of a table of contents, in one list: a book in parts
 * has its chapters under them. Only the first level when that is too many.
 */
export function outlineEntries<Target>(
  items: readonly OutlineItem<Target>[],
): { title: string; target: Target }[] {
  const both = items.flatMap((item) => [item, ...item.children]);
  const kept = both.length > MANY_CHAPTERS ? items : both;
  return kept.flatMap(({ title, target }) =>
    target === undefined ? [] : [{ title, target }],
  );
}
