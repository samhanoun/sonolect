import { expect, test, type Page } from "@playwright/test";
import { assistantStates } from "./support/assistant";
import {
  aConversation,
  calendarOf,
  callState,
  workFile,
} from "./support/calls";
import { faintThings } from "./support/contrast";
import { crowded } from "./support/crowded";
import { statesOfLanguages } from "./support/languages";
import {
  libraryNotes,
  libraryRecordings,
  libraryTrash,
  openRow,
} from "./support/library";
import { installMicrophone } from "./support/microphone";
import {
  everySettingsGroup,
  everywhere,
  openPage,
  openSettings,
} from "./support/navigate";
import { notesStates } from "./support/notes";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
  releaseNative,
  type MockCapture,
} from "./support/mockTauri";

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

/** A word of the user's own, and one that was learned. */
const WORDS = JSON.stringify([
  { id: "1", spoken: "Ada", replacement: "Ada" },
  { id: "2", spoken: "sono lect", replacement: "Sonolect", learned: true },
]);

/** The model for the online edit. */
const ONLINE_MODEL = JSON.stringify({
  text: { provider: "opencode", model: "edit-model" },
});

/** The settings as a user left them, for the page and what runs before it. */
async function openWith(
  page: Page,
  saved: Record<string, string>,
  more: Parameters<typeof installMockTauri>[2] = {},
) {
  await installMicrophone(page, false);
  await installMockTauri(page, recordings, {
    textModels: [{ id: "llama3.2" }],
    textAnswer: "Good morning, let us begin.",
    graphicsCards: {
      names: ["Example card"],
      chosen: "Example card",
      problem: null,
    },
    update: { state: "ready", version: "0.2.0", notes: "Faster start." },
    modelNow: { path: "D:/models/ggml-own.bin", state: "onCard" },
    calendar: { used: workFile, text: calendarOf("Plan of the week", "Lunch") },
    notesFolder: { "Plan.md": "Write to Ada." },
    hold: ["download_speaker_model"],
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
    {
      ...DAMAGED,
      dictionaryEntries: WORDS,
      "providers.v1": ONLINE_MODEL,
      ...saved,
    },
  );
  await page.goto("/");
}

const file = (name: string, content: string) => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.from(content),
});

/** Every page and every part of the settings, with all details open. */
const everyPage = (page: Page, look: (state: string) => Promise<void>) =>
  everywhere(page, async (where) => {
    // Colours change over a moment.
    await page.waitForTimeout(250);
    await page.evaluate(() => {
      for (const more of document.querySelectorAll("details")) more.open = true;
    });
    await look(where);
  });

