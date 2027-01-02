import { expect, test, type Page } from "@playwright/test";
import { textMark } from "../src/savedSummary";
import { openRow } from "./support/library";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
  pressShortcut,
  releaseNative,
  type MockCapture,
} from "./support/mockTauri";
import { openPage, openSettings } from "./support/navigate";

type Options = Parameters<typeof installMockTauri>[2];

const recording: MockCapture = {
  id: "1700000000000-42",
  createdAtMs: Date.UTC(2026, 10, 19, 9, 30),
  durationMs: 4000,
  title: "Point du matin",
  transcript: "Bonjour à tous. On commence avec le budget.",
  error: null,
  language: "fr",
  segments: [
    { startMs: 0, endMs: 1500, text: "Bonjour à tous.", speaker: "Ada" },
    {
      startMs: 1500,
      endMs: 4000,
      text: "On commence avec le budget.",
      speaker: "Grace",
    },
  ],
};

/** The app as somebody left it who speaks these languages. */
async function open(
  page: Page,
  {
    dictation = {},
    sttLanguage = "auto",
    shortcuts,
    captures = [],
    ...options
  }: {
    dictation?: object;
    sttLanguage?: string;
    shortcuts?: object;
    captures?: MockCapture[];
  } & Options = {},
) {
  await installMockTauri(page, captures, options);
  await page.addInitScript(
    ({ dictation, sttLanguage, shortcuts }) => {
      const save = (key: string, value: string) =>
        localStorage.setItem(`sonolect.${key}`, value);
      save("dictation.v1", JSON.stringify(dictation));
      save("sttLanguage", sttLanguage);
      if (shortcuts) save("shortcuts", JSON.stringify(shortcuts));
    },
    { dictation, sttLanguage, shortcuts },
  );
  await page.goto("/");
}

const saved = async (page: Page, key: string) =>
  page.evaluate((key) => localStorage.getItem(`sonolect.${key}`), key);

const spoken = (page: Page) =>
  page.getByRole("group", { name: "The languages I speak" });

