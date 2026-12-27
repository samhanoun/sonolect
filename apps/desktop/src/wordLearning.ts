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

/**
 * What the last correction taught, for as long as it can be taken back. With
 * `asks` it is not in the dictionary yet: the user is asked.
 */
export const useLearnedWords = create<{
  words: DictionaryEntry[];
  asks: boolean;
}>(() => ({ words: [], asks: false }));

let stopFollowing: ReturnType<typeof followCorrections> | undefined;

function stop(unheard = false) {
  stopFollowing?.(unheard);
  stopFollowing = undefined;
}

const nothingLearned = () =>
  useLearnedWords.setState({ words: [], asks: false });

/** Puts words in the dictionary, in the place of those of a moment ago. */
function putIn(
  words: readonly DictionaryEntry[],
  before: readonly DictionaryEntry[] = [],
) {
  const { dictionaryEntries, setDictionaryEntries } =
    useDesktopStore.getState();
  setDictionaryEntries(
    words.reduce(withWord, withoutWords(dictionaryEntries, before)),
  );
}

const asEntry = ({ spoken, replacement }: LearnedWord) =>
  normalizeDictionaryEntry({ spoken, replacement, learned: true }) ?? [];

function learnFrom(pasted: string, asks: boolean, watch?: Watch) {
  const known = useDesktopStore.getState().dictionaryEntries;
  let found: DictionaryEntry[] = [];
  const learn = (words: LearnedWord[]) => {
    const next = words.flatMap(
      (word) =>
        found.find(
          (entry) =>
            entry.spoken === word.spoken &&
            entry.replacement === word.replacement,
        ) ?? asEntry(word),
    );
    // A word learned half typed goes again.
    if (!asks) putIn(next, found);
    found = next;
    useLearnedWords.setState({ words: next, asks });
  };
  stopFollowing = followCorrections(pasted, known, learn, watch);
}

/** The user wants the words the bubble asks about. */
export function rememberLearnedWords() {
  // First, because it may still have something to tell.
  stop();
  const { words, asks } = useLearnedWords.getState();
  if (!asks) return;
  putIn(words);
  useLearnedWords.setState({ asks: false });
}

/** Takes the words of the last correction out of the dictionary again. */
export function forgetLearnedWords() {
  stop();
  const { words, asks } = useLearnedWords.getState();
  if (!asks) putIn([], words);
  nothingLearned();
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

/** Words of a transcript that are in the dictionary now, or could be. */
export type WordsLearned = {
  words: string[];
} & (
  | { undo: () => void; remember?: undefined }
  | { remember: () => WordsLearned; undo?: undefined }
);

/**
 * Learns from a transcript that was corrected in the Studio, as the user
 * wants it: at once, with what takes the words back, or after a question.
 */
export function learnFromTranscript(
  before: Corrected,
  after: Corrected,
): WordsLearned | undefined {
  const { learnWords } = useDictationSettings.getState();
  if (learnWords === "off") return undefined;
  const found = wordsCorrected(before, after).flatMap(asEntry);
  if (!found.length) return undefined;
  const words = [...new Set(found.map(({ replacement }) => replacement))];
  const remember = (): WordsLearned => {
    putIn(found);
    return { words, undo: () => putIn([], found) };
  };
  return learnWords === "ask" ? { words, remember } : remember();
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
      nothingLearned();
    }
    const outcome = state.dictationOutcome;
    if (outcome === before.dictationOutcome || outcome?.kind !== "inserted")
      return;
    stop();
    const { learnWords } = useDictationSettings.getState();
    if (learnWords !== "off" && !outcome.secret)
      learnFrom(outcome.text, learnWords === "ask", watch);
  });
  // Switched off, it reads and learns nothing from that moment on.
  const offSettings = useDictationSettings.subscribe(({ learnWords }) => {
    if (learnWords === "off") stop(true);
  });
  return () => {
    off();
    offSettings();
    stop();
  };
}
