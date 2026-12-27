import { expect, test, type Page } from "@playwright/test";
import { textMark } from "../src/savedSummary";
import {
  installMockTauri,
  nativeCalls,
  releaseNative,
  type MockCapture,
} from "./support/mockTauri";

/** A summary goes to the recording of its own text, whatever is shown. */

type Options = Parameters<typeof installMockTauri>[2];

const GARDEN =
  "The garden behind the house is planted in April. Ada brings the roses, and Grace looks after the tomatoes and the beans, because she is there every morning of the week.";
const BUDGET =
  "Let us start with the budget of the year. The printer costs more than we planned, and Grace will ask for a second offer until Friday, before the next meeting.";
const summaryOf = (line: string, text: string, done: string[] = []) => ({
  template: "meeting",
  model: "llama3.2",
  language: "",
  madeAtMs: Date.UTC(2026, 10, 19, 10),
  of: textMark(text),
  parts: [{ key: "summary", lines: [line] }],
  done,
});
const budget: MockCapture = {
  id: "1000-1",
  createdAtMs: Date.UTC(2026, 10, 19, 9),
  durationMs: 60_000,
  title: "Budget",
  transcript: BUDGET,
  error: null,
  language: "en",
  extra: { summary: summaryOf("The printer costs more.", BUDGET) },
};
const garden: MockCapture = {
  id: "2000-1",
  createdAtMs: Date.UTC(2026, 10, 20, 9),
  durationMs: 60_000,
  title: "Garden",
  transcript: GARDEN,
  error: null,
  language: "en",
};
const PLANTED = "# Summary\nThe garden is planted in April.";
const PRINTER = "# Summary\nThe budget of the year.";
const IN_FRENCH =
  "[1] Le jardin derrière la maison est planté en avril.\n[2] Ada apporte les roses, et Grace s’occupe des tomates et des haricots, parce qu’elle est là chaque matin de la semaine.";
const OTHERWISE = IN_FRENCH.replace("Le jardin", "Notre jardin");
const EN_FRANCAIS = "# Summary\nLe jardin est planté en avril.";

const nav = (page: Page, name: string) =>
  page.getByRole("navigation").getByRole("button", { name }).first();
const editor = (page: Page) => page.getByLabel("Transcript editor");
const panel = (page: Page) => page.getByRole("region", { name: "Summary" });
const press = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true }).first().click();
const sumUp = (page: Page) =>
  panel(page)
    .getByRole("button", { name: /^Sum up/ })
    .click();
const saved = async (page: Page) =>
  (await nativeCalls(page, "save_summary")).map(({ args }) => {
    const { id, summary } = args as {
      id: string;
      summary: { parts: { lines: string[] }[] } | null;
    };
    return [id, summary && summary.parts[0]!.lines[0]];
  });

async function open(page: Page, options: Options = {}) {
  await installMockTauri(page, [garden, budget], {
    textModels: [{ id: "llama3.2" }],
    ...options,
  });
  await page.addInitScript(() =>
    localStorage.setItem(
      "sonolect.dictation.v1",
      JSON.stringify({ textModel: "llama3.2", transformLanguage: "fr" }),
    ),
  );
  await page.goto("/");
}

async function edit(page: Page, { id, transcript }: MockCapture) {
  await nav(page, "Library").click();
  await page
    .locator(`[data-row="${id}"]`)
    .getByRole("button", { name: /^Open editor/ })
    .click();
  await expect(editor(page)).toHaveValue(
    new RegExp(`^${transcript!.slice(0, 20)}`),
  );
}

async function record(page: Page) {
  const sent = (await nativeCalls(page, "capture_append")).length;
  await page.getByRole("button", { name: "Record to add text" }).click();
  await expect
    .poll(async () => (await nativeCalls(page, "capture_append")).length, {
      timeout: 15_000,
    })
    .toBeGreaterThan(sent + 6);
  await page.getByRole("button", { name: "Stop recording" }).click();
  await expect(page.locator(".studio-recording-dock")).toContainText(
    "Your words are ready",
  );
}

const translate = async (page: Page, start = /^Le jardin/) => {
  await press(page, "Translate");
  await expect(editor(page)).toHaveValue(start);
};
const saveBeside = async (page: Page) => {
  await press(page, "Save beside the original");
  await expect(
    page.getByText(/^The translation is in your library/).first(),
  ).toBeVisible();
};
/** Time for something that must not happen. */
const wait = (page: Page) => page.waitForTimeout(300);

test("undo to another recording while it is made", async ({ page }) => {
  await open(page, { hold: ["text_engine_run"], textAnswer: PLANTED });
  await edit(page, budget);
  await edit(page, garden);
  await sumUp(page);
  await press(page, "Undo");
  await expect(editor(page)).toHaveValue(/^Let us start/);
  await releaseNative(page, "text_engine_run");
  await expect
    .poll(() => saved(page))
    .toEqual([[garden.id, "The garden is planted in April."]]);
  await expect(panel(page)).toContainText("The printer costs more.");
  await press(page, "Redo");
  await expect(panel(page)).toContainText("The garden is planted in April.");
});

