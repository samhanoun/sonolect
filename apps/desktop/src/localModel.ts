import { create } from "zustand";
import { languageOfTag } from "./sttLanguages";

/**
 * The speech model in use on this computer, and what it cannot do. Whisper
 * hears every language and can be told which one, and words to expect. Others
 * cannot, and then no setting should look as if they could.
 */

export type LocalModel = {
  path: string;
  ready: boolean;
  /** The languages it hears; null for all of them. */
  languages: readonly string[] | null;
  /** Whether it takes a language to listen for and words to expect. */
  takesHints: boolean;
  /** Whether it can write down in English what is said in any language. */
  translates?: boolean;
  /** How large a Whisper model is, as the number of its layers. */
  layers?: number;
};

/** What was last seen of it; undefined when it could not be looked at. */
export const useLocalModel = create<{ model: LocalModel | undefined }>(() => ({
  model: undefined,
}));

/** Which of these languages a model does not hear. */
export const unheard = (
  { languages }: { languages?: readonly string[] | null },
  spoken: readonly string[],
): string[] =>
  languages ? spoken.filter((code) => !languages.includes(code)) : [];

/** The languages somebody uses: the one of the dictation, and those of theirs. */
export const spokenLanguages = (
  sttLanguage: string,
  mine: readonly string[],
): string[] => [
  ...new Set(sttLanguage === "auto" ? mine : [sttLanguage, ...mine]),
];

/**
 * Whether a model that hears some languages only is one to recommend: it has
 * to hear all that are spoken. Until any was chosen, those of the system tell.
 */
export function hearsAll(
  model: { languages?: readonly string[] | null } | undefined,
  spoken: readonly string[],
  system: readonly string[],
): boolean {
  if (!model?.languages) return false;
  const all = spoken.length ? spoken : system.map(languageOfTag);
  return all.length > 0 && unheard(model, all).length === 0;
}

/**
 * Whether a dictation is in vain with this model: the language of it was
 * chosen, or it can only be one of some, and the model hears none of them.
 */
export const hearsNothingOf = (
  model: LocalModel,
  sttLanguage: string,
  mine: readonly string[],
): boolean => {
  const spoken = sttLanguage === "auto" ? mine : [sttLanguage];
  return spoken.length > 0 && unheard(model, spoken).length === spoken.length;
};
