import { expect, test, type Page } from "@playwright/test";
import { openRow, recordings } from "./support/library";
import {
  installMockTauri,
  nativeCalls,
  writeFromSync,
  type MockCapture,
} from "./support/mockTauri";
import { openPage } from "./support/navigate";
import { played, watchPlayback } from "./support/playback";

const segmentList = (page: Page) =>
  page.getByRole("list", { name: "Transcript segments" });
const segmentText = (page: Page, number: number) =>
  page.getByLabel(`Text of segment ${number}`, { exact: true });

const meeting: MockCapture = {
  id: "1700000000000-42",
  createdAtMs: Date.UTC(2026, 10, 19, 9, 30),
  durationMs: 1000,
  transcript: "Good morning everyone. Shall we start? Yes, let us begin.",
  error: null,
  language: "en",
  segments: [
    { startMs: 0, endMs: 300, text: "Good morning everyone." },
    { startMs: 300, endMs: 600, text: "Shall we start?" },
    { startMs: 600, endMs: 1000, text: "Yes, let us begin." },
  ],
};

test.describe("segment editor", () => {
  test("typed text can be merged, split, labelled and reordered", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await openPage(page, "transcribe");
    const editor = page.getByLabel("Transcript editor");
    await editor.fill("First point. Second point. Third point.");

    await page.getByRole("button", { name: "Segments", exact: true }).click();
    await expect(segmentList(page).getByRole("listitem")).toHaveCount(3);
    // A short one takes one line, however high the whole text is.
    const line = (await segmentText(page, 1).boundingBox())!;
    expect(line.height).toBeLessThan(60);
    // Typed text has no audio, so there is nothing to play.
    await expect(page.getByRole("button", { name: /^Play from/ })).toHaveCount(
      0,
    );

    const merge = page.getByRole("button", { name: "Merge", exact: true });
    await expect(merge).toBeDisabled();
    await page.getByLabel("Select segment 1", { exact: true }).check();
    await page.getByLabel("Select segment 2", { exact: true }).check();
    await expect(page.getByText("2 segments selected")).toBeVisible();
    await merge.click();
    await expect(segmentList(page).getByRole("listitem")).toHaveCount(2);
    await expect(segmentText(page, 1)).toHaveValue(
      "First point. Second point.",
    );

    // A speaker name with a space, saved when the field is left.
    const speaker = page.getByLabel("Speaker of segment 1", { exact: true });
    await speaker.fill("Ana Maria");
    await speaker.press("Enter");
    await expect(speaker).toHaveValue("Ana Maria");
    await expect(segmentList(page).getByRole("listitem").first()).toHaveClass(
      /speaker-0/,
    );

    await page.getByLabel("Move segment 2 up", { exact: true }).click();
    await expect(segmentText(page, 1)).toHaveValue("Third point.");
    await expect(
      page.getByLabel("Speaker of segment 2", { exact: true }),
    ).toHaveValue("Ana Maria");

    // Split at the cursor with Ctrl+Enter.
    await segmentText(page, 2).focus();
    await segmentText(page, 2).evaluate((element: HTMLTextAreaElement) =>
      element.setSelectionRange(12, 12),
    );
    await page.keyboard.press("Control+Enter");
    await expect(segmentList(page).getByRole("listitem")).toHaveCount(3);
    await expect(segmentText(page, 2)).toHaveValue("First point.");
    await expect(segmentText(page, 3)).toHaveValue("Second point.");

    // Label two segments at once.
    await page.getByLabel("Select segment 1", { exact: true }).check();
    await page.getByLabel("Select segment 3", { exact: true }).check();
    await expect(merge).toBeDisabled();
    await page.getByLabel("Speaker for the selection").fill("Ben");
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(
      page.getByLabel("Speaker of segment 3", { exact: true }),
    ).toHaveValue("Ben");

    await page.getByRole("button", { name: "Text", exact: true }).click();
    await expect(editor).toHaveValue(
      "Third point.\n\nFirst point.\n\nSecond point.",
    );
    await page.getByRole("button", { name: "Undo" }).click();
    await page.getByRole("button", { name: "Segments", exact: true }).click();
    await expect(
      page.getByLabel("Speaker of segment 3", { exact: true }),
    ).toHaveValue("Ana Maria");
    expect(errors).toEqual([]);
  });

  test("a saved recording opens with its timings, plays from a segment and saves edits", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await installMockTauri(page, [meeting]);
    await page.goto("/");
    await openPage(page, "library");
    await expect(
      page.locator(".studio-transcript-preview").getByText(meeting.transcript!),
    ).toBeVisible();

    // Listening from the library reads the saved audio once, as Opus when
    // the webview can play it.
    await page.getByRole("button", { name: /^Listen/ }).click();
    await expect
      .poll(() => nativeCalls(page, "read_local_capture_audio"))
      .toEqual([
        {
          command: "read_local_capture_audio",
          args: { id: meeting.id, format: "ogg" },
        },
      ]);

    await page.getByRole("button", { name: /^Open editor/ }).click();
    await page.getByRole("button", { name: "Segments", exact: true }).click();
    const items = segmentList(page).getByRole("listitem");
    await expect(items).toHaveCount(3);
    await expect(segmentText(page, 2)).toHaveValue("Shall we start?");

    // Click-to-play: the segment being heard is highlighted.
    await items.nth(2).getByRole("button", { name: "Play from 0:00" }).click();
    await expect(items.nth(2)).toHaveClass(/active/);
    await expect(items.nth(0)).not.toHaveClass(/active/);
    // The one-second fixture ends by itself.
    await expect(
      items.nth(2).getByRole("button", { name: "Play from 0:00" }),
    ).toBeVisible();

    // Rewording in the text view keeps the audio link of every segment.
    await page.getByRole("button", { name: "Text", exact: true }).click();
    await page
      .getByLabel("Transcript editor")
      .fill("Good morning everyone.\n\nShall we begin?\n\nYes, let us begin.");
    await page.getByRole("button", { name: "Segments", exact: true }).click();
    await expect(page.getByRole("button", { name: /^Play from/ })).toHaveCount(
      3,
    );

    const speaker = page.getByLabel("Speaker of segment 1", { exact: true });
    await speaker.fill("Ana");
    await speaker.press("Enter");
    await page.getByRole("button", { name: "Save to library" }).click();
    await expect(page.getByText("Saved to your library.")).toBeVisible();
    expect(await nativeCalls(page, "update_local_capture")).toEqual([
      {
        command: "update_local_capture",
        args: {
          // The version the editor opened (none: sync is off).
          base: { hlc: null },
          id: meeting.id,
          transcript:
            "Good morning everyone.\n\nShall we begin?\n\nYes, let us begin.",
          segments: [
            {
              startMs: 0,
              endMs: 300,
              text: "Good morning everyone.",
              speaker: "Ana",
            },
            { startMs: 300, endMs: 600, text: "Shall we begin?" },
            { startMs: 600, endMs: 1000, text: "Yes, let us begin." },
          ],
        },
      },
    ]);

    await openPage(page, "library");
    await expect(recordings(page, "Shall we begin?")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("a save keeps the version sync wrote while the editor was open", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const opened = { t: Date.UTC(2026, 10, 19, 9, 31), c: 0, d: "desk" };
    await installMockTauri(page, [{ ...meeting, hlc: opened }]);
    await page.goto("/");
    await openPage(page, "library");
    await page.getByRole("button", { name: /^Open editor/ }).click();
    const editor = page.getByLabel("Transcript editor");
    await expect(editor).toHaveValue(
      "Good morning everyone.\n\nShall we start?\n\nYes, let us begin.",
    );

    // The phone edits the note, and sync writes its version here.
    const phone = { t: Date.UTC(2026, 10, 19, 10, 0), c: 0, d: "phone1" };
    await writeFromSync(page, meeting.id, "Edited on the phone.", phone);
    await editor.fill("Edited in the studio.");
    await page.getByRole("button", { name: "Save to library" }).click();
    await expect(
      page.getByText(
        "Saved. This recording had changed on another device meanwhile: that version is kept as a conflict copy in your library.",
      ),
    ).toBeVisible();
    const [save] = await nativeCalls(page, "update_local_capture");
    expect(save?.args).toMatchObject({
      id: meeting.id,
      transcript: "Edited in the studio.",
      base: { hlc: opened },
    });

    // Both versions are in the library: the save as the note, the phone's
    // edit as a conflict copy of it.
    await openPage(page, "library");
    await expect(recordings(page, "Edited in the studio.")).toHaveCount(1);
    await expect(
      recordings(page, "Edited on the phone.")
        .getByText("Conflict copy", { exact: true })
        .first(),
    ).toBeVisible();
    await openRow(recordings(page, "Edited in the studio."));

    // A second save starts from the version the first one wrote: no copy.
    await page
      .getByRole("button", { name: /^Open editor/ })
      .first()
      .click();
    await editor.fill("Edited in the studio, twice.");
    await page.getByRole("button", { name: "Save to library" }).click();
    await expect(page.getByText("Saved to your library.")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("undo back past opening the phone's version saves against the first one", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const opened = { t: Date.UTC(2026, 10, 19, 9, 31), c: 0, d: "desk" };
    const old: MockCapture = {
      ...meeting,
      id: "1700000000000-7",
      createdAtMs: Date.UTC(2026, 10, 1),
      transcript: "An old note.",
      segments: [],
    };
    await installMockTauri(page, [{ ...meeting, hlc: opened }, old]);
    await page.goto("/");
    await openPage(page, "library");
    const note = await openRow(recordings(page, "Good morning"));
    await note.getByRole("button", { name: /^Open editor/ }).click();
    const editor = page.getByLabel("Transcript editor");
    await editor.fill("Edited in the studio.");

    // The phone's version arrives. The list shows it once it reloads, as
    // it does after a delete.
    const phone = { t: Date.UTC(2026, 10, 19, 10, 0), c: 0, d: "phone1" };
    await writeFromSync(page, meeting.id, "Edited on the phone.", phone);
    await openPage(page, "library");
    page.once("dialog", (dialog) => void dialog.accept());
    const oldNote = await openRow(recordings(page, "An old note."));
    await oldNote.getByRole("button", { name: "Delete", exact: true }).click();
    const phoneNote = await openRow(recordings(page, "Edited on the phone."));
    await phoneNote.getByRole("button", { name: /^Open editor/ }).click();
    await expect(editor).toHaveValue("Edited on the phone.");

    // Undo brings back the edit, made from the first version: its save
    // keeps the phone's as a conflict copy.
    await editor.press("ControlOrMeta+z");
    await expect(editor).toHaveValue("Edited in the studio.");
    await page.getByRole("button", { name: "Save to library" }).click();
    await expect(
      page.getByText(
        "Saved. This recording had changed on another device meanwhile: that version is kept as a conflict copy in your library.",
      ),
    ).toBeVisible();
    const [save] = await nativeCalls(page, "update_local_capture");
    expect(save?.args).toMatchObject({
      id: meeting.id,
      transcript: "Edited in the studio.",
      base: { hlc: opened },
    });
    await openPage(page, "library");
    await expect(recordings(page, "Edited on the phone.")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("a compressed recording plays from the segment that is clicked", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await installMockTauri(page, [meeting], { compressed: [meeting.id] });
    await watchPlayback(page);
    await page.goto("/");
    await openPage(page, "library");
    await page.getByRole("button", { name: /^Open editor/ }).click();
    await page.getByRole("button", { name: "Segments", exact: true }).click();
    const items = segmentList(page).getByRole("listitem");
    await expect(items).toHaveCount(3);

    // The third segment starts 600 ms in.
    await items.nth(2).getByRole("button", { name: "Play from 0:00" }).click();
    await expect(items.nth(2)).toHaveClass(/active/);
    // It plays to the end of the one-second fixture.
    await expect
      .poll(async () => Math.max(0, ...(await played(page)).times))
      .toBeGreaterThanOrEqual(0.95);
    await expect(
      items.nth(2).getByRole("button", { name: "Play from 0:00" }),
    ).toBeVisible();
    // From the Opus file, and from where the segment starts.
    expect(await nativeCalls(page, "read_local_capture_audio")).toEqual([
      {
        command: "read_local_capture_audio",
        args: { id: meeting.id, format: "ogg" },
      },
    ]);
    const { types, times } = await played(page);
    expect(types).toEqual(["audio/ogg"]);
    expect(Math.min(...times)).toBeGreaterThanOrEqual(0.55);
    expect(errors).toEqual([]);
  });

  test("copy keeps formatting and speaker names", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const copied = () =>
      page.evaluate(async () => {
        const [item] = await navigator.clipboard.read();
        const read = async (type: string) => (await item!.getType(type)).text();
        return {
          // The clipboard of Windows has line ends of its own.
          text: (await read("text/plain")).replaceAll("\r\n", "\n"),
          html: await read("text/html"),
        };
      });
    await page.goto("/");
    await openPage(page, "transcribe");
    const editor = page.getByLabel("Transcript editor");
    const copy = page.getByRole("button", { name: "Copy", exact: true });

    await editor.fill("# Notes\n\n- Ship **Friday**\n- Call Ana");
    await copy.click();
    await expect(page.getByText("Transcript copied.")).toBeVisible();
    let clipboard = await copied();
    expect(clipboard.text).toBe("# Notes\n\n- Ship **Friday**\n- Call Ana");
    expect(clipboard.html).toContain(
      "<h1>Notes</h1><ul><li>Ship <strong>Friday</strong></li><li>Call Ana</li></ul>",
    );

    await editor.fill("Good morning.\n\nShall we start?");
    await page.getByRole("button", { name: "Segments", exact: true }).click();
    const speaker = page.getByLabel("Speaker of segment 1", { exact: true });
    await speaker.fill("Ana");
    await speaker.press("Enter");
    await copy.click();
    // The read can land in the middle of the write; it is simply retried.
    await expect
      .poll(() =>
        copied().then(
          (content) => content.text,
          () => "",
        ),
      )
      .toBe("Ana: Good morning.\n\nShall we start?");
    clipboard = await copied();
    expect(clipboard.html).toContain(
      "<p><strong>Ana:</strong> Good morning.</p><p>Shall we start?</p>",
    );
  });

  test("the segment editor is in French when the interface is", async ({
    browser,
  }) => {
    const context = await browser.newContext({ locale: "fr-FR" });
    const page = await context.newPage();
    await installMockTauri(page, [meeting]);
    await page.goto("/");
    await openPage(page, "library");
    await page.getByRole("button", { name: /^Écouter/ }).waitFor();
    await page.getByRole("button", { name: /^Ouvrir l'éditeur/ }).click();
    await page.getByRole("button", { name: "Segments", exact: true }).click();
    await expect(
      page.getByRole("list", { name: "Segments de la transcription" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Fusionner", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Écouter à partir de 0:00" }),
    ).toHaveCount(3);
    await expect(
      page.getByRole("button", { name: "Enregistrer dans la bibliothèque" }),
    ).toBeVisible();
    await context.close();
  });
});

test.describe("a second recording in the Studio", () => {
  const editor = (page: Page) => page.getByLabel("Transcript editor");
  const bar = (page: Page) => page.locator(".studio-recording-dock");
  const save = (page: Page) =>
    page.getByRole("button", { name: "Save to library" });

  /** Records one sentence. */
  async function record(page: Page) {
    const sent = (await nativeCalls(page, "capture_append")).length;
    await page.getByRole("button", { name: "Record to add text" }).click();
    await expect
      .poll(async () => (await nativeCalls(page, "capture_append")).length, {
        timeout: 15_000,
      })
      .toBeGreaterThan(sent + 6);
    await page.getByRole("button", { name: "Stop recording" }).click();
    await expect(bar(page)).toContainText("Your words are ready");
  }

  test("is added to the open text, which can be saved as one of its own", async ({
    page,
  }) => {
    await installMockTauri(page, [meeting]);
    await page.goto("/");
    await openPage(page, "transcribe");
    // It is there from the start, and says by its state what it can do.
    await expect(save(page)).toBeDisabled();
    await record(page);
    await expect(bar(page)).not.toContainText("Added to the open text.");
    const first = await editor(page).inputValue();
    await record(page);
    await expect(bar(page)).toContainText("Added to the open text.");
    const both = await editor(page).inputValue();
    expect(both.startsWith(`${first}\n\nPart`)).toBe(true);

    await save(page).click();
    await expect(
      page.getByText("Saved to your library as a text of its own."),
    ).toBeVisible();
    expect(await nativeCalls(page, "update_local_capture")).toEqual([]);
    // The next time it is the same text, and no second one.
    await editor(page).fill(`${both}\n\nThe end.`);
    await save(page).click();
    await expect(page.getByText("Saved to your library.")).toBeVisible();
    expect(await nativeCalls(page, "add_local_transcripts")).toHaveLength(1);

    await page.getByRole("button", { name: "Segments", exact: true }).click();
    await expect(
      page.getByText("Speakers can only be detected in a text from one"),
    ).toBeVisible();

    await openPage(page, "library");
    const card = recordings(page, "The end.");
    await expect(card).toHaveCount(1);
    await expect(card).toContainText("Text from the editor");
    // The two recordings are there as they were, and the meeting.
    await expect(recordings(page)).toHaveCount(4);
  });

  test("can begin a new text instead, and undo brings the old one back", async ({
    page,
  }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await openPage(page, "transcribe");
    await editor(page).fill("Something typed before.");
    await record(page);
    const both = await editor(page).inputValue();
    expect(both).toMatch(/^Something typed before\.\n\nPart 1\./);
    await openPage(page, "library");
    await page
      .getByRole("button", { name: "Start a new text with it" })
      .click();
    await expect(editor(page)).toHaveValue(/^Part 1\./);
    await expect(bar(page)).not.toContainText("Added to the open text.");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(editor(page)).toHaveValue(both);
  });
});
