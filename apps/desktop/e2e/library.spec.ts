import { expect, test, type Page } from "@playwright/test";
import {
  installMockTauri,
  nativeCalls,
  type MockCapture,
} from "./support/mockTauri";
import { openRow, recordings } from "./support/library";
import { openPage } from "./support/navigate";

/** The recording that is open beside the list. */
const cards = (page: Page) => page.locator(".studio-library-card");
const DAY = 86_400_000;
const now = Date.now();

const capture = (
  id: string,
  change: Partial<MockCapture> = {},
): MockCapture => ({
  id,
  createdAtMs: now - 60_000,
  durationMs: 12_000,
  transcript: "hello there",
  error: null,
  language: "en",
  ...change,
});

const LIBRARY: MockCapture[] = [
  capture("1-1", {
    kind: "dictation",
    transcript: "the budget is late um",
    finalText: "The budget is late.",
    app: "Editor",
    outcome: "pasted",
    writing: "rules",
    byProgram: true,
    words: 4,
    pinned: true,
  }),
  capture("2-1", {
    kind: "recording",
    createdAtMs: now - DAY,
    durationMs: 65_000,
    transcript: "Un été à la mer",
    title: "Vacances",
    language: "fr",
  }),
  capture("3-1", {
    kind: "file",
    createdAtMs: now - 40 * DAY,
    transcript: null,
    error: "The recording was interrupted.",
  }),
];

