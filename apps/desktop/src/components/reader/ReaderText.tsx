import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { flushSync } from "react-dom";
import { LocateFixed, Play } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useT } from "../../i18n";
import { useReaderStore } from "../../reader/readerStore";
import { isReadAloud } from "../../reader/sentences";
import type { Book, Position, Span } from "../../reader/types";
import {
  BlockHeights,
  guessHeights,
  rangeAround,
  type BlockRange,
} from "./blockHeights";
import { ReaderParagraph } from "./ReaderParagraph";
import { goAlong, useReaderView } from "./pageState";

/** How far around the view blocks are in the page, in pixels. */
const MARGIN = 1_200;
/** Others come in before the reader is this near to the last one. */
const ENOUGH = 500;
/** The line being read is brought to this part of the height. */
const READING_LINE = 0.4;
/** The text moves only when that line leaves this part of the height. */
const COMFORTABLE = { top: 0.1, bottom: 0.72 };

/** Keys that scroll the text. */
const SCROLL_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End",
]);

/** The browser keeps the text in place when something above it changes. */
const keepsPlace =
  typeof CSS !== "undefined" && CSS.supports("overflow-anchor", "auto");

const prefersStill = () =>
  document.hidden ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Where to bring the text. */
type Target = {
  block: number;
  /** The start of a sentence, or `null` for the top of the block. */
  offset: number | null;
  /** A move the user can follow with the eyes, when it is short. */
  smooth: boolean;
  focus?: boolean;
};

/**
 * The text of the document. Only the blocks near the view are in the page:
 * the space of the others is held by two empty boxes. It scrolls along with
 * the voice, until the user scrolls.
 */
