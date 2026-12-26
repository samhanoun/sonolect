import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import type { ImportWarning } from "../types";
import { ImportError } from "./errors";
import type { OutlineItem } from "./headings";
import { MAX_CHARACTERS } from "./limits";
import { usableTitle, type ReadDocument } from "./metadata";
import type { PdfEngine } from "./pdfEngine";
import { readPageLines, type PageLines, type PdfItem } from "./pdfLayout";
import { pdfBlocks, type PdfPlace } from "./pdfText";
import {
  orCancelled,
  runInSlices,
  stopIfCancelled,
  type ImportProgress,
} from "./steps";

export type PdfRequest = {
  engine: PdfEngine;
  /** Called again after a page that never came: pdf.js keeps the bytes. */
  readBytes: () => Promise<Uint8Array>;
  password: string | undefined;
  signal: AbortSignal;
  onProgress: (progress: ImportProgress) => void;
  /** For the tests. */
  pageTimeoutMs?: number;
};

/** A page that gives nothing for this long will never give anything. */
const PAGE_TIMEOUT_MS = 5_000;

/** A damaged file is searched from end to end before its first page. */
const OPEN_TIMEOUT_MS = 60_000;

/** After this many pages without an answer, the file itself is the problem. */
const MOST_BAD_PAGES = 5;

/** Below this, a page has a number or a stamp, not text. */
const FEW_CHARACTERS = 20;

const MOST_OUTLINE_ITEMS = 2_000;

/** What a file says about itself, read once every page is. */
type Properties = {
  title: string | undefined;
  author: string | undefined;
  language: string | undefined;
  outline: OutlineItem<PdfPlace>[];
};

export async function readPdf(request: PdfRequest): Promise<ReadDocument> {
  const { signal, onProgress } = request;
  const { pages, skipped, properties } = await readAllPages(request);
  checkHasText(pages, skipped);
  onProgress({ stage: "cleaning", done: 0, total: 1 });
  const empty = pages.filter((page) => page.lines.length === 0).length;
  const title = usableTitle(properties.title);
  const { blocks, chapters } = await runInSlices(
    pdfBlocks(pages, properties.outline, title ?? ""),
    signal,
  );
  const warnings: ImportWarning[] = [];
  if (empty > 0) warnings.push({ code: "pagesWithoutText", pages: empty });
  if (skipped > 0) warnings.push({ code: "partsSkipped", count: skipped });
  return {
    format: "pdf",
    title,
    author: properties.author,
    language: properties.language,
    blocks,
    chapters,
    warnings,
  };
}

async function readAllPages(request: PdfRequest) {
  const pages: PageLines[] = [];
  let next = 1;
  let skipped = 0;
  let characters = 0;
  for (;;) {
    const file = await OpenPdf.open(request);
    try {
      const total = file.document.numPages;
      for (; next <= total; next += 1) {
        request.onProgress({ stage: "reading", done: next - 1, total });
        const page = await file.readPage(next, MAX_CHARACTERS - characters);
        characters += page.characters;
        pages.push(page.lines);
      }
      const properties = await file.readProperties();
      return { pages, skipped, properties };
    } catch (error) {
      if (!(error instanceof NoAnswer)) throw error;
      // The worker is lost with that page: a new one goes on after it.
      skipped += 1;
      next += 1;
      if (skipped > MOST_BAD_PAGES) throw new ImportError("damaged");
    } finally {
      file.close();
    }
  }
}

/** Pictures of pages: there is nothing to read aloud. */
function checkHasText(pages: readonly PageLines[], skipped: number) {
  const total = pages.length + skipped;
  const bare = pages.filter(
    ({ lines }) =>
      lines.reduce((sum, line) => sum + line.text.length, 0) < FEW_CHARACTERS,
  ).length;
  const letters = pages.some(({ lines }) =>
    lines.some((line) => /[\p{L}\p{N}]/u.test(line.text)),
  );
  if (!letters && skipped > 0) throw new ImportError("damaged");
  if (!letters || (total > 1 && bare > total * 0.8))
    throw new ImportError("scannedPdf");
}

class NoAnswer extends Error {}

/** One worker with the file open in it. */
class OpenPdf {
  readonly document: PDFDocumentProxy;
  private readonly request: PdfRequest;
  private readonly close_: () => void;

  private constructor(
    document: PDFDocumentProxy,
    request: PdfRequest,
    close: () => void,
  ) {
    this.document = document;
    this.request = request;
    this.close_ = close;
  }

  static async open(request: PdfRequest): Promise<OpenPdf> {
    const { engine, password, signal } = request;
    const data = await orCancelled(request.readBytes(), signal);
    stopIfCancelled(signal);
    let port: Worker;
    try {
      port = engine.startWorker();
    } catch {
      throw new ImportError("pdfUnavailable");
    }
    const worker = engine.PDFWorker.create({ port, verbosity: 0 });
    // Only this frees a worker that is busy: its own "destroy" waits for it.
    const close = () => {
      port.terminate();
      worker.destroy();
    };
    try {
      const opening = engine.getDocument({
        data,
        worker,
        verbosity: 0,
        ...(password ? { password } : {}),
        // Nothing is drawn: no fonts, no pictures, no helper files.
        disableFontFace: true,
        disableWorkerRendering: true,
        isImageDecoderSupported: false,
        isOffscreenCanvasSupported: false,
        useSystemFonts: false,
        useWasm: false,
        useWorkerFetch: false,
      });
      const document = await answer(
        Promise.race([opening.promise, failedStart(port)]),
        OPEN_TIMEOUT_MS,
        signal,
      );
      return new OpenPdf(document, request, close);
    } catch (error) {
      close();
      throw openingError(error, password);
    }
  }

