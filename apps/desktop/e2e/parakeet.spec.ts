import { expect, test, type Page } from "@playwright/test";
import { faintThings } from "./support/contrast";
import { openRow } from "./support/library";
import {
  installMockTauri,
  nativeCalls,
  releaseNative,
  type MockCapture,
} from "./support/mockTauri";
import {
  everySettingsGroup,
  openPage,
  openSettings,
  pageButton,
} from "./support/navigate";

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
  captures: MockCapture[] = [recording],
) {
  await installMockTauri(page, captures, options);
  await page.addInitScript((saved) => {
    Object.defineProperty(navigator, "platform", { get: () => "Win32" });
    for (const [name, value] of Object.entries(saved))
      localStorage.setItem(`sonolect.${name}`, value);
  }, saved);
  await page.goto("/");
}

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
    await openSettings(page, "model");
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
    await expect(parakeet).toContainText(
      "Your dictionary and the setting “Write numbers as digits” correct that " +
        "afterwards: in dictations by themselves, in recordings and files " +
        "with “Clean up locally”.",
    );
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
    await openSettings(page, "model");
    await expect(recommended(page)).toHaveCount(1);
    await expect(recommended(page)).toContainText("Whisper Large v3 Turbo");
  });

  test("is not offered for a language it does not hear", async ({ page }) => {
    await open(
      page,
      { models: ["base-q8_0", PARAKEET] },
      { sttLanguage: "ja" },
    );
    await openSettings(page, "model");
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
    await openSettings(page, "speech-language");
    await page
      .getByRole("combobox", { name: "Dictation language" })
      .selectOption("fr");
    await openSettings(page, "model");
    await expect(
      parakeet.getByRole("button", { name: /^Use this model/ }),
    ).toBeVisible();
    await expect(recommended(page)).toContainText("Fast and accurate");
  });
});

