import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { de } from "../src/locales/de";
import { en } from "../src/locales/en";
import { es } from "../src/locales/es";
import { fr } from "../src/locales/fr";
import { it } from "../src/locales/it";
import { pt } from "../src/locales/pt";
import { faintThings } from "./support/contrast";
import { installMicrophone } from "./support/microphone";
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

  test("comes up on the screen of the active window, or of the mouse", async ({
    page,
  }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await openSettings(page);
    const screen = bubbleCard(page).getByLabel("On which screen");
    await expect(screen).toHaveValue("window");
    await screen.selectOption("mouse");
    await expect(screen).toHaveValue("mouse");
    expect((await nativeCalls(page, "bubble_put"))[0]?.args).toEqual({
      follows: "mouse",
    });
    // The edge stays, and does not take the choice along.
    const place = bubbleCard(page).getByLabel("Where the bubble sits");
    await expect(place).toHaveValue("bottom");
    await place.selectOption("left");
    await expect(screen).toHaveValue("mouse");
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

test.describe("A call in the bubble", () => {
  test("shows its time and a button that ends it", async ({ page }) => {
    await openBubble(page);
    await show(page, {
      phase: "call",
      dictation: false,
      startedAt: Date.now() - 65_000,
    });
    await expect(page.getByText("Call", { exact: true })).toBeVisible();
    await expect(page.locator(".bubble__timer")).toHaveText(/^1:0\d$/);
    // Nothing here throws the call away.
    await expect(page.getByRole("button", { name: "Cancel" })).toHaveCount(0);
    await page.getByRole("button", { name: "Stop recording" }).click();
    await expect.poll(() => said(page)).toContain("call-stop");
    await show(page, { phase: "callEnding", dictation: false });
    await expect(page.getByText("Writing down the call")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Stop recording" }),
    ).toHaveCount(0);
  });

  test("asks before it records, and whether a silent call is over", async ({
    page,
  }) => {
    await openBubble(page, 156);
    await show(page, {
      phase: "callNoticed",
      dictation: false,
      detail: "Meetings uses the microphone.",
      notice: { action: "Record it" },
    });
    await expect(page.getByText("Record this call?")).toBeVisible();
    await page.getByRole("button", { name: "Record it" }).click();
    await expect.poll(() => said(page)).toContain("notice");
    await show(page, {
      phase: "call",
      dictation: false,
      startedAt: Date.now() - 600_000,
      detail: "Nobody has spoken for a minute. Is the call over?",
      notice: { action: "Keep recording" },
    });
    await expect(
      page.getByRole("button", { name: "Keep recording" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Stop recording" }),
    ).toBeVisible();
  });
});

/** What the main window has the bubble show. */
const shown = async (page: Page) =>
  (await nativeCalls(page, "plugin:event|emit_to"))
    .map(({ args }) => args as { event: string; payload: { phase: string } })
    .filter(({ event }) => event === "sonolect://bubble/state")
    .at(-1)?.payload;

test.describe("What the bubble says once", () => {
  test("is a sentence with what helps, and can be dismissed", async ({
    page,
  }) => {
    await openBubble(page, 156);
    await show(page, {
      phase: "message",
      detail: "Another app uses Ctrl+Shift+M, so it does nothing in Sonolect.",
      notice: { action: "Change shortcut" },
    });
    await expect(page.getByText("Another app uses")).toBeInViewport({
      ratio: 1,
    });
    // Once the bubble has faded in.
    await expect.poll(() => faintThings(page)).toEqual([]);
    await page.getByRole("button", { name: "Change shortcut" }).click();
    await page.getByRole("button", { name: "Dismiss" }).click();
    await expect.poll(() => said(page)).toEqual(["notice", "cancel"]);
  });

  test("that the card is prepared, whole in every language", async ({
    page,
  }) => {
    await openBubble(page, 92);
    for (const [locale, texts] of Object.entries({ de, en, es, fr, it, pt })) {
      const detail = texts["bubble.preparingCard"]!;
      await show(page, {
        phase: "transcribing",
        startedAt: Date.now(),
        locale,
        detail,
      });
      const line = page.getByText(detail, { exact: true });
      await expect(line).toBeVisible();
      // The bubble has one line for it, and would end it with dots.
      expect
        .soft(
          await line.evaluate((one) => one.scrollWidth - one.clientWidth),
          locale,
        )
        .toBeLessThanOrEqual(0);
    }
  });

  test("a corrected word, as a question for who wants to be asked", async ({
    page,
  }) => {
    await openBubble(page, 92);
    const word = { phase: "learned", detail: "Sonolect" };
    await show(page, { ...word, asks: true });
    await expect(page.getByText("New word?")).toBeInViewport({ ratio: 1 });
    await expect.poll(() => faintThings(page)).toEqual([]);
    await page.getByRole("button", { name: "Remember" }).click();
    await show(page, word);
    await expect(page.getByText("Word learned")).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect
      .poll(() => said(page))
      .toEqual(["remember-words", "forget-words"]);
  });

  test("where Sonolect goes when its window is closed", async ({ page }) => {
    // Somebody new here.
    await installMockTauri(page, [], { keepSettings: true, models: [] });
    await page.goto("/");
    await expect.poll(() => shown(page)).toMatchObject({ phase: "idle" });
    // The native side has hidden the window.
    await emitNativeEvent(page, "sonolect://tray/action", "in-tray");
    await expect
      .poll(() => shown(page))
      .toMatchObject({
        phase: "message",
        detail:
          "Sonolect keeps running by the clock. To quit it, right-click its icon there.",
      });
    await emitNativeEvent(page, "sonolect://bubble/action", "cancel");
    await expect.poll(() => shown(page)).toMatchObject({ phase: "idle" });

    await page.reload();
    await expect.poll(() => shown(page)).toMatchObject({ phase: "idle" });
    await emitNativeEvent(page, "sonolect://tray/action", "in-tray");
    await page.waitForTimeout(300);
    expect(await shown(page)).toMatchObject({ phase: "idle" });
  });

  test("nothing about that to somebody who has used Sonolect before", async ({
    page,
  }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await expect.poll(() => shown(page)).toMatchObject({ phase: "idle" });
    await emitNativeEvent(page, "sonolect://tray/action", "in-tray");
    await page.waitForTimeout(300);
    expect(await shown(page)).toMatchObject({ phase: "idle" });
  });

  test("that a call is no longer recorded, and then the files", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      document.hasFocus = () => false;
    });
    await installMockTauri(page, [], {
      lostPage: { recording: false, call: true, files: true },
    });
    await page.goto("/");
    await expect
      .poll(() => shown(page))
      .toMatchObject({
        phase: "message",
        detail:
          "Sonolect started again, and your call is no longer being recorded. What came before is in the library.",
        notice: { action: "Open the Library" },
      });
    await emitNativeEvent(page, "sonolect://bubble/action", "cancel");
    await expect
      .poll(() => shown(page))
      .toMatchObject({
        phase: "message",
        detail:
          "Sonolect started again before all your files were transcribed. Add the unfinished ones again.",
      });
  });

  test("that the window crashed, and where the recording is", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      document.hasFocus = () => false;
    });
    await installMockTauri(page, [], { lostPage: { recording: true } });
    await page.goto("/");
    await expect
      .poll(() => shown(page))
      .toMatchObject({
        phase: "message",
        detail:
          "Sonolect stopped responding and started again. Your recording is in the library.",
        notice: { action: "Open the Library" },
      });
    await emitNativeEvent(page, "sonolect://bubble/action", "notice");
    await expect(
      page.getByRole("heading", { name: "Library", level: 1 }),
    ).toBeVisible();
    await expect.poll(() => shown(page)).toMatchObject({ phase: "idle" });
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

  test("says how long the last dictation took, and what the bubble said", async ({
    page,
    context,
  }) => {
    // Else the bubble asks for the microphone first, and that is in the list.
    await context.grantPermissions(["microphone"]);
    await installMicrophone(page);
    await installMockTauri(page, []);
    await page.goto("/");
    await openSettings(page);
    const card = page.getByRole("region", { name: "Problem report" });
    await card.getByText("What happened last").click();
    await expect(
      card.getByText("Nothing was dictated since Sonolect started."),
    ).toBeVisible();
    await expect(card.getByText("Nothing that you should know.")).toBeVisible();

    await emitNativeEvent(page, "sonolect://bubble/action", "toggle");
    await expect
      .poll(async () => (await nativeCalls(page, "capture_append")).length)
      .toBeGreaterThan(3);
    await emitNativeEvent(page, "sonolect://bubble/action", "finish");
    await expect(card.getByText(/^Your last dictation, /)).toBeVisible();
    const steps = card.locator("dl > div");
    await expect(steps.locator("dt")).toHaveText([
      "The microphone opened",
      "You spoke",
      "Sonolect waited for your last word",
      "The speech model wrote the rest",
      "Your rules and your dictionary were applied",
      "The text was put in its place",
      "You waited, from your last word to the end",
    ]);
    for (const time of await steps.locator("dd").allTextContents())
      expect(time).toMatch(/^\d+\.\d{1,2} s$/);
    const [logged] = await nativeCalls(page, "diagnostics_steps");
    expect(logged?.args).toMatchObject({ ended: "inserted" });
    expect(JSON.stringify(logged)).not.toContain("part");

    await emitNativeEvent(page, "sonolect://tray/action", "in-tray");
    await expect(card.locator("li")).toHaveCount(0);
    // A second time, and nothing is heard.
    await page.evaluate(() => {
      const { __TAURI_INTERNALS__: native } = window as unknown as {
        __TAURI_INTERNALS__: {
          invoke: (command: string, ...rest: unknown[]) => Promise<unknown>;
        };
      };
      const { invoke } = native;
      native.invoke = (command, ...rest) =>
        command === "capture_finish"
          ? Promise.resolve({ text: "", segments: [] })
          : invoke(command, ...rest);
    });
    await emitNativeEvent(page, "sonolect://bubble/action", "toggle");
    await page.waitForTimeout(900);
    await emitNativeEvent(page, "sonolect://bubble/action", "finish");
    await expect(card.locator("li").first()).toContainText(
      "No speech was detected",
    );
    expect(await faintThings(page)).toEqual([]);
  });

  test("shows the folder of the log, or says why not", async ({ page }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await openSettings(page);
    const card = page.getByRole("region", { name: "Problem report" });
    const open = card.getByRole("button", { name: "Open the log folder" });
    await open.click();
    await expect
      .poll(async () => await nativeCalls(page, "diagnostics_open_folder"))
      .toHaveLength(1);
    await expect(card.getByRole("alert")).toHaveCount(0);
    await page.evaluate(() => {
      const { __TAURI_INTERNALS__: native } = window as unknown as {
        __TAURI_INTERNALS__: { invoke: () => Promise<unknown> };
      };
      native.invoke = () =>
        Promise.reject("The folder of the log could not be opened.");
    });
    await open.click();
    await expect(card.getByRole("alert")).toHaveText(
      "The folder of the log could not be opened.",
    );
  });
});
