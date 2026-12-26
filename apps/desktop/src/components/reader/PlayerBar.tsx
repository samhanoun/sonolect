import { useEffect, useRef, useState } from "react";
import {
  ChevronsLeft,
  ChevronsRight,
  Cloud,
  Gauge,
  Mic2,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  StepBack,
  StepForward,
} from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useT } from "../../i18n";
import { MAX_SPEED, MIN_SPEED } from "../../reader/player";
import {
  chapterAt,
  charactersRead,
  timeLeftMs,
  useReaderStore,
} from "../../reader/readerStore";
import { spokenCharacters } from "../../reader/sentences";
import type { Book } from "../../reader/types";
import { Flyout } from "./Flyout";
import {
  changedSpeed,
  isReading,
  percentText,
  positionAfter,
  sleepText,
  speedText,
  stateText,
  timeLeftText,
} from "./readerFormat";
import { goAlong } from "./pageState";
import { useLift } from "./useLift";

const SPEEDS = [0.8, 1, 1.25, 1.5, 2];
const SPEED_STEP = 0.1;
const SLEEP_MINUTES = [15, 30, 45, 60];
/** The bar moves the voice once it has rested this long, in milliseconds. */
const SETTLE_MS = 250;

/** Everything that drives the voice, at the bottom of the document. */
export function PlayerBar({
  book,
  onVoices,
}: {
  book: Book;
  onVoices: () => void;
}) {
  const t = useT();
  const bar = useRef<HTMLDivElement>(null);
  useLift(bar, "--reader-bar");
  const { state, voice } = useReaderStore(
    useShallow(({ player, voice }) => ({ state: player.state, voice })),
  );
  const actions = useReaderStore.getState();
  const reading = isReading(state);
  const voiceName = voice?.name ?? t("studio.reader.noVoice");
  return (
    <div
      ref={bar}
      className="reader-bar"
      role="group"
      aria-label={t("studio.reader.player")}
    >
      <SeekBar book={book} />
      <div className="reader-controls">
        <Status book={book} />
        <div className="reader-transport">
          <button
            type="button"
            className="reader-button round"
            aria-label={t("studio.reader.previousParagraph")}
            title={t("studio.reader.previousParagraph")}
            onClick={() => goAlong(actions.previousParagraph)}
          >
            <ChevronsLeft size={19} />
          </button>
          <button
            type="button"
            className="reader-button round"
            aria-label={t("studio.reader.previousSentence")}
            title={t("studio.reader.previousSentence")}
            onClick={() => goAlong(actions.previousSentence)}
          >
            <StepBack size={18} />
          </button>
          <button
            type="button"
            className="reader-play"
            aria-label={t(
              reading ? "studio.reader.pause" : "studio.reader.play",
            )}
            title={t(reading ? "studio.reader.pause" : "studio.reader.play")}
            onClick={actions.toggle}
          >
            {reading ? <Pause size={22} /> : <Play size={22} />}
          </button>
          <button
            type="button"
            className="reader-button round"
            aria-label={t("studio.reader.nextSentence")}
            title={t("studio.reader.nextSentence")}
            onClick={() => goAlong(actions.nextSentence)}
          >
            <StepForward size={18} />
          </button>
          <button
            type="button"
            className="reader-button round"
            aria-label={t("studio.reader.nextParagraph")}
            title={t("studio.reader.nextParagraph")}
            onClick={() => goAlong(actions.nextParagraph)}
          >
            <ChevronsRight size={19} />
          </button>
        </div>
        <div className="reader-options">
          <Sound />
          <button
            type="button"
            className="reader-button"
            aria-label={t("studio.reader.voiceButton", { name: voiceName })}
            title={t("studio.reader.voiceButton", { name: voiceName })}
            aria-haspopup="dialog"
            onClick={onVoices}
          >
            {voice?.engine === "online" ? (
              <Cloud size={16} />
            ) : (
              <Mic2 size={16} />
            )}
            <span className="reader-voice-name">{voiceName}</span>
          </button>
          <SleepTimer />
        </div>
      </div>
    </div>
  );
}

/** How far the document is read. Moving it moves the voice. */
function SeekBar({ book }: { book: Book }) {
  const t = useT();
  const read = useReaderStore(charactersRead);
  const total = spokenCharacters(book.blocks);
  /** Where the user is moving it to, before the voice goes there. */
  const [wish, setWish] = useState<number | null>(null);
  const held = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const go = (characters: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (held.current) return;
      const to = positionAfter(book.blocks, characters);
      goAlong(() => useReaderStore.getState().seek(to));
      setWish(null);
    }, SETTLE_MS);
  };
  const shown = wish ?? read;
  const percent = percentText(total ? shown / total : 0, t.locale);
  return (
    <div className="reader-seek">
      <input
        type="range"
        min={0}
        max={Math.max(1, total)}
        // Two hundred presses of an arrow key cross the document.
        step={Math.max(1, Math.round(total / 200))}
        value={shown}
        aria-label={t("studio.reader.progress")}
        aria-valuetext={t("studio.reader.percentRead", { percent })}
        onPointerDown={() => (held.current = true)}
        onPointerUp={() => {
          held.current = false;
          if (wish !== null) go(wish);
        }}
        onPointerCancel={() => {
          held.current = false;
          setWish(null);
        }}
        onChange={(event) => {
          const characters = Number(event.target.value);
          setWish(characters);
          go(characters);
        }}
      />
      <span className="reader-figures">{percent}</span>
      <TimeLeft />
    </div>
  );
}