test.describe("The languages somebody dictates in", () => {
  test("are found by each of their names", async ({ page }) => {
    await open(page);
    await openSettings(page, "languages");
    const find = page.getByRole("searchbox", { name: "Find a language" });
    const all = await spoken(page).getByRole("checkbox").count();
    // By the keyboard alone.
    await find.focus();
    await page.keyboard.type("swedish");
    const count = page.getByText("1 language found", { exact: true });
    await expect(count).toBeVisible();
    await expect(spoken(page).getByRole("checkbox")).toHaveCount(1);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Space");
    await expect(
      spoken(page).getByRole("checkbox", { name: "Svenska" }),
    ).toBeChecked();
    // It stays in sight without the search, at the end: nothing else moves.
    await find.fill("");
    await expect(count).toHaveCount(0);
    await expect(spoken(page).getByRole("checkbox")).toHaveCount(all + 1);
    await expect(spoken(page).getByRole("checkbox").last()).toBeChecked();
    await find.fill("suomi");
    await expect(
      spoken(page).getByRole("checkbox", { name: "Suomi" }),
    ).toBeVisible();
    await find.fill("klingon");
    await expect(page.getByText("No language has that name.")).toBeVisible();
  });

  test("can change inside a dictation when there are two", async ({ page }) => {
    await open(page);
    await openSettings(page, "languages");
    const change = page.getByText(/^You can change from one to another while/);
    const single = page.getByText(/^With a single language, dictation is/);
    await spoken(page).getByRole("checkbox", { name: "Français" }).check();
    await expect(single).toBeVisible();
    await expect(change).toHaveCount(0);
    await spoken(page).getByRole("checkbox", { name: "English" }).check();
    await expect(change).toBeVisible();
    await expect(single).toHaveCount(0);
  });

  test("cannot change while one of them is fixed", async ({ page }) => {
    await open(page, {
      dictation: { languages: ["fr", "en"] },
      sttLanguage: "de",
    });
    await openSettings(page, "languages");
    const change = page.getByText(/^You can change from one to another while/);
    const fixed = page.getByText(/^The dictation language is set to German/);
    await expect(fixed).toBeVisible();
    await expect(change).toHaveCount(0);
    // By the keyboard alone.
    await page.getByRole("button", { name: "Detect the language" }).focus();
    await page.keyboard.press("Enter");
    await expect(change).toBeVisible();
    await expect(fixed).toHaveCount(0);
    expect(await saved(page, "sttLanguage")).toBe("auto");
  });

  test("are told apart once there is a second one", async ({ page }) => {
    // The first steps fix the only one.
    await open(page, {
      dictation: { languages: ["fr"] },
      sttLanguage: "fr",
    });
    await openSettings(page, "languages");
    await expect(
      page.getByText(/^With a single language, dictation is/),
    ).toBeVisible();
    await expect(
      page.getByText(/^The dictation language is set to/),
    ).toHaveCount(0);
    await spoken(page).getByRole("checkbox", { name: "English" }).check();
    await expect(
      page.getByText(/^You can change from one to another while/),
    ).toBeVisible();
    expect(await saved(page, "sttLanguage")).toBe("auto");
  });

  test("have a name in the language of the app, all of them", async ({
    page,
  }) => {
    // The browser has none for these two.
    await open(page);
    await page.addInitScript(() =>
      localStorage.setItem("sonolect.locale", "fr"),
    );
    await page.reload();
    await openSettings(page, "languages");
    const find = page.locator(".studio-capture-find input");
    const mine = page.locator(".studio-capture-languages");
    for (const name of ["tibétain", "bachkir"]) {
      await find.fill(name);
      await expect(mine.getByRole("checkbox")).toHaveCount(1);
      await expect(mine).toContainText(name);
    }
  });

  test("come first in every list, and the weak ones last", async ({ page }) => {
    await open(page, { dictation: { languages: ["is", "fr"] } });
    await openPage(page, "transcribe");
    const list = page
      .getByRole("combobox", { name: "Language", exact: true })
      .filter({ hasText: "Auto-detect" });
    const groups = list.locator("optgroup");
    await expect(groups.first()).toHaveAttribute(
      "label",
      "The languages I speak",
    );
    await expect(groups.first().locator("option")).toHaveCount(2);
    await expect(groups.nth(-2)).toHaveAttribute("label", "Hardly recognized");
    // Of these nobody knows.
    await expect(groups.last()).toHaveAttribute("label", "Not measured");
    await expect(groups.last().locator('option[value="la"]')).toHaveCount(1);
    await expect(list.locator('option[value="so"]')).toHaveCount(1);
    await list.selectOption("so");
    await expect(page.getByText(/Somali/).first()).toBeAttached();
    expect(await saved(page, "sttLanguage")).toBe("so");
  });

  test("tell whether a larger model would help", async ({ page }) => {
    await open(page, { dictation: { languages: ["ar"] } });
    await openSettings(page, "languages");
    const hint = page.getByText(/^The speech model in use makes many mistakes/);
    await expect(hint).toContainText("Arabic");
    await expect(
      hint.getByRole("button", { name: "Choose a model" }),
    ).toBeVisible();
    await spoken(page).getByRole("checkbox", { name: "العربية" }).uncheck();
    await expect(hint).toHaveCount(0);
    // Nobody hears that one well.
    await page.getByRole("searchbox", { name: "Find a language" }).fill("lao");
    await spoken(page).getByRole("checkbox").first().check();
    await expect(
      page.getByText(/^Even the largest speech models make many mistakes/),
    ).toContainText("Lao");
  });
});

