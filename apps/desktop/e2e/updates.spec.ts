import { expect, test, type Page } from "@playwright/test";
import { installMicrophone } from "./support/microphone";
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
/** Newer than any release: the page compares it with its own version. */
const NEW: MockUpdate = {
  state: "ready",
  version: "99.0.0",
  notes: "Faster start.\n<b>Not a tag</b>",
};

const looks = async (page: Page) =>
  (await nativeCalls(page, "update_look")).length;
const restarts = async (page: Page) =>
  (await nativeCalls(page, "update_restart")).length;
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
    await expect(card).toContainText("Sonolect 99.0.0 is ready");
    await card.getByText("What is new").click();
    // The notes are text, whatever is in them.
    await expect(card).toContainText("<b>Not a tag</b>");

    await card.getByRole("button", { name: "Restart and update" }).click();
    await expect.poll(() => restarts(page)).toBe(1);
  });

  test("shows a new version by itself, and one click brings it", async ({
    page,
  }) => {
    await page.clock.install();
    await installMockTauri(page, recordings(5), {
      update: NEW,
      keepSettings: true,
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Yes, every day" }).click();
    const notice = page.getByRole("region", {
      name: "Sonolect 99.0.0 is ready",
    });
    await expect(notice).toBeInViewport();
    // On every page, not only where it was found.
    await nav(page, "Library").click();
    await expect(notice).toBeInViewport();
    await notice.getByText("What is new").click();
    await expect(notice).toContainText("<b>Not a tag</b>");

    const update = notice.getByRole("button", { name: "Update now" });
    // For a screen reader, which has to know the place before it is filled.
    const heard = page.locator(".studio-update-heard");
    await expect(heard).toHaveText("Sonolect 99.0.0 is ready");
    await update.click();
    await expect(notice).toContainText("Updating.");
    await expect(heard).toContainText("Updating.");
    await expect(update).toBeDisabled();
    expect(await restarts(page)).toBe(1);
  });

  test("can wait, and stays one click away", async ({ page }) => {
    await page.clock.install();
    await installMockTauri(page, recordings(5), {
      update: NEW,
      keepSettings: true,
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Yes, every day" }).click();
    const notice = page.getByRole("region", {
      name: "Sonolect 99.0.0 is ready",
    });
    await notice.getByRole("button", { name: "Later" }).click();
    await expect(notice).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Update to 99.0.0" }),
    ).toBeFocused();
    expect(await restarts(page)).toBe(0);

    // The computer was switched off before it was installed: it is looked for
    // again at the next start, and not a day later.
    await page.reload();
    await page.clock.runFor("00:02:00");
    expect(await looks(page)).toBe(1);
    await notice.getByRole("button", { name: "Later" }).click();
    await page.getByRole("button", { name: "Update to 99.0.0" }).click();
    await expect.poll(() => restarts(page)).toBe(1);
  });

  test("never ends a recording", async ({ page }) => {
    await installMicrophone(page);
    await installMockTauri(page, recordings(1), { update: NEW });
    await page.goto("/");
    const card = await openCard(page);
    await card.getByRole("button", { name: "Look for updates now" }).click();
    const notice = page.getByRole("region", {
      name: "Sonolect 99.0.0 is ready",
    });
    await expect(notice).toBeVisible();
    await page.getByRole("button", { name: /New dictation/ }).click();
    await expect(notice).toContainText(
      "Sonolect can restart once what it is working on is done",
    );
    await expect(
      notice.getByRole("button", { name: "Update now" }),
    ).toBeDisabled();
    // The button in the sidebar only shows what it waits for.
    await page.getByRole("button", { name: "Update to 99.0.0" }).click();
    await expect(
      card.getByRole("button", { name: "Restart and update" }),
    ).toBeInViewport();
    expect(await restarts(page)).toBe(0);
  });

  test("is in view wherever the page is scrolled to", async ({ page }) => {
    await page.clock.install();
    await installMockTauri(page, recordings(60), {
      update: NEW,
      keepSettings: true,
      hold: ["update_look"],
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Yes, every day" }).click();
    await nav(page, "Library").click();
    const main = page.locator(".studio-main");
    await expect(main.getByText("Ada Lovelace").nth(20)).toBeAttached();
    await main.evaluate((view) => view.scrollTo(0, 1500));
    const from = await main.evaluate((view) => view.scrollTop);
    expect(from).toBeGreaterThan(300);
    await releaseNative(page, "update_look");
    await expect(
      page.getByRole("region", { name: "Sonolect 99.0.0 is ready" }),
    ).toBeInViewport({ ratio: 1 });
  });

  test("says so when an update did not come, and tries again", async ({
    page,
  }) => {
    await installMockTauri(page, recordings(1), {
      update: NEW,
      updateFailed: "99.0.0",
    });
    await page.goto("/");
    const failed = page.getByRole("region", {
      name: "Sonolect 99.0.0 was not installed",
    });
    await expect(failed).toContainText("nothing was lost");
    expect(await looks(page)).toBe(0);
    await failed.getByRole("button", { name: "Try again" }).click();
    const notice = page.getByRole("region", {
      name: "Sonolect 99.0.0 is ready",
    });
    // It still says where else the version can be had.
    await expect(notice).toContainText("github.com/samhanoun/sonolect");
    await notice.getByRole("button", { name: "Update now" }).click();
    await expect.poll(() => restarts(page)).toBe(1);
  });

  test("no longer offers what did not come once it is withdrawn", async ({
    page,
  }) => {
    await installMockTauri(page, recordings(1), {
      update: { state: "newest" },
      updateFailed: NEW.version,
    });
    await page.goto("/");
    const failed = page.getByRole("region", {
      name: "Sonolect 99.0.0 was not installed",
    });
    await failed.getByRole("button", { name: "Try again" }).click();
    await expect(failed).toBeHidden();
    await expect(page.getByText("You have the newest version.")).toBeVisible();
  });

  test("looks again within the hour without internet at the start", async ({
    page,
  }) => {
    await page.clock.install();
    await installMockTauri(page, recordings(1), {
      update: { fails: "The update could not be fetched." },
    });
    // Found ten hours ago, and the computer was switched off since.
    await page.addInitScript(() => {
      const answeredAt = Date.now() - 10 * 60 * 60 * 1000;
      const kept = { daily: true, answeredAt, found: "99.0.0" };
      localStorage.setItem("sonolect.updates", JSON.stringify(kept));
    });
    await page.goto("/");
    await page.clock.runFor("00:02:00");
    expect(await looks(page)).toBe(1);
    await page.clock.runFor("01:00:00");
    expect(await looks(page)).toBe(2);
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
