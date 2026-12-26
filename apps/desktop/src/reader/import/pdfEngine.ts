import type { getDocument, PDFWorker } from "pdfjs-dist";
import { ImportError } from "./errors";

/** pdf.js, and a worker of its own for each file. */
export type PdfEngine = {
  getDocument: typeof getDocument;
  PDFWorker: typeof PDFWorker;
  startWorker: () => Worker;
};

/** Loaded with the first PDF only: it is larger than the rest of the app. */
export async function loadPdfEngine(): Promise<PdfEngine> {
  try {
    const [library, worker] = await Promise.all([
      import("pdfjs-dist/legacy/build/pdf.mjs"),
      import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
    ]);
    return {
      getDocument: library.getDocument,
      PDFWorker: library.PDFWorker,
      startWorker: () => new Worker(worker.default, { type: "module" }),
    };
  } catch {
    // The web engine of an old system cannot read the program.
    throw new ImportError("pdfUnavailable");
  }
}
