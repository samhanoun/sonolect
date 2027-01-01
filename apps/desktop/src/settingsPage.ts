import { create } from "zustand";
import { loadSettings, saveSettings } from "./persistence";
import { SETTINGS_GROUPS, type SettingsGroup } from "./settingsIndex";

/**
 * Which part of the settings is open, and which setting was asked for from
 * another page. The page shows itself; this only says where.
 */

const LAST_GROUP_KEY = "sonolect.settingsGroup";

const isGroup = (value: string | null): value is SettingsGroup =>
  (SETTINGS_GROUPS as readonly (string | null)[]).includes(value);

type SettingsPage = {
  /** The group used last: the page opens there. */
  group: SettingsGroup;
  /** The setting to show and light up, once. */
  target: string | null;
};

const saved = loadSettings(LAST_GROUP_KEY);

export const useSettingsPage = create<SettingsPage>(() => ({
  group: isGroup(saved) ? saved : SETTINGS_GROUPS[0],
  target: null,
}));

/** Remembers the group. Only for something the user did, never on its own. */
export function rememberGroup(group: SettingsGroup): void {
  if (useSettingsPage.getState().group === group) return;
  useSettingsPage.setState({ group });
  saveSettings(LAST_GROUP_KEY, group);
}

const opened = new Set<(group: SettingsGroup) => void>();

/** The user goes to a part of the settings, and on from its top. */
export function openGroup(group: SettingsGroup): void {
  rememberGroup(group);
  for (const then of opened) then(group);
}

/** Calls `then` whenever the user goes to a part. Returns how to stop. */
export function onGroupOpened(
  then: (group: SettingsGroup) => void,
): () => void {
  opened.add(then);
  return () => opened.delete(then);
}

/**
 * The settings show `id`, one of the entries of the index, now or as soon as
 * they are opened.
 */
export function askForSetting(id: string): void {
  useSettingsPage.setState({ target: id });
}

/** Takes the setting that was asked for: it is shown once. */
export function takeTarget(): string | null {
  const { target } = useSettingsPage.getState();
  if (target !== null) useSettingsPage.setState({ target: null });
  return target;
}
