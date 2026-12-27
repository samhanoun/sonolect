import { expect, test, type Page } from "@playwright/test";
import { assistantStates } from "./support/assistant";
import {
  aConversation,
  calendarOf,
  callState,
  workFile,
} from "./support/calls";
import { faintThings } from "./support/contrast";
import { statesOfLanguages } from "./support/languages";
import { installMicrophone } from "./support/microphone";
import { installMockTauri, type MockCapture } from "./support/mockTauri";

const PAGES = 12;
const PARAKEET = "parakeet-tdt-0.6b-v3-q4_k";

const recordings: MockCapture[] = [
  {
    id: "1700000000000-42",
    createdAtMs: Date.UTC(2026, 10, 19, 9, 30),
    durationMs: 1000,
    transcript: "Good morning everyone. Shall we start? Yes, let us begin.",
    error: null,
    language: "en",
    segments: [
      {
        startMs: 0,
        endMs: 300,
        text: "Good morning everyone.",
        speaker: "Ada",
      },
      { startMs: 300, endMs: 600, text: "Shall we start?", speaker: "Grace" },
      { startMs: 600, endMs: 1000, text: "Yes, let us begin.", speaker: "Ada" },
    ],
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

/** Copies of what could not be read: their pages say so. */
const DAMAGED = {
  "snippets.damaged": '[{"trigger":"my link"',
  "dictation.v1.damaged": "{",
};

/** The settings as a user left them, for the page and what runs before it. */
async function openWith(
  page: Page,
  saved: Record<string, string>,
  more: Parameters<typeof installMockTauri>[2] = {},
) {
  await installMicrophone(page, false);
  await installMockTauri(page, recordings, {
    textModels: [{ id: "llama3.2" }],
    graphicsCards: {
      names: ["Example card"],
      chosen: "Example card",
      problem: null,
    },
    update: { state: "ready", version: "0.2.0", notes: "Faster start." },
    calendar: { used: workFile, text: calendarOf("Plan of the week", "Lunch") },
    ...more,
  });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "platform", { get: () => "Win32" }),
  );
  await page.addInitScript(
    (saved) => {
      for (const [name, value] of Object.entries(saved))
        window.localStorage.setItem(`sonolect.${name}`, value);
    },
    { ...DAMAGED, ...saved },
  );
  await page.goto("/");
}

const file = (name: string, content: string) => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.from(content),
});

const pageButton = (page: Page, position: number) =>
  page.locator(".studio-nav-group nav button").nth(position);

