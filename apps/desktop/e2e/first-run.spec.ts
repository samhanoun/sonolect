import { expect, test, type Page } from "@playwright/test";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
  releaseNative,
} from "./support/mockTauri";

type Options = NonNullable<Parameters<typeof installMockTauri>[2]>;

const KEYS = "CommandOrControl+Win";
const CARD = {
  names: ["Example RTX"],
  chosen: "Example RTX",
  problem: null,
};

/** Sonolect on a computer with Windows where it was never used. */
async function openNew(page: Page, options: Options = {}) {
  await installMockTauri(page, [], {
    models: [],
    keepSettings: true,
    ...options,
  });
  await onWindows(page);
  await page.goto("/");
}

const onWindows = (page: Page) =>
  page.addInitScript(() => {
    Object.defineProperty(navigator, "platform", { get: () => "Win32" });
    Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 4 });
  });

const steps = (page: Page) => page.getByRole("navigation").getByRole("button");
const current = (page: Page) => page.locator('[aria-current="step"]');
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const go = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
const press = (page: Page, state: "down" | "up", atMs: number) =>
  emitNativeEvent(page, "sonolect://shortcut", {
    accelerator: KEYS,
    state,
    atMs,
  });
const saved = (page: Page, key: string) =>
  page.evaluate((key) => localStorage.getItem(`sonolect.${key}`), key);