test.describe("The next language", () => {
  const shortcuts = {
    toggle: "CommandOrControl+Shift+D",
    pushToTalk: "CommandOrControl+Shift+Space",
    cancel: "Escape",
    commandPalette: "CommandOrControl+K",
    nextLanguage: "Alt+Shift+L",
  };

  /** What the bubble was told last. */
  const bubble = async (page: Page) =>
    (await nativeCalls(page, "plugin:event|emit_to"))
      .map(({ args }) => args as { event: string; payload: object })
      .filter(({ event }) => event === "sonolect://bubble/state")
      .at(-1)?.payload;

  test("comes with its shortcut, and the bubble says which", async ({
    page,
  }) => {
    await open(page, { dictation: { languages: ["fr", "en"] }, shortcuts });
    for (const language of ["fr", "en", "auto"]) {
      await pressShortcut(page, "nextLanguage", "Pressed", false);
      await pressShortcut(page, "nextLanguage", "Released", false);
      await expect
        .poll(() => bubble(page))
        .toMatchObject({ phase: "language", language });
      expect(await saved(page, "sttLanguage")).toBe(language);
    }
    await expect
      .poll(async () => await bubble(page), { timeout: 8000 })
      .toMatchObject({ phase: "idle" });
  });

  test("has a shortcut only when somebody chooses one", async ({ page }) => {
    await open(page);
    await openSettings(page, "shortcuts");
    const row = page.getByText("Next dictation language", { exact: true });
    await expect(row).toBeVisible();
    await expect(
      page.getByText(/^Goes through your languages and shows the new one/),
    ).toBeVisible();
    expect((await saved(page, "shortcuts")) ?? "").not.toContain("nextLang");
  });

  test("is an action of the palette with two languages", async ({ page }) => {
    await open(page, { dictation: { languages: ["fr", "en"] } });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.keyboard.press("Control+k");
    const query = page.getByRole("dialog").getByRole("textbox");
    // The many languages do not crowd it out, and are found by their names.
    await query.fill("dictation language");
    await expect(
      page.getByRole("option", { name: /^Dictation language: / }),
    ).toHaveText([/Auto-detect/, /English/, /Français/]);
    await expect(
      page
        .getByRole("option", { name: /^Next dictation language/ })
        .filter({ hasNotText: "More shortcuts" }),
    ).toBeVisible();
    await query.fill("swedish");
    await expect(
      page.getByRole("option", { name: /^Svenska/ }).first(),
    ).toContainText("Dictation language");
    await query.fill("next dictation");
    await page
      .getByRole("option", { name: /^Next dictation language/ })
      .first()
      .click();
    await expect(page.getByText("Dictation language: French")).toBeVisible();
    expect(await saved(page, "sttLanguage")).toBe("fr");
  });
});

