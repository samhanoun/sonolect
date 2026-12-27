import { expect, test } from "@playwright/test";
import {
  installMockTauri,
  nativeCalls,
  releaseNative,
} from "./support/mockTauri";

const VAULT = {
  "Plan.md": "---\ntags: [work]\n---\nWrite to Ada.",
  "Work/2026/Meeting.md": "# Meeting\nWe start at nine.",
  "Work/Empty.md": "",
};

const openNotes = async (page: import("@playwright/test").Page) =>
  page
    .getByRole("navigation")
    .getByRole("button", { name: "Notes", exact: true })
    .click();

test("a folder of notes comes in once, and can be taken back", async ({
  page,
}) => {
  await installMockTauri(page, [], { notesFolder: VAULT });
  await page.goto("/");
  await openNotes(page);
  await page.getByRole("button", { name: "Add a folder" }).click();
  const card = page.getByRole("region", { name: "Notes from a folder" });
  await expect(
    card.getByRole("heading", { name: "Notes in “Vault”" }),
  ).toBeVisible();
  await expect(card.getByRole("status")).toHaveText(
    "3 notes found · 12 other files",
  );
  await card.getByText("3 left out").click();
  await expect(card.getByRole("listitem")).toHaveText([
    ".obsidian is a hidden folder.",
    "Work/Shared is a link. Links are not followed.",
    "Archive/Everything.md is too long for a note.",
  ]);
  await card.getByRole("button", { name: "Add 3 notes" }).click();
  await expect(card.getByRole("status")).toHaveText("2 notes added");
  await card.getByText("4 left out").click();
  await expect(card.getByRole("listitem").first()).toHaveText(
    "Work/Empty.md is empty.",
  );
  const list = page.getByRole("navigation", { name: "Your notes" });
  await expect(list.getByRole("button")).toHaveCount(2);
  await list.getByRole("button", { name: /^Plan/ }).click();
  await expect(page.getByLabel("Text of the note")).toHaveValue(
    "Plan\n\nWrite to Ada.\n\n---\ntags: [work]\n---",
  );

  // The same folder again.
  await page.getByRole("button", { name: "Add a folder" }).click();
  await expect(card.getByRole("status")).toHaveText(
    "3 notes found · 2 already here · 12 other files",
  );
  await card.getByRole("button", { name: "Add 1 note" }).click();
  await expect(card.getByRole("status")).toHaveText(
    "0 notes added · 2 already here",
  );
  await card.getByRole("button", { name: "Close" }).click();
  await expect(card).toHaveCount(0);
  await expect(list.getByRole("button")).toHaveCount(2);
});

test("copying notes goes on beside other pages, and stops when asked", async ({
  page,
}) => {
  await installMockTauri(page, [], {
    notesFolder: { ...VAULT, "Zebra.md": "Stripes." },
    hold: ["notes_folder_read"],
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // From the command palette, which opens the page and asks for the folder.
  await page.keyboard.press("Control+k");
  await expect(page.locator(".studio-command")).toBeVisible();
  await page.keyboard.type("folder of notes");
  await expect(
    page.locator(".studio-command [role=option]").first(),
  ).toContainText("Add a folder of notes");
  await page.keyboard.press("Enter");
  const card = page.getByRole("region", { name: "Notes from a folder" });
  await card.getByRole("button", { name: "Add 4 notes" }).click();
  await expect(card.getByText("0 of 4")).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Overview", exact: true })
    .click();
  await openNotes(page);
  await card.getByRole("button", { name: "Stop" }).click();
  await releaseNative(page, "notes_folder_read");
  await expect(card.getByRole("status")).toHaveText(
    "0 notes added · 4 not looked at",
  );
  expect(await nativeCalls(page, "save_note")).toHaveLength(0);
});

test("what the user wrote into a note stays when its folder comes in again", async ({
  page,
}) => {
  page.on("dialog", (dialog) => void dialog.accept());
  await installMockTauri(page, [], {
    notesFolder: { "Plan.md": "Write to Ada.", "Zebra.md": "Stripes." },
  });
  await page.goto("/");
  await openNotes(page);
  const card = page.getByRole("region", { name: "Notes from a folder" });
  const list = page.getByRole("navigation", { name: "Your notes" });
  const row = (name: RegExp) =>
    list.locator("li").getByRole("button", { name });
  const add = async (button: string) => {
    await page.getByRole("button", { name: "Add a folder" }).click();
    await card.getByRole("button", { name: button }).click();
  };
  await add("Add 2 notes");
  await expect(row(/./)).toHaveCount(2);
  await row(/^Plan/).click();
  await page.getByLabel("Text of the note").fill("An hour of my own work");
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(row(/./)).toHaveCount(1);

  // The other one gets a tag, and only notes with it are listed.
  await row(/^Zebra/).click();
  await page.getByRole("button", { name: "Add a tag" }).click();
  await page.getByLabel("New tag").fill("animals");
  await page.keyboard.press("Enter");
  await page
    .getByRole("group", { name: "Tags" })
    .getByRole("button", { name: /^animals/i })
    .click();

  await add("Add 1 note");
  await expect(card.getByRole("status")).toHaveText(
    "1 note added · 1 already here",
  );
  // It is seen at once, though it has no tag.
  await expect(row(/./)).toHaveCount(2);
  const inTrash = () =>
    page.evaluate(async () => {
      type Trash = { text: string; kind?: string }[];
      const { __TAURI_INTERNALS__: tauri } = window as unknown as {
        __TAURI_INTERNALS__: { invoke: (command: string) => Promise<Trash> };
      };
      return (await tauri.invoke("list_trash")).map(({ text }) => text);
    });
  expect(await inTrash()).toEqual(["An hour of my own work"]);
  await card.getByRole("button", { name: "Undo" }).click();
  await expect(row(/./)).toHaveCount(1);
  expect(await inTrash()).toEqual(["An hour of my own work"]);
});
