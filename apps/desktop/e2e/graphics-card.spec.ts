import { expect, test, type Page } from "@playwright/test";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
  type MockGraphicsCards,
} from "./support/mockTauri";
import { openPage, openSettings } from "./support/navigate";

const RTX = "NVIDIA GeForce RTX 4070 Laptop GPU";
const RADEON = "AMD Radeon(TM) Graphics";

/** The app with its speech models on the screen. */
async function open(
  page: Page,
  graphicsCards?: MockGraphicsCards,
  failingCards?: string[],
  models?: string[],
) {
  await installMockTauri(page, [], { graphicsCards, failingCards, models });
  await page.goto("/");
  await openSettings(page, "model");
}

const choice = (page: Page) =>
  page.getByRole("combobox", { name: "Transcribe with" });
const slow = (page: Page) =>
  page.getByText("On the processor, this model takes several seconds");

test.describe("the graphics card for local speech", () => {
  test("can be changed, and says when a card cannot be used", async ({
    page,
  }) => {
    await open(
      page,
      { names: [RADEON, RTX], chosen: RTX, problem: null },
      [RADEON],
      ["large-v3-turbo-q5_0"],
    );
    await expect(choice(page)).toHaveValue(RTX);
    await expect(
      page.getByRole("listitem").filter({ hasText: "Whisper Large v3 Turbo" }),
    ).toContainText("In use");
    await expect(slow(page)).toBeHidden();

    await choice(page).selectOption({ label: "The processor only" });
    await expect(slow(page)).toBeVisible();
    await expect
      .poll(async () =>
        (await nativeCalls(page, "choose_graphics_card")).map(
          ({ args }) => args,
        ),
      )
      .toEqual([{ name: null, modelPath: null }]);

    // The choice stays, with the reason why it is not used.
    await choice(page).selectOption(RADEON);
    const failed = page.getByText("This graphics card could not run the model");
    await expect(failed).toBeVisible();
    await expect(slow(page)).toBeVisible();
    await openPage(page, "transcribe");
    await openSettings(page, "model");
    await expect(choice(page)).toHaveValue(RADEON);
    await expect(failed).toBeVisible();

    await choice(page).selectOption(RTX);
    await expect(failed).toBeHidden();
  });

  test("says what went wrong, also after a look at another page", async ({
    page,
  }) => {
    await open(page, { names: [RADEON, RTX], chosen: RTX, problem: null });
    // Loading the model on the other card takes a while, and fails.
    await page.evaluate(() => {
      const native = (
        window as unknown as {
          __TAURI_INTERNALS__: {
            invoke: (command: string, ...rest: unknown[]) => Promise<unknown>;
          };
        }
      ).__TAURI_INTERNALS__;
      const { invoke } = native;
      native.invoke = (command, ...rest) =>
        command === "choose_graphics_card"
          ? new Promise((_, fail) =>
              setTimeout(() => fail("The model file is damaged."), 800),
            )
          : invoke(command, ...rest);
    });
    await choice(page).selectOption(RADEON);
    await openSettings(page, "look");
    await page.waitForTimeout(900);
    await openSettings(page, "model");
    await expect(page.getByText("The model file is damaged.")).toBeVisible();
  });

  test("is looked at again when a model has been loaded", async ({ page }) => {
    await open(page, { names: [RTX], chosen: RTX, problem: null });
    await expect(choice(page)).toHaveValue(RTX);
    const asked = async () =>
      (await nativeCalls(page, "graphics_cards")).length;
    await emitNativeEvent(page, "local-model-loaded", null);
    // Until the questions of the start are over.
    let before = -1;
    await expect
      .poll(async () => {
        const last = before;
        before = await asked();
        return before === last;
      })
      .toBe(true);
    await emitNativeEvent(page, "local-model-loaded", null);
    await expect.poll(asked).toBe(before + 1);
  });

  test("is not offered on a computer without one", async ({ page }) => {
    await open(page, undefined, undefined, ["large-v3-turbo-q5_0"]);
    await expect(slow(page)).toBeVisible();
    await expect(choice(page)).toHaveCount(0);
  });

  test("can be tried again after it was given up", async ({ page }) => {
    await open(page, { names: [], chosen: null, problem: "stopped" });
    await expect(
      page.getByText("The graphics card stopped the speech engine twice"),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Try the graphics card again" })
      .click();
    const restart = page.getByText(
      "quit Sonolect from its icon near the clock",
    );
    await expect(restart).toBeVisible();
    await openPage(page, "transcribe");
    await openSettings(page, "model");
    await expect(restart).toBeVisible();
  });
});
