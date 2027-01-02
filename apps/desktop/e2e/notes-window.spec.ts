import { expect, test, type Page } from "@playwright/test";
import type { Note } from "../src/scratchpad";
import {
  emitNativeEvent,
  nativeCalls,
  pressShortcut,
} from "./support/mockTauri";
import { openPage, openSettings } from "./support/navigate";
import { openNotes, SMALLEST, USUAL } from "./support/notes";

const note = (id: string, text: string, tags?: string[]): Note => ({
  id,
  text,
  createdAtMs: 1,
  updatedAtMs: 1_700_000_000_000,
  ...(tags ? { tags } : {}),
});
const SHOPPING = note("shopping", "Shopping\nMilk");
const GRACE = note("grace", "Questions for Grace\nWhen does it come?");

const text = (page: Page) => page.getByLabel("Text of the note");
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const count = async (page: Page, command: string) =>
  (await nativeCalls(page, command)).length;
const selection = (page: Page) =>
  text(page).evaluate((area: HTMLTextAreaElement) => [
    area.selectionStart,
    area.selectionEnd,
  ]);

/** Somebody speaks long enough to be heard. */
async function speak(studio: Page, before = 0) {
  await expect(studio.locator(".studio-recording-dock")).toContainText("0:0");
  await expect
    .poll(async () => (await count(studio, "capture_append")) - before)
    .toBeGreaterThan(2);
  // Shorter ones are taken for a slip.
  await studio.waitForTimeout(700);
}
/** Starts a dictation from the tray, as the shortcut does. */
async function startDictation(studio: Page) {
  const before = await count(studio, "capture_append");
  await emitNativeEvent(studio, "sonolect://tray/action", "start");
  await speak(studio, before);
}
const stopDictation = (studio: Page) =>
  emitNativeEvent(studio, "sonolect://tray/action", "stop");

