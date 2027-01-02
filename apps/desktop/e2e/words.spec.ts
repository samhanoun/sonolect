import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { openRow, recordings } from "./support/library";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
  pressShortcut,
  type MockCapture,
} from "./support/mockTauri";
import { openPage, openSettings, pageButton } from "./support/navigate";

const BUBBLE_ACTION = "sonolect://bubble/action";

const pasted = async (page: Page) =>
  (await nativeCalls(page, "insert_text_into_active_app")).map(
    ({ args }) => args as { text: string; options?: { cursorBack?: number } },
  );

/** Settings as a user left them. */
const saved = (page: Page, settings: Record<string, unknown>) =>
  page.addInitScript((settings) => {
    for (const [name, value] of Object.entries(settings))
      window.localStorage.setItem(
        `sonolect.${name}`,
        typeof value === "string" ? value : JSON.stringify(value),
      );
  }, settings);

const text = (name: string, content: string, mimeType = "text/plain") => ({
  name,
  mimeType,
  buffer: Buffer.from(content),
});

/** Speaks from the bubble until the recorder heard a whole sentence. */
async function speak(page: Page) {
  const heard = async () =>
    (await nativeCalls(page, "capture_append")).reduce(
      (all, { args }) => all + (args as { bytes: number }).bytes,
      0,
    );
  const before = await heard();
  await emitNativeEvent(page, BUBBLE_ACTION, "toggle");
  await expect
    .poll(async () => (await heard()) - before, { timeout: 15_000 })
    .toBeGreaterThan(3 * 32000);
}

const spoken = (id: string, change: Partial<MockCapture>): MockCapture => ({
  id,
  createdAtMs: Date.now() - 60_000,
  durationMs: 9000,
  transcript: "good morning",
  error: null,
  language: "en",
  kind: "dictation",
  ...change,
});

