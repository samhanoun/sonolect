import type { DictationPlace } from "./appText";
import type { DictationOutcome } from "./dictationBubble";
import type { Translator } from "./i18n";

/**
 * A dictation into a field that the app names as a password field leaves
 * nothing behind: no sound, no text, nowhere. A field that says nothing about
 * itself is a field like any other, for a dictation would be lost for a guess.
 */

/** Whether it began in such a field: then no file is ever made of it. */
export const beganInSecret = async (
  place: DictationPlace | undefined,
): Promise<boolean> => (await place?.atStart)?.secret === true;

/** Whether it began in such a field, or goes into one. */
export async function isSecret(
  place: DictationPlace | undefined,
  where: "start" | "current",
): Promise<boolean> {
  if (!place || place.fromLibrary) return false;
  if (await beganInSecret(place)) return true;
  const [goal, last] = await Promise.all([place.target, place.atStop]);
  // Pasted where it began, another window at the end does not matter.
  return (
    last?.secret === true &&
    (where === "current" || last.window === goal?.window)
  );
}

/** What became of it, without its text. */
export function withoutText(
  outcome: DictationOutcome,
  partly: boolean,
  t: Translator,
): DictationOutcome {
  if (!("text" in outcome)) return outcome;
  const note = t(partly ? "bubble.secret.partly" : "bubble.secret.done");
  return {
    ...outcome,
    text: "",
    secret: true,
    // How to paste it matters more.
    ...(outcome.kind === "inserted" || partly ? { note } : {}),
  };
}
