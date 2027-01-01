import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
} from "./support/mockTauri";
import {
  installMicrophone,
  microphoneIsLoud,
  unplugMicrophone,
} from "./support/microphone";
import { openSettings } from "./support/navigate";

/** A browser lets a page hear only after a click. The app needs none. */
async function switchOn(card: Locator) {
  await card.getByRole("checkbox").first().check();
  await expect(card.locator("p[role=status]").first()).toContainText(
    "Hey Sonolect",
  );
}

/** Opens the settings on Windows, with a microphone that is silent at first. */
async function open(
  page: Page,
  {
    settings = {},
    locale = "en",
    ...options
  }: {
    settings?: Record<string, unknown>;
    locale?: string;
  } & NonNullable<Parameters<typeof installMockTauri>[2]> = {},
  platform = "Win32",
) {
  await installMicrophone(page, false);
  await installMockTauri(page, [], options);
  await page.addInitScript(
    ({ settings, locale, platform }) => {
      Object.defineProperty(navigator, "platform", { get: () => platform });
      if (!localStorage.getItem("sonolect.dictation.v1"))
        localStorage.setItem("sonolect.dictation.v1", settings);
      localStorage.setItem("sonolect.locale", locale);
    },
    { settings: JSON.stringify(settings), locale, platform },
  );
  await page.goto("/");
  await openSettings(page, "spoken-start");
  return page.locator("section", { has: page.locator("#spoken-start") });
}

/** Somebody says a few words, after a silence. */
async function say(page: Page, ms = 900) {
  await page.waitForTimeout(900);
  await microphoneIsLoud(page, true);
  await page.waitForTimeout(ms);
  await microphoneIsLoud(page, false);
}

