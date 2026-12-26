import { expect, test, type Page } from "@playwright/test";
import { en } from "../src/locales/en";
import { fr } from "../src/locales/fr";
import { SETTINGS } from "../src/settingsIndex";
import { installMockTauri } from "./support/mockTauri";

const WINDOWS = {
  sync: true,
  graphicsCards: {
    names: ["Example RTX"],
    chosen: "Example RTX",
    problem: null,
  },
};

/** The settings of the app on Windows, where most of them are. */
async function openSettings(page: Page, name = "Settings") {
  await installMockTauri(page, [], WINDOWS);
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "platform", { get: () => "Win32" }),
  );
  await page.goto("/");
  await nav(page, name).click();
}

const nav = (page: Page, name: string) =>
  page.getByRole("navigation").getByRole("button", { name }).first();
const groups = (page: Page) =>
  page.getByRole("navigation", { name: "Parts of the settings" });
const current = (page: Page) => groups(page).locator("[aria-current]");
const results = (page: Page) => page.locator("[data-setting]");
const search = (page: Page) =>
  page.getByRole("combobox", { name: "Search the settings" });

test.describe("Settings in groups", () => {
  test("the list leads to every group, and follows the page", async ({
    page,
  }) => {
    await openSettings(page);
    const names = await groups(page).getByRole("button").allTextContents();
    expect(names).toEqual([
      "Dictation",
      "Microphone",
      "Shortcuts",
      "Speech model",
      "Writing and clean-up",
      "AI tools and devices",
      "Privacy and data",
      "Sonolect",
    ]);
    for (const name of names) {
      await groups(page).getByRole("button", { name, exact: true }).click();
      const title = page.getByRole("heading", { level: 2, name, exact: true });
      await expect(title).toBeInViewport();
      // The next Tab goes on in the group.
      await expect(title).toBeFocused();
      await expect(current(page)).toHaveText(name);
    }
    // By hand, the list follows.
    await page.mouse.move(900, 400);
    await page.mouse.wheel(0, -100_000);
    await expect(current(page)).toHaveText("Dictation");
  });

  test("opens where it was left", async ({ page }) => {
    await openSettings(page);
    await groups(page).getByRole("button", { name: "Shortcuts" }).click();
    await nav(page, "Library").click();
    await expect(page.locator(".studio-main")).toHaveJSProperty("scrollTop", 0);
    await nav(page, "Settings").click();
    await expect(current(page)).toHaveText("Shortcuts");
    await expect(
      page.getByRole("heading", { level: 2, name: "Shortcuts" }),
    ).toBeInViewport();
  });

  test("a word finds a setting, with the keyboard only", async ({ page }) => {
    await openSettings(page);
    await search(page).focus();
    await page.keyboard.type("start with win");
    const option = results(page).first();
    await expect(option).toContainText("Start with Windows");
    await expect(option).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    const box = page.getByRole("checkbox", { name: /Start with Windows/ });
    await expect(box).toBeInViewport();
    await expect(box).toBeFocused();
    await expect(current(page)).toHaveText("Sonolect");
    await expect(page.locator(".studio-found")).toHaveCount(1);
    await expect(page.locator(".studio-found")).toHaveCount(0);

    // A slip still finds it, nonsense finds nothing, and Esc empties.
    await search(page).fill("microfone");
    await expect(results(page).first()).toContainText("Microphone");
    await search(page).fill("qqqq zzzz");
    await expect(results(page)).toHaveCount(0);
    await expect(page.getByText(/^No setting for/)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(search(page)).toHaveValue("");
  });

  test("another page opens the group of the setting it names", async ({
    page,
  }) => {
    await openSettings(page);
    await nav(page, "Models & voices").click();
    await page.getByRole("button", { name: "Manage local model" }).click();
    await expect(page.locator(".studio-found")).toBeInViewport();
    await expect(current(page)).toHaveText("Speech model");
    // From a window over the page, too.
    await page.keyboard.press("?");
    await page
      .getByRole("button", { name: "Change them in the settings" })
      .click();
    await expect(current(page)).toHaveText("Shortcuts");
  });

  test("in a narrow window the groups are a row above the page", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 900, height: 700 });
    await openSettings(page);
    await groups(page).getByRole("button", { name: "Sonolect" }).click();
    await expect(
      groups(page).getByRole("button", { name: "Sonolect" }),
    ).toBeInViewport();
    const list = (await groups(page).boundingBox())!;
    const title = (await page
      .getByRole("heading", { level: 2, name: "Sonolect" })
      .boundingBox())!;
    expect(title.y).toBeGreaterThanOrEqual(list.y + list.height);
    expect(
      await page.evaluate(
        () =>
          document.querySelector(".studio-main")!.scrollWidth -
          document.querySelector(".studio-main")!.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });
});

for (const [locale, texts, settings, field] of [
  ["en-US", en, "Settings", "Search the settings"],
  ["fr-FR", fr, "Réglages", "Chercher dans les réglages"],
] as const)
  test.describe(`The search of the settings, ${locale}`, () => {
    test.use({ locale });
    test("finds every setting where it is", async ({ page }) => {
      test.setTimeout(120_000);
      await openSettings(page, settings);
      const input = page.getByRole("combobox", { name: field });
      const lost: string[] = [];
      for (const { id, card, label } of SETTINGS) {
        await input.fill(texts[label ?? card]);
        await page.locator(`[data-setting="${id}"]`).click();
        // Its card lights up first when the setting itself is still loading.
        const lit = page.locator(
          label
            ? ".studio-found:not(.studio-card)"
            : ".studio-card.studio-found",
        );
        await expect(lit)
          .toBeInViewport({ timeout: 2500 })
          .catch(() => lost.push(id));
        await page.evaluate(() =>
          document
            .querySelectorAll(".studio-found")
            .forEach((one) => one.classList.remove("studio-found")),
        );
      }
      expect(lost).toEqual([]);
    });
  });