test.describe("library", () => {
  test("recordings are found, filtered and put in order", async ({ page }) => {
    await installMockTauri(page, LIBRARY);
    await page.goto("/");
    await openPage(page, "library");
    await expect(recordings(page)).toHaveCount(3);
    await expect(
      page.getByRole("heading", { level: 2, name: "Today" }),
    ).toBeVisible();

    const search = page.getByLabel("Search saved recordings");
    await search.fill("ETE");
    await expect(recordings(page)).toHaveCount(1);
    await expect(page.locator(".studio-library-item mark")).toHaveText("été");
    await expect(cards(page).locator("mark")).toHaveText("été");
    // Only in what was said: that text is shown then.
    await search.fill("um");
    await expect(cards(page).locator("mark")).toHaveText("um");
    await search.fill("");

    const filter = (name: string) =>
      page
        .getByRole("group", { name: "Show" })
        .getByRole("button", { name: new RegExp(`^${name}`) });
    await filter("Favourites").click();
    await expect(recordings(page)).toHaveCount(1);
    await filter("Failed").click();
    await expect(recordings(page)).toContainText("Retry needed");
    await filter("All").click();
    await page.getByLabel("Sort by").selectOption("longest");
    await expect(recordings(page).first()).toContainText("Vacances");
  });

  test("both texts of a dictation are kept, also after another transcription", async ({
    page,
  }) => {
    await installMockTauri(page, LIBRARY);
    await page.goto("/");
    await openPage(page, "library");
    const card = cards(page).first();
    await expect(card).toContainText("The budget is late.");
    // This one was cleaned up by rules, and by a script after that.
    const byProgram = card.getByText("Changed by your own program");
    await expect(byProgram).toBeVisible();
    await card.getByRole("button", { name: "As said" }).click();
    await expect(byProgram).toHaveCount(0);
    await expect(card).toContainText("the budget is late um");

    await card.getByRole("button", { name: "Transcribe again" }).click();
    // The language of the recording comes first, and is known.
    await expect(card.getByLabel("Language")).toBeFocused();
    await expect(card.getByLabel("Language")).toHaveValue("en");
    await card.getByLabel("Language").selectOption("fr");
    await card.getByRole("button", { name: "Transcribe", exact: true }).click();
    await expect(card).toContainText("Transcribed again.");
    expect(await nativeCalls(page, "retry_local_capture")).toMatchObject([
      { args: { id: "1-1", language: "fr" } },
    ]);
    await expect(
      page.getByText("The text from before is under “Before”."),
    ).toBeVisible();
    // The new text is of Sonolect alone.
    await expect(byProgram).toHaveCount(0);
    // Once more, with the same text: the one from before is not lost.
    await card.getByRole("button", { name: "Transcribe again" }).click();
    await card.getByRole("button", { name: "Transcribe", exact: true }).click();
    await expect(page.getByText("The text is the same.")).toBeVisible();
    // As it was pasted, for that is what comes back.
    await card.getByRole("button", { name: "Before" }).click();
    const shown = card.locator(".studio-transcript-preview");
    await expect(shown).toHaveText("The budget is late.");
    await card.getByRole("button", { name: "Use this text again" }).click();
    await expect(shown).toHaveText("The budget is late.");
    await expect(byProgram).toBeVisible();
    await card.getByRole("button", { name: "As said" }).click();
    await expect(shown).toHaveText("the budget is late um");
  });

  test("a command for a terminal is still one when it is transcribed again", async ({
    page,
  }) => {
    await installMockTauri(
      page,
      [
        capture("1-1", {
          kind: "dictation",
          transcript: "Git status.",
          finalText: "git status",
          app: "Terminal",
          outcome: "pasted",
          writing: "rules",
          asCommand: true,
        }),
      ],
      { heardAgain: "Git status." },
    );
    await page.goto("/");
    await openPage(page, "library");
    const card = cards(page).first();
    await card.getByRole("button", { name: "Transcribe again" }).click();
    await card.getByRole("button", { name: "Transcribe", exact: true }).click();
    await expect(page.getByText("The text is the same.")).toBeVisible();
    await expect(card.locator(".studio-transcript-preview")).toHaveText(
      "git status",
    );
  });

  test("a text refined on the phone comes back after an edit", async ({
    page,
  }) => {
    await installMockTauri(page, [
      {
        ...LIBRARY[0]!,
        id: "9-1",
        kind: "recording",
        transcript: "um buy milk",
        finalText: undefined,
        refinedText: "Buy milk.",
      } as MockCapture,
    ]);
    await page.goto("/");
    await openPage(page, "library");
    const card = cards(page).first();
    const shown = card.locator(".studio-transcript-preview");
    await expect(shown).toHaveText("Buy milk.");
    await card.getByRole("button", { name: "Edit" }).click();
    await page.getByLabel("Transcript editor").fill("um buy oat milk");
    await page.getByRole("button", { name: "Save to library" }).click();
    await expect(
      page.getByText("The cleaned-up text is kept there under “Before”."),
    ).toBeVisible();

    await openPage(page, "library");
    await expect(shown).toHaveText("um buy oat milk");
    await card.getByRole("button", { name: "Before" }).click();
    await expect(shown).toHaveText("Buy milk.");
    await card.getByRole("button", { name: "Use this text again" }).click();
    await expect(shown).toHaveText("Buy milk.");
    await card.getByRole("button", { name: "Before" }).click();
    await expect(shown).toHaveText("um buy oat milk");
  });

  test("a recording gets a title and a star, and several are deleted at once", async ({
    page,
  }) => {
    await installMockTauri(page, LIBRARY);
    await page.goto("/");
    await openPage(page, "library");
    const card = cards(page).first();
    await card.getByRole("button", { name: "Add a title" }).click();
    await card.getByLabel("Title").fill("Money");
    await page.keyboard.press("Enter");
    await expect(card.getByRole("heading", { name: "Money" })).toBeVisible();
    await card.getByRole("button", { name: "Favourite" }).click();
    await expect(
      card.getByRole("button", { name: "Favourite" }),
    ).toHaveAttribute("aria-pressed", "false");

    await page.getByRole("checkbox").first().check();
    await page.getByRole("button", { name: "Select all 3" }).click();
    await page
      .getByRole("button", { name: "Export", exact: true })
      .first()
      .click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Markdown (.md)" }).click();
    expect((await download).suggestedFilename()).toBe("sonolect-recordings.md");
    await page.getByRole("button", { name: "Delete selected" }).click();
    await expect(recordings(page)).toHaveCount(0);
    await expect(
      page.getByText("3 recordings moved to the trash."),
    ).toBeVisible();
    // The numbers stay, the texts do not.
    await openPage(page, "insights");
    await expect(page.getByText("in 1 dictation")).toBeVisible();
    await expect(page.getByText("The budget is late.")).toHaveCount(0);
    await openPage(page, "library");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(recordings(page)).toHaveCount(3);
    // The keyboard always finds the way back, also one deletion later.
    const undo = page.getByRole("button", { name: "Undo" });
    for (const left of [2, 1]) {
      const last = await openRow(recordings(page).last());
      await last.getByRole("button", { name: "Delete", exact: true }).click();
      await expect(recordings(page)).toHaveCount(left);
      await expect(undo).toBeFocused();
    }
  });

  test("2,000 recordings open and are searched quickly", async ({ page }) => {
    const many = Array.from({ length: 2_000 }, (_, index) =>
      capture(`${index}-1`, {
        createdAtMs: now - index * 60_000,
        transcript: `Some words that somebody said. Number ${index}.`,
      }),
    );
    await installMockTauri(page, many);
    await page.goto("/");
    await openPage(page, "library");
    await expect(recordings(page).first()).toBeVisible();
    expect(await recordings(page).count()).toBeLessThan(200);
    await page.getByLabel("Search saved recordings").fill("number 1999.");
    await expect(recordings(page)).toHaveCount(1, { timeout: 1_000 });
    // The one that is open is far down afterwards, or in another order. The
    // first one is open then: not all the others are drawn down to it.
    await recordings(page).first().click();
    await page.getByLabel("Search saved recordings").fill("");
    await expect(recordings(page).first()).toContainText("Number 0.");
    expect(await recordings(page).count()).toBeLessThan(200);
    await page.getByLabel("Sort by").selectOption("oldest");
    await expect(recordings(page).first()).toContainText("Number 1999.");
    expect(await recordings(page).count()).toBeLessThan(200);
    await page.getByLabel("Sort by").selectOption("newest");
    // The next page opens at its top, however far down the library was.
    await page.setViewportSize({ width: 820, height: 700 });
    await expect(recordings(page).nth(20)).toBeAttached();
    await recordings(page).nth(20).scrollIntoViewIfNeeded();
    const main = page.locator(".studio-main");
    expect(await main.evaluate((one) => one.scrollTop)).toBeGreaterThan(0);
    await openPage(page, "insights");
    await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
  });
});

