/**
 * The user's own words to find recordings and notes by. The native side keeps
 * them (`local_history/tags.rs`) and says what a tag may look like; here they
 * are counted, suggested and compared.
 */

export const LONGEST_TAG = 40;
/** The most on one recording. */
export const MOST_TAGS = 20;

type Tagged = {
  tags?: readonly string[];
  /** A recording has them among what it syncs. */
  extra?: { tags?: unknown };
};

/** The tags of a recording or a note. */
export function tagsOf({ tags, extra }: Tagged): readonly string[] {
  if (tags) return tags;
  const synced = extra?.tags;
  return Array.isArray(synced)
    ? synced.filter((tag): tag is string => typeof tag === "string")
    : [];
}

/** "Work" and "work" are one tag. */
export const sameTag = (one: string, other: string) =>
  one.toLowerCase() === other.toLowerCase();

/** A tag as it is kept, or nothing when no word is left. */
export function tidyTag(text: string): string {
  return [...text.trim().replace(/^#+/, "").split(/\s+/).join(" ").trim()]
    .slice(0, LONGEST_TAG)
    .join("");
}

/** `tags` after one of them got another name, or was taken away everywhere. */
export function withNewName(
  tags: readonly string[],
  tag: string,
  to?: string,
): string[] {
  const left = tags.flatMap((one) =>
    !sameTag(one, tag) ? [one] : to ? [to] : [],
  );
  // The new name can be there already: then the two are one now.
  return left.filter(
    (one, index) => left.findIndex((other) => sameTag(other, one)) === index,
  );
}

export type TagCount = { tag: string; count: number };

/** Every tag there is, the most frequent first. */
export function tagCounts(
  ...lists: readonly (readonly Tagged[])[]
): TagCount[] {
  const counts = new Map<string, TagCount>();
  for (const list of lists)
    for (const one of list)
      for (const tag of tagsOf(one)) {
        const known = counts.get(tag.toLowerCase());
        if (known) known.count += 1;
        else counts.set(tag.toLowerCase(), { tag, count: 1 });
      }
  return [...counts.values()].sort(
    (one, other) => other.count - one.count || one.tag.localeCompare(other.tag),
  );
}

/**
 * The tags to offer while somebody types: those that begin with it, then those
 * that have it inside. What is there already is not offered.
 */
export function suggestTags(
  all: readonly TagCount[],
  typed: string,
  taken: readonly string[],
  most = 6,
): string[] {
  const looked = tidyTag(typed).toLowerCase();
  const free = all
    .map(({ tag }) => tag)
    .filter((tag) => !taken.some((one) => sameTag(one, tag)));
  const begins = (tag: string) => tag.toLowerCase().startsWith(looked);
  const inside = (tag: string) => tag.toLowerCase().includes(looked);
  return [
    ...free.filter(begins),
    ...free.filter((tag) => !begins(tag) && inside(tag)),
  ].slice(0, most);
}
