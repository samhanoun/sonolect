/** Takes back one change of the dictionary, long after it was made. */
import { formsOf } from "./dictionaryForms";
import type { DictionaryEntry } from "./wisprWorkflow";

const same = (one: unknown, other: unknown) =>
  JSON.stringify(one) === JSON.stringify(other);

/**
 * The dictionary without what led from `before` to `after`: the new word
 * goes, and what it took from other entries comes back. Everything else that
 * happened since stays. Nothing when one of these entries is no longer as it
 * was then: what the user did later counts.
 */
export function withoutChange(
  now: readonly DictionaryEntry[],
  before: readonly DictionaryEntry[],
  after: readonly DictionaryEntry[],
): DictionaryEntry[] | undefined {
  const was = new Map(before.map((entry) => [entry.id, entry]));
  const became = new Map(after.map((entry) => [entry.id, entry]));
  const present = new Map(now.map((entry) => [entry.id, entry]));
  const touched = [...new Set([...was.keys(), ...became.keys()])].filter(
    (id) => !same(was.get(id), became.get(id)),
  );
  if (touched.some((id) => !same(present.get(id), became.get(id))))
    return undefined;
  const mine = new Set(touched);
  const others = now.filter(({ id }) => !mine.has(id));
  // What comes back may have found another place since.
  const heard = new Set(
    others.flatMap(formsOf).map((form) => form.toLowerCase()),
  );
  const words = new Set(others.map(({ replacement }) => replacement));
  const back = touched.flatMap((id) => was.get(id) ?? []);
  if (
    back.some(
      (entry) =>
        words.has(entry.replacement) ||
        formsOf(entry).some((form) => heard.has(form.toLowerCase())),
    )
  )
    return undefined;
  const list = now.flatMap((entry) =>
    mine.has(entry.id) ? (was.get(entry.id) ?? []) : [entry],
  );
  // An entry that was gone altogether, where it stood.
  before.forEach((entry, place) => {
    if (mine.has(entry.id) && !present.has(entry.id))
      list.splice(Math.min(place, list.length), 0, entry);
  });
  return list;
}
