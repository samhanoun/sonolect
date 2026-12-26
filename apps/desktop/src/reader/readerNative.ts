/**
 * The reader's native commands: voices, speech, the library and the export.
 * Every failure is an `Error` with a sentence in the interface language.
 */
import { nativeProviderCall } from "../providerSettings";
import { problemText } from "./problems";
import { spokenCharacters } from "./sentences";
import type {
  Block,
  Book,
  BookSummary,
  ImportedDocument,
  Position,
  ReaderVoice,
  SentenceTiming,
  SpokenPiece,
} from "./types";

export const VOICE_PROGRESS_EVENT = "reader-voice-progress";
export const EXPORT_PROGRESS_EVENT = "reader-export-progress";

export type VoiceProgress = {
  voice: string;
  doneBytes: number;
  totalBytes: number;
};
/** In pieces of the document. */
export type ExportProgress = {
  done: number;
  total: number;
  /** Sentences the voice could not say: a silence in the file. */
  skipped: number;
};

/** Runs `run` while `onProgress` hears what `event` sends. */
async function withProgress<Progress, T>(
  event: string,
  onProgress: (progress: Progress) => void,
  run: () => Promise<T>,
): Promise<T> {
  const { listen } = await import("@tauri-apps/api/event");
  const unlisten = await listen<Progress>(event, ({ payload }) =>
    onProgress(payload),
  );
  try {
    return await run();
  } finally {
    unlisten();
  }
}

// Voices.

/** The voices of this computer, and those that can be downloaded. */
export function readerVoices() {
  return nativeProviderCall<ReaderVoice[]>("reader_voices");
}

/** Downloads a natural voice. Only ever called because the user asked. */
export function downloadVoice(
  voice: string,
  onProgress: (progress: VoiceProgress) => void,
) {
  return withProgress(VOICE_PROGRESS_EVENT, onProgress, () =>
    nativeProviderCall<null>("reader_download_voice", { voice }),
  );
}

/** The download in progress then fails, with "The voice download was cancelled." */
export function cancelVoiceDownload() {
  return nativeProviderCall<null>("reader_cancel_voice_download");
}

/** Deletes every downloaded voice. */
export function removeVoices() {
  return nativeProviderCall<null>("reader_remove_voices");
}

// Speech.

const isTime = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/** The times of `count` sentences, one after the other. */
function areTimings(value: unknown, count: number): value is SentenceTiming[] {
  let before = 0;
  return (
    Array.isArray(value) &&
    value.length === count &&
    value.every((timing: Partial<SentenceTiming> | null) => {
      const { startMs, endMs } = timing ?? {};
      if (!isTime(startMs) || !isTime(endMs)) return false;
      const inOrder = startMs >= before && endMs >= startMs;
      before = startMs;
      return inOrder;
    })
  );
}

/**
 * Reads the answer of `reader_speak`: the length of a header (4 bytes, little
 * endian), the header (JSON), then a WAV. `sentences` is how many were asked
 * for.
 */
export function decodeSpokenPiece(
  answer: ArrayBuffer,
  sentences: number,
): SpokenPiece {
  try {
    const length = new DataView(answer).getUint32(0, true);
    const header = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        new Uint8Array(answer, 4, length),
      ),
    ) as { durationMs?: unknown; sentences?: unknown; isUnsaid?: unknown };
    const wav = new Uint8Array(answer, 4 + length);
    const tag = (at: number) => String.fromCharCode(...wav.slice(at, at + 4));
    if (
      isTime(header.durationMs) &&
      areTimings(header.sentences, sentences) &&
      tag(0) === "RIFF" &&
      tag(8) === "WAVE"
    )
      return {
        audio: new Blob([wav], { type: "audio/wav" }),
        durationMs: header.durationMs,
        sentences: header.sentences,
        isUnsaid: header.isUnsaid === true,
      };
  } catch {
    // Cut short, or not our format: said below, without the reason, which
    // could quote the answer.
  }
  throw new Error(problemText("badSpeech"));
}

/**
 * Says sentences with a voice of this computer. Fails with "Reading was
 * cancelled." once `cancelSpeech` was called with this generation or a later
 * one.
 */
export async function speakSentences(
  voice: string,
  sentences: string[],
  generation: number,
): Promise<SpokenPiece> {
  const answer = await nativeProviderCall<ArrayBuffer>("reader_speak", {
    voice,
    sentences,
    generation,
  });
  return decodeSpokenPiece(answer, sentences.length);
}

/** Drops the speech of a generation and of the earlier ones. */
export function cancelSpeech(generation: number) {
  return nativeProviderCall<null>("reader_cancel_speech", { generation });
}

// The library.

/**
 * Half of a pair of UTF-16 units, as damaged files have them, cannot be sent
 * as UTF-8: one of them and the whole command is refused. The mark in its
 * place is as long, so that every position stays right.
 */
const wellFormed = (text: string) => text.replace(/\p{Surrogate}/gu, "\ufffd");

function wellFormedBlock(block: Block): Block {
  const text = wellFormed(block.text);
  return text === block.text ? block : { ...block, text };
}

/** Adds a document, and gives it as it is kept. */
export async function saveBook(document: ImportedDocument): Promise<Book> {
  const { title, author, language, format, warnings } = document;
  const blocks = document.blocks.map(wellFormedBlock);
  const chapterList = document.chapters.map((chapter) => ({
    ...chapter,
    title: wellFormed(chapter.title),
  }));
  const summary = await nativeProviderCall<BookSummary>("reader_save_book", {
    book: {
      title: wellFormed(title),
      author: author === undefined ? null : wellFormed(author),
      language: language ?? null,
      format,
      blocks,
      chapterList,
      warnings,
      characters: spokenCharacters(blocks),
    },
  });
  return { ...summary, blocks, chapterList, warnings };
}

/** The documents, last opened first, without their text. */
export function listBooks() {
  return nativeProviderCall<BookSummary[]>("reader_list_books");
}

export function openBook(id: string) {
  return nativeProviderCall<Book>("reader_open_book", { id });
}

export function savePosition(
  id: string,
  position: Position,
  charactersRead: number,
) {
  return nativeProviderCall<null>("reader_save_position", {
    id,
    position,
    charactersRead,
  });
}

export function renameBook(id: string, title: string) {
  return nativeProviderCall<null>("reader_rename_book", {
    id,
    title: wellFormed(title),
  });
}

/** `null`: the language is not known. */
export function setBookLanguage(id: string, language: string | null) {
  return nativeProviderCall<null>("reader_set_language", { id, language });
}

export function deleteBook(id: string) {
  return nativeProviderCall<null>("reader_delete_book", { id });
}

/** Deletes every document. */
export function purgeBooks() {
  return nativeProviderCall<null>("reader_purge_books");
}

// The export.

/** Writes a document as an audio file in Downloads, and gives its path. */
export function exportAudio(
  title: string,
  voice: string,
  pieces: string[][],
  onProgress: (progress: ExportProgress) => void,
) {
  return withProgress(EXPORT_PROGRESS_EVENT, onProgress, () =>
    nativeProviderCall<string>("reader_export", { title, voice, pieces }),
  );
}

/** The export in progress then fails, with "The export was cancelled." */
export function cancelExport() {
  return nativeProviderCall<null>("reader_cancel_export");
}