test.describe("First steps", () => {
  test("lead a new user to a dictation that works", async ({ page }) => {
    await openNew(page, {
      graphicsCards: CARD,
      hold: ["download_local_model"],
    });
    // The languages, with that of the system ticked.
    await expect(title(page)).toHaveText("Which languages do you use?");
    await expect(title(page)).toBeFocused();
    await expect(page.getByRole("checkbox", { name: "English" })).toBeChecked();
    await go(page, "Continue");
    expect(await saved(page, "sttLanguage")).toBe("en");

    // The model: the largest one, because of the graphics card.
    await expect(title(page)).toHaveText("Choose a speech model");
    await expect(title(page)).toBeFocused();
    await expect(page.getByRole("radio", { name: /^Accurate/ })).toBeChecked();
    await expect(page.getByText(/Example RTX/)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Skip for now" }),
    ).toBeVisible();
    await go(page, "Download (574 MB)");
    await expect(page.getByRole("progressbar")).toHaveAttribute("value", "40");
    expect(await nativeCalls(page, "download_local_model")).toMatchObject([
      { args: { preset: "large-v3-turbo-q5_0" } },
    ]);

    // Meanwhile the microphone. Chromium's own one beeps.
    await go(page, "Continue");
    await expect(steps(page).nth(1)).toContainText("40%");
    await expect(title(page)).toHaveText("Can Sonolect hear you?");
    await go(page, "Test microphone");
    await expect(page.getByText("Sonolect hears you.")).toBeVisible({
      timeout: 15_000,
    });
    await go(page, "Continue");

    // The keys light up, and nothing is recorded.
    await expect(title(page)).toHaveText("Try your shortcut");
    const caps = page.locator(".studio-first-stage .studio-first-keys");
    await expect(caps.locator("kbd")).toHaveText(["Ctrl", "Win"]);
    await expect
      .poll(async () => (await nativeCalls(page, "shortcut_hook_set")).at(-1))
      .toMatchObject({ args: { accelerators: [KEYS] } });
    await press(page, "down", 1000);
    await expect(caps).toHaveClass(/lit/);
    await press(page, "up", 1500);
    await expect(caps).not.toHaveClass(/lit/);
    await expect(page.getByText("The shortcut works.")).toBeVisible();
    expect(await nativeCalls(page, "capture_begin")).toEqual([]);
    await go(page, "Continue");

    // The dictation waits for the model, then lands in the field.
    await expect(page.getByText(/still being downloaded/)).toBeVisible();
    await releaseNative(page, "download_local_model");
    const field = page.getByLabel("What you said");
    await expect(field).toHaveValue("");
    await press(page, "down", 9000);
    await expect(page.getByText(/^Sonolect is listening/)).toBeVisible();
    await expect
      .poll(async () => (await nativeCalls(page, "capture_append")).length)
      .toBeGreaterThan(0);
    await press(page, "up", 9900);
    await expect(field).toHaveValue(/^Part 1\./);
    await expect(page.getByText(/^It works\./)).toBeVisible();
    await expect(
      page.getByText(/This dictation is in your library/),
    ).toBeVisible();
    // Nothing is pasted into another app.
    expect(await nativeCalls(page, "insert_text_into_active_app")).toEqual([]);

    // What can be chosen is as it was, and nothing turns itself on.
    await go(page, "Continue");
    await expect(title(page)).toHaveText("The way you like it");
    const option = (name: RegExp) => page.getByRole("checkbox", { name });
    await expect(option(/^Start with Windows/)).toBeEnabled();
    await expect(option(/^Start with Windows/)).not.toBeChecked();
    await expect(option(/^Play sounds/)).toBeChecked();
    await expect(
      page.getByRole("radio", { name: /^Leave them/ }),
    ).toBeChecked();
    await expect(page.getByLabel("Keep recordings")).toHaveValue("0");
    expect(await nativeCalls(page, "start_with_windows")).toEqual([]);
    await option(/^Play sounds/).uncheck();
    await page.getByLabel("Keep recordings").selectOption("30");
    await expect(page.getByText(/older than 30 days/)).toBeVisible();
    expect(await saved(page, "captureRetentionDays")).toBe("30");
    expect(JSON.parse((await saved(page, "dictation.v1"))!)).toMatchObject({
      sounds: false,
      mediaWhileDictating: "off",
    });

    await go(page, "Start using Sonolect");
    await expect(title(page)).toHaveText("Make room for your thoughts");
    await expect(page.locator(".studio-recording-dock")).toHaveCount(0);
    await page.reload();
    await expect(title(page)).toHaveText("Make room for your thoughts");
  });

  test("on a Mac, the last step asks for what pasting needs", async ({
    page,
  }) => {
    await installMockTauri(page, [], { models: [], macAccess: "missing" });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "platform", { get: () => "MacIntel" });
      window.localStorage.setItem(
        "sonolect.firstRun",
        '{"step":"options","done":[]}',
      );
    });
    await page.goto("/");
    await expect(title(page)).toHaveText("The way you like it");
    await page.getByRole("button", { name: "Open the Mac’s settings" }).click();
    await expect
      .poll(
        async () =>
          (await nativeCalls(page, "open_accessibility_settings")).length,
      )
      .toBe(1);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.getByText("Sonolect can paste now.")).toBeVisible();
  });

  test("can be left, and taken up again from the settings", async ({
    page,
  }) => {
    await openNew(page);
    await go(page, "Continue");
    // No graphics card.
    await expect(
      page.getByRole("radio", { name: /^Fast and accurate/ }),
    ).toBeChecked();
    await go(page, "Finish later");
    await expect(title(page)).toHaveText("Make room for your thoughts");
    await expect(page.getByText(/under “First steps”/)).toBeVisible();

    await page.reload();
    await expect(title(page)).toHaveText("Make room for your thoughts");
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Settings" })
      .click();
    await go(page, "Go on (1 of 6 done)");
    await expect(current(page)).toContainText("Speech model");
  });

  test("wait on Home for whoever left them, until that is dismissed", async ({
    page,
  }) => {
    await openNew(page);
    await go(page, "Continue");
    await go(page, "Finish later");
    const line = page.getByRole("group", { name: "First steps" });
    await expect(line).toContainText("The first steps are not finished yet.");
    await line.getByRole("button", { name: "Go on (1 of 6 done)" }).click();
    await expect(current(page)).toContainText("Speech model");
    await go(page, "Finish later");
    await line.getByRole("button", { name: "Dismiss" }).click();
    await expect(line).toHaveCount(0);
    await page.reload();
    await expect(title(page)).toHaveText("Make room for your thoughts");
    await expect(line).toHaveCount(0);
  });

  test("say nothing on Home to somebody with recordings, also at the start", async ({
    page,
  }) => {
    const recordings = [1, 2, 3].map((day) => ({
      id: `20${day}-1`,
      createdAtMs: Date.UTC(2026, 10, day),
      durationMs: 1000,
      transcript: "A sentence.",
      error: null,
      language: "en",
    }));
    await installMockTauri(page, recordings, {
      keepSettings: true,
      hold: ["list_local_captures"],
      usage: { days: {} },
    });
    await onWindows(page);
    await page.addInitScript(() =>
      localStorage.setItem(
        "sonolect.firstRun",
        JSON.stringify({ step: "model", done: ["language"], left: true }),
      ),
    );
    await page.goto("/");
    await expect(title(page)).toHaveText("Make room for your thoughts");
    // The library is still being read.
    const line = page.getByRole("group", { name: "First steps" });
    await page.waitForTimeout(200);
    await expect(line).toHaveCount(0);
    await releaseNative(page, "list_local_captures");
    await expect(page.getByText("A sentence.").first()).toBeVisible();
    await expect(line).toHaveCount(0);
  });

  test("open also when Sonolect was only in the tray so far", async ({
    page,
  }) => {
    await openNew(page);
    await expect(title(page)).toHaveText("Which languages do you use?");
    // It started with Windows: a shortcut was taken, and the window closed.
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem("sonolect.shortcutsTaken", '{"F9":"told"}');
      localStorage.setItem("sonolect.toldTray", "1");
    });
    await page.reload();
    await expect(title(page)).toHaveText("Which languages do you use?");
  });

  test("go on at the same step after a restart", async ({ page }) => {
    await openNew(page);
    await expect(current(page)).toContainText("Languages");
    // Just looked at: a restart shows them again.
    await page.reload();
    await expect(current(page)).toContainText("Languages");
    await go(page, "Continue");
    await go(page, "Skip for now");
    await page.reload();
    await expect(current(page)).toContainText("Microphone");
    // Ctrl+K has nowhere to go from here.
    await page.keyboard.press("Control+k");
    await page.waitForTimeout(200);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("work with the keyboard only", async ({ page }) => {
    await openNew(page);
    await expect(title(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("radio", { name: "English" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("searchbox", { name: "Find a language" }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Space");
    await expect(
      page.getByRole("checkbox", { name: "Français" }),
    ).toBeChecked();
    await expect(page.getByText(/^In the next step, Sonolect/)).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).focus();
    await page.keyboard.press("Enter");
    await expect(title(page)).toBeFocused();
    expect(await saved(page, "sttLanguage")).toBe("auto");
  });

  test("say why a download failed, and try again", async ({ page }) => {
    await installMockTauri(page, [], { models: [] });
    await onWindows(page);
    await page.addInitScript(() => {
      const internals = (
        window as typeof window & {
          __TAURI_INTERNALS__: {
            invoke: (command: string, ...rest: unknown[]) => Promise<unknown>;
          };
        }
      ).__TAURI_INTERNALS__;
      const { invoke } = internals;
      let failed = false;
      internals.invoke = async (command, ...rest) => {
        if (command === "download_local_model" && !failed) {
          failed = true;
          throw "The connection was lost.";
        }
        return invoke(command, ...rest);
      };
    });
    await page.goto("/");
    await go(page, "Continue");
    await go(page, "Download (416 MB)");
    await expect(page.getByRole("alert")).toContainText(
      "The connection was lost.",
    );
    await go(page, "Download (416 MB)");
    await expect(page.getByText("The speech model is ready.")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(steps(page).nth(1)).toContainText("(done)");
  });

  test("offer other keys when another app has them", async ({ page }) => {
    await installMockTauri(page, [], { models: [] });
    await onWindows(page);
    await page.addInitScript((taken) => {
      const internals = (
        window as typeof window & {
          __TAURI_INTERNALS__: {
            invoke: (
              command: string,
              args?: { accelerators?: string[] },
              ...rest: unknown[]
            ) => Promise<unknown>;
          };
        }
      ).__TAURI_INTERNALS__;
      const { invoke } = internals;
      internals.invoke = async (command, args, ...rest) => {
        const answer = await invoke(command, args, ...rest);
        return command === "shortcut_hook_set"
          ? args?.accelerators?.filter((keys) => keys !== taken)
          : answer;
      };
    }, KEYS);
    await page.goto("/");
    await steps(page).nth(3).click();
    await expect(page.getByText(/cannot be used|already uses/)).toBeVisible();
    await page.getByRole("button", { name: /^Use / }).first().click();
    const caps = page.locator(".studio-first-stage kbd");
    await expect(caps).not.toHaveText(["Ctrl", "Win"]);
    await expect(page.getByText("Press them now.")).toBeVisible();

    // Or any others.
    await go(page, "Use other keys");
    await page.keyboard.press("Control+Alt+KeyK");
    await expect(caps).toHaveText(["Ctrl", "Alt", "K"]);
    await expect
      .poll(async () =>
        (await nativeCalls(page, "plugin:global-shortcut|register")).at(-1),
      )
      .toMatchObject({ args: { shortcuts: ["CommandOrControl+Alt+K"] } });
  });
});

test.describe("First steps for somebody who knows Sonolect", () => {
  const home = async (page: Page) => {
    await page.goto("/");
    await expect(title(page)).toHaveText("Make room for your thoughts");
  };

  test("stay away with a model", async ({ page }) => {
    await installMockTauri(page, [], { models: ["small-q8_0"] });
    await home(page);
  });

  test("stay away with a recording", async ({ page }) => {
    await installMockTauri(
      page,
      [
        {
          id: "capture-1",
          createdAtMs: 1,
          durationMs: 1000,
          transcript: "Hello.",
          error: null,
          language: "en",
        },
      ],
      { models: [] },
    );
    await home(page);
  });

  test("stay away with saved settings", async ({ page }) => {
    await installMockTauri(page, [], { models: [] });
    await page.addInitScript(() =>
      localStorage.setItem("sonolect.locale", "en"),
    );
    await home(page);
  });

  test("stay away in a browser", async ({ page }) => {
    await home(page);
  });

  test("can be gone through again", async ({ page }) => {
    await installMockTauri(page, []);
    await home(page);
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Settings" })
      .click();
    await go(page, "Go through the first steps");
    await expect(current(page)).toContainText("Languages");
    // The model is there already.
    await expect(steps(page).nth(1)).toContainText("(done)");
  });

  test("need no model when a speech service is chosen", async ({ page }) => {
    await installMockTauri(page, [], { models: [] });
    await page.addInitScript(() =>
      localStorage.setItem(
        "sonolect.providers.v1",
        JSON.stringify({
          stt: { provider: "server", model: "whisper-small" },
          speechServer: "http://127.0.0.1:8000",
        }),
      ),
    );
    await home(page);
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Settings" })
      .click();
    await go(page, "Go through the first steps");
    await steps(page).nth(4).click();
    await expect(
      page.getByRole("button", { name: "Start without the keys" }),
    ).toBeVisible();
  });

  test("do not say a dictation is kept when it is not", async ({ page }) => {
    await installMockTauri(page, []);
    await onWindows(page);
    await page.addInitScript(() =>
      localStorage.setItem(
        "sonolect.dictation.v1",
        JSON.stringify({ keepDictations: "nothing" }),
      ),
    );
    await home(page);
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Settings" })
      .click();
    await go(page, "Go through the first steps");
    await steps(page).nth(4).click();
    await go(page, "Start without the keys");
    await expect(page.getByText(/^Sonolect is listening/)).toBeVisible();
    await expect
      .poll(async () => (await nativeCalls(page, "capture_append")).length)
      .toBeGreaterThan(0);
    await go(page, "Stop dictation");
    await expect(page.getByText(/^It works\./)).toBeVisible();
    await expect(page.getByText(/is in your library/)).toHaveCount(0);
  });
});

test.describe("First steps in French", () => {
  test.use({ locale: "fr-FR" });
  test("are in French from the first screen", async ({ page }) => {
    await openNew(page);
    await expect(title(page)).toHaveText(/Quelles langues utilisez-vous/);
    await expect(
      page.getByRole("checkbox", { name: "Français" }),
    ).toBeChecked();
    for (const step of [1, 2, 3, 4, 0]) {
      await steps(page).nth(step).click();
      await expect(title(page)).toBeFocused();
      expect(
        (await page.locator("body").innerText()).match(
          /\b(Skip|Continue|Back|Download|Choose|Your|Speech|Finish|Press|Try)\b/,
        )?.[0] ?? null,
      ).toBeNull();
    }
    // The other language is used at once.
    await page.getByText("English", { exact: true }).first().click();
    await expect(title(page)).toHaveText("Which languages do you use?");
  });
});
