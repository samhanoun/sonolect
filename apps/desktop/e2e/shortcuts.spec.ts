import { expect, test, type Page } from "@playwright/test";
import {
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
} from "./support/mockTauri";
import { openSettings, pageButton } from "./support/navigate";

const TAKEN = "CommandOrControl+Shift+J";

/** The app on Windows with these shortcuts saved; another app has `TAKEN`. */
async function openOnWindows(page: Page, saved?: Record<string, string>) {
  await installMockTauri(page, []);
  await page.addInitScript(
    ({ taken, saved }) => {
      if (saved)
        window.localStorage.setItem(
          "sonolect.shortcuts",
          JSON.stringify(saved),
        );
      Object.defineProperty(navigator, "platform", { get: () => "Win32" });
      const internals = (
        window as typeof window & {
          __TAURI_INTERNALS__: {
            invoke: (command: string, ...rest: unknown[]) => Promise<unknown>;
          };
        }
      ).__TAURI_INTERNALS__;
      const { invoke } = internals;
      internals.invoke = async (command, ...rest) => {
        const sent = (rest[0] ?? {}) as {
          accelerators?: string[];
          shortcuts?: string[];
        };
        const answer = await invoke(command, ...rest);
        if (command === "shortcut_hook_set") return sent.accelerators;
        if (
          command === "plugin:global-shortcut|register" &&
          sent.shortcuts?.includes(taken)
        )
          throw "HotKey already registered: HotKey";
        return answer;
      };
    },
    { taken: TAKEN, saved },
  );
  await page.goto("/");
}

const row = (page: Page, name: string) => page.getByRole("group", { name });

/** A key as a keyboard of another country sends it. */
function pressKey(
  page: Page,
  key: string,
  code: string,
  held: { ctrlKey?: boolean; shiftKey?: boolean } = {},
) {
  return page.evaluate(
    (init) => {
      const options = { ...init, bubbles: true, cancelable: true };
      document.body.dispatchEvent(new KeyboardEvent("keydown", options));
      document.body.dispatchEvent(new KeyboardEvent("keyup", options));
    },
    { key, code, ...held },
  );
}

function holdKey(page: Page, state: "down" | "up" | "cancelled", atMs: number) {
  return emitNativeEvent(page, "sonolect://shortcut", {
    accelerator: "CommandOrControl+Win",
    state,
    atMs,
  });
}

