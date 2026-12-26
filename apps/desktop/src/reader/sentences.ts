/**
 * Where the sentences of a document start and end, for the voice and for the
 * highlight. Everything works on one block at a time and only as far as it
 * is asked, so a whole book costs nothing until it is read.
 */
import type { Block, Position, Span, SpeechPiece } from "./types";

/** A longer sentence is cut, at a comma when there is one. */
const LONGEST_SENTENCE = 300;
/** A cut leaves at least this much on each side of it. */
const SHORTEST_PART = 40;
/** A piece of about 20 seconds, in characters. */
const FULL_PIECE = 300;

/** Something a voice can say. */
const SAYABLE = /[\p{L}\p{N}]/u;

/**
 * Abbreviations a sentence does not end after, as they are written. Words
 * that end a sentence as often as not ("etc.", "Inc.", "p.m.") are left out:
 * those only go on when the next word is in lower case.
 */
const ABBREVIATIONS =
  "Mr Mrs Ms Mme Mmes Mlle Mlles MM Dr Drs Prof St Ste cf e.g i.e vs viz approx ca env";
const MORE_ABBREVIATIONS: Record<string, string> = {
  en: "Rev Gen Col Sgt Capt Lt Cpl Maj Sen Rep Hon Gov Mt Ft al esp incl dept est",
  fr: "Me Pr Mgr Vve av apr ex éd réf boul bd",
  de: "Hr Fr Frl Dipl Ing z d u o z.b d.h u.a bzw evtl ggf inkl sog vgl geb gest",
  es: "Sr Sra Srta Sres Dra D Dª Dña Ud Uds Vd Vds Lic Ing EE p.ej ej av avda",
  it: "Sig Sigg Dott Avv Ing Geom Arch ecc es",
  pt: "Sr Sra Srs Srta Dra Eng Exmo Exma av",
  nl: "Dhr Mevr Mw Ir bijv o.a d.w.z m.b.t",
};
/** Abbreviations that go on only before a number: "p. 12", "no. 4". */
const NUMBERED = new Set(
  "p pp art fig figs vol vols chap ch no nos nr sec sect eq n t s bd abb str núm num pág págs cap lib v l tab".split(
    " ",
  ),
);

const abbreviations = new Map<string, Set<string>>();
function abbreviationsOf(language: string) {
  let known = abbreviations.get(language);
  if (!known) {
    const more = MORE_ABBREVIATIONS[language] ?? "";
    known = new Set(`${ABBREVIATIONS} ${more}`.split(" "));
    abbreviations.set(language, known);
  }
  return known;
}

/** "fr" for "fr-FR"; empty when the language is unknown. */
export function baseLanguage(language: string | null | undefined): string {
  return language?.toLowerCase().split(/[-_]/)[0] ?? "";
}

const segmenters = new Map<string, Intl.Segmenter | null>();
function segmenterFor(language: string): Intl.Segmenter | null {
  let segmenter = segmenters.get(language);
  if (segmenter === undefined) {
    try {
      segmenter = new Intl.Segmenter(language || undefined, {
        granularity: "sentence",
      });
    } catch {
      // An old web engine without it, or a language tag it refuses.
      segmenter = null;
    }
    segmenters.set(language, segmenter);
  }
  return segmenter;
}

