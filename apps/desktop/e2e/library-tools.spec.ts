import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import {
  libraryNotes,
  libraryRecordings,
  libraryTrash,
  noon,
  openRow,
} from "./support/library";
import {
  EMIT_HOOK,
  installMockTauri,
  nativeCalls,
  releaseNative,
  type MockCapture,
} from "./support/mockTauri";
import { openPage, openSettings, pageButton } from "./support/navigate";
import { watchPlayback } from "./support/playback";
import { textMark } from "../src/savedSummary";

const rows = (page: Page) => page.locator("[data-row]");
const shownIds = (page: Page) =>
  rows(page).evaluateAll((all) =>
    all.map((row) => (row as HTMLElement).dataset.row),
  );
const row = (page: Page, id: string) => page.locator(`[data-row="${id}"]`);
const search = (page: Page) => page.getByLabel("Search saved recordings");
const args = async (page: Page, command: string) =>
  (await nativeCalls(page, command)).map((call) => call.args);
const box = (page: Page, id: string) =>
  row(page, id).getByRole("checkbox").first();
const selection = (page: Page) => page.locator(".studio-library-selection");

/** The one at this place of `twenty`, counted from one. */
const at = (place: number) => `${100 - place}-1`;
const twenty = (): MockCapture[] =>
  Array.from({ length: 20 }, (_, index) => ({
    id: at(index + 1),
    kind: "recording",
    createdAtMs: noon() - index * 60_000,
    durationMs: 9_000,
    transcript: `This is number ${index + 1}.`,
    error: null,
    language: "en",
  }));
/** The places of those that are selected. */
const selectedPlaces = (page: Page) =>
  page
    .locator('[data-row][aria-selected="true"]')
    .evaluateAll((all) =>
      all.map((one) => 100 - parseInt((one as HTMLElement).dataset.row!)),
    );

type Options = NonNullable<Parameters<typeof installMockTauri>[2]>;

/** The library, with a text model unless `saved` says otherwise. */
async function open(
  page: Page,
  options: Options = {},
  {
    recordings = libraryRecordings(),
    saved = {},
  }: { recordings?: MockCapture[]; saved?: Record<string, unknown> } = {},
) {
  await installMockTauri(page, recordings, {
    textModels: [{ id: "llama3.2" }],
    notes: libraryNotes(),
    ...options,
  });
  await page.addInitScript(
    (saved) => {
      for (const [name, value] of Object.entries(saved))
        localStorage.setItem(
          `sonolect.${name}`,
          typeof value === "string" ? value : JSON.stringify(value),
        );
    },
    { "dictation.v1": { textModel: "llama3.2" }, ...saved },
  );
  await page.goto("/");
  await openPage(page, "library");
  await expect(page.locator(".studio-shell")).toBeVisible();
}

