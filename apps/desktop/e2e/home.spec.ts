import { expect, test, type Page } from "@playwright/test";
import {
  installMockTauri,
  nativeCalls,
  type MockCapture,
} from "./support/mockTauri";
import { groupIsOpen, openPage, openSettings } from "./support/navigate";

const DAY = 86_400_000;
const saved = (
  id: string,
  age: number,
  change: Partial<MockCapture> = {},
): MockCapture => ({
  id,
  createdAtMs: Date.now() - age,
  durationMs: 60_000,
  transcript: `The words of ${id}.`,
  error: null,
  language: "en",
  kind: "dictation",
  ...change,
});

async function open(
  page: Page,
  recordings: MockCapture[] = [],
  options: Parameters<typeof installMockTauri>[2] = {},
  settings: Record<string, string> = {},
) {
  await installMockTauri(page, recordings, options);
  await page.addInitScript((settings) => {
    Object.defineProperty(navigator, "platform", { get: () => "Win32" });
    for (const [name, value] of Object.entries({
      firstRun: "done",
      ...settings,
    }))
      localStorage.setItem(`sonolect.${name}`, value);
  }, settings);
  await page.goto("/");
  await expect(path(page)).toBeVisible();
}

/** The way of a dictation, and one of its stages. */
const path = (page: Page) =>
  page.getByRole("list", { name: "Dictation, step by step" });
const stage = (page: Page, id: string) =>
  path(page).locator(`[data-stage="${id}"]`);
const menu = (page: Page) => path(page).locator(".studio-path-menu");
const keptSettings = (page: Page) =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("sonolect.dictation.v1") ?? "{}"),
  );

test.describe("The way of a dictation", () => {
  test("says what each stage does, and changes it right there", async ({
    page,
  }) => {
    await open(page, [], { models: ["base-q8_0", "small-q8_0"] });
    await expect(path(page).getByRole("listitem")).toHaveCount(5);
    await expect(stage(page, "microphone")).toContainText("System default");
    await expect(stage(page, "paste")).toContainText("Where you started");

    // How it is written, and how much an AI may change.
    await stage(page, "writing").getByRole("button").click();
    await menu(page).getByLabel("Small letters").check();
    await menu(page).getByLabel("Medium").check();
    await expect(
      stage(page, "writing").getByRole("button").first(),
    ).toContainText("Small letters");
    await expect(stage(page, "writing")).toContainText("AI clean-up: medium");
    expect(await keptSettings(page)).toMatchObject({ cleanupLevel: "medium" });

    // Another stage takes its place. Nothing is pasted by itself any more.
    await stage(page, "paste").getByRole("button").first().click();
    await expect(menu(page)).toHaveCount(1);
    await menu(page).getByRole("checkbox").click();
    await expect(stage(page, "paste")).toContainText("Only copied");
    expect(await keptSettings(page)).toMatchObject({ autoPaste: false });

    // The settings say the same.
    await openSettings(page, "paste");
    await expect(
      page.getByRole("checkbox", { name: /^Paste/ }).first(),
    ).not.toBeChecked();
  });

  test("takes another speech model, and another language", async ({ page }) => {
    await open(
      page,
      [],
      { models: ["base-q8_0", "small-q8_0"] },
      { "dictation.v1": JSON.stringify({ languages: ["en", "fr"] }) },
    );
    const model = stage(page, "model");
    await model.getByRole("button").click();
    const other = menu(page).getByRole("radio", { checked: false }).first();
    const name = await other.evaluate(
      (one) => one.closest("label")!.textContent!,
    );
    await other.check();
    await expect(model.getByRole("button").first()).toContainText(name);

    const language = stage(page, "language");
    await expect(language).toContainText("English, French");
    await language.getByRole("button").first().click();
    await menu(page).getByLabel("French").check();
    await expect(language.getByRole("button").first()).toContainText("French");
    expect(
      await page.evaluate(() => localStorage.getItem("sonolect.sttLanguage")),
    ).toBe("fr");
  });

  test("leads to the rest, and closes with Esc or a click elsewhere", async ({
    page,
  }) => {
    await open(page);
    const button = stage(page, "microphone").getByRole("button").first();
    await button.press("Enter");
    await expect(menu(page)).toBeVisible();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveCount(0);
    await expect(button).toBeFocused();

    await button.click();
    await page.getByRole("heading", { level: 2 }).first().click();
    await expect(menu(page)).toHaveCount(0);

    await stage(page, "writing").getByRole("button").click();
    await menu(page)
      .getByRole("button", { name: "More settings: AI clean-up" })
      .click();
    await groupIsOpen(page, "cleanup");
  });

  test("shows where a dictation is", async ({ page }) => {
    await open(page);
    await expect(path(page).locator("[data-state]")).toHaveCount(0);
    await page.getByRole("button", { name: /Start dictating/ }).click();
    const dock = page.locator(".studio-recording-dock");
    await expect(dock).toContainText("Listening…");
    await openPage(page, "home");
    await expect(stage(page, "microphone")).toHaveAttribute(
      "data-state",
      "working",
    );
    await expect
      .poll(async () => (await nativeCalls(page, "capture_append")).length)
      .toBeGreaterThan(3);
    // The same button ends it, and says so.
    await page.getByRole("button", { name: /Stop dictation/ }).click();
    await expect(dock).toContainText("Your words are ready");
    await openPage(page, "home");
    await expect(path(page).locator('[data-state="done"]')).toHaveCount(5);
  });
});

test.describe("The newest entries", () => {
  test("are in order of their days, and open in the library", async ({
    page,
  }) => {
    await open(page, [
      saved("old", 3 * DAY),
      saved("call", 2 * 60_000, { kind: "call", title: "Weekly planning" }),
      saved("now", 60_000),
      ...Array.from({ length: 60 }, (_, index) =>
        saved(`older-${index}`, (5 + index) * DAY),
      ),
    ]);
    const today = page.getByRole("region", { name: "Today" });
    await expect(today.getByRole("listitem")).toHaveText([
      /The words of now\./,
      /Weekly planning.*Call, 1 min/,
    ]);
    // Only the newest. The rest is one click away.
    await expect(page.locator(".studio-home-feed li")).toHaveCount(8);
    await page.getByRole("button", { name: /The words of older-4\./ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Library");
    const row = page.locator('[data-row="older-4"]');
    await expect(row).toBeFocused();
    await expect(row).toBeInViewport();
  });

  test("the failed ones are counted, and shown on their own", async ({
    page,
  }) => {
    await open(page, [
      saved("fine", 60_000),
      saved("lost", 2 * 60_000, {
        transcript: null,
        error: "The engine stopped.",
      }),
    ]);
    const figures = page.getByRole("complementary", { name: "Last 7 days" });
    await expect(figures).toContainText(/words dictated\s*4/);
    await figures.getByRole("button", { name: "Show what failed" }).click();
    await expect(page.locator("[data-row]")).toHaveCount(1);
    await expect(page.locator('[data-row="lost"]')).toBeVisible();
  });
});
