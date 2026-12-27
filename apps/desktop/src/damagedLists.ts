import { create } from "zustand";
import {
  SETTINGS_KEYS,
  clearSettings,
  loadSettings,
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

export type DamagedCopy = { key: string; raw: string };

const read = () =>
  Object.fromEntries(
    Object.entries(KEYS).map(([kind, keys]) => [
      kind,
      keys.flatMap((key) => copiesOf(key).map((raw) => ({ key, raw }))),
    ]),
  ) as Record<DamagedKind, DamagedCopy[]>;

/** The copies that wait for the user, oldest first. */
export const useDamagedLists = create(read);

/**
 * Keeps what is left of a list, and then saves in its place what could be
 * read of it: the next start finds nothing damaged. Without room for the copy
 * nothing is changed.
 */
export function setAside(key: string, raw: string, readable: string): void {
  const kept = copiesOf(key);
  if (!kept.includes(raw)) {
    const name = nameOf(key, kept.length);
    saveSettings(name, raw);
    if (loadSettings(name) !== raw) return;
  }
  saveSettings(key, readable);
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
  for (const key of KEYS[kind])
    copiesOf(key).forEach((_, index) => clearSettings(nameOf(key, index)));
  useDamagedLists.setState(read());
  return () => {
    copies.forEach(({ key, raw }) =>
      saveSettings(nameOf(key, copiesOf(key).length), raw),
    );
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
