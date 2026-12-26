import { find, findAlmost, type Findable, type Prepared } from "./findText";
import { loadSettings, saveSettings } from "./persistence";

/** What the command palette shows, and in which order. */

export type CommandKind = "page" | "action" | "choice" | "setting";

export type Ranked = Findable & { kind: CommandKind };

export type SectionId =
  "last" | "actions" | "pages" | "best" | "words" | "recordings";

export type Section<Item> = {
  id: SectionId;
  items: Item[];
  /** More fits than is shown. */
  more?: boolean;
};

const LAST_KEY = "sonolect.palette";
/** Few enough to be read at a glance, above everything else. */
const LAST_SHOWN = 4;
const LAST_KEPT = 12;
const MOST_COMMANDS = 10;
const MOST_WORDS = 5;
const MOST_RECORDINGS = 8;
/** One more than is shown tells that there are more. */
export const RECORDINGS_ASKED = MOST_RECORDINGS + 1;

/** The ids of the commands used last, the newest first. */
export function loadLastUsed(): string[] {
  try {
    const saved: unknown = JSON.parse(loadSettings(LAST_KEY) ?? "[]");
    return Array.isArray(saved)
      ? saved.filter((id) => typeof id === "string").slice(0, LAST_KEPT)
      : [];
  } catch {
    return [];
  }
}

export const withUsed = (last: readonly string[], id: string): string[] =>
  [id, ...last.filter((other) => other !== id)].slice(0, LAST_KEPT);

/** Remembers a command, and nothing of what was typed to find it. */
export function noteUsed(id: string): void {
  saveSettings(LAST_KEY, JSON.stringify(withUsed(loadLastUsed(), id)));
}

/** What is shown before anything is typed. */
export function firstSections<Item extends Ranked>(
  commands: readonly Item[],
  last: readonly string[],
): Section<Item>[] {
  const used = last
    .flatMap((id) => commands.find((command) => command.id === id) ?? [])
    .slice(0, LAST_SHOWN);
  const rest = commands.filter((command) => !used.includes(command));
  const sections: Section<Item>[] = [
    { id: "last", items: used },
    { id: "actions", items: rest.filter(({ kind }) => kind === "action") },
    { id: "pages", items: rest.filter(({ kind }) => kind === "page") },
  ];
  return sections.filter(({ items }) => items.length);
}

const firstOf = <Item>(
  id: SectionId,
  items: readonly Item[],
  most: number,
): Section<Item> => ({
  id,
  items: items.slice(0, most),
  more: items.length > most,
});

/**
 * What fits `query`: the commands in one list with the best first, then the
 * words and snippets, then the recordings. A slip of the finger is only
 * forgiven when nothing at all fits as it was typed.
 */
export function foundSections<Command extends Ranked, Other extends Findable>({
  commands,
  words,
  recordings,
  query,
  last,
}: {
  commands: readonly Prepared<Command>[];
  words: readonly Prepared<Other>[];
  recordings: readonly Other[];
  query: string;
  last: readonly string[];
}): Section<Command | Other>[] {
  const sections = (
    fits: Command[],
    others: Other[],
  ): Section<Command | Other>[] =>
    [
      firstOf<Command | Other>("best", fits, MOST_COMMANDS),
      firstOf<Command | Other>("words", others, MOST_WORDS),
      firstOf<Command | Other>("recordings", recordings, MOST_RECORDINGS),
    ].filter(({ items }) => items.length);
  const exact = sections(find(commands, query, last), find(words, query));
  return exact.length
    ? exact
    : sections(findAlmost(commands, query), findAlmost(words, query));
}
