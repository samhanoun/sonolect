/**
 * How long the text models took to answer in the assistant, measured on this
 * computer. Only names of models and times are kept, and only here.
 */
import { create } from "zustand";
import { loadSettings, saveSettings, SETTINGS_KEYS } from "./persistence";
import type { TextModelChoice } from "./textEngine";

/** So many answers count: what the computer did last month does not. */
const LAST = 9;
/** One or two say little: the first one waits for the model to load. */
const ENOUGH = 3;
const MOST_MODELS = 12;

type Paces = Record<string, number[]>;
type Model = Pick<TextModelChoice, "source" | "model">;

const nameOf = ({ source, model }: Model) => `${source} ${model}`;

export function parsePaces(saved: string | null): Paces {
  try {
    const read: unknown = JSON.parse(saved ?? "{}");
    if (!read || typeof read !== "object" || Array.isArray(read)) return {};
    return Object.fromEntries(
      Object.entries(read)
        .filter(
          (entry): entry is [string, number[]] =>
            Array.isArray(entry[1]) &&
            entry[1].every((ms) => Number.isFinite(ms) && ms > 0),
        )
        .slice(-MOST_MODELS)
        .map(([name, times]) => [name, times.slice(-LAST)]),
    );
  } catch {
    return {};
  }
}

export const useAnswerPace = create<Paces>(() =>
  parsePaces(loadSettings(SETTINGS_KEYS.answerPace)),
);

/** An answer that ran to its end, from the question to the last word. */
export function noteAnswer(model: Model, ms: number): void {
  if (!(ms > 0)) return;
  const name = nameOf(model);
  const { [name]: before = [], ...others } = useAnswerPace.getState();
  // The model that was used last is the last to be forgotten.
  const kept = Object.entries(others).slice(1 - MOST_MODELS);
  const paces = {
    ...Object.fromEntries(kept),
    [name]: [...before, Math.round(ms)].slice(-LAST),
  };
  useAnswerPace.setState(paces, true);
  saveSettings(SETTINGS_KEYS.answerPace, JSON.stringify(paces));
}

/** What an answer of this model usually takes, once enough were measured. */
export function usualMs(paces: Paces, model: Model): number | undefined {
  const times = paces[nameOf(model)] ?? [];
  if (times.length < ENOUGH) return undefined;
  return [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)];
}

/** "12 seconds", as exact as such a guess can be. */
export function roughly(ms: number, locale: string): string {
  const seconds = ms / 1000;
  const [value, unit] =
    seconds >= 90
      ? [Math.round(seconds / 60), "minute"]
      : seconds >= 20
        ? [Math.round(seconds / 5) * 5, "second"]
        : [Math.max(1, Math.round(seconds)), "second"];
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: unit as string,
    unitDisplay: "long",
  }).format(value as number);
}
