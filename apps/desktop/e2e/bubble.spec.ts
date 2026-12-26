import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { faintThings } from "./support/contrast";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
} from "./support/mockTauri";

const openSettings = (page: Page) =>
  page
    .getByRole("navigation")
    .getByRole("button", { name: "Settings", exact: true })
    .click();

const bubbleCard = (page: Page) =>
  page.getByRole("region", { name: "Dictation bubble" });

/** What the bubble's own window told the main one. */
const said = async (page: Page) =>
  (await nativeCalls(page, "plugin:event|emit_to"))
    .map(({ args }) => args as { event: string; payload: unknown })
    .filter(({ event }) => event === "sonolect://bubble/action")
    .map(({ payload }) => payload);

/** The bubble in its own window, as large as the native side makes it. */
async function openBubble(page: Page, height = 92) {
  await page.setViewportSize(
    height === 40 ? { width: 132, height } : { width: 300, height },
  );
  await installMockTauri(page, []);
  await page.goto("/?window=recorder");
  await expect
    .poll(async () => (await nativeCalls(page, "plugin:event|emit_to")).length)
    .toBeGreaterThan(0);
}

const show = (page: Page, state: object) =>
  emitNativeEvent(page, "sonolect://bubble/state", {
    phase: "idle",
    startedAt: null,
    detail: null,
    hotkey: "Ctrl+Shift+M",
    locale: "en",
    dictation: true,
    ...state,
  });