/** What else there is to read, one state of the studio after the other. */
async function* states(page: Page) {
  await openPage(page, "library");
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
  await openPage(page, "dictionary");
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
  await page.getByRole("button", { name: "Learned: 1" }).click();
  yield "the learned words alone";
  await openPage(page, "snippets");
  await page.getByLabel("Text to insert").fill("<{{clipboard}}> {{cursor}}");
  await page
    .getByLabel("Import", { exact: true })
    .setInputFiles(
      file("other.json", '[{"name":"my link","text":"<{{clipboard}}>"}]'),
    );
  await expect(page.getByText(/copied last. Read it/)).toBeVisible();
  yield "a snippet that pastes what was copied";
  await openPage(page, "notes");
  await page.getByRole("button", { name: "New note" }).click();
  await page.keyboard.type("Shopping");
  yield "a note";
  await page.getByRole("button", { name: "Add a folder" }).click();
  await page.getByText("3 left out").click();
  yield "a folder of notes";
  await page.getByRole("button", { name: "Add 1 note", exact: true }).click();
  await expect(page.getByText("1 note added")).toBeVisible();
  yield "added notes";
  await openPage(page, "models");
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
  await openPage(page, "settings");
  await page
    .getByRole("combobox", { name: "Search the settings" })
    .fill("bubble");
  yield "search in the settings";
  await page.keyboard.press("Escape");
  await openSettings(page, "calls.calendar");
  const calendar = page.getByRole("group", { name: "Your calendar" });
  await calendar
    .getByLabel("Or the private address")
    .fill("https://calendar.example.com/basic.ics");
  await calendar.getByRole("button", { name: "Use this address" }).click();
  await expect(calendar.locator(".studio-notice")).toBeVisible();
  yield "a calendar, and an address that is refused";
  await openSettings(page, "updates");
  await page.getByRole("button", { name: "Look for updates now" }).click();
  // In the notice above the page, and in the card.
  const whatIsNew = page.getByText("What is new", { exact: true });
  await expect(whatIsNew).toHaveCount(2);
  for (const one of await whatIsNew.all()) await one.click();
  yield "an update";
  await emitNativeEvent(page, "sonolect://bubble/action", "toggle");
  await expect
    .poll(async () => (await nativeCalls(page, "capture_append")).length)
    .toBeGreaterThan(1);
  await emitNativeEvent(page, "sonolect://bubble/action", "finish");
  await openSettings(page, "report");
  await page.getByText("What happened last", { exact: true }).click();
  await expect(page.locator(".studio-happened dl")).toBeVisible();
  yield "how long the last dictation took";
  await openSettings(page, "own-program");
  const programs = page.getByRole("region", { name: "Your own programs" });
  await programs.getByRole("button", { name: "Choose a program" }).click();
  await programs.getByRole("button", { name: "Add another one" }).click();
  await expect(
    programs.getByRole("combobox", { name: "Program" }),
  ).toBeVisible();
  yield "programs of the user's own";
  await page.evaluate(() =>
    (
      window as unknown as { __sonolectE2ePrograms: (change: object) => void }
    ).__sonolectE2ePrograms({ changed: true }),
  );
  await openPage(page, "home");
  await openSettings(page, "own-program");
  await expect(
    programs.getByRole("button", { name: "Run it as it is now" }),
  ).toHaveCount(2);
  yield "programs that are other ones now";
  await openSettings(page, "model.speakers");
  const voices = page
    .locator(".studio-model-row")
    .filter({ has: page.getByRole("heading", { name: "Speaker model" }) });
  await voices.getByRole("button", { name: "Reinstall" }).click();
  await expect(voices.getByRole("button", { name: "Pause" })).toBeVisible();
  yield "a model on its way";
  await voices.getByRole("button", { name: "Pause" }).click();
  await expect(voices.getByText("Paused:")).toBeVisible();
  yield "a paused download";
  await voices.getByRole("button", { name: "Cancel" }).click();
  await openSettings(page, "shortcuts");
  await page.getByRole("button", { name: "See all shortcuts" }).click();
  await expect(page.locator(".studio-keys-sheet")).toBeVisible();
  yield "list of shortcuts";
  await page.keyboard.press("Escape");
  await openPage(page, "library");
  await page
    .getByRole("button", { name: /^Open editor/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Segments", exact: true }).click();
  await page.getByLabel("Select segment 1", { exact: true }).check();
  yield "segments";
  await page.getByRole("button", { name: "Text", exact: true }).click();
  await page.getByLabel("Processing mode").selectOption("cloud");
  const online = page.locator(".studio-online-edit");
  await online.evaluate((more: HTMLDetailsElement) => {
    more.open = true;
  });
  await online.getByRole("button", { name: "Preview online edit" }).click();
  const suggested = page.locator(".studio-edit-review");
  await expect(suggested).toContainText("Good morning, let us begin.");
  await page.getByLabel("Transcript editor").fill("Good morning.");
  await expect(suggested.locator(".studio-notice")).toBeVisible();
  yield "a suggested edit of a text that changed";
  await suggested.getByRole("button", { name: "Keep original" }).click();
  await page.getByLabel("Processing mode").selectOption("local");
  await openPage(page, "meeting");
  await page.getByRole("button", { name: "Start recording" }).click();
  yield "whether the others in a call agree";
  await page.getByRole("button", { name: "They know, start" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  // The timer is there before the call is, and what is said then is lost.
  await expect(page.getByRole("button", { name: "Throw away" })).toBeVisible();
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
  await openSettings(page, "first-steps");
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

/**
 * What the library can do beside its list. In every language: things are found
 * by what they are, not by their names.
 */
async function* libraryStates(page: Page) {
  const card = (id: string) => page.locator(`[data-row="${id}"]`);
  const action = async (id: string, icon: string) =>
    (await openRow(card(id)))
      .locator(".studio-card-actions button")
      .filter({ has: page.locator(`svg.lucide-${icon}`) });
  await openPage(page, "library");
  await page.locator(".studio-filters-button").click();
  await page
    .locator(".studio-filters .studio-tag-pills button")
    .first()
    .click();
  await page.locator(".studio-filters select").last().selectOption("days");
  await page
    .locator(".studio-filters input[type=date]")
    .first()
    .fill("2026-03-01");
  yield "filters";
  await page.locator(".studio-filters .studio-link").last().click();
  await page.locator(".studio-tag-manage li .studio-link").first().click();
  yield "all tags";
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.locator(".studio-filter-chips .studio-link").click();

  await page.locator(".studio-search").fill("printer friday");
  await expect(page.locator(".studio-library-day")).toHaveCount(0);
  yield "a search";
  await page.locator(".studio-search").fill("");
  await expect(page.locator(".studio-library-day")).not.toHaveCount(0);
  await (await action("5000-1", "tag")).click();
  yield "the tags of a recording";
  await page.keyboard.press("Escape");

  await card("4000-1").getByRole("checkbox").first().check();
  await card("3000-1").getByRole("checkbox").first().check();
  const chosen = page.locator(".studio-library-selection");
  const again = chosen
    .getByRole("button")
    .filter({ has: page.locator("svg.lucide-refresh-cw") });
  await again.click();
  yield "several are transcribed again";
  await card("4000-1").focus();
  await page.keyboard.press("Control+c");
  await expect(chosen.getByRole("status")).toBeVisible();
  yield "what was done, in the bar of the selection";
  await chosen.locator("form .studio-button").first().click();
  await expect(page.locator(".studio-retry-row")).toBeVisible();
  yield "one is transcribed, another one waits";
  await page.locator(".studio-retry-row button").click();
  await expect(page.locator(".studio-retry-row")).toHaveCount(0);
  await (await action("5000-1", "refresh-cw")).click();
  yield "how it is transcribed again";
  await card("5000-1").locator("form .studio-button").first().click();
  await expect(page.locator(".studio-retry-state progress")).toBeVisible();
  await releaseNative(page, "retry_local_capture");
  await expect(page.locator(".studio-compare del")).not.toHaveCount(0);
  yield "the old text beside the new one";
  await page.locator(".studio-compare button").first().click();

  await (await action("2000-1", "trash-2")).click();
  await expect(page.locator(".studio-library-undo button")).toBeVisible();
  yield "a recording that was deleted";
  await page
    .locator(".studio-page-actions button")
    .filter({ has: page.locator("svg.lucide-trash-2") })
    .click();
  // The one that was just deleted is among them.
  await expect(page.locator(".studio-trash-list li")).toHaveCount(4);
  yield "the trash";
  page.once("dialog", (dialog) => void dialog.accept());
  await page.locator(".studio-page-heading > button").click();
  await expect(page.locator(".studio-empty")).toBeVisible();
  yield "an empty trash";

  await openPage(page, "notes");
  await page.locator(".studio-notes-tags button").first().click();
  await page.locator(".studio-notes-own-tags button").click();
  yield "the tags of the notes";

  await openPage(page, "library");
  await (
    await openRow(card("4000-1"))
  )
    .locator(".studio-card-actions button")
    .filter({ hasText: "→" })
    .click();
  const summary = page.locator(".studio-editor-tools .studio-card").first();
  await expect(summary.getByRole("checkbox")).toHaveCount(2);
  await page
    .locator(".studio-transcript textarea, textarea")
    .first()
    .fill("Hm.");
  await expect(summary.locator(".studio-summary-older")).toBeVisible();
  yield "a summary that is older than its text";
  await summary.locator(".studio-summary-own").click();
  const templates = page.getByRole("region").filter({
    has: page.locator("#summary-templates"),
  });
  await templates.last().getByRole("button").last().click();
  yield "a template of one's own";

  await openPage(page, "insights");
  await page.locator(".studio-page button").first().click();
  yield "a week beside the one before";
  page.once("dialog", (dialog) => void dialog.accept());
  await page
    .locator(".studio-page button")
    .filter({ has: page.locator("svg") })
    .last()
    .click();
  await expect
    .poll(async () => (await nativeCalls(page, "usage_forget")).length)
    .toBe(1);
  yield "numbers that were removed";
}

/** The library with everything in it, a call that is typed about included. */
async function openLibrary(page: Page, saved: Record<string, string>) {
  const day = (ago: number) =>
    new Date(Date.now() - ago * 86_400_000).toLocaleDateString("en-CA");
  const counts = {
    dictations: 3,
    words: 1200,
    said: 1250,
    speakingMs: 600_000,
    apps: { Outlook: { dictations: 3, words: 1200 } },
    languages: { en: { dictations: 3, words: 1200 } },
    hours: { 9: 1200 },
  };
  page.setDefaultTimeout(10_000);
  await installMicrophone(page, false);
  await installMockTauri(page, libraryRecordings(), {
    textModels: [{ id: "llama3.2" }],
    notes: libraryNotes(),
    trash: libraryTrash(),
    usage: { days: { [day(1)]: counts, [day(8)]: counts } },
    heardAgain: "can you send me the budget for the painter until friday",
    textAnswer: "Can you send me the budget for the painter until Friday?",
    hold: ["retry_local_capture"],
  });
  await page.addInitScript(
    (saved) => {
      for (const [name, value] of Object.entries(saved))
        window.localStorage.setItem(`sonolect.${name}`, value);
    },
    { "dictation.v1": JSON.stringify({ textModel: "llama3.2" }), ...saved },
  );
  await page.goto("/");
}

/** How far the studio is wider than its window, or a text than its card. */
const sticksOut = (page: Page) =>
  page.evaluate(() =>
    [
      ".studio-main",
      ".studio-sidebar",
      // These scroll on their own, so the page does not show it.
      ".studio-library-side",
      ".studio-library-open:not([hidden])",
      ".studio-tag-manage > ul",
    ].filter((place) =>
      [...document.querySelectorAll(place)].some(
        (one) => one.scrollWidth > one.clientWidth + 1,
      ),
    ),
  );

for (const theme of ["dark", "light"]) {
  test(`everything is easy to read in the ${theme} theme`, async ({ page }) => {
    test.setTimeout(120_000);
    await openWith(page, { theme });
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const look = async (state: string) =>
      expect.soft(await faintThings(page), state).toEqual([]);
    await everyPage(page, look);
    for await (const state of states(page)) await look(state);
  });
}

for (const theme of ["dark", "light"])
  test(`the library is easy to read in the ${theme} theme`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openLibrary(page, { theme });
    for await (const state of libraryStates(page)) {
      await page.waitForTimeout(250);
      expect.soft(await faintThings(page), state).toEqual([]);
    }
  });

for (const [locale, textSize] of [
  ["de", "125"],
  ["fr", "100"],
] as const)
  test(`nothing of the library sticks out in a small window (${locale})`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 900, height: 760 });
    await openLibrary(page, { locale, textSize });
    for await (const state of libraryStates(page))
      expect.soft(await sticksOut(page), state).toEqual([]);
  });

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
    await openSettings(page, "paste");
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
    await openPage(page, "home");
    await openSettings(page, "paste");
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
  test(`the notes are easy to read in the ${theme} theme`, async ({ page }) => {
    test.setTimeout(60_000);
    for await (const { state, at } of notesStates(page, { theme })) {
      await expect(at.locator("html")).toHaveAttribute("data-theme", theme);
      // Colours change over a moment.
      await at.waitForTimeout(250);
      expect.soft(await faintThings(at), state).toEqual([]);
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
    const look = async (where: string) => {
      await page.waitForTimeout(250);
      expect.soft(await faintThings(page), where).toEqual([]);
    };
    const whereItIsSaid = async () => {
      for (const view of ["transcribe", "dictionary"] as const) {
        await openPage(page, view);
        await look(view);
      }
      await everySettingsGroup(page, (group) => look(`settings/${group}`));
    };
    await whereItIsSaid();
    await openSettings(page, "speech-language");
    await page
      .getByRole("combobox", { name: "Dictation language" })
      .selectOption("fr");
    await whereItIsSaid();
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

/** What is chosen or drawn, and cannot be told from the page behind it. */
const lostInContrast = (page: Page) =>
  page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement("i"));
    const system = (name: string) => {
      probe.style.color = name;
      return getComputedStyle(probe).color;
    };
    const [canvas, highlight] = [system("Canvas"), system("Highlight")];
    probe.remove();
    const shown = (all: string) =>
      [...document.querySelectorAll(all)].filter((one) =>
        one.checkVisibility(),
      );
    const chosen = shown(
      "[aria-current]:not([aria-current='false']), [aria-pressed='true'], [aria-selected='true'], .studio-choice:has(input:checked)",
    ).filter((one) => {
      // A recording of the library is chosen by the frame of its entry.
      const css = getComputedStyle(
        one.matches(".studio-library-row")
          ? one.querySelector(".studio-library-item")!
          : one,
      );
      return ![css.backgroundColor, css.color, css.borderColor].includes(
        highlight,
      );
    });
    const drawn = shown(
      ".studio-signal-bars i, .studio-call-strip i, .studio-dock-level i, .studio-library-columns i, .studio-home-week i, .studio-live-dot, .studio-look-picture i",
    ).filter((one) => {
      const css = getComputedStyle(one);
      return css.backgroundColor === canvas && css.backgroundImage === "none";
    });
    return [...chosen, ...drawn].map((one) => one.outerHTML.slice(0, 120));
  });

for (const colorScheme of ["dark", "light"] as const)
  test(`a contrast theme of Windows shows everything (${colorScheme})`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({
      forcedColors: "active",
      colorScheme,
      // Colours change at once.
      reducedMotion: "reduce",
    });
    await openWith(page, {});
    const look = async (state: string) => {
      expect.soft(await lostInContrast(page), state).toEqual([]);
      expect.soft(await faintThings(page), state).toEqual([]);
    };
    await everyPage(page, look);
    for await (const state of states(page)) await look(state);
  });

