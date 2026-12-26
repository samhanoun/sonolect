import { expect, test, type Page } from "@playwright/test";
import {
  installMockTauri,
  nativeCalls,
  releaseNative,
  type MockCapture,
} from "./support/mockTauri";

const PARAKEET = "parakeet-tdt-0.6b-v3-q4_k";
const LARGE = "large-v3-turbo-q5_0";
const CARD = {
  names: ["Example RTX"],
  chosen: "Example RTX",
  problem: null,
};
const recording: MockCapture = {
  id: "1700000000000-42",
  createdAtMs: Date.UTC(2026, 10, 19, 9, 30),
  durationMs: 1000,
  transcript: "Good morning everyone.",
  error: null,
  language: "en",
};

type Options = NonNullable<Parameters<typeof installMockTauri>[2]>;

/** Sonolect on a computer with Windows, with these settings. */
async function open(
  page: Page,
  options: Options,
  saved: Record<string, string> = {},
) {
  await installMockTauri(page, [recording], options);
  await page.addInitScript((saved) => {
    Object.defineProperty(navigator, "platform", { get: () => "Win32" });
    for (const [name, value] of Object.entries(saved))
      localStorage.setItem(`sonolect.${name}`, value);
  }, saved);
  await page.goto("/");
}

const nav = (page: Page, name: string) =>
  page.getByRole("navigation").getByRole("button", { name }).first();
const go = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
const row = (page: Page, file: string) =>
  page
    .getByRole("list", { name: "Model preset" })
    .getByRole("listitem")
    .filter({ hasText: file });
const recommended = (page: Page) =>
  page
    .getByRole("list", { name: "Model preset" })
    .getByRole("listitem")
    .filter({ hasText: "Recommended" });
const findsLanguage = (page: Page) =>
  page.getByText(/finds the language out by itself\. What you choose here/);
const unheard = (page: Page) =>
  page.getByText("The speech model in use does not hear: Japanese.");

test.describe("Parakeet in the settings", () => {
  test("is what a computer without a graphics card is told to take", async ({
    page,
  }) => {
    await open(page, { models: [LARGE], hold: ["download_local_model"] });
    await nav(page, "Settings").click();
    await expect(recommended(page)).toHaveCount(1);
    await expect(recommended(page)).toContainText("Fast and accurate");
    // The large model stays the one in use, with a word about what is faster.
    await expect(row(page, "Whisper Large")).toContainText("In use");
    await expect(
      page.getByText("“Fast and accurate” answers in less than a second."),
    ).toBeVisible();

    // What it cannot do and who made it are there before the choice.
    const parakeet = row(page, "Parakeet");
    await expect(parakeet).toContainText(
      "It cannot be told which words to expect",
    );
    await expect(parakeet).toContainText("“Write numbers as digits”");
    await expect(parakeet).toContainText("Made by NVIDIA, licence CC BY 4.0");

    await parakeet.getByRole("button", { name: "Download (416 MB)" }).click();
    await expect(parakeet).toContainText("166 MB of 416 MB");
    await parakeet.getByRole("button", { name: "Pause" }).click();
    await expect(parakeet).toContainText("Paused: 166 MB of 416 MB");
    await parakeet.getByRole("button", { name: "Continue" }).click();
    await releaseNative(page, "download_local_model");
    await expect(parakeet).toContainText("In use");
    expect(
      (await nativeCalls(page, "download_local_model")).map(
        ({ args }) => args.preset,
      ),
    ).toEqual([PARAKEET, PARAKEET]);
    await expect(page.getByText(/this model takes several/)).toHaveCount(0);
  });

  test("changes nothing for a computer with a graphics card", async ({
    page,
  }) => {
    await open(page, { models: ["base-q8_0"], graphicsCards: CARD });
    await nav(page, "Settings").click();
    await expect(recommended(page)).toHaveCount(1);
    await expect(recommended(page)).toContainText("Whisper Large v3 Turbo");
  });

  test("is not offered for a language it does not hear", async ({ page }) => {
    await open(
      page,
      { models: ["base-q8_0", PARAKEET] },
      { sttLanguage: "ja" },
    );
    await nav(page, "Settings").click();
    const parakeet = row(page, "Parakeet");
    await expect(parakeet).toContainText("It does not hear: Japanese.");
    await expect(
      parakeet.getByRole("button", { name: /Use this model|Download/ }),
    ).toHaveCount(0);
    await expect(
      parakeet.getByRole("button", { name: /^Remove the model/ }),
    ).toBeVisible();
    await expect(recommended(page)).toHaveCount(1);
    await expect(recommended(page)).toContainText("Whisper");

    // With one that it hears, it is there again.
    await page
      .getByRole("combobox", { name: "Dictation language" })
      .selectOption("fr");
    await expect(
      parakeet.getByRole("button", { name: /^Use this model/ }),
    ).toBeVisible();
    await expect(recommended(page)).toContainText("Fast and accurate");
  });
});

