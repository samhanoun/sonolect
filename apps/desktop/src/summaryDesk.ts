/**
 * The summaries of the texts that are open. What the library does not have
 * yet is held here with its recording, or with its text as long as that is
 * none, and goes there whatever text or page is shown by then.
 */
import { create } from "zustand";
import type { SavedCapture } from "./captureStorage";
import { isTauriRuntime } from "./desktopNative";
import { useDictationSettings } from "./dictationSettings";
import { getT } from "./i18n";
import { reloadLibrary } from "./libraryWork";
import { localizeNativeMessage } from "./nativeMessages";
import { nativeProviderCall } from "./providerSettings";
import {
  saveSummary,
  savedSummary,
  textMark,
  toSave,
  type SavedSummary,
} from "./savedSummary";
import { useDesktopStore } from "./store/appStore";
import { NOT_IN_LIBRARY } from "./studioSave";
import { isEmptySummary, summarize, type AnyTemplate } from "./summaries";
import { cancelTextTask, textModelFrom, textRunner } from "./textEngine";
import { TRANSFORM_FAULTS, TransformError } from "./transforms";

/** Begins the name of a text, which no recording has. */
const TEXT = "text-";
/** The name of a text of the Studio here. */
export const studioText = (textNumber: number) => `${TEXT}${textNumber}`;

/**
 * Where a summary is held: with its recording, by the `id` of that, or with a
 * text that has none. So there is one for each recording, however it was
 * opened.
 */
type Place = string;
const recordingOf = (place: Place) =>
  place.startsWith(TEXT) ? undefined : place;

export type Held = {
  /** What was made or changed, until the library has it. `null`: removed. */
  here?: SavedSummary | null | undefined;
  /** The model has just made it. It is not lost when it cannot be saved. */
  isNew?: boolean;
  progress?: { done: number; all: number } | undefined;
  message?: string;
  /** Why the library does not have what is here. */
  problem?: string | undefined;
  /** The summary as it was put into the text. */
  inserted?: string | undefined;
  /** Stands for the text with the summary in it: that is no other text. */
  withIt?: string | undefined;
};

const NOTHING: Held = {};

type Desk = {
  held: Readonly<Record<Place, Held>>;
  /** The recordings that have got what was made of a text: "text-3 1000-1". */
  given: ReadonlySet<string>;
  /** Those that were in the library, and are not any more. */
  gone: ReadonlySet<string>;
};

export const useSummaryDesk = create<Desk>(() => ({
  held: {},
  given: new Set(),
  gone: new Set(),
}));

/**
 * Where the summary of a text is held that is the recording `id` in the
 * library. What was made of it before it was a recording waits with the text
 * until that is saved there.
 */
export function placeOf(
  { held, given }: Desk,
  text: string,
  id: string | undefined,
): Place {
  if (id === undefined) return text;
  const own = held[text];
  return (own?.here || own?.progress || own?.message) &&
    !given.has(`${text} ${id}`)
    ? text
    : id;
}

export const heldAt = ({ held }: Desk, place: Place): Held =>
  held[place] ?? NOTHING;
const heldNow = (place: Place) => heldAt(useSummaryDesk.getState(), place);

/** Whether a summary that is made now is kept as soon as it is there. */
export function isInLibrary({ gone }: Desk, place: Place): boolean {
  const id = recordingOf(place);
  return id !== undefined && !gone.has(id);
}

export function holdFor(place: Place, change: Held): void {
  useSummaryDesk.setState(({ held }) => ({
    held: { ...held, [place]: { ...held[place], ...change } },
  }));
}

function setGone(ids: readonly string[], isGone: boolean): void {
  const gone = new Set(useSummaryDesk.getState().gone);
  for (const id of ids)
    if (isGone) gone.add(id);
    else gone.delete(id);
  useSummaryDesk.setState({ gone });
}

/** The library as it was listed last. */
let library: ReadonlyMap<string, SavedCapture> = new Map();
/** What was saved since. It is shown until the list has it. */
const savedSince = new Map<string, SavedSummary | null>();
/** The last save of each recording, while it is on its way. */
const onItsWay = new Map<string, Promise<void>>();

/** That of now: a task can be ticked while a new one is made. */
function summaryNow(place: Place): SavedSummary | undefined {
  const { here } = heldNow(place);
  if (here !== undefined) return here ?? undefined;
  return savedSummary(library.get(place));
}

/** The list has what was saved: the page shows it from there. */
function isListed(id: string): void {
  if (!savedSince.has(id) || onItsWay.has(id)) return;
  const summary = savedSince.get(id);
  savedSince.delete(id);
  // A later change waits still.
  if (heldNow(id).here === summary) holdFor(id, { here: undefined });
}

/** One after the other: two ticks quickly are both kept. */
function send(id: string, summary: SavedSummary | null): void {
  const save = async () => {
    let problem: string | undefined;
    try {
      await saveSummary(nativeProviderCall, id, summary);
      savedSince.set(id, summary);
    } catch (error) {
      problem = localizeNativeMessage(
        error instanceof Error ? error.message : String(error),
        getT(),
      );
    }
    const before = library;
    await reloadLibrary().catch(() => undefined);
    if (onItsWay.get(id) === mine) onItsWay.delete(id);
    const isGone = problem === localizeNativeMessage(NOT_IN_LIBRARY, getT());
    if (isGone) setGone([id], true);
    const { here, isNew } = heldNow(id);
    // A later change is on its way, or it went on to another recording.
    if (here !== summary) return;
    // Deleted meanwhile: the text can be saved again, and this with it.
    if (isGone && summary) return;
    // The library still has the one from before. Only what the model has just
    // made is nowhere else.
    if (problem)
      return holdFor(id, {
        problem,
        message: "",
        ...(summary && isNew ? {} : { here: undefined }),
      });
    holdFor(id, { isNew: false, problem: undefined });
    if (library !== before) isListed(id);
  };
  const mine = (onItsWay.get(id) ?? Promise.resolve()).then(save);
  onItsWay.set(id, mine);
}

