import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
  type MockCapture,
} from "./support/mockTauri";

const capture = (over: Partial<MockCapture>): MockCapture => ({
  id: "capture-1",
  createdAtMs: Date.UTC(2026, 0, 15, 9, 30),
  durationMs: 61_000,
  transcript: "Ada Lovelace wrote the first program for a machine.",
  error: null,
  language: "en",
  ...over,
});

async function open(
  page: Page,
  captures: MockCapture[] = [],
  settings: Record<string, unknown> = {},
  native: Parameters<typeof installMockTauri>[2] = {},
) {
  await installMockTauri(page, captures, native);
  await page.addInitScript((settings) => {
    Object.defineProperty(navigator, "platform", { get: () => "Win32" });
    // The clipboard of the computer stays as it is.
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async () => undefined },
    });
    for (const [key, value] of Object.entries(settings))
      window.localStorage.setItem(key, JSON.stringify(value));
  }, settings);
  await page.goto("/");
  await expect(title(page)).toBeVisible();
}

const palette = (page: Page) => page.locator("dialog.studio-palette");
const active = (page: Page) =>
  palette(page).locator('[role="option"][aria-selected="true"]');
const title = (page: Page) => page.getByRole("heading", { level: 1 }).first();

/** Opens the palette, types and waits for the list to be that of `query`. */
async function ask(page: Page, query: string) {
  await page.keyboard.press("Control+k");
  await expect(palette(page).getByRole("textbox")).toBeFocused();
  await page.keyboard.type(query);
}