test.describe("The bubble", () => {
  test("goes to the edge chosen in the settings", async ({ page }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await openSettings(page);
    const place = bubbleCard(page).getByLabel("Where the bubble sits");
    await expect(place).toHaveValue("bottom");
    await expect(place.locator("option")).toHaveCount(4);
    await place.selectOption("top");
    await expect(place).toHaveValue("top");
    expect((await nativeCalls(page, "bubble_put"))[0]?.args).toEqual({
      edge: "top",
    });

    // Dragged meanwhile: said as it is, and an edge puts it back.
    await emitNativeEvent(page, "sonolect://bubble/action", "drag");
    await emitNativeEvent(page, "sonolect://bubble/action", "drop");
    await expect(place).toHaveValue("own");
    await expect(place.locator("option:checked")).toHaveText(
      "Where you dragged it",
    );
    await place.selectOption("bottom");
    await expect(place.locator("option")).toHaveCount(4);
  });

  test("has no place to choose where windows cannot be placed", async ({
    page,
  }) => {
    await installMockTauri(page, [], { placesWindows: false });
    await page.goto("/");
    await openSettings(page);
    await expect(bubbleCard(page).getByLabel("Show the bubble")).toBeVisible();
    await expect
      .poll(async () => (await nativeCalls(page, "bubble_place")).length)
      .toBeGreaterThan(0);
    await expect(
      bubbleCard(page).getByLabel("Where the bubble sits"),
    ).toHaveCount(0);
  });

  test("is hidden for an hour from its menu, and called back", async ({
    page,
  }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await openSettings(page);
    await emitNativeEvent(page, "sonolect://bubble/action", "menu");
    await expect
      .poll(async () => (await nativeCalls(page, "bubble_menu")).length)
      .toBe(1);
    await emitNativeEvent(page, "sonolect://tray/action", "hide-bubble");
    const hidden = bubbleCard(page).getByRole("status");
    await expect(hidden).toContainText(/The bubble is hidden until \d+:\d\d/);
    await hidden.getByRole("button", { name: "Show it again" }).click();
    await expect(hidden).toHaveCount(0);
  });

  test("keeps the pill on the side of its window the bubble sits on", async ({
    page,
  }) => {
    // Without the way it comes in: only where it rests is measured.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openBubble(page);
    const pill = page.locator(".bubble");
    const middle = async () => {
      const box = (await pill.boundingBox())!;
      return {
        x: Math.round(box.x),
        y: Math.round(box.y + box.height / 2),
        right: Math.round(300 - box.x - box.width),
      };
    };
    // bubble_place.rs counts on 30 from the top at the sides.
    await show(page, { phase: "listening", startedAt: Date.now() });
    for (const edge of ["left", "right", "top"]) {
      await show(page, { phase: "listening", startedAt: Date.now(), edge });
      await expect(page.locator("html")).toHaveAttribute("data-edge", edge);
      await expect.poll(async () => (await middle()).y).toBe(30);
      const { x, right } = await middle();
      if (edge === "left") expect(x).toBe(8);
      if (edge === "right") expect(right).toBe(8);
      if (edge === "top") expect(x).toBe(right);
    }
    await page.setViewportSize({ width: 132, height: 40 });
    for (const edge of ["left", "right", "top", "bottom"]) {
      await show(page, { edge });
      await expect(page.locator("html")).toHaveAttribute("data-edge", edge);
      // And on 20 for the small pill.
      await expect.poll(async () => (await middle()).y).toBe(20);
      const box = (await pill.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(132);
    }
  });

  test("tells a click, a drag and a right click apart", async ({ page }) => {
    await openBubble(page, 40);
    await show(page, { movable: true });
    const pill = page.getByRole("button", { name: /Start dictation/ });
    await pill.click();
    await pill.click({ button: "right" });
    await expect.poll(() => said(page)).toEqual(["toggle", "menu"]);

    await pill.hover();
    await page.mouse.down();
    await page.mouse.move(80, 22, { steps: 4 });
    await page.mouse.move(20, 22, { steps: 4 });
    await page.mouse.up();
    await expect
      .poll(() => said(page))
      .toEqual(["toggle", "menu", "drag", "drop"]);
    await pill.click();
    await expect
      .poll(() => said(page))
      .toEqual(["toggle", "menu", "drag", "drop", "toggle"]);
  });

  test("stays where it is when it cannot be moved", async ({ page }) => {
    await openBubble(page, 40);
    await show(page, { movable: false });
    await page.locator(".bubble").hover();
    await page.mouse.down();
    await page.mouse.move(20, 22, { steps: 4 });
    await page.mouse.up();
    await page.locator(".bubble").click();
    await expect.poll(async () => (await said(page)).at(-1)).toBe("toggle");
    expect(await said(page)).not.toContain("drag");
  });
});

test.describe("The problem report", () => {
  test("is read first, then copied, saved or deleted", async ({ page }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await openSettings(page);
    const card = page.getByRole("region", { name: "Problem report" });
    await expect(card.getByRole("button", { name: "Copy" })).toHaveCount(0);
    const show = card.getByRole("button", { name: "Show the report" });
    await expect(show).toHaveAttribute("aria-expanded", "false");
    await show.click();
    const text = card.getByLabel("Report", { exact: true });
    await expect(text).toHaveValue(/speech model loaded/);
    await expect(text).not.toBeEditable();
    expect(await faintThings(page)).toEqual([]);

    // The native side has the clipboard, and here it is not there.
    await card.getByRole("button", { name: "Copy" }).click();
    await expect(card.getByRole("status")).toHaveText("The report is copied.");
    expect((await nativeCalls(page, "copy_text"))[0]?.args).toEqual({
      text: await text.inputValue(),
    });

    const saving = page.waitForEvent("download");
    await card.getByRole("button", { name: "Save as a file" }).click();
    const file = await saving;
    expect(file.suggestedFilename()).toBe("sonolect-report-2026-11-20.txt");
    expect(await readFile(await file.path(), "utf8")).toBe(
      await text.inputValue(),
    );

    await card.getByRole("button", { name: "Delete the log" }).click();
    await expect(card.getByRole("status")).toHaveText("The log is deleted.");
    await expect(text).not.toHaveValue(/speech model loaded/);
    await card.getByRole("button", { name: "Hide the report" }).click();
    await expect(text).toHaveCount(0);
  });
});
