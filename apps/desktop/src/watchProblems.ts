/**
 * Follows what goes wrong in the main window, for the log on this computer:
 * errors of the page, and why a dictation did not work.
 */
import { noteProblem, whereItFailed } from "./diagnostics";
import { useDictationNotice, type NoticeCode } from "./dictationNotices";
import { useDesktopStore } from "./store/appStore";

/** Said while a dictation goes on, and no problem of it. */
const NO_PROBLEM: ReadonlySet<NoticeCode> = new Set([
  "micAsks",
  "micOther",
  "endsSoon",
]);

/** Returns what stops it. */
export function watchProblems(page: EventTarget = window): () => void {
  const note = (error: unknown) => {
    const { place, kind } = whereItFailed(error);
    noteProblem(place, kind);
  };
  const failed = (event: Event) => note((event as ErrorEvent).error);
  const rejected = (event: Event) =>
    note((event as PromiseRejectionEvent).reason);
  page.addEventListener("error", failed);
  page.addEventListener("unhandledrejection", rejected);
  const stops = [
    useDictationNotice.subscribe(({ notice }, before) => {
      if (notice && notice !== before.notice && !NO_PROBLEM.has(notice.code))
        noteProblem("dictation", notice.code);
    }),
    useDesktopStore.subscribe(({ voiceError }, before) => {
      if (voiceError === before.voiceError) return;
      // Anything else is a sentence, and was noted where it came from.
      const code = /^error\.(\w+)$/.exec(voiceError ?? "")?.[1];
      if (code) noteProblem("dictation", code);
    }),
  ];
  return () => {
    page.removeEventListener("error", failed);
    page.removeEventListener("unhandledrejection", rejected);
    stops.forEach((stop) => stop());
  };
}