test.describe("The bubble", () => {
  const show = (page: Page, state: object) =>
    emitNativeEvent(page, "sonolect://bubble/state", {
      phase: "listening",
      startedAt: Date.now(),
      detail: null,
      hotkey: "Ctrl+Shift+M",
      locale: "en",
      dictation: true,
      ...state,
    });

  test("says the language in two letters", async ({ page }) => {
    await page.setViewportSize({ width: 300, height: 92 });
    await installMockTauri(page, []);
    await page.goto("/?window=recorder");
    await expect
      .poll(
        async () => (await nativeCalls(page, "plugin:event|emit_to")).length,
      )
      .toBeGreaterThan(0);
    const letters = page.locator(".bubble__language");
    await show(page, {});
    await expect(page.locator(".bubble")).toBeVisible();
    await expect(letters).toHaveCount(0);
    await show(page, { language: "fr" });
    await expect(letters).toHaveText("FR");
    await show(page, { language: "en" });
    await expect(letters).toHaveText("EN");
    // Nothing of the pill is pushed out of its window.
    const box = (await page.locator(".bubble").boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(300);
    await show(page, { phase: "language", startedAt: null, language: "fr" });
    await expect(page.locator(".bubble")).toContainText("French");
  });
});

test.describe("A recording in two languages", () => {
  test("says both, and is heard again in both", async ({ page }) => {
    await open(page, {
      dictation: { languages: ["fr", "en"] },
      captures: [
        { ...recording, languages: ["fr", "en"] },
        {
          ...recording,
          id: "1700000000000-41",
          inEnglish: true,
        },
      ],
    });
    await openPage(page, "library");
    const translated = await openRow(
      page.locator('[data-row="1700000000000-41"]'),
    );
    await expect(
      translated.getByText(/translated by the speech model/),
    ).toBeVisible();
    const both = await openRow(page.locator(`[data-row="${recording.id}"]`));
    await expect(both.getByText(/French and English/)).toBeVisible();
    await both.getByRole("button", { name: "Transcribe again" }).click();
    await expect(page.getByLabel(/^Language/).last()).toHaveValue("auto");
  });
});

test.describe("The speech model's own translation", () => {
  const WITH = "Who translates";

  const openCleanup = async (
    page: Page,
    options: Parameters<typeof open>[1],
  ) => {
    await open(page, options);
    await openSettings(page, "translation");
  };

  test("is offered for English, and works without a text model", async ({
    page,
  }) => {
    await openCleanup(page, {});
    const to = page.getByLabel("Translate my dictations into");
    await to.selectOption("de");
    await expect(page.getByLabel(WITH)).toHaveCount(0);
    await expect(
      page.getByText(/^Without a text model, nothing is translated/),
    ).toBeVisible();
    await to.selectOption("en");
    await page.getByLabel(WITH).selectOption("speech");
    await expect(
      page.getByText(/^It writes in English what you say/),
    ).toBeVisible();
    await expect(page.getByText(/^Without a text model/)).toHaveCount(0);
    await expect(page.getByText(/^The speech model in use cannot/)).toHaveCount(
      0,
    );
  });

  test("promises one's own words only where the audio is kept", async ({
    page,
  }) => {
    const speech = { translateTo: "en", translateWith: "speech" };
    await openCleanup(page, {
      dictation: { ...speech, keepDictations: "text" },
    });
    const effect = page.getByText(/^It writes in English what you say/);
    await expect(effect).toContainText("Your own words are not kept");
    await expect(effect).not.toContainText("Transcribe again");
    await openSettings(page, "keep");
    await page.getByLabel(/^Text and audio/).check();
    await openSettings(page, "translation");
    await expect(effect).toContainText("Transcribe again");
  });

  test("is not promised of a speech service", async ({ page }) => {
    await open(page, {
      dictation: { translateTo: "en", translateWith: "speech" },
      speechServices: { keys: ["groq"] },
    });
    await page.addInitScript(() => {
      localStorage.setItem("sonolect.privacyLevel", "cloud");
      localStorage.setItem(
        "sonolect.providers.v1",
        JSON.stringify({
          stt: { provider: "groq", model: "whisper-large-v3-turbo" },
        }),
      );
    });
    await page.reload();
    await openSettings(page, "translation");
    const notice = page.getByText(/^The speech service in use does not/);
    await expect(notice).toContainText("It takes a text model, or a speech");
    // Another model of this computer would not help while a service hears.
    await expect(page.getByText(/^The speech model in use cannot/)).toHaveCount(
      0,
    );
    await expect(
      notice.getByRole("button", { name: "Choose a model" }),
    ).toBeVisible();
  });

  test("says which models can when the one in use cannot", async ({ page }) => {
    await openCleanup(page, {
      dictation: { translateTo: "en", translateWith: "speech" },
      models: ["large-v3-turbo-q5_0"],
    });
    const notice = page.getByText(/^The speech model in use cannot translate/);
    await expect(notice).toContainText(/These can: .*base.*small/i);
    await expect(notice).toContainText("Until then, nothing is translated.");
    await notice.getByRole("button").click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Settings",
    );
    // It leads to the models, and not only to the settings.
    await expect(
      page.getByRole("list", { name: "Model preset" }),
    ).toBeInViewport();
  });

  test("is told to the native side, and taken back", async ({ page }) => {
    await openCleanup(page, {});
    const told = async () =>
      (await nativeCalls(page, "set_dictation_options"))
        .map(({ args }) => (args as { options: object }).options)
        .at(-1);
    await expect.poll(told).toMatchObject({ inEnglish: false });
    await page.getByLabel("Translate my dictations into").selectOption("en");
    await page.getByLabel(WITH).selectOption("speech");
    await expect.poll(told).toMatchObject({ inEnglish: true });
    await page.getByLabel("Translate my dictations into").selectOption("de");
    await expect.poll(told).toMatchObject({ inEnglish: false });
  });
});

