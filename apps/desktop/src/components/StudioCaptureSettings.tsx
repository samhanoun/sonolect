import { useState } from "react";
import { isTauriRuntime } from "../desktopNative";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { useT, type LocaleKeys } from "../i18n";
import {
  KEEP_DICTATIONS,
  MOST_LANGUAGES,
  type KeepDictation,
} from "../liveCapture";
import { languageTitle } from "../languageList";
import { languageForMine } from "../nextLanguage";
import { nativeProviderCall } from "../providerSettings";
import { useDesktopStore } from "../store/appStore";
import "../styles/capture.css";
import { LanguagePicker } from "./StudioLanguages";
import { UnheardNotice, WeakLanguages } from "./StudioModelHints";
import { StudioOption } from "./StudioOption";
import { useModelThatHears } from "./useSpeechModel";

const READY_SECONDS = [0, 10, 30, 60] as const;
const TAIL_MS = [0, 250, 500, 1000] as const;
const SILENCE_SECONDS = [0, 30, 60, 120, 300] as const;
const LONGEST_MINUTES = [0, 10, 30, 60, 120] as const;
const FREE_MINUTES = [0, 5, 15, 60] as const;

const KEEP_TEXTS = {
  all: ["studio.capture.keep.all", "studio.capture.keep.all.effect"],
  text: ["studio.capture.keep.text", "studio.capture.keep.text.effect"],
  nothing: [
    "studio.capture.keep.nothing",
    "studio.capture.keep.nothing.effect",
  ],
} as const satisfies Record<KeepDictation, readonly [LocaleKeys, LocaleKeys]>;

/** One question with a few numbers to choose from. */
function Choose({
  label,
  effect,
  value,
  values,
  name,
  onChange,
}: {
  label: string;
  effect: string;
  value: number;
  values: readonly number[];
  name: (value: number) => string;
  onChange: (value: number) => void;
}) {
  // A value from a file the user edited stays visible.
  const all = values.includes(value) ? values : [...values, value];
  return (
    <label>
      {label}
      <select
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {all.map((one) => (
          <option value={one} key={one}>
            {name(one)}
          </option>
        ))}
      </select>
      <small className="studio-capture-effect">{effect}</small>
    </label>
  );
}

/** When a dictation starts listening, and when it stops. */
export function StartAndEnd() {
  const t = useT();
  const settings = useDictationSettings();
  const seconds = (value: number) =>
    value < 60
      ? t("studio.capture.seconds", { count: value })
      : value === 60
        ? t("studio.capture.oneMinute")
        : t("studio.capture.minutes", { count: value / 60 });
  const minutes = (value: number) =>
    value === 0 ? t("studio.capture.never") : seconds(value * 60);
  return (
    <section className="studio-card" aria-labelledby="capture-start">
      <h3 id="capture-start">{t("studio.capture.title")}</h3>
      <div className="studio-capture-grid">
        <Choose
          label={t("studio.capture.ready")}
          effect={t("studio.capture.ready.effect")}
          value={settings.micReadySeconds}
          values={READY_SECONDS}
          name={(value) =>
            value ? seconds(value) : t("studio.capture.ready.off")
          }
          onChange={(micReadySeconds) =>
            changeDictationSettings({ micReadySeconds })
          }
        />
        <Choose
          label={t("studio.capture.tail")}
          effect={t("studio.capture.tail.effect")}
          value={settings.tailMs}
          values={TAIL_MS}
          name={(value) =>
            value
              ? t("studio.capture.tail.upTo", {
                  seconds: (value / 1000).toLocaleString(t.locale),
                })
              : t("studio.capture.tail.off")
          }
          onChange={(tailMs) => changeDictationSettings({ tailMs })}
        />
        <Choose
          label={t("studio.capture.silence")}
          effect={t("studio.capture.silence.effect")}
          value={settings.stopAfterSilence}
          values={SILENCE_SECONDS}
          name={(value) => (value ? seconds(value) : t("studio.capture.never"))}
          onChange={(stopAfterSilence) =>
            changeDictationSettings({ stopAfterSilence })
          }
        />
        <Choose
          label={t("studio.capture.longest")}
          effect={t("studio.capture.longest.effect")}
          value={settings.longestDictation}
          values={LONGEST_MINUTES}
          name={minutes}
          onChange={(longestDictation) =>
            changeDictationSettings({ longestDictation })
          }
        />
      </div>
      <StudioOption
        title={t("studio.capture.quiet")}
        effect={t("studio.capture.quiet.effect")}
        checked={settings.quietVoice}
        onChange={(quietVoice) => changeDictationSettings({ quietVoice })}
      />
    </section>
  );
}

