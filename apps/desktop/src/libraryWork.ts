/** What is done with the recordings of the library, and what is said about it. */
import { create } from "zustand";
import {
  asksSpeechModel,
  cleanUpDictation,
  cleanupFrom,
  cleanupNote,
  warmCleanup,
} from "./cleanup";
import type { SavedCapture } from "./captureStorage";
import { dictationComesFirst } from "./dictationBusy";
import { useDictationSettings } from "./dictationSettings";
import { withSpokenNames } from "./codeNames";
import { getT } from "./i18n";
import { captureKind } from "./libraryView";
import { localizeNativeMessage } from "./nativeMessages";
import { nativeProviderCall } from "./providerSettings";
import {
  retryProgress,
  startRetries,
  stopRetries,
  type RetryChoice,
  type RetryTools,
} from "./retries";
import { snippetValues, useDesktopStore } from "./store/appStore";
import { cancelTextTask } from "./textEngine";
import { countDictation } from "./usage";

/** Work on the library that goes on when its page is left. */
export const useLibraryWork = create<{
  /** About to be deleted, so not shown any more. */
  hidden: ReadonlySet<string>;
  /** Those of them that can still be brought back. */
  undoable: readonly string[];
  /** Whose new text is compared with the one from before. */
  comparing: string;
  /** Asked for with a button, which is gone then: the texts get the focus. */
  comparisonAsked: boolean;
  message: string;
}>(() => ({
  hidden: new Set(),
  undoable: [],
  comparing: "",
  comparisonAsked: false,
  message: "",
}));

/** Says something at the top of the library. */
export const sayInLibrary = (message: string) =>
  useLibraryWork.setState({ message });

export const compareTexts = (id: string, asked = false) =>
  useLibraryWork.setState({ comparing: id, comparisonAsked: asked });

const store = () => useDesktopStore.getState();
const cloudAllowed = () => store().privacyLevel === "cloud";

/** Its own name: a dictation that is cleaned up meanwhile is another job. */
const JOB = "library-cleanup";

/** Once no dictation is spoken or written any more. */
const untilQuiet = () =>
  new Promise<void>((resolve) => {
    if (!dictationComesFirst(store())) return resolve();
    const stop = useDesktopStore.subscribe((state) => {
      if (dictationComesFirst(state)) return;
      stop();
      resolve();
    });
  });

/** Why the last clean-up gave the text of the rules, to be said at the end. */
let cleanupProblem: string | undefined;
let cleaningStopped = false;

/**
 * Cleans up a dictation of the library as one that is spoken now. A dictation
 * goes first: the model is given back to it, and this one starts anew.
 */
const cleanUp: RetryTools["cleanUp"] = async (
  capture,
  { text, language, languages },
  level,
) => {
  cleaningStopped = false;
  const settings = useDictationSettings.getState();
  const { dictionaryEntries, snippets } = store();
  const wanted = cleanupFrom(settings, null, cloudAllowed, { languages });
  const usual = {
    ...wanted,
    level: settings.textModel ? level : ("off" as const),
    // Who lets the speech model translate gets their own words here.
    ...(asksSpeechModel(settings) ? { translateTo: "" } : {}),
    run: (request: Parameters<typeof wanted.run>[0]) =>
      wanted.run({ ...request, job: JOB }),
  };
  const options = withSpokenNames(
    text,
    {
      dictionary: dictionaryEntries,
      snippets,
      // The rules of one language are wrong in another.
      ...(language ? { language: languages?.length ? "auto" : language } : {}),
      rules: settings.rules,
      command: capture.asCommand === true,
      // Its snippets say the day it was dictated on.
      values: snippetValues(language, new Date(capture.createdAtMs)),
    },
    false,
  );
  for (;;) {
    await untilQuiet();
    const how = cleaningStopped
      ? { ...usual, level: "off" as const, translateTo: "" }
      : usual;
    let interrupted = false;
    const unwatch = useDesktopStore.subscribe((state) => {
      if (interrupted || !dictationComesFirst(state)) return;
      interrupted = true;
      void cancelTextTask(JOB);
    });
    try {
      const ready = warmCleanup(options, how);
      const wrong = await ready;
      if (interrupted && !cleaningStopped) continue;
      const cleaned = await cleanUpDictation(text, options, {
        ...how,
        ...(ready ? { ready: Promise.resolve(wrong) } : {}),
      });
      if (interrupted && !cleaningStopped) continue;
      // Stopped by the user, the model did not fail.
      if (!cleaningStopped)
        cleanupProblem ??= cleanupNote(cleaned, how.translateTo ?? "", getT());
      return {
        text: cleaned.text,
        writing: cleaned.by === "rules" ? "rules" : level,
      };
    } finally {
      unwatch();
    }
  }
};

function finished(ends: Parameters<RetryTools["finished"]>[0]): void {
  const t = getT();
  const done = ends.filter(({ end }) => end);
  store().forgetFailed(done.map(({ id }) => id));
  const problem = ends.find((one) => one.problem)?.problem;
  const said: string[] = [];
  if (ends.length === 1) {
    const { end } = ends[0]!;
    if (end)
      said.push(
        t(
          (
            {
              new: "studio.library.transcribedAgain",
              same: "studio.library.transcribedSame",
              first: "studio.library.transcribed",
              silent: "studio.transcribe.noSpeech",
            } as const
          )[end],
        ),
      );
    // The two texts are what the user wants to see now.
    if (end === "new") compareTexts(ends[0]!.id);
  } else if (done.length) {
    said.push(t.count("studio.retry.doneAll", done.length));
    const changed = done.filter(({ end }) => end === "new").length;
    if (changed) said.push(t.count("studio.retry.changed", changed));
  }
  if (!done.length && !problem) said.push(t("native.attemptStopped"));
  if (problem) said.push(localizeNativeMessage(problem, t));
  if (done.length && cleanupProblem) said.push(cleanupProblem);
  sayInLibrary(said.join(" "));
}

let refreshLibrary: () => Promise<void> = async () => undefined;
/** The page tells how its list is read again. */
export const onLibraryChange = (refresh: () => Promise<void>) => {
  refreshLibrary = refresh;
};
export const reloadLibrary = () => refreshLibrary();

const tools: RetryTools = {
  call: nativeProviderCall,
  cleanUp,
  stopCleaning: () => {
    cleaningStopped = true;
    void cancelTextTask(JOB);
  },
  refresh: reloadLibrary,
  finished,
  heard: (capture, said, written) => {
    if (captureKind(capture) !== "dictation") return;
    void countDictation(nativeProviderCall, capture.id, {
      said,
      written,
      app: capture.app,
      now: new Date(capture.createdAtMs),
    }).catch(() => undefined);
  },
};

let listening: Promise<unknown> | undefined;

/** Transcribes recordings again, the newest first, one after the other. */
export async function transcribeAgain(
  captures: readonly SavedCapture[],
  choice: RetryChoice,
): Promise<void> {
  sayInLibrary("");
  compareTexts("");
  cleanupProblem = undefined;
  listening ??= import("@tauri-apps/api/event").then(({ listen }) =>
    listen<Parameters<typeof retryProgress>[0]>(
      "capture-attempt",
      ({ payload }) => retryProgress(payload),
    ),
  );
  // Without it there is no progress to see, and that is all.
  await listening.catch(() => undefined);
  await startRetries(captures, choice, tools);
}

export const stopTranscribing = () => stopRetries(tools);
