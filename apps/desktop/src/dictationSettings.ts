/** How dictation behaves, as the user set it. */
import { loadWhole } from "./damagedLists";
import { create } from "zustand";
import { DEFAULT_APP_STYLES, parseAppStyles } from "./appStyles";
import {
  CLEANUP_LEVELS,
  CLEANUP_SECONDS,
  TRANSLATE_WITH,
  type CleanupSettings,
} from "./cleanup";
import { BUBBLE_TEXTS, type BubbleText } from "./dictationBubble";
import {
  HOLD_MS,
  LONGEST_HOLD_MS,
  SHORTEST_HOLD_MS,
  type TapToLock,
} from "./holdOrTap";
import { TYPING_SPEEDS, USUAL_TYPING_SPEED } from "./insights";
import {
  KEEP_DICTATIONS,
  parseMyLanguages,
  type KeepDictation,
} from "./liveCapture";
import type { MediaWhileDictating } from "./mediaWhileDictating";
import { parseAppRules, type AppRule } from "./pasteTarget";
import { SETTINGS_KEYS, loadSettings, saveSettings } from "./persistence";
import {
  DEFAULT_TEXT_RULES,
  parseTextRules,
  type TextRules,
} from "./textRules";
import { STT_LANGUAGES } from "./sttLanguages";
import { parseSummaryTemplates, type OwnSummaryTemplate } from "./summaries";
import { KEEP_MINUTES, TEXT_SOURCES } from "./textEngine";
import {
  LONGEST_PROMPT,
  parseOwnTransforms,
  type OwnTransform,
} from "./transforms";

export type DictationSettings = CleanupSettings & {
  /** Rewrites the user described in his own words. */
  transforms: OwnTransform[];
  /** Kinds of summaries the user made. */
  summaryTemplates: OwnSummaryTemplate[];
  /** The language the transform "Translate" writes in. */
  transformLanguage: string;
  /** What the online edit of the Studio is asked for. Empty: the usual. */
  editInstruction: string;
  /**
   * Whether "press enter" at the end of a dictation presses it. Off until it
   * is asked for: an Enter can send a message or run a command.
   */
  spokenEnter: boolean;
  /** What a short press of the hold key does. */
  tapToLock: TapToLock;
  /** How long the hold key is held before letting go ends the dictation. */
  holdMs: number;
  /** Whether a dictation ends with a space, for the next one to follow. */
  spaceAfter: boolean;
  /** Whether a dictation goes on from the text around the cursor. */
  fitCursor: boolean;
  /** Whether one sentence is written like a command in terminals. */
  commandsInTerminals: boolean;
  /** The same in code editors, where comments and documents are written too. */
  commandsInEditors: boolean;
  /** Whether a word the user corrects after a paste goes in the dictionary. */
  learnWords: LearnWords;
  /** Off: a dictation is only copied, and the user pastes it. */
  autoPaste: boolean;
  /** The window a dictation goes to: where it was started, or in front at the end. */
  pasteWhere: "start" | "current";
  /** Whether the dictation stays on the clipboard after the paste. */
  keepOnClipboard: boolean;
  /** Apps that need another way to paste, or an Enter after the text. */
  appRules: AppRule[];
  /** Whether short sounds say how a dictation is going. */
  sounds: boolean;
  /** How loud they are, from 0 to 100. */
  soundVolume: number;
  /** What happens to music and other apps while a dictation is recorded. */
  mediaWhileDictating: MediaWhileDictating;
  /** How much of what is heard the bubble shows during a dictation. */
  bubbleText: BubbleText;
  /** Whether screen sharing and screenshots leave the bubble out. */
  hideBubbleFromSharing: boolean;
  /** How fast the user types, in words a minute, to tell the time saved. */
  typingSpeed: number;
  /** Who the user is, for the snippets that say so. Stays on this device. */
  name: string;
  email: string;
  /** How a dictation is written down. */
  rules: TextRules;
  /** How many seconds the microphone stays ready after a dictation; 0 for not. */
  micReadySeconds: number;
  /** How long a dictation goes on after the key, while a voice is heard. */
  tailMs: number;
  /** Ends a dictation after so many seconds without a voice; 0 for never. */
  stopAfterSilence: number;
  /** Ends a dictation after so many minutes; 0 for never. */
  longestDictation: number;
  /** Whispered or very soft speech. */
  quietVoice: boolean;
  /** The languages the user speaks. Empty: any. */
  languages: string[];
  /** What stays of a dictation once its text is there. */
  keepDictations: KeepDictation;
  /** Minutes without use after which the speech model is freed; 0 for never. */
  freeModelAfter: number;
  /** Whether Sonolect asks to record when another app begins a call. */
  callReminder: boolean;
  /** Ends a call after so many minutes. */
  longestCall: number;
  /** The user has read that others may have to agree to be recorded. */
  callAgreementRead: boolean;
  /** Whether the assistant may look into notes, dictations and recordings. */
  assistantReads: boolean;
  /** Whether it may propose to add a note or a word. */
  assistantAdds: boolean;
  /** Whether it gets a picture of the window a question is spoken in. */
  assistantSees: boolean;
  /** Whether words that are said start a dictation, without a key. */
  spokenStart: boolean;
  spokenStartWords: string;
  /** How the speech model writes them when this user says them. */
  spokenStartLearned: string[];
  spokenStartOpens: SpokenStartOpens;
  /** The pause that ends what they started, in seconds. */
  spokenStartPause: number;
};