test.describe("The window for notes", () => {
  test("opens on the note that was open last, ready to type", async ({
    page,
  }) => {
    const { small, desk, asked } = await openNotes(page, {
      notes: [SHOPPING, GRACE],
      saved: { openNote: "grace" },
    });
    await expect(text(small)).toBeFocused();
    await expect(text(small)).toHaveValue(GRACE.text);
    await small.keyboard.type(" Soon?");
    await expect.poll(() => desk.text("grace")).toBe(`${GRACE.text} Soon?`);

    // One press makes a new note, and only what is written in it is one.
    await small.keyboard.press("Control+n");
    await expect(text(small)).toHaveValue("");
    await expect(text(small)).toBeFocused();
    await expect(small.getByRole("heading")).toHaveText("Notes");
    expect(desk.notes.size).toBe(2);
    await small.keyboard.type("Idea");
    await expect.poll(() => desk.notes.size).toBe(3);
    await expect(small.getByRole("heading")).toHaveText("Idea");

    // Esc closes the preview, wherever the keyboard is in the window.
    const preview = small.getByRole("region", { name: "Preview" });
    for (const from of [preview, button(small, "Copy")]) {
      await button(small, "Preview").click();
      await expect(preview).toBeFocused();
      await from.focus();
      await small.keyboard.press("Escape");
      await expect(preview).toHaveCount(0);
      await expect(text(small)).toBeFocused();
    }
    expect(asked).not.toContain("notes_window_hide");

    // The next one puts the window away; it comes back on the same note, with
    // the keyboard.
    await button(small, "Preview").click();
    await button(small, "Close").click();
    await expect.poll(() => asked).toContain("notes_window_hide");
    await emitNativeEvent(small, "sonolect://notes-window/opened", true);
    await expect(text(small)).toBeFocused();
    await expect(text(small)).toHaveValue("Idea");
  });

  test("starts with a note to write in when there is none", async ({
    page,
  }) => {
    const { small, desk } = await openNotes(page);
    await expect(text(small)).toBeFocused();
    await small.keyboard.type("First");
    await expect
      .poll(() => [...desk.notes.values()].map((kept) => kept.note.text))
      .toEqual(["First"]);
    await openPage(page, "notes");
    await expect(text(page)).toHaveValue("First");
  });

  test("shows at once what is written in the page, and the other way round", async ({
    page,
  }) => {
    const { small, desk } = await openNotes(page, {
      notes: [SHOPPING, GRACE],
      saved: { openNote: "shopping" },
    });
    await openPage(page, "notes");
    await expect(text(page)).toHaveValue(SHOPPING.text);
    // Both in the same note: each goes on where the cursor is.
    await text(small).press("Control+Home");
    await text(page).press("Control+End");
    await text(page).pressSequentially(" and bread");
    await expect(text(small)).toHaveValue("Shopping\nMilk and bread");
    expect(await selection(small)).toEqual([0, 0]);
    await text(small).pressSequentially("Big ");
    await expect(text(page)).toHaveValue("Big Shopping\nMilk and bread");
    const both = text(page).pressSequentially(", tea, coffee and sugar");
    await text(small).pressSequentially("and long ");
    await both;
    const all = "Big and long Shopping\nMilk and bread, tea, coffee and sugar";
    await expect(text(page)).toHaveValue(all);
    await expect(text(small)).toHaveValue(all);
    expect(desk.text("shopping")).toBe(all);
  });

  test("Ctrl+Z still brings back what was there, after the other window wrote", async ({
    page,
  }) => {
    const before = "Call Ada at four about the printer";
    const { small, desk } = await openNotes(page, {
      notes: [note("a", before)],
    });
    await openPage(page, "notes");
    for (const [here, there] of [
      [page, small],
      [small, page],
    ] as const) {
      await expect(text(here)).toHaveValue(before);
      await text(here).press("Control+a");
      await here.keyboard.type("k");
      await expect(text(there)).toHaveValue("k");
      await text(there).press("Control+End");
      await there.keyboard.type(" tea");
      await expect(text(here)).toHaveValue("k tea");
      // What the other window wrote is taken back first, and then the rest.
      await text(here).focus();
      const steps: string[] = [];
      while (steps.length < 8 && steps.at(-1) !== before) {
        await here.keyboard.press("Control+z");
        steps.push(await text(here).inputValue());
      }
      expect(steps).toContain(before);
      await expect.poll(() => desk.text("a")).toBe(before);
      await expect(text(there)).toHaveValue(before);
      for (const _ of steps) await here.keyboard.press("Control+y");
      await expect(text(here)).toHaveValue("k tea");
      for (const _ of steps) await here.keyboard.press("Control+z");
      await expect(text(there)).toHaveValue(before);
    }
  });

  test("what the other window writes leaves the keyboard where it is", async ({
    page,
  }) => {
    const long = Array.from({ length: 60 }, (_, line) => `Line ${line}`);
    const { small, desk } = await openNotes(page, {
      notes: [note("a", long.join("\n")), GRACE],
      saved: { openNote: "a" },
    });
    const kept = () => desk.notes.get("a")!;
    const addThere = (more: string) =>
      desk.answer("save_note", {
        note: { ...kept().note, text: kept().note.text + more },
        base: kept().rev,
        seen: 0,
      });
    await small.keyboard.type("!");
    await text(small).press("Control+Home");
    const scrolled = () => text(small).evaluate((area) => area.scrollTop);
    await expect.poll(scrolled).toBeLessThan(50);
    const top = await scrolled();
    addThere("\nMore");
    await expect(text(small)).toHaveValue(/!\nMore$/);
    expect(await selection(small)).toEqual([0, 0]);
    expect(await scrolled()).toBe(top);
    // In the search as well.
    await small.keyboard.press("Control+f");
    const search = small.getByLabel("Search your notes");
    await small.keyboard.type("li");
    addThere("\nAnd more");
    await expect(small.locator("textarea")).toHaveValue(/And more$/);
    await expect(search).toBeFocused();
    await small.keyboard.type("ne");
    await expect(search).toHaveValue("line");
  });

  test("a note without a text is not listed, and can be deleted", async ({
    page,
  }) => {
    const { small, desk } = await openNotes(page, {
      notes: [SHOPPING, GRACE],
      saved: { openNote: "shopping" },
    });
    const listed = small.getByRole("listitem");
    const empty = async () => {
      await text(small).press("Control+a");
      await small.keyboard.press("Delete");
      await expect.poll(() => desk.text("shopping")).toBe("");
    };
    await empty();
    // It is there as long as it is open.
    await small.keyboard.press("Control+f");
    await expect(listed).toHaveText([/^Empty note/, /^Questions for Grace/]);
    await listed.nth(1).click();
    await expect(text(small)).toHaveValue(GRACE.text);
    await button(small, "Your notes").click();
    await expect(listed).toHaveText([/^Questions for Grace/]);
    await small.keyboard.press("Escape");

    desk.answer("save_note", {
      note: SHOPPING,
      base: desk.notes.get("shopping")!.rev,
      seen: 0,
    });
    await small.keyboard.press("Control+f");
    await listed.filter({ hasText: "Shopping" }).click();
    await empty();
    await button(small, "Delete").click();
    await expect.poll(() => desk.notes.has("shopping")).toBe(false);
    await expect(text(small)).toHaveValue(GRACE.text);
    // There is nothing to delete of one that was never written in.
    await small.keyboard.press("Control+n");
    await expect(button(small, "Delete")).toBeDisabled();
  });

  test("a note deleted in one window is away in the other, and comes back", async ({
    page,
  }) => {
    const { small, desk } = await openNotes(page, {
      notes: [SHOPPING, GRACE],
      saved: { openNote: "shopping" },
    });
    await openPage(page, "notes");
    await expect(text(page)).toHaveValue(SHOPPING.text);
    await button(small, "Delete").click();
    await expect(small.getByText("“Shopping” is deleted.")).toBeVisible();
    await expect(text(page)).toHaveValue(GRACE.text);
    await expect(text(small)).toHaveValue(GRACE.text);
    await button(small, "Undo").click();
    await expect(text(small)).toHaveValue(SHOPPING.text);
    await expect(
      page.getByRole("listitem").filter({ hasText: "Milk" }),
    ).toBeVisible();
    expect(desk.text("shopping")).toBe(SHOPPING.text);
  });

  test("nothing is left in it once everything is deleted", async ({ page }) => {
    const { small, desk } = await openNotes(page, { notes: [SHOPPING] });
    desk.empty();
    await expect(text(small)).toHaveValue("");
    await small.keyboard.type("New");
    await expect
      .poll(() => [...desk.notes.values()].map((kept) => kept.note.text))
      .toEqual(["New"]);
  });
});

