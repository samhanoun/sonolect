import { fileURLToPath } from "node:url";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { installMockTauri } from "./support/mockTauri";
import { installMockVoiceCapture } from "./support/mockVoice";
import {
  everywhere,
  openPage,
  openSettings,
  pageButton,
  type PageId,
} from "./support/navigate";

/** What each page is called, in the navigation and above it. */
const TITLES: Record<PageId, string> = {
  home: "Home",
  transcribe: "Transcribe",
  meeting: "Calls",
  speech: "Read aloud",
  library: "Library",
  notes: "Notes",
  insights: "Insights",
  dictionary: "Dictionary",
  snippets: "Snippets",
  transforms: "Transforms",
  models: "Models & voices",
  settings: "Settings",
};

test.describe("Sonolect studio", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("every sidebar page opens without errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await everywhere(page, async (where) => {
      const view = where.split("/")[0] as PageId;
      const name = TITLES[view];
      await expect(pageButton(page, view)).toHaveAccessibleName(name);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
    });
    expect(errors).toEqual([]);
  });

  test("quick navigation opens with Ctrl+K and jumps to a page", async ({
    page,
  }) => {
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.keyboard.press("Control+k");
    const finder = page.getByLabel("Find a page");
    await expect(finder).toBeVisible();
    await finder.fill("library");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Library");
  });

  test("processing mode switches between local and cloud", async ({ page }) => {
    const mode = page.getByLabel("Processing mode");
    await expect(mode).toHaveValue("local");
    await mode.selectOption("cloud");
    const chosen = page.locator(".studio-mode-control");
    await expect(chosen).toHaveAttribute("title", /your selected provider/);
    await expect(chosen.locator("svg.lucide-cloud")).toBeVisible();
    await mode.selectOption("local");
    await expect(chosen).toHaveAttribute("title", /stay on this device/);
    await expect(chosen.locator("svg.lucide-shield-check")).toBeVisible();
  });

  test("transcript editor supports typing, cleanup, undo and redo", async ({
    page,
  }) => {
    await openPage(page, "transcribe");
    const editor = page.getByLabel("Transcript editor");
    await editor.fill("hello  world   from sonolect");
    await expect(page.getByText("4 words")).toBeVisible();
    await page.getByRole("button", { name: "Clean up locally" }).click();
    await expect(editor).toHaveValue("Hello world from sonolect.");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(editor).toHaveValue("hello  world   from sonolect");
    await page.getByRole("button", { name: "Redo" }).click();
    await expect(editor).toHaveValue("Hello world from sonolect.");

    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export transcript" }).click();
    expect((await download).suggestedFilename()).toBe(
      "sonolect-transcript.txt",
    );
  });

  test("the text stays in view beside its tools, under how it is heard", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openPage(page, "transcribe");
    const editor = page.getByLabel("Transcript editor");
    const top = async () => (await editor.boundingBox())!.y;
    const heard = page.getByRole("region", { name: "Recognition" });
    const box = (await heard.boundingBox())!;
    expect(box.y + box.height).toBeLessThan(await top());
    // The tools are longer than the window. The text is not taken away.
    await page
      .locator(".studio-main")
      .evaluate((main) => main.scrollTo(0, main.scrollHeight));
    await expect(heard).not.toBeInViewport();
    await expect(editor).toBeInViewport({ ratio: 1 });
  });

  test("undo in another field stays in that field", async ({ page }) => {
    await openPage(page, "transcribe");
    const editor = page.getByLabel("Transcript editor");
    await editor.fill("hello  world");
    await page.getByRole("button", { name: "Clean up locally" }).click();
    await expect(editor).toHaveValue("Hello world.");

    // The browser's own undo runs in the dictionary field, and the
    // transcript is left as it was.
    await openPage(page, "dictionary");
    const spoken = page.getByLabel("Word or name");
    await spoken.pressSequentially("sono");
    await spoken.press("ControlOrMeta+z");
    await expect(spoken).toHaveValue("");
    await openPage(page, "transcribe");
    await expect(editor).toHaveValue("Hello world.");

    // In the transcript editor the shortcut undoes the transcript.
    await editor.press("ControlOrMeta+z");
    await expect(editor).toHaveValue("hello  world");
    await editor.press("ControlOrMeta+Shift+z");
    await expect(editor).toHaveValue("Hello world.");
  });

  test("undo from a list or a checkbox undoes the transcript", async ({
    page,
  }) => {
    await openPage(page, "transcribe");
    const editor = page.getByLabel("Transcript editor");
    await editor.fill("hello  world");
    await page.getByRole("button", { name: "Clean up locally" }).click();
    await expect(editor).toHaveValue("Hello world.");

    // Neither has an undo of its own: the transcript's runs.
    const format = page.getByLabel("Export format");
    await format.focus();
    await format.press("ControlOrMeta+z");
    await expect(editor).toHaveValue("hello  world");

    await page.getByRole("button", { name: "Segments", exact: true }).click();
    const tick = page.getByRole("checkbox", { name: "Select segment 1" });
    await tick.check();
    await tick.press("ControlOrMeta+Shift+z");
    await page.getByRole("button", { name: "Text", exact: true }).click();
    await expect(editor).toHaveValue("Hello world.");
  });

  test("transcripts export as subtitles with timed cues", async ({ page }) => {
    await openPage(page, "transcribe");
    await page
      .getByLabel("Transcript editor")
      .fill("Hello there. This is a subtitle test.");
    await page.getByLabel("Export format").selectOption("srt");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export transcript" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("sonolect-transcript.srt");
    const { readFile } = await import("node:fs/promises");
    const content = await readFile((await file.path())!, "utf8");
    expect(content).toContain("1\n00:00:00,000 --> ");
    expect(content).toContain("This is a subtitle test.");
  });

  test("privacy settings keep a retention choice and delete all data", async ({
    page,
  }) => {
    await openSettings(page, "recordings");
    await page.getByLabel("Keep recordings").selectOption("30");
    await page.reload();
    await openSettings(page, "recordings");
    await expect(page.getByLabel("Keep recordings")).toHaveValue("30");

    page.once("dialog", (dialog) => void dialog.accept());
    const reloaded = page.waitForEvent("load");
    await page.getByRole("button", { name: "Delete all my data" }).click();
    await reloaded;
    const remaining = await page.evaluate(() =>
      Object.keys(localStorage).filter((key) => key.startsWith("sonolect.")),
    );
    expect(remaining).toEqual([]);
    await openSettings(page, "recordings");
    await expect(page.getByLabel("Keep recordings")).toHaveValue("0");
  });

  test("nothing is saved again between deleting all data and the restart", async ({
    page,
  }) => {
    await openSettings(page, "recordings.delete");
    // A slow computer: the frame after a scroll, and the choice of another
    // group, which is remembered, come only while the page ends.
    await page.evaluate(() => {
      const late: FrameRequestCallback[] = [];
      window.requestAnimationFrame = (frame) => late.push(frame);
      const other = document.querySelector<HTMLElement>(
        "[data-settings-group]:not([aria-current])",
      );
      if (!other) throw new Error("There is no other group to choose");
      window.addEventListener("pagehide", () => {
        late.forEach((frame) => frame(0));
        other.click();
      });
    });
    page.once("dialog", (dialog) => void dialog.accept());
    const reloaded = page.waitForEvent("load");
    await page.getByRole("button", { name: "Delete all my data" }).click();
    await reloaded;
    const remaining = await page.evaluate(() =>
      Object.keys(localStorage).filter((key) => key.startsWith("sonolect.")),
    );
    expect(remaining).toEqual([]);
  });

  test("dictionary entries are saved and applied by cleanup", async ({
    page,
  }) => {
    await openPage(page, "dictionary");
    await page.getByLabel("Word or name").fill("Sonolect");
    await page.getByLabel("Often heard as").fill("so no lecture");
    await page.getByRole("button", { name: "Add word" }).click();
    await expect(page.getByRole("main").getByText("Sonolect")).toBeVisible();

    await page.reload();
    await openPage(page, "dictionary");
    await expect(page.getByRole("main").getByText("Sonolect")).toBeVisible();

    await openPage(page, "transcribe");
    await page.getByLabel("Transcript editor").fill("i love so no lecture");
    await page.getByRole("button", { name: "Clean up locally" }).click();
    await expect(page.getByLabel("Transcript editor")).toHaveValue(/Sonolect/);
  });

  test("a file of words is shown before it is taken in, and can be undone", async ({
    page,
  }) => {
    await openPage(page, "dictionary");
    await page.getByLabel("Word or name").fill("Grace");
    await page.getByRole("button", { name: "Add word" }).click();
    await page.getByLabel("Import", { exact: true }).setInputFiles({
      name: "words.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("Grace\nkube cuttle,kubectl\nLinus\na,b,c\n"),
    });
    const file = page.getByRole("region", { name: "words.csv" });
    await expect(file.getByRole("status")).toHaveText(
      "2 new · 1 already there · 1 line not understood",
    );
    await file.getByRole("button", { name: "Add 2 entries" }).click();
    await page.getByRole("button", { name: "Put kubectl first" }).click();

    await page.reload();
    await openPage(page, "dictionary");
    await expect(
      page.getByRole("button", { name: "Put kubectl first" }),
    ).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "Select", exact: true }).click();
    await page.getByRole("checkbox", { name: "Select all 3" }).check();
    await page.getByRole("checkbox", { name: "Linus" }).uncheck();
    await page.getByRole("button", { name: "Delete 2" }).click();
    const main = page.getByRole("main");
    await expect(main.getByText("kubectl")).toBeHidden();
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(main.getByText("kubectl", { exact: true })).toBeVisible();

    const saved = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export" }).click();
    expect((await saved).suggestedFilename()).toBe("sonolect-dictionary.csv");
  });

  test("a snippet fills in the name", async ({ page }) => {
    await openPage(page, "snippets");
    await page.getByLabel("Your name").fill("Ada Lovelace");
    await page.getByLabel("When you say").fill("my signature");
    await page.getByLabel("Text to insert").fill("Yours, ");
    await page.getByRole("button", { name: "My first name" }).click();
    await expect(page.getByText("it reads: Yours, Ada")).toBeVisible();
    await page.getByRole("button", { name: "Add snippet" }).click();
    await openPage(page, "transcribe");
    const editor = page.getByLabel("Transcript editor");
    await editor.fill("see you soon. my signature");
    await page.getByRole("button", { name: "Clean up locally" }).click();
    await expect(editor).toHaveValue("See you soon. Yours, Ada");
  });

  test("snippets can be added", async ({ page }) => {
    await openPage(page, "snippets");
    await page.getByLabel("When you say").fill("my signature");
    await page.getByPlaceholder("Your reusable text").fill("Best regards");
    await page.getByRole("button", { name: "Add snippet" }).click();
    await expect(
      page.getByRole("main").getByText("Best regards"),
    ).toBeVisible();
  });

  test("a new transcript starts empty, and undo brings the last one back", async ({
    page,
  }) => {
    await openPage(page, "transcribe");
    const editor = page.getByLabel("Transcript editor");
    const startNew = page.getByRole("button", { name: "New", exact: true });
    await expect(startNew).toBeDisabled();
    await editor.fill("A letter.");
    await startNew.click();
    await expect(editor).toHaveValue("");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(editor).toHaveValue("A letter.");
  });

  test("the space after a dictation can be switched off", async ({ page }) => {
    await openSettings(page, "text.space");
    const space = page.getByRole("checkbox", {
      name: /Add a space after each dictation/,
    });
    await expect(space).toBeChecked();
    await space.uncheck();
    await page.reload();
    await openSettings(page, "text.space");
    await expect(space).not.toBeChecked();
  });

  test("the writing style is tried out as it changes, and kept", async ({
    page,
  }) => {
    await openSettings(page, "style");
    const card = page.getByRole("region", { name: "Writing style" });
    await card.getByLabel("What you say").fill("um, see you. Number 2.");
    const written = card.getByRole("status");
    await expect(written).toHaveText("See you. Number 2.");
    await card.getByRole("radio", { name: /Small letters/ }).check();
    await expect(written).toHaveText("see you. number 2");
    await card.getByText("Set each rule yourself").click();
    await card.getByLabel("Also leave out").fill("see you");
    await expect(written).toHaveText("number 2");

    await page.reload();
    await openSettings(page, "style");
    await expect(
      card.getByRole("radio", { name: /Small letters/ }),
    ).toBeChecked();
    await openPage(page, "transcribe");
    const editor = page.getByLabel("Transcript editor");
    await editor.fill("Um, hello there.");
    await page.getByRole("button", { name: "Clean up locally" }).click();
    await expect(editor).toHaveValue("hello there");
  });

  test("the spoken Enter is off until it is switched on", async ({ page }) => {
    await openPage(page, "snippets");
    const spokenEnter = page.getByRole("checkbox", { name: /Press enter/ });
    await expect(spokenEnter).not.toBeChecked();
    await spokenEnter.check();
    await page.reload();
    await openPage(page, "snippets");
    await expect(spokenEnter).toBeChecked();
  });

  test("text to speech explains what is missing in the window it is asked in", async ({
    page,
  }) => {
    await openPage(page, "speech");
    await page.getByRole("button", { name: "Paste text" }).click();
    const add = page.getByRole("button", { name: "Open for reading" });
    await expect(add).toBeDisabled();
    await page.getByLabel("Text to read").fill("Hello world");
    await add.click();
    const problem = page.getByRole("dialog").getByRole("alert");
    await expect(problem).toHaveText(/browser preview/i);
    await expect(problem).toBeInViewport();
    await expect(problem).not.toHaveText(/^Error:/);
    // The text is not lost.
    await expect(page.getByLabel("Text to read")).toHaveValue("Hello world");
  });

  test("models page lists both providers and task tabs", async ({ page }) => {
    await openPage(page, "models");
    for (const tab of [
      "Speech to text",
      "Text editing",
      "Text to speech",
      "Online services",
    ]) {
      await page
        .getByRole("main")
        .getByRole("button", { name: tab, exact: true })
        .click();
      await expect(
        page.getByRole("main").getByRole("button", { name: tab, exact: true }),
      ).toHaveClass(/active/);
    }
    for (const provider of ["OpenRouter", "OpenCode Zen"])
      await expect(
        page.getByRole("heading", { name: provider }).first(),
      ).toBeVisible();
  });

  test("the editing model is chosen where the models for it are", async ({
    page,
  }) => {
    await openPage(page, "transcribe");
    await page
      .getByRole("button", {
        name: /^Choose editing model/,
        includeHidden: true,
      })
      .evaluate((button: HTMLButtonElement) => button.click());
    const main = page.getByRole("main");
    const tab = main.getByRole("button", { name: "Text editing", exact: true });
    await expect(tab).toHaveAttribute("aria-current", "true");
    // What runs on this computer comes from the settings, and leads there.
    await main.getByRole("button", { name: /^More settings:/ }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Settings" }),
    ).toBeVisible();
  });
});

