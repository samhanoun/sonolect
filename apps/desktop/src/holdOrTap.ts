import type { ShortcutPress } from "./desktopNative";

/**
 * What a short press of the hold key does. tap: goes on listening until the
 * next press. doubleTap: only when pressed twice. off: nothing more than
 * holding it that briefly.
 */
export type TapToLock = "tap" | "doubleTap" | "off";

/** A press shorter than this is a tap, unless the user chose another time. */
export const HOLD_MS = 300;
export const SHORTEST_HOLD_MS = 150;
/** Short enough for one word that is said while the key is held. */
export const LONGEST_HOLD_MS = 800;
/** The second tap of two follows the first within this time. */
export const DOUBLE_TAP_MS = 500;
/** After this long, another key no longer makes the press something else. */
const DECIDED_MS = 1000;

export type HoldActions = {
  /** Starts listening, or as soon as the last dictation is done. */
  start: () => void;
  /** Whether what `start` began still goes on. */
  running: () => boolean;
  /** Goes on without the key being held. */
  keep: () => void;
  /** Ends and types what was said. */
  stop: () => void;
  /** Ends as if the key had not been pressed for `heldMs`. */
  discard: (heldMs: number) => void;
  tapToLock: () => TapToLock;
  /** From here on, a press is no longer a tap. */
  holdMs: () => number;
  now: () => number;
  /** Calls `job` later, unless the function returned is called before. */
  later: (job: () => void, ms: number) => () => void;
};

/**
 * One key that is held to talk, or tapped to go on listening. Holding starts
 * at once: whether it was a tap shows only when the key is let go.
 */
export function createHoldOrTap(actions: HoldActions) {
  let press:
    | {
        shortcut: string;
        atMs: number;
        /** When it arrived, for what is compared with other shortcuts. */
        arrivedMs: number;
        /** It started or goes on with a dictation, rather than ending one. */
        talks: boolean;
        second: boolean;
      }
    | undefined;
  /** Set between the two taps of a double tap. */
  let dropFirstTap: (() => void) | undefined;

  const down = (shortcut: string, atMs: number) => {
    // Another of its shortcuts is held already.
    if (press) return;
    const second = dropFirstTap !== undefined && actions.running();
    dropFirstTap?.();
    dropFirstTap = undefined;
    const talks = second || !actions.running();
    press = { shortcut, atMs, arrivedMs: actions.now(), talks, second };
    if (talks && !second) actions.start();
  };

  const up = (heldMs: number, talks: boolean, second: boolean) => {
    // It may have ended by itself, or with another key.
    if (!actions.running()) return;
    const lock = actions.tapToLock();
    if (!talks || heldMs >= actions.holdMs() || lock === "off") actions.stop();
    else if (lock === "doubleTap" && !second) {
      dropFirstTap = actions.later(() => {
        dropFirstTap = undefined;
        if (actions.running()) actions.discard(heldMs);
      }, DOUBLE_TAP_MS);
    } else actions.keep();
  };

  return {
    press(shortcut: string, { state, atMs }: ShortcutPress): void {
      if (state === "down") return down(shortcut, atMs);
      if (press?.shortcut !== shortcut) return;
      const { talks, second } = press;
      const heldMs = Math.max(atMs - press.atMs, 0);
      press = undefined;
      if (state === "up") up(heldMs, talks, second);
      else if (talks && actions.running()) actions.discard(heldMs);
    },
    /**
     * Another shortcut was pressed. If its keys include the ones held, this
     * was never meant to be a dictation.
     */
    interrupt(): void {
      if (!press || actions.now() - press.arrivedMs >= DECIDED_MS) return;
      const { talks } = press;
      press = undefined;
      if (talks && actions.running()) actions.discard(0);
    },
  };
}

/**
 * Tells how long keys are held, for who tries out what counts as a tap. A
 * combination counts from its last key to the first one that is let go, as the
 * shortcut does.
 */
export function createPressTimer(
  now: () => number,
  onPress: (press: "down" | number) => void,
) {
  const held = new Set<string>();
  let since: number | undefined;
  return {
    down(key: string): void {
      if (held.has(key)) return;
      held.add(key);
      since = now();
      onPress("down");
    },
    up(key: string): void {
      if (!held.delete(key) || since === undefined) return;
      const heldMs = now() - since;
      since = undefined;
      onPress(heldMs);
    },
    /** What is let go elsewhere is not seen here. */
    clear(): void {
      held.clear();
      since = undefined;
    },
  };
}
