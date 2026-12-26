import { expect, test, type Page } from "@playwright/test";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
} from "./support/mockTauri";

function nav(page: Page, name: string) {
  return page.getByRole("navigation").getByRole("button", { name }).first();
}

/** The first recording of the fake recorder. */
const CAPTURE = /^1700000000001-/;

/** What the engine on a graphics card says of the piece being spoken. */
async function preview(page: Page, startMs: number, text: string) {
  const sent = await nativeCalls(page, "capture_append");
  const { capture: captureId } = sent[0]!.args as { capture: string };
  expect(captureId).toMatch(CAPTURE);
  await emitNativeEvent(page, "capture-preview", { captureId, startMs, text });
}

const BUBBLE_STATE = "sonolect://bubble/state";

test.describe("words while they are spoken", () => {
  test("are dimmer in the Studio until their piece is final", async ({
    page,
  }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await nav(page, "Transcribe").click();
    await page.getByRole("button", { name: "Record to add text" }).click();
    await expect
      .poll(async () => (await nativeCalls(page, "capture_append")).length)
      .toBeGreaterThan(0);

    const live = page.locator(".studio-live-text");
    const open = live.locator(".live-provisional");
    await preview(page, 0, "The train leaves");
    await expect(open).toHaveText("The train leaves");
    await expect(page.locator(".studio-dock-live")).toHaveText(
      "The train leaves",
    );
    // The fake recorder answers after three seconds: that text wins.
    await expect(live).toContainText("Part 1.", { timeout: 15_000 });
    await expect(open).toHaveCount(0);
    await preview(page, 0, "The train leaves at");
    await preview(page, 60_000, "from the main station");
    await expect(live.locator("p")).toContainText(
      /^Part 1\. .*from the main station$/,
    );
    await expect(open).toHaveCSS("opacity", "0.68");

    // Nothing provisional is part of the result.
    await page.getByRole("button", { name: "Stop recording" }).click();
    await expect(live).toHaveCount(0);
    await expect(page.getByLabel("Transcript editor")).toHaveValue(
      /^Part 1\.[^a-z]*(Part \d\.\s*)*$/,
    );
  });

  test("the bubble shows as many of them as the user wants", async ({
    page,
  }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await nav(page, "Settings").click();
    const words = page.getByLabel("Words while you speak");
    await expect(words).toHaveValue("line");
    const told = async () =>
      (await nativeCalls(page, "set_dictation_options")).at(-1)?.args;
    await words.selectOption("off");
    await expect.poll(told).toMatchObject({ options: { hidesWords: true } });
    await words.selectOption("panel");
    await expect.poll(told).toMatchObject({ options: { hidesWords: false } });
    const saved = await page.evaluate(() =>
      window.localStorage.getItem("sonolect.dictation.v1"),
    );
    expect(JSON.parse(saved ?? "{}")).toMatchObject({ bubbleText: "panel" });
    // Without a bubble there is nothing to choose.
    await page.getByLabel("Show the bubble").selectOption("off");
    await expect(words).toBeDisabled();
  });

  test("the panel always shows the newest line", async ({ page }) => {
    await installMockTauri(page, []);
    await page.setViewportSize({ width: 380, height: 132 });
    await page.goto("/?window=recorder");
    await expect(page.locator(".bubble")).toBeVisible();
    const state = {
      phase: "listening",
      startedAt: Date.now(),
      hotkey: "Ctrl+Shift+M",
      locale: "en",
      dictation: true,
    };
    const final = "The train leaves from the main station at noon. ".repeat(4);
    const open = "We should be there a little earlier to find our seats";
    await emitNativeEvent(page, BUBBLE_STATE, {
      ...state,
      detail: final + open,
      provisional: open.length,
      panel: true,
    });
    const panel = page.locator(".bubble__detail--panel");
    const newest = panel.locator(".live-provisional");
    await expect(newest).toHaveText(open);
    // One text that goes on, not a column of its own.
    await expect(newest).toHaveCSS("display", "inline");
    const box = (await panel.boundingBox())!;
    const last = (await newest.boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual(box.y + box.height);
    expect(box.y + box.height).toBeLessThanOrEqual(132);

    await emitNativeEvent(page, BUBBLE_STATE, {
      ...state,
      detail: "One line only",
    });
    await expect(panel).toHaveCount(0);
    await expect(page.locator(".bubble__detail")).toHaveText("One line only");
  });

  test("the pill stays where it is when the panel fills", async ({ page }) => {
    await installMockTauri(page, []);
    await page.setViewportSize({ width: 380, height: 132 });
    await page.goto("/?window=recorder");
    await expect(page.locator(".bubble")).toBeVisible();
    const state = {
      phase: "listening",
      startedAt: Date.now(),
      hotkey: "Ctrl+Shift+M",
      locale: "en",
      dictation: true,
      panel: true,
    };
    const pill = page.locator(".bubble--active");
    for (const edge of ["bottom", "top", "left", "right"]) {
      await emitNativeEvent(page, BUBBLE_STATE, { ...state, edge });
      await expect(page.locator("html")).toHaveAttribute("data-edge", edge);
      await expect(page.locator(".bubble__detail--panel")).toHaveCount(0);
      const before = await pill.evaluate((one) => [
        (one as HTMLElement).offsetLeft,
        (one as HTMLElement).offsetTop,
      ]);
      await emitNativeEvent(page, BUBBLE_STATE, {
        ...state,
        edge,
        detail: "We should be there a little earlier. ".repeat(5),
      });
      await expect(page.locator(".bubble__detail--panel")).toBeVisible();
      const after = await pill.evaluate((one) => [
        (one as HTMLElement).offsetLeft,
        (one as HTMLElement).offsetTop,
      ]);
      expect(after, edge).toEqual(before);
    }
  });
});