test.describe("Dictating into the window for notes", () => {
  test("goes to its cursor, and Ctrl+Z takes it out", async ({ page }) => {
    const { small, desk } = await openNotes(page, {
      notes: [note("a", "Before after")],
    });
    for (let step = 0; step < 6; step += 1)
      await small.keyboard.press("ArrowLeft");
    await startDictation(page);
    await expect(button(small, "Stop")).toBeVisible();
    await stopDictation(page);
    await expect(text(small)).toHaveValue(/^Before part .+ after$/, {
      timeout: 10_000,
    });
    await expect.poll(() => desk.text("a")).toMatch(/^Before part .+ after$/);
    expect(await count(page, "insert_text_into_active_app")).toBe(0);
    await expect
      .poll(() => nativeCalls(page, "save_dictation_result"))
      .toMatchObject([
        { args: { result: { app: "Sonolect", outcome: "pasted" } } },
      ]);
    await small.keyboard.press("Control+z");
    await expect(text(small)).toHaveValue("Before after");
  });

  test("from its button, also while the list is open", async ({ page }) => {
    const { small } = await openNotes(page, { notes: [SHOPPING, GRACE] });
    await button(small, "Dictate").click();
    await expect(button(small, "Stop")).toBeVisible();
    await small.keyboard.press("Control+f");
    await speak(page);
    await button(small, "Stop").click();
    await expect(text(small)).toHaveValue(/Milk part/, { timeout: 10_000 });
    await expect(text(small)).toBeFocused();
  });

  test("goes where it began", async ({ page }) => {
    const { small, goTo } = await openNotes(page, { notes: [SHOPPING, GRACE] });
    // In another app, and the user opens the window meanwhile.
    await goTo("away");
    await startDictation(page);
    await goTo("small");
    await stopDictation(page);
    await expect.poll(() => count(page, "insert_text_into_active_app")).toBe(1);
    await expect(text(small)).toHaveValue(SHOPPING.text);

    // In a note, and the user goes to another one, and then to another app.
    await startDictation(page);
    await small.keyboard.press("Control+f");
    await small.keyboard.type("grace");
    await small.keyboard.press("Enter");
    await expect(text(small)).toHaveValue(GRACE.text);
    await goTo("away");
    await stopDictation(page);
    await small.keyboard.press("Control+f");
    await small.getByLabel("Search your notes").fill("");
    await expect(
      small.getByRole("listitem").filter({ hasText: /Milk Part|Milk part/ }),
    ).toBeVisible({ timeout: 10_000 });
    expect(await count(page, "insert_text_into_active_app")).toBe(1);
  });

  test("is not lost when the window is gone, or the note", async ({ page }) => {
    const { small, desk } = await openNotes(page, { notes: [SHOPPING] });
    await startDictation(page);
    desk.answer("delete_note", { id: "shopping" });
    await stopDictation(page);
    await expect
      .poll(() => [...desk.notes.values()].map((kept) => kept.note.text), {
        timeout: 10_000,
      })
      // A slow computer records long enough for more than one part.
      .toEqual([expect.stringMatching(/^part 1\.( Part \d\.)*$/)]);
    await expect(text(small)).toHaveValue(/^part 1\./);
    await startDictation(page);
    await small.close();
    await stopDictation(page);
    await expect
      .poll(() => [...desk.notes.values()].map((kept) => kept.note.text), {
        timeout: 15_000,
      })
      .toEqual([expect.stringMatching(/^part 1\. \S.*[^ ]$/)]);
    expect(await count(page, "insert_text_into_active_app")).toBe(0);
  });

  test("a selection in it is not read, as in the page Notes", async ({
    page,
  }) => {
    const { goTo } = await openNotes(page, {
      notes: [SHOPPING],
      options: {
        textModels: [{ id: "ada-3b" }],
        selection: "A long letter.",
        textAnswer: "A letter.",
      },
      settings: { textModel: "ada-3b" },
      saved: {
        shortcuts: JSON.stringify({
          toggle: "CommandOrControl+Shift+D",
          pushToTalk: "CommandOrControl+Shift+Space",
          cancel: "Escape",
          commandPalette: "CommandOrControl+K",
          transforms: { polish: "CommandOrControl+Alt+F9" },
        }),
      },
    });
    const reads = () => count(page, "read_selection");
    await pressShortcut(page, "transform", "Pressed", false);
    await pressShortcut(page, "transform", "Released", false);
    await page.waitForTimeout(300);
    expect(await reads()).toBe(0);
    // In another app, the same key does it.
    await goTo("away");
    await pressShortcut(page, "transform", "Pressed", false);
    await pressShortcut(page, "transform", "Released", false);
    await expect.poll(reads).toBeGreaterThan(0);
  });

  test("still finds the window when the main one was loaded again", async ({
    page,
  }) => {
    const { small } = await openNotes(page, { notes: [SHOPPING] });
    await text(small).press("Control+Home");
    await page.reload();
    await expect(page.locator(".studio-shell")).toBeVisible();
    // Nobody speaks in the moment before it has found that window.
    await expect
      .poll(async () =>
        (await nativeCalls(page, "plugin:event|emit_to")).some(
          ({ args }) => args?.["event"] === "sonolect://notes-window/state",
        ),
      )
      .toBe(true);
    await startDictation(page);
    await stopDictation(page);
    await expect(text(small)).toHaveValue(/^Part .+Shopping\nMilk$/, {
      timeout: 10_000,
    });
  });
});

