import { ImportError } from "./errors";

export type ImportProgress = {
  stage: "reading" | "cleaning";
  done: number;
  total: number;
};

/**
 * Work that can pause between two steps (`yield`). The same code then runs in
 * one go for a pasted text, and in slices for a book, so that the page stays
 * responsive.
 */
export type Steps<T> = Generator<undefined, T, undefined>;

/** How long one slice may hold the page. */
const SLICE_MS = 12;

export function runAtOnce<T>(steps: Steps<T>): T {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

export async function runInSlices<T>(
  steps: Steps<T>,
  signal: AbortSignal,
): Promise<T> {
  const pause = pauses(signal);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
    await pause();
  }
}

/** For a loop of short steps: pauses when the last pause is too long ago. */
export function pauses(signal: AbortSignal): () => Promise<void> | void {
  let started = performance.now();
  const breatheNow = async () => {
    await breathe();
    started = performance.now();
  };
  return () => {
    stopIfCancelled(signal);
    if (performance.now() - started >= SLICE_MS) return breatheNow();
  };
}

/**
 * Lets the page draw and answer. A message and not a timer: a hidden window
 * slows its timers down to one a second, and an import goes on while Sonolect
 * is in the tray.
 */
export function breathe(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

export function stopIfCancelled(signal: AbortSignal) {
  if (signal.aborted) throw new ImportError("cancelled");
}

/** Rejects as soon as the import is cancelled, even if the work never ends. */
export function orCancelled<T>(
  work: Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const cancel = () => reject(new ImportError("cancelled"));
    if (signal.aborted) cancel();
    signal.addEventListener("abort", cancel, { once: true });
    work
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", cancel));
  });
}