test("of a typed text, then back in a recording", async ({ page }) => {
  await open(page, { textAnswer: PLANTED });
  await edit(page, budget);
  page.on("dialog", (dialog) => void dialog.accept());
  await press(page, "New");
  await editor(page).fill(GARDEN);
  await sumUp(page);
  await expect(panel(page)).toContainText("The garden is planted in April.");
  await press(page, "Undo");
  await press(page, "Undo");
  await expect(editor(page)).toHaveValue(/^Let us start/);
  await expect(panel(page)).toContainText("The printer costs more.");
  // It is there again with its text, and can be removed there.
  await press(page, "Redo");
  await press(page, "Redo");
  await expect(panel(page)).toContainText("The garden is planted in April.");
  await panel(page).getByRole("button", { name: "Remove" }).click();
  await press(page, "Undo");
  await press(page, "Undo");
  await expect(panel(page)).toContainText("The printer costs more.");
  await wait(page);
  expect(await saved(page), "the recording keeps its own").toEqual([]);
});

test("while another recording is made", async ({ page }) => {
  await open(page, {
    hold: ["text_engine_run"],
    textAnswer: [PLANTED, PRINTER],
  });
  // Added to the text: that is another text now.
  await edit(page, garden);
  await sumUp(page);
  await record(page);
  await releaseNative(page, "text_engine_run");
  await expect
    .poll(() => saved(page))
    .toEqual([[garden.id, "The garden is planted in April."]]);
  await expect(panel(page)).not.toContainText("The garden is planted");
  // In an emptied editor, too.
  await edit(page, budget);
  await sumUp(page);
  await editor(page).fill("");
  await record(page);
  await releaseNative(page, "text_engine_run");
  await expect
    .poll(async () => (await saved(page)).at(-1))
    .toEqual([budget.id, "The budget of the year."]);
  await expect(panel(page)).not.toContainText("The budget of the year.");
});

test("of two recordings is not that of one of them", async ({ page }) => {
  await open(page, {
    textAnswer: [
      PRINTER,
      "[1] Commençons par le budget de l’année.\n[2] L’imprimante coûte plus cher que prévu, et Grace demandera une deuxième offre avant vendredi, avant la prochaine réunion.\n[3] Partie 1.\n[4] Partie 2.",
    ],
  });
  await edit(page, budget);
  await record(page);
  await sumUp(page);
  await expect(panel(page)).toContainText("The budget of the year.");
  await translate(page, /^Commençons/);
  const text = await editor(page).inputValue();
  // Only what was said in the first one is left of the translation.
  await editor(page).fill(text.split("\n\n").slice(0, 1).join("\n\n"));
  await wait(page);
  expect(await saved(page)).toEqual([]);
});

test.describe("of a translation", () => {
  test("goes to its entry when the original is shown", async ({ page }) => {
    await open(page, {
      hold: ["text_engine_run"],
      textAnswer: [IN_FRENCH, EN_FRANCAIS],
    });
    await edit(page, garden);
    await press(page, "Translate");
    await releaseNative(page, "text_engine_run");
    await expect(editor(page)).toHaveValue(/^Le jardin/);
    await saveBeside(page);
    await sumUp(page);
    await press(page, "Back to the original");
    await releaseNative(page, "text_engine_run");
    await expect
      .poll(() => saved(page))
      .toEqual([
        [
          expect.stringMatching(/^1700000000002-/),
          "Le jardin est planté en avril.",
        ],
      ]);
    await expect(panel(page)).not.toContainText("Le jardin est planté");
  });

  test("goes to an entry that is made while the original is shown", async ({
    page,
  }) => {
    await open(page, {
      hold: ["add_local_transcripts"],
      textAnswer: [IN_FRENCH, EN_FRANCAIS],
    });
    await edit(page, garden);
    await translate(page);
    await sumUp(page);
    await expect(panel(page)).toContainText("Le jardin est planté en avril.");
    await press(page, "Save beside the original");
    await press(page, "Back to the original");
    await releaseNative(page, "add_local_transcripts");
    await expect.poll(async () => (await saved(page)).length).toBe(1);
    expect((await saved(page))[0]![0]).toMatch(/^1700000000002-/);
  });

  test("is not that of another one into the same language", async ({
    page,
  }) => {
    await open(page, {
      textAnswer: [IN_FRENCH, EN_FRANCAIS, OTHERWISE, EN_FRANCAIS],
    });
    await edit(page, garden);
    await translate(page);
    await saveBeside(page);
    await sumUp(page);
    await expect.poll(async () => (await saved(page)).length).toBe(1);
    const add = panel(page).getByRole("button", {
      name: "Add to the transcript",
    });
    await add.click();
    await expect(add).toBeDisabled();
    await press(page, "Undo");
    await expect(add).toBeEnabled();
    await press(page, "Back to the original");
    await translate(page, /^Notre jardin/);
    // It says something else, and has no summary yet.
    await expect(panel(page)).not.toContainText("Le jardin est planté");
    await sumUp(page);
    await expect(panel(page)).toContainText("Le jardin est planté en avril.");
    await expect(add).toBeEnabled();
    await press(page, "Undo");
    await press(page, "Undo");
    await expect(editor(page)).toHaveValue(/^Le jardin/);
    await wait(page);
    expect(await saved(page), "the first one keeps its own").toHaveLength(1);
  });
});

