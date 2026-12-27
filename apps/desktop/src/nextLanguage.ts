/**
 * Goes from one language of the user to the next with a shortcut, and says
 * for a moment which one it is now.
 */
import { create } from "zustand";
import { useDictationSettings } from "./dictationSettings";
import { getLanguageByCode } from "./sttLanguages";
import { useDesktopStore } from "./store/appStore";

/** How long the bubble shows the new language. */
const SHOWN_MS = 2200;

/**
 * The language after `now`: "auto", which finds out which of them is spoken,
 * and then each of the user's. Undefined when there is only one to choose.
 */
export function languageAfter(
  now: string,
  mine: readonly string[],
): string | undefined {
  const all = mine.length > 1 ? ["auto", ...mine] : mine;
  const next = all[(all.indexOf(now) + 1) % all.length];
  return next === now ? undefined : next;
}

/**
 * The dictation language, once those of the user are `after` and no longer
 * `before`. A single one was fixed for them, for there was nothing to find
 * out (see the first steps). With several there is.
 */
export function languageForMine(
  now: string,
  before: readonly string[],
  after: readonly string[],
): string {
  return before.length === 1 && before[0] === now && after.length > 1
    ? "auto"
    : now;
}

/** What was just chosen; "" when the user has no languages to go through. */
export const useLanguageChange = create<{ chosen: string | undefined }>(() => ({
  chosen: undefined,
}));

let timer: ReturnType<typeof setTimeout> | undefined;

function show(chosen: string) {
  useLanguageChange.setState({ chosen });
  clearTimeout(timer);
  timer = setTimeout(
    () => useLanguageChange.setState({ chosen: undefined }),
    SHOWN_MS,
  );
}

/** Chooses one from outside, where nothing else shows which one it is now. */
export function chooseLanguage(code: string): void {
  useDesktopStore.getState().setSttLanguage(code);
  show(code);
}

/** Chooses it for the next dictation, and returns it. */
export function chooseNextLanguage(): string {
  const { sttLanguage, setSttLanguage } = useDesktopStore.getState();
  const mine = useDictationSettings
    .getState()
    .languages.filter((code) => getLanguageByCode(code));
  const next = languageAfter(sttLanguage, mine);
  if (next) setSttLanguage(next);
  const chosen = mine.length ? (next ?? sttLanguage) : "";
  show(chosen);
  return chosen;
}