test.describe("The translation of a transcript", () => {
  const ENGLISH = ["Good morning everyone.", "We start with the budget."];
  const NUMBERED = ENGLISH.map((text, at) => `[${at + 1}] ${text}`).join("\n");
  const card = (page: Page) =>
    page.getByRole("region", { name: "Translate the transcript" });
  const editor = (page: Page) => page.getByLabel("Transcript editor");

  const openRecording = async (
    page: Page,
    { typed, ...options }: Parameters<typeof open>[1] & { typed?: string } = {},
  ) => {
    await open(page, {
      dictation: { textModel: "llama3.2", transformLanguage: "en" },
      textModels: [{ id: "llama3.2" }],
      textAnswer: NUMBERED,
      captures: [recording],
      ...options,
    });
    if (typed) {
      await openPage(page, "transcribe");
      return editor(page).fill(typed);
    }
    await openPage(page, "library");
    await page
      .getByRole("button", { name: /^Open editor/ })
      .first()
      .click();
    await expect(editor(page)).toHaveValue(/^Bonjour à tous/);
  };
  const translate = (page: Page) =>
    card(page).getByRole("button", { name: "Translate", exact: true }).click();

  test("keeps times and speakers, and the original", async ({ page }) => {
    await openRecording(page);
    await translate(page);
    await expect(editor(page)).toHaveValue(/^Good morning everyone/);
    await expect(card(page).getByRole("status")).toHaveText(
      "Translated into English.",
    );
    // Saved beside the original, with the same times and speakers.
    await page
      .getByRole("button", { name: "Save beside the original" })
      .click();
    await expect(
      page.getByText(/^The translation is in your library/).first(),
    ).toBeVisible();
    expect((await nativeCalls(page, "add_local_transcripts"))[0]!.args).toEqual(
      {
        transcripts: [
          expect.objectContaining({
            title: "Point du matin (English)",
            language: "en",
            segments: recording.segments!.map((segment, at) => ({
              ...segment,
              text: ENGLISH[at],
            })),
          }),
        ],
      },
    );
    expect(await nativeCalls(page, "update_local_capture")).toEqual([]);
    // Back, with one press.
    await card(page)
      .getByRole("button", { name: "Back to the original" })
      .click();
    await expect(editor(page)).toHaveValue(/^Bonjour à tous/);
    await expect(
      page.getByRole("button", { name: "Save beside the original" }),
    ).toHaveCount(0);
  });

  test("leads back after a restart, and after a lot of typing", async ({
    page,
  }) => {
    await openRecording(page);
    await translate(page);
    await expect(editor(page)).toHaveValue(/^Good morning everyone/);
    await expect
      .poll(() => saved(page, "transcriptDraft"))
      .toContain("Good morning");
    // The stand-in of the native side starts with nothing saved.
    const draft = (await saved(page, "transcriptDraft"))!;
    await page.addInitScript(
      (draft) => localStorage.setItem("sonolect.transcriptDraft", draft),
      draft,
    );
    await page.reload();
    await openPage(page, "transcribe");
    await expect(editor(page)).toHaveValue(/^Good morning everyone/);
    // More steps than can be undone.
    for (let step = 0; step < 110; step += 1)
      await editor(page).fill(`Good morning everyone, ${step}.`);
    await card(page)
      .getByRole("button", { name: "Back to the original" })
      .click();
    await expect(editor(page)).toHaveValue(/^Bonjour à tous/);
  });

  test("is saved again after its entry was deleted", async ({ page }) => {
    await openRecording(page);
    await translate(page);
    const save = page.getByRole("button", { name: "Save beside the original" });
    await save.click();
    await expect(
      page.getByText(/^The translation is in your library/).first(),
    ).toBeVisible();
    await page.evaluate(async () => {
      const { invoke } = (
        window as unknown as {
          __TAURI_INTERNALS__: {
            invoke: (name: string, args: object) => Promise<unknown>;
          };
        }
      ).__TAURI_INTERNALS__;
      const all = (await invoke("list_local_captures", {})) as {
        id: string;
      }[];
      const added = all.find(({ id }) => id.startsWith("1700000000002-"))!;
      await invoke("delete_local_capture", { id: added.id });
    });
    await editor(page).fill("Good morning Ada.");
    await save.click();
    await expect
      .poll(
        async () => (await nativeCalls(page, "add_local_transcripts")).length,
      )
      .toBe(2);
  });

  test("changes nothing when it is stopped", async ({ page }) => {
    await openRecording(page, {
      hold: ["text_engine_run"],
      answersAnyway: true,
    });
    await translate(page);
    await card(page).getByRole("button", { name: "Cancel" }).click();
    await expect(card(page).getByRole("status")).toHaveText(
      "Stopped. The transcript is as it was.",
    );
    await expect
      .poll(async () => (await nativeCalls(page, "text_engine_cancel")).at(-1))
      .toEqual({
        command: "text_engine_cancel",
        args: { job: "translate-transcript" },
      });
    await releaseNative(page, "text_engine_run");
    await page.waitForTimeout(200);
    await expect(editor(page)).toHaveValue(/^Bonjour à tous/);
  });

  test("does not overwrite what was written meanwhile", async ({ page }) => {
    await openRecording(page, { hold: ["text_engine_run"] });
    await translate(page);
    await editor(page).fill("Tout autre chose.");
    await releaseNative(page, "text_engine_run");
    await expect(card(page).getByRole("status")).toContainText(
      "The transcript has changed meanwhile",
    );
    await expect(editor(page)).toHaveValue("Tout autre chose.");
  });

  test("starts from the palette", async ({ page }) => {
    await openRecording(page);
    await page.keyboard.press("Control+k");
    await page
      .getByRole("dialog")
      .getByRole("textbox")
      .fill("translate the tr");
    await page
      .getByRole("option", { name: /^Translate the transcript/ })
      .first()
      .click();
    await expect(editor(page)).toHaveValue(/^Good morning everyone/);
  });

  test("has a summary of its own", async ({ page }) => {
    const summary = {
      template: "meeting",
      model: "llama3.2",
      language: "",
      madeAtMs: recording.createdAtMs,
      of: textMark(recording.transcript!),
      parts: [{ key: "summary", lines: ["Le budget d’abord."] }],
      done: [],
    };
    await openRecording(page, {
      captures: [{ ...recording, extra: { summary } }],
      textAnswer: [NUMBERED, "# Summary\nThe budget comes first."],
    });
    const panel = page.getByRole("region", { name: "Summary" });
    await expect(panel).toContainText("Le budget d’abord.");
    await translate(page);
    await expect(editor(page)).toHaveValue(/^Good morning everyone/);
    await expect(panel).not.toContainText("Le budget d’abord.");
    await panel.getByRole("button", { name: "Sum up", exact: true }).click();
    await expect(panel).toContainText("The budget comes first.");
    // The one of the recording would be gone.
    expect(await nativeCalls(page, "save_summary")).toEqual([]);
    await page
      .getByRole("button", { name: "Save beside the original" })
      .click();
    await expect
      .poll(async () => (await nativeCalls(page, "save_summary")).length)
      .toBe(1);
    const [saved] = await nativeCalls(page, "save_summary");
    expect(saved!.args).toMatchObject({
      id: expect.not.stringMatching(recording.id),
      summary: { parts: [{ lines: ["The budget comes first."] }] },
    });
    await card(page)
      .getByRole("button", { name: "Back to the original" })
      .click();
    await expect(panel).toContainText("Le budget d’abord.");
    expect(await nativeCalls(page, "save_summary")).toHaveLength(1);
  });

  /** Enough words for a summary. */
  const LONGER =
    "Bonjour à tous et merci d’être venus ce matin. On commence avec le budget de l’année, puis on parle de l’imprimante et de l’atelier du mois de mars avec toute l’équipe.";
  const LONGER_IN_ENGLISH =
    "[1] Good morning everyone, and thank you for coming this morning.\n[2] We start with the budget of the year, then we talk about the printer and the workshop in March with the whole team.";
  const summaryPanel = (page: Page) =>
    page.getByRole("region", { name: "Summary" });
  const sumUp = (page: Page) =>
    summaryPanel(page)
      .getByRole("button", { name: "Sum up", exact: true })
      .click();
  const saveBeside = async (page: Page) => {
    await page
      .getByRole("button", { name: "Save beside the original" })
      .click();
    await expect(
      page.getByText(/^The translation is in your library/).first(),
    ).toBeVisible();
  };
  const back = (page: Page) =>
    card(page).getByRole("button", { name: "Back to the original" }).click();

  test("is saved while it is still summed up, and its summary with it", async ({
    page,
  }) => {
    await openRecording(page, {
      hold: ["text_engine_run"],
      textAnswer: [NUMBERED, "# Summary\nThe budget comes first."],
    });
    await translate(page);
    await releaseNative(page, "text_engine_run");
    await expect(editor(page)).toHaveValue(/^Good morning everyone/);
    await sumUp(page);
    await saveBeside(page);
    expect(await nativeCalls(page, "save_summary")).toEqual([]);
    await releaseNative(page, "text_engine_run");
    await expect(summaryPanel(page)).toContainText("The budget comes first.");
    await expect
      .poll(async () => (await nativeCalls(page, "save_summary")).length)
      .toBe(1);
    const [saved] = await nativeCalls(page, "save_summary");
    expect(saved!.args).toMatchObject({
      id: expect.stringMatching(/^1700000000002-/),
      summary: { parts: [{ lines: ["The budget comes first."] }] },
    });
    // It is there again when the page is.
    await openPage(page, "library");
    await openPage(page, "transcribe");
    await expect(summaryPanel(page)).toContainText("The budget comes first.");
  });

  test("leaves the summary of a typed text for when it is saved", async ({
    page,
  }) => {
    await openRecording(page, {
      captures: [],
      textAnswer: ["# Summary\nOn commence avec le budget.", LONGER_IN_ENGLISH],
      typed: LONGER,
    });
    await sumUp(page);
    await expect(summaryPanel(page)).toContainText(
      "On commence avec le budget.",
    );
    await expect(summaryPanel(page)).toContainText(
      "Save the text to your library",
    );
    await translate(page);
    await expect(editor(page)).toHaveValue(/^Good morning everyone/);
    await expect(summaryPanel(page)).not.toContainText("On commence");
    // The text that was typed is saved too, and its summary with it.
    await saveBeside(page);
    await expect
      .poll(async () => (await nativeCalls(page, "save_summary")).length)
      .toBe(1);
    await back(page);
    await expect(summaryPanel(page)).toContainText(
      "On commence avec le budget.",
    );
    await expect(summaryPanel(page)).not.toContainText(
      "Save the text to your library",
    );
    // With the text it was made from, not with the translation.
    await openPage(page, "library");
    const entry = page
      .locator("[data-row]")
      .filter({ hasText: "Bonjour à tous" });
    await expect(
      entry.first().getByRole("img", { name: "with a summary" }),
    ).toBeVisible();
    expect(await nativeCalls(page, "save_summary")).toHaveLength(1);
  });

  test("lets a summary of the original go on", async ({ page }) => {
    await openRecording(page, {
      hold: ["text_engine_run"],
      textAnswer: [LONGER_IN_ENGLISH, "# Summary\nOn commence avec le budget."],
      captures: [{ ...recording, transcript: LONGER, segments: [] }],
    });
    await sumUp(page);
    await translate(page);
    await releaseNative(page, "text_engine_run", "translate-transcript");
    await expect(editor(page)).toHaveValue(/^Good morning everyone/);
    expect(await nativeCalls(page, "text_engine_cancel")).toEqual([]);
    await releaseNative(page, "text_engine_run", "summary");
    await expect
      .poll(async () => (await nativeCalls(page, "save_summary")).length)
      .toBe(1);
    expect((await nativeCalls(page, "save_summary"))[0]!.args).toMatchObject({
      id: recording.id,
      summary: { parts: [{ lines: ["On commence avec le budget."] }] },
    });
    await expect(summaryPanel(page)).not.toContainText("On commence");
    await back(page);
    await expect(summaryPanel(page)).toContainText(
      "On commence avec le budget.",
    );
  });

  test("still has its summary after undo and redo", async ({ page }) => {
    await openRecording(page, {
      textAnswer: [NUMBERED, "# Summary\nThe budget comes first."],
    });
    await translate(page);
    await expect(editor(page)).toHaveValue(/^Good morning everyone/);
    await sumUp(page);
    await expect(summaryPanel(page)).toContainText("The budget comes first.");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(editor(page)).toHaveValue(/^Bonjour à tous/);
    await expect(summaryPanel(page)).not.toContainText("The budget");
    await page.getByRole("button", { name: "Redo", exact: true }).click();
    await expect(summaryPanel(page)).toContainText("The budget comes first.");
    expect(await nativeCalls(page, "save_summary")).toEqual([]);
    await saveBeside(page);
    await expect
      .poll(async () => (await nativeCalls(page, "save_summary")).length)
      .toBe(1);
  });
});