/** The languages the user speaks, for a dictation that finds out which. */
export function MyLanguages() {
  const t = useT();
  const { languages } = useDictationSettings();
  const spoken = useDesktopStore((state) => state.sttLanguage);
  const setSpoken = useDesktopStore((state) => state.setSttLanguage);
  // Some models find the language out by themselves, whatever is ticked.
  const chooses = useModelThatHears()?.takesHints === false;
  const full = languages.length >= MOST_LANGUAGES;
  // The only one they speak is as good as found out.
  const fixed =
    !chooses &&
    spoken !== "auto" &&
    !(languages.length === 1 && languages[0] === spoken);
  return (
    <section className="studio-card" aria-labelledby="capture-languages">
      <h3 id="capture-languages">{t("studio.capture.languages")}</h3>
      <p className="studio-muted" id="capture-languages-effect">
        {t(
          chooses
            ? "studio.capture.languages.noHints"
            : "studio.capture.languages.effect",
        )}
      </p>
      <LanguagePicker
        chosen={languages}
        onChange={(mine) => {
          changeDictationSettings({ languages: mine });
          setSpoken(languageForMine(spoken, languages, mine));
        }}
        labelledBy="capture-languages"
        describedBy="capture-languages-effect"
      />
      <p className="studio-muted" role="status">
        {full
          ? t("studio.capture.languages.full", { count: MOST_LANGUAGES })
          : chooses || fixed
            ? ""
            : languages.length === 0
              ? t("studio.capture.languages.any")
              : t(
                  languages.length === 1
                    ? "studio.capture.languages.single"
                    : "studio.capture.languages.several",
                )}
      </p>
      {fixed && (
        <p role="status" className="studio-notice studio-undoable">
          {t("studio.capture.languages.fixed", {
            language: languageTitle(spoken, t),
          })}{" "}
          {languages.length > 1 && t("studio.capture.languages.fixed.change")}
          <button
            type="button"
            className="studio-button secondary"
            onClick={() => setSpoken("auto")}
          >
            {t("studio.capture.languages.detect")}
          </button>
        </p>
      )}
      <UnheardNotice languages={languages} />
      <WeakLanguages languages={languages} />
    </section>
  );
}

/** How long the speech model stays in memory. */
export function ModelMemory() {
  const t = useT();
  const { freeModelAfter } = useDictationSettings();
  const [freeing, setFreeing] = useState(false);
  const [message, setMessage] = useState("");
  const free = async () => {
    setFreeing(true);
    try {
      await nativeProviderCall<void>("free_local_model");
      setMessage(t("studio.capture.free.done"));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setFreeing(false);
    }
  };
  return (
    <section className="studio-card" aria-labelledby="capture-memory">
      <h3 id="capture-memory">{t("studio.capture.memory")}</h3>
      <div className="studio-capture-memory">
        <Choose
          label={t("studio.capture.free")}
          effect={t("studio.capture.free.effect")}
          value={freeModelAfter}
          values={FREE_MINUTES}
          name={(value) =>
            value === 0
              ? t("studio.capture.never")
              : t("studio.capture.minutes", { count: value })
          }
          onChange={(freeModelAfter) =>
            changeDictationSettings({ freeModelAfter })
          }
        />
        {isTauriRuntime() && (
          <button
            type="button"
            className="studio-button secondary"
            disabled={freeing}
            onClick={() => void free()}
          >
            {t("studio.capture.free.now")}
          </button>
        )}
      </div>
      {message && (
        <p className="studio-inline-status" role="status">
          {message}
        </p>
      )}
    </section>
  );
}

/** What is kept of a dictation once it is written. */
export function WhatStays() {
  const t = useT();
  const { keepDictations } = useDictationSettings();
  return (
    <section className="studio-card" aria-labelledby="capture-keep">
      <h3 id="capture-keep">{t("studio.capture.keep")}</h3>
      <p className="studio-muted" id="capture-keep-effect">
        {t("studio.capture.keep.effect")}
      </p>
      <div
        className="studio-choices"
        role="radiogroup"
        aria-labelledby="capture-keep"
        aria-describedby="capture-keep-effect"
      >
        {KEEP_DICTATIONS.map((choice) => {
          const [title, effect] = KEEP_TEXTS[choice];
          return (
            <label key={choice} className="studio-choice">
              <input
                type="radio"
                name="keep-dictations"
                checked={keepDictations === choice}
                onChange={() =>
                  changeDictationSettings({ keepDictations: choice })
                }
              />
              <strong>{t(title)}</strong>
              <small>{t(effect)}</small>
            </label>
          );
        })}
      </div>
    </section>
  );
}
