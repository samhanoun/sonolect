/**
 * What the parts of the reader share: the importers make an
 * `ImportedDocument`, the native side keeps it as a `Book`, the player reads
 * it piece by piece.
 *
 * Every place in a text is a block and a character offset in that block's
 * text (UTF-16, as in JavaScript). Sentence numbers are never saved: the
 * boundaries can change between versions and web engines.
 */

export type DocumentFormat =
  "paste" | "text" | "markdown" | "docx" | "pdf" | "epub";

export type Block = {
  /** A note is a footnote: shown, and skipped when read aloud. */
  kind: "heading" | "paragraph" | "note";
  text: string;
  /** Headings only: 1 is a chapter. */
  level?: 1 | 2 | 3;
  /** The page of a PDF this block starts on, from 1. */
  page?: number;
};

export type Chapter = {
  title: string;
  /** The index of its first block. */
  block: number;
};

/** Something the import left out, said once under the title. */
export type ImportWarning =
  | { code: "pagesWithoutText"; pages: number }
  | { code: "partsSkipped"; count: number };

export type ImportedDocument = {
  title: string;
  author?: string;
  /** A base language tag such as "fr", detected or declared; absent: unknown. */
  language?: string;
  format: DocumentFormat;
  blocks: Block[];
  /** Empty when the document has none. */
  chapters: Chapter[];
  warnings: ImportWarning[];
};

export type Position = {
  block: number;
  offset: number;
};

/** A document in the library, without its text. */
export type BookSummary = {
  id: string;
  title: string;
  author: string | null;
  language: string | null;
  format: DocumentFormat;
  /** The characters of every block that is read aloud. */
  characters: number;
  /** Characters read aloud before `position`. */
  charactersRead: number;
  chapters: number;
  createdAtMs: number;
  openedAtMs: number;
  position: Position;
};

export type Book = BookSummary & {
  blocks: Block[];
  chapterList: Chapter[];
  warnings: ImportWarning[];
};

/** Part of a block, `end` excluded. */
export type Span = {
  start: number;
  end: number;
};

/**
 * What is spoken in one go: consecutive sentences of one block. The first
 * piece after a start or a jump is one sentence, for a fast start; the others
 * are longer, for smooth playback.
 */
export type SpeechPiece = {
  block: number;
  sentences: Span[];
};

export type VoiceEngine = "natural" | "system" | "online";

export type ReaderVoice = {
  /** "natural:fr:estelle", "system:<id of the system>", "online:<voice>". */
  id: string;
  name: string;
  /** A language tag such as "fr" or "fr-FR"; empty when the voice does not say. */
  language: string;
  engine: VoiceEngine;
  installed: boolean;
  /** What is left to download before this voice can speak; 0 once installed. */
  downloadBytes: number;
};

export type SentenceTiming = {
  startMs: number;
  endMs: number;
};

export type SpokenPiece = {
  /** A WAV (local voices) or what the provider sent. */
  audio: Blob;
  durationMs: number;
  /** One per sentence asked for, in order. Empty when the engine cannot tell. */
  sentences: SentenceTiming[];
  /**
   * There were words, and the voice has a sound for none of them: they are in
   * another alphabet. The audio is a silence.
   */
  isUnsaid?: boolean;
};
