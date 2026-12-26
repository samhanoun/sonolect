import type { ImportedDocument } from "../types";
import { cleanText } from "./blocks";
import { readDocx } from "./docx";
import { readEpub } from "./epub";
import { ImportError } from "./errors";
import { chaptersFrom, shorten } from "./headings";
import { chooseLanguage, detectBlocksLanguage } from "./language";
import { MAX_FILE_BYTES } from "./limits";
import { readMarkdown } from "./markdown";
import { domParsers, type MarkupParsers } from "./markup";
import {
  MAX_TITLE_CHARACTERS,
  titleFromFileName,
  usableAuthor,
  usableTitle,
  type ReadDocument,
} from "./metadata";
import { readPdf } from "./pdf";
import { loadPdfEngine, type PdfEngine } from "./pdfEngine";
import {
  orCancelled,
  runAtOnce,
  runInSlices,
  stopIfCancelled,
  type ImportProgress,
} from "./steps";
import { checkIsText, decodeText, textBlocks } from "./text";
import { ZipFile } from "./zip";

export { ImportError, type ImportErrorCode } from "./errors";
export { MAX_FILE_BYTES } from "./limits";
export type { ImportProgress } from "./steps";

export type ImportOptions = {
  signal: AbortSignal;
  password?: string;
  onProgress?: (progress: ImportProgress) => void;
};

/**
 * For the file picker. Old Word files are in the list so that choosing one
 * says what to do, instead of leaving it grey without a word.
 */
export const ACCEPTED_FILES = ".pdf,.epub,.docx,.txt,.md,.markdown,.doc";

/** What the web engine gives and node does not. */
export type ImportPlatform = MarkupParsers & {
  loadPdfEngine: () => Promise<PdfEngine>;
  /** For the tests. */
  pageTimeoutMs?: number;
};

const browser: ImportPlatform = { ...domParsers, loadPdfEngine };

const TITLE_CHARACTERS = 60;

export function importFile(
  file: File,
  options: ImportOptions,
): Promise<ImportedDocument> {
  return importFileWith(browser, file, options);
}

export async function importFileWith(
  platform: ImportPlatform,
  file: File,
  options: ImportOptions,
): Promise<ImportedDocument> {
  const { signal } = options;
  stopIfCancelled(signal);
  if (file.size === 0) throw new ImportError("empty");
  if (file.size > MAX_FILE_BYTES) throw new ImportError("tooLarge");
  try {
    const found = await readDocument(platform, file, options);
    stopIfCancelled(signal);
    const title = usableTitle(found.title) ?? titleFromFileName(file.name);
    return finish(found, title);
  } catch (error) {
    // What the cancelling broke is not a problem of the file.
    stopIfCancelled(signal);
    if (error instanceof ImportError) throw error;
    // The reason can hold words of the document: only the code goes on.
    throw new ImportError("damaged");
  }
}

export function importPastedText(
  text: string,
  title: string,
): ImportedDocument {
  const blocks = runAtOnce(textBlocks(text));
  return finish(
    {
      format: "paste",
      blocks,
      chapters: chaptersFrom(blocks, ""),
      warnings: [],
    },
    shorten(cleanText(title), MAX_TITLE_CHARACTERS),
  );
}

async function readDocument(
  platform: ImportPlatform,
  file: File,
  options: ImportOptions,
): Promise<ReadDocument> {
  const { signal } = options;
  const onProgress = options.onProgress ?? (() => undefined);
  const readBytes = async () =>
    new Uint8Array(await orCancelled(file.arrayBuffer(), signal));
  onProgress({ stage: "reading", done: 0, total: 1 });
  const start = new Uint8Array(
    await orCancelled(file.slice(0, 1_024).arrayBuffer(), signal),
  );
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? "";
  // The content decides: names are often wrong.
  if (isPdf(start))
    return readPdf({
      engine: await orCancelled(platform.loadPdfEngine(), signal),
      readBytes,
      password: options.password,
      signal,
      onProgress,
      ...(platform.pageTimeoutMs === undefined
        ? {}
        : { pageTimeoutMs: platform.pageTimeoutMs }),
    });
  if (startsWith(start, [0x50, 0x4b, 0x03, 0x04])) {
    const zip = new ZipFile(await readBytes());
    if (zip.has("META-INF/container.xml"))
      return readEpub(zip, platform, signal, onProgress);
    if (zip.has("[Content_Types].xml") && !isOtherOffice(zip))
      return readDocx(zip, platform, signal);
    throw new ImportError("unsupported");
  }
  if (startsWith(start, [0xd0, 0xcf, 0x11, 0xe0]))
    throw oldOfficeError(await readBytes(), extension);
  return readText(await readBytes(), extension, signal);
}

async function readText(
  bytes: Uint8Array,
  extension: string,
  signal: AbortSignal,
): Promise<ReadDocument> {
  if (/^(?:doc|dot)$/.test(extension)) throw new ImportError("legacyWord");
  if (/^(?:pdf|docx|epub)$/.test(extension)) throw new ImportError("damaged");
  const isMarkdown = /^(?:md|markdown|mdown|mkd)$/.test(extension);
  if (!isMarkdown && !/^(?:txt|text|)$/.test(extension))
    throw new ImportError("unsupported");
  const text = decodeText(bytes);
  checkIsText(text);
  if (isMarkdown) return runInSlices(readMarkdown(text), signal);
  const blocks = await runInSlices(textBlocks(text), signal);
  return {
    format: "text",
    blocks,
    chapters: chaptersFrom(blocks, ""),
    warnings: [],
  };
}

function finish(found: ReadDocument, title: string): ImportedDocument {
  const { format, blocks, chapters, warnings } = found;
  const first = blocks.find((block) => /[\p{L}\p{N}]/u.test(block.text));
  if (!first) throw new ImportError("empty");
  const author = usableAuthor(found.author);
  const language = chooseLanguage(detectBlocksLanguage(blocks), found.language);
  return {
    title: title || shorten(first.text, TITLE_CHARACTERS),
    ...(author ? { author } : {}),
    ...(language ? { language } : {}),
    format,
    blocks,
    chapters,
    warnings,
  };
}

/** Some programs put a few bytes of their own before the mark. */
function isPdf(start: Uint8Array): boolean {
  return new TextDecoder("windows-1252").decode(start).includes("%PDF-");
}

function startsWith(bytes: Uint8Array, mark: readonly number[]): boolean {
  return mark.every((byte, at) => bytes[at] === byte);
}

/** A spreadsheet or a presentation is the same kind of archive. */
function isOtherOffice(zip: ZipFile): boolean {
  return zip.has("xl/workbook.xml") || zip.has("ppt/presentation.xml");
}

/**
 * The container of Word 97, which Word also puts around a .docx that has a
 * password. Its parts have their names in it, in UTF-16.
 */
function oldOfficeError(bytes: Uint8Array, extension: string): ImportError {
  if (holdsName(bytes, "EncryptedPackage")) return new ImportError("protected");
  return new ImportError(
    /^(?:doc|dot)$/.test(extension) || holdsName(bytes, "WordDocument")
      ? "legacyWord"
      : "unsupported",
  );
}

function holdsName(bytes: Uint8Array, name: string): boolean {
  const first = name.charCodeAt(0);
  for (
    let at = bytes.indexOf(first);
    at >= 0;
    at = bytes.indexOf(first, at + 1)
  ) {
    let same = 0;
    while (
      same < name.length &&
      bytes[at + same * 2] === name.charCodeAt(same) &&
      bytes[at + same * 2 + 1] === 0
    )
      same += 1;
    if (same === name.length) return true;
  }
  return false;
}
