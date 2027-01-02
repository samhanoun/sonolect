import { expect, test, type Page } from "@playwright/test";
import { LAUNCH_LOCALES, LOCALE_NAMES } from "../src/i18n";
import { TEXTS } from "../scripts/locales";
import { textIn } from "./support/texts";
import { calendarOf, statesOfCalls, workFile } from "./support/calls";
import { statesOfLanguages } from "./support/languages";
import { installMockTauri, type MockCapture } from "./support/mockTauri";
import {
  everySettingsGroup,
  everywhere,
  openPage,
  openSettings,
  pageButton,
} from "./support/navigate";
import { notesStates, SMALLEST } from "./support/notes";

const recordings: MockCapture[] = [
  {
    id: "1700000000000-42",
    createdAtMs: Date.UTC(2026, 10, 19, 9, 30),
    durationMs: 61_000,
    transcript: "Good morning everyone. Shall we start?",
    error: null,
    language: "en",
  },
  {
    id: "1700000000000-43",
    createdAtMs: Date.UTC(2026, 10, 18, 9, 30),
    durationMs: 1000,
    transcript: null,
    error: "The speech model could not be loaded.",
    language: null,
  },
];

const openIn = async (
  page: Page,
  locale: string,
  textSize = "100",
  more: Parameters<typeof installMockTauri>[2] = {},
) => {
  await installMockTauri(page, recordings, {
    calendar: {
      used: { kind: "address", host: "calendar.example.com" },
      text: calendarOf("Plan", "Lunch"),
    },
    ...more,
    textModels: [{ id: "llama3.2" }],
    update: { state: "ready", version: "0.2.0", notes: "Faster start." },
  });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "platform", { get: () => "Win32" }),
  );
  await page.addInitScript(
    ([locale = "", textSize = ""]) => {
      localStorage.setItem("sonolect.locale", locale);
      localStorage.setItem("sonolect.textSize", textSize);
      localStorage.setItem(
        "sonolect.dictation.v1",
        JSON.stringify({
          appRules: [
            { exe: "code.exe", name: "Visual Studio Code", method: "auto" },
          ],
        }),
      );
    },
    [locale, textSize],
  );
  await page.goto("/");
};

/** The parts of the window that are wider than their place. */
const tooWide = (page: Page) =>
  page.evaluate(() =>
    [
      ...document.querySelectorAll(
        ".studio-main, .studio-sidebar, .studio-notes-window, .studio-notes-window :is(header, footer, .studio-note, .studio-note > :not(.away), .studio-tag-field)",
      ),
    ]
      .filter((element) => element.scrollWidth > element.clientWidth + 1)
      .map((element) => element.className || element.tagName),
  );

/**
 * What is squeezed in the small window for notes: less than two lines of what
 * is read or written there can be seen, or something lies over it.
 */
const tooLow = (page: Page) =>
  page.evaluate(() => {
    const low: string[] = [];
    const { scrollHeight } = document.documentElement;
    if (scrollHeight > window.innerHeight)
      low.push(`the window: ${scrollHeight} of ${window.innerHeight}`);
    const isTagged = document.querySelector(".studio-tag-field") !== null;
    for (const element of document.querySelectorAll(
      ".studio-note > textarea:not(.away), .studio-note-preview, .studio-note-list, .studio-note-version, .studio-note-versions > ul, .studio-note-versions > p, .studio-tag-field input",
    )) {
      // While somebody writes tags, those need the room.
      if (isTagged && element.matches("textarea")) continue;
      let { top, bottom } = element.getBoundingClientRect();
      for (
        let around = element.parentElement;
        around;
        around = around.parentElement
      ) {
        if (getComputedStyle(around).overflowY === "visible") continue;
        const place = around.getBoundingClientRect();
        top = Math.max(top, place.top);
        bottom = Math.min(bottom, place.bottom);
      }
      const bar = document.querySelector(".studio-note-versions-bar");
      if (bar && !element.contains(bar))
        bottom = Math.min(bottom, bar.getBoundingClientRect().top);
      // A whole field, one earlier version, or two lines of a text.
      const entry = element.matches("input")
        ? element
        : element.querySelector(":scope > li");
      const needs = entry
        ? Math.floor(entry.getBoundingClientRect().height)
        : 2 *
          parseFloat(getComputedStyle(element).lineHeight) *
          ((element as { currentCSSZoom?: number }).currentCSSZoom ?? 1);
      if (bottom - top < needs)
        low.push(
          `${element.className || element.tagName}: ${bottom - top} of ${needs}`,
        );
    }
    // What is said can be read from its first line.
    for (const bar of document.querySelectorAll(".studio-notes-said")) {
      const text = document.createRange();
      text.selectNodeContents(bar);
      const above =
        bar.getBoundingClientRect().top - text.getBoundingClientRect().top;
      if (above > 0) low.push(`what is said: ${above} above its edge`);
    }
    return low;
  });

