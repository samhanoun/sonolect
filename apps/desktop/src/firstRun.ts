import { useEffect } from "react";
import { create } from "zustand";
import { OFFERED_QUIET_AT, TOLD_TRAY_KEY, mayKnowTray } from "./bubbleMessages";
import { isTauriRuntime } from "./desktopNative";
import {
  LARGEST,
  PARAKEET,
  type ModelId,
  type SpeechModel,
} from "./modelInstall";
import { loadSettings, saveSettings } from "./persistence";
import { nativeProviderCall } from "./providerSettings";
import { SHORTCUTS_TAKEN_KEY } from "./shortcutTrouble";
import { useDesktopStore } from "./store/appStore";
import { languageOfTag } from "./sttLanguages";

/**
 * The first steps: what a new user goes through once, up to a dictation that
 * works. They can be left at any step and taken up again from the settings.
 */

/** The model comes early: it downloads while the other steps go on. */
export const FIRST_STEPS = [
  "language",
  "model",
  "microphone",
  "shortcut",
  "practice",
  "options",
] as const;
export type FirstStep = (typeof FIRST_STEPS)[number];

export type FirstRun = {
  /** Where the user is, or was. */
  step: FirstStep;
  /** What is known to work. A step can also be passed without. */
  done: FirstStep[];
  /** The user left before the end: it does not open by itself again. */
  left: boolean;
  finished: boolean;
  /** Home does not say any more that they wait. */
  dismissed: boolean;
};

export const FIRST_RUN_KEY = "sonolect.firstRun";

const isStep = (value: unknown): value is FirstStep =>
  FIRST_STEPS.some((step) => step === value);

/** What was saved, or null when the first steps were never begun. */
export function parseFirstRun(raw: string | null): FirstRun | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Partial<FirstRun> | null;
    if (!saved || !isStep(saved.step)) return null;
    const { done } = saved;
    return {
      step: saved.step,
      done: FIRST_STEPS.filter(
        (step) => Array.isArray(done) && done.includes(step),
      ),
      left: saved.left === true,
      finished: saved.finished === true,
      dismissed: saved.dismissed === true,
    };
  } catch {
    return null;
  }
}

/**
 * Whether the first steps open by themselves. Begun and not left, they do.
 * Without a trace of an earlier use here, "ask" the native side as well:
 * the recordings and the models are its own.
 */
export function atStart(facts: {
  app: boolean;
  saved: FirstRun | null;
  usedBefore: boolean;
}): "open" | "ask" | "no" {
  if (!facts.app) return "no";
  if (facts.saved)
    return facts.saved.finished || facts.saved.left ? "no" : "open";
  return facts.usedBefore ? "no" : "ask";
}

/** What is not known counts as used: nobody is asked twice for nothing. */
export const neverUsed = (
  recordings: readonly unknown[] | undefined,
  models: readonly Pick<SpeechModel, "installed">[] | undefined,
): boolean =>
  recordings?.length === 0 &&
  models !== undefined &&
  !models.some(({ installed }) => installed);

/**
 * The model to begin with. The largest hears best, and takes a tenth of a
 * second on a graphics card but several seconds on a processor. Parakeet
 * takes a fraction of a second there, for the languages it knows.
 */
export function recommendedModel(computer: {
  mac: boolean;
  /** A graphics card runs the model here. */
  card: boolean;
  /** What the processor does at once. */
  threads: number;
  /** Parakeet hears all languages that are spoken here. */
  parakeet: boolean;
}): ModelId {
  if (computer.mac || computer.card) return LARGEST;
  if (computer.parakeet) return PARAKEET;
  return computer.threads >= 8 ? "small-q8_0" : "base-q8_0";
}

/** The step after or before `step`, or undefined at the end. */
export const stepFrom = (step: FirstStep, by: 1 | -1): FirstStep | undefined =>
  FIRST_STEPS[FIRST_STEPS.indexOf(step) + by];

/**
 * The languages to begin with: those chosen before, or those of the system
 * that Sonolect knows.
 */
export function languagesToBegin(
  chosen: readonly string[],
  sttLanguage: string,
  system: readonly string[],
  known: readonly string[],
): string[] {
  if (chosen.length) return [...chosen];
  if (sttLanguage !== "auto") return [sttLanguage];
  const codes = system.map(languageOfTag);
  return [...new Set(codes)].filter((code) => known.includes(code));
}