/** Sends what waits for a recording, as soon as that can be. */
export function sendWaiting(place: Place): void {
  const { here } = heldNow(place);
  if (!here || onItsWay.has(place) || savedSince.get(place) === here) return;
  if (isInLibrary(useSummaryDesk.getState(), place)) send(place, here);
}

/** Changes the summary at a place, or removes it. */
export function changeSummary(
  place: Place,
  summary: SavedSummary | null,
  isNew = heldNow(place).isNew ?? false,
): void {
  const isKept = isInLibrary(useSummaryDesk.getState(), place);
  // Nothing is left of one that the library never had.
  holdFor(place, {
    here: summary ?? (isKept ? null : undefined),
    isNew: isNew && summary !== null,
    problem: undefined,
  });
  if (isKept) send(place, summary);
}

/**
 * A text was saved as the recording `id`, with the words `transcript`. What
 * was made of it goes there. `before` is the recording that it was until then.
 */
export function textIsSaved(
  text: string,
  before: string | undefined,
  id: string,
  transcript: string,
): void {
  if (!isTauriRuntime()) return;
  const desk = useSummaryDesk.getState();
  const from = placeOf(desk, text, before);
  useSummaryDesk.setState({ given: new Set(desk.given).add(`${text} ${id}`) });
  setGone([id], false);
  const own = heldNow(from);
  if (from !== id && (own.here || own.progress)) {
    // One that was made later for the recording stays.
    const there = summaryNow(id);
    const isOlder = own.here && there && there.madeAtMs > own.here.madeAtMs;
    holdFor(id, isOlder ? { progress: own.progress } : own);
    const run = runs.get(from);
    if (run) {
      run.places.add(id);
      runs.set(id, run);
    }
    // The text can be without its recording again, after an undo. A recording
    // that is gone has nothing any more.
    if (recordingOf(from)) {
      run?.places.delete(from);
      runs.delete(from);
      holdFor(from, { here: undefined, progress: undefined });
    }
  }
  const { withIt } = heldNow(id);
  if (withIt && textMark(transcript) === withIt) {
    // Kept with the summary in it, this is the text that it is of.
    holdFor(id, { withIt: undefined });
    const summary = summaryNow(id);
    if (summary && summary.of !== withIt)
      return changeSummary(id, { ...summary, of: withIt });
  }
  sendWaiting(id);
}

/**
 * The library was listed, without what is about to be deleted. What is made
 * of a recording that is not there any more waits: for the next save of its
 * text, or until the recording is back.
 */
export function libraryIsListed(captures: readonly SavedCapture[]): void {
  const now = new Map(captures.map((capture) => [capture.id, capture]));
  const left = [...library.keys()].filter((id) => !now.has(id));
  // One that the library cannot save to, but lists all the time, is not back.
  const back = [...useSummaryDesk.getState().gone].filter(
    (id) => now.has(id) && !library.has(id),
  );
  library = now;
  [...savedSince.keys()].forEach(isListed);
  if (left.length) setGone(left, true);
  if (back.length) setGone(back, false);
  back.forEach(sendWaiting);
}

/** The model at work on one text, for each place that waits for the result. */
type Run = { job: string; places: Set<Place> };
const runs = new Map<Place, Run>();

/** Sums a text up. It is kept at its place, also when that is not shown. */
export async function sumUp(
  place: Place,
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
  const run: Run = { job: `summary-${place}`, places: new Set([place]) };
  runs.set(place, run);
  const isStopped = () => run.places.size === 0;
  const hold = (change: Held) =>
    run.places.forEach((place) => holdFor(place, change));
  hold({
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
        job: run.job,
        run: textRunner(
          textModelFrom(settings),
          () => useDesktopStore.getState().privacyLevel === "cloud",
        ),
        onProgress: (done, all) => {
          // Cancelled between two parts: the next one is not asked for.
          if (isStopped()) throw new TransformError("empty");
          hold({ progress: { done, all } });
        },
      },
    );
    if (isEmptySummary(found))
      hold({ message: getT()("studio.summary.nothing") });
    else
      for (const place of run.places)
        changeSummary(
          place,
          toSave(found, {
            template,
            language,
            model: settings.textModel,
            text: said,
            before: summaryNow(place),
          }),
          true,
        );
  } catch (error) {
    hold({
      message:
        error instanceof TransformError
          ? getT()(TRANSFORM_FAULTS[error.fault])
          : error instanceof Error
            ? error.message
            : String(error),
    });
  } finally {
    leave(run);
  }
}

/** Nobody waits for this run any more. */
function leave(run: Run): void {
  for (const place of run.places)
    if (runs.get(place) === run) {
      runs.delete(place);
      holdFor(place, { progress: undefined });
    }
  run.places.clear();
}

export function stopSummary(place: Place): void {
  const run = runs.get(place);
  if (!run) return;
  leave(run);
  void cancelTextTask(run.job);
}

/** The page is left: nothing is made any more, and what was said is old. */
export function leaveSummaries(): void {
  [...runs.keys()].forEach(stopSummary);
  for (const [place, { here, message, problem }] of Object.entries(
    useSummaryDesk.getState().held,
  ))
    if (message || (problem && !here))
      holdFor(place, { message: "", ...(here ? {} : { problem: undefined }) });
}