  close() {
    this.close_();
  }

  async readPage(
    number: number,
    mostCharacters: number,
  ): Promise<{ lines: PageLines; characters: number }> {
    let page: PDFPageProxy | undefined;
    const items: PdfItem[] = [];
    let characters = 0;
    try {
      page = await this.answer(this.document.getPage(number));
      const reader = page.streamTextContent().getReader();
      for (;;) {
        const { done, value } = await this.answer(reader.read());
        if (done) break;
        for (const item of (value as { items: object[] }).items) {
          if (!("str" in item)) continue;
          items.push(item as PdfItem);
          characters += (item as PdfItem).str.length;
        }
        if (characters > mostCharacters) throw new ImportError("tooLarge");
      }
    } catch (error) {
      if (error instanceof ImportError || error instanceof NoAnswer)
        throw error;
      // pdf.js gave this page up, but the others can still be good.
    }
    const view = page?.view ?? [0, 0, 1, 1];
    page?.cleanup();
    return { lines: readPageLines(number, view, items), characters };
  }

  /** The text matters more than these: without an answer, it goes without. */
  async readProperties(): Promise<Properties> {
    const properties: Properties = {
      title: undefined,
      author: undefined,
      language: undefined,
      outline: [],
    };
    try {
      const { info } = await this.answer(this.document.getMetadata());
      const found = info as Record<string, unknown>;
      properties.title = textIn(found.Title);
      properties.author = textIn(found.Author);
      properties.language = textIn(found.Language);
      const items = await this.answer(this.document.getOutline());
      properties.outline = await this.outline(items ?? [], {
        left: MOST_OUTLINE_ITEMS,
      });
    } catch (error) {
      if (error instanceof ImportError) throw error;
    }
    return properties;
  }

  private async outline(
    items: readonly SourceItem[],
    budget: { left: number },
    depth = 0,
  ): Promise<OutlineItem<PdfPlace>[]> {
    const found: OutlineItem<PdfPlace>[] = [];
    for (const item of items) {
      budget.left -= 1;
      if (budget.left < 0) break;
      found.push({
        title: textIn(item.title) ?? "",
        target: await this.placeOf(item.dest),
        children:
          depth < 1 ? await this.outline(item.items, budget, depth + 1) : [],
      });
    }
    return found;
  }

  /** A place has a name, or is a list: the page, "XYZ", left, top, zoom. */
  private async placeOf(
    destination: string | unknown[] | null,
  ): Promise<PdfPlace | undefined> {
    try {
      const place =
        typeof destination === "string"
          ? await this.answer(this.document.getDestination(destination))
          : destination;
      const [target, kind, first, second] = place ?? [];
      if (target === undefined || target === null) return undefined;
      const page =
        typeof target === "number"
          ? target + 1
          : (this.document.cachedPageNumber(target as PageReference) ??
            (await this.answer(
              this.document.getPageIndex(target as PageReference),
            )) + 1);
      const name = (kind as { name?: string } | undefined)?.name;
      const top = name === "XYZ" ? second : name === "FitH" ? first : undefined;
      return { page, top: typeof top === "number" ? top : undefined };
    } catch (error) {
      if (error instanceof ImportError || error instanceof NoAnswer)
        throw error;
      // An entry that points nowhere.
      return undefined;
    }
  }

  private answer<T>(work: Promise<T>): Promise<T> {
    const { pageTimeoutMs = PAGE_TIMEOUT_MS, signal } = this.request;
    return answer(work, pageTimeoutMs, signal);
  }
}

type SourceItem = Awaited<ReturnType<PDFDocumentProxy["getOutline"]>>[number];
type PageReference = Parameters<PDFDocumentProxy["getPageIndex"]>[0];

/** pdf.js gives UTF-16 with a mistake in it back as bytes: "þÿ" and noise. */
function textIn(value: unknown): string | undefined {
  return typeof value === "string" && /^(?!þÿ|ÿþ)\s*\S/.test(value)
    ? value
    : undefined;
}

/** pdf.js leaves its promises open when the worker is gone or stuck. */
function answer<T>(
  work: Promise<T>,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new NoAnswer()), timeoutMs);
  });
  return orCancelled(Promise.race([work, late]), signal).finally(() =>
    clearTimeout(timer),
  );
}

/** The worker's program did not start: too new for this web engine. */
function failedStart(port: Worker): Promise<never> {
  return new Promise((_, reject) => {
    port.addEventListener(
      "error",
      () => reject(new ImportError("pdfUnavailable")),
      { once: true },
    );
  });
}

const PASSWORD_NEEDED = 1;

function openingError(
  error: unknown,
  password: string | undefined,
): ImportError {
  if (error instanceof ImportError) return error;
  const { name, code } = error as { name?: string; code?: number };
  if (name === "PasswordException")
    return new ImportError(
      password && code !== PASSWORD_NEEDED ? "passwordWrong" : "passwordNeeded",
    );
  return new ImportError("damaged");
}