/**
 * The settings whose control leaves its place, or leaves no room for the name
 * of the setting beside it.
 */
const squeezed = (page: Page) =>
  page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLLabelElement>(
        ".studio-settings-group label:has(> :is(select, input))",
      ),
    ]
      .filter((row) => row.checkVisibility())
      .flatMap((row) => {
        const name = row.textContent?.trim().slice(0, 40);
        const place = row.getBoundingClientRect();
        const field = row.querySelector(":scope > :is(select, input)")!;
        const control = field.getBoundingClientRect();
        if (control.right > place.right + 1 || control.left < place.left - 1)
          return [`${name}: leaves its place`];
        // Below its name, a field takes the whole line in the narrowest window.
        const narrow =
          document.querySelector(".studio-settings-menu")!.clientWidth < 200;
        if (
          narrow &&
          getComputedStyle(row).gridTemplateColumns.split(" ").length === 1 &&
          field.matches("select, [type=text], [type=number], :not([type])") &&
          getComputedStyle(row).display === "grid" &&
          !row.matches(".studio-long-choice") &&
          control.width < place.width * 0.95
        )
          return [`${name}: does not fill its line`];
        const { display, gridTemplateColumns } = getComputedStyle(row);
        const [words = "", ...others] = gridTemplateColumns.split(" ");
        return display === "grid" &&
          others.length === 1 &&
          !row.matches(".studio-option, .studio-choice") &&
          parseFloat(words) < row.clientWidth * 0.35
          ? [`${name}: ${words} of ${row.clientWidth} px for its name`]
          : [];
      }),
  );

/** What a button or a field cuts off. */
const cutOff = (page: Page) =>
  page.evaluate(() => {
    const cut = [
      ...document.querySelectorAll(
        ".studio-shell :is(button, label, h1, h2, h3, legend, summary, .studio-tabs *, .studio-nav-name)",
      ),
    ].filter(
      (element) =>
        element.scrollWidth > element.clientWidth + 1 &&
        element.clientWidth > 1 &&
        // The narrow menu shows its icons, and keeps the names for listeners.
        getComputedStyle(element).opacity !== "0" &&
        getComputedStyle(element).overflowX !== "visible",
    );
    // A menu and an empty field do not tell that their text is cut: measure it.
    const pen = document.createElement("canvas").getContext("2d")!;
    const arrow = 18;
    const fields = [
      ...document.querySelectorAll<HTMLSelectElement | HTMLInputElement>(
        "select, input[placeholder]",
      ),
    ].flatMap((field) => {
      // A field that is not shown has no box, and no room to measure. Nor has
      // one that lies unseen over the icon that says the same.
      if (!field.checkVisibility({ opacityProperty: true })) return [];
      const style = getComputedStyle(field);
      pen.font = style.font;
      const menu = field instanceof HTMLSelectElement;
      // From the outside in: whether the inner width of a field counts its
      // padding depends on the version of the browser.
      const room =
        field.offsetWidth -
        parseFloat(style.borderLeftWidth) -
        parseFloat(style.borderRightWidth) -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight) -
        // Without the arrow of the system, its own one lies in the padding.
        (menu && style.appearance !== "none" ? arrow : 0);
      const texts = menu
        ? [...field.options].map(({ text }) => text)
        : [field.placeholder];
      return texts.flatMap((text) => {
        const { width } = pen.measureText(text);
        return width > room
          ? [`${text} (${Math.ceil(width)} px, room for ${Math.floor(room)})`]
          : [];
      });
    });
    return [...cut.map(({ textContent }) => textContent ?? ""), ...fields];
  });

for (const locale of LAUNCH_LOCALES)
  for (const textSize of ["100", "125"])
    test(`the settings have room in the usual window, ${locale} at ${textSize} %`, async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width: 1200, height: 800 });
      await openIn(page, locale, textSize);
      await everySettingsGroup(page, async (group) => {
        await page.evaluate(() => {
          for (const more of document.querySelectorAll("details"))
            more.open = true;
        });
        expect.soft(await tooWide(page), group).toEqual([]);
        expect.soft(await squeezed(page), group).toEqual([]);
        expect.soft(await cutOff(page), group).toEqual([]);
      });
    });

