import { expect, test, type Page } from "@playwright/test";
import {
  installMockTauri,
  nativeCalls,
  releaseNative,
  type MockCapture,
  type MockUpdate,
} from "./support/mockTauri";

const recordings = (count: number): MockCapture[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `r${index}`,
    createdAtMs: 1_700_000_000_000 + index,
    durationMs: 2000,
    transcript: "Ada Lovelace wrote the first program.",
    error: null,
    language: "en",
  }));
const NEW: MockUpdate = {
  state: "ready",
  version: "0.2.0",
  notes: "Faster start.\n<b>Not a tag</b>",
};

const looks = async (page: Page) =>
  (await nativeCalls(page, "update_look")).length;
test.beforeEach(({ page }) =>
  page.addInitScript(() =>
    Object.defineProperty(navigator, "platform", { get: () => "Win32" }),
  ),
);

const nav = (page: Page, name: string) =>
  page.getByRole("navigation").getByRole("button", { name }).first();
async function openCard(page: Page) {
  await nav(page, "Settings").click();
  await page
    .getByRole("navigation", { name: "Parts of the settings" })
    .getByRole("button", { name: "Sonolect" })
    .click();
  return page.locator(".studio-card", {
    has: page.getByRole("heading", { name: "Updates", exact: true }),
  });
}

test.describe("updates", () => {
  test("asks once after some use, and looks only after a yes", async ({
    page,
  }) => {
    await page.clock.install();
    await installMockTauri(page, recordings(5), { keepSettings: true });
    await page.goto("/");
    const question = page.getByRole("region", {
      name: "May Sonolect look for updates every day?",
    });
    await expect(question).toBeVisible();
    await page.clock.runFor("03:00:00");
    expect(await looks(page)).toBe(0);
    await question.getByRole("button", { name: "Yes, every day" }).click();
    await expect(question).toBeHidden();
    await expect.poll(() => looks(page)).toBe(1);

    // Not again on the same day, and again on the next, also after a restart.
    await page.clock.runFor("03:00:00");
    expect(await looks(page)).toBe(1);
    await page.reload();
    await page.clock.runFor("00:02:00");
    expect(await looks(page)).toBe(0);
    await page.clock.runFor("22:00:00");
    expect(await looks(page)).toBe(1);
    await expect(question).toBeHidden();
  });

  test("a no is kept, and the settings can still look once", async ({
    page,
  }) => {
    await page.clock.install();
    await installMockTauri(page, recordings(5), { keepSettings: true });
    await page.goto("/");
    await page.getByRole("button", { name: "No, I look myself" }).click();
    await page.reload();
    await expect(page.getByText("Make room for your thoughts")).toBeVisible();
    await expect(page.getByText("May Sonolect look for updates")).toBeHidden();
    await page.clock.runFor("48:00:00");
    expect(await looks(page)).toBe(0);

    const card = await openCard(page);
    await expect(
      card.getByRole("checkbox", { name: /Look for updates every day/ }),
    ).not.toBeChecked();
    await card.getByRole("button", { name: "Look for updates now" }).click();
    await expect(card.getByRole("status")).toHaveText(
      "You have the newest version.",
    );
    await expect(card).toContainText("Last looked:");
  });

  test("fetches a new version, and restarts when nothing is going on", async ({
    page,
  }) => {
    await installMockTauri(page, recordings(1), {
      update: NEW,
      hold: ["update_look"],
    });
    await page.goto("/");
    const card = await openCard(page);
    const look = card.getByRole("button", { name: "Look for updates now" });
    await look.click();
    await expect(card.getByRole("progressbar")).toHaveAttribute("value", "40");
    await expect(look).toBeDisabled();
    await releaseNative(page, "update_look");
    await expect(card).toContainText("Sonolect 0.2.0 is ready");
    await card.getByText("What is new").click();
    // The notes are text, whatever is in them.
    await expect(card).toContainText("<b>Not a tag</b>");

    // Also from any other page.
    await nav(page, "Overview").click();
    await page.getByRole("button", { name: "Update to 0.2.0" }).click();
    const restart = card.getByRole("button", { name: "Restart and update" });
    await expect(restart).toBeInViewport();
    await restart.click();
    await expect
      .poll(async () => (await nativeCalls(page, "update_restart")).length)
      .toBe(1);
  });

  test("says why nothing came, and can be asked again", async ({ page }) => {
    await installMockTauri(page, recordings(1), {
      update: {
        fails:
          "The update is not signed with the key of Sonolect, so it was thrown away.",
      },
    });
    await page.goto("/");
    const card = await openCard(page);
    const look = card.getByRole("button", { name: "Look for updates now" });
    await look.click();
    await expect(card.getByRole("alert")).toContainText("not signed");
    await expect(card).not.toContainText("Last looked:");
    await expect(look).toBeEnabled();
  });
});
