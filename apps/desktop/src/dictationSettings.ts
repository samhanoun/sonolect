/** How dictation behaves, as the user set it. */
import { create } from "zustand";
import { SETTINGS_KEYS } from "./persistence";

export type DictationSettings = {
  /**
   * Whether "press enter" at the end of a dictation presses it. Off until it
   * is asked for: an Enter can send a message or run a command.
   */
  spokenEnter: boolean;
};

export const DEFAULT_DICTATION_SETTINGS: DictationSettings = {
  spokenEnter: false,
};

/** Reads each setting by itself: a damaged one does not take the others along. */
export function parseDictationSettings(raw: string | null): DictationSettings {
  let saved: Record<string, unknown> = {};
  try {
    const value: unknown = JSON.parse(raw ?? "{}");
    if (value && typeof value === "object")
      saved = value as Record<string, unknown>;
  } catch {
    // Damaged as a whole: the defaults.
  }
  const flag = (name: keyof DictationSettings) =>
    typeof saved[name] === "boolean"
      ? saved[name]
      : DEFAULT_DICTATION_SETTINGS[name];
  return { spokenEnter: flag("spokenEnter") };
}

function load(): DictationSettings {
  try {
    return parseDictationSettings(
      localStorage.getItem(SETTINGS_KEYS.dictation),
    );
  } catch {
    return DEFAULT_DICTATION_SETTINGS;
  }
}

export const useDictationSettings = create<DictationSettings>(load);

export function changeDictationSettings(change: Partial<DictationSettings>) {
  useDictationSettings.setState(change);
  try {
    localStorage.setItem(
      SETTINGS_KEYS.dictation,
      JSON.stringify(useDictationSettings.getState()),
    );
  } catch {
    // Storage is full or blocked: the setting holds until the app closes.
  }
}
