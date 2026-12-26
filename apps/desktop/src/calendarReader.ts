import type { CalendarEvent } from "./calendar";

export type CalendarQuestion = { text: string; nowMs: number };

/** The largest calendar takes about a second. */
const LONGEST_MS = 10_000;

/**
 * The events that a call at `nowMs` can belong to, see `eventsAt`. They are
 * looked for beside the page, in a worker that is ended when it takes too
 * long: others can write into a calendar, and a small one can be made so that
 * reading it never ends. The page and the sound of the call must go on.
 */
export async function readEvents(
  text: string,
  nowMs: number,
): Promise<CalendarEvent[]> {
  const worker = new Worker(new URL("./calendar.worker.ts", import.meta.url), {
    type: "module",
  });
  let limit: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise((resolve, reject) => {
      const fail = () => reject(new Error("The calendar could not be read."));
      limit = setTimeout(fail, LONGEST_MS);
      worker.onerror = fail;
      worker.onmessage = ({ data }: MessageEvent<CalendarEvent[]>) =>
        resolve(data);
      worker.postMessage({ text, nowMs } satisfies CalendarQuestion);
    });
  } finally {
    clearTimeout(limit);
    worker.terminate();
  }
}
