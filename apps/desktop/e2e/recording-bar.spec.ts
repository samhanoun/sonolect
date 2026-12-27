import { expect, test, type Page } from "@playwright/test";
import {
  installMicrophone,
  microphoneIsLoud,
  unplugMicrophone,
} from "./support/microphone";
import {
  installMockTauri,
  nativeCalls,
  pressShortcut,
} from "./support/mockTauri";

const bar = (page: Page) => page.locator(".studio-recording-dock");
const notice = (page: Page) => bar(page).locator(".studio-dock-notice");

/** How high the bars of the level are, the loudest one. */
const loudest = (page: Page) =>
  bar(page)
    .locator(".studio-dock-level i")
    .evaluateAll((bars) =>
      Math.max(
        ...bars.map((bar) =>
          Number((bar as HTMLElement).style.getPropertyValue("--level")),
        ),
      ),
    );

async function record(page: Page) {
  await page.goto("/");
  await page.locator(".studio-new-recording").click();
  await expect(bar(page)).toContainText("Listening…");
}

test.describe("the recording bar", () => {
  test("shows that one is heard, and says when the microphone is muted", async ({
    page,
  }) => {
    await installMicrophone(page);
    await installMockTauri(page, []);
    await record(page);
    await expect.poll(() => loudest(page)).toBeGreaterThan(0.2);
    await expect(notice(page)).toHaveCount(0);

    await microphoneIsLoud(page, false);
    await expect.poll(() => loudest(page)).toBeLessThan(0.05);
    await expect(notice(page)).toHaveText(
      "The microphone gives no sound at all. Is it muted?",
      { timeout: 15_000 },
    );
    await expect(
      bar(page).getByRole("button", { name: "Choose a microphone" }),
    ).toBeVisible();
    // It goes on, and the notice goes as soon as there is a voice again.
    await microphoneIsLoud(page, true);
    await expect(notice(page)).toHaveCount(0);
    await expect(bar(page)).toContainText("Listening…");
    expect(await nativeCalls(page, "capture_finish")).toHaveLength(0);
  });

  test("keeps and writes what was said when the microphone goes away", async ({
    page,
  }) => {
    await installMicrophone(page);
    await installMockTauri(page, []);
    await record(page);
    await expect(bar(page).locator(".studio-dock-live")).toContainText(
      "Part 1.",
      { timeout: 15_000 },
    );
    await unplugMicrophone(page);
    await expect(bar(page)).toContainText("Your words are ready");
    await expect(notice(page)).toHaveText(
      "The microphone stopped. What you said before is kept.",
    );
    expect(await nativeCalls(page, "capture_finish")).toHaveLength(1);
    await bar(page).getByRole("button", { name: "Dismiss" }).click();
    await expect(bar(page)).toHaveCount(0);
    // The next one is not told about it.
    await page.locator(".studio-new-recording").click();
    await expect(bar(page)).toContainText("Listening…");
    await expect(notice(page)).toHaveCount(0);
  });

  test("lets the sound of the computer be silent", async ({ page }) => {
    await installMicrophone(page, false);
    await installMockTauri(page, [], {
      systemAudio: true,
      speechFails: "The speech engine stopped.",
    });
    // Shortcuts that every system has a hotkey for.
    await page.addInitScript(() =>
      localStorage.setItem(
        "sonolect.shortcuts",
        JSON.stringify({
          toggle: "CommandOrControl+Shift+M",
          pushToTalk: "CommandOrControl+Shift+Space",
        }),
      ),
    );
    await page.goto("/");
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Settings" })
      .click();
    await page.getByLabel("Record from").selectOption("system");
    // A dictation into another app takes the microphone all the same. It was
    // muted, and nothing came of it.
    await pressShortcut(page, "toggle", "Pressed", false);
    await expect(notice(page)).toHaveText(
      "The microphone gives no sound at all. Is it muted?",
      { timeout: 15_000 },
    );
    await pressShortcut(page, "toggle", "Released", false);
    await pressShortcut(page, "toggle", "Pressed", false);
    await expect(bar(page)).toContainText("The speech engine stopped.");
    await page.locator(".studio-new-recording").click();
    await expect(bar(page)).toContainText("Recording computer sound…");
    await expect(notice(page)).toHaveCount(0);
    await expect(bar(page).locator(".studio-dock-level")).toBeVisible();
    await page.waitForTimeout(4_000);
    await expect(notice(page)).toHaveCount(0);
  });
});