test.describe("insights", () => {
  test("shows figures that add up, and the same in a table", async ({
    page,
  }) => {
    await installMockTauri(page, LIBRARY);
    await page.goto("/");
    await openPage(page, "insights");
    await expect(page.getByText("in 1 dictation")).toBeVisible();
    await expect(page.getByText("Editor")).toBeVisible();
    await page.getByText("Show as a table").first().click();
    await expect(page.getByRole("table").first()).toBeVisible();
    await page.getByRole("button", { name: "7 days" }).click();
    await expect(page.getByText("in 1 dictation")).toBeVisible();
  });
});

test.describe("notes", () => {
  test("the text has the height of the window, and its buttons stay free", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    // Many notes: the list scrolls by itself, and does not push the text down.
    await installMockTauri(page, [], {
      notes: Array.from({ length: 30 }, (_, number) => ({
        id: `note-${number}`,
        text: `Note ${number}`,
        createdAtMs: 1_760_000_000_000 + number,
        updatedAtMs: 1_760_000_000_000 + number,
      })),
    });
    await page.goto("/");
    await openPage(page, "notes");
    await page.getByRole("button", { name: "New note" }).click();
    const text = page.getByLabel("Text of the note");
    const main = page.locator(".studio-main");
    const scrolls = () =>
      main.evaluate((one) => one.scrollHeight - one.clientHeight);
    expect((await text.boundingBox())!.height).toBeGreaterThan(500);
    expect(await scrolls()).toBeLessThanOrEqual(0);
    await page.keyboard.type(Array(80).fill("One more line.").join("\n"));
    expect(await scrolls()).toBeLessThanOrEqual(0);
    // The bar of a recording floats above the end of the page.
    await page.evaluate(() => {
      const dock = document.createElement("div");
      dock.className = "studio-recording-dock";
      dock.textContent = "Your words are ready";
      document.querySelector(".studio-shell")!.append(dock);
    });
    const dock = (await page.locator(".studio-recording-dock").boundingBox())!;
    const last = (await page
      .getByText("Saved as you type, on this computer only.")
      .boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual(dock.y);
  });

  test("a note is saved as it is written, deleted and brought back", async ({
    page,
  }) => {
    await installMockTauri(page);
    await page.goto("/");
    await openPage(page, "notes");
    await expect(page.getByText("No notes yet.")).toBeVisible();
    await page.getByRole("button", { name: "New note" }).click();
    const text = page.getByLabel("Text of the note");
    await expect(text).toBeFocused();
    await page.keyboard.type("Shopping\nMilk");
    await expect
      .poll(async () => (await nativeCalls(page, "save_note")).at(-1)?.args)
      .toMatchObject({ note: { text: "Shopping\nMilk" } });
    // Kept when the page is left and opened again.
    await openPage(page, "library");
    await openPage(page, "notes");
    await expect(text).toHaveValue("Shopping\nMilk");
    // The next words go on from the end.
    expect(
      await text.evaluate((area: HTMLTextAreaElement) => area.selectionStart),
    ).toBe("Shopping\nMilk".length);
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("“Shopping” is deleted.")).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(text).toHaveValue("Shopping\nMilk");
  });

  test("a dictation goes where the cursor is, and Ctrl+Z takes it out", async ({
    page,
  }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await openPage(page, "notes");
    await page.getByRole("button", { name: "New note" }).click();
    const text = page.getByLabel("Text of the note");
    await page.keyboard.type("Before after");
    for (let step = 0; step < 6; step += 1)
      await page.keyboard.press("ArrowLeft");
    await page.getByRole("button", { name: "Dictate", exact: true }).click();
    // The mock hears something once a second of sound has come in.
    await expect
      .poll(async () => (await nativeCalls(page, "capture_append")).length)
      .toBeGreaterThan(2);
    await page.waitForTimeout(1_000);
    await page
      .getByRole("button", { name: "Stop", exact: true })
      .last()
      .click();
    await expect(text).toHaveValue(/^Before part .+ after$/, {
      timeout: 10_000,
    });
    // Nothing was pasted into the app the user was in before.
    expect(await nativeCalls(page, "insert_text_into_active_app")).toEqual([]);
    await expect
      .poll(() => nativeCalls(page, "save_dictation_result"))
      .toMatchObject([
        { args: { result: { app: "Sonolect", outcome: "pasted" } } },
      ]);
    await page.keyboard.press("Control+z");
    await expect(text).toHaveValue("Before after");
  });
});
