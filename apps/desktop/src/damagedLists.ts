import { create } from "zustand";
import {
  SETTINGS_KEYS,
  clearSettings,
  holdSettings,
  loadSettings,
  releaseSettings,
  saveSettings,
} from "./persistence";

/**
 * What was saved and cannot be read any more. The next change writes over it,
 * so a copy is set aside first, and its page says so until the user has seen
 * to it. A copy is never written over by another.
 */
export type DamagedKind = "words" | "snippets" | "settings";

const KEYS: Record<DamagedKind, readonly string[]> = {
  words: [SETTINGS_KEYS.dictionaryEntries],
  snippets: [SETTINGS_KEYS.snippets],
  // Also the user's own transforms, the rules for apps and the styles.
  settings: [SETTINGS_KEYS.dictation, SETTINGS_KEYS.shortcuts],
};

const nameOf = (key: string, index: number) =>
  `${key}.damaged${index ? `.${index + 1}` : ""}`;

function copiesOf(key: string): string[] {
  const copies: string[] = [];
  for (;;) {
    const copy = loadSettings(nameOf(key, copies.length));
    if (copy === null) return copies;
    copies.push(copy);
  }
}

export type DamagedCopy = {
  key: string;
  raw: string;
  /** There was no room for a copy: it is still where it was saved. */
  noRoom?: true;
};

/** The lists that could not be copied, and what could be read of each. */
const withoutCopy = new Map<string, { raw: string; readable: string }>();

const read = () =>
  Object.fromEntries(
    Object.entries(KEYS).map(([kind, keys]) => [
      kind,
      keys.flatMap((key): DamagedCopy[] => {
        const here = withoutCopy.get(key);
        return [
          ...copiesOf(key).map((raw) => ({ key, raw })),
          ...(here ? [{ key, raw: here.raw, noRoom: true as const }] : []),
        ];
      }),
    ]),
  ) as Record<DamagedKind, DamagedCopy[]>;

/** The copies that wait for the user, oldest first. */
export const useDamagedLists = create(read);

/** Nothing is saved over it until the user has seen to it. */
function leaveInPlace(key: string, raw: string, readable: string): void {
  withoutCopy.set(key, { raw, readable });
  holdSettings(key);
}

/** Saves what could be read of it, or what became of that since. */
function saveInPlace(key: string, readable: string): void {
  const since = withoutCopy.delete(key) ? releaseSettings(key) : undefined;
  saveSettings(key, since ?? readable);
}

/**
 * Keeps what is left of a list, and then saves in its place what could be
 * read of it: the next start finds nothing damaged. Without room for the copy
 * the list stays where it is, and nothing is saved over it.
 */
export function setAside(key: string, raw: string, readable: string): void {
  const kept = copiesOf(key);
  if (!kept.includes(raw)) {
    const name = nameOf(key, kept.length);
    saveSettings(name, raw);
    if (loadSettings(name) !== raw) {
      leaveInPlace(key, raw, readable);
      useDamagedLists.setState(read());
      return;
    }
  }
  saveInPlace(key, readable);
  useDamagedLists.setState(read());
}

/** Reads a saved setting, and sets it aside when it is no JSON at all. */
export function loadWhole<Value>(
  key: string,
  parse: (raw: string | null) => Value,
): Value {
  const raw = loadSettings(key);
  const value = parse(raw);
  if (raw !== null)
    try {
      JSON.parse(raw);
    } catch {
      setAside(key, raw, JSON.stringify(value));
    }
  return value;
}

/** Lets the copies go, and gives back what brings them back. */
export function dismissDamaged(kind: DamagedKind): () => void {
  const copies = useDamagedLists.getState()[kind];
  const readable = new Map<string, string>();
  for (const key of KEYS[kind]) {
    copiesOf(key).forEach((_, index) => clearSettings(nameOf(key, index)));
    const here = withoutCopy.get(key);
    if (!here) continue;
    readable.set(key, here.readable);
    saveInPlace(key, here.readable);
  }
  useDamagedLists.setState(read());
  return () => {
    copies.forEach(({ key, raw, noRoom }) => {
      if (!noRoom) return saveSettings(nameOf(key, copiesOf(key).length), raw);
      // Back in its place, and what is there now waits once more.
      const now = loadSettings(key);
      saveSettings(key, raw);
      leaveInPlace(key, raw, readable.get(key)!);
      if (now !== null) saveSettings(key, now);
    });
    useDamagedLists.setState(read());
  };
}

/** Whether only some entries of a list could not be read. */
export function onlyInPart(copies: readonly DamagedCopy[]): boolean {
  return copies.every(({ raw }) => {
    try {
      return Array.isArray(JSON.parse(raw));
    } catch {
      return false;
    }
  });
}

/**
 * The copies as a file: a single one just as it was saved, so that whoever
 * mends it can load it again, and several each under its name.
 */
export function damagedAsFile(copies: readonly DamagedCopy[]): string {
  const [only] = copies;
  return only && copies.length === 1
    ? only.raw
    : JSON.stringify(
        copies.map(({ key, raw }) => ({ name: key, saved: raw })),
        null,
        2,
      );
}
