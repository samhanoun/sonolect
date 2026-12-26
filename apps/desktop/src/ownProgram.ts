import type { SpokenText } from "./dictationText";
import type { LocaleKeys } from "./i18n";
import { nativeProviderCall } from "./providerSettings";

/** A program of the user's own that each dictation goes through. */
export type OwnProgram = {
  path: string;
  /** Whether it is still there. */
  found: boolean;
};

export type OwnProblem =
  { how: "notStarted" | "failed"; what: string } | { how: "slow" | "unusable" };
export type OwnAnswer = { how: "text"; what: string } | OwnProblem;

/** What it is told about a dictation, besides the text. */
export type AboutDictation = {
  language?: string | undefined;
  app?: string | undefined;
};

export const loadOwnProgram = () =>
  nativeProviderCall<OwnProgram | null>("own_program_state");

/** `kind` is what the file dialog calls programs. */
export const chooseOwnProgram = (kind: string) =>
  nativeProviderCall<OwnProgram | null>("own_program_choose", { kind });

export const forgetOwnProgram = () =>
  nativeProviderCall<void>("own_program_forget");

/** Null when no program was chosen. */
export const askOwnProgram = (
  text: string,
  { language = "", app = "" }: AboutDictation = {},
) =>
  nativeProviderCall<OwnAnswer | null>("own_program_run", {
    text,
    language,
    into: app,
  });

/**
 * The dictation as the user's program gives it back. Whatever goes wrong, it
 * stays as it was: nothing that was said is lost.
 */
export async function throughOwnProgram(
  spoken: SpokenText,
  about: AboutDictation,
  ask: typeof askOwnProgram = askOwnProgram,
): Promise<{ spoken: SpokenText; problem?: OwnProblem }> {
  // The spaces that fit it in at the cursor are none of its business.
  const said = spoken.text.trim();
  if (!said) return { spoken };
  let answer: OwnAnswer | null;
  try {
    answer = await ask(said, about);
  } catch (error) {
    const what = error instanceof Error ? error.message : String(error);
    answer = { how: "notStarted", what };
  }
  if (!answer) return { spoken };
  if (answer.how !== "text") return { spoken, problem: answer };
  if (answer.what === said) return { spoken };
  const start = spoken.text.indexOf(said);
  // Where the cursor was to go is no longer known.
  const { cursorAt: _, ...rest } = spoken;
  return {
    spoken: {
      ...rest,
      text:
        spoken.text.slice(0, start) +
        answer.what +
        spoken.text.slice(start + said.length),
    },
  };
}

export const OWN_PROBLEMS: Record<OwnProblem["how"], LocaleKeys> = {
  notStarted: "bubble.ownProgram.notStarted",
  failed: "bubble.ownProgram.failed",
  slow: "bubble.ownProgram.slow",
  unusable: "bubble.ownProgram.unusable",
};
