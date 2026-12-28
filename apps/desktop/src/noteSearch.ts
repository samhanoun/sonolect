/**
 * Finds notes by a few words, in the order in which they answer to them: by
 * the rules of the library (`ranking.ts`).
 */
import { foldText, hasWord, searchWords } from "./libraryView";
import { bestFirst, rarity } from "./ranking";
import { noteTitle, type Note } from "./scratchpad";
import { sameTag, tagsOf } from "./tags";

const folded = new WeakMap<
  Note,
  { title: string; text: string; tags: string }
>();

function searchable(note: Note) {
  let found = folded.get(note);
  if (!found) {
    const title = noteTitle(note.text);
    const tags = tagsOf(note);
    found = {
      title: foldText([title, ...tags].join("\n")),
      text: foldText(note.text),
      tags: foldText(tags.map((tag) => ` ${tag}`).join("\n")),
    };
    folded.set(note, found);
  }
  return found;
}

/**
 * The notes with this tag that have every word of the search. Without one,
 * they stay in their order.
 */
export function findNotes(
  notes: readonly Note[],
  query: string,
  tag?: string,
): Note[] {
  const tagged = tag
    ? notes.filter((note) => tagsOf(note).some((own) => sameTag(own, tag)))
    : [...notes];
  const words = searchWords(query);
  if (!words.length) return tagged;
  // How rare a word is shows in all notes, not in those with a tag.
  const terms = words.map((term) => ({
    word: term.word,
    weight: rarity(
      notes.filter((note) => hasWord(searchable(note), term)).length,
      notes.length,
    ),
  }));
  const found = tagged.filter((note) =>
    words.every((term) => hasWord(searchable(note), term)),
  );
  return bestFirst(
    found.sort((one, other) => other.updatedAtMs - one.updatedAtMs),
    terms,
    searchable,
  );
}
