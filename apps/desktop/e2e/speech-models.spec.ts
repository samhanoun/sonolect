import { expect, test, type Page } from "@playwright/test";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
  releaseNative,
} from "./support/mockTauri";

const open = async (
  page: Page,
  options: Parameters<typeof installMockTauri>[2],
) => {
  await installMockTauri(page, [], options);
  await page.goto("/");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Settings" })
    .first()
    .click();
};
const row = (page: Page, name: string) =>
  page
    .getByRole("list", { name: "Model preset" })
    .getByRole("listitem")
    .filter({ hasText: name });
const press = (page: Page, model: string, name: string | RegExp) =>
  row(page, model).getByRole("button", { name }).click();
const presets = async (page: Page, command: string) =>
  (await nativeCalls(page, command)).map(({ args }) => args.preset);

test.describe("the speech models", () => {
  test("a download is paused, goes on where it was, and is taken", async ({
    page,
  }) => {
    await open(page, {
      models: ["base-q8_0"],
      hold: ["download_local_model"],
    });
    await expect(row(page, "Whisper Base")).toContainText("In use");
    const large = row(page, "Whisper Large v3 Turbo");
    await press(page, "Whisper Large", "Download (574 MB)");

    const bar = large.getByRole("progressbar");
    await expect(bar).toHaveAttribute("value", "40");
    await expect(large).toContainText("230 MB of 574 MB");
    // One at a time.
    await expect(
      row(page, "Whisper Small").getByRole("button", { name: /^Download/ }),
    ).toBeDisabled();

    // The same button goes on, so that the focus is where it was.
    await press(page, "Whisper Large", "Pause");
    await expect(large).toContainText("Paused: 230 MB of 574 MB");
    await expect(large.getByRole("button", { name: "Continue" })).toBeFocused();
    await expect(row(page, "Whisper Base")).toContainText("In use");
    // Also after the page was left.
    const nav = page.getByRole("navigation");
    await nav.getByRole("button", { name: "Transcribe" }).first().click();
    await nav.getByRole("button", { name: "Settings" }).first().click();
    await expect(large).toContainText("Paused: 230 MB of 574 MB");

    await press(page, "Whisper Large", "Continue");
    await expect(large.getByRole("button", { name: "Pause" })).toBeVisible();
    await releaseNative(page, "download_local_model");
    await expect(large).toContainText("In use");
    await expect(large.getByRole("progressbar")).toHaveCount(0);
    await expect(page.getByText(/^Model downloaded/)).toBeVisible();
    expect(await presets(page, "download_local_model")).toEqual([
      "large-v3-turbo-q5_0",
      "large-v3-turbo-q5_0",
    ]);
    expect(await presets(page, "discard_model_download")).toEqual([]);
  });

  test("a download says how fast it is, and that it waits", async ({
    page,
  }) => {
    const start = new Date("2026-03-02T09:00:00");
    await page.clock.install({ time: start });
    await open(page, {
      models: ["base-q8_0"],
      hold: ["download_local_model"],
    });
    // Time stands still from here: on a slow computer the seconds below would
    // be longer than a second, and the speed lower.
    await page.clock.pauseAt(start.getTime() + 3_600_000);
    const small = row(page, "Whisper Small");
    await press(page, "Whisper Small", /^Download/);
    await expect(small).toContainText("106 MB of 264 MB");
    const tell = (doneBytes: number) =>
      emitNativeEvent(page, "local-model-progress", {
        preset: "small-q8_0",
        doneBytes,
        totalBytes: 264_464_607,
      });
    // Long enough for the jump of the start to be out of the count.
    for (let second = 1; second <= 9; second++) {
      await page.clock.runFor(1000);
      await tell(105_785_842 + second * 1_500_000);
    }
    await expect(small).toContainText(
      "119 MB of 264 MB · 1.5 MB/s · about 2 min left",
    );
    await page.clock.runFor(6000);
    await expect(small).toContainText("119 MB of 264 MB · waiting for the");
    await tell(130_000_000);
    await expect(small).toContainText("130 MB of 264 MB");
    await expect(small).not.toContainText("waiting");
  });

  test("a download is given up, while it runs or later", async ({ page }) => {
    await open(page, {
      models: ["base-q8_0"],
      hold: ["download_local_model"],
    });
    const small = row(page, "Whisper Small");
    await press(page, "Whisper Small", /^Download/);
    await press(page, "Whisper Small", "Cancel");
    const start = small.getByRole("button", { name: "Download (264 MB)" });
    await expect(start).toBeVisible();
    await expect(start).toBeFocused();
    await expect(small.getByRole("progressbar")).toHaveCount(0);

    await start.click();
    await press(page, "Whisper Small", "Pause");
    await press(page, "Whisper Small", "Cancel");
    await expect(start).toBeVisible();
    expect(await presets(page, "discard_model_download")).toEqual([
      "small-q8_0",
      "small-q8_0",
    ]);
  });

  test("a model is chosen and removed, after a question", async ({ page }) => {
    await open(page, { models: ["base-q8_0", "small-q8_0"] });
    await press(page, "Whisper Small", /^Use this model/);
    await expect(row(page, "Whisper Small")).toContainText("In use");

    const questions: string[] = [];
    let answer = false;
    page.on("dialog", (dialog) => {
      questions.push(dialog.message());
      void (answer ? dialog.accept() : dialog.dismiss());
    });
    const remove = "Remove the model “Balanced”";
    await press(page, "Whisper Small", remove);
    expect(questions).toEqual([
      "Remove the model “Balanced” from this computer? This frees 264 MB. You can download it again at any time.",
    ]);
    expect(await presets(page, "remove_local_model")).toEqual([]);

    answer = true;
    await press(page, "Whisper Small", remove);
    await expect(
      page.getByText("The model “Balanced” was removed."),
    ).toBeVisible();
    await expect(
      row(page, "Whisper Small").getByRole("button", { name: /^Download/ }),
    ).toBeFocused();
    // The other one takes its place.
    await expect(row(page, "Whisper Base")).toContainText("In use");
  });

  test("a model of the user's own is chosen in a dialog", async ({ page }) => {
    await open(page, { models: ["base-q8_0"] });
    await page.getByText("Use an existing model").click();
    await page.getByRole("button", { name: "Choose a file" }).click();
    await expect(
      page.getByText("Local model in use: ggml-own.bin"),
    ).toBeVisible();
    await expect(row(page, "Whisper Base")).not.toContainText("In use");
    expect(
      (await nativeCalls(page, "choose_local_model")).map(({ args }) => args),
    ).toEqual([{ kind: "Speech model" }]);
    await press(page, "Whisper Base", /^Use this model/);
    await expect(row(page, "Whisper Base")).toContainText("In use");
  });

  test("the page says which model is in memory, and frees it", async ({
    page,
  }) => {
    const path = "/models/ggml-base-q8_0.bin";
    await open(page, {
      models: ["base-q8_0"],
      modelNow: { path, state: "onCard" },
    });
    const free = page.getByRole("button", { name: "Free the memory" });
    await expect(free).toBeVisible();
    await free.click();
    await expect(
      page.getByText("No speech model. The next dictation loads it."),
    ).toBeVisible();
    await expect(free).toHaveCount(0);

    // As the native side goes on.
    const tell = (state: string, file = path) =>
      emitNativeEvent(page, "speech-model-now", { path: file, state });
    await tell("loading");
    await expect(page.getByText(/ is being loaded\.$/)).toBeVisible();
    await tell("preparing");
    await expect(
      page.getByText(/^The graphics card is being prepared for/),
    ).toBeVisible();
    await expect(free).toHaveCount(0);
    await tell("onProcessor", "D:/models/ggml-own.bin");
    await expect(
      page.getByText("ggml-own.bin, on the processor"),
    ).toBeVisible();
    await expect(free).toBeVisible();
  });
});
