import { expect, test, type Page } from "@playwright/test";
import { installMockTauri, nativeCalls } from "./support/mockTauri";

const card = (page: Page) => page.getByRole("region", { name: "AI tools" });

test.describe("AI tools that read the library", () => {
  test("are let in only when the user says so", async ({ page }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Settings", exact: true })
      .click();
    const enabled = card(page).getByLabel("Let AI tools read my library");
    await expect(enabled).not.toBeChecked();
    await expect(card(page).getByText("--mcp")).toHaveCount(0);

    await enabled.click();
    await expect(enabled).toBeChecked();
    await expect(card(page).getByText("--mcp")).toBeVisible();
    await expect(card(page).getByText("Example assistant")).toBeVisible();
    // Dictations hold messages and emails: a step of its own.
    const dictations = card(page).getByLabel("Dictations too");
    await expect(dictations).not.toBeChecked();
    await dictations.click();
    await expect(dictations).toBeChecked();
    expect(
      (await nativeCalls(page, "set_ai_tools")).map(({ args }) => args),
    ).toEqual([
      { settings: { enabled: true, dictations: false } },
      { settings: { enabled: true, dictations: true } },
    ]);

    await enabled.click();
    await expect(card(page).getByText("--mcp")).toHaveCount(0);
  });
});