for (const colorScheme of ["dark", "light"] as const)
  test(`a contrast theme shows everything in the notes (${colorScheme})`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const theme = {
      forcedColors: "active",
      colorScheme,
      reducedMotion: "reduce",
    } as const;
    await page.emulateMedia(theme);
    // The small window is a page of its own.
    page.context().on("page", (small) => void small.emulateMedia(theme));
    for await (const { state, at } of notesStates(page, {})) {
      expect(
        await at.evaluate(() => matchMedia("(forced-colors: active)").matches),
      ).toBe(true);
      expect.soft(await lostInContrast(at), state).toEqual([]);
      expect.soft(await faintThings(at), state).toEqual([]);
    }
  });

test("nothing shines through once the system says so", async ({ page }) => {
  const client = await page.context().newCDPSession(page);
  await client.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
  });
  await openWith(page, { theme: "light" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.keyboard.press("Control+k");
  const palette = page.locator(".studio-command");
  await expect(palette).toBeVisible();
  const alpha = (css: string) =>
    Number(/^rgba\(.*, ([\d.]+)\)$/.exec(css)?.[1] ?? 1);
  expect(
    alpha(
      await palette.evaluate(
        (dialog) => getComputedStyle(dialog, "::backdrop").backgroundColor,
      ),
    ),
  ).toBe(1);

  // The bubble floats over every other window.
  const bubble = await page.context().newPage();
  const itsClient = await bubble.context().newCDPSession(bubble);
  await itsClient.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
  });
  await installMockTauri(bubble, []);
  await bubble.goto("/?window=recorder");
  const pill = bubble.locator(".bubble");
  await expect(pill).toBeVisible();
  await expect(pill).toHaveCSS("opacity", "1");
  expect(
    await pill.evaluate((one) => {
      const css = getComputedStyle(one);
      return ["--glass-top", "--glass-bottom"].map((name) =>
        css.getPropertyValue(name),
      );
    }),
  ).toEqual(["#2e4638", "#0e1611"]);
});