const LOUD = 0.45;
const BLOCKS = 5;
/**
 * Tells a voice from a click: calls for some blocks of sound (about 60 ms
 * each) that are loud enough, where `position` is that of the level meter.
 */
export function createHearing(): (position: number) => boolean {
  let heard = 0;
  return (position) => {
    heard = position >= LOUD ? heard + 1 : Math.max(0, heard - 0.5);
    return heard >= BLOCKS;
  };
}

const BEGIN: FirstRun = {
  step: FIRST_STEPS[0],
  done: [],
  left: false,
  finished: false,
  dismissed: false,
};

/** Sonolect notes these by itself, also when nobody has opened it yet. */
const OWN_NOTES: readonly string[] = [
  TOLD_TRAY_KEY,
  SHORTCUTS_TAKEN_KEY,
  OFFERED_QUIET_AT,
];

/** Whether somebody has set or done something in Sonolect here before. */
export const showsUse = (keys: readonly string[]): boolean =>
  keys.some((key) => key.startsWith("sonolect.") && !OWN_NOTES.includes(key));

function usedBefore(): boolean {
  try {
    return showsUse(Object.keys(localStorage));
  } catch {
    return true;
  }
}

// Read when the app loads, before the first click saves anything.
const saved = parseFirstRun(loadSettings(FIRST_RUN_KEY));
const start = atStart({
  app: isTauriRuntime(),
  saved,
  usedBefore: usedBefore(),
});

export const useFirstRun = create<FirstRun & { deciding: boolean }>(() => ({
  ...(saved ?? BEGIN),
  /** It is not known yet whether the first steps open: nothing is shown. */
  deciding: start !== "no",
}));

/** Saves where the user is. Only for something they did. */
export function keepFirstRun(change: Partial<FirstRun> = {}): void {
  useFirstRun.setState(change);
  const { step, done, left, finished, dismissed } = useFirstRun.getState();
  saveSettings(
    FIRST_RUN_KEY,
    JSON.stringify({ step, done, left, finished, dismissed }),
  );
}

export function stepDone(step: FirstStep): void {
  const { done } = useFirstRun.getState();
  if (!done.includes(step))
    keepFirstRun({
      done: FIRST_STEPS.filter((one) => one === step || done.includes(one)),
    });
}

/**
 * Whether Home says that the first steps wait. Not to somebody who dictates
 * all the same: Sonolect works for them.
 */
export const waitsAtHome = (
  { left, finished, dismissed }: Omit<FirstRun, "step" | "done">,
  recordings: number,
): boolean => left && !finished && !dismissed && recordings < 3;

/** Opens them where they were left, or from the start once they were done. */
export function openFirstSteps(): void {
  useFirstRun.setState(({ finished }) =>
    // Whoever went through them once is not reminded of the second time.
    finished ? { ...BEGIN, dismissed: true } : { left: false },
  );
  useDesktopStore.getState().setActiveView("onboarding");
}

/** The native side has a moment to answer: Sonolect must open all the same. */
const PATIENCE_MS = 2000;

async function neverUsedHere(): Promise<boolean> {
  const answers = Promise.all([
    nativeProviderCall<unknown[]>("list_local_captures"),
    nativeProviderCall<SpeechModel[]>("list_local_models"),
  ]).then(
    ([recordings, models]) => neverUsed(recordings, models),
    () => false,
  );
  const late = new Promise<boolean>((resolve) =>
    setTimeout(() => resolve(false), PATIENCE_MS),
  );
  return await Promise.race([answers, late]);
}

let decided: Promise<void> | undefined;
async function decide(): Promise<void> {
  const open = start === "open" || (start === "ask" && (await neverUsedHere()));
  mayKnowTray(open, globalThis.localStorage);
  if (open) useDesktopStore.getState().setActiveView("onboarding");
  useFirstRun.setState({ deciding: false });
}

/**
 * Opens the first steps on a computer where Sonolect was never used. True for
 * as long as that is being found out.
 */
export function useFirstStart(): boolean {
  useEffect(() => {
    if (start !== "no") decided ??= decide();
    else if (isTauriRuntime()) mayKnowTray(false, globalThis.localStorage);
    // However they are left, they do not come back by themselves.
    return useDesktopStore.subscribe(({ activeView }, before) => {
      if (
        before.activeView === "onboarding" &&
        activeView !== "onboarding" &&
        !useFirstRun.getState().finished
      )
        keepFirstRun({ left: true });
    });
  }, []);
  return useFirstRun((state) => state.deciding);
}
