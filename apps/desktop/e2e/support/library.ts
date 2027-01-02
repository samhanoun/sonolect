/** A library with everything in it that the page can show. */
import { expect, type Locator, type Page } from "@playwright/test";
import { textMark } from "../../src/savedSummary";
import type { MockCapture, MockNote, MockTrashed } from "./mockTauri";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** The recordings in the list, or the ones with these words in it. */
export const recordings = (page: Page, hasText?: string) =>
  page.locator("[data-row]", hasText === undefined ? {} : { hasText });

/**
 * Opens a recording of the list: its whole text and its buttons are beside the
 * list then, and still inside its row.
 */
export async function openRow(row: Locator): Promise<Locator> {
  await row.locator(".studio-library-item").click();
  await expect(row.locator(".studio-library-open")).toBeVisible();
  return row;
}

/** Noon, so that "today" and "yesterday" do not depend on the hour. */
export const noon = (daysAgo = 0) => {
  const at = new Date();
  at.setHours(12, 0, 0, 0);
  return at.getTime() - daysAgo * DAY;
};

const SAID =
  "Let us start with the budget. The printer costs more than we planned. Grace will ask for a second offer until Friday. The workshop moves to March.";

export const summaryOfCall = {
  template: "meeting",
  model: "llama3.2",
  language: "",
  madeAtMs: noon() - HOUR,
  of: textMark(SAID),
  parts: [
    {
      key: "summary",
      lines: ["The printer costs more than planned, and the workshop moves."],
    },
    { key: "decisions", lines: ["The workshop moves to March."] },
    {
      key: "tasks",
      lines: [
        "Grace will ask for a second offer until Friday.",
        "Ada books the room.",
      ],
    },
  ],
  done: ["Ada books the room."],
};

export const libraryRecordings = (): MockCapture[] => [
  {
    id: "5000-1",
    kind: "dictation",
    createdAtMs: noon() - 10 * MINUTE,
    durationMs: 9_000,
    transcript: "um can you send me the budget for the printer until friday",
    finalText: "Can you send me the budget for the printer until Friday?",
    app: "Outlook",
    outcome: "pasted",
    writing: "light",
    words: 11,
    error: null,
    language: "en",
    extra: { dictated: true, tags: ["Budget", "Printer"] },
  },
  {
    id: "4000-1",
    kind: "call",
    createdAtMs: noon() - 2 * HOUR,
    durationMs: 26 * MINUTE,
    title: "Weekly planning",
    transcript: SAID,
    error: null,
    language: "en",
    segments: [
      { startMs: 0, endMs: 4_000, text: "Let us start with the budget." },
      {
        startMs: 4_000,
        endMs: 9_000,
        text: "The printer costs more than we planned.",
      },
      {
        startMs: 9_000,
        endMs: 15_000,
        text: "Grace will ask for a second offer until Friday.",
      },
      {
        startMs: 15_000,
        endMs: 19_000,
        text: "The workshop moves to March.",
      },
    ],
    extra: { tags: ["Budget", "Workshop"], summary: summaryOfCall },
  },
  {
    id: "3000-1",
    kind: "dictation",
    createdAtMs: noon(1),
    durationMs: 14_000,
    transcript: "Die Werkstatt braucht bis Montag eine Liste der Teile.",
    finalText: "Die Werkstatt braucht bis Montag eine Liste der Teile.",
    app: "Slack",
    outcome: "pasted",
    writing: "rules",
    words: 9,
    error: null,
    language: "de",
    extra: { dictated: true, tags: ["Workshop"] },
  },
  {
    id: "2000-1",
    kind: "recording",
    createdAtMs: noon(9),
    durationMs: 65_000,
    title: "Idées pour l’été",
    transcript: "Un été à la mer, puis une semaine à la montagne.",
    error: null,
    language: "fr",
    hasAudio: false,
  },
  {
    id: "1000-1",
    kind: "file",
    createdAtMs: noon(40),
    durationMs: 9 * MINUTE,
    title: "Interview about the printer",
    transcript:
      "We asked three workshops which printer they use. Two of them would buy the same one again.",
    error: null,
    language: "en",
    pinned: true,
  },
];

export const libraryNotes = (): MockNote[] => [
  {
    id: "note-1",
    text: "Shopping\nMilk, bread and paper for the printer",
    createdAtMs: noon(2),
    updatedAtMs: noon(2),
    tags: ["Printer"],
  },
  {
    id: "note-2",
    text: "Questions for Grace\nWhen does the workshop open?",
    createdAtMs: noon(3),
    updatedAtMs: noon(3),
  },
];

export const libraryTrash = (): MockTrashed[] => [
  {
    deletedAtMs: Date.now() - 2 * HOUR,
    capture: {
      id: "900-1",
      kind: "dictation",
      createdAtMs: noon(1) - 3 * HOUR,
      durationMs: 6_000,
      transcript: "Please move the meeting to Thursday.",
      finalText: "Please move the meeting to Thursday.",
      error: null,
      language: "en",
    },
  },
  {
    deletedAtMs: Date.now() - 4 * DAY,
    capture: {
      id: "800-1",
      kind: "call",
      createdAtMs: noon(12),
      durationMs: 41 * MINUTE,
      title: "Talk about the new office and where everybody will sit in it",
      transcript: "Shall we take the second floor?",
      error: null,
      language: "en",
    },
  },
  {
    deletedAtMs: Date.now() - 6.5 * DAY,
    note: {
      id: "note-9",
      text: "Old list\nPaint and brushes",
      createdAtMs: noon(30),
      updatedAtMs: noon(30),
    },
  },
];
