/**
 * What the reader itself says when something goes wrong; the native commands
 * bring their own sentences. The words come from the `reader.problem.*` keys
 * of the locales. Without such a key, the English sentence is shown.
 */
import { getT, type LocaleKeys } from "../i18n";

const SENTENCES = {
  noVoice:
    "No voice on this computer speaks the language of this document. Choose another one, or add a voice to your system.",
  badSpeech: "The voice sent a sound that cannot be read.",
  sound: "The sound of this sentence could not be played.",
  exportVoice:
    "An online voice cannot be exported. Choose a voice of this computer.",
};

/** The sentence for a problem; `english` for one that is not listed here. */
export function problemText(code: keyof typeof SENTENCES): string;
export function problemText(code: string, english: string): string;
export function problemText(code: string, english?: string): string {
  const key = `reader.problem.${code}`;
  const text = getT()(key as LocaleKeys);
  // An unknown key comes back as it is.
  if (text !== key) return text;
  return english ?? SENTENCES[code as keyof typeof SENTENCES];
}
