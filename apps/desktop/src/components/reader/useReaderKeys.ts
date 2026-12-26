import { useEffect } from "react";
import { useReaderStore } from "../../reader/readerStore";
import { changedSpeed } from "./readerFormat";
import { isTaken, shortcutFor, type ReaderShortcut } from "./readerShortcuts";
import { goAlong } from "./pageState";

const SPEED_STEP = 0.1;

function run(shortcut: ReaderShortcut) {
  const reader = useReaderStore.getState();
  const { speed } = reader.player;
  switch (shortcut) {
    case "toggle":
      return reader.toggle();
    case "faster":
      return reader.setPreferences({ speed: changedSpeed(speed, SPEED_STEP) });
    case "slower":
      return reader.setPreferences({ speed: changedSpeed(speed, -SPEED_STEP) });
    case "backToVoice":
      return goAlong();
    default:
      return goAlong(reader[shortcut]);
  }
}

/** The keys of the reader, for as long as its page is shown. */
export function useReaderKeys() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = shortcutFor(event);
      if (!shortcut || event.defaultPrevented || event.isComposing) return;
      // Behind a window that is open, the reader does not listen.
      if (document.querySelector("dialog[open]")) return;
      if (isTaken(event.target as Element | null, event.key)) return;
      event.preventDefault();
      // Held down, Space would start and stop without end.
      if (shortcut === "toggle" && event.repeat) return;
      run(shortcut);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
