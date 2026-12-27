/** How far a download of a model is, as every page shows it. */

export type DownloadState = {
  doneBytes: number;
  totalBytes: number;
  /** Bytes a second over the last seconds, once there is something to say. */
  pace: number | null;
  /** Nothing has come for a while: the connection is away. */
  stalled: boolean;
};

/** What had arrived when. */
export type Arrival = { at: number; bytes: number };

/** A pace over less than this jumps too much to be read. */
const PACE_FROM_MS = 1500;
const PACE_OVER_MS = 6000;
const STALLED_AFTER_MS = 4000;

/** Bytes a second between the first and the last of `arrivals`. */
export function paceOf(arrivals: readonly Arrival[]): number | null {
  const first = arrivals[0];
  const last = arrivals.at(-1);
  if (!first || !last || last.at - first.at < PACE_FROM_MS) return null;
  return ((last.bytes - first.bytes) * 1000) / (last.at - first.at);
}

export const percentOf = (done: number, total: number) =>
  total > 0 ? Math.floor((Math.min(done, total) * 100) / total) : 0;

/**
 * Hears of the download that the native side tells about with `event`, and
 * notices when nothing comes any more. The answer ends it.
 */
export async function watchDownload<
  Told extends { doneBytes: number; totalBytes: number },
>(
  event: string,
  isIt: (told: Told) => boolean,
  onChange: (state: Partial<DownloadState>) => void,
): Promise<() => void> {
  let arrivals: Arrival[] = [];
  let lastAt = performance.now();
  const watch = setInterval(() => {
    if (performance.now() - lastAt < STALLED_AFTER_MS) return;
    arrivals = [];
    onChange({ stalled: true, pace: null });
  }, 1000);
  try {
    const { listen } = await import("@tauri-apps/api/event");
    const unlisten = await listen<Told>(event, ({ payload }) => {
      if (!isIt(payload)) return;
      const { doneBytes, totalBytes } = payload;
      lastAt = performance.now();
      arrivals = [
        ...arrivals.filter(({ at }) => lastAt - at <= PACE_OVER_MS),
        { at: lastAt, bytes: doneBytes },
      ];
      const pace = paceOf(arrivals);
      onChange({ doneBytes, totalBytes, pace, stalled: false });
    });
    return () => {
      clearInterval(watch);
      unlisten();
    };
  } catch (error) {
    clearInterval(watch);
    throw error;
  }
}