export function ReaderText({ book }: { book: Book }) {
  const t = useT();
  const hint = useId();
  const notRead = t("studio.reader.notRead");
  const { position, sentence, textSize, follow } = useReaderStore(
    useShallow(({ player, preferences }) => ({
      position: player.position,
      sentence: player.sentence,
      textSize: preferences.textSize,
      follow: preferences.follow,
    })),
  );
  const { attached, moves } = useReaderView(
    useShallow(({ attached, moves }) => ({ attached, moves })),
  );
  const { blocks } = book;
  const language = book.language ?? undefined;

  const scroller = useRef<HTMLDivElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [range, setRange] = useState<BlockRange>({ first: 0, last: -1 });
  /** Whether the sentence being read is out of the view. */
  const [away, setAway] = useState(false);
  const [focused, setFocused] = useState<number | null>(null);

  const layout = useRef<{ heights: BlockHeights; key: string } | null>(null);
  const target = useRef<Target | null>(null);
  const shown = useRef(range);
  shown.current = range;

  const spokenBlock = position?.block ?? 0;

  /** Puts the blocks around the view in the page. */
  const fill = useCallback((move?: number) => {
    const view = scroller.current;
    const heights = layout.current?.heights;
    if (!view || !heights) return;
    const top = move ?? view.scrollTop;
    const height = view.clientHeight;
    const need = rangeAround(heights, top, height, ENOUGH);
    const { first, last } = shown.current;
    if (first <= need.first && last >= need.last) return;
    const next = rangeAround(heights, top, height, MARGIN);
    if (next.first !== first || next.last !== last) setRange(next);
  }, []);

  const lookAway = useCallback(() => {
    const view = scroller.current;
    const heights = layout.current?.heights;
    const at = useReaderStore.getState().player.position;
    if (!view || !heights || !at) return;
    const element = sentenceElement(view, at);
    const box = view.getBoundingClientRect();
    const place = element?.getBoundingClientRect();
    setAway(!place || place.bottom < box.top || place.top > box.bottom);
  }, []);

  // A new width or size of text gives every block another height.
  const key = `${width}:${textSize}`;
  useLayoutEffect(() => {
    const view = scroller.current;
    if (!view || !width) return;
    const before = layout.current;
    // What is at the top stays there, unless the text follows the voice.
    const top = before?.heights.at(view.scrollTop) ?? 0;
    layout.current = {
      heights: new BlockHeights(guessHeights(blocks, textSize, width)),
      key,
    };
    const { player } = useReaderStore.getState();
    const withVoice = !before || useReaderView.getState().attached;
    target.current =
      withVoice && player.position
        ? { ...player.position, smooth: false }
        : { block: top, offset: null, smooth: false };
    const { block } = target.current;
    const { heights } = layout.current;
    const next = rangeAround(
      heights,
      heights.top(block) - view.clientHeight * READING_LINE,
      view.clientHeight,
      MARGIN,
    );
    setRange({ ...next });
    // `blocks` belongs to the document: another one is another component.
  }, [key]);

  // After each render: measure, go where the text has to go, fill the view.
  useLayoutEffect(() => {
    const view = scroller.current;
    const now = layout.current;
    if (!view || !now || now.key !== key) return;
    measure(view, now.heights);
    const going = target.current;
    if (going) {
      if (going.block < range.first || going.block > range.last)
        return fill(
          now.heights.top(going.block) - view.clientHeight * READING_LINE,
        );
      target.current = null;
      bringTo(view, going);
    }
    fill();
    // The block with the focus has left the page: the keys still scroll.
    if (
      focused !== null &&
      (focused < range.first || focused > range.last) &&
      document.activeElement === document.body
    ) {
      setFocused(null);
      view.focus({ preventScroll: true });
    }
  });

  useLayoutEffect(() => {
    const element = column.current;
    if (!element) return;
    const tell = () => setWidth(Math.round(element.clientWidth));
    tell();
    const observer = new ResizeObserver(tell);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const view = scroller.current;
    if (!view) return;
    const onScroll = () => {
      // Before the next picture is drawn, or a fast scroll shows holes.
      flushSync(() => fill());
      lookAway();
    };
    view.addEventListener("scroll", onScroll, { passive: true });
    // The keys that scroll work at once, without a click in the text.
    view.focus({ preventScroll: true });
    return () => view.removeEventListener("scroll", onScroll);
  }, [fill, lookAway]);

  /** Brings a place in the view, near or far. */
  const goTo = useCallback(
    (to: Target) => {
      const view = scroller.current;
      const heights = layout.current?.heights;
      if (!view || !heights) return;
      const { first, last } = shown.current;
      if (to.block >= first && to.block <= last) return bringTo(view, to);
      target.current = { ...to, smooth: false };
      fill(heights.top(to.block) - view.clientHeight * READING_LINE);
    },
    [fill],
  );

  // The voice moves on, or the user moved it.
  const last = useRef({ position, moves });
  useEffect(() => {
    const asked = last.current.moves !== moves;
    const wentOn = last.current.position !== position;
    last.current = { position, moves };
    if (!position || !(asked || wentOn)) return;
    // A place the user asked for is shown, even when the text does not follow.
    if (asked || (attached && follow)) goTo({ ...position, smooth: true });
    lookAway();
  }, [position, moves, attached, follow, goTo, lookAway]);

  /** The user scrolls: the text no longer goes along with the voice. */
  const detach = () => {
    const view = scroller.current;
    // While a smooth scroll runs, the browser ignores the wheel and the keys.
    if (view && useReaderView.getState().attached)
      view.scrollTo({ top: view.scrollTop, behavior: "instant" });
    useReaderView.setState({ attached: false });
  };

  const readFrom = (from: Position) =>
    goAlong(() => useReaderStore.getState().play(from));

  const onClick = (event: MouseEvent) => {
    const place = placeOf(event.target as Element);
    // Words that were selected are being copied, not started from.
    if (place && getSelection()?.isCollapsed !== false) readFrom(place);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const from = blockOf(event.target as Element);
    const { key, altKey, shiftKey } = event;
    const control = event.ctrlKey || event.metaKey;
    if (altKey) return;
    if (control && (key === "ArrowDown" || key === "ArrowUp")) {
      event.preventDefault();
      const next = neighbour(
        book,
        from ?? spokenBlock,
        key === "ArrowDown" ? 1 : -1,
      );
      detach();
      return goTo({ block: next, offset: null, smooth: false, focus: true });
    }
    if (SCROLL_KEYS.has(key)) return detach();
    if (key !== "Enter" || control || shiftKey || from === null) return;
    if (!isReadAloud(blocks[from]!)) return;
    event.preventDefault();
    readFrom({ block: from, offset: 0 });
  };

  /** Pressing the scroll bar is scrolling. */
  const onPointerDown = (event: PointerEvent) => {
    const view = scroller.current;
    if (!view || event.target !== view) return;
    const right =
      view.getBoundingClientRect().left + view.clientWidth * zoomOf(view);
    if (event.clientX >= right) detach();
  };

  const fromHere = () => {
    const view = scroller.current;
    const first = view && firstInView(view);
    if (first) readFrom(first);
  };

  const { heights } = layout.current ?? {};
  const ready = heights && range.last >= range.first;
  const inPage = (block: number | null): block is number =>
    block !== null && block >= range.first && block <= range.last;
  const tabStop = inPage(focused)
    ? focused
    : inPage(spokenBlock)
      ? spokenBlock
      : range.first;
  const lost = position !== null && (attached ? !follow && away : true);
  return (
    <div className="reader-text">
      <div
        ref={scroller}
        className="reader-scroller"
        role="region"
        aria-label={t("studio.reader.text")}
        lang={language}
        tabIndex={-1}
        style={{ fontSize: textSize }}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onWheel={(event) => {
          if (!event.ctrlKey && event.deltaY) detach();
        }}
        onTouchMove={detach}
        onFocus={(event) => setFocused(blockOf(event.target))}
      >
        <div ref={column} className="reader-column">
          {ready && (
            <>
              <div
                className="reader-space"
                style={{ height: heights.top(range.first) }}
              />
              {blocks
                .slice(range.first, range.last + 1)
                .map((block, offset) => {
                  const index = range.first + offset;
                  return (
                    <ReaderParagraph
                      key={index}
                      block={block}
                      index={index}
                      language={language}
                      spoken={spokenIn(index, position, sentence)}
                      tabStop={index === tabStop}
                      hint={hint}
                      notRead={notRead}
                    />
                  );
                })}
              <div
                className="reader-space"
                style={{ height: heights.total - heights.top(range.last + 1) }}
              />
            </>
          )}
        </div>
      </div>
      <span id={hint} hidden>
        {t("studio.reader.enterHint")}
      </span>
      {lost && (
        <div className="reader-pill">
          <button type="button" onClick={() => goAlong()}>
            <LocateFixed size={15} /> {t("studio.reader.backToVoice")}
          </button>
          {away && (
            <button type="button" className="quiet" onClick={fromHere}>
              <Play size={14} /> {t("studio.reader.readFromHere")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const spokenIn = (
  block: number,
  position: Position | null,
  sentence: Span | null,
) => (position?.block === block ? sentence : null);

function blockOf(element: Element | null): number | null {
  const block = element?.closest<HTMLElement>("[data-block]");
  return block ? Number(block.dataset.block) : null;
}

/** The sentence an element is in. */
function placeOf(element: Element | null): Position | null {
  const start = element?.closest<HTMLElement>("[data-start]")?.dataset.start;
  const block = blockOf(element);
  return start !== undefined && block !== null
    ? { block, offset: Number(start) }
    : null;
}

const blockElement = (view: Element, block: number) =>
  view.querySelector<HTMLElement>(`[data-block="${block}"]`);

function sentenceElement(view: Element, { block, offset }: Position) {
  return blockElement(view, block)?.querySelector(`[data-start="${offset}"]`);
}

/**
 * How much larger the app shows its texts (see appearance.ts). What is
 * measured on the screen has that size, what scrolls has not. To the percent:
 * `offsetWidth` is rounded, and a long book is a million pixels high.
 */
const zoomOf = (view: HTMLElement) =>
  Math.round((view.getBoundingClientRect().width / view.offsetWidth) * 100) /
    100 || 1;

/** Keeps the height of each block in the page. */
function measure(view: HTMLElement, heights: BlockHeights) {
  const zoom = zoomOf(view);
  const top = heights.at(view.scrollTop);
  let above = 0;
  for (const element of view.querySelectorAll<HTMLElement>("[data-block]")) {
    const block = Number(element.dataset.block);
    const { height } = element.getBoundingClientRect();
    const change = heights.measured(block, height / zoom);
    if (block < top) above += change;
  }
  if (above && !keepsPlace) view.scrollTop += above;
}

/** Scrolls to a place that is in the page. */
function bringTo(view: HTMLElement, { block, offset, smooth, focus }: Target) {
  const whole = blockElement(view, block);
  if (!whole) return;
  const element =
    (offset === null ? null : sentenceElement(view, { block, offset })) ??
    whole;
  const box = view.getBoundingClientRect();
  const { top, height } = element.getBoundingClientRect();
  const at = top - box.top;
  const inComfort =
    at >= box.height * COMFORTABLE.top &&
    at + height <= box.height * COMFORTABLE.bottom;
  if (offset === null || !smooth || !inComfort) {
    // A sentence longer than the view starts near its top.
    const wanted =
      offset === null
        ? 0
        : Math.min(
            box.height * READING_LINE,
            Math.max(box.height * COMFORTABLE.top, (box.height - height) / 2),
          );
    const by = at - wanted;
    const near = Math.abs(by) < box.height * 1.5;
    view.scrollBy({
      top: by / zoomOf(view),
      behavior: smooth && near && !prefersStill() ? "smooth" : "instant",
    });
  }
  if (focus)
    whole
      .querySelector<HTMLElement>("[tabindex]")
      ?.focus({ preventScroll: true });
}

/** The first sentence that starts in the view. */
function firstInView(view: HTMLElement): Position | null {
  const { top } = view.getBoundingClientRect();
  for (const element of view.querySelectorAll("[data-start]"))
    if (element.getBoundingClientRect().top >= top) return placeOf(element);
  return null;
}

/** The next block with something to read, or this one at the end. */
function neighbour({ blocks }: Book, from: number, by: 1 | -1): number {
  for (let block = from + by; blocks[block]; block += by)
    if (isReadAloud(blocks[block]!)) return block;
  return from;
}