/** What the words start. */
export const SPOKEN_START_OPENS = ["dictation", "question"] as const;
export type SpokenStartOpens = (typeof SPOKEN_START_OPENS)[number];
export const SPOKEN_START_PAUSES = [2, 3, 5, 10] as const;
/** More ways to write the same words would start with others too. */
export const MOST_LEARNED = 5;
export const LONGEST_WORDS = 80;

/** In minutes. The recorder takes no more than the last one. */
export const CALL_LENGTHS = [30, 60, 120, 180, 240] as const;

export const DEFAULT_DICTATION_SETTINGS: DictationSettings = {
  spokenEnter: false,
  tapToLock: "tap",
  holdMs: HOLD_MS,
  spaceAfter: true,
  fitCursor: true,
  commandsInTerminals: true,
  commandsInEditors: false,
  learnWords: "learn",
  autoPaste: true,
  pasteWhere: "start",
  keepOnClipboard: false,
  appRules: [],
  sounds: true,
  soundVolume: 40,
  mediaWhileDictating: "off",
  bubbleText: "line",
  hideBubbleFromSharing: false,
  typingSpeed: USUAL_TYPING_SPEED,
  name: "",
  email: "",
  rules: DEFAULT_TEXT_RULES,
  cleanupLevel: "off",
  cleanupSeconds: 2.5,
  cleanupLanguages: [],
  translateTo: "",
  translateWith: "text",
  appStyles: DEFAULT_APP_STYLES,
  textSource: "ollama",
  textAddress: "",
  textModel: "",
  textKeepMinutes: 10,
  transforms: [],
  summaryTemplates: [],
  transformLanguage: "en",
  editInstruction: "",
  micReadySeconds: 30,
  tailMs: 250,
  stopAfterSilence: 120,
  longestDictation: 30,
  quietVoice: false,
  languages: [],
  keepDictations: "all",
  freeModelAfter: 0,
  callReminder: false,
  longestCall: 120,
  callAgreementRead: false,
  assistantReads: false,
  assistantAdds: false,
  assistantSees: false,
  spokenStart: false,
  spokenStartWords: "Hey Sonolect",
  spokenStartLearned: [],
  spokenStartOpens: "dictation",
  spokenStartPause: 3,
};

/** What is done with a word that the user corrected. */
export const LEARN_WORDS = ["learn", "ask", "off"] as const;
export type LearnWords = (typeof LEARN_WORDS)[number];

/** Settings as an earlier version saved them, or put them in a file. */
export const inTodaysWords = (
  saved: Record<string, unknown>,
): Record<string, unknown> =>
  typeof saved.learnWords === "boolean"
    ? { ...saved, learnWords: saved.learnWords ? "learn" : "off" }
    : saved;

