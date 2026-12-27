import { create } from "zustand";
import { sayInBubble, unsay } from "./bubbleMessages";
import { isMacPlatform } from "./desktopNative";
import { displayAccelerator } from "./dictationBubble";
import { getT, type Translator } from "./i18n";
import { shortcutKeyNames } from "./shortcuts";

/**
 * Shortcuts that another program has taken. A toast in the window tells who
 * looks at it; this is for a Sonolect in the tray, as after the start with
 * Windows. The bubble says it once, the tray for as long as it is so.
 */

/** What the user knows about each: told by the bubble, or looked at. */
type Known = Readonly<Record<string, "told" | "seen">>;

/** Over a restart too: a program that starts with Windows takes it each time. */
export const SHORTCUTS_TAKEN_KEY = "sonolect.shortcutsTaken";

function read(): Known {
  try {
    const kept: unknown = JSON.parse(
      localStorage.getItem(SHORTCUTS_TAKEN_KEY) ?? "{}",
    );
    return kept && typeof kept === "object"
      ? (Object.fromEntries(
          Object.entries(kept).filter(([, how]) =>
            ["told", "seen"].includes(String(how)),
          ),
        ) as Known)
      : {};
  } catch {
    return {};
  }
}

function keep(known: Known): void {
  try {
    if (Object.keys(known).length)
      localStorage.setItem(SHORTCUTS_TAKEN_KEY, JSON.stringify(known));
    else localStorage.removeItem(SHORTCUTS_TAKEN_KEY);
  } catch {
    // It is said again after the next start.
  }
}

export const useShortcutTrouble = create<{
  taken: readonly string[];
  known: Known;
}>(() => ({ taken: [], known: read() }));

const keysOf = (accelerators: readonly string[], t: Translator) =>
  accelerators
    .map((accelerator) =>
      displayAccelerator(accelerator, isMacPlatform(), shortcutKeyNames(t)),
    )
    .join(", ");

/** What the tray says about it. `mark`: the user has not looked at it yet. */
export function shortcutTrouble(
  t: Translator,
): { keys: string; mark: boolean } | undefined {
  const { taken, known } = useShortcutTrouble.getState();
  if (!taken.length) return undefined;
  return {
    keys: keysOf(taken, t),
    mark: taken.some((accelerator) => known[accelerator] !== "seen"),
  };
}

function know(accelerators: readonly string[], how: "told" | "seen"): void {
  const { known } = useShortcutTrouble.getState();
  const next = { ...known };
  for (const accelerator of accelerators) next[accelerator] = how;
  keep(next);
  useShortcutTrouble.setState({ known: next });
}

/** Another program has it. `inFront`: a toast said so to who looks at it. */
export function shortcutIsTaken(accelerator: string, inFront: boolean): void {
  const { taken, known } = useShortcutTrouble.getState();
  if (!taken.includes(accelerator))
    useShortcutTrouble.setState({ taken: [...taken, accelerator] });
  if (known[accelerator]) return;
  know([accelerator], "told");
  if (inFront) return;
  sayInBubble("shortcutTaken", {
    keys: keysOf(useShortcutTrouble.getState().taken, getT()),
  });
}

/** It works, or nobody wants it any more. */
export function shortcutIsFine(accelerator: string, works: boolean): void {
  const { taken, known } = useShortcutTrouble.getState();
  if (taken.includes(accelerator)) {
    const left = taken.filter((one) => one !== accelerator);
    useShortcutTrouble.setState({ taken: left });
    if (!left.length) unsay("shortcutTaken");
  }
  if (!works || !known[accelerator]) return;
  // Should it be taken once more, that is news.
  const next = { ...known };
  delete next[accelerator];
  keep(next);
  useShortcutTrouble.setState({ known: next });
}

/** The user looks at the shortcuts. */
export function shortcutTroubleSeen(): void {
  const { taken, known } = useShortcutTrouble.getState();
  if (taken.some((accelerator) => known[accelerator] !== "seen"))
    know(taken, "seen");
  unsay("shortcutTaken");
}
