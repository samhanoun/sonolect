import { useEffect, useRef, useState, type KeyboardEvent } from "react";

/** How far Page Up and Page Down go in a list. */
const PAGE = 8;

/** Where `key` leads in a list of `count`, or null for any other key. */
export function nextOption(
  key: string,
  active: number,
  count: number,
): number | null {
  if (!count) return null;
  switch (key) {
    case "ArrowDown":
      return (active + 1) % count;
    case "ArrowUp":
      return active <= 0 ? count - 1 : active - 1;
    case "PageDown":
      return Math.min(count - 1, active + PAGE);
    case "PageUp":
      return Math.max(0, active - PAGE);
    default:
      return null;
  }
}

/**
 * A list under a search field: the focus stays in the field, and the arrows
 * move through the list. Starts at the first one again whenever `query`
 * changes.
 */
export function useActiveOption(count: number, query: string, id: string) {
  const [active, setActive] = useState(0);
  const [asked, setAsked] = useState(query);
  if (asked !== query) {
    setAsked(query);
    setActive(0);
  }
  const now = Math.min(active, Math.max(0, count - 1));
  const byKey = useRef(false);
  useEffect(() => {
    // The mouse points at what is seen already.
    if (byKey.current)
      document
        .getElementById(`${id}-${now}`)
        ?.scrollIntoView({ block: "nearest" });
    byKey.current = false;
  }, [id, now]);
  return {
    active: now,
    point: setActive,
    optionId: (index: number) => `${id}-${index}`,
    /** Whether the key was one of the list. */
    move: (event: KeyboardEvent) => {
      if (event.nativeEvent.isComposing) return false;
      const next = nextOption(event.key, now, count);
      if (next === null) return false;
      event.preventDefault();
      byKey.current = true;
      setActive(next);
      return true;
    },
  };
}
