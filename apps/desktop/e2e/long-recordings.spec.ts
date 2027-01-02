import { expect, test, type Page } from "@playwright/test";
import { recordings } from "./support/library";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
  releaseNative,
} from "./support/mockTauri";
import { openPage } from "./support/navigate";

const file = (id: string, name: string) => ({ id, name, sizeBytes: 5_000_000 });
const queue = (page: Page) =>
  page.getByRole("region", { name: "Files to transcribe" });
const rows = (page: Page) => queue(page).getByRole("listitem");
const editor = (page: Page) => page.getByLabel("Transcript editor");
const drop = (page: Page, names: string[], others = 0) =>
  emitNativeEvent(page, "audio-files-dropped", {
    files: names.map((name, index) => file(`dropped-${index}`, name)),
    others,
  });

test.describe("audio and video files", () => {
  test("a file that is picked opens in the editor when it is done", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await installMockTauri(page, [], {
      pickedFiles: [file("file-1", "meeting.mp4")],
      fileSeconds: 240,
    });
    await page.goto("/");
    await openPage(page, "transcribe");
    await queue(page).getByRole("button", { name: "Choose files" }).click();

    await expect(rows(page)).toContainText("4:00 · saved in the library");
    const asked = await nativeCalls(page, "audio_file_transcribe");
    expect(asked).toHaveLength(1);
    expect(asked[0]!.args).toMatchObject({
      id: "file-1",
      wishes: { language: "auto" },
    });
    await expect(editor(page)).toHaveValue(
      /^Part 1\.\n\nPart 2\.[\s\S]*Part 80\.$/,
    );
    await page.getByRole("button", { name: "Segments", exact: true }).click();
    const items = page
      .getByRole("list", { name: "Transcript segments" })
      .getByRole("listitem");
    await expect(items).toHaveCount(80);
    await expect(
      items.last().getByRole("button", { name: "Play from 3:57" }),
    ).toBeVisible();

    await openPage(page, "library");
    await page.getByRole("button", { name: "Show all", exact: true }).click();
    await expect(page.getByText(/Part 79\. Part 80\./)).toBeVisible();
    await expect(
      recordings(page).getByRole("heading", { name: "meeting", exact: true }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("several files are dropped anywhere, and done one after the other", async ({
    page,
  }) => {
    await installMockTauri(page, [], { hold: ["audio_file_transcribe"] });
    await page.goto("/");
    await emitNativeEvent(page, "audio-files-over", true);
    await expect(page.getByText("Drop to transcribe")).toBeVisible();
    await emitNativeEvent(page, "audio-files-over", false);
    await expect(page.getByText("Drop to transcribe")).toBeHidden();

    await drop(page, ["one.mp3", "broken.avi", "three.wav"]);
    // The list opens by itself.
    await expect(rows(page)).toHaveCount(3);
    await expect(rows(page).nth(0)).toContainText("0:03 of 0:09");
    await expect(rows(page).nth(0)).toContainText("Part 1.");
    await expect(rows(page).nth(1)).toContainText("waiting");
    expect(await nativeCalls(page, "audio_file_transcribe")).toHaveLength(1);

    await releaseNative(page, "audio_file_transcribe");
    await expect(rows(page).nth(1)).toContainText("This file cannot be read.");
    await expect(rows(page).nth(2)).toContainText("0:03 of 0:09");
    await releaseNative(page, "audio_file_transcribe");
    await expect(queue(page).getByRole("status")).toHaveText("3 of 3 finished");

    // Of several, none opens by itself.
    await expect(editor(page)).toHaveValue("");
    await page
      .getByRole("button", { name: "Open the text of one.mp3" })
      .click();
    await expect(editor(page)).toHaveValue(/^Part 1\.[\s\S]*Part 3\.$/);

    await page.getByRole("button", { name: "Try broken.avi again" }).click();
    await expect(rows(page).nth(1)).toContainText("This file cannot be read.");
    await page.getByRole("button", { name: "Clear finished" }).click();
    await expect(rows(page)).toHaveCount(0);
  });

  test("a dictation goes on beside a file", async ({ page }) => {
    await installMockTauri(page, [], { hold: ["audio_file_transcribe"] });
    await page.goto("/");
    await drop(page, ["lecture.mp3"]);
    await expect(rows(page)).toContainText("0:03 of 0:09");

    await page.getByRole("button", { name: "Record to add text" }).click();
    const dock = page.locator(".studio-recording-dock");
    await expect(dock).toContainText("Listening…");
    // The file is done while the recording runs: it does not take its place.
    await releaseNative(page, "audio_file_transcribe");
    await expect(rows(page)).toContainText("saved in the library");
    await expect(dock).toContainText("Listening…");
    await expect(editor(page)).toHaveValue("");
    await page.getByRole("button", { name: "Stop recording" }).click();
    expect(await nativeCalls(page, "capture_begin")).toHaveLength(1);
    expect(await nativeCalls(page, "capture_cancel")).toEqual([]);
  });

  test("a file that is taken off the list is stopped, and leaves nothing", async ({
    page,
  }) => {
    await installMockTauri(page, [], { hold: ["audio_file_transcribe"] });
    await page.goto("/");
    await drop(page, ["lecture.mp3", "next.mp3"]);
    await page
      .getByRole("button", { name: "Stop transcribing lecture.mp3" })
      .click();
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page)).toContainText("next.mp3");
    await expect(rows(page)).toContainText("0:03 of 0:09");
    expect((await nativeCalls(page, "audio_file_cancel"))[0]!.args).toEqual({
      id: "dropped-0",
    });
    await releaseNative(page, "audio_file_transcribe");
    await expect(rows(page)).toContainText("saved in the library");
    await openPage(page, "library");
    await expect(
      recordings(page).getByRole("heading", { name: "next", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("lecture", { exact: true })).toBeHidden();
  });

  test("the list goes on while another page is open", async ({ page }) => {
    await installMockTauri(page, [], { hold: ["audio_file_transcribe"] });
    await page.goto("/");
    await drop(page, ["first.wav"]);
    await expect(rows(page)).toContainText("0:03 of 0:09");
    await openPage(page, "home");
    await releaseNative(page, "audio_file_transcribe");
    await openPage(page, "transcribe");
    await expect(rows(page)).toContainText("saved in the library");
    await expect(editor(page)).toHaveValue(/^Part 1\./);
  });

  test("other files are refused in words", async ({ page }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await openPage(page, "transcribe");
    await drop(page, [], 1);
    await expect(
      page.getByText("Only audio and video files can be transcribed."),
    ).toBeVisible();
    await expect(rows(page)).toHaveCount(0);
  });
});
