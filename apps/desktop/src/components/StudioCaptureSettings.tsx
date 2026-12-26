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
import { nativeProviderCall } from "../providerSettings";
import { STT_LANGUAGES } from "../sttLanguages";
import "../styles/capture.css";
import { UnheardNotice } from "./StudioModelHints";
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
  // Some models find the language out by themselves, whatever is ticked.
  const chooses = useModelThatHears()?.takesHints === false;
  const full = languages.length >= MOST_LANGUAGES;
  const change = (code: string, spoken: boolean) =>
    changeDictationSettings({
      languages: spoken
        ? [...languages, code]
        : languages.filter((other) => other !== code),
    });
  return (
    <section className="studio-card" aria-labelledby="capture-languages">
      <h3 id="capture-languages">{t("studio.capture.languages")}</h3>
      <p className="studio-muted" id="capture-languages-effect">
        {t(
          chooses
            ? "studio.capture.languages.menuOnly"
            : "studio.capture.languages.effect",
        )}
      </p>
      <div
        className="studio-capture-languages"
        role="group"
        aria-labelledby="capture-languages"
        aria-describedby="capture-languages-effect"
      >
        {STT_LANGUAGES.filter(({ code }) => code !== "auto").map(
          ({ code, nativeName }) => (
            <label key={code} lang={code}>
              <input
                type="checkbox"
                checked={languages.includes(code)}
                disabled={full && !languages.includes(code)}
                onChange={(event) => change(code, event.target.checked)}
              />
              <span>{nativeName}</span>
            </label>
          ),
        )}
      </div>
      <p className="studio-muted" role="status">
        {full
          ? t("studio.capture.languages.full", { count: MOST_LANGUAGES })
          : chooses
            ? ""
            : languages.length === 0
              ? t("studio.capture.languages.any")
              : languages.length === 1
                ? t("studio.capture.languages.single")
                : ""}
      </p>
      <UnheardNotice languages={languages} />
    </section>
  );
}

/** What stays on this computer, and in its memory. */
export function KeepAndFree() {
  const t = useT();
  const { keepDictations, freeModelAfter } = useDictationSettings();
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