for (const locale of LAUNCH_LOCALES) {
  if (locale === "en") continue;
  const text = textIn(TEXTS[locale]);

  test.describe(LOCALE_NAMES[locale], () => {
    for (const textSize of ["100", "125", "150"])
      test(`every page fits a small window at ${textSize} %`, async ({
        page,
      }) => {
        test.setTimeout(60_000);
        await page.setViewportSize({ width: 900, height: 760 });
        await openIn(page, locale, textSize);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await everywhere(page, async (where) => {
          await page.evaluate(() => {
            for (const more of document.querySelectorAll("details"))
              more.open = true;
          });
          expect.soft(await tooWide(page), where).toEqual([]);
          expect.soft(await squeezed(page), where).toEqual([]);
          // With the largest texts, an example in a field may be cut.
          if (textSize === "100")
            expect.soft(await cutOff(page), where).toEqual([]);
        });
      });

    test("what the fast and accurate model cannot do fits a small window", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 900, height: 760 });
      await openIn(page, locale, "100", {
        models: ["parakeet-tdt-0.6b-v3-q4_k"],
      });
      const fits = async (where: string) => {
        expect.soft(await tooWide(page), where).toEqual([]);
        expect.soft(await cutOff(page), where).toEqual([]);
      };
      const name = text("studio.firstRun.model.parakeet");
      for (const language of ["fr", "ja"]) {
        await openPage(page, "transcribe");
        await page
          .locator('select:has(option[value="ja"])')
          .last()
          .selectOption(language);
        for (const view of ["transcribe", "dictionary"] as const) {
          await openPage(page, view);
          await fits(view);
        }
        await everySettingsGroup(page, (group) => fits(`settings/${group}`));
      }
      await openSettings(page, "model");
      await expect(
        page.locator(".studio-speech-models strong", { hasText: name }),
      ).toBeVisible();
      await openSettings(page, "first-steps");
      await page
        .getByRole("button", { name: text("studio.firstRun.open") })
        .click();
      await page.locator(".studio-first ol button").nth(1).click();
      await expect(page.getByRole("radio", { name })).toBeChecked();
      // They have the window for themselves.
      const wider = await page
        .locator(".studio-first")
        .evaluate((all) => all.scrollWidth - all.clientWidth);
      expect(wider).toBeLessThanOrEqual(1);
    });

    test("several languages fit a small window", async ({ context }) => {
      test.setTimeout(60_000);
      const newPage = async () => {
        const page = await context.newPage();
        await page.setViewportSize({ width: 900, height: 760 });
        return page;
      };
      for await (const { page, state } of statesOfLanguages(newPage, {
        locale,
      })) {
        expect.soft(await tooWide(page), state).toEqual([]);
        expect.soft(await cutOff(page), state).toEqual([]);
      }
    });

    test("every state of a call fits a small window", async ({ page }) => {
      await page.setViewportSize({ width: 900, height: 760 });
      await openIn(page, locale, "100", {
        hold: ["call_finish"],
        speakerModel: false,
        systemAudio: true,
        calendar: { used: workFile, text: calendarOf("Plan", "Lunch") },
      });
      await openPage(page, "meeting");
      for await (const state of statesOfCalls(page, locale)) {
        expect.soft(await tooWide(page), state).toEqual([]);
        expect.soft(await cutOff(page), state).toEqual([]);
        // The name of a microphone may be cut, but not what we say ourselves.
        const computer = page.locator(".studio-call-side.others small");
        for (const source of await computer.all())
          expect
            .soft(
              await source.evaluate(
                (text) => text.scrollWidth - text.clientWidth,
              ),
              state,
            )
            .toBeLessThanOrEqual(0);
      }
    });

    for (const textSize of ["100", "125", "150"])
      test(`the notes fit the smallest window at ${textSize} %`, async ({
        page,
      }) => {
        test.setTimeout(60_000);
        await page.setViewportSize({ width: 900, height: 760 });
        for await (const { state, at } of notesStates(
          page,
          { locale, textSize },
          SMALLEST,
        )) {
          await expect(at.locator("html")).toHaveAttribute("lang", locale);
          expect.soft(await tooWide(at), state).toEqual([]);
          if (at !== page) expect.soft(await tooLow(at), state).toEqual([]);
          if (textSize === "100")
            expect.soft(await cutOff(at), state).toEqual([]);
        }
      });

    test("it is chosen in the settings, at once and for later", async ({
      page,
    }) => {
      await openIn(page, "en");
      await openSettings(page, "language");
      await page.getByLabel("Interface language").selectOption(locale);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        text("studio.nav.settings"),
      );
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      expect(
        await page.evaluate(() => localStorage.getItem("sonolect.locale")),
      ).toBe(locale);
    });

    test.describe("on a computer in this language", () => {
      test.use({ locale: `${locale}-${locale.toUpperCase()}` });

      test("it starts in it", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        const library = pageButton(page, "library");
        await expect(library).toBeVisible();
        await expect(library).toHaveAccessibleName(text("studio.nav.library"));
      });
    });
  });
}

test("a small window still has the buttons that fill in a snippet", async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 760 });
  await openIn(page, "en");
  await openPage(page, "snippets");
  const parts = page.getByRole("group", { name: "Fills itself in:" });
  await expect(parts.getByRole("button")).toHaveCount(10);
  await parts.getByRole("button", { name: "Date", exact: true }).click();
  await expect(page.getByLabel("Text to insert")).toHaveValue("{{date}}");
});