/** Requests that leave the dev server, from the page and its workers. */
function outsideRequests(context: BrowserContext, baseURL: string | undefined) {
  const origin = new URL(baseURL!).origin;
  const seen: string[] = [];
  context.on("request", (request) => {
    const url = request.url();
    if (url.startsWith("data:") || url.startsWith("blob:")) return;
    if (new URL(url).origin !== origin) seen.push(url);
  });
  return seen;
}

/** Whether the page asked for the microphone or started a recorder (see mockVoice). */
function microphoneUse(page: Page) {
  return page.evaluate(() => {
    const win = window as typeof window & {
      __sonolectE2eMediaConstraints?: MediaStreamConstraints;
      __sonolectE2eRecorderStarted?: boolean;
    };
    return {
      asked: win.__sonolectE2eMediaConstraints !== undefined,
      recorded: win.__sonolectE2eRecorderStarted === true,
    };
  });
}

const PREVIEW_NOTICE =
  /^Browser preview\. You can type, edit and export text here\./;

test.describe("Sonolect dictation in the browser preview", () => {
  test("says it cannot transcribe before the microphone opens", async ({
    page,
    context,
    baseURL,
  }) => {
    const outside = outsideRequests(context, baseURL);
    await installMockVoiceCapture(page);
    await page.goto("/");
    const dock = page.locator(".studio-recording-dock");

    await page.getByRole("button", { name: /Start dictating/ }).click();
    await expect(dock).toContainText("Recording needs attention");
    await expect(dock).toContainText(
      "The browser preview cannot transcribe speech. Use the Sonolect desktop app to record and transcribe. Nothing was recorded or sent.",
    );
    await expect(
      page.getByRole("button", { name: /Stop recording/ }),
    ).toHaveCount(0);
    await expect(page.getByText(PREVIEW_NOTICE)).toBeVisible();

    // Cloud enabled, but this build has no Sonolect API: the keys refuse too.
    await dock.getByRole("button", { name: "Dismiss" }).click();
    await expect(dock).toHaveCount(0);
    await page.getByLabel("Processing mode").selectOption("cloud");
    await expect(page.getByText(PREVIEW_NOTICE)).toBeVisible();
    await page.keyboard.press("Control+Shift+M");
    await expect(dock).toContainText(
      "The browser preview cannot transcribe speech.",
    );
    await dock.getByRole("button", { name: "Dismiss" }).click();
    await expect(dock).toHaveCount(0);
    await page.keyboard.press("Control+Shift+Space");
    await expect(dock).toContainText(
      "The browser preview cannot transcribe speech.",
    );

    expect(await microphoneUse(page)).toEqual({
      asked: false,
      recorded: false,
    });
    expect(outside).toEqual([]);
  });

  test("refuses an audio file before reading it", async ({
    page,
    context,
    baseURL,
  }) => {
    const outside = outsideRequests(context, baseURL);
    await page.addInitScript(() => {
      // Counts every read of a file the page was given.
      const win = window as typeof window & { __sonolectE2eFileReads?: number };
      win.__sonolectE2eFileReads = 0;
      const watch = (
        prototype: object,
        methods: string[],
        isFile: (target: unknown) => boolean,
      ) => {
        const methodsOf = prototype as Record<
          string,
          (...args: unknown[]) => unknown
        >;
        for (const method of methods) {
          const original = methodsOf[method];
          if (typeof original !== "function") continue;
          methodsOf[method] = function (this: unknown, ...args: unknown[]) {
            if (isFile(this) || args.some(isFile))
              win.__sonolectE2eFileReads! += 1;
            return original.apply(this, args);
          };
        }
      };
      const isFile = (target: unknown) => target instanceof File;
      watch(
        Blob.prototype,
        ["arrayBuffer", "bytes", "stream", "text", "slice"],
        isFile,
      );
      watch(
        FileReader.prototype,
        [
          "readAsArrayBuffer",
          "readAsBinaryString",
          "readAsDataURL",
          "readAsText",
        ],
        isFile,
      );
    });
    await page.goto("/");
    await openPage(page, "transcribe");
    await expect(page.getByText(PREVIEW_NOTICE)).toBeVisible();

    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Import audio" }).click();
    await (
      await chooser
    ).setFiles(fileURLToPath(new URL("./fixtures/tone.wav", import.meta.url)));
    await expect(
      page.getByRole("status").filter({
        hasText:
          "The browser preview cannot transcribe audio files. Open this file in the Sonolect desktop app. Nothing was sent.",
      }),
    ).toBeVisible();
    await expect(page.getByLabel("Transcript editor")).toHaveValue("");
    expect(
      await page.evaluate(
        () =>
          (window as typeof window & { __sonolectE2eFileReads?: number })
            .__sonolectE2eFileReads,
      ),
    ).toBe(0);
    expect(outside).toEqual([]);
  });

  test("leaves the microphone test free after it refuses", async ({ page }) => {
    await page.goto("/");
    const dock = page.locator(".studio-recording-dock");
    await page.getByRole("button", { name: /Start dictating/ }).click();
    await expect(dock).toContainText(
      "The browser preview cannot transcribe speech.",
    );

    // The refusal stays on the dock, and the test still checks a microphone.
    await openSettings(page, "microphone");
    const card = page.locator("section", {
      has: page.getByRole("heading", { name: "Microphone", exact: true }),
    });
    await expect(
      card.getByRole("button", { name: "Test microphone" }),
    ).toBeEnabled();
    await card.getByRole("button", { name: "Test microphone" }).click();
    await expect(card.getByText("Nothing is recorded.")).toBeVisible();
    const meter = card.getByRole("meter", { name: "Microphone level" });
    // Chromium's synthetic microphone beeps: the meter has to move.
    await expect
      .poll(async () => Number(await meter.getAttribute("aria-valuenow")), {
        timeout: 10_000,
        intervals: [50],
      })
      .toBeGreaterThan(5);
    await card.getByRole("button", { name: "Stop test" }).click();
    await expect(dock).toContainText(
      "The browser preview cannot transcribe speech.",
    );
  });
});