test.describe("Writing a note", () => {
  test("Enter goes on with a list and leaves it, and Ctrl+Z takes it back", async ({
    page,
  }) => {
    const { small, desk } = await openNotes(page, {
      notes: [note("a", "- [x] Milk")],
    });
    await small.keyboard.press("Enter");
    await expect(text(small)).toHaveValue("- [x] Milk\n- [ ] ");
    await small.keyboard.type("Tea");
    await small.keyboard.press("Enter");
    await small.keyboard.press("Enter");
    await expect(text(small)).toHaveValue("- [x] Milk\n- [ ] Tea\n");
    await small.keyboard.press("Control+z");
    await expect(text(small)).toHaveValue("- [x] Milk\n- [ ] Tea\n- [ ] ");
    await small.keyboard.press("Control+z");
    await expect(text(small)).toHaveValue("- [x] Milk\n- [ ] Tea");
    await expect.poll(() => desk.text("a")).toBe("- [x] Milk\n- [ ] Tea");
  });

  test("headings, bold and lists with a press", async ({ page }) => {
    const { small } = await openNotes(page, { notes: [note("a", "Plan")] });
    await button(small, "Heading").click();
    await expect(text(small)).toHaveValue("# Plan");
    await expect(text(small)).toBeFocused();
    await small.keyboard.press("Enter");
    await small.keyboard.type("For Friday");
    await small.keyboard.press("ArrowLeft");
    await small.keyboard.press("Control+b");
    await expect(text(small)).toHaveValue("# Plan\nFor **Friday**");
    await button(small, "Checklist").click();
    await expect(text(small)).toHaveValue("# Plan\n- [ ] For **Friday**");
    await button(small, "List").click();
    await expect(text(small)).toHaveValue("# Plan\n- For **Friday**");
    for (const before of [
      "# Plan\n- [ ] For **Friday**",
      "# Plan\nFor **Friday**",
      "# Plan\nFor Friday",
    ]) {
      await small.keyboard.press("Control+z");
      await expect(text(small)).toHaveValue(before);
    }
  });

  test("a box is ticked in the preview, and Ctrl+Z empties it", async ({
    page,
  }) => {
    const before = "# Shopping\n- [ ] Milk\n- [ ] Tea";
    const { small, desk } = await openNotes(page, {
      notes: [note("a", before)],
    });
    await button(small, "Preview").click();
    const preview = small.getByRole("region", { name: "Preview" });
    await expect(preview).toBeFocused();
    await expect(
      preview.getByRole("heading", { name: "Shopping", level: 2 }),
    ).toBeVisible();
    await preview.getByRole("checkbox", { name: "Tea" }).check();
    const after = "# Shopping\n- [ ] Milk\n- [x] Tea";
    await expect.poll(() => desk.text("a")).toBe(after);
    // By the keyboard as well: the focus stays on the box.
    await small.keyboard.press("Space");
    await expect.poll(() => desk.text("a")).toBe(before);
    await small.keyboard.press("Control+z");
    await expect(preview.getByRole("checkbox", { name: "Tea" })).toBeChecked();
    await small.keyboard.press("Control+z");
    await expect(
      preview.getByRole("checkbox", { name: "Tea" }),
    ).not.toBeChecked();
    // The same row of steps goes on in the text.
    await button(small, "Preview").click();
    await expect(text(small)).toBeFocused();
    await small.keyboard.press("Control+y");
    await expect(text(small)).toHaveValue(after);
  });

  test("the preview loads nothing, and a link opens only with a click", async ({
    page,
  }) => {
    const { small } = await openNotes(page, {
      notes: [
        note(
          "a",
          '![cat](https://example.com/cat.png) <img src="https://example.com/dog.png" onerror="alert(1)">\n[Tea](https://example.com/tea) and [bad](javascript:alert(1))',
        ),
      ],
    });
    const outside: string[] = [];
    small.on("request", (request) => {
      if (!request.url().startsWith("http://127.0.0.1"))
        outside.push(request.url());
    });
    await button(small, "Preview").click();
    const preview = small.getByRole("region", { name: "Preview" });
    await expect(preview).toContainText('<img src="');
    await expect(preview.locator("img, script, iframe")).toHaveCount(0);
    const link = preview.getByRole("link", { name: "Tea" });
    // A sign before it that turns the line round stops at its edge.
    await expect(link).toHaveCSS("unicode-bidi", "isolate");
    await expect(link).toHaveCSS("text-decoration-line", "underline");
    await expect(link).toHaveAttribute(
      "title",
      "Opens https://example.com/tea in your browser",
    );
    await expect(preview.getByRole("link", { name: "bad" })).toHaveCount(0);
    expect(await nativeCalls(small, "open_link")).toEqual([]);
    await link.click();
    await expect
      .poll(() => nativeCalls(small, "open_link"))
      .toMatchObject([{ args: { url: "https://example.com/tea" } }]);
    expect(small.url()).toContain("/notes.html");
    expect(outside).toEqual([]);
  });

  test("a link is seen as one in the page too", async ({ page }) => {
    await openNotes(page, {
      notes: [note("a", "[Tea](https://example.com/tea)")],
    });
    await openPage(page, "notes");
    await button(page, "Preview").click();
    const link = page.getByRole("link", { name: "Tea" });
    await expect(link).toHaveCSS("text-decoration-line", "underline");
  });

  test("a note with the line ends of Windows keeps its cursor", async ({
    page,
  }) => {
    const { small, desk } = await openNotes(page, {
      notes: [note("a", "a\r\nb\r\nc d")],
    });
    await expect(text(small)).toHaveValue("a\nb\nc d");
    await small.keyboard.press("ArrowLeft");
    await small.keyboard.press("ArrowLeft");
    expect(await selection(small)).toEqual([5, 5]);
    // The page is drawn again meanwhile.
    await emitNativeEvent(small, "sonolect://notes-window/opened", false);
    await button(small, "Your notes").click();
    await small.keyboard.press("Escape");
    expect(await selection(small)).toEqual([5, 5]);
    await small.keyboard.type("!");
    await expect.poll(() => desk.text("a")).toBe("a\nb\nc! d");
  });

  test("words being put together are not disturbed by the other window", async ({
    page,
  }) => {
    const { small, desk } = await openNotes(page, {
      notes: [note("a", "Tea")],
    });
    const keyboard = await small.context().newCDPSession(small);
    await keyboard.send("Input.imeSetComposition", {
      text: "にほ",
      selectionStart: 2,
      selectionEnd: 2,
    });
    const kept = desk.notes.get("a")!;
    desk.answer("save_note", {
      note: { ...kept.note, text: `Green ${kept.note.text}` },
      base: kept.rev,
      seen: 0,
    });
    await small.waitForTimeout(200);
    await expect(text(small)).toHaveValue("Teaにほ");
    await keyboard.send("Input.insertText", { text: "日本" });
    await expect(text(small)).toHaveValue("Green Tea日本");
    await expect.poll(() => desk.text("a")).toBe("Green Tea日本");
  });
});