/** The settings that are one of a few words. */
const CHOICES: Record<string, readonly unknown[] | undefined> = {
  tapToLock: ["tap", "doubleTap", "off"] satisfies TapToLock[],
  typingSpeed: TYPING_SPEEDS,
  cleanupLevel: CLEANUP_LEVELS,
  cleanupSeconds: CLEANUP_SECONDS,
  translateWith: TRANSLATE_WITH,
  textSource: TEXT_SOURCES,
  textKeepMinutes: KEEP_MINUTES,
  mediaWhileDictating: ["off", "pause", "mute"] satisfies MediaWhileDictating[],
  keepDictations: KEEP_DICTATIONS,
  bubbleText: BUBBLE_TEXTS,
  learnWords: LEARN_WORDS,
  longestCall: CALL_LENGTHS,
  spokenStartOpens: SPOKEN_START_OPENS,
  spokenStartPause: SPOKEN_START_PAUSES,
};

/** Reads each setting by itself: a damaged one does not take the others along. */
export function parseDictationSettings(raw: string | null): DictationSettings {
  let saved: Record<string, unknown> = {};
  try {
    const value: unknown = JSON.parse(raw ?? "{}");
    if (value && typeof value === "object")
      saved = inTodaysWords(value as Record<string, unknown>);
  } catch {
    // Damaged as a whole: the defaults.
  }
  // What is not of the kind it should be was not saved by this app.
  const fits = (name: string, usual: unknown) =>
    typeof saved[name] === typeof usual &&
    (CHOICES[name]?.includes(saved[name]) ?? true);
  return {
    ...(Object.fromEntries(
      Object.entries(DEFAULT_DICTATION_SETTINGS).map(([name, usual]) => [
        name,
        fits(name, usual) ? saved[name] : usual,
      ]),
    ) as DictationSettings),
    holdMs:
      typeof saved.holdMs === "number" && Number.isFinite(saved.holdMs)
        ? Math.min(LONGEST_HOLD_MS, Math.max(SHORTEST_HOLD_MS, saved.holdMs))
        : HOLD_MS,
    editInstruction:
      typeof saved.editInstruction === "string"
        ? saved.editInstruction.trim().slice(0, LONGEST_PROMPT)
        : "",
    pasteWhere: saved.pasteWhere === "current" ? "current" : "start",
    appRules: parseAppRules(saved.appRules),
    rules: parseTextRules(saved.rules),
    cleanupLanguages: Array.isArray(saved.cleanupLanguages)
      ? saved.cleanupLanguages.filter((code) => typeof code === "string")
      : [],
    appStyles: parseAppStyles(saved.appStyles),
    transforms: parseOwnTransforms(saved.transforms),
    summaryTemplates: parseSummaryTemplates(saved.summaryTemplates),
    spokenStartWords:
      typeof saved.spokenStartWords === "string" &&
      saved.spokenStartWords.trim() &&
      saved.spokenStartWords.length <= LONGEST_WORDS
        ? saved.spokenStartWords.trim()
        : DEFAULT_DICTATION_SETTINGS.spokenStartWords,
    spokenStartLearned: Array.isArray(saved.spokenStartLearned)
      ? saved.spokenStartLearned
          .filter(
            (text): text is string =>
              typeof text === "string" && text.length <= LONGEST_WORDS,
          )
          .slice(0, MOST_LEARNED)
      : [],
    languages: parseMyLanguages(
      saved.languages,
      STT_LANGUAGES.map(({ code }) => code),
    ),
  };
}

export const useDictationSettings = create<DictationSettings>(() =>
  loadWhole(SETTINGS_KEYS.dictation, parseDictationSettings),
);

export function changeDictationSettings(change: Partial<DictationSettings>) {
  useDictationSettings.setState(change);
  saveSettings(
    SETTINGS_KEYS.dictation,
    JSON.stringify(useDictationSettings.getState()),
  );
}
