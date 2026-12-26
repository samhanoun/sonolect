import { expect, test, type Page } from "@playwright/test";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
} from "./support/mockTauri";

const card = (page: Page) =>
  page.getByRole("region", { name: "Your own program" });

test.describe("a program of the user's own", () => {
  test("is chosen, tried and given up in the settings", async ({ page }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Settings", exact: true })
      .click();
    await expect(card(page).getByRole("textbox")).toHaveCount(0);
    await card(page).getByRole("button", { name: "Choose a program" }).click();
    await expect(
      card(page).getByText("C:\\Scripts\\my words.ps1"),
    ).toBeVisible();
    // The page says what the dialog calls it, never which one it is.
    expect(
      (await nativeCalls(page, "own_program_choose")).map(({ args }) => args),
    ).toEqual([{ kind: "Programs and scripts" }]);

    const text = card(page).getByLabel("Try it with this text");
    const answer = card(page).getByRole("status");
    await text.fill("see you at noon");
    await card(page).getByRole("button", { name: "Try", exact: true }).click();
    await expect(answer).toHaveText("The answer: SEE YOU AT NOON");
    await text.fill("please fail");
    await text.press("Enter");
    await expect(answer).toHaveText(
      "Not changed: your program reported an error. No such word.",
    );

    await card(page).getByRole("button", { name: "Use it no longer" }).click();
    await expect(card(page).getByText("my words.ps1")).toHaveCount(0);
    await expect(
      card(page).getByRole("button", { name: "Choose a program" }),
    ).toBeVisible();
  });

  test("changes a dictation before it is pasted", async ({ page }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Settings", exact: true })
      .click();
    await card(page).getByRole("button", { name: "Choose a program" }).click();
    await expect(card(page).getByText("my words.ps1")).toBeVisible();

    await emitNativeEvent(page, "sonolect://bubble/action", "toggle");
    await expect(page.locator(".studio-recording-dock")).toContainText(
      "Listening",
    );
    await expect
      .poll(async () => (await nativeCalls(page, "capture_append")).length, {
        timeout: 15_000,
      })
      .toBeGreaterThan(3);
    await emitNativeEvent(page, "sonolect://bubble/action", "finish");
    const pasted = async () =>
      (await nativeCalls(page, "insert_text_into_active_app")).map(
        ({ args }) => (args as { text: string }).text,
      );
    await expect.poll(pasted).toHaveLength(1);
    // The space for the next dictation is still at its end.
    expect((await pasted())[0]).toMatch(/^PART 1\..* $/);
  });
});