test.describe("the last dictation", () => {
  test("is brought back after a cancel, and pasted", async ({ page }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await speak(page);
    await emitNativeEvent(page, BUBBLE_ACTION, "cancel");
    await expect(page.locator(".studio-recording-dock")).toHaveCount(0);
    const states = async () =>
      (await nativeCalls(page, "plugin:event|emit_to"))
        .map(({ args }) => args as { event: string; payload: unknown })
        .filter(({ event }) => event === "sonolect://bubble/state")
        .map(({ payload }) => payload as { phase: string; until?: number });
    await expect
      .poll(async () => (await states()).at(-1))
      .toMatchObject({ phase: "cancelled", until: expect.any(Number) });
    expect(await pasted(page)).toEqual([]);

    await emitNativeEvent(page, BUBBLE_ACTION, "undo-cancel");
    await expect.poll(async () => (await pasted(page)).length).toBe(1);
    expect((await pasted(page))[0]!.text).toMatch(/^Part 1\./);
    expect(await nativeCalls(page, "capture_cancel_over")).toEqual([]);
    await openPage(page, "library");
    await expect(recordings(page)).toHaveCount(1);
  });

  test("is tried again when it failed, from the bubble and by a key", async ({
    page,
  }) => {
    await installMockTauri(page, [], {
      speechFails: "The local speech model stopped.",
    });
    await saved(page, {
      shortcuts: {
        toggle: "F9",
        pushToTalk: "F8",
        retryFailed: "Alt+Shift+R",
      },
    });
    await page.goto("/");
    await speak(page);
    await emitNativeEvent(page, BUBBLE_ACTION, "toggle");
    const last = async () =>
      (await nativeCalls(page, "plugin:event|emit_to"))
        .map(({ args }) => args as { event: string; payload: unknown })
        .filter(({ event }) => event === "sonolect://bubble/state")
        .map(({ payload }) => payload)
        .at(-1);
    await expect.poll(last).toMatchObject({ phase: "error", retry: true });
    expect(await pasted(page)).toEqual([]);

    await emitNativeEvent(page, BUBBLE_ACTION, "retry");
    await expect.poll(async () => (await pasted(page)).length).toBe(1);
    expect((await pasted(page))[0]!.text).toMatch(/^Transcribed again/);
    // It is over: there is nothing left to try.
    await expect.poll(last).not.toMatchObject({ retry: true });

    await speak(page);
    await emitNativeEvent(page, BUBBLE_ACTION, "toggle");
    await expect.poll(last).toMatchObject({ phase: "error", retry: true });
    // The third shortcut that is set.
    await pressShortcut(page, "transform", "Pressed", false);
    await expect.poll(async () => (await pasted(page)).length).toBe(2);
    await openPage(page, "library");
    await expect(recordings(page)).toHaveCount(2);
  });

  test("the bubble has a button for that", async ({ page }) => {
    await page.setViewportSize({ width: 300, height: 124 });
    await installMockTauri(page, []);
    await page.goto("/?window=recorder");
    const sent = async () =>
      (await nativeCalls(page, "plugin:event|emit_to")).map(
        ({ args }) => (args as { payload: unknown }).payload,
      );
    await expect.poll(async () => (await sent()).length).toBeGreaterThan(0);
    const show = (retry: boolean) =>
      emitNativeEvent(page, "sonolect://bubble/state", {
        phase: "error",
        startedAt: null,
        detail: "The local speech model stopped.",
        hotkey: "Ctrl+Shift+M",
        cancelKey: "Esc",
        locale: "en",
        dictation: true,
        retry,
      });
    await show(false);
    const again = page.getByRole("button", { name: "Try again" });
    await expect(page.locator(".bubble__detail")).toContainText("stopped");
    await expect(again).toHaveCount(0);
    await show(true);
    await again.click();
    await expect.poll(sent).toContain("retry");
  });

  test("the bubble offers that while there is time", async ({ page }) => {
    await page.setViewportSize({ width: 300, height: 92 });
    await installMockTauri(page, []);
    await page.goto("/?window=recorder");
    await expect
      .poll(
        async () => (await nativeCalls(page, "plugin:event|emit_to")).length,
      )
      .toBeGreaterThan(0);
    await emitNativeEvent(page, "sonolect://bubble/state", {
      phase: "cancelled",
      startedAt: null,
      detail: null,
      hotkey: "Ctrl+Shift+M",
      cancelKey: "Esc",
      locale: "en",
      dictation: true,
      until: Date.now() + 7000,
    });
    await expect(page.locator(".bubble")).toContainText("Cancelled");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect
      .poll(async () =>
        (await nativeCalls(page, "plugin:event|emit_to")).map(
          ({ args }) => (args as { payload: unknown }).payload,
        ),
      )
      .toContain("undo-cancel");
  });

  test("gets a shortcut, and is still known after a restart", async ({
    page,
  }) => {
    await installMockTauri(page, [
      spoken("2-1", { finalText: "Good morning, Ada." }),
      spoken("1-1", { finalText: "An older one." }),
    ]);
    await page.goto("/");
    await openSettings(page, "shortcuts");
    const row = page.getByRole("group", { name: "Paste last dictation" });
    // Nothing is taken from other apps before the user wants it.
    await expect(row.locator("kbd")).toHaveCount(0);
    await row.getByRole("button", { name: /^Set/ }).click();
    await page.keyboard.press("Control+Alt+Shift+B");
    await expect(row.locator("kbd")).toHaveText("Ctrl+Alt+Shift+B");
    await expect
      .poll(
        async () =>
          (await nativeCalls(page, "plugin:global-shortcut|register"))
            .flatMap(({ args }) => (args as { shortcuts: string[] }).shortcuts)
            .filter((keys) => keys === "CommandOrControl+Alt+Shift+B").length,
      )
      // The first time it is only tried.
      .toBeGreaterThan(1);

    await page.evaluate(() => {
      document.hasFocus = () => false;
      const hooks = window as typeof window & {
        __sonolectE2eShortcuts: () => string[];
        __sonolectE2ePressShortcut: (position: number, state: string) => void;
      };
      const place = hooks
        .__sonolectE2eShortcuts()
        .indexOf("CommandOrControl+Alt+Shift+B");
      hooks.__sonolectE2ePressShortcut(place, "Pressed");
      hooks.__sonolectE2ePressShortcut(place, "Released");
    });
    await expect
      .poll(async () => (await pasted(page)).map(({ text }) => text.trim()))
      .toEqual(["Good morning, Ada."]);

    await page.locator(".studio-main").press("?");
    await expect(
      page.getByRole("dialog", { name: "Keyboard shortcuts" }),
    ).toContainText("Paste last dictation");
  });
});