test.describe("Shortcuts", () => {
  test("a new install dictates with Ctrl+Win, held or tapped", async ({
    page,
  }) => {
    await openOnWindows(page);
    await openSettings(page, "shortcuts");
    const hold = row(page, "Hold to talk");
    await expect(hold.locator("kbd")).toHaveText("Ctrl+Win");
    await expect(hold).toContainText("Works");
    const count = async (command: string) =>
      (await nativeCalls(page, command)).length;

    // Held: until it is let go.
    await holdKey(page, "down", 1000);
    const dock = page.locator(".studio-recording-dock");
    await expect.poll(() => count("capture_append")).toBeGreaterThan(0);
    await holdKey(page, "up", 1900);
    await expect.poll(() => count("capture_finish")).toBe(1);

    // Tapped: until the next press.
    await expect(dock).toContainText("Your words are ready");
    await holdKey(page, "down", 9000);
    await holdKey(page, "up", 9100);
    await expect.poll(() => count("capture_begin")).toBe(2);
    await page.waitForTimeout(400);
    expect(await count("capture_finish")).toBe(1);
    await holdKey(page, "down", 12_000);
    await holdKey(page, "up", 12_080);
    await expect.poll(() => count("capture_finish")).toBe(2);
  });

  test("records the letter printed on the key, modifiers alone and a mouse button", async ({
    page,
  }) => {
    await openOnWindows(page);
    await openSettings(page, "shortcuts");
    const toggle = row(page, "Toggle recording");
    const hold = row(page, "Hold to talk");

    // Y on a QWERTZ keyboard is where Z is on a US one.
    await toggle.getByRole("button", { name: /^Change/ }).click();
    await pressKey(page, "Y", "KeyZ", { ctrlKey: true, shiftKey: true });
    await expect(toggle.locator("kbd")).toHaveText("Ctrl+Shift+Y");
    await expect(page.getByText("Shortcut updated.")).toBeVisible();

    await hold.getByRole("button", { name: /^Change/ }).click();
    await page.keyboard.down("ControlRight");
    await page.keyboard.up("ControlRight");
    await expect(hold.locator("kbd")).toHaveText("Right Ctrl");

    await hold.getByRole("button", { name: /^Add another/ }).click();
    await page.mouse.click(5, 5, { button: "middle" });
    await expect(hold.locator("kbd")).toHaveText([
      "Right Ctrl",
      "Middle mouse button",
    ]);
    await expect(hold).toContainText("no longer does its usual work");
    await hold.getByRole("button", { name: /^Remove Right Ctrl/ }).click();
    await expect(hold.locator("kbd")).toHaveText("Middle mouse button");
    // The button is gone: the focus stays in its row.
    await expect(
      hold.getByRole("button", { name: /^Change Middle/ }),
    ).toBeFocused();

    // Saved, for the next start.
    const saved = await page.evaluate(() =>
      window.localStorage.getItem("sonolect.shortcuts"),
    );
    expect(JSON.parse(saved ?? "{}")).toMatchObject({
      toggle: "CommandOrControl+Shift+Y",
      pushToTalk: "Middle Mouse",
    });
  });

  test("says in the tray and once in the bubble that another app has one", async ({
    page,
  }) => {
    // Started with Windows: nobody looks at the window.
    await page.addInitScript(() => {
      const held = window as typeof window & { __inFront?: boolean };
      document.hasFocus = () => held.__inFront === true;
    });
    await openOnWindows(page, { toggle: TAKEN, pushToTalk: "F9" });
    const tray = async () =>
      (await nativeCalls(page, "tray_update")).at(-1)?.args as {
        view: { state: string; tooltip: string; items: { id?: string }[] };
      };
    await expect.poll(tray).toMatchObject({
      view: {
        state: "problem",
        tooltip: "Sonolect: another app uses Ctrl+Shift+J",
      },
    });
    const messages = async () =>
      (await nativeCalls(page, "plugin:event|emit_to"))
        .map(({ args }) => (args as { payload: { detail?: string } }).payload)
        .filter(({ detail }) => detail?.startsWith("Another app uses"));
    await expect.poll(async () => (await messages()).length).toBe(1);
    await expect(page.getByText("Another app already uses")).toHaveCount(0);

    // Its entry opens the setting, and then the user knows.
    await page.evaluate(() => {
      (window as typeof window & { __inFront?: boolean }).__inFront = true;
    });
    await emitNativeEvent(page, "sonolect://tray/action", "shortcut");
    await expect(row(page, "Toggle recording")).toBeInViewport();
    await expect.poll(tray).toMatchObject({ view: { state: "idle" } });
    expect((await tray()).view.items[0]?.id).toBe("shortcut");
    expect(await messages()).toHaveLength(1);
  });

  test("keeps the shortcut when the new one is taken or refused", async ({
    page,
  }) => {
    await openOnWindows(page);
    await openSettings(page, "shortcuts");
    const toggle = row(page, "Toggle recording");
    await toggle.getByRole("button", { name: /^Change/ }).click();
    await page.keyboard.press("Control+Shift+J");
    await expect(
      page.getByText("Another app already uses Ctrl+Shift+J."),
    ).toBeVisible();
    await page.keyboard.press("F12");
    await expect(page.getByText(/Windows keeps this/)).toBeVisible();
    await page.keyboard.press("m");
    await expect(page.getByText(/^Include Ctrl/)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(toggle.locator("kbd")).toHaveText("Ctrl+Shift+M");
    await expect(toggle.getByRole("button", { name: /^Change/ })).toBeFocused();

    // One click takes the shortcut suggested instead.
    await toggle.getByRole("button", { name: /^Change/ }).click();
    await page.keyboard.press("Control+Shift+J");
    await page
      .getByRole("button", { name: "Use Ctrl+Shift+Space instead" })
      .click();
    await expect(toggle.locator("kbd")).toHaveText("Ctrl+Shift+Space");
  });

  test("says which shortcut another app has, and what the former one costs", async ({
    page,
  }) => {
    await openOnWindows(page, {
      toggle: TAKEN,
      pushToTalk: "CommandOrControl+Shift+V",
    });
    await expect(
      page.getByText(/Another app already uses Ctrl\+Shift\+J/),
    ).toBeVisible();
    await openSettings(page, "shortcuts");
    await expect(row(page, "Toggle recording")).toContainText(
      "Taken by another app",
    );
    const hold = row(page, "Hold to talk");
    await expect(hold.locator("kbd")).toHaveText("Ctrl+Shift+V");
    await expect(hold).toContainText("Works");
    await expect(hold).toContainText("Other apps use this combination too.");
    await hold.getByRole("button", { name: "Use Ctrl+Win instead" }).click();
    await expect(hold.locator("kbd")).toHaveText("Ctrl+Win");
  });

  test("a new install keeps its hold key after another setting is saved", async ({
    page,
  }) => {
    await page.goto("/");
    const saved = (key: string) =>
      page.evaluate((name) => window.localStorage.getItem(name), key);
    expect(await saved("sonolect.shortcuts")).toBeNull();
    await openSettings(page, "shortcuts");
    const keys = await row(page, "Hold to talk").locator("kbd").innerText();
    await openSettings(page, "language");
    await page.getByLabel("Interface language").selectOption("fr");
    expect(await saved("sonolect.locale")).toBe("fr");
    await page.reload();
    expect(keys).toBe("Ctrl+Shift+Space");
    expect(
      JSON.parse((await saved("sonolect.shortcuts")) ?? "{}"),
    ).toMatchObject({ pushToTalk: "CommandOrControl+Shift+Space" });
  });

  test("lets the user choose how long a tap is, and try it", async ({
    page,
  }) => {
    await openOnWindows(page);
    await openSettings(page, "shortcuts");
    const watched = async () =>
      (await nativeCalls(page, "shortcut_hook_set")).at(-1)?.args as {
        accelerators: string[];
      };
    await expect
      .poll(async () => (await watched()).accelerators.length)
      .toBeGreaterThan(0);
    const before = (await watched()).accelerators;

    await page.getByText("Tap or hold", { exact: true }).click();
    const time = page.getByRole("slider", { name: /counts as holding/ });
    await expect(time).toHaveValue("300");
    await expect(time).toHaveAttribute("min", "150");
    await expect(time).toHaveAttribute("max", "800");
    await time.fill("600");
    await expect(
      page.getByText("A press of 0.60 s or more counts as holding"),
    ).toBeVisible();

    const field = page.getByRole("button", { name: /^Try it/ });
    await field.focus();
    // Nothing is dictated meanwhile, so the real keys can be tried too.
    await expect
      .poll(async () => (await watched()).accelerators)
      .not.toEqual(before);
    await page.keyboard.press("Space", { delay: 60 });
    await expect(page.getByText(/s: a tap\.$/)).toBeVisible();
    await page.keyboard.press("Space", { delay: 700 });
    await expect(page.getByText(/s: held\. Letting go/)).toBeVisible();
    await field.hover();
    await page.mouse.down();
    await page.waitForTimeout(60);
    await page.mouse.up();
    await expect(page.getByText(/s: a tap\.$/)).toBeVisible();
    expect(await nativeCalls(page, "capture_begin")).toEqual([]);
    // Tab leads away, and the shortcuts are back.
    await page.keyboard.press("Tab");
    await expect(field).not.toBeFocused();
    await expect
      .poll(async () => (await watched()).accelerators)
      .toEqual(before);

    // Where a tap is nothing of its own, there is no time to choose.
    await page
      .getByLabel("When you only tap the hold key")
      .selectOption("Do nothing more");
    await expect(time).toBeDisabled();
    await expect(field).toHaveCount(0);
  });

  test("lists all shortcuts with ?", async ({ page }) => {
    await page.goto("/");
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(pageButton(page, "home")).toBeVisible();
    await page.keyboard.press("?");
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText("Quick navigation");
    await expect(sheet).toContainText("Ctrl+Shift+Z");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

    // In a field, it is a question mark.
    await page.keyboard.press("Control+k");
    await page.getByRole("textbox").first().press("?");
    await expect(sheet).toBeHidden();
    await page.keyboard.press("Escape");
    // The key would still go to that field.
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.keyboard.press("?");
    await sheet.getByRole("button", { name: /settings/ }).click();
    await expect(sheet).toBeHidden();
    await expect(row(page, "Hold to talk")).toBeVisible();
  });
});