/** Everything there is to read, one state of the studio after the other. */
async function* states(page: Page) {
  for (let position = 0; position < PAGES; position++) {
    await pageButton(page, position).click();
    // Colours change over a moment.
    await page.waitForTimeout(250);
    await page.evaluate(() => {
      for (const more of document.querySelectorAll("details")) more.open = true;
    });
    yield `page ${position + 1}`;
  }
  const library = 4;
  await pageButton(page, library).click();
  await page.getByRole("checkbox").first().check({ force: true });
  yield "chosen recordings";
  await page
    .getByLabel("Import transcripts")
    .setInputFiles([
      file("Weekly.srt", "1\n00:00:01,000 --> 00:00:03,500\nAda: Hello.\n"),
      file("picture.json", "{}"),
    ]);
  await expect(page.locator(".words-problems")).toBeVisible();
  yield "transcripts from files";
  await page.getByRole("button", { name: "Add 1 transcript" }).click();
  await expect(page.locator(".studio-undoable")).toBeVisible();
  yield "added transcripts";
  await pageButton(page, library + 3).click();
  await page.getByLabel("Word or name").fill("Linus");
  await page.getByLabel("Often heard as").fill("line us, linen us, li");
  await page
    .getByLabel("Import", { exact: true })
    .setInputFiles(
      file(
        "words.csv",
        "Word,Heard,Note\nkubectl,cube cuttle,a tool\nGrace,,\nGrace,,",
      ),
    );
  await expect(page.locator(".words-columns")).toBeVisible();
  yield "words from a file";
  await pageButton(page, library + 4).click();
  await page.getByLabel("Text to insert").fill("<{{clipboard}}> {{cursor}}");
  await page
    .getByLabel("Import", { exact: true })
    .setInputFiles(
      file("other.json", '[{"name":"my link","text":"<{{clipboard}}>"}]'),
    );
  await expect(page.getByText(/copied last. Read it/)).toBeVisible();
  yield "a snippet that pastes what was copied";
  await pageButton(page, library + 1).click();
  await page.getByRole("button", { name: "New note" }).click();
  await page.keyboard.type("Shopping");
  yield "a note";
  await pageButton(page, PAGES - 2).click();
  await page
    .locator(".studio-tabs")
    .getByRole("button", { name: "Speech to text" })
    .click();
  await page.getByLabel("Speech to text provider").selectOption("deepgram");
  await page.waitForTimeout(250);
  yield "a speech service";
  await page.keyboard.press("Control+k");
  await expect(page.locator(".studio-command")).toBeVisible();
  yield "command palette";
  await page.keyboard.press("Escape");
  await pageButton(page, PAGES - 1).click();
  await page
    .getByRole("combobox", { name: "Search the settings" })
    .fill("bubble");
  yield "search in the settings";
  await page.keyboard.press("Escape");
  const calendar = page.getByRole("group", { name: "Your calendar" });
  await calendar
    .getByLabel("Or the private address")
    .fill("https://calendar.example.com/basic.ics");
  await calendar.getByRole("button", { name: "Use this address" }).click();
  await expect(calendar.locator(".studio-notice")).toBeVisible();
  yield "a calendar, and an address that is refused";
  await page.getByRole("button", { name: "Look for updates now" }).click();
  await page.getByText("What is new", { exact: true }).click();
  yield "an update";
  await page.getByRole("button", { name: "See all shortcuts" }).click();
  await expect(page.locator(".studio-keys-sheet")).toBeVisible();
  yield "list of shortcuts";
  await page.keyboard.press("Escape");
  await pageButton(page, library).click();
  await page
    .getByRole("button", { name: /^Open editor/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Segments", exact: true }).click();
  await page.getByLabel("Select segment 1", { exact: true }).check();
  yield "segments";
  await pageButton(page, library - 2).click();
  await page.getByRole("button", { name: "Start recording" }).click();
  yield "whether the others in a call agree";
  await page.getByRole("button", { name: "They know, start" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  await aConversation(page);
  await callState(page, {
    elapsedMs: 118 * 60_000,
    you: { deadMs: 70_000 },
    others: { deadMs: 130_000 },
  });
  yield "a call with two silent sides";
  await page.getByRole("button", { name: "Throw away" }).click();
  yield "a call that is thrown away";
  await page.getByRole("button", { name: "Keep it" }).click();
  await page.getByRole("button", { name: "Stop recording" }).click();
  await expect(page.getByRole("group", { name: "Who is who?" })).toBeVisible();
  yield "a call that is saved, with its event and names";
  await page.getByRole("button", { name: "Open the Library" }).click();
  await page.getByRole("button", { name: "Add notes" }).click();
  yield "notes of a call";
  await page.locator(".studio-new-recording").click();
  await expect(page.locator(".studio-recording-dock")).toBeVisible();
  await page.waitForTimeout(250);
  yield "a recording";
  await expect(page.locator(".studio-dock-notice")).toBeVisible();
  yield "a recording that hears nothing";
  await page.locator(".studio-recording-dock button").last().click();
  await expect(page.locator(".studio-dock-help")).toBeVisible();
  yield "a recording that was added to the open text";
}

/** The first steps, from the settings to the practice field. */
async function* firstSteps(page: Page) {
  await pageButton(page, PAGES - 1).click();
  await page
    .getByRole("button", { name: "Go through the first steps" })
    .click();
  const steps = page.locator(".studio-first ol button");
  await expect(steps).toHaveCount(6);
  for (let position = 0; position < 6; position++) {
    await steps.nth(position).click();
    await page.waitForTimeout(250);
    yield `step ${position + 1}`;
  }
  await page.getByRole("button", { name: "Finish later" }).click();
  await expect(page.locator(".studio-first-waits")).toBeVisible();
  yield "the first steps wait on Home";
}

/** How far the studio is wider than its window, or a text than its card. */
const sticksOut = (page: Page) =>
  page.evaluate(() =>
    [".studio-main", ".studio-sidebar", ".studio-topbar"].filter((place) => {
      const element = document.querySelector(place)!;
      return element.scrollWidth > element.clientWidth + 1;
    }),
  );

for (const theme of ["dark", "light"]) {
  test(`everything is easy to read in the ${theme} theme`, async ({ page }) => {
    test.setTimeout(120_000);
    await openWith(page, { theme });
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    for await (const state of states(page))
      expect.soft(await faintThings(page), state).toEqual([]);
  });
}

for (const theme of ["dark", "light"])
  test(`the first steps are easy to read in the ${theme} theme`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await openWith(page, { theme });
    for await (const step of firstSteps(page))
      expect.soft(await faintThings(page), step).toEqual([]);
  });

for (const theme of ["dark", "light"])
  test(`what a Mac has to allow is easy to read in the ${theme} theme`, async ({
    page,
  }) => {
    await installMockTauri(page, [], { macAccess: "missing" });
    await page.addInitScript((theme) => {
      Object.defineProperty(navigator, "platform", { get: () => "MacIntel" });
      window.localStorage.setItem("sonolect.theme", theme);
    }, theme);
    await page.goto("/");
    await pageButton(page, PAGES - 1).click();
    const card = page.getByRole("region", { name: "Where your words go" });
    const missing = card.getByRole("group", { name: "Let Sonolect paste" });
    await expect(missing).toBeVisible();
    await page.waitForTimeout(250);
    expect.soft(await faintThings(page), "missing").toEqual([]);

    // Back from the settings of the Mac, where the user switched it on.
    await missing.getByRole("button").click();
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(card.getByText("Sonolect can paste now.")).toBeVisible();
    await expect(missing).toHaveCount(0);
    expect.soft(await faintThings(page), "allowed").toEqual([]);
    // Nobody is told again.
    await pageButton(page, 0).click();
    await pageButton(page, PAGES - 1).click();
    await expect(card.getByText("Paste automatically")).toBeVisible();
    await expect(card.locator(".studio-mac-access")).toHaveCount(0);
  });

for (const theme of ["dark", "light"])
  test(`the assistant is easy to read in the ${theme} theme`, async ({
    context,
  }) => {
    test.setTimeout(120_000);
    for await (const { state, answers } of assistantStates(context, {
      theme,
    })) {
      await expect(answers.locator("html")).toHaveAttribute(
        "data-theme",
        theme,
      );
      expect.soft(await faintThings(answers), state).toEqual([]);
    }
  });

for (const theme of ["dark", "light"])
  test(`what Parakeet cannot do is easy to read in the ${theme} theme`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const alone = { models: [PARAKEET], graphicsCards: undefined };
    // In use, for a language it hears and for one that it does not.
    await openWith(page, { theme, sttLanguage: "ja" }, alone);
    for (const position of [1, 7, PAGES - 1]) {
      await pageButton(page, position).click();
      await page.waitForTimeout(250);
      expect.soft(await faintThings(page), `page ${position + 1}`).toEqual([]);
    }
    await page
      .getByRole("combobox", { name: "Dictation language" })
      .selectOption("fr");
    for (const position of [1, 7, PAGES - 1]) {
      await pageButton(page, position).click();
      await page.waitForTimeout(250);
      expect.soft(await faintThings(page), `page ${position + 1}`).toEqual([]);
    }
    for await (const step of firstSteps(page))
      expect.soft(await faintThings(page), step).toEqual([]);
  });

for (const theme of ["dark", "light"])
  test(`several languages are easy to read in the ${theme} theme`, async ({
    context,
  }) => {
    test.setTimeout(60_000);
    const states = statesOfLanguages(() => context.newPage(), { theme });
    for await (const { page, state } of states)
      expect.soft(await faintThings(page), state).toEqual([]);
  });

test("the first steps fit a small window with large texts", async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await openWith(page, { textSize: "125", locale: "en" });
  for await (const step of firstSteps(page)) {
    const wider = await page
      .locator(".studio-first, .studio-main")
      .evaluate((all) => all.scrollWidth - all.clientWidth);
    expect(wider, step).toBeLessThanOrEqual(1);
  }
});

test("the settings change the look at once, and it is still so later", async ({
  page,
}) => {
  await openWith(page, {});
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await pageButton(page, PAGES - 1).click();
  const card = page.getByRole("region", { name: "Appearance" });
  await card.getByRole("radio", { name: "Light" }).check({ force: true });
  await expect(root).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".studio-main")).toHaveCSS(
    "color",
    "rgb(22, 30, 24)",
  );
  // The arrow keys choose, as in any group of choices.
  await page.keyboard.press("ArrowRight");
  await expect(
    card.getByRole("radio", { name: "Like the system" }),
  ).toBeFocused();
  await page.emulateMedia({ colorScheme: "light" });
  await expect(root).toHaveAttribute("data-theme", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).toHaveAttribute("data-theme", "dark");

  await card.getByRole("radio", { name: /^Largest/ }).check({ force: true });
  await expect(root).toHaveAttribute("data-text-size", "125");
  expect(
    await page.evaluate(() => [
      localStorage.getItem("sonolect.theme"),
      localStorage.getItem("sonolect.textSize"),
    ]),
  ).toEqual(["system", "125"]);
});

test("the first picture has the theme that was chosen", async ({ page }) => {
  await openWith(page, { theme: "light", textSize: "110" });
  // Without the app: only what comes before it.
  await page.route("**/src/main.tsx*", (route) => route.abort());
  await page.reload({ waitUntil: "commit" });
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-theme", "light");
  await expect(root).toHaveAttribute("data-text-size", "110");
});

for (const [width, textSize] of [
  [900, "125"],
  [1200, "125"],
  [900, "100"],
] as const)
  test(`nothing sticks out at ${width} px and ${textSize} %`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 760 });
    await openWith(page, { textSize, locale: "fr" });
    for (let position = 0; position < PAGES; position++) {
      await pageButton(page, position).click();
      expect(await sticksOut(page), `page ${position + 1}`).toEqual([]);
    }
  });