test.describe("Sonolect dictation in the browser preview, in French", () => {
  test.use({ locale: "fr-FR" });

  test("says so in French before the microphone opens", async ({
    page,
    context,
    baseURL,
  }) => {
    const outside = outsideRequests(context, baseURL);
    await installMockVoiceCapture(page);
    await page.goto("/");
    const dock = page.locator(".studio-recording-dock");

    await page.getByRole("button", { name: /Commencer à dicter/ }).click();
    await expect(dock).toContainText(
      "L'enregistrement demande votre attention",
    );
    await expect(dock).toContainText(
      "L'aperçu dans le navigateur ne peut pas transcrire la parole. Utilisez l'application de bureau Sonolect pour enregistrer et transcrire. Rien n'a été enregistré ni envoyé.",
    );
    await expect(
      page.getByText(
        /^Aperçu dans le navigateur\. Vous pouvez saisir, modifier et exporter du texte ici\./,
      ),
    ).toBeVisible();

    expect(await microphoneUse(page)).toEqual({
      asked: false,
      recorded: false,
    });
    expect(outside).toEqual([]);
  });
});

test.describe("Sonolect dictation without microphone APIs", () => {
  test("explains that recording is unavailable instead of failing silently", async ({
    page,
  }) => {
    // In the app: the browser preview refuses before it looks for a microphone.
    await installMockTauri(page, []);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: undefined,
      });
    });
    await page.goto("/");
    await page.getByRole("button", { name: /Start dictating/ }).click();
    const dock = page.locator(".studio-recording-dock");
    await expect(dock).toContainText("Recording needs attention");
    await expect(dock).toContainText(
      "Microphone capture is not available in this environment.",
    );
  });
});
