/** The keys of the reading page. */
export type ReaderShortcut =
  | "toggle"
  | "nextSentence"
  | "previousSentence"
  | "nextParagraph"
  | "previousParagraph"
  | "nextChapter"
  | "previousChapter"
  | "faster"
  | "slower"
  | "backToVoice";

export type ReaderKey = Pick<
  KeyboardEvent,
  "key" | "shiftKey" | "ctrlKey" | "metaKey" | "altKey"
>;

/** What a key does, wherever it is pressed: see `isTaken`. */
export function shortcutFor(event: ReaderKey): ReaderShortcut | null {
  const { key, shiftKey, altKey } = event;
  const control = event.ctrlKey || event.metaKey;
  // AltGr counts as Ctrl and Alt together: it only writes characters.
  if (altKey) return null;
  if (key === "ArrowRight" || key === "ArrowLeft") {
    const next = key === "ArrowRight";
    if (control && shiftKey) return null;
    if (control) return next ? "nextChapter" : "previousChapter";
    if (shiftKey) return next ? "nextParagraph" : "previousParagraph";
    return next ? "nextSentence" : "previousSentence";
  }
  if (control) return null;
  // Shift is part of ">" on some keyboards.
  if (key === ">") return "faster";
  if (key === "<") return "slower";
  if (shiftKey) return null;
  if (key === " ") return "toggle";
  return key === "r" ? "backToVoice" : null;
}

const FIELDS = "input, textarea, select, [contenteditable]";
/** Panels and dialogs keep their own keys. */
const APART = "dialog, .reader-flyout-panel";
const BUTTONS = "button, a, summary";

/** Whether a key belongs to where it is pressed, and not to the reader. */
export function isTaken(
  target: Pick<Element, "closest"> | null,
  key: string,
): boolean {
  if (!target) return false;
  if (target.closest(`${FIELDS}, ${APART}`)) return true;
  // Space presses the button that has the focus.
  return key === " " && target.closest(BUTTONS) !== null;
}