test.describe("With Parakeet in use", () => {
  test("what it does not listen to says so", async ({ page }) => {
    await open(page, { models: [PARAKEET] }, { sttLanguage: "fr" });
    await nav(page, "Transcribe").click();
    await expect(findsLanguage(page)).toBeVisible();
    await nav(page, "Dictionary").click();
    await expect(
      page.getByText(/cannot be told which words to expect/),
    ).toBeVisible();
    await expect(page.getByText(/should listen for/)).toHaveCount(0);
    await nav(page, "Settings").click();
    await expect(findsLanguage(page)).toBeVisible();
    await expect(
      page.getByText(/only says what the menu of the tray icon shows/),
    ).toBeVisible();
  });

  test("Whisper has none of these remarks", async ({ page }) => {
    await open(page, { models: ["base-q8_0"] }, { sttLanguage: "fr" });
    for (const name of ["Transcribe", "Dictionary", "Settings"]) {
      await nav(page, name).click();
      await expect(
        page.getByText(/The speech model in use (finds|cannot|does not)/),
      ).toHaveCount(0);
    }
  });

  test("a language it does not hear is said before anything is recorded", async ({
    page,
  }) => {
    await open(page, { models: [PARAKEET] }, { sttLanguage: "ja" });
    await nav(page, "Transcribe").click();
    await expect(unheard(page)).toBeVisible();
    await page.locator(".studio-new-recording").click();
    const notice = page.getByText(
      /does not hear the language you chose\. Choose another model/,
    );
    await expect(notice.first()).toBeVisible();
    expect(await nativeCalls(page, "capture_begin")).toEqual([]);

    // The button beside it leads to the models.
    await unheard(page).getByRole("button", { name: "Choose a model" }).click();
    await expect(row(page, "Parakeet")).toContainText("In use");
    await expect(unheard(page).first()).toBeVisible();
  });

  test("a recording is transcribed again without asking for a language", async ({
    page,
  }) => {
    await open(page, { models: [PARAKEET, "base-q8_0"] });
    await nav(page, "Library").click();
    await page
      .getByRole("button", { name: "Transcribe again" })
      .first()
      .click();
    const form = page.locator("form.studio-library-panel");
    const model = form.getByRole("combobox", { name: "Model" });
    const language = form.getByRole("combobox", { name: "Language" });
    // Whisper is the usual one here, and can be told.
    await expect(language).toBeVisible();
    await model.selectOption({
      label: "Fast and accurate: Parakeet v3 (416 MB)",
    });
    await expect(language).toHaveCount(0);
    await expect(form).toContainText(
      "This model finds the language out by itself.",
    );
    await form.getByRole("button", { name: "Transcribe" }).click();
    await expect
      .poll(async () => (await nativeCalls(page, "retry_local_capture")).length)
      .toBe(1);
    expect(await nativeCalls(page, "retry_local_capture")).toMatchObject([
      { args: { modelPath: `ggml-${PARAKEET}.bin` } },
    ]);
  });
});

test.describe("The first steps without a graphics card", () => {
  const title = (page: Page) => page.getByRole("heading", { level: 1 });
  const openNew = async (page: Page, options: Options = {}) => {
    await installMockTauri(page, [], { models: [], ...options });
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "platform", { get: () => "Win32" }),
    );
    await page.goto("/");
    await expect(title(page)).toHaveText("Which languages do you use?");
  };

  test("recommend Parakeet", async ({ page }) => {
    await openNew(page);
    await go(page, "Continue");
    await expect(
      page.getByRole("radio", { name: /^Fast and accurate/ }),
    ).toBeChecked();
    await expect(
      page.getByText(/^Speech is recognized on the processor here/),
    ).toBeVisible();
    await expect(page.getByText(/^Made by NVIDIA/)).toBeVisible();
    await go(page, "Download (416 MB)");
    await expect(page.getByText("The speech model is ready.")).toBeVisible();
    expect(await nativeCalls(page, "download_local_model")).toMatchObject([
      { args: { preset: PARAKEET } },
    ]);
    // Back at the languages: they are not what the model is told.
    await go(page, "Back");
    await expect(findsLanguage(page)).toBeVisible();
  });

  test("leave it out for a language it does not hear", async ({ page }) => {
    await openNew(page);
    await page.getByRole("checkbox", { name: "日本語" }).check();
    await go(page, "Continue");
    await expect(
      page.getByRole("radio", { name: /^(Fast|Balanced)/ }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("radio", { name: /^Fast and accurate/ }),
    ).toHaveCount(0);
    await expect(
      page.locator(".studio-choice", { hasText: "Recommended" }),
    ).toContainText(/Fast|Balanced/);
  });
});
