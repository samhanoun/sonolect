import { create } from "zustand";
import type { SpokenText } from "./dictationText";
import type { LocaleKeys } from "./i18n";
import { nativeProviderCall } from "./providerSettings";

/** A program of the user's own, for dictations or for what is selected. */
export type OwnProgram = {
  id: string;
  path: string;
  /** Each dictation goes through it. One at most. */
  each: boolean;
  /** Whether it is still there. */
  found: boolean;
  /** Whether the file is another one than was chosen. It does not run then. */
  changed: boolean;
};

/** The native side takes no more. */
export const MOST_OWN_PROGRAMS = 5;

export type OwnProblem =
  | { how: "notStarted" | "failed"; what: string }
  | { how: "slow" | "unusable" | "changed" };
export type OwnAnswer = { how: "text"; what: string } | OwnProblem;

/** What it is told about a dictation, besides the text. */
export type AboutDictation = {
  language?: string | undefined;
  app?: string | undefined;
};

/** The programs there are, for the settings and the menu of the bubble. */
export const useOwnPrograms = create<{ programs: readonly OwnProgram[] }>(
  () => ({ programs: [] }),
);

/** Every change is answered with the list as it is then. */
async function programs(command: string, args?: Record<string, unknown>) {
  const now = await nativeProviderCall<OwnProgram[] | null>(command, args);
  useOwnPrograms.setState({ programs: now ?? [] });
}

/** With `look`, also whether the files are still those that were chosen. */
export const loadOwnPrograms = (look = false) =>
  programs("own_program_state", { look });

/** `kind` is what the file dialog calls programs. */
export const chooseOwnProgram = (kind: string) =>
  programs("own_program_choose", { kind });

/** It may run as it is now. */
export const acceptOwnProgram = (id: string) =>
  programs("own_program_accept", { id });

/** Each dictation goes through this one, or through none. */
export const chooseForEach = (id: string | null) =>
  programs("own_program_each", { id });

export const forgetOwnProgram = (id: string) =>
  programs("own_program_forget", { id });

/** The file name: what a menu has room for. */
export const programName = ({ path }: Pick<OwnProgram, "path">) =>
  path.split(/[\\/]/).at(-1) || path;

/** Null when there is none: the one for each dictation, or that of `id`. */
export const askOwnProgram = (
  text: string,
  { language = "", app = "" }: AboutDictation = {},
  id?: string,
) =>
  nativeProviderCall<OwnAnswer | null>("own_program_run", {
    text,
    language,
    into: app,
    ...(id === undefined ? {} : { id }),
  });

/**
 * The dictation as the user's program gives it back. Whatever goes wrong, it
 * stays as it was: nothing that was said is lost.
 */
export async function throughOwnProgram(
  spoken: SpokenText,
  about: AboutDictation,
  ask: typeof askOwnProgram = askOwnProgram,
): Promise<{
  spoken: SpokenText;
  problem?: OwnProblem;
  ran?: true;
  /** It gave another text back. */
  changed?: true;
}> {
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
  if (answer.how !== "text") return { spoken, problem: answer, ran: true };
  if (answer.what === said) return { spoken, ran: true };
  const start = spoken.text.indexOf(said);
  // Where the cursor was to go is no longer known.
  const { cursorAt: _, ...rest } = spoken;
  return {
    ran: true,
    changed: true,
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
  changed: "bubble.ownProgram.changed",
};
