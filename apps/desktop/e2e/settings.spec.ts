import { expect, test, type Page } from "@playwright/test";
import { en } from "../src/locales/en";
import { fr } from "../src/locales/fr";
import {
  GROUP_TEXTS,
  SETTINGS,
  SETTINGS_GROUPS,
  type SettingsGroup,
} from "../src/settingsIndex";
import { installMockTauri } from "./support/mockTauri";
import { groupButton, openPage, openSettings } from "./support/navigate";

const WINDOWS = {
  sync: true,
  graphicsCards: {
    names: ["Example RTX"],
    chosen: "Example RTX",
    problem: null,
  },
};

/** The settings of the app on Windows, where most of them are. */
async function open(page: Page) {
  await installMockTauri(page, [], WINDOWS);
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "platform", { get: () => "Win32" }),
  );
  await page.goto("/");
  await openPage(page, "settings");
}

/** The group of `id`, a card or a setting. */
const groupOf = (id: string) => SETTINGS.find((one) => one.id === id)!.group;
/** What a group is called, in the list and above its cards. */
const titleOf = (group: SettingsGroup) => en[GROUP_TEXTS[group].title];
const groups = (page: Page) =>
  page.getByRole("navigation", { name: "Parts of the settings" });
const current = (page: Page) =>
  page.locator("[data-settings-group][aria-current]");
const results = (page: Page) => page.locator("[data-setting]");
const search = (page: Page) =>
  page.getByRole("combobox", { name: "Search the settings" });

test.describe("Settings in groups", () => {
  test("the list leads to every group, and follows the page", async ({
    page,
  }) => {
    await open(page);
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
    await open(page);
    const group = groupOf("shortcuts");
    // The first group is open without having been left.
    expect(group).not.toBe(SETTINGS_GROUPS[0]);
    await openSettings(page, "shortcuts");
    await openPage(page, "library");
    await expect(page.locator(".studio-main")).toHaveJSProperty("scrollTop", 0);
    await openPage(page, "settings");
    await expect(current(page)).toHaveText(titleOf(group));
    await expect(
      page.getByRole("heading", { level: 2, name: titleOf(group) }),
    ).toBeInViewport();
  });

  test("a word finds a setting, with the keyboard only", async ({ page }) => {
    await open(page);
    await search(page).focus();
    await page.keyboard.type("start with win");
    const option = results(page).first();
    await expect(option).toContainText("Start with Windows");
    await expect(option).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    const box = page.getByRole("checkbox", { name: /Start with Windows/ });
    await expect(box).toBeInViewport();
    await expect(box).toBeFocused();
    await expect(current(page)).toHaveText(titleOf(groupOf("windows.start")));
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
    await open(page);
    await openPage(page, "models");
    await page.getByRole("button", { name: "Manage local model" }).click();
    await expect(page.locator(".studio-found")).toBeInViewport();
    await expect(current(page)).toHaveText(titleOf(groupOf("model")));
    // From a window over the page, too.
    await page.keyboard.press("?");
    await page
      .getByRole("button", { name: "Change them in the settings" })
      .click();
    await expect(current(page)).toHaveText(titleOf(groupOf("shortcuts")));
  });

  test("in a narrow window the groups are a row above the page", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 900, height: 700 });
    await open(page);
    const last = SETTINGS_GROUPS.at(-1)!;
    await groupButton(page, last).click();
    await expect(groupButton(page, last)).toBeInViewport();
    const list = (await groups(page).boundingBox())!;
    const title = (await page
      .getByRole("heading", { level: 2, name: titleOf(last) })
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

for (const [locale, texts, field] of [
  ["en-US", en, "Search the settings"],
  ["fr-FR", fr, "Chercher dans les réglages"],
] as const)
  test.describe(`The search of the settings, ${locale}`, () => {
    test.use({ locale });
    test("finds every setting where it is", async ({ page }) => {
      test.setTimeout(120_000);
      await open(page);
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
