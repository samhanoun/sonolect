import { expect, test, type Page } from "@playwright/test";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
} from "./support/mockTauri";

const card = (page: Page) =>
  page.getByRole("region", { name: "Your own programs" });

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

    // One more, for what is selected: dictations go on as before.
    await card(page).getByRole("button", { name: "Add another one" }).click();
    const first = card(page).getByRole("group", { name: "my words.ps1" });
    const second = card(page).getByRole("group", { name: "to list.exe" });
    const each = "Each dictation goes through it";
    await expect(first.getByLabel(each)).toBeChecked();
    await expect(second.getByLabel(each)).not.toBeChecked();
    // The box changes when the native side has answered, not with the click.
    await second.getByLabel(each).click();
    await expect(second.getByLabel(each)).toBeChecked();
    await expect(first.getByLabel(each)).not.toBeChecked();
    await second.getByLabel(each).click();
    await expect(second.getByLabel(each)).not.toBeChecked();
    await card(page)
      .getByRole("combobox", { name: "Program" })
      .selectOption(["to list.exe"]);
    await card(page).getByRole("button", { name: "Try", exact: true }).click();
    await expect
      .poll(async () => (await nativeCalls(page, "own_program_run")).at(-1))
      .toMatchObject({ args: { id: "to list.exe" } });
    await second.getByRole("button", { name: "Use it no longer" }).click();
    await expect(second).toHaveCount(0);

    await first.getByRole("button", { name: "Use it no longer" }).click();
    await expect(card(page).getByText("my words.ps1")).toHaveCount(0);
    await expect(
      card(page).getByRole("button", { name: "Choose a program" }),
    ).toBeVisible();
  });

  test("asks again when the file has changed", async ({ page }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    const settings = page
      .getByRole("navigation")
      .getByRole("button", { name: "Settings", exact: true });
    await settings.click();
    await card(page).getByRole("button", { name: "Choose a program" }).click();
    await expect(card(page).getByText("my words.ps1").first()).toBeVisible();
    await page.evaluate(() =>
      (
        window as unknown as {
          __sonolectE2ePrograms: (change: object) => void;
        }
      ).__sonolectE2ePrograms({ changed: true }),
    );
    // Settings looks at the files each time it is opened.
    await page.getByRole("navigation").getByRole("button").first().click();
    await settings.click();
    await expect(card(page)).toContainText(
      "This file is no longer the one you chose, so it does not run.",
    );
    // Nothing to try until then.
    await expect(card(page).getByRole("textbox")).toHaveCount(0);
    await card(page)
      .getByRole("button", { name: "Run it as it is now" })
      .click();
    await expect(card(page)).not.toContainText("no longer the one you chose");
    await expect(card(page).getByRole("textbox")).toBeVisible();
    expect(
      (await nativeCalls(page, "own_program_accept")).map(({ args }) => args),
    ).toEqual([{ id: "my words.ps1" }]);
  });

  test("is started from the menu of the bubble", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "platform", { get: () => "Win32" });
      // Another app is in front.
      document.hasFocus = () => false;
    });
    await installMockTauri(page, [], { selection: "see you at noon" });
    await page.goto("/");
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Settings", exact: true })
      .click();
    await card(page).getByRole("button", { name: "Choose a program" }).click();
    await expect(card(page).getByText("my words.ps1").first()).toBeVisible();
    await emitNativeEvent(page, "sonolect://bubble/action", "menu");
    await expect
      .poll(async () => (await nativeCalls(page, "bubble_menu")).length)
      .toBe(1);
    const [menu] = await nativeCalls(page, "bubble_menu");
    expect(menu!.args.items).toContainEqual({
      kind: "action",
      id: "own-program:my words.ps1",
      label: "Run my words.ps1 on the selection",
      enabled: true,
    });
    await emitNativeEvent(
      page,
      "sonolect://tray/action",
      "own-program:my words.ps1",
    );
    await expect
      .poll(async () =>
        (await nativeCalls(page, "insert_text_into_active_app")).map(
          ({ args }) => args.text,
        ),
      )
      .toEqual(["SEE YOU AT NOON"]);
  });

  test("changes a dictation before it is pasted", async ({ page }) => {
    await installMockTauri(page, []);
    await page.goto("/");
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Settings", exact: true })
      .click();
    await card(page).getByRole("button", { name: "Choose a program" }).click();
    await expect(card(page).getByText("my words.ps1").first()).toBeVisible();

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
    await expect
      .poll(async () => (await nativeCalls(page, "save_dictation_result"))[0])
      .toMatchObject({ args: { result: { byProgram: true } } });
  });
});
