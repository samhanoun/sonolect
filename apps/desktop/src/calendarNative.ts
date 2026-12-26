import type { CalendarEvent } from "./calendar";
import { nativeProviderCall } from "./providerSettings";

/** The calendar that gives calls their titles. */
export type CalendarState =
  | {
      kind: "file";
      name: string;
      /** Whether it is still there. */
      found: boolean;
    }
  /** Only where it is: who knows the whole address can read the calendar. */
  | { kind: "address"; host: string };

export const loadCalendar = () =>
  nativeProviderCall<CalendarState | null>("calendar_state");

/** `kind` is what the file dialog calls calendars. */
export const chooseCalendarFile = (kind: string) =>
  nativeProviderCall<CalendarState | null>("calendar_choose", { kind });

/** Keeps the address if it gives a calendar. */
export const chooseCalendarAddress = (address: string) =>
  nativeProviderCall<CalendarState | null>("calendar_set_address", { address });

export const forgetCalendar = () => nativeProviderCall<void>("calendar_forget");

/**
 * The text of the calendar. Null without one, and while "Local only" is on
 * for one that is read online.
 */
export const readCalendar = () =>
  nativeProviderCall<string | null>("calendar_read");

/** Gives a call the event it belongs to, or takes it away. */
export const saveCallEvent = (id: string, event: CalendarEvent | undefined) =>
  nativeProviderCall<void>("call_event", { id, event: event ?? null });
