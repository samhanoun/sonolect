import { useEffect, useRef, useState } from "react";
import {
  changeDictationSettings,
  LONGEST_WORDS,
  MOST_LEARNED,
  SPOKEN_START_OPENS,
  SPOKEN_START_PAUSES,
  useDictationSettings,
} from "../dictationSettings";
import { useT, type LocaleKeys } from "../i18n";
import {
  checkSpokenStart,
  spokenStartHere,
  trySpokenStart,
  useSpokenStart,
  type HeardStart,
  type ListeningState,
} from "../spokenStartBridge";
import "../styles/capture.css";
import { StudioOption } from "./StudioOption";

const STATES: Record<ListeningState, LocaleKeys | undefined> = {
  off: undefined,
  opens: "studio.voiceStart.state.opens",
  listening: "studio.voiceStart.state.listening",
  inCall: "studio.voiceStart.state.inCall",
  noModel: "studio.voiceStart.state.noModel",
  bluetooth: "studio.voiceStart.state.bluetooth",
  noMicrophone: "studio.voiceStart.state.noMicrophone",
};
const OPENS = {
  dictation: "studio.voiceStart.opens.dictation",
  question: "studio.voiceStart.opens.question",
} as const satisfies Record<(typeof SPOKEN_START_OPENS)[number], LocaleKeys>;
/** Nobody tries for so long: then the words are to start something again. */
const TRIES_FOR_MS = 120_000;
/** What is further away is not what the user meant to say. */
const COULD_BE_MEANT = 0.6;
const FEWEST_LETTERS = 6;

const canBeLearned = ({ starts, far, text }: HeardStart) =>
  !starts &&
  far <= COULD_BE_MEANT &&
  text.length <= LONGEST_WORDS &&
  (text.match(/\p{L}/gu)?.length ?? 0) >= FEWEST_LETTERS;

/** The words: saved when the field is left, if they can start something. */
function Words() {
  const t = useT();
  const { spokenStartWords } = useDictationSettings();
  const [draft, setDraft] = useState(spokenStartWords);
  const [problem, setProblem] = useState("");
  const save = async () => {
    const words = draft.trim();
    setProblem("");
    if (!words || words === spokenStartWords) return setDraft(spokenStartWords);
    try {
      await checkSpokenStart(words);
    } catch (error) {
      return setProblem(error instanceof Error ? error.message : String(error));
    }
    // What was learned was another way to write the old ones.
    changeDictationSettings({
      spokenStartWords: words,
      spokenStartLearned: [],
    });
    setDraft(words);
  };
  return (
    <label>
      {t("studio.voiceStart.words")}
      <input
        type="text"
        value={draft}
        maxLength={LONGEST_WORDS}
        spellCheck={false}
        aria-invalid={problem ? true : undefined}
        aria-describedby="spoken-start-words"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => void save()}
        onKeyDown={(event) => {
          if (event.key === "Enter") void save();
        }}
      />
      <small
        className="studio-capture-effect"
        id="spoken-start-words"
        role={problem ? "alert" : undefined}
      >
        {problem || t("studio.voiceStart.words.effect")}
      </small>
    </label>
  );
}

