/**
 * The field of the assistant, while the user writes in it. What is dictated
 * then is a further question: Sonolect never pastes into its own windows, and
 * the app behind it is not where the cursor is.
 */
import type { DictationPlace } from "./appText";

let field: (() => DictationPlace | undefined) | undefined;

/** `place` says where a dictation goes from now on. Returns what ends that. */
export function askIn(place: () => DictationPlace | undefined): () => void {
  field = place;
  return () => {
    if (field === place) field = undefined;
  };
}

/** Where a dictation started now goes, if the user writes in that field. */
export const questionPlace = (): DictationPlace | undefined => field?.();
