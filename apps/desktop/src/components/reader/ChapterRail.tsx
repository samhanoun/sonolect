import { memo, useEffect, useRef } from "react";
import { Check } from "lucide-react";
import { useT } from "../../i18n";
import { chapterAt, useReaderStore } from "../../reader/readerStore";
import type { Book, Chapter } from "../../reader/types";
import { goAlong } from "./pageState";

/** The chapters, with the one being read and those that are behind. */
export function ChapterRail({
  book,
  open,
  onClose,
}: {
  book: Book;
  /** In a narrow window, where the list lies over the text. */
  open: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const here = useReaderStore(({ player }) =>
    chapterAt(book.chapterList, player.position),
  );
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const box = list.current;
    const row = box?.children[here] as HTMLElement | undefined;
    if (!box || !row) return;
    // By hand: `scrollIntoView` would also move what is around the list.
    // The list is positioned: its rows count from its own top.
    const above = row.offsetTop - box.scrollTop;
    if (above < 0 || above + row.offsetHeight > box.clientHeight)
      box.scrollTop += above - box.clientHeight / 3;
  }, [here, open]);
  return (
    <nav
      className={`reader-chapters ${open ? "open" : ""}`}
      aria-label={t("studio.reader.chapters")}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        onClose();
      }}
    >
      <h2>{t("studio.reader.chapters")}</h2>
      <ol ref={list}>
        {book.chapterList.map((chapter, index) => (
          <ChapterRow
            key={index}
            chapter={chapter}
            place={index === here ? "here" : index < here ? "read" : "ahead"}
            onOpen={onClose}
          />
        ))}
      </ol>
    </nav>
  );
}

const ChapterRow = memo(function ChapterRow({
  chapter: { title, block },
  place,
  onOpen,
}: {
  chapter: Chapter;
  place: "here" | "read" | "ahead";
  onOpen: () => void;
}) {
  const t = useT();
  return (
    <li>
      <button
        type="button"
        className={place}
        aria-current={place === "here" ? "location" : undefined}
        onClick={() => {
          goAlong(() => useReaderStore.getState().seek({ block, offset: 0 }));
          onOpen();
        }}
      >
        <span dir="auto">{title || t("studio.reader.untitledChapter")}</span>
        {place === "read" && (
          <Check
            size={13}
            role="img"
            aria-label={t("studio.reader.chapterRead")}
          />
        )}
      </button>
    </li>
  );
});