test.describe("Finding a note", () => {
  const NOTES = [
    note("long", "A long day\nWe spoke about the printer and much else.", [
      "Work",
    ]),
    note("printer", "Printer\nIt is on order.", ["Work"]),
    note("tea", "Tea\nGreen or black", ["Home"]),
  ];

  test("in the window: by its words, with the keyboard alone", async ({
    page,
  }) => {
    const { small, asked } = await openNotes(page, { notes: NOTES });
    await small.keyboard.press("Control+f");
    const search = small.getByLabel("Search your notes");
    await expect(search).toBeFocused();
    await small.keyboard.type("printer");
    // The one that is named so comes first.
    await expect(small.getByRole("listitem")).toHaveText([
      /^Printer/,
      /^A long day/,
    ]);
    await expect(small.locator("mark").first()).toHaveText("Printer");
    await small.keyboard.press("ArrowDown");
    await small.keyboard.press("ArrowDown");
    await small.keyboard.press("Enter");
    await expect(text(small)).toHaveValue(NOTES[0]!.text);
    await expect(text(small)).toBeFocused();
    // Esc: the search, the list, and only then the window.
    await small.keyboard.press("Control+f");
    await small.keyboard.type("nothing like it");
    await expect(small.getByText("No matching notes")).toBeVisible();
    await small.keyboard.press("Escape");
    await expect(search).toHaveValue("");
    await small.keyboard.press("Escape");
    await expect(text(small)).toBeFocused();
    expect(asked).not.toContain("notes_window_hide");
    await small.keyboard.press("Escape");
    await expect.poll(() => asked).toContain("notes_window_hide");
  });

  test("in the page, together with a tag", async ({ page }) => {
    await openNotes(page, { notes: NOTES });
    await openPage(page, "notes");
    const list = page.getByRole("navigation", { name: "Your notes" });
    await list.getByLabel("Search your notes").fill("printer");
    await expect(list.getByRole("listitem")).toHaveText([
      /^Printer/,
      /^A long day/,
    ]);
    await list.getByRole("button", { name: "Home", exact: true }).click();
    await expect(list.getByText("No matching notes")).toBeVisible();
    await list.getByRole("button", { name: "Work", exact: true }).click();
    await expect(list.getByRole("listitem")).toHaveCount(2);
    // The note that is open is one of those in the list, the best of them.
    await list.getByRole("button", { name: "Work", exact: true }).click();
    await list.getByLabel("Search your notes").fill("");
    await list.getByRole("listitem").filter({ hasText: "Green" }).click();
    await expect(text(page)).toHaveValue(NOTES[2]!.text);
    await list.getByLabel("Search your notes").fill("order");
    await list.getByRole("button", { name: "Work", exact: true }).click();
    await expect(text(page)).toHaveValue(NOTES[1]!.text);
  });
});

