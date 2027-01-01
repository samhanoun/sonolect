import { expect, test, type Page } from "@playwright/test";
import { installMockTauri } from "./support/mockTauri";
import { openPage, pageButton } from "./support/navigate";

/** Sonolect on Windows, as the user left it. */
async function open(page: Page, saved: Record<string, string> = {}) {
  await installMockTauri(page, [], {
    keepSettings: true,
    update: { state: "ready", version: "99.0.0", notes: "Faster start." },
  });
  await page.addInitScript((saved) => {
    Object.defineProperty(navigator, "platform", { get: () => "Win32" });
    for (const [name, value] of Object.entries(saved))
      localStorage.setItem(`sonolect.${name}`, value);
  }, saved);
  await page.goto("/");
  await expect(menu(page)).toBeVisible();
}

const menu = (page: Page) => page.locator(".studio-sidebar");
const names = (page: Page) => menu(page).locator(".studio-nav-name");
const width = async (page: Page) => (await menu(page).boundingBox())!.width;

/** The buttons that tell nobody with a mouse what they are. */
const unnamed = (page: Page) =>
  menu(page).evaluate((menu) =>
    [...menu.querySelectorAll("button:not([hidden]), label")]
      .filter((one) => !one.getAttribute("title"))
      .map((one) => one.textContent),
  );

test.describe("The menu", () => {
  test("keeps to its icons as the user left it, and names them", async ({
    page,
  }) => {
    await open(page);
    const wide = await width(page);
    await menu(page).getByRole("button", { name: "Show icons only" }).click();
    await expect.poll(() => width(page)).toBeLessThan(wide / 2);
    expect(await unnamed(page)).toEqual([]);

    await page.reload();
    await expect.poll(() => width(page)).toBeLessThan(wide / 2);
    await menu(page).getByRole("button", { name: "Show names" }).click();
    await expect.poll(() => width(page)).toBe(wide);
    await expect(names(page).first()).toHaveCSS("opacity", "1");
  });

  test("beside the settings its icons have names, and say what goes on", async ({
    page,
  }) => {
    await page.clock.install();
    await open(page, {
      updates: JSON.stringify({ daily: true, answeredAt: 1, found: "99.0.0" }),
    });
    await page.clock.runFor("00:02:00");
    await page.getByRole("button", { name: "Later" }).click();
    await openPage(page, "settings");
    // A click on it restarts Sonolect: it has to say so.
    await expect(
      menu(page).getByRole("button", { name: "Update to 99.0.0" }),
    ).toHaveAttribute("title", "Update to 99.0.0");
    expect(await unnamed(page)).toEqual([]);

    const mode = menu(page).getByLabel("Processing mode");
    await expect(mode).toHaveAccessibleDescription(/stay on this device/);
    await mode.selectOption("cloud");
    await expect(mode).toHaveAccessibleDescription(/your selected provider/);
  });

  test("has its names in the window as it opens, with the largest texts", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1200, height: 800 });
    await open(page, { textSize: "150" });
    await expect(names(page).first()).toHaveCSS("opacity", "1");
    for (const shown of [
      menu(page).getByRole("button", { name: /^Dictate/ }),
      pageButton(page, "settings"),
      menu(page).getByLabel("Processing mode"),
    ])
      await expect(shown).toBeInViewport({ ratio: 1 });
  });

  test("keeps to its icons by itself in a small window", async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 700 });
    await open(page, { textSize: "150" });
    await expect(names(page).first()).toHaveCSS("opacity", "0");
    // 60 px, half as large again.
    expect(await width(page)).toBe(90);
    expect(await unnamed(page)).toEqual([]);
    const column = (await page.locator(".studio-column").boundingBox())!;
    expect(column.x).toBe(90);
  });

  test("a long shortcut leaves the button its name", async ({ page }) => {
    await open(page, {
      locale: "de",
      shortcuts: JSON.stringify({ toggle: "Middle Mouse" }),
    });
    const button = menu(page).locator(".studio-new-recording");
    await expect(button.locator("kbd")).toContainText(/maus/i);
    const cut = await button.evaluate((button) =>
      [button, ...button.children]
        .filter((one) => one.scrollWidth > one.clientWidth + 1)
        .map((one) => one.className || one.tagName),
    );
    expect(cut).toEqual([]);
  });
});
