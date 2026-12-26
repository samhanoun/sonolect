/** Reads a calendar beside the page: started and ended by `calendarReader.ts`. */
import type { CalendarQuestion } from "./calendarReader";
import { eventsAt } from "./calendar";

self.onmessage = ({ data }: MessageEvent<CalendarQuestion>) =>
  self.postMessage(eventsAt(data.text, data.nowMs));
