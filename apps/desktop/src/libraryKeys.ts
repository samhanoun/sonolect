/**
 * The keys of the list in the library. They work while a recording itself has
 * the focus: in a field, or on one of its buttons, every key does what it
 * always does.
 */

export type ListKey = {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  /** It is only still held down. */
  repeat?: boolean;
};

export type ListAction =
  /** Goes to another recording. With `extend`, those on the way are selected. */
  | { kind: "move"; to: number; extend: boolean }
  /** Up from the first one: back to the search. */
  | { kind: "leave" }
  | { kind: "open" | "copy" | "delete" | "select" | "selectAll" | "clear" }
  | { kind: "undo" };

const PAGE = 8;

/** What a key does on the recording at `index` of `count`, if anything. */
export function listAction(
  { key, ctrlKey, metaKey, shiftKey, altKey, repeat }: ListKey,
  index: number,
  count: number,
): ListAction | undefined {
  if (altKey) return undefined;
  const to = (place: number): ListAction => ({
    kind: "move",
    to: Math.max(0, Math.min(count - 1, place)),
    extend: shiftKey,
  });
  if (ctrlKey || metaKey) {
    if (shiftKey) return undefined;
    switch (key.toLowerCase()) {
      case "a":
        return { kind: "selectAll" };
      case "c":
        return { kind: "copy" };
      case "z":
        return { kind: "undo" };
      default:
        return undefined;
    }
  }
  switch (key) {
    case "ArrowDown":
      return to(index + 1);
    case "ArrowUp":
      return index === 0 && !shiftKey ? { kind: "leave" } : to(index - 1);
    case "PageDown":
      return to(index + PAGE);
    case "PageUp":
      return to(index - PAGE);
    case "Home":
      return to(0);
    case "End":
      return to(count - 1);
    case "Enter":
      return { kind: "open" };
    case " ":
      return { kind: "select" };
    case "Delete":
      // Held a moment too long, it would take one after the other.
      return repeat ? undefined : { kind: "delete" };
    case "Escape":
      return { kind: "clear" };
    default:
      return undefined;
  }
}

/** The ids from one to another, both included, in the order of the list. */
export function between(
  ids: readonly string[],
  from: string | undefined,
  to: string,
): string[] {
  const end = ids.indexOf(to);
  const start = from === undefined ? end : ids.indexOf(from);
  return ids.slice(
    Math.min(start < 0 ? end : start, end),
    Math.max(start, end) + 1,
  );
}

/** Who has the focus once `gone` are deleted: the next one, or the last. */
export function afterDeleting(
  ids: readonly string[],
  active: string,
  gone: readonly string[],
): string | undefined {
  const removed = new Set(gone);
  const at = ids.indexOf(active);
  return (
    ids.slice(Math.max(0, at)).find((id) => !removed.has(id)) ??
    ids
      .slice(0, Math.max(0, at))
      .reverse()
      .find((id) => !removed.has(id))
  );
}
