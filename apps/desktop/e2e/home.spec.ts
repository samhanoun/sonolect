import { expect, test, type Page } from "@playwright/test";
import {
  installMockTauri,
  nativeCalls,
  type MockCapture,
} from "./support/mockTauri";
import { groupIsOpen, openPage, openSettings } from "./support/navigate";

const DAY = 86_400_000;
const saved = (
  id: string,
  age: number,
  change: Partial<MockCapture> = {},
): MockCapture => ({
  id,
  createdAtMs: Date.now() - age,
  durationMs: 60_000,
  transcript: `The words of ${id}.`,
  error: null,
  language: "en",
  kind: "dictation",
  ...change,
});

async function open(
  page: Page,
  recordings: MockCapture[] = [],
  options: Parameters<typeof installMockTauri>[2] = {},
  settings: Record<string, string> = {},
  before: () => Promise<void> = async () => {},
) {
  await installMockTauri(page, recordings, options);
  await page.addInitScript((settings) => {
    Object.defineProperty(navigator, "platform", { get: () => "Win32" });
    for (const [name, value] of Object.entries({
      firstRun: "done",
      ...settings,
    }))
      localStorage.setItem(`sonolect.${name}`, value);
  }, settings);
  await before();
  await page.goto("/");
  await expect(path(page)).toBeVisible();
}

/** The way of a dictation, and one of its stages. */
const path = (page: Page) =>
  page.getByRole("list", { name: "Dictation, step by step" });
const stage = (page: Page, id: string) =>
  path(page).locator(`[data-stage="${id}"]`);
const menu = (page: Page) => path(page).locator(".studio-path-menu");
const keptSettings = (page: Page) =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("sonolect.dictation.v1") ?? "{}"),
  );

