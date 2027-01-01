import { expect, test, type Page } from "@playwright/test";
import { SETTINGS } from "../src/settingsIndex";
import { calendarOf, workFile } from "./support/calls";
import { installMockTauri, type MockCapture } from "./support/mockTauri";
import { installMicrophone } from "./support/microphone";
import {
  PAGES,
  everySettingsGroup,
  groupButton,
  pageButton,
} from "./support/navigate";

/**
 * The studio without a mouse: Tab goes through everything on a page and out
 * of it again, one always sees where one is, and each control has a name for
 * those who hear the page.
 */

const recording: MockCapture = {
  id: "1700000000000-1",
  createdAtMs: Date.UTC(2026, 10, 19, 9, 30),
  durationMs: 9_000,
  transcript: "Good morning everyone. Let us begin.",
  error: null,
  language: "en",
  segments: [
    { startMs: 0, endMs: 4_000, text: "Good morning everyone." },
    { startMs: 4_000, endMs: 9_000, text: "Let us begin." },
  ],
};

async function open(page: Page, textSize = "100") {
  await installMicrophone(page, false);
  await installMockTauri(page, [recording], {
    textModels: [{ id: "llama3.2" }],
    calendar: { used: workFile, text: calendarOf("Plan of the week") },
  });
  await page.addInitScript((textSize) => {
    Object.defineProperty(navigator, "platform", { get: () => "Win32" });
    localStorage.setItem("sonolect.textSize", textSize);
    localStorage.setItem("sonolect.locale", "en");
  }, textSize);
  await page.goto("/");
}

/** What can hold the focus and has no name for those who hear the page. */
async function nameless(page: Page): Promise<string[]> {
  const client = await page.context().newCDPSession(page);
  const { nodes } = await client.send("Accessibility.getFullAXTree");
  await client.detach();
  return nodes.flatMap(
    ({ ignored, role, name, properties, backendDOMNodeId }) =>
      !ignored &&
      properties?.some((p) => p.name === "focusable" && p.value.value) &&
      !["RootWebArea", "generic"].includes(role?.value) &&
      !String(name?.value ?? "").trim()
        ? [`${role?.value} ${backendDOMNodeId}`]
        : [],
  );
}

type Stop = { what: string; shown: boolean };

/**
 * Where the focus is, and whether that can be seen: the control, or what
 * stands for it, looks different from how it looks without the focus.
 */
const stopHere = (page: Page) =>
  page.evaluate<Stop | null>(() => {
    const at = document.activeElement;
    if (!(at instanceof HTMLElement) || at === document.body) return null;
    const seen = window as typeof window & { __stops?: Map<Element, number> };
    seen.__stops ??= new Map();
    if (!seen.__stops.has(at)) seen.__stops.set(at, seen.__stops.size + 1);
    const what = `${seen.__stops.get(at)} ${at.tagName.toLowerCase()} ${(
      at.getAttribute("aria-label") ??
      at.closest("label")?.textContent ??
      at.textContent ??
      ""
    )
      .trim()
      .slice(0, 40)}`;
    // A radio button may be hidden behind its whole label.
    const places: Element[] = [at];
    for (let up = at.parentElement; up && places.length < 4;)
      [places[places.length], up] = [up, up.parentElement];
    const look = () =>
      places.map((place) => {
        const css = getComputedStyle(place);
        const line =
          css.outlineStyle === "none" || parseFloat(css.outlineWidth) === 0
            ? ""
            : `${css.outlineWidth} ${css.outlineColor}`;
        return [line, css.boxShadow, css.borderColor, css.backgroundColor];
      });
    for (const animation of document.getAnimations()) animation.finish();
    const withFocus = JSON.stringify(look());
    at.blur();
    for (const animation of document.getAnimations()) animation.finish();
    const without = JSON.stringify(look());
    at.focus({ preventScroll: true });
    const box = places
      .map((place) => place.getBoundingClientRect())
      .find(({ width, height }) => width > 4 && height > 4);
    const inView =
      box !== undefined &&
      box.bottom > 0 &&
      box.top < innerHeight &&
      box.right > 0 &&
      box.left < innerWidth;
    return { what, shown: inView && withFocus !== without };
  });

/** The next Tab goes to the first control of the page. */
const toTheStart = (page: Page) =>
  page.evaluate(() => {
    delete (window as typeof window & { __stops?: unknown }).__stops;
    document.body.tabIndex = -1;
    document.body.focus();
    document.body.removeAttribute("tabindex");
  });