test("the first steps fit a small window with large texts", async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await openWith(page, { textSize: "150", locale: "en" });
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
  await openSettings(page, "look");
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
  await expect(root).toHaveAttribute("data-text-size", "150");
  expect(
    await page.evaluate(() => [
      localStorage.getItem("sonolect.theme"),
      localStorage.getItem("sonolect.textSize"),
    ]),
  ).toEqual(["system", "150"]);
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

/** Not every computer has the narrow font of Windows. */
const WIDE_FONT = 'Verdana, "DejaVu Sans"';

test("everything has its place with a wide font", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 900, height: 760 });
  await openWith(page, { textSize: "150", locale: "fr" });
  await page.addStyleTag({
    content: `* { font-family: ${WIDE_FONT} !important; }`,
  });
  await everywhere(page, async (where) => {
    expect.soft(await sticksOut(page), where).toEqual([]);
  });
});

for (const [width, textSize, locale] of [
  [900, "125", "fr"],
  [900, "150", "fr"],
  // Longer words, and longer lines, than in French.
  [900, "150", "de"],
  [900, "150", "es"],
  [1200, "150", "fr"],
  [1200, "125", "fr"],
  [900, "100", "fr"],
] as const)
  test(`everything has its place at ${width} px and ${textSize} % (${locale})`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 760 });
    await openWith(page, { textSize, locale });
    await everywhere(page, async (where) => {
      // Further down, the bar at the top lies over the page on purpose.
      await page
        .locator(".studio-main")
        .evaluate((main) => main.scrollTo(0, 0));
      expect.soft(await sticksOut(page), where).toEqual([]);
      expect.soft(await crowded(page), where).toEqual([]);
    });
  });
