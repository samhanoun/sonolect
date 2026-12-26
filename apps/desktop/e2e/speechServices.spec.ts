import { expect, test, type Page } from "@playwright/test";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
  type MockCapture,
  type MockSpeechServices,
} from "./support/mockTauri";

const go = (page: Page, name: string) =>
  page
    .getByRole("navigation")
    .getByRole("button", { name, exact: true })
    .click();

async function open(
  page: Page,
  {
    services = {},
    cloud = true,
    preferences,
    captures = [],
  }: {
    services?: MockSpeechServices;
    cloud?: boolean;
    preferences?: object;
    captures?: MockCapture[];
  } = {},
) {
  await installMockTauri(page, captures, { speechServices: services });
  await page.addInitScript(
    (saved) => {
      if (saved) localStorage.setItem("sonolect.providers.v1", saved);
    },
    preferences && JSON.stringify(preferences),
  );
  await page.goto("/");
  if (cloud) await page.getByLabel("Processing mode").selectOption("cloud");
}

async function speechTab(page: Page) {
  await go(page, "Models & voices");
  await page
    .locator(".studio-tabs")
    .getByRole("button", { name: "Speech to text" })
    .click();
}

const provider = (page: Page) => page.getByLabel("Speech to text provider");
const model = (page: Page) =>
  page.getByRole("combobox", { name: "Speech to text model" });
const testButton = (page: Page) =>
  page.getByRole("button", { name: "Test", exact: true });

