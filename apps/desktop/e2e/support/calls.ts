import { expect, type Page } from "@playwright/test";
import type { LaunchLocale } from "../../src/i18n";
import { TEXTS } from "../../scripts/locales";
import { textIn } from "./texts";
import { CALL_ID, emitNativeEvent, releaseNative } from "./mockTauri";

type Side = {
  level: number;
  quietMs: number;
  deadMs: number;
  heard: boolean;
};

const talking: Side = { level: 0.2, quietMs: 0, deadMs: 0, heard: true };

/** How the call is doing, as the native side says several times a second. */
export const callState = (
  page: Page,
  change: {
    elapsedMs?: number;
    full?: boolean;
    you?: Partial<Side>;
    others?: Partial<Side>;
    othersProblem?: string;
  } = {},
) =>
  emitNativeEvent(page, "call-state", {
    captureId: CALL_ID,
    elapsedMs: 5_000,
    full: false,
    ...change,
    you: { ...talking, ...change.you },
    others: { ...talking, ...change.others },
  });

const names = { you: "You", others: "Others" };

/** One finished sentence of a side. */
export const heardInCall = (
  page: Page,
  track: "you" | "others",
  startMs: number,
  text: string,
  speaker = names[track],
) =>
  emitNativeEvent(page, "capture-partial", {
    captureId: CALL_ID,
    segments: [{ startMs, endMs: startMs + 1_500, text, speaker, track }],
  });

/** What a side is saying right now. */
export const speaking = (
  page: Page,
  track: "you" | "others",
  startMs: number,
  text: string,
) =>
  emitNativeEvent(page, "capture-preview", {
    captureId: CALL_ID,
    startMs,
    text,
    track,
  });

/** A calendar whose events began five minutes ago, the first one last. */
export const calendarOf = (...titles: string[]) => {
  const from = Date.now() - 5 * 60_000;
  const utc = (ms: number) =>
    new Date(ms).toISOString().replace(/[-:]|\.\d+/g, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    ...titles.flatMap((title, index) => [
      "BEGIN:VEVENT",
      `UID:${index}@example.com`,
      `DTSTART:${utc(from - index * 20 * 60_000)}`,
      `DTEND:${utc(from + 45 * 60_000)}`,
      `SUMMARY:${title}`,
      "ATTENDEE;CN=Ada Lovelace:mailto:ada@example.com",
      "ATTENDEE;CN=Grace Hopper:mailto:grace@example.com",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ].join("\r\n");
};
export const workFile = {
  kind: "file",
  name: "Work.ics",
  found: true,
} as const;

/** A short call between Ada and somebody else, told in the wrong order. */
export async function aConversation(page: Page) {
  await heardInCall(page, "others", 1_000, "Good morning. Can you hear me?");
  await heardInCall(page, "others", 6_500, "Then let us begin with the plan.");
  await heardInCall(page, "you", 4_000, "Yes, loud and clear.");
  // The strips fill up.
  for (let step = 0; step < 70; step++)
    await callState(page, {
      elapsedMs: 6_000 + step * 200,
      you: { level: step % 9 > 5 ? 0.03 : 0.002 },
      others: { level: Math.abs(Math.sin(step / 3)) * 0.3 },
    });
  await speaking(page, "others", 19_000, "The first step is");
}

/**
 * Every state of the page for calls, one after the other, from the page of
 * somebody who was not asked yet whether the others agree. The end of the
 * call has to be held.
 */
export async function* statesOfCalls(page: Page, locale: LaunchLocale = "en") {
  const text = textIn(TEXTS[locale], "studio.call.");
  const press = (key: string) =>
    page
      .getByRole("button", { name: text(key), exact: true })
      .first()
      .click();
  yield "before a call";
  await press("start");
  yield "agreement";
  await press("agreeStart");
  await expect(
    page.getByRole("button", { name: text("discard") }),
  ).toBeVisible();
  await callState(page);
  yield "nothing said yet";
  await aConversation(page);
  yield "a conversation";
  const quiet = { quietMs: 61_000 };
  await callState(page, { elapsedMs: 90_000, you: quiet, others: quiet });
  yield "is it over";
  await press("goesOn");
  await callState(page, {
    elapsedMs: 118 * 60_000,
    you: { deadMs: 70_000 },
    others: { deadMs: 130_000 },
  });
  yield "both sides silent, near the limit";
  await press("discard");
  yield "throw it away";
  await press("discardNot");
  await callState(page, { elapsedMs: 119 * 60_000 });
  await page.locator("#call-notes").fill("Ask Grace for the list.");
  await press("stop");
  await expect(page.getByText(text("finishing"))).toBeVisible();
  // It can be used after a moment.
  await expect(
    page.getByRole("button", { name: text("doNotWait") }),
  ).toBeEnabled();
  yield "the last words";
  await releaseNative(page, "call_finish");
  await expect(page.getByText(text("saved"))).toBeVisible();
  yield "saved";
}
