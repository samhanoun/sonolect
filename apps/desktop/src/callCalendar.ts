/**
 * The event of the user's calendar that a call belongs to. It gives the call
 * its title, and names to choose from for the voices.
 *
 * The calendar is read while the call goes on already, and whatever goes
 * wrong with it never disturbs the call.
 */
import { create } from "zustand";
import type { CalendarEvent } from "./calendar";
import { readCalendar, saveCallEvent } from "./calendarNative";
import { readEvents } from "./calendarReader";
import { useCall } from "./callStore";
import { useNotesChanged } from "./notesChanged";

type CallCalendar = {
  /** The one that is kept with the call. */
  chosen: CalendarEvent | undefined;
  /** All that the calendar has for the beginning of the call. */
  fitting: CalendarEvent[];
  /** Why there is none, or why it was not kept. */
  problem: string;
};

const NOTHING: CallCalendar = { chosen: undefined, fitting: [], problem: "" };

export const useCallCalendar = create<CallCalendar>(() => NOTHING);

/** The call this is about: what comes late for another one is not shown. */
let about = "";
const show = (captureId: string, next: Partial<CallCalendar>) => {
  if (captureId === about) useCallCalendar.setState(next);
};
const inWords = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

export const isSameEvent = (
  one: CalendarEvent | undefined,
  other: CalendarEvent | undefined,
): boolean =>
  one?.title === other?.title &&
  one?.startMs === other?.startMs &&
  one?.endMs === other?.endMs;

/** One after the other: the last choice of the user is the one that stays. */
let saving: Promise<unknown> = Promise.resolve();

/** Makes `event` the one of the call, or takes it away. */
async function keep(
  captureId: string,
  event: CalendarEvent | undefined,
): Promise<void> {
  const before = useCallCalendar.getState().chosen;
  show(captureId, { chosen: event, problem: "" });
  const saved = saving.then(() => saveCallEvent(captureId, event));
  saving = saved.catch(() => undefined);
  try {
    await saved;
    // The library shows its title. Before the end, it does not have the call.
    if (useCall.getState().phase === "done") useNotesChanged.getState().bump();
  } catch (error) {
    // Unless the user has chosen again since.
    if (isSameEvent(useCallCalendar.getState().chosen, event))
      show(captureId, { chosen: before, problem: inWords(error) });
  }
}

/**
 * Looks for the event of a call that began at `startedAt`. The best one is
 * its event from then on, unless `going` says what it has: a page that is
 * loaded again only looks for the others.
 */
export async function findEventOfCall(
  captureId: string,
  startedAt: number,
  going?: { event: CalendarEvent | undefined },
): Promise<void> {
  about = captureId;
  const chosen = going?.event;
  const known = chosen ? [chosen] : [];
  useCallCalendar.setState({ chosen, fitting: known, problem: "" });
  let found: CalendarEvent[];
  try {
    const text = await readCalendar();
    if (!text || captureId !== about) return;
    found = await readEvents(text, startedAt);
    // The call can be gone by now.
    if (captureId !== about) return;
  } catch (error) {
    return show(captureId, { problem: inWords(error) });
  }
  const others = found.filter((event) => !isSameEvent(event, chosen));
  show(captureId, { fitting: [...known, ...others] });
  if (!going && found[0]) await keep(captureId, found[0]);
}

/** The user takes another event, or none. */
export async function chooseEvent(
  event: CalendarEvent | undefined,
): Promise<void> {
  if (about && !isSameEvent(event, useCallCalendar.getState().chosen))
    await keep(about, event);
}

/** The page shows another call, or none. */
export function forgetEvent(): void {
  about = "";
  useCallCalendar.setState(NOTHING);
}