test.describe("With Parakeet in use", () => {
  test("what it does not listen to says so", async ({ page }) => {
    await open(page, { models: [PARAKEET] }, { sttLanguage: "fr" });
    await openPage(page, "transcribe");
    await expect(findsLanguage(page)).toBeVisible();
    await openPage(page, "dictionary");
    await expect(
      page.getByText(/cannot be told which words to expect/),
    ).toContainText(
      "then replaces it in your dictations. In recordings and files, " +
        "“Clean up locally” on the page “Transcribe” does it.",
    );
    await expect(page.getByText(/should listen for/)).toHaveCount(0);
    // A star only moves the word up.
    await page.getByLabel("Word or name").fill("Lovelace");
    await page.getByRole("button", { name: "Add word" }).click();
    await expect(page.locator(".studio-star")).toHaveAttribute(
      "title",
      "Starred words are at the top of the list.",
    );
    await openSettings(page, "speech-language");
    await expect(findsLanguage(page)).toBeVisible();
    await openSettings(page, "languages");
    await expect(
      page.getByText(/This list decides what the menu of the tray icon shows/),
    ).toContainText(
      "and which speech models suit you. When the language is on Auto, no " +
        "dictation starts with a model that hears none of these.",
    );
  });

  test("Whisper has none of these remarks", async ({ page }) => {
    await open(page, { models: ["base-q8_0"] }, { sttLanguage: "fr" });
    const none = () =>
      expect(
        page.getByText(/The speech model in use (finds|cannot|does not)/),
      ).toHaveCount(0);
    for (const view of ["transcribe", "dictionary"] as const) {
      await openPage(page, view);
      await none();
    }
    await everySettingsGroup(page, none);
  });

  test("a language it does not hear is said before anything is recorded", async ({
    page,
  }) => {
    await open(page, { models: [PARAKEET] }, { sttLanguage: "ja" });
    await openPage(page, "transcribe");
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
    await expect(unheard(page).filter({ visible: true }).first()).toBeVisible();
  });

  test("what a recording says is corrected with the button that is named", async ({
    page,
  }) => {
    await open(
      page,
      { models: [PARAKEET] },
      {
        dictionaryEntries: JSON.stringify([
          { id: "1", spoken: "love lace", replacement: "Lovelace" },
        ]),
        "dictation.v1": JSON.stringify({ rules: { digits: true } }),
      },
      [{ ...recording, transcript: "Ada love lace has twenty-five pages." }],
    );
    await openPage(page, "library");
    await page.getByRole("button", { name: "Open editor" }).first().click();
    await go(page, "Clean up locally");
    await expect(
      page.getByText("Ada Lovelace has 25 pages").first(),
    ).toBeVisible();
  });

  /** The form to transcribe the first recording of the library again. */
  async function again(page: Page) {
    await openPage(page, "library");
    await page
      .getByRole("button", { name: "Transcribe again" })
      .first()
      .click();
    const form = page.locator("form.studio-library-panel");
    return {
      form,
      model: form.getByRole("combobox", { name: "Model" }),
      language: form.getByRole("combobox", { name: "Language" }),
      parakeet: form.getByRole("option", { name: /Parakeet/ }),
      start: async () => {
        await form.getByRole("button", { name: "Transcribe" }).click();
        const calls = () => nativeCalls(page, "retry_local_capture");
        await expect.poll(async () => (await calls()).length).toBe(1);
        return (await calls())[0]!.args;
      },
    };
  }
  const PARAKEET_NAME = "Fast and accurate: Parakeet v3 (416 MB)";

  test("a recording is transcribed again without asking for a language", async ({
    page,
  }) => {
    await open(
      page,
      { models: [PARAKEET, "base-q8_0"] },
      { sttLanguage: "fr" },
    );
    const { form, model, language, start } = await again(page);
    // Whisper is the usual one here, and can be told. French is what is
    // dictated now: this recording is in English.
    await expect(language).toHaveValue("en");
    await model.selectOption({ label: PARAKEET_NAME });
    await expect(language).toHaveCount(0);
    await expect(form).toContainText(
      "This model finds the language out by itself.",
    );
    // French is what is dictated now. This recording is in English.
    expect(await start()).toMatchObject({
      modelPath: `ggml-${PARAKEET}.bin`,
      language: "en",
    });
  });

  test("nobody sees a language that is sent for a recording without one", async ({
    page,
  }) => {
    await open(page, { models: [PARAKEET] }, { sttLanguage: "fr" }, [
      { ...recording, language: null },
    ]);
    const { language, start } = await again(page);
    await expect(language).toHaveCount(0);
    expect(await start()).toMatchObject({ language: "auto" });
  });

  test("the field for the language never goes away under the hands", async ({
    page,
  }) => {
    // Japanese was chosen, which this model does not hear: the field would
    // come and go with each language. The model alone decides.
    await open(page, { models: [PARAKEET] }, { sttLanguage: "ja" });
    const { form, language, start } = await again(page);
    await expect(form).toContainText(
      "This model finds the language out by itself.",
    );
    await expect(language).toHaveCount(0);
    expect(await start()).toMatchObject({ language: "en" });
  });

  test("the field for the language goes with the model", async ({ page }) => {
    await open(
      page,
      { models: [PARAKEET, "base-q8_0"] },
      { sttLanguage: "ja" },
    );
    const { form, model, language } = await again(page);
    await language.focus();
    for (const other of ["pt", "ja", "fr"]) {
      await language.selectOption(other);
      await expect(language).toBeFocused();
    }
    await model.focus();
    await model.selectOption({ label: PARAKEET_NAME });
    await expect(language).toHaveCount(0);
    await expect(model).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(form).toHaveCount(0);
  });

  test("a recording is only offered to a model that hears its language", async ({
    page,
  }) => {
    const japanese = { ...recording, language: "ja" };
    await open(page, { models: [PARAKEET, "base-q8_0", LARGE] }, {}, [
      japanese,
    ]);
    const { parakeet, form } = await again(page);
    await expect(form.getByRole("option", { name: /Large/ })).toHaveCount(1);
    await expect(parakeet).toHaveCount(0);
  });

  test("the usual model says when it does not hear a recording", async ({
    page,
  }) => {
    const japanese = { ...recording, language: "ja" };
    await open(page, { models: [PARAKEET] }, {}, [japanese]);
    const { form } = await again(page);
    await expect(form).toContainText("It does not hear: Japanese.");
  });

  test("the figures say why a dictation has no language", async ({ page }) => {
    const dictation = (id: string, language: string | null): MockCapture => ({
      ...recording,
      id,
      createdAtMs: Date.now() - 1000,
      kind: "dictation",
      language,
    });
    const card = page.locator("section", {
      has: page.getByRole("heading", { name: "By language" }),
    });
    await open(page, { models: [PARAKEET] }, {}, [
      dictation("1700000000000-1", "en"),
      dictation("1700000000000-2", null),
      dictation("1700000000000-3", null),
    ]);
    await openPage(page, "insights");
    await expect(card.last()).toContainText("English");
    await expect(card.last()).toContainText(
      "For 2 more dictations, the language is not known. " +
        "The speech model in use does not say which language it heard.",
    );
  });

  test("a service has no help from it for a language it does not hear", async ({
    page,
  }) => {
    await open(
      page,
      { models: [PARAKEET], speechServices: { keys: ["openai"] } },
      {
        sttLanguage: "ja",
        privacyLevel: "cloud",
        "providers.v1": JSON.stringify({
          stt: { provider: "openai", model: "gpt-transcribe" },
        }),
      },
    );
    const services = async () => {
      await openPage(page, "models");
      await page
        .locator(".studio-tabs")
        .getByRole("button", { name: "Speech to text" })
        .click();
    };
    await services();
    const where = page.locator(".studio-service-where");
    await expect(where).toContainText(
      "your local model cannot take over, as it does not hear: Japanese.",
    );
    await expect(where).not.toContainText("your local model takes over");
    // Another one can.
    await where.getByRole("button", { name: "Choose a model" }).click();
    await expect(pageButton(page, "settings")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await openSettings(page, "speech-language");
    await page
      .getByRole("combobox", { name: "Dictation language" })
      .selectOption("fr");
    await services();
    await expect(where).toContainText("your local model takes over");
  });
});

for (const theme of ["dark", "light"])
  test(`what is said of a language it does not hear is easy to read in the ${theme} theme`, async ({
    page,
  }) => {
    const dictation = { ...recording, kind: "dictation" as const };
    await open(
      page,
      { models: [PARAKEET], speechServices: { keys: ["openai"] } },
      {
        theme,
        sttLanguage: "ja",
        privacyLevel: "cloud",
        "providers.v1": JSON.stringify({
          stt: { provider: "openai", model: "gpt-transcribe" },
        }),
      },
      [
        { ...recording, language: "ja" },
        { ...dictation, id: "1700000000000-1", createdAtMs: Date.now() - 1000 },
        {
          ...dictation,
          id: "1700000000000-2",
          createdAtMs: Date.now() - 2000,
          language: null,
        },
      ],
    );
    const readable = async (text: RegExp) => {
      await expect(page.getByText(text).first()).toBeVisible();
      await page.waitForTimeout(250);
      expect.soft(await faintThings(page), String(text)).toEqual([]);
    };
    await openPage(page, "library");
    const japanese = await openRow(
      page.locator(`[data-row="${recording.id}"]`),
    );
    await japanese.getByRole("button", { name: "Transcribe again" }).click();
    await readable(/It does not hear: Japanese/);
    await openPage(page, "insights");
    await readable(/For 1 more dictation, the language is not known/);
    await openPage(page, "models");
    await page
      .locator(".studio-tabs")
      .getByRole("button", { name: "Speech to text" })
      .click();
    await readable(/cannot take over, as it does not hear: Japanese/);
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
    // No model is there, so nothing is said of what one does with them.
    const effect = page.locator("#first-languages");
    const next =
      "In the next step, Sonolect suggests a speech model that hears the languages you speak.";
    await expect(effect).toHaveText(next);
    for (const name of ["English", "Français"]) {
      await page.getByRole("checkbox", { name }).check();
      await expect(effect).toHaveText(next);
    }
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