test.describe("words that start a dictation", () => {
  test("are off at first, and say what they need and do", async ({ page }) => {
    const card = await open(page);
    const on = card.getByLabel("Start when I say some words");
    await expect(on).not.toBeChecked();
    await expect(card.getByLabel("The words")).toHaveCount(0);
    await on.check();
    await expect(card.getByText("Listening for “Hey Sonolect”.")).toBeVisible();

    const words = card.getByLabel("The words");
    await words.fill("Hey");
    await words.press("Enter");
    await expect(card.getByRole("alert")).toContainText("too short");
    await expect(card.getByText("Listening for “Hey Sonolect”.")).toBeVisible();
    await words.fill("Hello my computer");
    await words.press("Enter");
    await expect(
      card.getByText("Listening for “Hello my computer”."),
    ).toBeVisible();
    await card.getByLabel("What they start").selectOption("question");
    await card.getByLabel("End after a pause of").selectOption("5");
    await expect
      .poll(() =>
        page.evaluate(() => {
          const saved = localStorage.getItem("sonolect.dictation.v1")!;
          const {
            spokenStart,
            spokenStartWords,
            spokenStartOpens,
            spokenStartPause,
          } = JSON.parse(saved);
          return [
            spokenStart,
            spokenStartWords,
            spokenStartOpens,
            spokenStartPause,
          ];
        }),
      )
      .toEqual([true, "Hello my computer", "question", 5]);
  });

  test("start a dictation that ends after a pause", async ({ page }) => {
    const card = await open(page, {
      settings: { spokenStartPause: 2 },
      heardStarts: [{ text: "Hey, son elect.", starts: true }],
    });
    await switchOn(card);
    await say(page);
    const dock = page.locator(".studio-recording-dock");
    await expect(dock).toContainText("0:0");
    await say(page, 1200);
    await expect
      .poll(async () => (await nativeCalls(page, "capture_finish")).length, {
        timeout: 10_000,
      })
      .toBe(1);
    await expect(page.locator(".studio-dock-notice")).toHaveCount(0);
  });

  test("can be tried, and learned as the model writes them", async ({
    page,
  }) => {
    const card = await open(page, {
      heardStarts: [
        { text: "What time is it?", far: 0.9 },
        { text: "OK so now select.", far: 0.29 },
        { text: "Hey Sonolect.", starts: true, far: 0 },
      ],
    });
    await switchOn(card);
    await card.getByRole("button", { name: "Try the words" }).click();
    await expect(card.getByText("Say “Hey Sonolect” now.")).toBeVisible();
    await say(page);
    await expect(
      card.getByText("Heard: “What time is it?” That starts nothing."),
    ).toBeVisible();
    const accept = card.getByRole("button", { name: "Accept this too" });
    await expect(accept).toHaveCount(0);
    await say(page);
    await accept.click();
    const learned = card.getByRole("list", { name: "Also accepted:" });
    await expect(learned.getByRole("listitem")).toHaveCount(1);
    await say(page);
    await expect(
      card.getByText("Heard: “Hey Sonolect.” That starts it."),
    ).toBeVisible();
    expect(await nativeCalls(page, "capture_begin")).toHaveLength(0);
    await learned
      .getByRole("button", { name: "Remove “OK so now select.”" })
      .click();
    await expect(learned).toHaveCount(0);
  });

  test("say why nothing is heard, and keep the focus on the card", async ({
    page,
  }) => {
    const card = await open(page, {
      heardStarts: [
        { fails: "Speech engine unavailable" },
        { text: "OK so now select.", far: 0.29 },
        { text: "OK so no luck.", far: 0.3 },
      ],
    });
    await switchOn(card);
    const tryThem = card.getByRole("button", { name: "Try the words" });
    await tryThem.click();
    await say(page);
    await expect(card.getByRole("alert")).toContainText(
      "The speech model could not look at what was said",
    );
    await say(page);
    const accept = card.getByRole("button", { name: "Accept this too" });
    await accept.focus();
    await page.keyboard.press("Enter");
    await expect(card.getByRole("alert")).toHaveCount(0);
    const stop = card.getByRole("button", { name: "Stop trying" });
    await expect(stop).toBeFocused();
    await say(page);
    await accept.click();
    await card
      .getByRole("button", { name: /^Remove/ })
      .first()
      .focus();
    await page.keyboard.press("Enter");
    await expect(stop).toBeFocused();

    // Also where nobody can try, since there is nothing to hear.
    await stop.click();
    await unplugMicrophone(page);
    await page.evaluate(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException("gone", "NotFoundError");
      };
      navigator.mediaDevices.dispatchEvent(new Event("devicechange"));
    });
    await expect(card.getByText("No microphone gives a sound.")).toBeVisible();
    await card.getByRole("button", { name: /^Remove/ }).focus();
    await page.keyboard.press("Enter");
    await expect(tryThem).toBeFocused();
    await expect(tryThem).toBeDisabled();
    await card.getByLabel("What they start").selectOption("question");
    await expect(
      card.getByText("Sonolect also reads what is selected"),
    ).toBeVisible();
  });

  test("can be switched off in the tray", async ({ page }) => {
    const card = await open(page);
    await switchOn(card);
    await emitNativeEvent(page, "sonolect://tray/action", "spoken-start");
    await expect(
      card.getByLabel("Start when I say some words"),
    ).not.toBeChecked();
    await expect(card.getByText("Listening for")).toHaveCount(0);
  });

  test("are only there on Windows", async ({ page }) => {
    const card = await open(
      page,
      { settings: { spokenStart: true } },
      "MacIntel",
    );
    await openSettings(page, "start");
    await expect(page.locator("#capture-start")).toBeVisible();
    await openSettings(page, "spoken-start");
    await expect(card).toHaveCount(0);
  });

  for (const locale of ["en", "de", "es", "fr", "it", "pt"])
    test(`fit a small window (${locale})`, async ({ page }) => {
      await page.setViewportSize({ width: 560, height: 700 });
      const card = await open(page, {
        locale,
        settings: {
          spokenStartLearned: ["OK so now select.", "Oh, case on a lecture"],
        },
      });
      await switchOn(card);
      await card.locator(".studio-spoken-try button").click();
      await expect(card.locator(".studio-spoken-try p")).not.toBeEmpty();
      await card.scrollIntoViewIfNeeded();
      expect(
        await card.evaluate((element) =>
          [element, ...element.querySelectorAll("*")]
            .filter((one) => one.scrollWidth > one.clientWidth + 1)
            .filter((one) => getComputedStyle(one).display !== "inline")
            .map((one) => one.className || one.tagName),
        ),
      ).toEqual([]);
    });
});
