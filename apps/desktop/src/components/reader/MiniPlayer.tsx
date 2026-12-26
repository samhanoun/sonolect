import { useRef } from "react";
import { Pause, Play, X } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useT } from "../../i18n";
import { useReaderStore } from "../../reader/readerStore";
import { useDesktopStore } from "../../store/appStore";
import { Meter, TimeLeft } from "./PlayerBar";
import { isReading, stateText } from "./readerFormat";
import { showBook, useReaderView } from "./pageState";
import { useLift } from "./useLift";

/**
 * The reading, on every page but its own. The recording dock stands above it
 * (see `useLift`), so that neither covers the other.
 */
export function MiniPlayer() {
  const elsewhere = useDesktopStore((state) => state.activeView !== "speech");
  const inLibrary = useReaderView((state) => state.place === "library");
  const busy = useReaderStore(
    ({ book, player }) =>
      book !== null && player.state !== "idle" && player.state !== "ended",
  );
  return busy && (elsewhere || inLibrary) ? <Mini /> : null;
}

function Mini() {
  const t = useT();
  const bar = useRef<HTMLElement>(null);
  useLift(bar, "--reader-mini");
  const { title, state } = useReaderStore(
    useShallow(({ book, player }) => ({
      title: book?.title ?? "",
      state: player.state,
    })),
  );
  const { toggle, closeBook } = useReaderStore.getState();
  const reading = isReading(state);
  const open = () => {
    showBook();
    useDesktopStore.getState().setActiveView("speech");
  };
  return (
    <section
      ref={bar}
      className="reader-mini"
      aria-label={t("studio.reader.player")}
    >
      <button
        type="button"
        className="reader-play small"
        aria-label={t(reading ? "studio.reader.pause" : "studio.reader.play")}
        onClick={toggle}
      >
        {reading ? <Pause size={17} /> : <Play size={17} />}
      </button>
      <Meter live={state === "playing"} />
      <button
        type="button"
        className="reader-mini-title"
        aria-label={t("studio.reader.openReader", { title })}
        onClick={open}
      >
        <strong dir="auto">{title}</strong>
        <small>
          {stateText(t, state)} · <TimeLeft />
        </small>
      </button>
      <button
        type="button"
        className="studio-icon-button"
        aria-label={t("studio.reader.closeReader")}
        title={t("studio.reader.closeReader")}
        onClick={closeBook}
      >
        <X size={16} />
      </button>
    </section>
  );
}
