/**
 * The log that Sonolect keeps on this computer, for a report that the user
 * can read and give to somebody. It holds places in the code and Sonolect's
 * own sentences, never what was said or written.
 */
import { isTauriRuntime } from "./desktopNative";

export type DiagnosticsReport = {
  text: string;
  /** For the name of the file it is saved in. */
  day: string;
};

/** The native side takes no longer name of a place. */
const PLACE_MAX = 48;

/**
 * Notes that something went wrong. `place` is a command or a part of the
 * page. Nobody waits for it, and it never fails.
 */
export function noteProblem(place: string, error: string): void {
  if (!isTauriRuntime()) return;
  void import("@tauri-apps/api/core")
    .then(({ invoke }) => invoke("diagnostics_note", { place, error }))
    .catch(() => undefined);
}

/**
 * The kind of an error and where in the code it happened. Not its message:
 * that can hold a piece of the text the code was working on.
 */
export function whereItFailed(error: unknown): { place: string; kind: string } {
  if (!(error instanceof Error)) return { place: "page", kind: "unknown" };
  const calls = (error.stack ?? "").replace(error.message, "");
  const found = /([\w.-]+\.[cm]?[jt]sx?)(?:\?[^\s:)]*)?(:\d+(?::\d+)?)/.exec(
    calls,
  );
  return {
    place: found ? `${found[1]}${found[2]}`.slice(-PLACE_MAX) : "page",
    kind: /^\w{1,40}$/.test(error.name) ? error.name : "unknown",
  };
}