/** The controls the keyboard did not get to. */
const missed = (page: Page) =>
  page.evaluate(() => {
    const seen = (window as typeof window & { __stops?: Map<Element, number> })
      .__stops;
    const all = document.querySelectorAll<HTMLElement>(
      "button, a[href], input, select, textarea, summary, [tabindex='0']",
    );
    return [...all]
      .filter((each) => {
        if (seen?.has(each) || each.matches(":disabled, [tabindex='-1']"))
          return false;
        if (!each.checkVisibility({ visibilityProperty: true })) return false;
        // The arrow keys go from one choice of a group to the next.
        if (each instanceof HTMLInputElement && each.type === "radio")
          return ![...document.getElementsByName(each.name)].some((one) =>
            seen?.has(one),
          );
        return true;
      })
      .map((each) => each.outerHTML.slice(0, 120));
  });

/** From the start of the page with Tab, until the focus leaves it. */
async function goThrough(page: Page, state: string) {
  await page.evaluate(() => {
    for (const more of document.querySelectorAll("details")) more.open = true;
  });
  expect.soft(await nameless(page), `${state}: without a name`).toEqual([]);
  await toTheStart(page);
  const stops: string[] = [];
  const unseen: string[] = [];
  for (;;) {
    await page.keyboard.press("Tab");
    const stop = await stopHere(page);
    // Past the last control: at the browser, or at the first one again.
    if (!stop || stop.what === stops[0]) break;
    // The same control again, before the end of the page: a trap.
    expect(stops, `${state}: the focus goes in circles`).not.toContain(
      stop.what,
    );
    stops.push(stop.what);
    if (!stop.shown) unseen.push(stop.what);
  }
  expect.soft(unseen, `${state}: the focus cannot be seen`).toEqual([]);
  expect.soft(await missed(page), `${state}: not reached`).toEqual([]);
  // And back: Shift and Tab come to the last one again.
  await page.keyboard.press("Shift+Tab");
  let last = await stopHere(page);
  if (!last) {
    await page.keyboard.press("Shift+Tab");
    last = await stopHere(page);
  }
  expect.soft(last?.what, `${state}: the way back`).toBe(stops.at(-1));
}

for (const view of PAGES)
  test(`the keyboard alone goes through ${view}`, async ({ page }) => {
    test.setTimeout(90_000);
    await open(page);
    await expect(page.locator("[data-view]")).toHaveCount(PAGES.length);
    const place = pageButton(page, view);
    await place.focus();
    await page.keyboard.press("Enter");
    await expect(place).toHaveAttribute("aria-current", "page");
    const visit = async (where: string) => {
      await page.waitForTimeout(300);
      await goThrough(page, where);
    };
    if (view === "settings")
      await everySettingsGroup(page, (group) => visit(`settings/${group}`));
    else await visit(view);
  });

/** Opens the settings where the card `id` is, with the Enter key. */
async function openWithEnter(page: Page, id: string) {
  const { group } = SETTINGS.find((one) => one.id === id)!;
  await pageButton(page, "settings").press("Enter");
  await groupButton(page, group).press("Enter");
  await expect(groupButton(page, group)).toHaveAttribute(
    "aria-current",
    "true",
  );
}

test("the first steps need no mouse", async ({ page }) => {
  test.setTimeout(90_000);
  await open(page);
  await openWithEnter(page, "first-steps");
  await page
    .getByRole("button", { name: "Go through the first steps" })
    .press("Enter");
  const steps = page.locator(".studio-first ol button");
  await expect(steps.first()).toBeVisible();
  for (let step = 0; step < (await steps.count()); step++) {
    await steps.nth(step).press("Enter");
    await page.waitForTimeout(200);
    await goThrough(page, `step ${step + 1}`);
  }
});

test("a window over the page keeps the focus until Escape", async ({
  page,
}) => {
  await open(page);
  await openWithEnter(page, "shortcuts");
  const opener = page.getByRole("button", { name: "See all shortcuts" });
  await opener.press("Enter");
  const sheet = page.locator(".studio-keys-sheet");
  await expect(sheet).toBeVisible();
  expect(await nameless(page)).toEqual([]);
  for (let press = 0; press < 6; press++) {
    await page.keyboard.press("Tab");
    // In the window, or at the bar of the browser: never behind it.
    expect(
      await page.evaluate(
        () =>
          document.activeElement === document.body ||
          document.activeElement?.closest("dialog") !== null,
      ),
    ).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(opener).toBeFocused();
});
