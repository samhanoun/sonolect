/** How dictation behaves, as the user set it. */
import { create } from "zustand";
import { SETTINGS_KEYS, loadSettings, saveSettings } from "./persistence";
import {
  DEFAULT_TEXT_RULES,
  parseTextRules,
  type TextRules,
} from "./textRules";

export type DictationSettings = {
  /**
   * Whether "press enter" at the end of a dictation presses it. Off until it
   * is asked for: an Enter can send a message or run a command.
   */
  spokenEnter: boolean;
  /** Whether a dictation ends with a space, for the next one to follow. */
  spaceAfter: boolean;
  /** Who the user is, for the snippets that say so. Stays on this device. */
  name: string;
  email: string;
  /** How a dictation is written down. */
  rules: TextRules;
};

export const DEFAULT_DICTATION_SETTINGS: DictationSettings = {
  spokenEnter: false,
  spaceAfter: true,
  name: "",
  email: "",
  rules: DEFAULT_TEXT_RULES,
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
  // What is not of the kind it should be was not saved by this app.
  return {
    ...(Object.fromEntries(
      Object.entries(DEFAULT_DICTATION_SETTINGS).map(([name, usual]) => [
        name,
        typeof saved[name] === typeof usual ? saved[name] : usual,
      ]),
    ) as DictationSettings),
    rules: parseTextRules(saved.rules),
  };
}

export const useDictationSettings = create<DictationSettings>(() =>
  parseDictationSettings(loadSettings(SETTINGS_KEYS.dictation)),
);

export function changeDictationSettings(change: Partial<DictationSettings>) {
  useDictationSettings.setState(change);
  saveSettings(
    SETTINGS_KEYS.dictation,
    JSON.stringify(useDictationSettings.getState()),
  );
}