test.describe("words", () => {
  test("a word has several forms it is heard as", async ({ page }) => {
    await page.goto("/");
    await openPage(page, "dictionary");
    const forms = page.getByLabel("Often heard as");
    await page.getByLabel("Word or name").fill("Kubernetes");
    await forms.pressSequentially("cooper netties, kuber nets,");
    const chips = page.locator(".words-forms li");
    await expect(chips).toHaveText(["cooper netties", "kuber nets"]);
    // The last one can be written again, and another one goes.
    await forms.press("Backspace");
    await expect(forms).toHaveValue("kuber nets");
    await forms.press(",");
    await expect(chips).toHaveCount(2);
    await page.getByRole("button", { name: "Remove “cooper netties”" }).click();
    await expect(chips).toHaveText(["kuber nets"]);
    await expect(forms).toBeFocused();
    await forms.fill("cube a netties");
    await page.getByRole("button", { name: "Add word" }).click();
    const entry = page.getByText(
      "also when it hears “kuber nets” or “cube a netties”",
    );
    await expect(entry).toBeVisible();

    await page.getByRole("button", { name: "Edit Kubernetes" }).click();
    await expect(chips).toHaveText(["kuber nets", "cube a netties"]);
    await page.getByRole("button", { name: "Remove “kuber nets”" }).click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(
      page.getByText("also when it hears “cube a netties”"),
    ).toBeVisible();
    await expect(entry).toHaveCount(0);
  });

  test("a table is read by its columns, and only what is ticked comes in", async ({
    page,
  }) => {
    await saved(page, {
      dictionaryEntries: [{ id: "a", spoken: "Ada", replacement: "Ada" }],
    });
    await page.goto("/");
    await openPage(page, "dictionary");
    await page
      .getByLabel("Import", { exact: true })
      .setInputFiles(
        text(
          "team.csv",
          "Team;Product;Notes;Slips\nPlatform;kubectl;a tool;kube control, cube cuttle\nVoice;PostgreSQL;a database;post grass\nPeople;Ada;a person;",
          "text/csv",
        ),
      );
    const file = page.getByRole("region", { name: "team.csv" });
    // Nobody can know these names: the user says what they are.
    await file.getByLabel("The first line names the columns").check();
    await file.getByLabel("What to write").selectOption({
      label: "Column 2: Product",
    });
    await file
      .getByLabel("What is heard instead")
      .selectOption({ label: "Column 4: Slips" });
    await expect(file).toContainText("2 new · 1 already there");
    const rows = file.getByRole("listitem");
    await expect(rows).toHaveCount(3);
    await expect(rows.first()).toContainText("kube control, cube cuttle");
    await file.getByRole("checkbox", { name: /PostgreSQL/ }).uncheck();
    await file.getByRole("button", { name: "Add 1 entry" }).click();
    await expect(page.getByText("kubectl", { exact: true })).toBeVisible();
    await expect(page.getByText("PostgreSQL")).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText("kubectl", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Ada", { exact: true })).toBeVisible();
  });

  test("a snippet knows what was copied and where the cursor goes", async ({
    page,
  }) => {
    await installMockTauri(page, [], { copied: "https://example.com" });
    await saved(page, {
      snippets: [
        {
          id: "s",
          trigger: "Part 1",
          body: "See {{clipboard}}, {{cursor}} and tell me.",
        },
      ],
    });
    await page.goto("/");
    // Copied text is read when a snippet asks for it, and not before.
    expect(await nativeCalls(page, "clipboard_text")).toEqual([]);
    await speak(page);
    await emitNativeEvent(page, BUBBLE_ACTION, "finish");
    await expect.poll(async () => (await pasted(page)).length).toBe(1);
    const { text, options } = (await pasted(page))[0]!;
    expect(text).toMatch(/^See https:\/\/example\.com, {2}and tell me\./);
    expect(text.slice(0, -options!.cursorBack!)).toBe(
      "See https://example.com, ",
    );
    expect(await nativeCalls(page, "clipboard_text")).toHaveLength(1);
  });

  test("a snippet from a file that reads the clipboard is told first", async ({
    page,
  }) => {
    await saved(page, {
      snippets: [{ id: "s", trigger: "mine", body: "<{{clipboard}}>" }],
    });
    await page.goto("/");
    await openPage(page, "snippets");
    await page.getByLabel("Import", { exact: true }).setInputFiles(
      text(
        "other-app.json",
        JSON.stringify([
          { name: "mine", text: "<{{clipboard}}>" },
          { name: "my quote", text: "“{{clipboard}}”" },
          { name: "bye", text: "Yours, Ada" },
        ]),
      ),
    );
    const file = page.getByRole("region", { name: "other-app.json" });
    const warning = file.getByText(/pastes whatever you copied last/);
    await expect(warning).toContainText("“my quote”");
    // Not taken, it warns of nothing.
    const quote = file.getByRole("checkbox", { name: /my quote/ });
    await quote.uncheck();
    await expect(warning).toHaveCount(0);
    await quote.check();
    await file.getByRole("button", { name: "Add 2 entries" }).click();

    // The same in a setup, against the snippets that are here by now.
    await openSettings(page, "setup.load");
    const load = async (body: string) =>
      page.getByLabel("Load a setup").setInputFiles(
        text(
          "setup.json",
          JSON.stringify({
            app: "sonolect",
            kind: "setup",
            version: 1,
            snippets: [
              { trigger: "mine", body: "<{{clipboard}}>" },
              { trigger: "bye", body },
            ],
          }),
        ),
      );
    const setup = page.getByRole("group", { name: "setup.json" });
    await load("Yours, Grace");
    await expect(setup).toBeVisible();
    await expect(setup.getByText(/copied last/)).toHaveCount(0);
    await load("Yours, {{clipboard}}");
    await expect(setup.getByText(/copied last/)).toContainText("“bye”");
  });

  test("a word corrected in a saved transcript goes into the dictionary", async ({
    page,
  }) => {
    await installMockTauri(page, [
      spoken("1-1", {
        kind: "recording",
        transcript: "We talk about kuber netties today.",
      }),
    ]);
    await page.goto("/");
    await openPage(page, "library");
    await page.getByRole("button", { name: /^Open editor/ }).click();
    await page
      .getByLabel("Transcript editor")
      .fill("We talk about Kubernetes today.");
    await page.getByRole("button", { name: "Save to library" }).click();
    const learned = page.getByText("“Kubernetes” is in your dictionary now.");
    await expect(learned).toBeVisible();
    await learned.getByRole("button", { name: "Undo" }).click();
    await expect(learned).toHaveCount(0);
    await openPage(page, "dictionary");
    await expect(page.getByText("No entries yet")).toBeVisible();
  });

  test("a corrected word is asked about first, and marked once it is there", async ({
    page,
  }) => {
    await installMockTauri(page, [
      spoken("1-1", {
        kind: "recording",
        transcript: "We talk about kuber netties today.",
      }),
    ]);
    await saved(page, {
      dictionaryEntries: [{ id: "a", spoken: "Ada", replacement: "Ada" }],
    });
    await page.goto("/");
    await openSettings(page, "text.learn");
    const way = page.getByLabel("Words you correct");
    await expect(way).toHaveValue("learn");
    await way.selectOption("Ask me first");
    await openPage(page, "library");
    await page.getByRole("button", { name: /^Open editor/ }).click();
    await page
      .getByLabel("Transcript editor")
      .fill("We talk about Kubernetes today.");
    await page.getByRole("button", { name: "Save to library" }).click();
    const asks = page.getByText("Put “Kubernetes” in your dictionary?");
    await asks.getByRole("button", { name: "Remember" }).click();
    await expect(
      page.getByText("“Kubernetes” is in your dictionary now."),
    ).toBeVisible();

    await openPage(page, "dictionary");
    const rows = page.locator(".studio-vocabulary-row");
    const mark = page.getByRole("img", { name: "Learned from a correction" });
    await expect(rows).toHaveCount(2);
    await expect(mark).toHaveCount(1);
    const only = page.getByRole("button", { name: "Learned: 1" });
    await only.click();
    await expect(only).toHaveAttribute("aria-pressed", "true");
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("Kubernetes");
    // Changed by the user, it is their own.
    await rows.getByRole("button", { name: /^Edit/ }).click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(mark).toHaveCount(0);
    await expect(only).toHaveCount(0);
    await expect(rows).toHaveCount(2);
  });
});

test.describe("transcripts of other apps", () => {
  const SUBTITLES =
    "1\n00:00:01,000 --> 00:00:03,500\nAda: Good morning, everybody.\n\n2\n00:00:04,000 --> 00:00:06,250\nGrace: Shall we start?\n";

  test("come in after a preview, and go again with Undo", async ({ page }) => {
    await installMockTauri(page, [
      spoken("1-1", {
        kind: "recording",
        transcript:
          "This one is in the library for a long time already, and it is long.",
      }),
    ]);
    await page.goto("/");
    // From the palette, as from the page. The browser has to know early that
    // the test takes the place of the file dialog.
    const choosing = page.waitForEvent("filechooser");
    await expect(pageButton(page, "library")).toBeVisible();
    await page.keyboard.press("Control+k");
    await page.getByLabel("Find").fill("import transcripts");
    await page.keyboard.press("Enter");
    await (
      await choosing
    ).setFiles([
      text("Weekly 2026-03-05.srt", SUBTITLES),
      text("Ideas.md", "# Ideas\n\nA garden on the **roof**.\n"),
      text(
        "old.txt",
        "This one is in the library for a long time already, and it is long.",
      ),
      text("data.json", '{"colour":"green"}'),
    ]);
    const preview = page.getByRole("region", { name: "Transcripts to add" });
    await expect(preview).toContainText("4 files · 3 transcripts");
    await expect(preview).toContainText(
      "data.json holds no transcript that Sonolect can read.",
    );
    const weekly = preview.getByRole("listitem").filter({ hasText: "Weekly" });
    await expect(weekly).toContainText("Ada, Grace");
    await expect(
      preview.getByRole("listitem").filter({ hasText: "Ideas" }),
    ).toContainText("no times");
    // What is there already is not taken again.
    await expect(
      preview
        .getByRole("listitem")
        .filter({ hasText: "old" })
        .getByRole("checkbox"),
    ).not.toBeChecked();
    expect(await nativeCalls(page, "add_local_transcripts")).toEqual([]);
    await preview.getByRole("button", { name: "Add 2 transcripts" }).click();

    const cards = recordings(page);
    await expect(cards).toHaveCount(3);
    const [added] = await nativeCalls(page, "add_local_transcripts");
    expect(
      (
        added!.args as { transcripts: { title?: string; segments: unknown }[] }
      ).transcripts.find(({ title }) => title?.startsWith("Weekly"))!.segments,
    ).toEqual([
      {
        startMs: 1000,
        endMs: 3500,
        text: "Good morning, everybody.",
        speaker: "Ada",
      },
      { startMs: 4000, endMs: 6250, text: "Shall we start?", speaker: "Grace" },
    ]);
    const card = await openRow(cards.filter({ hasText: "Ideas" }));
    await expect(card).toContainText("Imported transcript");
    await expect(card).toContainText("A garden on the roof.");
    await expect(card.getByRole("button", { name: /Play/ })).toHaveCount(0);

    const note = page.getByText("2 transcripts added to your library.");
    await note.locator("..").getByRole("button", { name: "Undo" }).click();
    await expect(cards).toHaveCount(1);
  });

  test("other files in the same preview are looked at afresh", async ({
    page,
  }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await openPage(page, "library");
    const files = page.getByLabel("Import transcripts");
    const preview = page.getByRole("region", { name: "Transcripts to add" });
    await files.setInputFiles([text("data.json", '{"colour":"green"}')]);
    await expect(preview).toContainText("data.json holds no transcript");
    await files.setInputFiles([
      text("Weekly.srt", SUBTITLES),
      text("Ideas.md", "# Ideas\n\nA garden on the roof.\n"),
    ]);
    await expect(preview).toContainText("2 files · 2 transcripts");
    await expect(
      preview.getByRole("button", { name: "Add 2 transcripts" }),
    ).toBeEnabled();
  });
});

test.describe("a dictionary that cannot be read", () => {
  const damage = (page: Page, key: string, raw: string) =>
    page.addInitScript(
      ([key, raw]) => {
        if (sessionStorage.getItem("damaged")) return;
        sessionStorage.setItem("damaged", "1");
        localStorage.setItem(key!, raw!);
      },
      [key, raw],
    );

  test("is said on its page, saved as a file and dismissed for good", async ({
    page,
  }) => {
    await installMockTauri(page, [], { keepSettings: true });
    await damage(page, "sonolect.dictionaryEntries", '[{"id":"1","spoken":"lo');
    await page.goto("/");
    await openPage(page, "dictionary");
    const card = page.getByRole("region", {
      name: "Your dictionary could not be read",
    });
    await expect(card).toContainText("the list starts empty");
    await expect(card).toContainText("A copy is kept until you dismiss this.");
    const download = page.waitForEvent("download");
    await card.getByRole("button", { name: "Save the copy as a file" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("sonolect-dictionary-damaged.json");
    expect(readFileSync(await file.path(), "utf8")).toBe(
      '[{"id":"1","spoken":"lo',
    );

    // New words do not touch the copy, nor does another start.
    await page.getByLabel("Word or name").first().fill("Lovelace");
    await page.getByRole("button", { name: "Add word" }).click();
    await page.reload();
    await openPage(page, "dictionary");
    await expect(card).toBeVisible();

    const chooser = page.waitForEvent("filechooser");
    await card.getByRole("button", { name: "Bring in a backup" }).click();
    await (
      await chooser
    ).setFiles({
      name: "words.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("Ada\nByron\n"),
    });
    await page.getByRole("button", { name: "Add 2 entries" }).click();
    await expect(page.getByText("Byron")).toBeVisible();

    await card.getByRole("button", { name: "Dismiss" }).click();
    await expect(card).toHaveCount(0);
    await page
      .getByRole("status")
      .filter({ hasText: "The damaged copy is deleted." })
      .getByRole("button", { name: "Undo" })
      .click();
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Dismiss" }).click();
    await page.reload();
    await openPage(page, "dictionary");
    await expect(page.getByText("Byron")).toBeVisible();
    await expect(card).toHaveCount(0);
  });

  test("goes for the settings too, with the way to a backup", async ({
    page,
  }) => {
    await installMockTauri(page, [], { keepSettings: true });
    await damage(page, "sonolect.dictation.v1", '{"transforms":[{"na');
    await page.goto("/");
    await openPage(page, "transforms");
    const card = page.getByRole("region", {
      name: "Your settings could not be read",
    });
    await card.getByRole("button", { name: "Bring in a backup" }).click();
    await expect(
      page.getByRole("button", { name: "Load a setup" }),
    ).toBeInViewport();
    await expect(card).toHaveCount(1);
    await openPage(page, "snippets");
    await expect(page.locator(".studio-damaged")).toHaveCount(0);
  });

  test("names the shortcuts when it is them, where they are set", async ({
    page,
  }) => {
    await installMockTauri(page, [], { keepSettings: true });
    await damage(page, "sonolect.shortcuts", '{"toggle":"Al');
    await page.goto("/");
    await openPage(page, "transforms");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator(".studio-damaged")).toHaveCount(0);
    await openSettings(page, "shortcuts");
    const card = page.getByRole("region", {
      name: "Your shortcuts could not be read",
    });
    await expect(card).toContainText("as they were at the start");
    await expect(card).not.toContainText("transforms");
  });

  test("is not written over when there is no room for a copy", async ({
    page,
  }) => {
    await installMockTauri(page, [], { keepSettings: true });
    const raw = '[{"id":"1","spoken":"lo';
    await damage(page, "sonolect.dictionaryEntries", raw);
    await page.addInitScript(() => {
      const { setItem } = Storage.prototype;
      Storage.prototype.setItem = function (key, value) {
        if (key.includes(".damaged")) throw new Error("QuotaExceededError");
        setItem.call(this, key, value);
      };
    });
    await page.goto("/");
    await openPage(page, "dictionary");
    const card = page.locator(".studio-damaged");
    await expect(card).toContainText("There is no room for a copy.");
    await page.getByLabel("Word or name").first().fill("Lovelace");
    await page.getByRole("button", { name: "Add word" }).click();
    const saved = () =>
      page.evaluate(() => localStorage.getItem("sonolect.dictionaryEntries"));
    expect(await saved()).toBe(raw);
    await card.getByRole("button", { name: "Dismiss" }).click();
    expect(await saved()).toContain("Lovelace");
  });
});
