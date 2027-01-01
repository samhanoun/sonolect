import { expect, type Page } from "@playwright/test";
import type { Note } from "../../src/scratchpad";
import { NotesDesk } from "../../src/testing/notesDesk";
import {
  EMIT_HOOK,
  emitNativeEvent,
  installMockTauri,
  NOTES_HOOK,
} from "./mockTauri";
import { openPage } from "./navigate";

type Options = NonNullable<Parameters<typeof installMockTauri>[2]>;

/** The smallest the window can be, and as large as it opens. */
export const SMALLEST = { width: 320, height: 300 };
export const USUAL = { width: 420, height: 520 };

export type Notes = {
  /** The small window. */
  small: Page;
  /** The notes as the native side has them. */
  desk: NotesDesk;
  /** What the small window asked the native side for. */
  asked: string[];
  /** Whether it stays on top is forgotten, as by "Delete all my data". */
  forgetPin: () => void;
  /** The user goes to the small window, or to another app. */
  goTo: (where: "small" | "away") => Promise<void>;
};

/**
 * Opens the small window for notes beside the Studio. Both have the same
 * notes, and what one says reaches the other, as on the native side.
 */
export async function openNotes(
  studio: Page,
  {
    notes = [],
    versions = [],
    options = {},
    settings = {},
    saved = {},
    size = USUAL,
    opens = true,
  }: {
    notes?: Note[];
    versions?: { atMs: number; text: string }[];
    options?: Options;
    settings?: Record<string, unknown>;
    saved?: Record<string, string>;
    size?: { width: number; height: number };
    opens?: boolean;
  } = {},
): Promise<Notes> {
  const desk = new NotesDesk(notes);
  const small = await studio.context().newPage();
  await small.setViewportSize(size);
  const asked: string[] = [];
  let pinned = false;
  let isInFront = false;
  /** Whose command is being answered. */
  let writes = "";
  const pages = { main: studio, notes: small };
  for (const [name, page] of Object.entries(pages)) {
    await installMockTauri(page, [], options);
    desk.join(name, (news) => {
      // The one that did it knows it from the answer.
      if (writes === name) return;
      void emitNativeEvent(page, "sonolect://notes/changed", news).catch(
        () => undefined,
      );
    });
    await page.exposeFunction(
      NOTES_HOOK,
      (command: string, args: Record<string, unknown>) => {
        if (name === "notes") asked.push(command);
        switch (command) {
          case "note_versions":
            return versions;
          case "notes_window_pin":
            return (pinned = (args["on"] as boolean | null) ?? pinned);
          case "notes_window_in_front":
            return isInFront;
          default:
            if (command.startsWith("notes_window_")) return null;
            writes = name;
            try {
              return desk.answer(command, args);
            } finally {
              writes = "";
            }
        }
      },
    );
    await page.exposeFunction(
      EMIT_HOOK,
      async (event: string, payload: unknown) => {
        if (event.startsWith("sonolect://notes-window/"))
          await emitNativeEvent(
            name === "main" ? small : studio,
            event,
            payload,
          );
      },
    );
    await page.addInitScript(
      ({ settings, saved, isMain }) => {
        // The user is in the small window, or in another app.
        if (isMain) document.hasFocus = () => false;
        localStorage.setItem("sonolect.dictation.v1", settings);
        for (const [key, value] of Object.entries(saved))
          localStorage.setItem(`sonolect.${key}`, value);
      },
      {
        settings: JSON.stringify(settings),
        saved,
        isMain: name === "main",
      },
    );
  }
  const goTo = async (where: "small" | "away") => {
    isInFront = where === "small";
    await emitNativeEvent(studio, "sonolect://notes-window/focus", isInFront);
  };
  await studio.goto("/");
  await expect(studio.locator(".studio-shell")).toBeVisible();
  if (opens) {
    await small.goto("/notes.html?window=notes");
    await expect(small.locator(".studio-note")).toBeVisible();
    await goTo("small");
  }
  const forgetPin = () => void (pinned = false);
  return { small, desk, asked, goTo, forgetPin };
}