test.describe("Earlier versions of a note", () => {
  const versions = [
    { atMs: 1_700_000_000_000, text: "Shopping\nMilk, tea" },
    { atMs: 1_690_000_000_000, text: "Shopping" },
  ];

  for (const where of ["window", "page"] as const)
    test(`are put back in the ${where}, and that can be taken back`, async ({
      page,
    }) => {
      const { small, desk } = await openNotes(page, {
        notes: [SHOPPING],
        versions,
      });
      const at = where === "window" ? small : page;
      if (where === "page") await openPage(page, "notes");
      const saves: unknown[] = [];
      const answer = desk.answer.bind(desk);
      desk.answer = (command, args) => {
        if (command === "save_note") saves.push(args);
        return answer(command, args);
      };
      await button(at, "Earlier versions").click();
      const panel = at.getByRole("group", { name: "Earlier versions" });
      await expect(panel.getByRole("listitem")).toHaveCount(2);
      await expect(panel).toContainText("Milk, tea");
      await panel.getByRole("listitem").nth(1).getByRole("button").click();
      await expect(panel).not.toContainText("tea");
      await panel.getByRole("button", { name: "Put back" }).click();
      await expect(text(at)).toHaveValue("Shopping");
      await expect(at.getByText("Ctrl+Z takes that back")).toBeVisible();
      // What was there before is kept as a version, too.
      await expect
        .poll(() => saves)
        .toMatchObject([{ step: true, note: { text: "Shopping" } }]);
      await at.keyboard.press("Control+z");
      await expect(text(at)).toHaveValue(SHOPPING.text);
      await expect.poll(() => desk.text("shopping")).toBe(SHOPPING.text);
    });

  test("say why there are none", async ({ page }) => {
    const { small } = await openNotes(page, {
      notes: [SHOPPING],
      settings: { keepDictations: "nothing" },
    });
    await button(small, "Earlier versions").click();
    await expect(
      small.getByText("No earlier versions are kept while"),
    ).toBeVisible();
    await small.keyboard.press("Escape");
    await expect(text(small)).toBeFocused();
  });
});

