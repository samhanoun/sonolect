/** Puts the words a user corrects after a dictation in the dictionary. */
import { create } from "zustand";
import { followCorrections, type Watch } from "./appText";
import { useDictationSettings } from "./dictationSettings";
import type { LearnedWord } from "./learnWords";
import { useDesktopStore } from "./store/appStore";
import {
  normalizeDictionaryEntry,
  type DictionaryEntry,
} from "./wisprWorkflow";

/** What the last correction taught, for as long as it can be taken back. */
export const useLearnedWords = create<{ words: DictionaryEntry[] }>(() => ({
  words: [],
}));

let stopFollowing: ReturnType<typeof followCorrections> | undefined;

function stop(unheard = false) {
  stopFollowing?.(unheard);
  stopFollowing = undefined;
}

function learnFrom(pasted: string, watch?: Watch) {
  const known = useDesktopStore.getState().dictionaryEntries;
  let added: DictionaryEntry[] = [];
  const learn = (words: LearnedWord[]) => {
    const next = words.flatMap(
      ({ spoken, replacement }) =>
        added.find(
          (entry) =>
            entry.spoken === spoken && entry.replacement === replacement,
        ) ??
        normalizeDictionaryEntry({ spoken, replacement }) ??
        [],
    );
    // A word learned half typed goes again.
    const before = new Set(added.map(({ id }) => id));
    const { dictionaryEntries, setDictionaryEntries } =
      useDesktopStore.getState();
    setDictionaryEntries([
      ...dictionaryEntries.filter(({ id }) => !before.has(id)),
      ...next,
    ]);
    added = next;
    useLearnedWords.setState({ words: next });
  };
  stopFollowing = followCorrections(pasted, known, learn, watch);
}

/** Takes the words of the last correction out of the dictionary again. */
export function forgetLearnedWords() {
  // First, because it may still have something to tell.
  stop();
  const learned = new Set(useLearnedWords.getState().words.map(({ id }) => id));
  const { dictionaryEntries, setDictionaryEntries } =
    useDesktopStore.getState();
  setDictionaryEntries(dictionaryEntries.filter(({ id }) => !learned.has(id)));
  useLearnedWords.setState({ words: [] });
}

/**
 * Follows what becomes of each dictation, until the next one starts. Returns
 * what ends it.
 */
export function startWordLearning(watch?: Watch): () => void {
  const off = useDesktopStore.subscribe((state, before) => {
    const starts =
      state.recordingState === "requesting-permission" &&
      before.recordingState !== "requesting-permission";
    if (starts) {
      stop();
      useLearnedWords.setState({ words: [] });
    }
    const outcome = state.dictationOutcome;
    if (outcome === before.dictationOutcome || outcome?.kind !== "inserted")
      return;
    stop();
    if (useDictationSettings.getState().learnWords)
      learnFrom(outcome.text, watch);
  });
  // Switched off, it reads and learns nothing from that moment on.
  const offSettings = useDictationSettings.subscribe(({ learnWords }) => {
    if (!learnWords) stop(true);
  });
  return () => {
    off();
    offSettings();
    stop();
  };
}
