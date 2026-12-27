/**
 * The summaries of the texts that are open. What the library does not have
 * yet belongs to one text and goes to the recording of that text alone,
 * whatever text or page is shown by then.
 */
import { create } from "zustand";
import { isTauriRuntime } from "./desktopNative";
import { useDictationSettings } from "./dictationSettings";
import { getT } from "./i18n";
import { reloadLibrary } from "./libraryWork";
import { localizeNativeMessage } from "./nativeMessages";
import { nativeProviderCall } from "./providerSettings";
import {
  saveSummary,
  textMark,
  toSave,
  type SavedSummary,
} from "./savedSummary";
import { useDesktopStore } from "./store/appStore";
import { NOT_IN_LIBRARY } from "./studioSave";
import { isEmptySummary, summarize, type AnyTemplate } from "./summaries";
import { cancelTextTask, textModelFrom, textRunner } from "./textEngine";
import { TRANSFORM_FAULTS, TransformError } from "./transforms";

/** The name of a text of the Studio here. A call has its own. */
export const studioText = (textNumber: number) => `studio-${textNumber}`;

export type Held = {
  /** What was made or changed, until the library has it. `null`: removed. */
  here?: SavedSummary | null | undefined;
  /** The model has just made it. It is not lost when it cannot be saved. */
  isNew?: boolean;
  progress?: { done: number; all: number } | undefined;
  message?: string;
  /** The summary as it was put into the text. */
  inserted?: string | undefined;
  /** Stands for the text with the summary in it: that is no other text. */
  withIt?: string | undefined;
};

export const NOTHING_HELD: Held = {};

type Desk = {
  held: Readonly<Record<string, Held>>;
  /** The recording each text is in the library, as far as that is known. */
  places: Readonly<Record<string, string | undefined>>;
};

export const useSummaryDesk = create<Desk>(() => ({ held: {}, places: {} }));

const heldOf = (text: string) =>
  useSummaryDesk.getState().held[text] ?? NOTHING_HELD;
const placeOf = (text: string) => useSummaryDesk.getState().places[text];

export function holdFor(text: string, change: Held): void {
  useSummaryDesk.setState(({ held }) => ({
    held: { ...held, [text]: { ...held[text], ...change } },
  }));
}

const setPlace = (text: string, id: string | undefined) =>
  useSummaryDesk.setState(({ places }) => ({
    places: { ...places, [text]: id },
  }));

/** What the library has for each text, as it was seen last. */
const known = new Map<string, SavedSummary | undefined>();

export const summaryIsKnown = (text: string, kept: SavedSummary | undefined) =>
  void known.set(text, kept);

/** That of now: a task can be ticked while a new one is made. */
function summaryNow(text: string): SavedSummary | undefined {
  const { here } = heldOf(text);
  return here === undefined ? known.get(text) : (here ?? undefined);
}

/** One after the other: two ticks quickly are both kept. */
let saving: Promise<void> = Promise.resolve();
/** The last save of each text, while it is on its way. */
const onItsWay = new Map<string, object>();

function send(text: string, id: string, summary: SavedSummary | null): void {
  const mine = {};
  onItsWay.set(text, mine);
  saving = saving.then(async () => {
    let problem: string | undefined;
    try {
      await saveSummary(nativeProviderCall, id, summary);
      known.set(text, summary ?? undefined);
    } catch (error) {
      problem = localizeNativeMessage(
        error instanceof Error ? error.message : String(error),
        getT(),
      );
    }
    await reloadLibrary().catch(() => undefined);
    if (onItsWay.get(text) === mine) onItsWay.delete(text);
    // Deleted meanwhile: the text can be saved again, and this with it.
    const isGone = problem === localizeNativeMessage(NOT_IN_LIBRARY, getT());
    if (isGone && placeOf(text) === id) setPlace(text, undefined);
    const { here, isNew } = heldOf(text);
    // A later change is on its way, or has been saved already.
    const isLast = here === summary;
    if (problem && !(isGone && summary)) holdFor(text, { message: problem });
    // The library has it now, or still has the one from before. Only what the
    // model has just made is nowhere else.
    if (isLast && !(problem && summary && (isGone || isNew)))
      holdFor(text, { here: undefined, isNew: false });
    // Saved anew while this was on its way to the entry that is gone.
    const now = placeOf(text);
    if (isLast && isGone && summary && now) send(text, now, summary);
  });
}

