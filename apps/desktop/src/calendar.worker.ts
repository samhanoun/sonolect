/** Reads a calendar beside the page: started and ended by `calendarReader.ts`. */
import type { CalendarQuestion } from "./calendarReader";
import { eventsAt } from "./calendar";

self.onmessage = (event: MessageEvent<CalendarQuestion>) => {
  // What the page that started this sends has no origin.
  if (event.origin !== "") return;
  self.postMessage(eventsAt(event.data.text, event.data.nowMs));
};