/** Says what the speech model makes of the words, and learns from that. */
function Try() {
  const t = useT();
  const { spokenStartWords: words, spokenStartLearned: learned } =
    useDictationSettings();
  const { state, tries, heard } = useSpokenStart();
  const canTry = tries || state === "listening";
  const button = useRef<HTMLButtonElement>(null);
  /** A button that is pressed and goes away leaves the focus here. */
  const keepFocus = () => button.current?.focus();
  useEffect(() => {
    if (!tries) return;
    const end = () => trySpokenStart(false);
    // Nobody tries any more once the window is away.
    const ifHidden = () => document.hidden && end();
    const timer = setTimeout(end, TRIES_FOR_MS);
    document.addEventListener("visibilitychange", ifHidden);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", ifHidden);
    };
  }, [tries]);
  useEffect(() => () => trySpokenStart(false), []);
  const accept = (text: string) => {
    changeDictationSettings({
      spokenStartLearned: [
        ...learned.filter((one) => one !== text),
        text,
      ].slice(-MOST_LEARNED),
    });
    trySpokenStart(true);
    keepFocus();
  };
  const forget = (text: string) => {
    changeDictationSettings({
      spokenStartLearned: learned.filter((one) => one !== text),
    });
    keepFocus();
  };
  return (
    <>
      <div className="studio-spoken-try">
        <button
          ref={button}
          type="button"
          className="studio-button secondary"
          // Not "disabled": that would lose the focus.
          aria-disabled={canTry ? undefined : true}
          onClick={() => canTry && trySpokenStart(!tries)}
        >
          {t(tries ? "studio.voiceStart.try.stop" : "studio.voiceStart.try")}
        </button>
        <p role="status">
          {tries &&
            (heard
              ? t(
                  heard.starts
                    ? "studio.voiceStart.heard.starts"
                    : "studio.voiceStart.heard.nothing",
                  { text: heard.text },
                )
              : t("studio.voiceStart.try.say", { words }))}
        </p>
        {tries && heard && canBeLearned(heard) && (
          <button
            type="button"
            className="studio-button secondary"
            onClick={() => accept(heard.text)}
          >
            {t("studio.voiceStart.accept")}
          </button>
        )}
      </div>
      {learned.length > 0 && (
        <div className="studio-spoken-learned">
          <span id="spoken-start-learned">
            {t("studio.voiceStart.learned")}
          </span>
          <ul aria-labelledby="spoken-start-learned">
            {learned.map((text) => (
              <li key={text}>
                {text}
                <button
                  type="button"
                  className="studio-button secondary"
                  aria-label={t("studio.voiceStart.learned.remove", { text })}
                  title={t("studio.voiceStart.learned.remove", { text })}
                  onClick={() => forget(text)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

/** Words that start a dictation, or a question, without a key. */
export function StudioSpokenStart() {
  const t = useT();
  const {
    spokenStart: on,
    spokenStartWords: words,
    spokenStartOpens: opens,
    spokenStartPause: pause,
  } = useDictationSettings();
  const { state, slow, problem } = useSpokenStart();
  if (!spokenStartHere()) return null;
  const said = STATES[state];
  return (
    <section className="studio-card" aria-labelledby="spoken-start">
      <h3 id="spoken-start">{t("studio.voiceStart.title")}</h3>
      <StudioOption
        title={t("studio.voiceStart.on")}
        effect={t("studio.voiceStart.on.effect")}
        checked={on}
        onChange={(spokenStart) => changeDictationSettings({ spokenStart })}
      />
      <p role="status" className="studio-muted">
        {on && said ? t(said, { words }) : ""}
        {on && state === "listening" && slow
          ? ` ${t("studio.voiceStart.slow")}`
          : ""}
      </p>
      {on && problem && (
        <p role="alert" className="studio-notice">
          {t("studio.voiceStart.problem", { problem })}
        </p>
      )}
      {on && (
        <>
          <div className="studio-capture-grid">
            <Words />
            <label>
              {t("studio.voiceStart.opens")}
              <select
                value={opens}
                onChange={(event) => {
                  const chosen = SPOKEN_START_OPENS.find(
                    (one) => one === event.target.value,
                  );
                  if (chosen)
                    changeDictationSettings({ spokenStartOpens: chosen });
                }}
              >
                {SPOKEN_START_OPENS.map((one) => (
                  <option value={one} key={one}>
                    {t(OPENS[one])}
                  </option>
                ))}
              </select>
              <small className="studio-capture-effect">
                {t("studio.voiceStart.opens.effect")}
                {opens === "question" &&
                  ` ${t("studio.voiceStart.opens.question.effect")}`}
              </small>
            </label>
            <label>
              {t("studio.voiceStart.pause")}
              <select
                value={pause}
                onChange={(event) =>
                  changeDictationSettings({
                    spokenStartPause: Number(event.target.value),
                  })
                }
              >
                {SPOKEN_START_PAUSES.map((one) => (
                  <option value={one} key={one}>
                    {t("studio.capture.seconds", { count: one })}
                  </option>
                ))}
              </select>
              <small className="studio-capture-effect">
                {t("studio.voiceStart.pause.effect")}
              </small>
            </label>
          </div>
          <Try />
        </>
      )}
    </section>
  );
}