test.describe("tags and filters", () => {
  test("a recording gets a tag of the user's own, or one that exists", async ({
    page,
  }) => {
    await open(page);
    const card = await openRow(row(page, "2000-1"));
    await card.getByRole("button", { name: "Tags", exact: true }).click();
    const field = card.getByLabel("New tag");
    await expect(field).toBeFocused();
    // Those of the notes are offered as well.
    const offered = card.getByRole("list", { name: "Tags you have" });
    await expect(offered.getByRole("button")).toHaveText([
      "Budget",
      "Printer",
      "Workshop",
    ]);
    await field.fill("wor");
    await expect(offered.getByRole("button")).toHaveText(["Workshop"]);
    await offered.getByRole("button").click();
    await field.fill("#Summer 2027");
    await field.press("Enter");
    // Written in another way, it is still the one that exists.
    await field.fill("budget");
    await field.press("Enter");
    await expect(
      card.getByRole("button", { name: /^Remove the tag/ }),
    ).toHaveText(["Workshop", "Summer 2027", "Budget"]);
    await card
      .getByRole("button", { name: "Remove the tag “Workshop”" })
      .click();
    await field.press("Escape");
    await expect(card).toBeFocused();
    await expect(
      card.getByRole("list", { name: "Tags" }).getByRole("button"),
    ).toHaveText(["#Summer 2027", "#Budget"]);
    expect(await args(page, "change_tags")).toMatchObject([
      { recordings: ["2000-1"], add: ["Workshop"], remove: [] },
      { add: ["Summer 2027"] },
      { add: ["Budget"] },
      { add: [], remove: ["Workshop"] },
    ]);
  });

  test("every filter narrows the others, and each can be taken away", async ({
    page,
  }) => {
    await open(page);
    const chips = page.getByRole("group", { name: "Active filters" });
    await expect(chips).toHaveCount(0);
    // A tag on a card shows everything that has it.
    await row(page, "5000-1").getByRole("button", { name: "Budget" }).click();
    await expect.poll(() => shownIds(page)).toEqual(["5000-1", "4000-1"]);

    const button = page.getByRole("button", { name: /^Filters/ });
    await button.click();
    const panel = page.getByRole("group", { name: "Filters", exact: true });
    await panel.getByLabel("Language").selectOption("en");
    await panel.getByLabel("App").selectOption("Outlook");
    await panel.getByLabel("Time").selectOption("today");
    await expect.poll(() => shownIds(page)).toEqual(["5000-1"]);
    await expect(button).toHaveText("Filters4");
    await search(page).fill("printer");
    await expect.poll(() => shownIds(page)).toEqual(["5000-1"]);
    await expect(chips.getByRole("button")).toHaveText([
      "#Budget",
      "Outlook",
      "English",
      "Today",
      "Clear all",
    ]);

    await chips
      .getByRole("button", { name: "Remove the filter “Outlook”" })
      .click();
    await expect.poll(() => shownIds(page)).toEqual(["5000-1", "4000-1"]);
    await chips.getByRole("button", { name: /Budget/ }).click();
    await chips.getByRole("button", { name: /Today/ }).click();
    // The interview is older, but the word is in its title.
    await expect.poll(async () => (await shownIds(page)).length).toBe(3);
    await search(page).fill("");
    await panel.getByLabel("Time").selectOption("days");
    const day = (ago: number) => {
      const at = new Date(noon(ago));
      const two = (value: number) => String(value).padStart(2, "0");
      return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
    };
    await panel.getByLabel("Language").selectOption("");
    await panel.getByLabel("First day").fill(day(9));
    await panel.getByLabel("Last day").fill(day(1));
    await expect.poll(() => shownIds(page)).toEqual(["3000-1", "2000-1"]);
    // Escape closes the filters. They stay in use, and to be seen.
    await panel.getByLabel("Last day").press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(button).toBeFocused();
    await expect(chips.getByRole("button")).toHaveCount(1);
    await chips.getByRole("button").click();
    await expect(rows(page)).toHaveCount(5);
    await expect(chips).toHaveCount(0);
  });

  test("nothing found under the filters says so, and shows everything again", async ({
    page,
  }) => {
    await open(page);
    await row(page, "5000-1").getByRole("button", { name: "Printer" }).click();
    await search(page).fill("workshop");
    await expect(rows(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Show everything" }).click();
    await expect(rows(page)).toHaveCount(5);
    await expect(search(page)).toHaveValue("");
  });

  test("a tag is renamed, joined with another and removed everywhere", async ({
    page,
  }) => {
    await open(page);
    page.on("dialog", (dialog) => void dialog.accept());
    // From the palette, by a word somebody else would use for it. It finds a
    // folder of notes as well.
    await page.keyboard.press("Control+k");
    await page.locator(".studio-command input").fill("folder");
    await page
      .locator(".studio-command")
      .getByText("Manage tags", { exact: true })
      .click();
    const panel = page.getByRole("group", { name: "Manage tags" });
    await expect(panel).toBeVisible();
    // The note counts too.
    await expect(panel.locator("li", { hasText: "Printer" })).toContainText(
      "2 times",
    );
    await panel.getByRole("button", { name: "Rename “Printer”" }).click();
    const name = panel.getByLabel("New name for “Printer”");
    await expect(name).toBeFocused();
    await name.fill("Machines");
    await name.press("Enter");
    await expect(page.getByRole("status").first()).toBeAttached();
    await expect(
      page.getByText("The tag is called “Machines” now, in 2 places."),
    ).toBeVisible();

    await panel.getByRole("button", { name: "Rename “Machines”" }).click();
    await panel.getByLabel("New name for “Machines”").fill("budget");
    await expect(
      panel.getByText("“Budget” exists already. Both become one."),
    ).toBeVisible();
    await panel.getByRole("button", { name: "Join" }).click();
    await expect(panel.locator("li")).toHaveCount(2);
    await panel
      .getByRole("button", { name: "Remove “Workshop” everywhere" })
      .click();
    await expect(panel.locator("li")).toHaveCount(1);
    await expect(row(page, "3000-1").locator(".studio-tag-pills")).toHaveCount(
      0,
    );
    expect(await args(page, "rename_tag")).toEqual([
      { tag: "Printer", to: "Machines" },
      { tag: "Machines", to: "Budget" },
      { tag: "Workshop", to: null },
    ]);
    // The note has the new name as well.
    await panel.getByRole("button", { name: "Done" }).click();
    await openPage(page, "notes");
    await expect(page.locator(".studio-page")).toContainText("Budget");
  });

  test("two active tags that become one stand there once", async ({ page }) => {
    await open(page);
    const card = await openRow(row(page, "4000-1"));
    await card.getByRole("button", { name: "Budget" }).click();
    await card.getByRole("button", { name: "Workshop" }).click();
    const chips = page.getByRole("group", { name: "Active filters" });
    await expect(chips.getByRole("button")).toHaveText([
      "#Budget",
      "#Workshop",
      "Clear all",
    ]);
    await page.getByRole("button", { name: /^Filters/ }).click();
    await page.getByRole("button", { name: "Manage tags" }).click();
    const panel = page.getByRole("group", { name: "Manage tags" });
    await panel.getByRole("button", { name: "Rename “Workshop”" }).click();
    await panel.getByLabel("New name for “Workshop”").fill("Budget");
    await panel.getByRole("button", { name: "Join" }).click();
    await expect(chips.getByRole("button")).toHaveText(["#Budget"]);
    await expect
      .poll(() => shownIds(page))
      .toEqual(["5000-1", "4000-1", "3000-1"]);
  });

  test("a filter that is taken away gives the focus to the next one", async ({
    page,
  }) => {
    await open(page);
    const card = await openRow(row(page, "4000-1"));
    const chips = page.getByRole("group", { name: "Active filters" });
    const chip = (name: string) =>
      chips.getByRole("button", { name: `Remove the filter “${name}”` });
    const button = page.getByRole("button", { name: /^Filters/ });
    await card.getByRole("button", { name: "Budget" }).click();
    await card.getByRole("button", { name: "Workshop" }).click();
    await chip("#Budget").focus();
    await page.keyboard.press("Enter");
    await expect(chip("#Workshop")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(chips).toHaveCount(0);
    await expect(button).toBeFocused();

    await card.getByRole("button", { name: "Budget" }).click();
    await card.getByRole("button", { name: "Workshop" }).click();
    await chips.getByRole("button", { name: "Clear all" }).focus();
    await page.keyboard.press("Enter");
    await expect(chips).toHaveCount(0);
    await expect(button).toBeFocused();
  });

  test("a tag is found as it is written", async ({ page }) => {
    await open(page);
    await search(page).fill("#budget");
    await expect.poll(() => shownIds(page)).toEqual(["5000-1", "4000-1"]);
    // The word is in the text of this one, and it has no such tag.
    await search(page).fill("printer");
    await expect.poll(() => shownIds(page)).toContain("4000-1");
    await search(page).fill("#printer");
    await expect.poll(() => shownIds(page)).toEqual(["5000-1"]);
  });

  test("a tag that does not fit on a recording is told", async ({ page }) => {
    const [first, ...others] = libraryRecordings();
    const full = Array.from({ length: 20 }, (_, index) => `Tag ${index + 1}`);
    await open(
      page,
      {},
      {
        recordings: [
          { ...first!, extra: { dictated: true, tags: full } },
          ...others,
        ],
      },
    );
    for (const id of ["5000-1", "4000-1"]) await box(page, id).check();
    const tools = selection(page);
    await tools.getByRole("button", { name: "Tags", exact: true }).click();
    const field = tools.getByLabel("New tag");
    await field.fill("Invoice");
    await field.press("Enter");
    // Where the user looks: the top of the page can be far away.
    await expect(
      tools.getByText(
        "“Invoice” did not fit on 1 recording: it has 20 tags already.",
      ),
    ).toBeVisible();
    await expect(row(page, "4000-1")).toContainText("#Invoice");
  });

  test("a note has tags, and the list shows only those with one", async ({
    page,
  }) => {
    await open(page);
    await openPage(page, "notes");
    const list = page.getByRole("navigation", { name: "Your notes" });
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await list.getByRole("button", { name: /Questions for Grace/ }).click();
    await page.getByRole("button", { name: "Add a tag" }).click();
    await page.getByLabel("New tag").fill("Workshop");
    await page.getByLabel("New tag").press("Enter");
    await expect
      .poll(async () => (await args(page, "save_note")).at(-1))
      .toMatchObject({ note: { id: "note-2", tags: ["Workshop"] } });
    await page
      .getByRole("group", { name: "Tags" })
      .getByRole("button", { name: "Printer" })
      .click();
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await expect(list).toContainText("Shopping");
  });
});

test.describe("the trash", () => {
  test("what is deleted can be restored, or goes for good", async ({
    page,
  }) => {
    await open(page, { trash: libraryTrash() });
    const asked: string[] = [];
    page.on("dialog", (dialog) => {
      asked.push(dialog.message());
      void dialog.accept();
    });
    await page.getByRole("button", { name: "Trash" }).click();
    const list = page.getByRole("list", { name: "Trash" });
    await expect(page.getByText("stays here for 7 days")).toBeVisible();
    // Without sync there are no other devices to speak of.
    await expect(page.getByText(/other devices/)).toHaveCount(0);
    await expect(list.getByRole("listitem")).toHaveCount(3);
    await expect(list.getByRole("listitem").last()).toContainText(
      "goes in 1 day",
    );
    await list
      .getByRole("button", { name: "Restore: Talk about the new office" })
      .click();
    await expect(page.getByText("It is back in your library.")).toBeVisible();
    // Whoever works without a mouse goes on with the next line.
    await expect(
      list.getByRole("button", { name: /Restore: Old list/ }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByText("It is back among your notes.")).toBeVisible();
    expect(asked).toEqual([]);

    await list.getByRole("button", { name: /Delete now/ }).click();
    await expect(
      page.getByText("The trash is empty", { exact: true }),
    ).toBeVisible();
    expect(asked).toEqual(["Delete this for good? This cannot be undone."]);
    expect(await args(page, "delete_from_trash")).toEqual([
      { recordings: ["900-1"], notes: [] },
    ]);
    await page.getByRole("button", { name: "Back to the library" }).click();
    await expect(row(page, "800-1")).toBeVisible();
    await openPage(page, "notes");
    await expect(page.locator(".studio-page")).toContainText("Old list");
  });

  test("a deletion is there once it cannot be undone any more", async ({
    page,
  }) => {
    await page.clock.install({ time: new Date(noon()) });
    await open(page);
    const gone = await openRow(row(page, "3000-1"));
    await gone.getByRole("button", { name: "Delete" }).click();
    await expect(
      page.getByText("1 recording moved to the trash."),
    ).toBeVisible();
    // The ten seconds are as they were: undone, nothing was ever deleted.
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(rows(page)).toHaveCount(5);
    expect(await nativeCalls(page, "delete_local_captures")).toHaveLength(0);

    await openRow(gone);
    await gone.getByRole("button", { name: "Delete" }).click();
    await page.clock.runFor(11_000);
    await expect
      .poll(async () => (await args(page, "delete_local_captures"))[0])
      .toMatchObject({ ids: ["3000-1"] });
    await page.getByRole("button", { name: "Trash" }).click();
    await expect(page.getByRole("list", { name: "Trash" })).toContainText(
      "Die Werkstatt braucht bis Montag",
    );
  });

  test("what was deleted a moment ago is there, and goes with the rest", async ({
    page,
  }) => {
    await open(page, { trash: libraryTrash() });
    const gone = await openRow(row(page, "3000-1"));
    await gone.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("button", { name: "Undo" })).toBeFocused();
    await page.getByRole("button", { name: "Trash" }).click();
    const list = page.getByRole("list", { name: "Trash" });
    await expect(list).toContainText("Die Werkstatt braucht bis Montag");
    await expect(
      page.getByRole("button", { name: "Back to the library" }),
    ).toBeFocused();
    // It is brought back from here now.
    await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
    page.once("dialog", (dialog) => {
      expect(dialog.message()).toContain("Delete 4 items for good?");
      void dialog.accept();
    });
    await page.getByRole("button", { name: "Empty the trash" }).click();
    await expect(page.getByText("The trash is empty now.")).toBeVisible();
    await expect(list).toHaveCount(0);
    expect(await args(page, "delete_local_captures")).toMatchObject([
      { ids: ["3000-1"] },
    ]);
  });

  test("the way back from another page is not taken over by “Undo”", async ({
    page,
  }) => {
    await open(page);
    const gone = await openRow(row(page, "3000-1"));
    await gone.getByRole("button", { name: "Delete" }).click();
    await openPage(page, "notes");
    await pageButton(page, "library").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
    await expect(pageButton(page, "library")).toBeFocused();
  });

  test("it is emptied after a question", async ({ page }) => {
    await open(page, { trash: libraryTrash() });
    await page.keyboard.press("Control+k");
    await page.locator(".studio-command input").fill("restore");
    await page.keyboard.press("Enter");
    const empty = page.getByRole("button", { name: "Empty the trash" });
    page.once("dialog", (dialog) => void dialog.dismiss());
    await empty.click();
    expect(await nativeCalls(page, "empty_trash")).toHaveLength(0);
    page.once("dialog", (dialog) => {
      expect(dialog.message()).toContain("Delete 3 items for good?");
      void dialog.accept();
    });
    await empty.click();
    await expect(page.getByText("The trash is empty now.")).toBeVisible();
    await expect(empty).toHaveCount(0);
  });
});

test.describe("keys in the list", () => {
  test("go through it, open, copy, select and delete", async ({ page }) => {
    await open(page);
    const grid = page.getByRole("grid");
    await expect(grid).toHaveAttribute("aria-multiselectable", "true");
    await search(page).focus();
    await page.keyboard.press("ArrowDown");
    // What is read out: what it is, when it was and how it begins.
    await expect(
      page.getByRole("row", {
        name: /^Dictation, .*Can you send me the budget/,
      }),
    ).toBeFocused();
    await expect(row(page, "5000-1")).toHaveAttribute("tabindex", "0");
    await expect(row(page, "4000-1")).toHaveAttribute("tabindex", "-1");
    await page.keyboard.press("ArrowDown");
    await expect(row(page, "4000-1")).toBeFocused();
    await page.keyboard.press("Control+c");
    await expect
      .poll(async () => (await args(page, "copy_text")).at(-1))
      .toMatchObject({ text: expect.stringContaining("Let us start") });

    await page.keyboard.press("Space");
    await expect(row(page, "4000-1")).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("Shift+ArrowDown");
    // The number is read out: this line is there before there is one.
    const spoken = page.locator(".studio-library-spoken[role=status]");
    await expect(spoken).toHaveText("3 selected");
    await page.keyboard.press("Shift+ArrowUp");
    await expect(spoken).toHaveText("2 selected");
    await page.keyboard.press("Control+a");
    await expect(spoken).toHaveText("5 selected");
    await page.keyboard.press("Escape");
    await expect(spoken).toHaveText("");

    await page.keyboard.press("Home");
    await page.keyboard.press("Delete");
    await expect(row(page, "5000-1")).toHaveCount(0);
    // The next one has the focus, so that the keys go on.
    await expect(row(page, "4000-1")).toBeFocused();
    await page.keyboard.press("Control+z");
    await expect(rows(page)).toHaveCount(5);
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await expect(search(page)).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Transcript editor")).toHaveValue(
      /Let us start with the budget/,
    );
  });

  test("do nothing of the kind while somebody types", async ({ page }) => {
    await open(page);
    await search(page).fill("print friday");
    await page.keyboard.press("Home");
    await page.keyboard.press("Delete");
    await page.keyboard.press("Space");
    await page.keyboard.press("Control+a");
    await expect(search(page)).toHaveValue(" rint friday");
    await expect(page.locator(".studio-library-selection")).toHaveCount(0);
    await search(page).fill("");
    // Nor in the title of a recording, nor on one of its buttons.
    const card = await openRow(row(page, "4000-1"));
    await card.getByRole("button", { name: "Rename" }).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Space");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await expect(card.getByLabel("Title")).toHaveValue("Weekly plannin");
    await expect(card).toHaveAttribute("aria-selected", "false");
    await page.keyboard.press("Escape");
    await card.getByRole("button", { name: "Copy", exact: true }).focus();
    await page.keyboard.press("Delete");
    await expect(rows(page)).toHaveCount(5);
  });

  test("a click with Shift selects all in between", async ({ page }) => {
    await open(page);
    const box = (id: string) => row(page, id).getByRole("checkbox").first();
    await box("4000-1").check();
    await box("2000-1").click({ modifiers: ["Shift"] });
    await expect(page.locator(".studio-library-selection strong")).toHaveText(
      "3 selected",
    );
    await expect(box("3000-1")).toBeChecked();
    await expect(box("5000-1")).not.toBeChecked();
  });

  test("Shift begins at the one that is open when a search took the last one away", async ({
    page,
  }) => {
    await open(page, {}, { recordings: twenty() });
    await openRow(row(page, at(2)));
    await search(page).fill("number 1");
    await expect(row(page, at(2))).toHaveCount(0);
    await expect(rows(page).first()).toHaveAttribute("aria-current", "true");
    const boxes = rows(page).locator(".studio-library-item > input");
    await boxes.nth(3).click({ modifiers: ["Shift"] });
    await expect(selection(page)).toContainText("4 selected");
  });

  test("Shift and an arrow begin where the focus is", async ({ page }) => {
    await open(page, {}, { recordings: twenty() });
    const text = row(page, at(10)).locator(".studio-library-item p");
    await text.click();
    await expect(row(page, at(10))).toBeFocused();
    await page.keyboard.press("Shift+ArrowUp");
    await expect.poll(() => selectedPlaces(page)).toEqual([9, 10]);
    await page.keyboard.press("Escape");
    await text.click();
    await page.keyboard.press("Shift+ArrowDown");
    await expect.poll(() => selectedPlaces(page)).toEqual([10, 11]);
    await page.keyboard.press("Delete");
    await expect(
      page.getByText("2 recordings moved to the trash."),
    ).toBeVisible();
    await expect(rows(page)).toHaveCount(18);
  });

  test("a key that is held deletes one recording", async ({ page }) => {
    await open(page, {}, { recordings: twenty() });
    await row(page, at(3)).focus();
    // As the keyboard sends it: the second and third are repeated.
    for (let time = 0; time < 3; time += 1) await page.keyboard.down("Delete");
    await page.keyboard.up("Delete");
    await expect(rows(page)).toHaveCount(19);
    await expect(row(page, at(4))).toBeFocused();
    await page.keyboard.press("Delete");
    await expect(rows(page)).toHaveCount(18);
  });

  test("what was selected before does not come back with Shift", async ({
    page,
  }) => {
    await open(page, {}, { recordings: twenty() });
    const range = { modifiers: ["Shift" as const] };
    await box(page, at(2)).check();
    await box(page, at(5)).check();
    await box(page, at(8)).click(range);
    await expect.poll(() => selectedPlaces(page)).toEqual([2, 5, 6, 7, 8]);
    await selection(page)
      .getByRole("button", { name: "Clear selection" })
      .click();
    await expect(selection(page)).toHaveCount(0);
    await box(page, at(12)).click(range);
    await expect.poll(() => selectedPlaces(page)).toEqual([8, 9, 10, 11, 12]);
  });

  test("the bar of the selection leaves the focus in the list", async ({
    page,
  }) => {
    await open(page);
    for (const [name, field] of [
      ["Tags", "New tag"],
      ["Transcribe again", "Language"],
    ] as const) {
      await row(page, "5000-1").focus();
      await page.keyboard.press("Space");
      await selection(page).getByRole("button", { name, exact: true }).click();
      await expect(selection(page).getByLabel(field)).toBeVisible();
      await row(page, "4000-1").focus();
      // One more, and one less, with the form open.
      for (let time = 0; time < 2; time += 1) {
        await page.keyboard.press("Space");
        await expect(row(page, "4000-1")).toBeFocused();
      }
      await expect(selection(page).getByLabel(field)).toBeVisible();
      // With nothing selected it is over: the next one begins without it.
      await page.keyboard.press("Escape");
      await expect(selection(page)).toHaveCount(0);
      await page.keyboard.press("Space");
      await expect(selection(page)).toBeVisible();
      await expect(selection(page).getByLabel(field)).toHaveCount(0);
      await expect(row(page, "4000-1")).toBeFocused();
      await page.keyboard.press("Escape");
    }
  });

  test("what is closed gives the focus back", async ({ page }) => {
    await open(page);
    await row(page, "4000-1").focus();
    await page.keyboard.press("Space");
    const tools = selection(page);
    for (const [name, field] of [
      ["Tags", "New tag"],
      ["Transcribe again", "Language"],
    ] as const) {
      const button = tools.getByRole("button", { name, exact: true });
      await button.focus();
      await page.keyboard.press("Enter");
      await expect(tools.getByLabel(field)).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(tools.getByLabel(field)).toHaveCount(0);
      await expect(button).toBeFocused();
    }
    await tools.getByRole("button", { name: "Clear selection" }).focus();
    await page.keyboard.press("Enter");
    await expect(tools).toHaveCount(0);
    await expect(row(page, "4000-1")).toBeFocused();
  });

  test("lead from the search to the best match", async ({ page }) => {
    await open(page);
    await search(page).focus();
    for (let time = 0; time < 3; time += 1)
      await page.keyboard.press("ArrowDown");
    await expect(row(page, "3000-1")).toBeFocused();
    await search(page).fill("workshop");
    await expect.poll(() => shownIds(page)).toHaveLength(3);
    const [best] = await shownIds(page);
    expect(best).not.toBe("3000-1");
    await page.keyboard.press("ArrowDown");
    await expect(row(page, best!)).toBeFocused();
  });

  for (const width of [820, 900])
    test(`the bar of the selection never covers the row with the focus, at ${width} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 700 });
      await open(page, {}, { recordings: twenty() });
      await row(page, at(12)).focus();
      await page.keyboard.press("Space");
      const tools = selection(page);
      const isFree = async (place: number) => {
        await expect(row(page, at(place))).toBeFocused();
        await expect
          .poll(async () => {
            const [bar, one] = [
              (await tools.boundingBox())!,
              (await row(page, at(place)).boundingBox())!,
            ];
            // Beside the list it could only cover the one that is open.
            if (bar.x < one.x + one.width) return one.y - (bar.y + bar.height);
            const open = page.locator(".studio-library-open:visible");
            return (await open.boundingBox())!.y - (bar.y + bar.height);
          })
          .toBeGreaterThanOrEqual(0);
      };
      for (let place = 11; place > 4; place -= 1) {
        await page.keyboard.press("ArrowUp");
        await isFree(place);
      }
      // It grows with what is open in it.
      const before = (await tools.boundingBox())!.height;
      await tools.getByRole("button", { name: "Tags", exact: true }).click();
      await expect
        .poll(async () => (await tools.boundingBox())!.height)
        .toBeGreaterThan(before);
      await row(page, at(4)).focus();
      await page.keyboard.press("ArrowUp");
      await isFree(3);
    });

  test("stand in the list of all shortcuts", async ({ page }) => {
    await open(page);
    await openSettings(page, "shortcuts");
    await page.getByRole("button", { name: "See all shortcuts" }).click();
    const sheet = page.locator(".studio-keys-sheet");
    await expect(sheet).toContainText("In the library");
    await expect(sheet).toContainText("Undo the last deletion");
  });
});

test("the best match comes first, unless the user wants another order", async ({
  page,
}) => {
  const said = (id: string, ago: number, text: string, title?: string) => ({
    id,
    createdAtMs: noon(ago),
    durationMs: 9_000,
    transcript: text,
    ...(title ? { title } : {}),
    error: null,
    language: "en",
  });
  await open(
    page,
    {},
    {
      recordings: [
        said("4-1", 1, "The boat is late. I heard it at the harbour."),
        said("3-1", 2, "The harbour boat is late."),
        said("2-1", 3, "Nothing about it."),
        said("1-1", 40, "We leave at seven.", "The boat in the harbour"),
      ],
    },
  );
  const order = page.getByLabel("Sort by");
  await expect(order).toHaveValue("newest");
  await expect(order.locator("option")).toHaveCount(3);
  await search(page).fill("harbour boat");
  // The oldest has both words in its title, the next one side by side.
  await expect.poll(() => shownIds(page)).toEqual(["1-1", "3-1", "4-1"]);
  await expect(order).toHaveValue("best");
  // Days would tear the order apart.
  await expect(page.locator(".studio-library-day")).toHaveCount(0);
  await order.selectOption("newest");
  await expect.poll(() => shownIds(page)).toEqual(["4-1", "3-1", "1-1"]);
  await expect(page.locator(".studio-library-day")).toHaveCount(3);
  // That holds for searches. Without one, the usual order is another choice.
  await search(page).fill("");
  await expect(order.locator("option")).toHaveCount(3);
  await order.selectOption("oldest");
  await search(page).fill("boat");
  await expect(order).toHaveValue("newest");
});

test.describe("the recording that is open", () => {
  const pane = (page: Page) => page.locator(".studio-library-open:visible");

  test("stands beside the list, or under its line without room for both", async ({
    page,
  }) => {
    await open(page, {}, { recordings: twenty() });
    const places = async () => {
      const line = row(page, at(3)).locator(".studio-library-item");
      return [(await line.boundingBox())!, (await pane(page).boundingBox())!];
    };
    await openRow(row(page, at(3)));
    await expect(row(page, at(3))).toHaveAttribute("aria-current", "true");
    await expect(page.locator("[data-row][aria-current]")).toHaveCount(1);
    let [line, open_] = await places();
    expect(open_!.x).toBeGreaterThanOrEqual(line!.x + line!.width);
    await page.setViewportSize({ width: 820, height: 700 });
    [line, open_] = await places();
    expect(open_!.y).toBeGreaterThanOrEqual(line!.y + line!.height - 1);
    expect(open_!.x).toBeLessThanOrEqual(line!.x + 1);
  });

  test("follows the arrow keys, and Tab leads into it", async ({ page }) => {
    await open(page, {}, { recordings: twenty() });
    await expect(pane(page)).toContainText("This is number 1.");
    await row(page, at(1)).focus();
    await page.keyboard.press("ArrowDown");
    await expect(pane(page)).toContainText("This is number 2.");
    await page.keyboard.press("Tab");
    await expect(box(page, at(2))).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(pane(page).locator(":focus")).toHaveCount(1);
  });

  test("is in sight when its line was the last one that could be seen", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 820, height: 700 });
    await open(page, {}, { recordings: twenty() });
    const main = (await page.locator(".studio-main").boundingBox())!;
    const lines = page.locator(".studio-library-item");
    const tops = await lines.evaluateAll((all) =>
      all.map((one) => one.getBoundingClientRect().top),
    );
    const last = tops.filter((top) => top < main.y + main.height - 30).length;
    const box_ = (await lines.nth(last - 1).boundingBox())!;
    await page.mouse.click(box_.x + 200, box_.y + 12);
    await expect(
      pane(page).getByText(`This is number ${last}.`),
    ).toBeInViewport();
    // And the one that is gone to with the keys, whatever closes above it.
    await page.keyboard.press("ArrowDown");
    await expect(
      pane(page).getByText(`This is number ${last + 1}.`),
    ).toBeInViewport();
    await page.keyboard.press("End");
    await expect(pane(page).getByText("This is number 20.")).toBeInViewport();
  });

  test("is the next one after its button Delete, and not the first", async ({
    page,
  }) => {
    await open(page, {}, { recordings: twenty() });
    const card = await openRow(row(page, at(10)));
    // A double click is not meant for the one that takes its place.
    await card.getByRole("button", { name: "Delete" }).dblclick();
    await expect(rows(page)).toHaveCount(19);
    await expect(pane(page)).toContainText("This is number 11.");
  });

  test("stays when another is ticked, when a newer one comes and in another order", async ({
    page,
  }) => {
    await open(page, {}, { recordings: twenty() });
    await openRow(row(page, at(4)));
    await box(page, at(7)).check();
    await expect(pane(page)).toContainText("This is number 4.");
    await page.getByLabel("Sort by", { exact: true }).selectOption("oldest");
    await expect(pane(page)).toContainText("This is number 4.");
    await search(page).fill("number 4");
    await expect(pane(page)).toContainText("This is number 4.");
  });

  test("keeps what is chosen in its form, and leaves the keys to the list", async ({
    page,
  }) => {
    await open(page, {}, { recordings: twenty() });
    const card = await openRow(row(page, at(2)));
    await card.getByRole("button", { name: "Tags", exact: true }).click();
    await expect(card.getByLabel("New tag")).toBeFocused();
    await page.keyboard.type("budget 2027");
    await openRow(row(page, at(1)));
    await page.keyboard.press("ArrowDown");
    await expect(row(page, at(2))).toBeFocused();
    await expect(card.getByLabel("New tag")).toHaveValue("budget 2027");
    await page.keyboard.press("ArrowDown");
    await expect(row(page, at(3))).toBeFocused();
  });

  test("leaves the one that sounds its button in the list", async ({
    page,
  }) => {
    await watchPlayback(page);
    await open(page);
    const card = await openRow(row(page, "4000-1"));
    await card.getByRole("button", { name: "Listen" }).click();
    await expect(card.getByRole("button", { name: "Pause" })).toBeVisible();
    await openRow(row(page, "3000-1"));
    const pause = row(page, "4000-1").getByRole("button", { name: "Pause" });
    await expect(pause).toHaveCount(1);
    await pause.click();
    await expect(
      row(page, "4000-1").getByRole("button", { name: "Listen" }),
    ).toBeFocused();
    // It is paused from the list, without opening it.
    await expect(row(page, "3000-1")).toHaveAttribute("aria-current", "true");
  });
});

test("the list says why a recording was found, and which ones failed", async ({
  page,
}) => {
  const [dictation, call, ...others] = libraryRecordings();
  await open(
    page,
    {},
    {
      recordings: [
        {
          ...dictation!,
          transcript: "",
          finalText: undefined,
          error: "No text.",
        },
        {
          ...call!,
          error: "The disk is full.",
          ownNotes: "Ask the caretaker about the key.",
        },
        ...others,
      ],
    },
  );
  const line = (id: string) => row(page, id).locator(".studio-library-item");
  await openRow(row(page, "3000-1"));
  // The first has no text at all, the second the part that was understood.
  await expect(line("5000-1")).toContainText("No text.");
  for (const id of ["5000-1", "4000-1"])
    await expect(line(id)).toContainText("Retry needed");
  await expect(line("4000-1")).toContainText("Let us start with the budget.");
  await expect(line("3000-1")).not.toContainText("Retry needed");
  await expect(line("4000-1")).toContainText("#Workshop");
  await search(page).fill("caretaker");
  await expect(line("4000-1").locator("mark")).toHaveText("caretaker");
});

test("what is typed on a recording stays while somebody searches", async ({
  page,
}) => {
  await open(page);
  const card = await openRow(row(page, "4000-1"));
  const notes = card.getByRole("textbox", { name: "My notes" });
  await card.getByRole("button", { name: "Add notes" }).click();
  await expect(notes).toBeFocused();
  await notes.fill("Ask for the invoice");
  // The order is another one, and the days are gone.
  await search(page).fill("printer");
  await expect(page.locator(".studio-library-day")).toHaveCount(0);
  await expect(notes).toHaveValue("Ask for the invoice");
  // Not found for a while, it comes back as it was.
  await search(page).fill("montagne");
  await expect(card).toHaveCount(0);
  await search(page).fill("");
  await expect(notes).toHaveValue("Ask for the invoice");
  await expect(search(page)).toBeFocused();
  await card.getByRole("button", { name: "Save the notes" }).click();
  await expect(notes).toHaveCount(0);
  await expect(card).toContainText("Ask for the invoice");
  // Given up, it does not come back.
  await card.getByRole("button", { name: "Edit the notes" }).click();
  await notes.fill("Nothing");
  await notes.press("Escape");
  await search(page).fill("montagne");
  await expect(card).toHaveCount(0);
  await search(page).fill("");
  await expect(card).toContainText("Ask for the invoice");
  await expect(notes).toHaveCount(0);
});

test.describe("a summary", () => {
  const editor = async (page: Page, id: string) => {
    const card = await openRow(row(page, id));
    await card.getByRole("button", { name: /^Open editor/ }).click();
    return page.getByRole("region", { name: "Summary" });
  };

  test("is shown again with its recording, and a tick stays", async ({
    page,
  }) => {
    await open(page);
    await expect(
      row(page, "4000-1").getByRole("img", { name: "with a summary" }),
    ).toBeVisible();
    let panel = await editor(page, "4000-1");
    await expect(panel).toContainText("Meeting");
    await expect(panel).toContainText("llama3.2");
    await expect(panel.getByLabel("Ada books the room.")).toBeChecked();
    await panel.getByLabel(/Grace will ask/).check();
    await expect
      .poll(async () => (await args(page, "save_summary")).at(-1))
      .toMatchObject({
        id: "4000-1",
        summary: {
          template: "meeting",
          done: expect.arrayContaining([
            "Ada books the room.",
            "Grace will ask for a second offer until Friday.",
          ]),
        },
      });
    await openPage(page, "library");
    panel = await editor(page, "4000-1");
    await expect(panel.getByLabel(/Grace will ask/)).toBeChecked();
    // It is made again, and what is done stays done.
    await expect(
      panel.getByRole("button", { name: "Sum up again" }),
    ).toBeVisible();
  });

  test("leads to the moment only where that is sure", async ({ page }) => {
    await open(page);
    const panel = await editor(page, "4000-1");
    const task = panel.locator("li", { hasText: "Grace will ask" });
    await expect(
      task.getByRole("button", { name: "Listen from 0:09" }),
    ).toBeVisible();
    // Nobody said this one like that.
    await expect(
      panel
        .locator("li", { hasText: "Ada books the room" })
        .getByRole("button"),
    ).toHaveCount(0);
  });

  test("says that it is older once the text has changed", async ({ page }) => {
    await open(page);
    const panel = await editor(page, "4000-1");
    const older = panel.getByText("The text has changed since.");
    await expect(older).toHaveCount(0);
    await page
      .getByLabel("Transcript editor")
      .fill("Let us start with the workshop.");
    await expect(older).toBeVisible();
    await expect(panel).toContainText("The workshop moves to March.");
  });

  test("keeps a tick that is made while it is made again", async ({ page }) => {
    await open(page, {
      hold: ["text_engine_run"],
      textAnswer:
        "# Summary\nThe printer costs more.\n# Tasks\n- Grace will ask for a second offer until Friday.\n- Ada books the room.",
    });
    const panel = await editor(page, "4000-1");
    await panel.getByRole("button", { name: "Sum up again" }).click();
    await panel.getByLabel(/Grace will ask/).check();
    await releaseNative(page, "text_engine_run");
    await expect(panel).toContainText("The printer costs more.");
    await expect(panel.getByLabel(/Grace will ask/)).toBeChecked();
    await expect(panel.getByLabel("Ada books the room.")).toBeChecked();
    await expect
      .poll(async () => (await args(page, "save_summary")).at(-1))
      .toMatchObject({
        summary: {
          parts: [{ lines: ["The printer costs more."] }, { key: "tasks" }],
          done: expect.arrayContaining([
            "Grace will ask for a second offer until Friday.",
            "Ada books the room.",
          ]),
        },
      });
  });

  test("goes to the library with a text that was not there", async ({
    page,
  }) => {
    await open(page, {
      textAnswer:
        "# Summary\nThe workshop moves.\n# Tasks\n- Ada books the room.",
    });
    await openPage(page, "transcribe");
    await page
      .getByLabel("Transcript editor")
      .fill(
        "The workshop moves to March. Ada books the room. It was a long talk, and everybody agreed to it in the end.",
      );
    const panel = page.getByRole("region", { name: "Summary" });
    await panel.getByRole("button", { name: "Sum up", exact: true }).click();
    await panel.getByLabel("Ada books the room.").check();
    const hint = panel.getByText("Save the text to your library to keep");
    await expect(hint).toBeVisible();
    expect(await nativeCalls(page, "save_summary")).toHaveLength(0);
    await page.getByRole("button", { name: "Save to library" }).click();
    await expect(hint).toHaveCount(0);
    await expect(panel.getByLabel("Ada books the room.")).toBeChecked();
    expect(await args(page, "save_summary")).toMatchObject([
      {
        id: expect.stringMatching(/^1700000000002-/),
        summary: { done: ["Ada books the room."] },
      },
    ]);
    await openPage(page, "library");
    await expect(
      rows(page)
        .filter({ hasText: "The workshop moves to March. Ada" })
        .getByRole("img", { name: "with a summary" }),
    ).toBeVisible();
  });

  test("put into the text, it is not older than the text", async ({ page }) => {
    await open(page);
    const panel = await editor(page, "4000-1");
    const text = page.getByLabel("Transcript editor");
    const older = panel.getByText("The text has changed since.");
    await panel.getByRole("button", { name: "Add to the transcript" }).click();
    await expect(text).toHaveValue(/^## /);
    await expect(older).toHaveCount(0);
    await page.getByRole("button", { name: "Save to library" }).click();
    await expect
      .poll(async () => (await args(page, "save_summary")).at(-1))
      .toMatchObject({
        id: "4000-1",
        summary: { of: textMark(await text.inputValue()) },
      });
    await openPage(page, "library");
    await editor(page, "4000-1");
    await expect(text).toHaveValue(/^## /);
    await expect(older).toHaveCount(0);
    await text.fill("Let us start with the workshop.");
    await expect(older).toBeVisible();
  });

  test("can be removed, and is made again with a template of one's own", async ({
    page,
  }) => {
    await open(page, {
      textAnswer:
        "# Risks\n- The printer costs more than we planned.\n# Tasks\n- Grace will ask for a second offer until Friday.",
    });
    page.on("dialog", (dialog) => void dialog.accept());
    let panel = await editor(page, "4000-1");
    await panel.getByRole("button", { name: "Remove" }).click();
    await expect(panel.getByText("The summary is removed.")).toBeVisible();
    await expect(
      panel.getByRole("button", { name: "Sum up", exact: true }),
    ).toBeFocused();
    expect((await args(page, "save_summary")).at(-1)).toEqual({
      id: "4000-1",
      summary: null,
    });

    await panel.getByRole("button", { name: "Your own templates" }).click();
    const card = page.getByRole("region", {
      name: "Your own summary templates",
    });
    await card.getByRole("button", { name: "New template" }).click();
    await card.getByLabel("Name").fill("Site visit");
    await card.getByLabel("Headings, one per line").fill("Risks");
    await card.getByRole("button", { name: "Tasks" }).click();
    await card
      .getByLabel("What matters to you")
      .fill("Name the customer first.");
    await card.getByRole("button", { name: "Save" }).click();
    await expect(card).toContainText("Risks · Tasks");

    await openPage(page, "library");
    panel = await editor(page, "4000-1");
    await panel
      .getByRole("combobox")
      .first()
      .selectOption({ label: "Site visit" });
    await panel.getByRole("button", { name: "Sum up", exact: true }).click();
    await expect(panel.getByRole("heading", { name: "Risks" })).toBeVisible();
    await expect(panel.getByRole("checkbox")).toHaveCount(1);
    expect((await args(page, "save_summary")).at(-1)).toMatchObject({
      summary: {
        template: "Site visit",
        own: true,
        model: "llama3.2",
        parts: [
          { lines: ["The printer costs more than we planned."] },
          { key: "tasks" },
        ],
      },
    });
    const sent = JSON.stringify(await args(page, "text_engine_run"));
    expect(sent).toContain("Name the customer first.");
    expect(sent).toContain("# Risks");
  });

  test("goes out with the text, with what is ticked", async ({ page }) => {
    await open(page);
    const card = await openRow(row(page, "4000-1"));
    await card.getByRole("button", { name: "Export" }).click();
    const download = page.waitForEvent("download");
    await card.getByRole("button", { name: "Markdown (.md)" }).click();
    const text = await readFile((await (await download).path())!, "utf8");
    expect(text).toContain("## Summary");
    expect(text).toContain("- [x] Ada books the room.");
    expect(text).toContain("- [ ] Grace will ask for a second offer");
    expect(text.indexOf("## Summary")).toBeLessThan(
      text.indexOf("Let us start with the budget."),
    );
  });

  test("a question about this text goes to the assistant with it", async ({
    page,
  }) => {
    const shown: unknown[] = [];
    await page.exposeFunction(EMIT_HOOK, (event: string, view: unknown) => {
      if (event.startsWith("sonolect://assistant/")) shown.push(view);
    });
    await open(page);
    const panel = await editor(page, "4000-1");
    await panel.getByRole("button", { name: "Ask about this text" }).click();
    await expect
      .poll(async () => (await nativeCalls(page, "assistant_show")).length)
      .toBe(1);
    await expect
      .poll(() => shown.at(-1))
      .toMatchObject({
        about: {
          title: "Weekly planning",
          text: expect.stringContaining("Let us start with the budget."),
        },
      });
    // Nothing is sent to the model before there is a question.
    expect(await nativeCalls(page, "text_engine_chat")).toHaveLength(0);
  });
});

test.describe("sound and text for different times", () => {
  test("the sound goes sooner, after a question that says how many", async ({
    page,
  }) => {
    const older: MockCapture = {
      id: "1500-1",
      kind: "recording",
      createdAtMs: noon(10),
      durationMs: 20_000,
      transcript: "A walk along the river.",
      error: null,
      language: "en",
    };
    await open(page, {}, { recordings: [...libraryRecordings(), older] });
    await openSettings(page, "recordings.sound");
    const keep = page.getByLabel("Keep the audio");
    await expect(keep).toHaveValue("0");
    expect(await nativeCalls(page, "purge_local_sounds")).toHaveLength(0);
    const asked: string[] = [];
    page.on("dialog", (dialog) => {
      asked.push(dialog.message());
      // No at first, then yes.
      void (asked.length === 1 ? dialog.dismiss() : dialog.accept());
    });
    await keep.selectOption("7");
    await expect.poll(() => asked).toHaveLength(1);
    await expect(keep).toHaveValue("0");
    await keep.selectOption("7");
    await expect(keep).toHaveValue("7");
    expect(
      await page.evaluate(() => [
        localStorage.getItem("sonolect.soundRetentionDays"),
        localStorage.getItem("sonolect.captureRetentionDays"),
      ]),
    ).toEqual(["7", null]);
    await openPage(page, "library");
    await expect
      .poll(async () => (await args(page, "purge_local_sounds")).at(-1))
      .toEqual({ olderThanDays: 7 });
    expect(await nativeCalls(page, "purge_local_captures")).toHaveLength(0);
    await expect(rows(page)).toHaveCount(6);
    await expect(
      (await openRow(row(page, "1500-1"))).getByRole("button", {
        name: "Listen",
      }),
    ).toHaveCount(0);
    // Another one has no sound any more, and a favourite keeps its own.
    const question =
      "Keep the audio for 7 days? 1 older recording loses its audio now and keeps its text. This cannot be undone.";
    expect(asked).toEqual([question, question]);
  });

  test("a recording without its sound says so, and offers nothing it cannot do", async ({
    page,
  }) => {
    await open(page);
    const whole = await openRow(row(page, "4000-1"));
    for (const name of ["Listen", "Save audio", "Transcribe again"])
      await expect(whole.getByRole("button", { name })).toHaveCount(1);
    const silent = await openRow(row(page, "2000-1"));
    await expect(silent).toContainText(
      "The audio of this recording is no longer on this device.",
    );
    for (const name of ["Listen", "Save audio", "Transcribe again"])
      await expect(silent.getByRole("button", { name })).toHaveCount(0);
    // Among several, only the others are transcribed again.
    await silent.getByRole("checkbox").first().check();
    const tools = page.locator(".studio-library-selection");
    await expect(
      tools.getByRole("button", { name: "Transcribe again" }),
    ).toHaveCount(0);
    await silent.getByRole("button", { name: /^Open editor/ }).click();
    await expect(page.getByLabel("Transcript editor")).toHaveValue(/Un été/);
  });
});

test.describe("transcribing again", () => {
  const HEARD =
    "can you send me the budget for the painter until friday please";
  const retry = async (page: Page, id: string) => {
    const card = await openRow(row(page, id));
    await card.getByRole("button", { name: "Transcribe again" }).click();
    return { card, form: card.getByRole("form", { name: "Transcribe again" }) };
  };

  test("shows how far it is, and can be stopped without a loss", async ({
    page,
  }) => {
    await open(page, { heardAgain: HEARD, hold: ["retry_local_capture"] });
    const { card, form } = await retry(page, "4000-1");
    // The language of the recording, not the one that is dictated in now.
    await expect(form.getByLabel("Language")).toHaveValue("en");
    // A call is not cleaned up.
    await expect(form.getByLabel("Clean-up of dictations")).toHaveCount(0);
    await form.getByRole("button", { name: "Transcribe" }).click();
    await expect(
      card.getByRole("progressbar", { name: "Progress of the transcription" }),
    ).toHaveAttribute("value", "50");
    await card.getByRole("button", { name: "Cancel" }).click();
    await expect(
      page.getByText("This was stopped. The text stays as it was."),
    ).toBeVisible();
    expect(await args(page, "stop_attempt")).toEqual([{ id: "4000-1" }]);
    await expect(card).toContainText("Let us start with the budget.");
    await expect(card.getByRole("progressbar")).toHaveCount(0);
  });

  test("stopped during the clean-up, the old text is there again", async ({
    page,
  }) => {
    await open(page, {
      heardAgain: HEARD,
      hold: ["text_engine_run"],
      textAnswer: "Can you send me the budget for the painter?",
    });
    const { card, form } = await retry(page, "5000-1");
    await form.getByLabel("Clean-up of dictations").selectOption("medium");
    await form.getByRole("button", { name: "Transcribe" }).click();
    await expect(card).toContainText("Cleaning up…");
    await card.getByRole("button", { name: "Cancel" }).click();
    await expect(
      page.getByText("This was stopped. The text stays as it was."),
    ).toBeVisible();
    await expect(page.getByText(/Not cleaned up/)).toHaveCount(0);
    await expect(card.locator(".studio-transcript-preview")).toHaveText(
      "Can you send me the budget for the printer until Friday?",
    );
    await expect(card).not.toContainText("This text is new.");
    await expect(
      card.getByRole("group", { name: "Old and new text" }),
    ).toHaveCount(0);
    expect(await args(page, "restore_previous_text")).toEqual([
      { id: "5000-1" },
    ]);
  });

  test("a recording that is worked on is not deleted with others", async ({
    page,
  }) => {
    await open(page, { heardAgain: HEARD, hold: ["retry_local_capture"] });
    const { card, form } = await retry(page, "4000-1");
    await form.getByRole("button", { name: "Transcribe" }).click();
    await expect(card.getByRole("progressbar")).toBeVisible();
    await box(page, "3000-1").check();
    const remove = selection(page).getByRole("button", {
      name: "Delete selected",
    });
    await expect(remove).toBeEnabled();
    await box(page, "4000-1").check();
    await expect(remove).toBeDisabled();
    await card.getByRole("button", { name: "Cancel" }).click();
    await expect(remove).toBeEnabled();
  });

  test("a dictation is cleaned up as chosen, and both texts are compared", async ({
    page,
  }) => {
    await open(page, {
      heardAgain: HEARD,
      textAnswer:
        "Can you send me the budget for the painter until Friday, please?",
    });
    const { card, form } = await retry(page, "5000-1");
    await form.getByLabel("Clean-up of dictations").selectOption("medium");
    await form.getByRole("button", { name: "Transcribe" }).click();
    const both = card.getByRole("group", { name: "Old and new text" });
    await expect(both).toBeVisible();
    expect((await args(page, "save_text_again")).at(-1)).toMatchObject({
      id: "5000-1",
      writing: "medium",
    });
    await expect(both.locator("del")).toHaveText(["printer", "Friday?"]);
    await expect(both.locator("ins")).toHaveText([
      "painter",
      "Friday, please?",
    ]);
    await both.getByRole("button", { name: "Keep the old text" }).click();
    await expect(both).toHaveCount(0);
    // The button is gone: the keys go on with the recording.
    await expect(card).toBeFocused();
    await expect(card.locator(".studio-transcript-preview")).toHaveText(
      "Can you send me the budget for the printer until Friday?",
    );
    // The new one is not gone: it is the one from before now.
    await card.getByRole("button", { name: "Before" }).click();
    await card.getByRole("button", { name: "Compare" }).click();
    await expect(both).toBeFocused();
    await both.getByRole("button", { name: "Keep the new text" }).click();
    await expect(both).toHaveCount(0);
    await expect(card).toBeFocused();
  });

  test("several come one after the other, each in its own language", async ({
    page,
  }) => {
    await open(page, { heardAgain: HEARD, hold: ["retry_local_capture"] });
    for (const id of ["4000-1", "3000-1", "2000-1"])
      await row(page, id).getByRole("checkbox").first().check();
    const tools = page.locator(".studio-library-selection");
    await tools.getByRole("button", { name: "Transcribe again" }).click();
    const form = tools.getByRole("form", { name: "Transcribe again" });
    await expect(
      form.getByLabel("Language").locator("option").first(),
    ).toHaveText("Each in its own language");
    await form.getByRole("button", { name: "Transcribe" }).click();
    // The one without a sound is not among them.
    await expect(page.getByText("Recording 1 of 2")).toBeVisible();
    await expect(row(page, "3000-1")).toContainText("Waiting for its turn");
    await releaseNative(page, "retry_local_capture");
    await expect(page.getByText("Recording 2 of 2")).toBeVisible();
    await page.getByRole("button", { name: "Stop all" }).click();
    await expect(page.locator(".studio-retry-row")).toHaveCount(0);
    expect(await args(page, "retry_local_capture")).toMatchObject([
      { id: "4000-1", language: "en" },
      { id: "3000-1", language: "de" },
    ]);
    await expect(row(page, "4000-1")).toContainText("This text is new.");
    await expect(row(page, "3000-1")).toContainText("Die Werkstatt braucht");
  });
});

test.describe("numbers that stay", () => {
  const day = (ago: number) => {
    const at = new Date(noon(ago));
    const two = (value: number) => String(value).padStart(2, "0");
    return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
  };
  const words = (page: Page) =>
    page.locator(".studio-insights-figures, .studio-page").first();

  test("begin with the library and hold no text", async ({ page }) => {
    await open(page);
    await expect
      .poll(async () => (await nativeCalls(page, "usage_begin")).length)
      .toBeGreaterThan(0);
    const [begun] = await args(page, "usage_begin");
    const { days, seen } = begun as {
      days: Record<string, { dictations: number }>;
      seen: string[];
    };
    // Only what was dictated: no call, no file, no recording.
    expect(seen.sort()).toEqual(["3000-1", "5000-1"]);
    expect(days[day(0)]).toMatchObject({
      dictations: 1,
      apps: { Outlook: { dictations: 1 } },
    });
    expect(JSON.stringify(begun)).not.toMatch(/budget|Werkstatt|planning/i);
  });

  test("begin beside dictations that do not count", async ({ page }) => {
    const [first, ...others] = libraryRecordings();
    const none = { ...first!, finalText: undefined, words: undefined };
    await open(
      page,
      {},
      {
        recordings: [
          first!,
          { ...none, id: "4900-1", transcript: "", error: null },
          { ...none, id: "4800-1", transcript: "", error: "It failed." },
          { ...first!, id: "4700-1", conflictOf: "5000-1" },
          ...others,
        ],
      },
    );
    await openPage(page, "insights");
    await expect(
      page.getByText("These numbers stay when you delete"),
    ).toBeVisible();
    await expect(words(page)).toContainText("in 2 dictations");
    expect((await args(page, "usage_begin")).at(-1)).toMatchObject({
      seen: ["5000-1", "3000-1"],
    });
  });

  test("stay when a recording goes, and are removed by their own button", async ({
    page,
  }) => {
    await open(page);
    await row(page, "5000-1").getByRole("button", { name: "Delete" }).click();
    await openPage(page, "insights");
    await expect(words(page)).toContainText("in 2 dictations");
    const block = page.getByText("These numbers stay when you delete");
    await expect(block).toBeVisible();
    page.once("dialog", (dialog) => void dialog.dismiss());
    const forget = page.getByRole("button", { name: "Remove the numbers" });
    await forget.click();
    expect(await nativeCalls(page, "usage_forget")).toHaveLength(0);
    page.once("dialog", (dialog) => void dialog.accept());
    await forget.click();
    await expect(page.getByText(/The numbers were removed on/)).toBeVisible();
    // The library is as it was, and does not bring them back.
    await openPage(page, "library");
    await expect(rows(page)).toHaveCount(4);
    await openPage(page, "insights");
    await expect(page.getByText(/The numbers were removed on/)).toBeVisible();
  });

  test("are held against the week before", async ({ page }) => {
    const count = (dictations: number, words: number) => ({
      dictations,
      words,
      said: words,
      speakingMs: 60_000,
      apps: {},
      languages: {},
      hours: { 9: words },
    });
    await open(page, {
      usage: { days: { [day(1)]: count(3, 1200), [day(8)]: count(2, 900) } },
    });
    await openPage(page, "insights");
    await page.getByRole("button", { name: "7 days" }).click();
    await expect(page.locator(".studio-page")).toContainText("1,200");
    await expect(page.locator(".studio-page")).toContainText(
      "900 the week before",
    );
  });
});
