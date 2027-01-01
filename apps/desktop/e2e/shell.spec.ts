import { expect, test, type Page } from "@playwright/test";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
} from "./support/mockTauri";
import { openSettings, pageButton } from "./support/navigate";

async function openOnWindows(page: Page) {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "platform", { get: () => "Win32" }),
  );
  await installMockTauri(page, []);
  await page.goto("/");
}

const lastView = async (page: Page) =>
  (await nativeCalls(page, "tray_update")).at(-1)?.args.view as
    { state: string; items: { id?: string; label?: string }[] } | undefined;

test.describe("Sonolect in Windows", () => {
  test("starts with Windows and hides the bubble when asked", async ({
    page,
  }) => {
    await openOnWindows(page);
    await openSettings(page, "windows");
    const card = page.getByRole("region", { name: "Sonolect in Windows" });
    const withWindows = card.getByLabel("Start with Windows");
    await expect(withWindows).toBeEnabled();
    await expect(withWindows).not.toBeChecked();
    await withWindows.click();
    await expect(withWindows).toBeChecked();

    await openSettings(page, "windows.sharing");
    const hideBubble = page
      .getByRole("region", { name: "Dictation bubble" })
      .getByLabel("Hide the bubble from screen sharing");
    await hideBubble.click();
    await expect(hideBubble).toBeChecked();
    expect(
      (await nativeCalls(page, "bubble_hide_from_sharing")).map(
        ({ args }) => args,
      ),
    ).toEqual([{ on: true }]);
  });

  test("keeps the choice for sounds and music", async ({ page }) => {
    await openOnWindows(page);
    await openSettings(page, "sounds");
    const card = page.getByRole("region", { name: "Sounds and music" });
    await expect(card.getByLabel("Leave them")).toBeChecked();
    await card.getByLabel("Pause what plays").check();
    await card.getByLabel("Play sounds while dictating").click();
    await expect(card.getByLabel("Volume")).toHaveCount(0);

    const saved = await page.evaluate(() =>
      window.localStorage.getItem("sonolect.dictation.v1"),
    );
    expect(JSON.parse(saved ?? "{}")).toMatchObject({
      mediaWhileDictating: "pause",
      sounds: false,
    });
  });

  test("shows words for scripts, and examples to copy", async ({ page }) => {
    await openOnWindows(page);
    await openSettings(page, "script");
    const card = page.getByRole("region", {
      name: "Control dictation from a script or another tool",
    });
    await card.getByText("The words, with examples").click();
    await expect(card.getByText("--copy-last", { exact: true })).toBeVisible();
    const program =
      "C:\\Users\\Ada\\AppData\\Local\\Sonolect\\sonolect_desktop.exe";
    await expect(
      card.getByText(`$sonolect = '${program}'`, { exact: false }),
    ).toBeVisible();
    await card
      .getByRole("button", { name: "Copy the example for Stream Deck" })
      .click();
    await expect(card.getByRole("status")).toHaveText(
      "The example for Stream Deck is copied.",
    );
    expect(
      (await nativeCalls(page, "copy_text")).map(({ args }) => args.text),
    ).toEqual([`"${program}" --toggle`]);
  });

  test("a second start opens the window for notes and is told so", async ({
    page,
  }) => {
    await openOnWindows(page);
    await expect.poll(async () => (await lastView(page))?.state).toBe("idle");
    const ask = (action: string, number: number) =>
      emitNativeEvent(page, "sonolect://tray/action", { action, number });
    await ask("notes", 1);
    await ask("language:German", 2);
    await ask("language:Klingon", 3);
    await expect
      .poll(async () =>
        (await nativeCalls(page, "command_answer")).map(({ args }) => args),
      )
      .toEqual([
        { number: 1, answer: "done" },
        { number: 2, answer: "done" },
        { number: 3, answer: "unknown" },
      ]);
    expect(await nativeCalls(page, "notes_window_show")).toHaveLength(1);
    // The large window stays where it is.
    expect(await nativeCalls(page, "bubble_open_main")).toHaveLength(0);
  });

  test("the tray says what it can do and opens the settings", async ({
    page,
  }) => {
    await openOnWindows(page);
    await expect.poll(async () => (await lastView(page))?.state).toBe("idle");
    const labels = (await lastView(page))!.items.map(({ label }) => label);
    expect(labels).toContain("Start dictation");
    expect(labels).toContain("Quit Sonolect");

    await emitNativeEvent(page, "sonolect://tray/action", "settings");
    await expect(pageButton(page, "settings")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await openSettings(page, "sounds");
    await expect(
      page.getByRole("region", { name: "Sounds and music" }),
    ).toBeVisible();
    expect(await nativeCalls(page, "bubble_open_main")).toHaveLength(1);
  });
});
