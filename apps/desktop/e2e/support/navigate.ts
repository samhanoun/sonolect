import { expect, type Page } from "@playwright/test";
import {
  SETTINGS,
  SETTINGS_GROUPS,
  type SettingsGroup,
} from "../../src/settingsIndex";
import type { ViewId } from "../../src/store/appStore";

/**
 * How the tests get to a page or to a setting. They name the place by its id
 * and not by its position or its words, so a new order of the navigation or of
 * the settings is a change here, and not in every test.
 */

/** Every page of the navigation. The order on the screen does not matter. */
export const PAGES = [
  "home",
  "transcribe",
  "meeting",
  "speech",
  "library",
  "notes",
  "insights",
  "dictionary",
  "snippets",
  "transforms",
  "models",
  "settings",
] as const satisfies readonly ViewId[];
export type PageId = (typeof PAGES)[number];

/** The button of a page in the navigation. */
export const pageButton = (page: Page, view: PageId) =>
  page.locator(`[data-view="${view}"]`);

/** The button of a part of the settings. */
export const groupButton = (page: Page, group: SettingsGroup) =>
  page.locator(`[data-settings-group="${group}"]`);

/** Opens a page from the navigation. */
export async function openPage(page: Page, view: PageId): Promise<void> {
  await pageButton(page, view).click();
  await expect(pageButton(page, view)).toHaveAttribute("aria-current", "page");
}

/** The part of the settings that holds `id`, a card or a setting. */
export function groupOf(id: string): SettingsGroup {
  const entry = SETTINGS.find((one) => one.id === id);
  if (!entry) throw new Error(`No setting "${id}" in settingsIndex.ts`);
  return entry.group;
}

/**
 * Opens the settings where `id` is: a card or a setting of settingsIndex.ts,
 * such as "calls" or "paste.auto". A test that goes on with a card of another
 * part calls this again.
 */
export async function openSettings(page: Page, id: string): Promise<void> {
  const group = groupOf(id);
  const settings = pageButton(page, "settings");
  if ((await settings.getAttribute("aria-current")) !== "page")
    await openPage(page, "settings");
  await groupButton(page, group).click();
  await groupIsOpen(page, group);
}

/** Waits until a part of the settings is the one in sight. */
export async function groupIsOpen(
  page: Page,
  group: SettingsGroup,
): Promise<void> {
  await expect(groupButton(page, group)).toHaveAttribute(
    "aria-current",
    "true",
  );
  await expect(page.locator(`#settings-${group}`)).toBeVisible();
}

/**
 * Goes through every part of the settings, with `visit` in each. Fails when
 * one of them is missing from the list, so nothing is left out in silence.
 */
export async function everySettingsGroup(
  page: Page,
  visit: (group: SettingsGroup) => Promise<void>,
): Promise<void> {
  await openPage(page, "settings");
  await expect(page.locator("[data-settings-group]")).toHaveCount(
    SETTINGS_GROUPS.length,
  );
  for (const group of SETTINGS_GROUPS) {
    await groupButton(page, group).click();
    await groupIsOpen(page, group);
    await visit(group);
  }
}

/**
 * Goes through every page and every part of the settings. `where` names the
 * place for the message of a failed check, for example "settings/calls".
 */
export async function everywhere(
  page: Page,
  visit: (where: string) => Promise<void>,
): Promise<void> {
  await expect(page.locator("[data-view]")).toHaveCount(PAGES.length);
  for (const view of PAGES) {
    if (view === "settings")
      await everySettingsGroup(page, (group) => visit(`settings/${group}`));
    else {
      await openPage(page, view);
      await visit(view);
    }
  }
}