test.describe("The way of a dictation", () => {
  test("says what each stage does, and changes it right there", async ({
    page,
  }) => {
    await open(page, [], { models: ["base-q8_0", "small-q8_0"] });
    await expect(path(page).getByRole("listitem")).toHaveCount(5);
    await expect(stage(page, "microphone")).toContainText("System default");
    await expect(stage(page, "paste")).toContainText("Where you started");

    // How it is written, and how much an AI may change.
    await stage(page, "writing").getByRole("button").click();
    await menu(page).getByLabel("Small letters").check();
    await menu(page).getByLabel("Medium").check();
    await expect(
      stage(page, "writing").getByRole("button").first(),
    ).toContainText("Small letters");
    expect(await keptSettings(page)).toMatchObject({ cleanupLevel: "medium" });
    // There is no text model yet: nobody is there who could do it.
    await expect(stage(page, "writing")).toContainText(
      "AI clean-up: cannot work yet",
    );
    await expect(menu(page).getByRole("status")).toContainText(
      "This needs a text model, and none is chosen yet.",
    );

    // Another stage takes its place. Nothing is pasted by itself any more.
    await stage(page, "paste").getByRole("button").first().click();
    await expect(menu(page)).toHaveCount(1);
    await menu(page).getByRole("checkbox").click();
    await expect(stage(page, "paste")).toContainText("Only copied");
    expect(await keptSettings(page)).toMatchObject({ autoPaste: false });

    // The settings say the same.
    await openSettings(page, "paste");
    await expect(
      page.getByRole("checkbox", { name: /^Paste/ }).first(),
    ).not.toBeChecked();
  });

  test("another way of writing keeps the words the user wants left out", async ({
    page,
  }) => {
    await open(
      page,
      [],
      {},
      {
        "dictation.v1": JSON.stringify({
          rules: { moreFillers: "basically, en gros" },
        }),
      },
    );
    await stage(page, "writing").getByRole("button").first().click();
    await menu(page).getByLabel("Small letters").check();
    expect(await keptSettings(page)).toMatchObject({
      rules: { capitals: false, moreFillers: "basically, en gros" },
    });
  });

  test("takes another speech model, and another language", async ({ page }) => {
    await open(
      page,
      [],
      { models: ["base-q8_0", "small-q8_0"] },
      { "dictation.v1": JSON.stringify({ languages: ["en", "fr"] }) },
    );
    const model = stage(page, "model");
    await model.getByRole("button").click();
    const here = menu(page).getByRole("group", {
      name: "Speech models on this computer",
    });
    await expect(here.getByRole("button", { pressed: true })).toHaveCount(1);
    const other = here.getByRole("button", { pressed: false }).first();
    const name = (await other.textContent())!;
    await other.click();
    await expect(
      here.getByRole("button", { name, pressed: true }),
    ).toBeVisible();
    await expect(model.getByRole("button").first()).toContainText(name);

    const language = stage(page, "language");
    await expect(language).toContainText("English, French");
    await language.getByRole("button").first().click();
    await menu(page).getByLabel("French").check();
    await expect(language.getByRole("button").first()).toContainText("French");
    expect(
      await page.evaluate(() => localStorage.getItem("sonolect.sttLanguage")),
    ).toBe("fr");
  });

  test("keeps the language that was in use, for the way back", async ({
    page,
  }) => {
    await open(page, [], {}, { sttLanguage: "fr" });
    const language = stage(page, "language");
    await language.getByRole("button").first().click();
    await menu(page).getByLabel("Detected").check();
    await menu(page).getByLabel("French").check();
    await expect(language.getByRole("button").first()).toContainText("French");
  });

  test("says what is missing for a dictation", async ({ page }) => {
    await open(page, [], { models: [] });
    const model = stage(page, "model");
    await expect(model).toContainText("None yet");
    await expect(model).not.toContainText("On this computer");
    await model.getByRole("button").first().click();
    await expect(menu(page)).toContainText("Install a model once");
    await menu(page).getByRole("button", { name: "Models & voices" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Models & voices",
    );
  });

  test("offers only speech models that hear the user", async ({ page }) => {
    await open(
      page,
      [],
      { models: ["base-q8_0", "small-q8_0", "parakeet-tdt-0.6b-v3-q4_k"] },
      { sttLanguage: "ja" },
    );
    await stage(page, "model").getByRole("button").first().click();
    const models = menu(page)
      .getByRole("group", { name: "Speech models on this computer" })
      .getByRole("button");
    await expect(models).toHaveCount(2);
    await expect(models.filter({ hasText: "Fast and accurate" })).toHaveCount(
      0,
    );
  });

  test("says who hears it with a speech service", async ({ page }) => {
    await open(
      page,
      [],
      { models: ["base-q8_0", "small-q8_0"] },
      {
        "providers.v1": JSON.stringify({
          stt: { provider: "groq", model: "whisper-large-v3-turbo" },
        }),
      },
    );
    await page.getByLabel("Processing mode").selectOption("cloud");
    const model = stage(page, "model");
    await expect(model).toContainText("Groq");
    await expect(model).toContainText("Online");
    await expect(page.locator(".studio-signal-meta")).not.toContainText(
      "on device",
    );
    // A model on this computer would change nothing here.
    await model.getByRole("button").first().click();
    await expect(menu(page)).toContainText(
      "Groq hears your dictations, with the model whisper-large-v3-turbo.",
    );
    await expect(menu(page).getByRole("button", { pressed: true })).toHaveCount(
      0,
    );
  });

  test("names the microphone that will be heard", async ({ page }) => {
    const order = [
      { deviceId: "headset", label: "Headset" },
      { deviceId: "webcam", label: "Webcam" },
    ];
    await open(page, [], {}, { micOrder: JSON.stringify(order) }, () =>
      page.addInitScript((order) => {
        const here = new Set(order.map(({ deviceId }) => deviceId));
        navigator.mediaDevices.enumerateDevices = async () =>
          order
            .filter(({ deviceId }) => here.has(deviceId))
            .map(
              (one) => ({ ...one, kind: "audioinput", groupId: "" }) as never,
            );
        Object.assign(window, {
          unplug: (deviceId: string) => {
            here.delete(deviceId);
            navigator.mediaDevices.dispatchEvent(new Event("devicechange"));
          },
        });
      }, order),
    );
    const unplug = (deviceId: string) =>
      page.evaluate(
        (deviceId) =>
          (window as unknown as { unplug: (deviceId: string) => void }).unplug(
            deviceId,
          ),
        deviceId,
      );
    const microphone = stage(page, "microphone");
    await expect(microphone).toContainText("Headset");
    await unplug("headset");
    await expect(microphone).toContainText("Webcam");
    await expect(microphone).toContainText("Headset is not connected");
  });

  test("names the system's microphone where it comes before others", async ({
    page,
  }) => {
    const order = [
      { deviceId: "", label: "" },
      { deviceId: "webcam", label: "Webcam" },
    ];
    await open(page, [], {}, { micOrder: JSON.stringify(order) }, () =>
      page.addInitScript(() => {
        navigator.mediaDevices.enumerateDevices = async () => {
          Object.assign(window, { looked: true });
          return [
            {
              deviceId: "webcam",
              label: "Webcam",
              kind: "audioinput",
              groupId: "",
            } as never,
          ];
        };
      }),
    );
    await page.waitForFunction(() => "looked" in window);
    const microphone = stage(page, "microphone");
    await expect(microphone).toContainText("System default");
    await expect(microphone).not.toContainText("Webcam");
  });

  for (const [model, translateTo, says] of [
    ["small-q8_0", "en", "translation: English"],
    ["large-v3-turbo-q5_0", "en", "translation: cannot work yet"],
    // Another language is for a text model, and there is none.
    ["small-q8_0", "fr", "translation: cannot work yet"],
  ] as const)
    test(`says of ${model} into ${translateTo}: ${says}`, async ({ page }) => {
      await open(
        page,
        [],
        { models: [model] },
        {
          "dictation.v1": JSON.stringify({
            translateTo,
            translateWith: "speech",
          }),
        },
      );
      await expect(stage(page, "language")).toContainText(says);
    });

  test("leads to the rest, and closes with Esc or a click elsewhere", async ({
    page,
  }) => {
    await open(page);
    const button = stage(page, "microphone").getByRole("button").first();
    await button.press("Enter");
    await expect(menu(page)).toBeVisible();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveCount(0);
    await expect(button).toBeFocused();

    await button.click();
    await page.getByRole("heading", { level: 2 }).first().click();
    await expect(menu(page)).toHaveCount(0);

    await stage(page, "writing").getByRole("button").click();
    await menu(page)
      .getByRole("button", { name: "More settings: AI clean-up" })
      .click();
    await groupIsOpen(page, "cleanup");
  });

  test("shows where a dictation is", async ({ page }) => {
    await open(page);
    await expect(path(page).locator("[data-state]")).toHaveCount(0);
    await page.getByRole("button", { name: /Start dictating/ }).click();
    const dock = page.locator(".studio-recording-dock");
    await expect(dock).toContainText("Listening…");
    await openPage(page, "home");
    await expect(stage(page, "microphone")).toHaveAttribute(
      "data-state",
      "working",
    );
    await expect
      .poll(async () => (await nativeCalls(page, "capture_append")).length)
      .toBeGreaterThan(3);
    // The same button ends it, and says so.
    await page.getByRole("button", { name: /Stop dictation/ }).click();
    await expect(dock).toContainText("Your words are ready");
    await openPage(page, "home");
    await expect(path(page).locator('[data-state="done"]')).toHaveCount(5);
  });
});

test.describe("The keys to begin with", () => {
  test("are those that work, and lead to their settings", async ({ page }) => {
    const saved = {
      toggle: "CommandOrControl+Shift+M",
      pushToTalk: "CommandOrControl+Shift+J",
    };
    await open(page, [], {}, { shortcuts: JSON.stringify(saved) }, () =>
      page.addInitScript((taken) => {
        const { __TAURI_INTERNALS__: native } = window as unknown as {
          __TAURI_INTERNALS__: {
            invoke: (command: string, ...rest: unknown[]) => Promise<unknown>;
          };
        };
        const { invoke } = native;
        native.invoke = async (command, ...rest) => {
          const sent = (rest[0] ?? {}) as { shortcuts?: string[] };
          if (
            command === "plugin:global-shortcut|register" &&
            sent.shortcuts?.includes(taken)
          )
            throw "HotKey already registered: HotKey";
          return invoke(command, ...rest);
        };
      }, saved.pushToTalk),
    );
    const title = page.locator(".studio-console-say h2");
    await expect(title).toContainText("Press");
    await expect(title).toContainText("M");
    await expect(title).not.toContainText("J");
    await page.getByRole("button", { name: "Change the keys" }).click();
    await groupIsOpen(page, "shortcuts");
  });
});

test.describe("The newest entries", () => {
  test("are in order of their days, and open in the library", async ({
    page,
  }) => {
    await open(page, [
      saved("old", 3 * DAY),
      saved("call", 2 * 60_000, { kind: "call", title: "Weekly planning" }),
      saved("now", 60_000),
      ...Array.from({ length: 60 }, (_, index) =>
        saved(`older-${index}`, (5 + index) * DAY),
      ),
    ]);
    const today = page.getByRole("region", { name: "Today" });
    await expect(today.getByRole("listitem")).toHaveText([
      /The words of now\./,
      /Weekly planning.*Call, 1 min/,
    ]);
    // Only the newest. The rest is one click away.
    await expect(page.locator(".studio-home-feed li")).toHaveCount(8);
    await page.getByRole("button", { name: /The words of older-4\./ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Library");
    const row = page.locator('[data-row="older-4"]');
    await expect(row).toBeFocused();
    await expect(row).toBeInViewport();
    // It is the one that the keys go on from.
    await expect(row).toHaveAttribute("tabindex", "0");
  });

  test("the failed ones are counted, and shown on their own", async ({
    page,
  }) => {
    await open(page, [
      saved("fine", 60_000),
      saved("lost", 2 * 60_000, {
        transcript: null,
        error: "The engine stopped.",
      }),
    ]);
    const figures = page.getByRole("complementary", { name: "Last 7 days" });
    await expect(figures).toContainText(/words dictated\s*4/);
    await figures.getByRole("button", { name: "Show what failed" }).click();
    await expect(page.locator("[data-row]")).toHaveCount(1);
    await expect(page.locator('[data-row="lost"]')).toBeVisible();
  });

  test("say that one with a name has no text", async ({ page }) => {
    await open(page, [
      saved("lost", 60_000, {
        kind: "call",
        title: "Weekly planning",
        transcript: null,
        error: "The engine stopped.",
      }),
    ]);
    await expect(page.locator(".studio-home-feed li")).toContainText(
      "Recording needs attention",
    );
  });

  test("lead to the library when there are none", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "View all" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Library");
  });
});