test.describe("Command palette", () => {
  test("starts and stops a dictation without the mouse", async ({ page }) => {
    await open(page);
    await ask(page, "new dict");
    await expect(active(page)).toContainText("New dictation");
    // The field says which entry Enter would run.
    await expect(palette(page).getByRole("textbox")).toHaveAttribute(
      "aria-activedescendant",
      (await active(page).getAttribute("id"))!,
    );
    await page.keyboard.press("Enter");
    await expect(palette(page)).toBeHidden();
    const dock = page.locator(".studio-recording-dock");
    await expect(dock).toContainText("Listening");
    await expect
      .poll(async () => (await nativeCalls(page, "capture_append")).length)
      .toBeGreaterThan(0);

    // What was used last is offered before anything is typed.
    await page.keyboard.press("Control+k");
    await expect(active(page)).toContainText(/Stop/);
    await page.keyboard.press("Enter");
    await expect(dock).toContainText("Your words are ready");
  });

  test("changes a choice in a list of its own", async ({ page }) => {
    await open(page);
    await ask(page, "dictation language");
    await page.keyboard.press("Enter");
    await expect(
      palette(page).getByRole("listbox", { name: "Dictation language" }),
    ).toBeVisible();
    // Esc goes back to everything first, and closes then.
    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeVisible();
    await expect(
      palette(page).getByRole("group", { name: "Pages" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeHidden();

    // A choice is also found directly.
    await ask(page, "french dictation");
    await expect(active(page)).toContainText("Français");
    await page.keyboard.press("Enter");
    await expect(page.getByText(/^Dictation language: /)).toBeVisible();
    expect(
      await page.evaluate(() => localStorage.getItem("sonolect.sttLanguage")),
    ).toBe("fr");
  });

  test("opens again right after Esc", async ({ page }) => {
    await open(page);
    await ask(page, "settings");
    // The second key comes before the "close" event of the dialog.
    await page.evaluate(async () => {
      const dialog = document.querySelector("dialog.studio-palette");
      (dialog as HTMLDialogElement).requestClose();
      for (let turn = 0; turn < 5; turn++) await Promise.resolve();
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "k", ctrlKey: true }),
      );
    });
    await expect(palette(page).getByRole("textbox")).toHaveValue("");
    // Still there once the event of the first one has come.
    await page.waitForTimeout(200);
    await expect(palette(page).getByRole("textbox")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeHidden();
  });

  test("changes the language of the interface, and says so in it", async ({
    page,
  }) => {
    await open(page);
    await ask(page, "interface language fran");
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.getByText(/^Langue de l.interface/).last()).toBeVisible();
  });

  test("leads to a setting", async ({ page }) => {
    await open(page);
    await ask(page, "start with windows");
    await page.keyboard.press("Enter");
    const box = page.getByRole("checkbox", { name: /Start with Windows/ });
    await expect(box).toBeInViewport();
    await expect(box).toBeFocused();
  });

  test("switches the quiet voice, and takes the model out of memory", async ({
    page,
  }) => {
    const modelNow = { path: "D:/models/own.bin", state: "onProcessor" };
    await open(page, [], {}, { modelNow });
    await ask(page, "quiet voice");
    await expect(active(page)).toContainText("Quiet voice");
    await expect(active(page)).toContainText("Off");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Quiet voice: On")).toBeVisible();

    await ask(page, "out of memory");
    await page.keyboard.press("Enter");
    await expect(page.getByText(/^The memory is free\./)).toBeVisible();
    expect(await nativeCalls(page, "free_local_model")).toHaveLength(1);
    // There is nothing to free any more.
    await page.keyboard.press("Control+k");
    await palette(page).getByRole("textbox").fill("out of memory");
    await expect(
      palette(page).getByText("Take the speech model out of memory"),
    ).toHaveCount(0);
  });

  test("changes the speech model to one that is here", async ({ page }) => {
    await open(
      page,
      [],
      {},
      { models: ["base-q8_0", "large-v3-turbo-q5_0"], modelReady: true },
    );
    await ask(page, "speech model");
    await expect(active(page)).toContainText("Speech model");
    await page.keyboard.press("Enter");
    const options = palette(page).getByRole("option");
    // Those that are installed, and the way to the others.
    await expect(options.filter({ hasText: "More models" })).toBeVisible();
    await expect(options.filter({ hasText: "Fast" })).toContainText("In use");
    await page.keyboard.type("accurate");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Speech model: Accurate")).toBeVisible();
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem("sonolect.whisperConfig"),
      ),
    ).toContain("large-v3-turbo-q5_0");

    await ask(page, "more models");
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("heading", { name: "Speech model", level: 3 }),
    ).toBeInViewport();
  });

  test("offers no model while a speech service hears", async ({ page }) => {
    await open(
      page,
      [],
      {
        "sonolect.providers.v1": {
          stt: { provider: "groq", model: "whisper-large-v3-turbo" },
        },
      },
      { models: ["base-q8_0"], speechServices: { keys: ["groq"] } },
    );
    const more = palette(page).getByRole("option", { name: /More models/ });
    await ask(page, "more models");
    await expect(more.first()).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByLabel("Processing mode").selectOption("cloud");
    await ask(page, "more models");
    await expect(palette(page).getByRole("textbox")).toHaveValue("more models");
    await expect(more).toHaveCount(0);
  });

  test("saves the open text as a file", async ({ page }) => {
    await open(page, [capture({ title: "The first program" })]);
    await ask(page, "export the open");
    await expect(palette(page).getByText("Export the open text")).toHaveCount(
      0,
    );
    await palette(page).getByRole("textbox").fill("first program");
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Transcript editor")).toHaveValue(/Ada/);
    await ask(page, "export the open");
    await page.keyboard.press("Enter");
    await page.keyboard.type("markdown");
    const saved = page.waitForEvent("download");
    await page.keyboard.press("Enter");
    const file = await saved;
    expect(file.suggestedFilename()).toBe("sonolect-transcript.md");
    expect(readFileSync((await file.path())!, "utf8")).toBe(
      "# The first program\n\nAda Lovelace wrote the first program for a machine.",
    );
  });

  test("opens a recording by what was said, among thousands", async ({
    page,
  }) => {
    const many = Array.from({ length: 5000 }, (_, at) =>
      capture({
        id: `capture-${at}`,
        createdAtMs: Date.UTC(2026, 0, 1) + at * 60_000,
        transcript:
          at === 77
            ? "A long talk about gardens and the difference engine of Babbage."
            : `Note ${at}. ${"Words that say nothing of interest. ".repeat(20)}`,
      }),
    );
    await open(page, many);
    await ask(page, "engine babbage");
    await expect(active(page)).toContainText("difference engine");
    await expect(palette(page).getByRole("option")).toHaveCount(1);
    await expect(palette(page).getByText("1 result")).toBeVisible();
    // A key press never waits for the thousands.
    const slowest = await page.evaluate(async () => {
      const field = document.querySelector<HTMLInputElement>(
        ".studio-palette input",
      )!;
      const set = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!;
      let slowest = 0;
      for (const query of ["n", "no", "not", "note", "note 4", "note 49"]) {
        const from = performance.now();
        set.call(field, query);
        field.dispatchEvent(new Event("input", { bubbles: true }));
        slowest = Math.max(slowest, performance.now() - from);
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      return slowest;
    });
    expect(slowest).toBeLessThan(250);
    await expect(
      palette(page).getByText(/^The best \d+ results$/),
    ).toBeVisible();
    await palette(page).getByRole("textbox").fill("babbage");
    await page.keyboard.press("Enter");
    await expect(title(page)).toHaveText("Transcribe");
    await expect(page.locator(".studio-editor")).toContainText(
      "difference engine",
    );
  });

  test("lands on a word and on a snippet", async ({ page }) => {
    await open(page, [], {
      "sonolect.dictionaryEntries": [
        { id: "w1", spoken: "ada love lace", replacement: "Ada Lovelace" },
      ],
      "sonolect.snippets": [
        { id: "s1", trigger: "my address", body: "ada@example.com" },
      ],
    });
    await ask(page, "lovelace");
    await page.keyboard.press("Enter");
    const word = page.locator('[data-entry="w1"]');
    await expect(word).toBeInViewport();
    await expect(word).toHaveClass(/studio-found/);
    // By its text as well as by its name.
    await ask(page, "ada@example");
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-entry="s1"]')).toHaveClass(/studio-found/);
  });

  test("copies and pastes the last dictation", async ({ page }) => {
    await open(page);
    // There is none yet, so neither is offered. Their shortcuts can be set.
    await ask(page, "last dictation");
    const offered = palette(page)
      .getByRole("option")
      .filter({ hasText: "last dictation" });
    await expect(offered.first()).toContainText("More shortcuts");
    await expect(offered.filter({ hasNotText: "More shortcuts" })).toHaveCount(
      0,
    );
    await page.keyboard.press("Escape");

    const pastes = async () =>
      (await nativeCalls(page, "insert_text_into_active_app")).length;
    await page.evaluate(() => {
      document.hasFocus = () => false;
    });
    const hold = (state: "down" | "up", atMs: number) =>
      emitNativeEvent(page, "sonolect://shortcut", {
        accelerator: "CommandOrControl+Win",
        state,
        atMs,
      });
    await hold("down", 1000);
    await expect
      .poll(async () => (await nativeCalls(page, "capture_append")).length)
      .toBeGreaterThan(0);
    await hold("up", 1900);
    await expect.poll(pastes).toBe(1);

    await ask(page, "copy last dictation");
    await expect(active(page)).toContainText("Copy last dictation");
    await page.keyboard.press("Enter");
    await expect(page.getByText(/copied/i).last()).toBeVisible();
    // Through the native side, and nowhere else.
    expect(await nativeCalls(page, "copy_text")).toHaveLength(1);
    await ask(page, "paste last dictation");
    await page.keyboard.press("Enter");
    await expect.poll(pastes).toBe(2);
  });

  test("says that nothing fits, and keeps no word of it", async ({ page }) => {
    await open(page);
    await ask(page, "qqqq zzzz");
    await expect(palette(page).getByRole("option")).toHaveCount(0);
    await expect(palette(page)).toContainText("qqqq zzzz");
    await page.keyboard.press("Enter");
    await expect(palette(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeHidden();
    expect(
      await page.evaluate(() => JSON.stringify(Object.entries(localStorage))),
    ).not.toContain("qqqq");
  });
});

test.describe("Command palette in French", () => {
  test.use({ locale: "fr-FR" });
  test("finds with and without accents", async ({ page }) => {
    await open(page);
    await ask(page, "reglages");
    await expect(active(page)).toContainText("Réglages");
    await palette(page).getByRole("textbox").fill("nouvelle dict");
    await expect(active(page)).toContainText("Nouvelle dictée");
    await expect(
      palette(page).getByText(/\b(Settings|Library|Search|Recording)\b/),
    ).toHaveCount(0);
  });
});