export function TimeLeft() {
  const t = useT();
  const text = useReaderStore((state) => timeLeftText(t, timeLeftMs(state)));
  const over = useReaderStore(({ player }) => player.state === "ended");
  return <span className="reader-figures">{over ? "" : text}</span>;
}

/** What the voice is doing, and where. */
function Status({ book }: { book: Book }) {
  const t = useT();
  const { state, block, online } = useReaderStore(
    useShallow(({ player, voice }) => ({
      state: player.state,
      block: player.position?.block ?? 0,
      online: voice?.engine === "online",
    })),
  );
  const chapters = book.chapterList;
  const chapter = chapterAt(chapters, { block, offset: 0 });
  const page = book.blocks[block]?.page;
  const place = [
    chapters.length > 1 &&
      chapter >= 0 &&
      t("studio.reader.chapterOf", {
        number: (chapter + 1).toLocaleString(t.locale),
        total: chapters.length.toLocaleString(t.locale),
      }),
    page !== undefined &&
      t("studio.reader.page", { page: page.toLocaleString(t.locale) }),
  ].filter(Boolean);
  return (
    <div className="reader-status">
      <Meter live={state === "playing"} />
      <div>
        <strong>{stateText(t, state)}</strong>
        <small>
          {online ? t("studio.reader.onlineNote") : place.join(" · ")}
        </small>
      </div>
    </div>
  );
}

/** Moves only while there is sound. */
export function Meter({ live }: { live: boolean }) {
  return (
    <span
      className={`reader-meter studio-signal ${live ? "live" : ""}`}
      aria-hidden="true"
    >
      <span className="studio-signal-bars">
        {[0, 1, 2, 3].map((bar) => (
          <i key={bar} />
        ))}
      </span>
    </span>
  );
}

function Sound() {
  const t = useT();
  const { speed, volume } = useReaderStore(
    useShallow(({ player }) => ({
      speed: player.speed,
      volume: player.volume,
    })),
  );
  const { setPreferences } = useReaderStore.getState();
  const shown = speedText(speed, t.locale);
  return (
    <Flyout
      name={t("studio.reader.speedButton", { speed: shown })}
      button={
        <>
          <Gauge size={16} />
          <span className="reader-figures">{shown}</span>
        </>
      }
    >
      <div className="reader-stepper">
        <button
          type="button"
          className="reader-button round"
          aria-label={t("studio.reader.slower")}
          disabled={speed <= MIN_SPEED}
          onClick={() =>
            setPreferences({ speed: changedSpeed(speed, -SPEED_STEP) })
          }
        >
          <Minus size={16} />
        </button>
        <output className="reader-figures">{shown}</output>
        <button
          type="button"
          className="reader-button round"
          aria-label={t("studio.reader.faster")}
          disabled={speed >= MAX_SPEED}
          onClick={() =>
            setPreferences({ speed: changedSpeed(speed, SPEED_STEP) })
          }
        >
          <Plus size={16} />
        </button>
      </div>
      <label>
        {t("studio.reader.speed")}
        <input
          type="range"
          min={MIN_SPEED}
          max={MAX_SPEED}
          step={0.05}
          value={speed}
          aria-valuetext={shown}
          onChange={(event) =>
            setPreferences({ speed: Number(event.target.value) })
          }
        />
      </label>
      <div className="reader-chips">
        {SPEEDS.map((value) => (
          <button
            type="button"
            key={value}
            aria-pressed={value === speed}
            onClick={() => setPreferences({ speed: value })}
          >
            {speedText(value, t.locale)}
          </button>
        ))}
      </div>
      <label>
        {t("studio.reader.volume")}
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          aria-valuetext={percentText(volume, t.locale)}
          onChange={(event) =>
            setPreferences({ volume: Number(event.target.value) })
          }
        />
      </label>
    </Flyout>
  );
}

function SleepTimer() {
  const t = useT();
  const sleep = useReaderStore(({ player }) => player.sleep);
  const chapters = useReaderStore(({ book }) => book?.chapterList.length ?? 0);
  const { setSleep } = useReaderStore.getState();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (sleep?.kind !== "minutes") return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, [sleep]);
  const left = sleepText(t, sleep, now);
  const name = t("studio.reader.sleep.title");
  return (
    <Flyout
      name={left ? `${name} · ${left}` : name}
      button={
        <>
          <Moon size={16} />
          {left && <span className="reader-sleep-left">{left}</span>}
        </>
      }
    >
      {(close) => {
        const choose = (choice: Parameters<typeof setSleep>[0]) => () => {
          setSleep(choice);
          close();
        };
        return (
          <div className="reader-menu">
            <p>{name}</p>
            {SLEEP_MINUTES.map((minutes) => (
              <button type="button" key={minutes} onClick={choose({ minutes })}>
                {t("studio.reader.sleep.minutes", { minutes })}
              </button>
            ))}
            {chapters > 0 && (
              <button type="button" onClick={choose("chapter")}>
                {t("studio.reader.sleep.chapter")}
              </button>
            )}
            {sleep && (
              <button type="button" onClick={choose(null)}>
                {t("studio.reader.sleep.off")}
              </button>
            )}
          </div>
        );
      }}
    </Flyout>
  );
}