test("that is in the text goes with it, also beside its translation", async ({
  page,
}) => {
  await open(page, {
    textAnswer: [
      PLANTED,
      "[1] ## Résumé\n[2] Le jardin est planté en avril.\n[3] Le jardin derrière la maison est planté en avril.\n[4] Ada apporte les roses, et Grace s’occupe des tomates.",
    ],
  });
  await nav(page, "Transcribe").click();
  await editor(page).fill(GARDEN);
  await sumUp(page);
  await panel(page)
    .getByRole("button", { name: "Add to the transcript" })
    .click();
  const text = await editor(page).inputValue();
  await press(page, "Translate");
  await expect(editor(page)).not.toHaveValue(text);
  await saveBeside(page);
  await expect.poll(async () => (await saved(page)).length).toBe(1);
  const [call] = await nativeCalls(page, "save_summary");
  expect((call!.args as { summary: { of: string } }).summary.of).toBe(
    textMark(text),
  );
});

test("is kept when the page is left as soon as the text is saved", async ({
  page,
}) => {
  await open(page, {
    hold: ["list_local_captures"],
    textAnswer: PLANTED,
    usage: { days: {} },
  });
  await releaseNative(page, "list_local_captures");
  await nav(page, "Transcribe").click();
  await editor(page).fill(GARDEN);
  await sumUp(page);
  await expect(panel(page)).toContainText("The garden is planted in April.");
  await press(page, "Save to library");
  await expect(page.getByText(/^Saved to your library/).first()).toBeVisible();
  // The list of the library is still being read.
  await nav(page, "Library").click();
  await expect.poll(async () => (await saved(page)).length).toBe(1);
});

test.describe("that cannot be saved", () => {
  const FULL = "The recording could not be saved.";

  test("is removed with the next try", async ({ page }) => {
    await open(page, { summaryFails: FULL });
    page.on("dialog", (dialog) => void dialog.accept());
    await edit(page, budget);
    const remove = panel(page).getByRole("button", { name: "Remove" });
    await remove.click();
    await expect(panel(page).getByRole("status")).toHaveText(FULL);
    await expect(panel(page)).toContainText("The printer costs more.");
    await remove.click();
    await expect.poll(async () => (await saved(page)).length).toBe(2);
    await expect(panel(page)).not.toContainText("The printer costs more.");
    await edit(page, budget);
    await expect(panel(page)).not.toContainText("The printer costs more.");
  });

  test("stays on the page, and is tried again", async ({ page }) => {
    await open(page, { summaryFails: FULL, textAnswer: PLANTED });
    await edit(page, garden);
    await sumUp(page);
    await expect(panel(page).getByRole("status")).toHaveText(FULL);
    await expect(panel(page)).toContainText("The garden is planted in April.");
    await nav(page, "Library").click();
    await expect(page.locator(`[data-row="${garden.id}"]`)).not.toContainText(
      "with a summary",
    );
    await nav(page, "Transcribe").click();
    await expect(panel(page)).toContainText("The garden is planted in April.");
    await nav(page, "Library").click();
    await expect(page.locator(`[data-row="${garden.id}"]`)).toContainText(
      "with a summary",
    );
  });
});

test("a text whose entry is about to be deleted is saved for good", async ({
  page,
}) => {
  await open(page, { textAnswer: IN_FRENCH });
  await edit(page, garden);
  await translate(page);
  await saveBeside(page);
  await nav(page, "Library").click();
  const entry = page.locator("[data-row]").filter({ hasText: "Le jardin" });
  page.on("dialog", (dialog) => void dialog.accept());
  await entry
    .getByRole("button", { name: /^Delete/ })
    .first()
    .click();
  await expect(entry).toHaveCount(0);
  await nav(page, "Transcribe").click();
  await saveBeside(page);
  await nav(page, "Library").click();
  await expect(entry).toHaveCount(1);
  expect(
    await page.evaluate(() => localStorage.getItem("sonolect.pendingDeletes")),
  ).toBe("[]");
});