const written: Note[] = [
  {
    id: "plan",
    text: "# Plan\n\nFor **Friday**, with Ada:\n\n- [ ] Order the printer\n- [x] Book the green room\n- [ ] Read https://example.com/agenda\n\n1. Welcome\n2. A question that is long enough for a second line in a small window\n\n> As said before.",
    createdAtMs: 1_764_000_000_000,
    updatedAtMs: 1_764_600_000_000,
    tags: ["Work", "Travel"],
  },
  {
    id: "tea",
    text: "Tea\nGreen or black, from the printer's room",
    createdAtMs: 1_764_000_000_000,
    updatedAtMs: 1_764_500_000_000,
    tags: ["Home"],
  },
  {
    id: "harbour",
    text: "Harbour\nThe boat leaves at nine.",
    createdAtMs: 1_764_000_000_000,
    updatedAtMs: 1_764_400_000_000,
  },
];

/**
 * Everything the notes can show, in the small window and in the page, one
 * state after the other. `at` is where it is to be seen.
 */
export async function* notesStates(
  studio: Page,
  saved: Record<string, string>,
  size: { width: number; height: number } = USUAL,
): AsyncGenerator<{ state: string; at: Page }> {
  const versions = [5, 4, 3, 2, 1].map((hour) => ({
    atMs: 1_764_500_000_000 + hour * 3_600_000,
    text: `# Plan\n\nFor Friday. ${"More words. ".repeat(hour)}`,
  }));
  const { small } = await openNotes(studio, {
    notes: written,
    versions,
    saved: { openNote: "plan", ...saved },
    size,
  });
  const head = small.locator("header button");
  const foot = small.locator("footer button");
  const tool = (page: Page, position: number) =>
    page.locator(".studio-note-tools button").nth(position);
  const [PREVIEW, VERSIONS] = [4, 5];
  const state = (state: string, at = small) => ({ state, at });

  yield state("the text");
  await tool(small, PREVIEW).click();
  await small.getByRole("checkbox").nth(1).focus();
  yield state("the preview");
  await tool(small, VERSIONS).click();
  await expect(small.locator(".studio-note-version")).toBeVisible();
  yield state("earlier versions");
  await small.keyboard.press("Escape");
  const kept = versions.splice(0);
  await tool(small, VERSIONS).click();
  await expect(small.locator(".studio-note-versions > p")).toBeVisible();
  yield state("no earlier version");
  await head.first().click();
  yield state("the list");
  const search = small.locator("input[type=search]");
  await search.fill("printer");
  await expect(small.locator("mark").first()).toBeVisible();
  yield state("what was found");
  await search.fill("nothing like it");
  await expect(small.locator(".studio-note-none")).toBeVisible();
  yield state("nothing found");
  await search.fill("");
  await small.locator(".studio-notes-tags button").first().click();
  yield state("the notes with a tag");
  await small.keyboard.press("Escape");
  await small.locator(".studio-notes-own-tags button").last().click();
  await expect(small.locator(".studio-tag-field")).toBeVisible();
  yield state("the tags of a note");
  await small.locator(".studio-tag-field form button").last().click();
  await head.nth(2).click();
  await expect(head.nth(2)).toHaveAttribute("aria-pressed", "true");
  await foot.first().click();
  await expect(studio.locator(".studio-recording-dock")).toContainText("0:0");
  yield state("somebody is heard");
  await foot.first().click();
  // Words that come after the note is gone would be a note of their own.
  await expect(small.locator("textarea")).toHaveValue(/Part 1\./);
  await foot.last().click();
  await expect(small.locator(".studio-notes-said")).toBeVisible();
  yield state("a note that was deleted");
  await head.nth(1).click();
  yield state("a new note");
  // The answer to what was saved before can come after it, and says that all
  // is well: then it is said again.
  await expect(async () => {
    await emitNativeEvent(
      small,
      "sonolect://notes/problem",
      "This note is too long to save.",
    );
    await expect(small.locator(".studio-notes-said")).toBeVisible({
      timeout: 500,
    });
  }).toPass({ timeout: 10_000 });
  yield state("a note that was not saved");

  versions.push(...kept);
  await openPage(studio, "notes");
  await expect(studio.locator(".studio-note-list li")).not.toHaveCount(0);
  yield state("the page", studio);
  await tool(studio, PREVIEW).click();
  yield state("the preview in the page", studio);
  await tool(studio, VERSIONS).click();
  await expect(studio.locator(".studio-note-version")).toBeVisible();
  yield state("earlier versions in the page", studio);
  await tool(studio, VERSIONS).click();
  await studio.locator("input[type=search]").fill("printer");
  yield state("what was found in the page", studio);
}
