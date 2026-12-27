/** The ways a word of the dictionary is heard: one, or several. */
import type { DictionaryEntry } from "./wisprWorkflow";

/** An entry before it has an id: what a file, or a correction, holds. */
export type WordRow = Omit<DictionaryEntry, "id">;

export const MOST_FORMS = 20;
const key = (form: string) => form.toLowerCase();

/** Everything an entry is heard as, the word itself first when it is known. */
export const formsOf = ({ spoken, heard = [] }: WordRow): string[] => [
  spoken,
  ...heard,
];

/** What is replaced by the word, and not only listened for. */
export const mistakenForms = (row: WordRow): string[] =>
  formsOf(row).filter((form) => form !== row.replacement);

/**
 * An entry with other forms, each once. The word itself comes first: that is
 * how an entry says that the engine should listen for it. Nothing when no
 * form is left.
 */
export function withForms<Row extends WordRow>(
  row: Row,
  forms: readonly string[],
): Row | null {
  const once = new Map<string, string>();
  for (const form of forms.map((one) => one.trim()).filter(Boolean))
    if (!once.has(key(form)) || form === row.replacement)
      once.set(key(form), form);
  const [spoken, ...more] = [...once.values()].sort(
    (a, b) => Number(b === row.replacement) - Number(a === row.replacement),
  );
  if (!spoken) return null;
  const { heard: _heard, ...rest } = row;
  const heard = more.slice(0, MOST_FORMS - 1);
  return {
    ...rest,
    spoken,
    ...(heard.length ? { heard } : {}),
  } as Row;
}

export type RowState = "new" | "changed" | "same" | "left";

/**
 * A dictionary to put words in. What is heard has one meaning, so a word
 * takes its forms from the others; and a word has one entry, which gets the
 * forms it did not know. Finds both at once: there may be thousands.
 */
export function openDictionary(
  list: readonly DictionaryEntry[],
  most = Infinity,
) {
  const entries: (DictionaryEntry | null)[] = [...list];
  let count = list.length;
  const byForm = new Map<string, number>();
  const byWord = new Map<string, number>();
  const note = (entry: DictionaryEntry, place: number) => {
    for (const form of formsOf(entry))
      if (!byForm.has(key(form))) byForm.set(key(form), place);
    if (!byWord.has(entry.replacement)) byWord.set(entry.replacement, place);
  };
  list.forEach(note);
  const change = (place: number, next: DictionaryEntry | null) => {
    const before = entries[place]!;
    for (const form of formsOf(before))
      if (byForm.get(key(form)) === place) byForm.delete(key(form));
    if (byWord.get(before.replacement) === place)
      byWord.delete(before.replacement);
    entries[place] = next;
    if (next) note(next, place);
    else count -= 1;
  };

  /** Puts a word in. With `edited`, in the place of the entry there. */
  const put = (row: WordRow, id: string, edited?: number): RowState => {
    const forms = formsOf(row);
    const taken = new Set(forms.map(key));
    const twin = byWord.get(row.replacement);
    let place = edited ?? twin;
    const holders = [
      ...new Set(forms.flatMap((form) => byForm.get(key(form)) ?? [])),
    ].filter((holder) => holder !== twin && holder !== edited);
    if (place === undefined && !holders.length && count >= most) return "left";
    for (const holder of holders) {
      const present = entries[holder]!;
      const left = withForms(
        present,
        formsOf(present).filter((form) => !taken.has(key(form))),
      );
      // The same thing heard, written otherwise: the entry it replaces.
      if (!left && place === undefined) place = holder;
      else change(holder, left);
    }
    const known = twin === undefined ? undefined : entries[twin]!;
    const present = place === undefined ? undefined : entries[place]!;
    const { starred: _starred, learned: _learned, ...plain } = row;
    const all = twin === edited ? forms : [...formsOf(known ?? row), ...forms];
    const next: DictionaryEntry = {
      ...withForms(plain, all)!,
      id: present?.id ?? id,
      ...(row.starred || known?.starred || present?.starred
        ? { starred: true }
        : {}),
      // What the user wrote or changed is their own, whatever is learned of it
      // later. One from a correction stays that until they change it.
      ...((edited === undefined && known ? known : row).learned
        ? { learned: true }
        : {}),
    };
    if (
      present === known &&
      known &&
      !holders.length &&
      known.starred === next.starred &&
      known.learned === next.learned &&
      formsOf(known).join("\n") === formsOf(next).join("\n")
    )
      return "same";
    if (known && place !== twin) change(twin!, null);
    if (place === undefined) {
      entries.push(next);
      count += 1;
      note(next, entries.length - 1);
      return "new";
    }
    change(place, next);
    return "changed";
  };

  return { put, entries: () => entries.filter((entry) => entry !== null) };
}

/** The dictionary with one more word, or with the one of that id changed. */
export function withWord(
  list: readonly DictionaryEntry[],
  entry: DictionaryEntry,
): DictionaryEntry[] {
  const dictionary = openDictionary(list);
  const edited = list.findIndex(({ id }) => id === entry.id);
  dictionary.put(entry, entry.id, edited < 0 ? undefined : edited);
  return dictionary.entries();
}

/**
 * The word that `heard` is written as so far, when `word` would take that
 * from it. Nothing when no other entry changes.
 */
export function takenFrom(
  list: readonly DictionaryEntry[],
  heard: string,
  word: string,
): string | undefined {
  return list.find(
    (entry) =>
      entry.replacement !== word &&
      formsOf(entry).some((form) => key(form) === key(heard)),
  )?.replacement;
}

/** The dictionary as if these words had not been learned. */
export function withoutWords(
  list: readonly DictionaryEntry[],
  words: readonly DictionaryEntry[],
): DictionaryEntry[] {
  if (!words.length) return [...list];
  const ids = new Set(words.map(({ id }) => id));
  return list.flatMap((entry) => {
    if (ids.has(entry.id)) return [];
    const learned = new Set(
      words
        .filter(({ replacement }) => replacement === entry.replacement)
        .flatMap(formsOf)
        .map(key),
    );
    if (!learned.size) return [entry];
    return (
      withForms(
        entry,
        formsOf(entry).filter((form) => !learned.has(key(form))),
      ) ?? []
    );
  });
}