/** Where a sentence may end when the web engine cannot say. */
const PLAIN_END = /[.!?…؟。！？]+[»”’"')\]]*\s+|\n+/gu;
/**
 * Ends that Unicode's rules miss: before the dash of a new speaker
 * ("— Tu viens ? — Non !"), and after an ellipsis.
 */
const MISSED_END =
  /[?!….»”]\s+(?=[—–]\s*[«“"¿¡]?\s*\p{Lu})|…[»”")\]]*\s+(?=[«“"(¿¡]?\s*\p{Lu})/gu;

/** The places where a sentence may end, in order. */
function* possibleEnds(text: string, language: string): Generator<number> {
  const segmenter = segmenterFor(language);
  if (segmenter) {
    for (const { segment, index } of segmenter.segment(text)) {
      for (const end of segment.matchAll(MISSED_END))
        yield index + end.index + end[0].length;
      yield index + segment.length;
    }
    return;
  }
  for (const end of text.matchAll(PLAIN_END)) yield end.index + end[0].length;
  yield text.length;
}

/**
 * Closing marks set apart by a space, as in French: « Oui ! ». The same marks
 * right before a word open a quote instead, as in German »Ja«.
 */
const CLOSING_MARKS = /[»”’"')\]]+(?=[\s.,;:!?…—–-]|$)/uy;

function afterClosingMarks(text: string, end: number) {
  CLOSING_MARKS.lastIndex = end;
  return end + (CLOSING_MARKS.exec(text)?.[0].length ?? 0);
}

/** What the rules look at on each side of a possible end, in characters. */
const NEARBY = 40;

const GOES_ON = /^(?:[,;:!?]|\.(?!\.))/u;
const LOWER_CASE = /^[\s"'«“„‘’([—–-]*\p{Ll}/u;
const NEW_LINE_ITEM = /^[-–—•*]/u;
const LAST_WORD = /([\p{L}\p{M}ªº.]+)\.$/u;
/** "J. Verne", "J.-J. Rousseau", but not "So did I." or "52 av. J.-C." */
const INITIAL = /(?:^|[^\p{L}\p{N}])\p{Lu}\.$/u;
const NOT_INITIAL = /(?:\bI|J\.-C|B\.C|A\.C|A\.D|C\.E)\.$/u;
/**
 * "د. أحمد", but not the "م." of a year. Without a look behind: the web view
 * of an old macOS has none, and would not load this file.
 */
const ARABIC_INITIAL = /(?:^|(?:^|\D)\s)[\u0621-\u064a]\.$/u;
/** A whole sentence that is only the number of a list or of a title. */
const ENUMERATOR = /^(?:[\d.]{1,8}|[IVXLCDM]{1,6}|\p{L})[.)]$/u;
const NUMBER_NEXT = /^(?:\d|[IVXLC]+\b)/u;

/**
 * Whether the sentence goes on after a possible end: `before` is its text so
 * far, `after` what follows.
 */
function goesOn(
  sentence: string,
  before: string,
  after: string,
  gap: string,
  language: string,
) {
  // An empty line ends a sentence whatever stands around it.
  if (/\n\s*\n/.test(gap)) return false;
  if (gap.includes("\n") && NEW_LINE_ITEM.test(after)) return false;
  if (GOES_ON.test(after) || LOWER_CASE.test(after)) return true;
  if (ENUMERATOR.test(sentence)) return true;
  if (!before.endsWith(".")) return false;
  const word = LAST_WORD.exec(before)?.[1] ?? "";
  const known = abbreviationsOf(language);
  const capitals = word.length > 1 && word === word.toUpperCase();
  if (
    known.has(word) ||
    known.has(word.toLowerCase()) ||
    // "MR. SMITH", in a title set in capitals.
    (capitals && known.has(word[0] + word.slice(1).toLowerCase()))
  )
    return true;
  if (NUMBERED.has(word.toLowerCase()) && NUMBER_NEXT.test(after)) return true;
  if (INITIAL.test(before) && !NOT_INITIAL.test(before)) return true;
  if (ARABIC_INITIAL.test(before)) return true;
  // German writes "3. Oktober".
  return language === "de" && /(?:^|\s)\d{1,2}\.$/.test(before);
}

/** The span without the spaces around it; empty when there is nothing else. */
function trimmed(text: string, start: number, end: number): Span {
  while (start < end && /\s/.test(text[start]!)) start += 1;
  while (end > start && /\s/.test(text[end - 1]!)) end -= 1;
  return { start, end };
}

/** The sentences as they are written, whatever their length. */
function* wholeSentences(text: string, language: string): Generator<Span> {
  let start = 0;
  for (const possible of possibleEnds(text, language)) {
    if (possible <= start) continue;
    const end = afterClosingMarks(text, possible);
    const span = trimmed(text, start, end);
    if (span.start === span.end) {
      start = end;
      continue;
    }
    const next = trimmed(text, end, Math.min(text.length, end + NEARBY));
    if (
      next.start < next.end &&
      goesOn(
        // Only a short one can be a mere number.
        span.end - span.start <= 10 ? text.slice(span.start, span.end) : "",
        text.slice(Math.max(span.start, span.end - NEARBY), span.end),
        text.slice(next.start, next.end),
        text.slice(span.end, next.start),
        language,
      )
    )
      continue;
    yield span;
    start = end;
  }
}

/** The best places to cut a long sentence, best first. */
const CUTS = [
  /[;:.!?…—–][»”"')\]]*\s+|[；：。]/gu,
  /[,،][»”"')\]]*\s+|[、，]/gu,
  /\s+/gu,
];

function cutPoint(text: string, { start, end }: Span) {
  const room = Math.min(start + LONGEST_SENTENCE, end - SHORTEST_PART);
  const part = text.slice(start, room);
  for (const place of CUTS) {
    let last = 0;
    for (const match of part.matchAll(place))
      last = match.index + match[0].length;
    if (last >= SHORTEST_PART) return start + last;
  }
  // No space at all, as in a long address: never between the two halves of
  // one character.
  return /[\udc00-\udfff]/.test(text[room]!) ? room - 1 : room;
}

function* cutLong(text: string, sentence: Span): Generator<Span> {
  let rest = sentence;
  while (rest.end - rest.start > LONGEST_SENTENCE) {
    const cut = cutPoint(text, rest);
    yield trimmed(text, rest.start, cut);
    rest = trimmed(text, cut, rest.end);
  }
  yield rest;
}

/**
 * The sentences of a text, as far as they are asked for. A part with nothing
 * to say ("***", the dots of a table of contents) belongs to its neighbour:
 * the voice is never asked to read it alone.
 */
function* sentencesIn(text: string, language: string): Generator<Span> {
  let last: Span | undefined;
  let lastSayable = false;
  for (const sentence of wholeSentences(text, language))
    for (const part of cutLong(text, sentence)) {
      const sayable = SAYABLE.test(text.slice(part.start, part.end));
      if (last && lastSayable && sayable) yield last;
      // Two parts with something to say are two sentences; others are one.
      last =
        last && !(lastSayable && sayable)
          ? { start: last.start, end: part.end }
          : part;
      lastSayable ||= sayable;
    }
  if (last) yield last;
}

/**
 * The sentences of a text: spans in order, without the spaces between them.
 * Every other character is in exactly one span.
 */
export function splitSentences(text: string, language?: string): Span[] {
  return [...sentencesIn(text, baseLanguage(language))];
}

/** Signs in a row that a voice cannot say, beyond those worth keeping. */
const MORE_SIGNS = /([^\p{L}\p{N}]{20})[^\p{L}\p{N}]+/gu;

/**
 * What the voice is given of a sentence. The signs around the words belong to
 * it whatever their number, as in "Name: ______": thousands of them say
 * nothing more, and the native side refuses a text that long.
 */
export function sentenceText(text: string, { start, end }: Span): string {
  const sentence = text.slice(start, end);
  return end - start > LONGEST_SENTENCE
    ? sentence.replace(MORE_SIGNS, "$1")
    : sentence;
}

/** The sentences of a block found so far, and how to find the others. */
type Found = {
  language: string;
  spans: Span[];
  rest: Generator<Span> | null;
};
const foundIn = new WeakMap<Block, Found>();

function foundSentences(block: Block, language: string | undefined): Found {
  const base = baseLanguage(language);
  let found = foundIn.get(block);
  if (found?.language !== base) {
    found = { language: base, spans: [], rest: sentencesIn(block.text, base) };
    foundIn.set(block, found);
  }
  return found;
}

/** The sentence `index` of a block, looking no further than it. */
function sentenceNumber(found: Found, index: number): Span | undefined {
  while (found.rest && found.spans.length <= index) {
    const next = found.rest.next();
    if (next.done) found.rest = null;
    else found.spans.push(next.value);
  }
  return found.spans[index];
}

/** The number of the first sentence that ends after `offset`. */
function sentenceIndexAt(found: Found, offset: number): number {
  // Look for more sentences only when those known stop too early.
  if ((found.spans.at(-1)?.end ?? 0) <= offset) {
    let index = found.spans.length;
    while ((sentenceNumber(found, index)?.end ?? Infinity) <= offset)
      index += 1;
    return index;
  }
  let low = 0;
  let high = found.spans.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (found.spans[middle]!.end > offset) high = middle;
    else low = middle + 1;
  }
  return low;
}

/**
 * Every sentence of a block, for a page that shows them. Kept with the
 * block, so asking again costs nothing.
 */
export function sentencesOf(block: Block, language?: string): readonly Span[] {
  const found = foundSentences(block, language);
  sentenceNumber(found, Infinity);
  return found.spans;
}

/** Whether a block is read aloud: not a note, and with something to say. */
export function isReadAloud(block: Block): boolean {
  return block.kind !== "note" && SAYABLE.test(block.text);
}

type Place = { block: number; sentence: number };

/** The first sentence of the next block read aloud, from `block` on. */
function firstFrom(blocks: readonly Block[], block: number): Place | null {
  for (let index = Math.max(0, block); index < blocks.length; index += 1)
    if (isReadAloud(blocks[index]!)) return { block: index, sentence: 0 };
  return null;
}

/** The last block read aloud before `block`. */
function blockBefore(blocks: readonly Block[], block: number): number | null {
  for (let index = Math.min(block, blocks.length) - 1; index >= 0; index -= 1)
    if (isReadAloud(blocks[index]!)) return index;
  return null;
}

/** The sentence at a position, or the next one when it is between two. */
function placeAt(
  blocks: readonly Block[],
  { block, offset }: Position,
  language: string | undefined,
): Place | null {
  const here = blocks[block];
  if (here && isReadAloud(here)) {
    const found = foundSentences(here, language);
    const sentence = sentenceIndexAt(found, offset);
    if (sentenceNumber(found, sentence)) return { block, sentence };
  }
  return firstFrom(blocks, here ? block + 1 : block);
}

function spanOf(
  blocks: readonly Block[],
  place: Place,
  language: string | undefined,
): Span | undefined {
  const block = blocks[place.block];
  return (
    block && sentenceNumber(foundSentences(block, language), place.sentence)
  );
}

function positionOf(
  blocks: readonly Block[],
  place: Place | null,
  language: string | undefined,
): Position | null {
  const span = place && spanOf(blocks, place, language);
  return span ? { block: place.block, offset: span.start } : null;
}

/**
 * The start of the sentence at a position, or of the next one when the
 * position is between two sentences or in a block that is not read. `null`
 * when nothing is left to read.
 */
export function sentenceAt(
  blocks: readonly Block[],
  position: Position,
  language: string | undefined,
): Position | null {
  return positionOf(blocks, placeAt(blocks, position, language), language);
}

/** The whole sentence that `sentenceAt` gives the start of. */
export function sentenceSpanAt(
  blocks: readonly Block[],
  position: Position,
  language: string | undefined,
): Span | null {
  const place = placeAt(blocks, position, language);
  return (place && spanOf(blocks, place, language)) ?? null;
}

/** The start of the next sentence; `null` after the last one. */
export function nextSentence(
  blocks: readonly Block[],
  position: Position,
  language: string | undefined,
): Position | null {
  const here = placeAt(blocks, position, language);
  if (!here) return null;
  const next = { block: here.block, sentence: here.sentence + 1 };
  return (
    positionOf(blocks, next, language) ??
    positionOf(blocks, firstFrom(blocks, here.block + 1), language)
  );
}

/**
 * The start of the sentence before the one at a position; `null` at the
 * first one. From the end of the document, it is the last sentence.
 */
export function previousSentence(
  blocks: readonly Block[],
  position: Position,
  language: string | undefined,
): Position | null {
  const here = placeAt(blocks, position, language);
  if (here && here.sentence > 0)
    return positionOf(
      blocks,
      { block: here.block, sentence: here.sentence - 1 },
      language,
    );
  const block = blockBefore(blocks, here?.block ?? blocks.length);
  const last = block === null ? null : sentencesOf(blocks[block]!, language);
  const span = last?.at(-1);
  return block !== null && span ? { block, offset: span.start } : null;
}

/** The start of the next paragraph or heading; `null` in the last one. */
export function nextParagraph(
  blocks: readonly Block[],
  position: Position,
  language: string | undefined,
): Position | null {
  const here = placeAt(blocks, position, language);
  return here
    ? positionOf(blocks, firstFrom(blocks, here.block + 1), language)
    : null;
}

/**
 * The start of the paragraph at a position, or of the one before when the
 * position is already in its first sentence; `null` at the first one.
 */
export function previousParagraph(
  blocks: readonly Block[],
  position: Position,
  language: string | undefined,
): Position | null {
  const here = placeAt(blocks, position, language);
  const block =
    here && here.sentence > 0
      ? here.block
      : blockBefore(blocks, here?.block ?? blocks.length);
  return block === null
    ? null
    : positionOf(blocks, { block, sentence: 0 }, language);
}

/**
 * What to say from a position on, piece by piece: whole sentences of one
 * block. Notes and blocks with nothing to say are passed over. With
 * `firstPieceShort`, the first piece is one sentence, for a fast start, and
 * each of the next ones at most twice what came before it: a voice twice as
 * fast as speech then has it ready in time.
 */
export function* piecesFrom(
  blocks: readonly Block[],
  position: Position,
  language: string | undefined,
  options: { firstPieceShort?: boolean } = {},
): Generator<SpeechPiece> {
  let given = options.firstPieceShort ? 0 : FULL_PIECE;
  let place = placeAt(blocks, position, language);
  while (place) {
    const { block } = place;
    let sentences: Span[] = [];
    let size = 0;
    for (let index = place.sentence; ; index += 1) {
      const span = spanOf(blocks, { block, sentence: index }, language);
      const length = span ? span.end - span.start : 0;
      const room = Math.min(FULL_PIECE, 2 * given);
      if (sentences.length && (!span || size + length > room)) {
        yield { block, sentences };
        given += size;
        sentences = [];
        size = 0;
      }
      if (!span) break;
      sentences.push(span);
      size += length;
    }
    place = firstFrom(blocks, block + 1);
  }
}

/** For each block, the characters read aloud before it; then the total. */
const countedIn = new WeakMap<readonly Block[], number[]>();

function charactersBefore(blocks: readonly Block[]): number[] {
  let counts = countedIn.get(blocks);
  if (!counts) {
    let total = 0;
    counts = [0];
    for (const block of blocks) {
      if (isReadAloud(block)) total += block.text.length;
      counts.push(total);
    }
    countedIn.set(blocks, counts);
  }
  return counts;
}

/**
 * How many characters are read aloud: in the whole document, or before a
 * position. Counted once per document, so it can be asked at each sentence.
 */
export function spokenCharacters(
  blocks: readonly Block[],
  position?: Position,
): number {
  const counts = charactersBefore(blocks);
  const total = counts.at(-1)!;
  if (!position) return total;
  const before = counts[position.block] ?? total;
  const after = counts[position.block + 1] ?? total;
  return Math.min(before + Math.max(0, position.offset), after);
}
