/**
 * The real pdf.js for the tests: its worker's program runs in this process,
 * behind the same kind of port as in the app. Not for the app.
 */
import { MessageChannel } from "node:worker_threads";
import type { PdfEngine } from "../pdfEngine";

type WorkerProgram = {
  WorkerMessageHandler: { initializeFromPort: (port: unknown) => void };
};

export type TestPdfEngine = PdfEngine & {
  /** Workers started, and those stopped with "terminate". */
  started: number;
  stopped: number;
};

export async function nodePdfEngine(): Promise<TestPdfEngine> {
  const warn = console.warn;
  // It looks for a program to draw with, and there is none on purpose.
  console.warn = () => undefined;
  try {
    const library = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const program = (await import(
      // @ts-expect-error -- the worker's program comes without types
      "pdfjs-dist/legacy/build/pdf.worker.mjs"
    )) as WorkerProgram;
    const engine: TestPdfEngine = {
      getDocument: library.getDocument,
      PDFWorker: library.PDFWorker,
      started: 0,
      stopped: 0,
      startWorker() {
        const { port1, port2 } = new MessageChannel();
        program.WorkerMessageHandler.initializeFromPort(port2);
        port1.start();
        port2.start();
        engine.started += 1;
        return Object.assign(port1, {
          terminate() {
            engine.stopped += 1;
            // Like a stopped worker: what was asked never gets an answer.
            port1.close();
          },
        }) as unknown as Worker;
      },
    };
    return engine;
  } finally {
    console.warn = warn;
  }
}