/** Changes the summary of a text, or removes it. */
export function changeSummary(
  text: string,
  summary: SavedSummary | null,
  isNew = heldOf(text).isNew ?? false,
): void {
  const id = placeOf(text);
  // Nothing is left of one that the library never had.
  holdFor(text, {
    here: summary ?? (id ? null : undefined),
    isNew: isNew && summary !== null,
  });
  if (id) send(text, id, summary);
}

/**
 * The text is this recording in the library: it was opened from there, or
 * saved just now, as `transcript`. What was made of it before goes there.
 */
export function textIsSaved(
  text: string,
  id: string,
  transcript?: string,
): void {
  if (!isTauriRuntime()) return;
  if (placeOf(text) !== id) setPlace(text, id);
  const { here, withIt } = heldOf(text);
  if (withIt && transcript !== undefined && textMark(transcript) === withIt) {
    // Kept with the summary in it, this is the text that it is of.
    holdFor(text, { withIt: undefined });
    const summary = summaryNow(text);
    if (summary && summary.of !== withIt)
      return changeSummary(text, { ...summary, of: withIt });
  }
  if (here && !onItsWay.has(text)) send(text, id, here);
}

/** Those that the list of the library has shown. */
const listed = new Set<string>();

/**
 * What the library shows for the text that is open. One that was there and is
 * not any more was deleted: what is made of the text now waits for its next
 * save. One that was saved just now may not be in the list yet.
 */
export function textIsListed(text: string, id: string | undefined): void {
  if (id) {
    listed.add(id);
    return textIsSaved(text, id);
  }
  const place = placeOf(text);
  if (place && listed.has(place)) setPlace(text, undefined);
}

const jobOf = (text: string) => `summary-${text}`;
/** Counts the runs of each text: only the last one may show its result. */
const runs = new Map<string, number>();
function nextRun(text: string): number {
  const run = (runs.get(text) ?? 0) + 1;
  runs.set(text, run);
  return run;
}

/** Sums a text up. It is kept with that text, also when it is not shown. */
export async function sumUp(
  text: string,
  {
    title,
    transcript,
    said,
    template,
    language,
  }: {
    title: string | undefined;
    transcript: string;
    /** Its words alone, to know whether they have changed since. */
    said: string;
    template: AnyTemplate;
    language: string;
  },
): Promise<void> {
  const own = nextRun(text);
  const isLast = () => runs.get(text) === own;
  holdFor(text, {
    inserted: undefined,
    withIt: undefined,
    message: "",
    progress: { done: 0, all: 1 },
  });
  const settings = useDictationSettings.getState();
  try {
    const found = await summarize(
      title ? `${title}\n\n${transcript}` : transcript,
      {
        template,
        language,
        job: jobOf(text),
        run: textRunner(
          textModelFrom(settings),
          () => useDesktopStore.getState().privacyLevel === "cloud",
        ),
        onProgress: (done, all) => {
          // Cancelled between two parts: the next one is not asked for.
          if (!isLast()) throw new TransformError("empty");
          holdFor(text, { progress: { done, all } });
        },
      },
    );
    if (!isLast()) return;
    if (isEmptySummary(found))
      holdFor(text, { message: getT()("studio.summary.nothing") });
    else
      changeSummary(
        text,
        toSave(found, {
          template,
          language,
          model: settings.textModel,
          text: said,
          before: summaryNow(text),
        }),
        true,
      );
  } catch (error) {
    if (isLast())
      holdFor(text, {
        message:
          error instanceof TransformError
            ? getT()(TRANSFORM_FAULTS[error.fault])
            : error instanceof Error
              ? error.message
              : String(error),
      });
  } finally {
    if (isLast()) holdFor(text, { progress: undefined });
  }
}

export function stopSummary(text: string): void {
  if (!heldOf(text).progress) return;
  nextRun(text);
  holdFor(text, { progress: undefined });
  void cancelTextTask(jobOf(text));
}

/** The page is left: nothing is made any more, and what was said is old. */
export function leaveSummaries(): void {
  const { held } = useSummaryDesk.getState();
  for (const text of Object.keys(held)) {
    stopSummary(text);
    if (held[text]!.message) holdFor(text, { message: "" });
  }
}