test.describe("Around the window for notes", () => {
  test("it opens from the palette, the page, the tray and by its shortcut", async ({
    page,
  }) => {
    await openNotes(page, {
      opens: false,
      saved: {
        shortcuts: JSON.stringify({
          toggle: "CommandOrControl+Shift+D",
          pushToTalk: "CommandOrControl+Shift+Space",
          cancel: "Escape",
          commandPalette: "CommandOrControl+K",
          notesWindow: "Alt+Shift+N",
        }),
      },
    });
    // The shortcut also puts it away.
    await pressShortcut(page, "notesWindow", "Pressed", false);
    await pressShortcut(page, "notesWindow", "Released", false);
    await expect.poll(() => count(page, "notes_window_toggle")).toBe(1);
    const shown = () => count(page, "notes_window_show");
    await emitNativeEvent(page, "sonolect://tray/action", "notes");
    await expect.poll(shown).toBe(1);
    await page
      .getByRole("button", { name: /^Search/ })
      .first()
      .click();
    await page.locator(".studio-command input").fill("notes window");
    await expect(page.locator(".studio-command")).toContainText("Alt ⇧ N");
    await page.keyboard.press("Enter");
    await expect.poll(shown).toBe(2);
    await openPage(page, "notes");
    await button(page, "Open small window").click();
    await expect.poll(shown).toBe(3);
  });

  test("it is a small page of its own, that is there at once", async ({
    page,
  }) => {
    const loaded: string[] = [];
    page.context().on("request", (request) => loaded.push(request.url()));
    const { small } = await openNotes(page, {
      notes: [SHOPPING],
      opens: false,
    });
    loaded.length = 0;
    await small.goto("/notes.html?window=notes");
    await expect(text(small)).toBeFocused();
    // Nothing of the Studio is loaded with it, and nothing of a book.
    expect(loaded).toContainEqual(expect.stringContaining("NotesWindow.tsx"));
    for (const heavy of ["appStore", "StudioShell", "/reader/", "pdfjs"])
      expect(loaded.filter((url) => url.includes(heavy))).toEqual([]);
  });

  test("it stays on top when it is told to", async ({ page }) => {
    const { small, forgetPin } = await openNotes(page, { notes: [SHOPPING] });
    const pin = button(small, "Keep on top");
    await expect(pin).toHaveAttribute("aria-pressed", "false");
    await pin.click();
    await expect(pin).toHaveAttribute("aria-pressed", "true");
    await small.reload();
    await expect(pin).toHaveAttribute("aria-pressed", "true");
    // "Delete all my data" forgets it while the window is away.
    forgetPin();
    await emitNativeEvent(small, "sonolect://notes-window/opened", true);
    await expect(pin).toHaveAttribute("aria-pressed", "false");
  });

  test("a tag that is being written does not go to another note", async ({
    page,
  }) => {
    const { small, desk } = await openNotes(page, { notes: [SHOPPING] });
    await button(small, "Add a tag").click();
    const field = small.locator(".studio-tag-field input");
    await field.fill("Home");
    await small.keyboard.press("Control+n");
    await expect(text(small)).toHaveValue("");
    await expect(field).toHaveCount(0);
    expect(desk.notes.get("shopping")!.note.tags).toBeUndefined();
  });

  test("what stays said leaves the tags where they are", async ({ page }) => {
    const { small } = await openNotes(page, {
      notes: [SHOPPING, note("b", "Tea", ["Home"])],
      saved: { openNote: "shopping" },
      size: SMALLEST,
    });
    await button(small, "Delete").click();
    await expect(small.getByText("“Shopping” is deleted.")).toBeVisible();
    await expect(text(small)).toHaveValue("Tea");
    await expect(button(small, "Change tags")).toBeInViewport({ ratio: 1 });
    await expect(button(small, "Copy")).toBeInViewport({ ratio: 1 });
    const { height } = (await text(small).boundingBox())!;
    expect(height).toBeGreaterThan(60);
    // A notice needs the room only for a moment.
    await button(small, "Copy").click();
    await expect(button(small, "Change tags")).toBeHidden();
  });

  test("it follows the language and the look of Sonolect", async ({ page }) => {
    const { small } = await openNotes(page, {
      notes: [SHOPPING],
      saved: { locale: "de", theme: "light", textSize: "125" },
    });
    const root = small.locator("html");
    await expect(button(small, "Diktieren")).toBeVisible();
    await expect(root).toHaveAttribute("data-theme", "light");
    await expect(root).toHaveAttribute("data-text-size", "125");
    // Also what is changed while it is open.
    await openSettings(page, "language");
    await page.getByLabel("Sprache der Oberfläche").selectOption("en");
    await expect(button(small, "Dictate")).toBeVisible();
    await expect(root).toHaveAttribute("lang", "en");
    await openSettings(page, "look");
    const look = page.getByRole("region", { name: "Appearance" });
    await look.getByRole("radio", { name: "Dark" }).check({ force: true });
    await expect(root).toHaveAttribute("data-theme", "dark");
    await look.getByRole("radio", { name: "100%" }).check({ force: true });
    await expect(root).toHaveAttribute("data-text-size", "100");
    // The system goes from day to night by itself.
    await page.emulateMedia({ colorScheme: "light" });
    await look.getByRole("radio", { name: "System" }).check({ force: true });
    await expect(root).toHaveAttribute("data-theme", "light");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(root).toHaveAttribute("data-theme", "dark");
  });

  for (const textSize of ["100", "110", "125", "150"])
    test(`it is not higher or wider than it can be at ${textSize} %`, async ({
      page,
    }) => {
      const { small } = await openNotes(page, {
        notes: [SHOPPING],
        saved: { textSize },
      });
      for (const size of [SMALLEST, USUAL, { width: 577, height: 811 }]) {
        await small.setViewportSize(size);
        // Or there are bars to scroll the whole window.
        expect(
          await small.evaluate(() => {
            const { scrollWidth, scrollHeight } = document.documentElement;
            return [
              scrollWidth <= window.innerWidth,
              scrollHeight <= window.innerHeight,
            ];
          }),
        ).toEqual([true, true]);
      }
    });

  test("everything in it is reached with the Tab key, and has a name", async ({
    page,
  }) => {
    const { small } = await openNotes(page, {
      notes: [note("a", "- [ ] Milk", ["Home"]), GRACE],
    });
    const seen = new Set<string>();
    for (let step = 0; step < 25; step += 1) {
      await small.keyboard.press("Tab");
      seen.add(
        await small.evaluate(() => {
          const at = document.activeElement as HTMLElement;
          return at.getAttribute("aria-label") ?? at.textContent ?? "";
        }),
      );
    }
    for (const name of [
      "Your notes",
      "New note",
      "Keep on top",
      "Close",
      "Heading",
      "Bold",
      "List",
      "Checklist",
      "Preview",
      "Earlier versions",
      "Text of the note",
      "Change tags",
      "Dictate",
      "Copy",
      "Delete",
    ])
      expect([...seen], name).toContain(name);
    expect(
      await small
        .getByRole("button")
        .evaluateAll((all) =>
          all.filter(
            (one) =>
              !one.getAttribute("aria-label") && !one.textContent?.trim(),
          ),
        ),
    ).toEqual([]);
  });
});
