import { expect, type Page } from "@playwright/test";
import { TEXTS } from "../../scripts/locales";
import { textIn } from "./texts";
import type { LaunchLocale } from "../../src/i18n";
import { installMockTauri, releaseNative, type MockCapture } from "./mockTauri";
import { openPage, openSettings } from "./navigate";

const TURBO = "large-v3-turbo-q5_0";
const BASE = "base-q8_0";

const mixed: MockCapture = {
  id: "1700000000000-42",
  createdAtMs: Date.UTC(2026, 10, 19, 9, 30),
  durationMs: 4000,
  title: "Point du matin",
  transcript: "Bonjour à tous. We start with the budget.",
  error: null,
  language: "fr",
  languages: ["fr", "en"],
  segments: [
    { startMs: 0, endMs: 1500, text: "Bonjour à tous.", speaker: "Ada" },
    {
      startMs: 1500,
      endMs: 4000,
      text: "We start with the budget.",
      speaker: "Grace",
    },
  ],
};

/** The app of somebody who speaks these languages, at a chosen place. */
async function openWith(
  page: Page,
  {
    locale,
    theme,
    dictation,
    saved: more = {},
    ...options
  }: {
    locale: LaunchLocale;
    theme: string;
    dictation: object;
    /** More of what the app keeps, by name. */
    saved?: Record<string, string>;
  } & Parameters<typeof installMockTauri>[2],
) {
  await installMockTauri(
    page,
    [
      mixed,
      {
        id: "1700000000000-41",
        createdAtMs: Date.UTC(2026, 10, 18, 9, 30),
        durationMs: 4000,
        error: null,
        language: "fr",
        title: "Note",
        transcript: "We start with the budget.",
        inEnglish: true,
      },
    ],
    options,
  );
  await page.addInitScript(
    (saved) => {
      for (const [name, value] of Object.entries(saved))
        localStorage.setItem(`sonolect.${name}`, value);
    },
    {
      locale,
      theme,
      sttLanguage: "auto",
      "dictation.v1": JSON.stringify(dictation),
      ...more,
    },
  );
  await page.goto("/");
}

/**
 * What the area "languages" adds, one state after the other: the page is
 * opened again for each group of them, on new pages of the browser.
 */
export async function* statesOfLanguages(
  newPage: () => Promise<Page>,
  { locale = "en", theme = "dark" }: { locale?: LaunchLocale; theme?: string },
): AsyncGenerator<{ page: Page; state: string }> {
  const text = textIn(TEXTS[locale]);
  const beginning = (key: string) =>
    text(key).split("{")[0]!.replace(/\s+$/, "");
  // Colours change over a moment.
  const settle = (page: Page) => page.waitForTimeout(250);
  const library = async (page: Page) => {
    await openPage(page, "library");
    await settle(page);
  };
  const settings = async (page: Page, id: string) => {
    await openSettings(page, id);
    await settle(page);
  };
  const see = (page: Page, key: string) =>
    expect(page.getByText(beginning(key)).first()).toBeVisible();

  let page = await newPage();
  await openWith(page, {
    locale,
    theme,
    models: [BASE],
    dictation: { languages: ["fr", "en", "ar", "lo"] },
  });
  await settings(page, "languages");
  await page.locator(".studio-capture-find").scrollIntoViewIfNeeded();
  await see(page, "studio.capture.languages.several");
  await see(page, "studio.speechModels.needsLarger");
  yield { page, state: "several languages, two of them weak" };
  const find = page.locator(".studio-capture-find input");
  await find.fill("ma");
  yield { page, state: "languages found" };
  await find.fill("klingon");
  await see(page, "studio.languages.notFound");
  yield { page, state: "no language found" };
  await library(page);
  yield { page, state: "recordings in two languages, and a translated one" };
  await page
    .getByRole("button", { name: text("studio.library.transcribeAgain") })
    .first()
    .click();
  yield { page, state: "a recording in two languages, again" };
  await settings(page, "translation");
  const target = page.getByLabel(text("studio.cleanup.translate"));
  await target.selectOption("de");
  await see(page, "studio.cleanup.translate.needsModel");
  yield { page, state: "a translation without a text model" };
  await target.selectOption("en");
  await page
    .getByLabel(text("studio.cleanup.translateWith"))
    .selectOption("speech");
  await see(page, "studio.cleanup.translateWith.speech.effect");
  yield { page, state: "a translation by the speech model" };

  page = await newPage();
  await openWith(page, {
    locale,
    theme,
    models: [BASE],
    speechServices: { keys: ["groq"] },
    saved: {
      sttLanguage: "de",
      privacyLevel: "cloud",
      "providers.v1": JSON.stringify({
        stt: { provider: "groq", model: "whisper-large-v3-turbo" },
      }),
    },
    dictation: {
      languages: ["fr", "en"],
      keepDictations: "text",
      translateTo: "en",
      translateWith: "speech",
    },
  });
  await settings(page, "languages");
  await see(page, "studio.capture.languages.fixed");
  yield { page, state: "several languages, and one that is fixed" };
  await settings(page, "translation");
  await see(page, "studio.cleanup.translateWith.speech.notKept");
  await see(page, "studio.cleanup.translateWith.service.nobody");
  yield { page, state: "a speech service that does not translate" };

  page = await newPage();
  await openWith(page, {
    locale,
    theme,
    models: [TURBO],
    textModels: [{ id: "llama3.2" }],
    textAnswer: "[1] Guten Morgen zusammen.\n[2] Wir beginnen mit dem Budget.",
    hold: ["text_engine_run"],
    dictation: {
      languages: ["fr", "en"],
      textModel: "llama3.2",
      translateTo: "en",
      translateWith: "speech",
      transformLanguage: "de",
    },
  });
  await settings(page, "translation");
  await see(page, "studio.cleanup.translateWith.unable");
  yield { page, state: "a speech model that cannot translate" };
  await library(page);
  await page
    .getByRole("button", { name: text("studio.library.openEditor") })
    .first()
    .click();
  const card = page.locator("section[aria-labelledby=translation-panel]");
  const translate = card.locator(".studio-textai-actions button").first();
  await card.scrollIntoViewIfNeeded();
  yield { page, state: "before a translation" };
  await translate.click();
  await expect(card.getByRole("status")).not.toBeEmpty();
  yield { page, state: "a translation at work" };
  await translate.click();
  // The colour of the button changes over a moment.
  await page.waitForTimeout(250);
  yield { page, state: "a translation that was stopped" };
  await translate.click();
  await page.waitForTimeout(100);
  await releaseNative(page, "text_engine_run");
  await expect(page.locator("textarea").first()).toHaveValue(/^Guten Morgen/);
  await page.waitForTimeout(250);
  yield { page, state: "a translation" };
}
