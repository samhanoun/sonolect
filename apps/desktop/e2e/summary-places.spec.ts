import { readFile } from "node:fs/promises";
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

async function open(
  page: Page,
  options: Options = {},
  library: MockCapture[] = [garden, budget],
) {
  page.on("dialog", (dialog) => void dialog.accept());
  await installMockTauri(page, library, {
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
/** What the library has, the newest first. */
const inLibrary = (page: Page) =>
  page.evaluate(async () => {
    const { __TAURI_INTERNALS__: native } = window as unknown as {
      __TAURI_INTERNALS__: {
        invoke: (command: string) => Promise<MockCapture[]>;
      };
    };
    return (await native.invoke("list_local_captures")).map((capture) => ({
      id: capture.id,
      text: (capture.transcript ?? "").slice(0, 14),
      isCopy: capture.conflictOf !== undefined,
      summary: (
        capture.extra?.summary as { parts: { lines: string[] }[] } | undefined
      )?.parts[0]!.lines[0],
    }));
  });
const type = async (page: Page, text = GARDEN) => {
  await nav(page, "Transcribe").click();
  await editor(page).fill(text);
};
const save = async (page: Page) => {
  await press(page, "Save to library");
  await expect(page.getByText(/^Saved to your library/).first()).toBeVisible();
};
const remove = async (page: Page, id: string) => {
  await nav(page, "Library").click();
  const entry = page.locator(`[data-row^="${id}"]`);
  await entry
    .getByRole("button", { name: /^Delete/ })
    .first()
    .click();
  await expect(entry).toHaveCount(0);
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

test.describe("of a typed text", () => {
  test("is there and kept when something is recorded into it", async ({
    page,
  }) => {
    await open(page, { textAnswer: PLANTED });
    await type(page);
    await sumUp(page);
    await expect(panel(page)).toContainText("The garden is planted in April.");
    await record(page);
    await expect(panel(page)).toContainText("The garden is planted in April.");
    await wait(page);
    expect(await saved(page), "the text is not in the library yet").toEqual([]);
    await save(page);
    await expect.poll(async () => (await saved(page)).length).toBe(1);
    await press(page, "Undo");
    await expect(editor(page)).toHaveValue(GARDEN);
    await expect(panel(page)).toContainText("The garden is planted in April.");
  });

  test("is made also while something is recorded into it", async ({ page }) => {
    await open(page, { hold: ["text_engine_run"], textAnswer: PLANTED });
    await type(page);
    await sumUp(page);
    await record(page);
    await releaseNative(page, "text_engine_run");
    await expect(panel(page)).toContainText("The garden is planted in April.");
    await save(page);
    await expect.poll(async () => (await saved(page)).length).toBe(1);
  });

  test("is there when it was only cut, but not for another text", async ({
    page,
  }) => {
    await open(page, { textAnswer: PLANTED });
    await type(page);
    await sumUp(page);
    await expect(panel(page)).toContainText("The garden is planted in April.");
    await editor(page).fill("");
    await editor(page).fill(BUDGET);
    await expect(panel(page)).not.toContainText("The garden is planted");
    await save(page);
    await wait(page);
    expect(await saved(page)).toEqual([]);
    await press(page, "New");
    await type(page);
    await sumUp(page);
    await expect(panel(page)).toContainText("The garden is planted in April.");
    await editor(page).fill("");
    await editor(page).fill(GARDEN);
    await expect(panel(page)).toContainText("The garden is planted in April.");
    await save(page);
    await expect.poll(async () => (await saved(page)).length).toBe(1);
  });
});

test.describe("an older one", () => {
  const FULL = "The recording could not be saved.";
  const NEWER = "# Summary\nThe newer one.";
  const newest = async (page: Page, id: string) =>
    (await inLibrary(page)).find((one) => one.id.startsWith(id))!.summary;

  test("that could not be saved does not replace the newer one", async ({
    page,
  }) => {
    await open(page, { summaryFails: FULL, textAnswer: [PLANTED, NEWER] });
    await edit(page, garden);
    await editor(page).fill(`${GARDEN} More.`);
    await sumUp(page);
    await expect(panel(page).getByRole("status")).toHaveText(FULL);
    await edit(page, garden);
    // It is tried again, and nothing is wrong any more.
    await expect.poll(async () => (await saved(page)).length).toBe(2);
    await expect(panel(page).getByRole("status")).toHaveText("");
    await sumUp(page);
    await expect(panel(page)).toContainText("The newer one.");
    await press(page, "Undo");
    await wait(page);
    expect(await newest(page, garden.id)).toBe("The newer one.");
    await expect(panel(page)).toContainText("The newer one.");
  });

  test("that waited for a deletion does not, and is not lost", async ({
    page,
  }) => {
    await open(page, { textAnswer: [PLANTED, NEWER] });
    await edit(page, garden);
    await remove(page, garden.id);
    await nav(page, "Transcribe").click();
    await sumUp(page);
    await expect(panel(page)).toContainText("The garden is planted in April.");
    await wait(page);
    expect(await saved(page)).toEqual([]);
    await nav(page, "Library").click();
    await page.getByRole("button", { name: "Undo" }).first().click();
    await expect
      .poll(() => newest(page, garden.id))
      .toBe("The garden is planted in April.");
    await edit(page, garden);
    await expect(panel(page)).toContainText("The garden is planted in April.");
    await sumUp(page);
    await expect.poll(() => newest(page, garden.id)).toBe("The newer one.");
  });

  test("of a text that was never saved waits for that", async ({ page }) => {
    await open(page, { textAnswer: [PLANTED, NEWER] });
    await edit(page, budget);
    const alone = await editor(page).inputValue();
    await record(page);
    await sumUp(page);
    await expect(panel(page)).toContainText("The garden is planted in April.");
    // Only the budget is left, then something else is recorded.
    await editor(page).fill(alone);
    await expect(panel(page)).toContainText("The printer costs more.");
    await record(page);
    await sumUp(page);
    await save(page);
    await expect.poll(async () => (await saved(page)).length).toBe(1);
    // Both recordings say the same here: it is the text before the last two.
    for (let step = 0; step < 2; step += 1) await press(page, "Undo");
    await expect(panel(page)).toContainText("The garden is planted in April.");
    await wait(page);
    expect(await newest(page, "1700000000002-")).toBe("The newer one.");
  });
});

test("of an original that is about to be deleted is not deleted with it", async ({
  page,
}) => {
  await open(page, { textAnswer: [IN_FRENCH, PLANTED] });
  await type(page);
  await translate(page);
  // The typed text is saved with it, while its translation is shown.
  await saveBeside(page);
  const typed = (await inLibrary(page)).find(
    ({ id, text }) => id !== garden.id && text.startsWith("The garden"),
  )!;
  await remove(page, typed.id);
  await nav(page, "Transcribe").click();
  await press(page, "Back to the original");
  await sumUp(page);
  await expect(panel(page)).toContainText("The garden is planted in April.");
  await expect(panel(page)).toContainText("Save the text to your library");
  await wait(page);
  expect(await saved(page)).toEqual([]);
});

test("says for as long that it is not kept, and what it was made as", async ({
  page,
}) => {
  const FULL = "The recording could not be saved.";
  await open(page, {
    summaryFails: FULL,
    textAnswer: "# Tasks\n- Ada brings the roses",
  });
  await edit(page, garden);
  const kind = panel(page).getByLabel("Kind of recording");
  await kind.selectOption("tasks");
  await sumUp(page);
  await panel(page)
    .getByRole("button", { name: "Add to the transcript" })
    .click();
  await expect(panel(page).getByRole("status")).toHaveText(
    "The summary is in the transcript.",
  );
  await expect(panel(page)).toContainText(FULL);
  // For a text that is not in the library, too.
  await press(page, "New");
  await editor(page).fill(BUDGET);
  await kind.selectOption("tasks");
  await sumUp(page);
  await expect(panel(page)).toContainText("Ada brings the roses");
  await nav(page, "Library").click();
  await nav(page, "Transcribe").click();
  await expect(panel(page)).toContainText("Ada brings the roses");
  await expect(kind).toHaveValue("tasks");
});

test("is not made any more when the page is left", async ({ page }) => {
  await open(page, { hold: ["text_engine_run"], textAnswer: PLANTED });
  await edit(page, garden);
  await sumUp(page);
  await nav(page, "Library").click();
  await expect
    .poll(async () => (await nativeCalls(page, "text_engine_cancel")).length)
    .toBe(1);
  await nav(page, "Transcribe").click();
  await expect(
    panel(page).getByRole("button", { name: "Sum up", exact: true }),
  ).toBeVisible();
});

/** The editor goes on while a text is saved. */
test.describe("a save that ends late", () => {
  const synced = {
    ...garden,
    hlc: { t: 1_700_000_000_000, c: 0, d: "phone" },
  } as MockCapture;
  const updated = (page: Page) => releaseNative(page, "update_local_capture");
  const added = (page: Page) => releaseNative(page, "add_local_transcripts");
  const isSaved = (page: Page) =>
    expect(page.getByText(/^Saved to your library/).first()).toBeVisible();

  test("keeps no copy of what the user saved", async ({ page }) => {
    await open(
      page,
      {
        hold: ["update_local_capture", "text_engine_run"],
        textAnswer: IN_FRENCH,
      },
      [synced, budget],
    );
    const again = async (words: string) => {
      await editor(page).fill(`${GARDEN} ${words}`);
      await press(page, "Save to library");
      await updated(page);
      await isSaved(page);
      await wait(page);
      expect((await inLibrary(page)).filter(({ isCopy }) => isCopy)).toEqual(
        [],
      );
    };
    await edit(page, budget);
    await edit(page, synced);
    await editor(page).fill(`${GARDEN} One.`);
    await press(page, "Save to library");
    await editor(page).fill("");
    await updated(page);
    await isSaved(page);
    await press(page, "Undo");
    await again("One. Two.");
    // Another recording is shown by then.
    await press(page, "Save to library");
    for (let step = 0; step < 3; step += 1) await press(page, "Undo");
    await expect(editor(page)).toHaveValue(/^Let us start/);
    await updated(page);
    await isSaved(page);
    for (let step = 0; step < 3; step += 1) await press(page, "Redo");
    await expect(editor(page)).toHaveValue(/One\. Two\.$/);
    await again("Three.");
    // Its translation is.
    await press(page, "Translate");
    await press(page, "Save to library");
    await releaseNative(page, "text_engine_run");
    await expect(editor(page)).toHaveValue(/Le jardin/);
    await updated(page);
    await isSaved(page);
    await press(page, "Back to the original");
    await again("Four.");
  });

  test("leaves a text that is new in the library there once", async ({
    page,
  }) => {
    await open(
      page,
      {
        hold: ["add_local_transcripts", "text_engine_run"],
        textAnswer: IN_FRENCH,
      },
      [budget],
    );
    const texts = async () =>
      (await inLibrary(page)).map(({ text }) => text).sort();
    // Emptied meanwhile, and another one is typed.
    await type(page, "First, to keep.");
    await press(page, "Save to library");
    await editor(page).fill("");
    await added(page);
    await isSaved(page);
    await editor(page).fill("Second, for later.");
    await press(page, "Save to library");
    await added(page);
    await expect
      .poll(texts)
      .toEqual(["First, to keep", "Let us start w", "Second, for la"]);
    // A translation comes in meanwhile.
    await press(page, "New");
    await editor(page).fill(GARDEN);
    await press(page, "Translate");
    await press(page, "Save to library");
    await releaseNative(page, "text_engine_run");
    await expect(editor(page)).toHaveValue(/^Le jardin/);
    await added(page);
    await isSaved(page);
    await press(page, "Save beside the original");
    await added(page);
    await expect
      .poll(texts)
      .toEqual([
        "First, to keep",
        "Le jardin derr",
        "Let us start w",
        "Second, for la",
        "The garden beh",
      ]);
    await press(page, "Back to the original");
    await editor(page).fill(`${GARDEN} More.`);
    await press(page, "Save to library");
    await isSaved(page);
    await wait(page);
    expect(await texts()).toHaveLength(5);
  });

  test("knows a text of two recordings after undo and redo", async ({
    page,
  }) => {
    await open(page, {
      hold: ["add_local_transcripts"],
      textAnswer: PLANTED,
    });
    await edit(page, garden);
    await record(page);
    await press(page, "Save to library");
    await press(page, "Undo");
    await added(page);
    await isSaved(page);
    await press(page, "Redo");
    await sumUp(page);
    await expect.poll(async () => (await saved(page)).length).toBe(1);
    expect((await saved(page))[0]![0]).toMatch(/^1700000000002-/);
    await expect(panel(page)).toContainText("The garden is planted in April.");
    await press(page, "Save to library");
    await wait(page);
    expect(await nativeCalls(page, "add_local_transcripts")).toHaveLength(1);
  });

  test("is not started again from another page", async ({ page }) => {
    await open(page, { hold: ["add_local_transcripts"] });
    await type(page);
    await press(page, "Save to library");
    await nav(page, "Library").click();
    await nav(page, "Transcribe").click();
    const button = page.getByRole("button", { name: "Save to library" });
    await expect(button).toBeDisabled();
    await added(page);
    await expect(button).toBeEnabled();
    expect(await inLibrary(page)).toHaveLength(3);
  });

  test("can be done again before the library is read", async ({ page }) => {
    await open(page, { hold: ["list_local_captures"] });
    await type(page);
    await save(page);
    await expect(
      page.getByRole("button", { name: "Save to library" }),
    ).toBeEnabled();
    await editor(page).press("Control+End");
    await editor(page).pressSequentially(" More.");
    await save(page);
    expect(await nativeCalls(page, "add_local_transcripts")).toHaveLength(1);
    expect(await nativeCalls(page, "update_local_capture")).toHaveLength(1);
  });

  test("adds nothing when the text was only cut and put back", async ({
    page,
  }) => {
    await open(page);
    await type(page);
    await save(page);
    await editor(page).fill("");
    await editor(page).fill(GARDEN);
    await save(page);
    await wait(page);
    expect(await inLibrary(page)).toHaveLength(3);
    // Another text is one more.
    await editor(page).fill("");
    await editor(page).fill(BUDGET);
    await save(page);
    await expect.poll(async () => (await inLibrary(page)).length).toBe(4);
  });

  test("says that it failed when its page was left", async ({ page }) => {
    await open(page);
    await type(page);
    await page.evaluate(() => {
      const page = window as unknown as {
        fail: () => void;
        __TAURI_INTERNALS__: {
          invoke: (command: string, ...rest: unknown[]) => Promise<unknown>;
        };
      };
      const native = page.__TAURI_INTERNALS__;
      const { invoke } = native;
      native.invoke = (command, ...rest) =>
        command === "add_local_transcripts"
          ? new Promise((_, reject) => {
              page.fail = () => reject("The disk is full.");
            })
          : invoke(command, ...rest);
    });
    await press(page, "Save to library");
    await nav(page, "Library").click();
    await page.waitForFunction(() => "fail" in window);
    await page.evaluate(() => (window as unknown as { fail(): void }).fail());
    await expect(page.locator(".studio-notices")).toContainText(
      "The disk is full.",
    );
  });
});

test("the original of a changed translation is saved once", async ({
  page,
}) => {
  await open(
    page,
    {
      textAnswer:
        "[1] Commençons par le budget de l’année.\n[2] L’imprimante coûte plus cher que prévu, et Grace demandera une deuxième offre avant vendredi, avant la prochaine réunion.\n[3] Partie 1.\n[4] Partie 2.",
    },
    [budget],
  );
  await edit(page, budget);
  await record(page);
  await translate(page, /^Commençons/);
  // What was recorded last is taken out of the translation.
  const text = await editor(page).inputValue();
  await editor(page).fill(text.split("\n\n").slice(0, 2).join("\n\n"));
  await saveBeside(page);
  const count = (await inLibrary(page)).length;
  for (const word of ["Un.", "Deux."]) {
    await editor(page).press("Control+End");
    await editor(page).pressSequentially(` ${word}`);
    await saveBeside(page);
    await wait(page);
    expect(await inLibrary(page)).toHaveLength(count);
  }
  await press(page, "Back to the original");
  await editor(page).press("Control+End");
  await editor(page).pressSequentially(" More.");
  await save(page);
  await wait(page);
  expect(await inLibrary(page)).toHaveLength(count);
});

test("goes into the file that its text is exported to", async ({ page }) => {
  await open(page);
  await edit(page, budget);
  const exported = async () => {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      press(page, "Export transcript"),
    ]);
    return readFile(await file.path(), "utf8");
  };
  expect(await exported()).toContain("The printer costs more.");
  // One that was not made of this text stays out of it.
  await edit(page, garden);
  expect(await exported()).not.toContain("The printer costs more.");
});

test("one take is not saved over the other", async ({ page }) => {
  await open(page, { textAnswer: [PLANTED, PRINTER] });
  await edit(page, budget);
  const alone = await editor(page).inputValue();
  await record(page);
  await sumUp(page);
  await expect(panel(page)).toContainText("The garden is planted in April.");
  await editor(page).fill(alone);
  await record(page);
  await sumUp(page);
  await save(page);
  await expect.poll(async () => (await saved(page)).length).toBe(1);
  for (let step = 0; step < 2; step += 1) await press(page, "Undo");
  await expect(panel(page)).toContainText("The garden is planted in April.");
  const count = (await inLibrary(page)).length;
  await save(page);
  await expect.poll(async () => (await saved(page)).length).toBe(2);
  const entries = await inLibrary(page);
  expect(entries).toHaveLength(count + 1);
  expect(entries.map(({ summary }) => summary)).toEqual(
    expect.arrayContaining([
      "The garden is planted in April.",
      "The budget of the year.",
    ]),
  );
});

test("a task that could not be ticked says so until it is", async ({
  page,
}) => {
  const FULL = "The recording could not be saved.";
  const tasks = {
    ...summaryOf("", BUDGET),
    parts: [{ key: "tasks", lines: ["Grace asks for an offer"] }],
  };
  await open(page, { summaryFails: FULL }, [
    { ...budget, extra: { summary: tasks } },
  ]);
  await edit(page, budget);
  const box = panel(page).getByRole("checkbox");
  await box.click();
  await expect(panel(page).getByRole("status")).toHaveText(FULL);
  await expect(box).not.toBeChecked();
  await box.click();
  await expect(box).toBeChecked();
  await expect(panel(page).getByRole("status")).toHaveText("");
});