test("a dictation in two languages is transcribed again in both", async ({
  page,
}) => {
  const said = "bonjour à tous let us start with the budget";
  const mixed = { language: "fr", languages: ["fr", "en"] };
  await open(page, {
    // The speech model translates what is dictated, and nobody else.
    dictation: {
      textModel: "llama3.2",
      translateTo: "en",
      translateWith: "speech",
    },
    textModels: [{ id: "llama3.2" }],
    textAnswer: "Bonjour à tous. Let us start with the budget.",
    heardAgain: said,
    heardLanguages: mixed.languages,
    captures: [{ ...recording, kind: "dictation", segments: [], ...mixed }],
  });
  await openPage(page, "library");
  await page.getByRole("button", { name: "Transcribe again" }).first().click();
  const form = page.getByRole("form", { name: "Transcribe again" });
  await expect(form.getByLabel("Language")).toHaveValue("auto");
  await form.getByLabel("Clean-up of dictations").selectOption("light");
  await form.getByRole("button", { name: "Transcribe" }).click();
  await expect
    .poll(async () => (await nativeCalls(page, "save_text_again")).length)
    .toBe(1);
  // The first call only has the model read its instructions.
  const asked = (await nativeCalls(page, "text_engine_run")).at(-1);
  const request = JSON.stringify(asked!.args);
  expect(request).toContain("The speaker changes between French and English.");
  expect(request).not.toContain("into English");
});
