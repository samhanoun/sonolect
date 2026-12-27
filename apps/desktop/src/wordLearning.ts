/** Puts the words a user corrects after a dictation in the dictionary. */
import { create } from "zustand";
import { followCorrections, type Watch } from "./appText";
import { useDictationSettings } from "./dictationSettings";
import { withWord, withoutWords } from "./dictionaryForms";
import { wordsToLearn, type LearnedWord } from "./learnWords";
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
    const { dictionaryEntries, setDictionaryEntries } =
      useDesktopStore.getState();
    setDictionaryEntries(
      // A word learned half typed goes again.
      next.reduce(withWord, withoutWords(dictionaryEntries, added)),
    );
    added = next;
    useLearnedWords.setState({ words: next });
  };
  stopFollowing = followCorrections(pasted, known, learn, watch);
}

/** Takes the words of the last correction out of the dictionary again. */
export function forgetLearnedWords() {
  // First, because it may still have something to tell.
  stop();
  const { dictionaryEntries, setDictionaryEntries } =
    useDesktopStore.getState();
  setDictionaryEntries(
    withoutWords(dictionaryEntries, useLearnedWords.getState().words),
  );
  useLearnedWords.setState({ words: [] });
}

/** A transcript with its parts, before or after it was corrected. */
type Corrected = {
  transcript: string | null;
  segments?: readonly { startMs: number; text: string }[] | undefined;
};

/**
 * What the corrections of a transcript teach, part by part: a long one is
 * corrected here and there, and most of its parts are as they were.
 */
export function wordsCorrected(
  before: Corrected,
  after: Corrected,
): LearnedWord[] {
  const known = useDesktopStore.getState().dictionaryEntries;
  const was = new Map(
    before.segments?.map(({ startMs, text }) => [Math.round(startMs), text]),
  );
  // An imported text has no times: its parts cannot be told apart by them.
  if (!before.segments?.length || was.size < before.segments.length)
    return wordsToLearn(before.transcript ?? "", after.transcript ?? "", known);
  const found = new Map<string, LearnedWord>();
  for (const { startMs, text } of after.segments ?? []) {
    const old = was.get(Math.round(startMs));
    if (old === undefined || old.trim() === text.trim()) continue;
    for (const word of wordsToLearn(old, text, known))
      found.set(word.spoken.toLowerCase(), word);
  }
  return [...found.values()];
}

/**
 * Learns from a transcript that was corrected in the Studio, if the user
 * wants that. Gives the words that were new, and what takes them back.
 */
export function learnFromTranscript(
  before: Corrected,
  after: Corrected,
): { words: string[]; undo: () => void } | undefined {
  if (!useDictationSettings.getState().learnWords) return undefined;
  const added = wordsCorrected(before, after).flatMap(
    (word) => normalizeDictionaryEntry(word) ?? [],
  );
  if (!added.length) return undefined;
  const { dictionaryEntries, setDictionaryEntries } =
    useDesktopStore.getState();
  setDictionaryEntries(added.reduce(withWord, dictionaryEntries));
  return {
    words: [...new Set(added.map(({ replacement }) => replacement))],
    undo: () => {
      const { dictionaryEntries, setDictionaryEntries } =
        useDesktopStore.getState();
      setDictionaryEntries(withoutWords(dictionaryEntries, added));
    },
  };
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
    if (useDictationSettings.getState().learnWords && !outcome.secret)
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