test.describe("Speech services", () => {
  test("a service is set up with a key, a model and a test", async ({
    page,
  }) => {
    await open(page);
    await speechTab(page);
    await provider(page).selectOption("groq");
    await expect(model(page)).toHaveValue("whisper-large-v3-turbo");
    await expect(page.getByText("sent to Groq")).toBeVisible();
    await expect(page.getByText("your local model takes over")).toBeVisible();
    // Nothing to test without a key.
    await expect(testButton(page)).toBeDisabled();

    const key = page.getByLabel("API key", { exact: true });
    await key.fill("test-key-1234");
    await key.press("Enter");
    await expect(page.getByText("Key saved", { exact: true })).toBeVisible();
    await expect(key).toBeHidden();
    expect(await nativeCalls(page, "test_speech_service")).toEqual([]);

    await testButton(page).click();
    await expect(page.getByText("The answer took 0.8 seconds.")).toBeVisible();
    const [asked] = await nativeCalls(page, "test_speech_service");
    expect(asked?.args).toEqual({
      provider: "groq",
      model: "whisper-large-v3-turbo",
    });
    // The key is with the system, and nowhere in the page.
    expect(
      await page.evaluate(() => JSON.stringify({ ...localStorage })),
    ).not.toContain("test-key-1234");
  });

  test("a model that is not in the list is typed", async ({ page }) => {
    await open(page, { services: { keys: ["openai"] } });
    await speechTab(page);
    await provider(page).selectOption("openai");
    await expect(model(page)).toHaveValue("gpt-transcribe");
    await model(page).selectOption({ label: "Another model…" });
    const name = page.getByLabel("Name of the model");
    await expect(name).toBeFocused();
    await expect(testButton(page)).toBeDisabled();
    await name.fill("whisper-1");
    await expect(testButton(page)).toBeEnabled();
    await go(page, "Transcribe");
    await expect(page.getByLabel("Name of the model")).toHaveValue("whisper-1");
  });

  test("a refused key is said, and a new key clears it", async ({ page }) => {
    await open(page, {
      services: {
        keys: ["deepgram"],
        testFails: "The provider rejected this API key or model permission.",
      },
      preferences: { stt: { provider: "deepgram", model: "nova-3" } },
    });
    await speechTab(page);
    await expect(page.getByText("not to train its models")).toBeVisible();
    await testButton(page).click();
    const refused = page.getByText("rejected this API key");
    await expect(refused).toBeVisible();
    await page.locator("summary", { hasText: "API key" }).click();
    await page.getByLabel("API key", { exact: true }).fill("another-key-5678");
    await page.getByRole("button", { name: "Save key" }).click();
    await expect(refused).toBeHidden();
  });

  test("with Local only on, a service is not used", async ({ page }) => {
    await open(page, {
      cloud: false,
      services: { keys: ["openai"] },
      preferences: { stt: { provider: "openai", model: "gpt-transcribe" } },
    });
    await speechTab(page);
    await expect(page.getByText("Local only is on, so nothing")).toBeVisible();
    await expect(testButton(page)).toBeDisabled();
  });

  test("a server on this computer works with Local only on", async ({
    page,
  }) => {
    await open(page, {
      cloud: false,
      services: { serverModels: ["whisper-small"] },
    });
    await speechTab(page);
    await provider(page).selectOption("server");
    await expect(
      page.getByText("Enter the address of the server."),
    ).toBeVisible();
    const address = page.getByLabel("Address");
    await address.fill("http://127.0.0.1:8000");
    await address.press("Enter");
    await expect(
      page.getByText("Running at http://127.0.0.1:8000."),
    ).toBeVisible();
    // It has one model, so that is the one.
    await expect(model(page)).toHaveValue("whisper-small");
    await expect(page.getByText("does not leave it")).toBeVisible();
    await expect(testButton(page)).toBeEnabled();

    // One elsewhere may not be asked at all.
    const before = (await nativeCalls(page, "speech_server_status")).length;
    await address.fill("http://10.0.0.5:8000");
    await address.press("Enter");
    await expect(page.getByText("Local only is on, so nothing")).toBeVisible();
    await expect(testButton(page)).toBeDisabled();
    expect((await nativeCalls(page, "speech_server_status")).length).toBe(
      before,
    );
    await page.getByLabel("Processing mode").selectOption("cloud");
    await expect(page.getByText("is not encrypted")).toBeVisible();
  });

  test("a late answer of the server does not choose it again", async ({
    page,
  }) => {
    await open(page, {
      services: { serverModels: ["whisper-small"], serverTakesMs: 1_500 },
      preferences: {
        stt: { provider: "server", model: "" },
        speechServer: "http://127.0.0.1:8000",
      },
    });
    await speechTab(page);
    await expect(page.getByText("Looking for your server")).toBeVisible();
    await provider(page).selectOption("local");
    await page.waitForTimeout(2_000);
    await expect(provider(page)).toHaveValue("local");
  });

  test("the key of a server is for its address alone", async ({ page }) => {
    await open(page, {
      services: { serverModels: ["whisper-small"] },
      preferences: {
        stt: { provider: "server", model: "whisper-small" },
        speechServer: "http://127.0.0.1:8000",
      },
    });
    await speechTab(page);
    const key = page.locator("summary", { hasText: "API key" });
    await key.click();
    await page.getByLabel("API key", { exact: true }).fill("server-key-1234");
    await page.getByRole("button", { name: "Save key" }).click();
    await expect(key).toContainText("Key saved");
    const address = page.getByLabel("Address");
    await address.fill("http://127.0.0.1:9000");
    await address.press("Enter");
    await expect(key).toContainText("No key saved");
    await address.fill("http://127.0.0.1:8000");
    await address.press("Enter");
    await expect(key).toContainText("Key saved");
  });

  test("the keys of all services are on the first tab", async ({ page }) => {
    await open(page, { services: { keys: ["groq"] } });
    await go(page, "Models & voices");
    const card = page.getByRole("region", { name: "For speech to text only" });
    for (const name of ["OpenAI", "Groq", "Deepgram", "Your own server"])
      await expect(card.getByText(name, { exact: true })).toBeVisible();
    await card.locator("summary", { hasText: "Groq" }).click();
    await card.getByRole("button", { name: "Remove saved key" }).click();
    await expect(card.getByText("Key saved", { exact: true })).toHaveCount(0);
    expect(
      (await nativeCalls(page, "delete_provider_key")).map(({ args }) => args),
    ).toEqual([{ provider: "groq" }]);
  });

  test("the native side knows the server and the dictionary", async ({
    page,
  }) => {
    await open(page, {
      preferences: {
        stt: { provider: "server", model: "small" },
        speechServer: "http://127.0.0.1:8000",
      },
    });
    await expect
      .poll(async () =>
        (await nativeCalls(page, "set_speech_service_options")).at(-1),
      )
      .toMatchObject({ args: { address: "http://127.0.0.1:8000", words: [] } });
  });

  test("the bubble and the Library say that the local model took over", async ({
    page,
  }) => {
    await open(page, {
      services: { keys: ["openai"], tookOver: true },
      preferences: { stt: { provider: "openai", model: "gpt-transcribe" } },
    });
    await emitNativeEvent(page, "sonolect://bubble/action", "toggle");
    const dock = page.locator(".studio-recording-dock");
    await expect(dock).toContainText("Listening", { timeout: 10_000 });
    await page.waitForTimeout(500);
    await emitNativeEvent(page, "sonolect://bubble/action", "finish");
    await expect(
      page.getByText("Your local model took over.").first(),
    ).toBeVisible({ timeout: 10_000 });
    const [begun] = await nativeCalls(page, "capture_begin");
    expect(begun?.args).toMatchObject({
      provider: "openai",
      model: "gpt-transcribe",
    });
    await go(page, "Library");
    await expect(page.locator(".studio-library-meta").first()).toContainText(
      "the speech service did not answer",
    );
  });
});
