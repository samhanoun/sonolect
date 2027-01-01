import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { openSettings } from "./support/navigate";

const settings = async (page: Page) => {
  await page.goto("/");
  await openSettings(page, "setup");
  return page.getByRole("region", { name: "Your setup" });
};
const saved = (page: Page, name: string) =>
  page.evaluate(
    (key) =>
      JSON.parse(window.localStorage.getItem(`sonolect.${key}`) ?? "null"),
    name,
  );

test.describe("the setup as a file", () => {
  test("is saved, and loaded part by part with a way back", async ({
    page,
  }) => {
    const card = await settings(page);
    const download = page.waitForEvent("download");
    await card.getByRole("button", { name: "Save my setup" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(
      /^sonolect-setup-\d{4}-\d\d-\d\d\.json$/,
    );
    const setup = JSON.parse(await readFile(await file.path(), "utf8")) as {
      dictation: object;
      shortcuts: object;
    };
    expect(JSON.stringify(setup)).not.toMatch(/textAddress|textModel|apiKey/);

    const load = (change: object) =>
      card
        .getByLabel("Load a setup")
        .first()
        .setInputFiles({
          name: "my-setup.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify({ ...setup, ...change })),
        });
    await load({});
    await expect(card.getByRole("status")).toHaveText(
      "Everything in this file is already here.",
    );

    await load({
      words: [{ spoken: "ada", replacement: "Ada Lovelace" }],
      dictation: {
        ...setup.dictation,
        spokenEnter: true,
        appRules: [
          { exe: "code.exe", name: "Code", method: "ctrl-v", enter: "none" },
        ],
        transforms: [
          { id: "own", name: "Pirate", prompt: "Write like a pirate." },
        ],
      },
      shortcuts: { ...setup.shortcuts, toggle: "F8" },
    });
    const changes = card.getByRole("group", { name: "my-setup.json" });
    await expect(changes.getByRole("checkbox")).toHaveCount(4);
    await expect(changes).toContainText("1 new");
    await expect(changes).toContainText("press Enter after some dictations");
    await expect(changes).toContainText("chooses how text gets into some apps");
    // Everything can be read before it is taken.
    const lists = changes.getByText("See what is in it");
    await expect(lists).toHaveCount(3);
    await expect(changes).not.toContainText("Ada Lovelace");
    for (const list of await lists.all()) await list.click();
    await expect(changes).toContainText("Ada Lovelace");
    await expect(changes).toContainText("F8Before:");
    await expect(changes).toContainText("Code (code.exe)Paste with: Ctrl+V");
    await changes.getByText("1 instruction to the text model").click();
    await expect(changes).toContainText("Write like a pirate.");
    // What is not wanted stays as it is, and is not warned of.
    await changes.getByLabel(/^Dictation, pasting and sounds/).uncheck();
    await expect(changes).not.toContainText("press Enter");
    await changes.getByRole("button", { name: "Load these" }).click();
    await expect(card.getByRole("status")).toContainText(
      "Your setup is loaded.",
    );
    expect(await saved(page, "dictionaryEntries")).toMatchObject([
      { spoken: "ada", replacement: "Ada Lovelace" },
    ]);
    expect(await saved(page, "shortcuts")).toMatchObject({ toggle: "F8" });
    expect(await saved(page, "dictation.v1")).toMatchObject({
      spokenEnter: false,
      transforms: [{ name: "Pirate" }],
    });

    await card.getByRole("button", { name: "Undo" }).click();
    expect(await saved(page, "dictionaryEntries")).toEqual([]);
    expect(await saved(page, "dictation.v1")).toMatchObject({ transforms: [] });
    expect(await saved(page, "shortcuts")).toMatchObject(setup.shortcuts);
  });

  test("brings the look along, and takes it back", async ({ page }) => {
    const card = await settings(page);
    const root = page.locator("html");
    await expect(root).toHaveAttribute("data-theme", "dark");
    await card
      .getByLabel("Load a setup")
      .first()
      .setInputFiles({
        name: "my-setup.json",
        mimeType: "application/json",
        buffer: Buffer.from(
          JSON.stringify({
            app: "sonolect",
            kind: "setup",
            version: 1,
            look: { theme: "light", textSize: 125 },
          }),
        ),
      });
    const changes = card.getByRole("group", { name: "my-setup.json" });
    await expect(changes.getByRole("checkbox")).toHaveCount(1);
    await expect(changes).toContainText(
      "Theme: Light · Size of the texts: Larger",
    );
    await changes.getByRole("button", { name: "Load these" }).click();
    await expect(root).toHaveAttribute("data-theme", "light");
    await expect(root).toHaveAttribute("data-text-size", "125");
    await openSettings(page, "look");
    await expect(page.getByRole("radio", { name: /^Larger/ })).toBeChecked();
    await openSettings(page, "setup");
    await card.getByRole("button", { name: "Undo" }).click();
    await expect(root).toHaveAttribute("data-theme", "dark");
    await expect(root).toHaveAttribute("data-text-size", "100");
  });

  test("another file changes nothing", async ({ page }) => {
    const card = await settings(page);
    await card
      .getByLabel("Load a setup")
      .first()
      .setInputFiles({
        name: "list.json",
        mimeType: "application/json",
        buffer: Buffer.from('{"words":["Ada"]}'),
      });
    await expect(card.getByRole("status")).toHaveText(
      "list.json is not a Sonolect setup.",
    );
    await expect(card.getByRole("checkbox")).toHaveCount(0);
  });
});
