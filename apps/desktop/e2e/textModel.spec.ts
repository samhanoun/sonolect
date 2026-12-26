import { expect, test, type Page } from "@playwright/test";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
  pressShortcut,
  type MockTextModel,
} from "./support/mockTauri";

const heard = "um so can you send me the the report on Monday, no, Tuesday";
/** What the writing rules make of it, without a text model. */
const ruled = "So can you send me the report on Monday, no, Tuesday. ";
const cleaned = "Can you send me the report on Tuesday?";

async function open(
  page: Page,
  settings: Record<string, unknown>,
  answer = cleaned,
  models: MockTextModel[] = [{ id: "qwen3:8b" }],
) {
  // The webview gives no samples: the browser records, and the short path
  // hears the text of these tests.
  await page.addInitScript(() => {
    const Real = window.AudioContext;
    window.AudioContext = class extends Real {
      constructor(options?: AudioContextOptions) {
        super(options);
        void super.suspend();
      }
      resume() {
        return new Promise<void>(() => {});
      }
    };
  });
  await installMockTauri(page, [], {
    transcribeAudio: heard,
    selection: "can you send me the the report on tuesday",
    textModels: models,
    textAnswer: answer,
  });
  await page.addInitScript(
    (saved) => localStorage.setItem("sonolect.dictation.v1", saved),
    JSON.stringify({
      cleanupLevel: "light",
      textModel: models[0]?.id ?? "",
      ...settings,
    }),
  );
  await page.goto("/");
}

const go = (page: Page, name: string) =>
  page
    .getByRole("navigation")
    .getByRole("button", { name, exact: true })
    .click();

/** Dictates into another app, and says what was pasted there. */
async function dictate(page: Page) {
  await emitNativeEvent(page, "sonolect://bubble/action", "toggle");
  await expect(page.locator(".studio-recording-dock")).toContainText(
    "Listening",
    { timeout: 10_000 },
  );
  await page.waitForTimeout(500);
  await emitNativeEvent(page, "sonolect://bubble/action", "finish");
  const pasted = async () =>
    (await nativeCalls(page, "insert_text_into_active_app")).map(
      ({ args }) => (args as { text: string }).text,
    );
  await expect.poll(async () => (await pasted()).length).toBe(1);
  return (await pasted())[0];
}

/** The texts the model was given. Loading it asks for one word, of nothing. */
const asked = async (page: Page) =>
  (await nativeCalls(page, "text_engine_run"))
    .map(({ args }) => (args as { request: { text: string } }).request.text)
    .filter(Boolean);

test.describe("Text model", () => {
  test("cleans up a dictation before it is pasted", async ({ page }) => {
    await open(page, {});
    expect(await dictate(page)).toBe(`${cleaned} `);
    expect(await asked(page)).toHaveLength(1);
  });

  test("pastes what was said when the model changed the meaning", async ({
    page,
  }) => {
    await open(page, {}, "Can you send me the report on Friday?");
    expect(await dictate(page)).toBe(ruled);
    expect(await asked(page)).toHaveLength(1);
  });

  test("asks no model when the clean-up is off", async ({ page }) => {
    await open(page, { cleanupLevel: "off" });
    expect(await dictate(page)).toBe(ruled);
    expect(await nativeCalls(page, "text_engine_run")).toEqual([]);
  });

  test("sends nothing to a model that runs online in Local only", async ({
    page,
  }) => {
    await open(page, {}, cleaned, [{ id: "kimi-k2.5:cloud", online: true }]);
    await go(page, "Settings");
    await expect(
      page.getByRole("region", { name: "Text model" }),
    ).toContainText("Local only is on, so nothing is sent");
  });

  test("rewrites a text, in a way the user described", async ({ page }) => {
    await open(page, {
      transforms: [
        {
          id: "customer",
          name: "Customer",
          prompt: "Turn it into a message for a customer.",
        },
      ],
    });
    await go(page, "Transforms");
    const card = page.getByRole("region", { name: "Rewrite a text" });
    await card.getByText("Customer", { exact: true }).click();
    await card
      .getByLabel("Your text")
      .fill("can you send me the the report on tuesday");
    await card.getByRole("button", { name: "Rewrite", exact: true }).click();
    await expect(card.locator("output")).toHaveText(cleaned);
    const [request] = await nativeCalls(page, "text_engine_run");
    expect(JSON.stringify(request?.args)).toContain(
      "Turn it into a message for a customer.",
    );
  });

  test("rewrites the selection in another app with a shortcut", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "platform", { get: () => "Win32" }),
    );
    await open(page, {});
    await go(page, "Transforms");
    const card = page.getByRole("region", { name: "Shortcuts", exact: true });
    await card.getByRole("button", { name: "Set a shortcut (Polish)" }).click();
    await expect(card.getByText("Press keys…")).toBeVisible();
    await page.keyboard.press("Control+Shift+M");
    await expect(card).toContainText(
      "That shortcut is already used for Toggle recording",
    );
    await page.keyboard.press("Control+Alt+F9");
    await expect(card.locator("kbd")).toHaveText("Ctrl+Alt+F9");

    await pressShortcut(page, "transform", "Pressed", false);
    await expect
      .poll(async () => {
        const calls = await nativeCalls(page, "insert_text_into_active_app");
        return calls.map(({ args }) => args);
      })
      .toMatchObject([
        { text: cleaned, pressEnter: false, options: { target: 7 } },
      ]);

    await card.getByRole("button", { name: /^Remove Ctrl\+Alt\+F9/ }).click();
    await expect(card.locator("kbd")).toHaveCount(0);
  });

  test("sums up a transcript and adds the summary to it", async ({ page }) => {
    await open(
      page,
      {},
      [
        "# Summary",
        "The harbour plan was discussed and the second drawing was chosen.",
        "# Decisions",
        "- Take the second drawing",
        "# Tasks",
        "- Ada sends the files on Monday",
      ].join("\n"),
    );
    await go(page, "Transcribe");
    const transcript = page.locator("textarea").first();
    await transcript.fill(
      "We talked about the harbour plan. We take the second drawing. Ada sends the files on Monday. It was a long talk.",
    );
    const panel = page.getByRole("region", { name: "Summary" });
    await panel.getByRole("button", { name: "Sum up", exact: true }).click();
    await expect(panel.getByText("Take the second drawing")).toBeVisible();
    await panel.getByRole("button", { name: "Add to the transcript" }).click();
    await expect(transcript).toHaveValue(/Ada sends the files on Monday/);
    await expect(transcript).toHaveValue(/^## /);
  });
});
