import { useEffect, useRef, useState } from "react";
import { Check, Download, Keyboard, Mic, RotateCcw } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { formatSize } from "../captureStorage";
import {
  hooksAvailable,
  isMacPlatform,
  isTauriRuntime,
  registerShortcut,
  tryShortcut,
  type ShortcutState,
} from "../desktopNative";
import { displayAccelerator } from "../dictationBubble";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import {
  FIRST_STEPS,
  keepFirstRun,
  languagesToBegin,
  openFirstSteps,
  recommendedModel,
  stepDone,
  stepFrom,
  useFirstRun,
  type FirstStep,
} from "../firstRun";
import { LAUNCH_LOCALES, LOCALE_NAMES, useT, type LocaleKeys } from "../i18n";
import { MOST_LANGUAGES } from "../liveCapture";
import {
  MODEL_IDS,
  installModel,
  lookForModels,
  selectModel,
  useModelInstall,
  type ModelId,
} from "../modelInstall";
import { practiseIn } from "../practice";
import {
  findShortcutConflict,
  shortcutKeyNames,
  shortcutRefusal,
  suggestShortcut,
} from "../shortcuts";
import { useProviderStore } from "../providerSettings";
import { goesToService } from "../speechServices";
import { STT_LANGUAGES } from "../sttLanguages";
import { useDesktopStore } from "../store/appStore";
import { useGraphicsCards } from "./StudioGraphicsCard";
import { MicrophoneChoice } from "./StudioMicrophone";
import {
  useKeysText,
  useRecordedKeys,
  useShortcutName,
} from "./StudioShortcuts";
import { useMicrophoneTest } from "./useMicrophoneTest";
import "../styles/capture.css";
import "../styles/firstrun.css";

/** What a step needs below it: how to go on, and whether it works already. */
type StepProps = { done: boolean };

const store = () => useDesktopStore.getState();

/** The keys of a shortcut, each on a key of its own. */
function KeyCaps({ keys, lit = false }: { keys: string; lit?: boolean }) {
  const t = useT();
  const names = shortcutKeyNames(t);
  return (
    <span className={`studio-first-keys ${lit ? "lit" : ""}`}>
      {keys.split("+").map((key) => (
        <kbd key={key}>{displayAccelerator(key, isMacPlatform(), names)}</kbd>
      ))}
    </span>
  );
}

/** Says that something works. Always there, so that it is read out. */
function Works({ text }: { text: string }) {
  return (
    <p role="status" className="studio-first-works">
      {text && (
        <>
          <Check size={16} aria-hidden="true" />
          {text}
        </>
      )}
    </p>
  );
}

/* 1. Languages */

function saveLanguages(languages: string[]) {
  changeDictationSettings({ languages });
  // A single one needs no finding out.
  store().setSttLanguage(languages.length === 1 ? languages[0]! : "auto");
}

function LanguageStep({
  spoken: languages,
  onChange,
}: {
  spoken: string[];
  onChange: (languages: string[]) => void;
}) {
  const t = useT();
  const locale = useDesktopStore((state) => state.locale);
  const full = languages.length >= MOST_LANGUAGES;
  const single = STT_LANGUAGES.find(({ code }) => code === languages[0]);
  return (
    <>
      <fieldset>
        <legend>{t("studio.firstRun.language.interface")}</legend>
        <div className="studio-choices">
          {LAUNCH_LOCALES.map((one) => (
            <label className="studio-choice" key={one} lang={one}>
              <input
                type="radio"
                name="first-locale"
                checked={locale === one}
                onChange={() => store().setLocale(one)}
              />
              <strong>{LOCALE_NAMES[one]}</strong>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset aria-describedby="first-languages">
        <legend>{t("studio.firstRun.language.spoken")}</legend>
        <div className="studio-capture-languages">
          {STT_LANGUAGES.filter(({ code }) => code !== "auto").map(
            ({ code, nativeName }) => (
              <label key={code} lang={code}>
                <input
                  type="checkbox"
                  checked={languages.includes(code)}
                  disabled={full && !languages.includes(code)}
                  onChange={(event) =>
                    onChange(
                      event.target.checked
                        ? [...languages, code]
                        : languages.filter((other) => other !== code),
                    )
                  }
                />
                <span>{nativeName}</span>
              </label>
            ),
          )}
        </div>
        <p className="studio-muted" id="first-languages" role="status">
          {languages.length > 1
            ? t("studio.firstRun.language.several")
            : single
              ? t("studio.firstRun.language.single", {
                  language: single.nativeName,
                })
              : t("studio.firstRun.language.none")}
        </p>
      </fieldset>
    </>
  );
}

/* 2. Speech model */

const MODEL_TEXTS: Record<ModelId, readonly [LocaleKeys, LocaleKeys]> = {
  "base-q8_0": ["studio.firstRun.model.base", "studio.firstRun.model.baseHint"],
  "small-q8_0": [
    "studio.firstRun.model.small",
    "studio.firstRun.model.smallHint",
  ],
  "large-v3-turbo-q5_0": [
    "studio.firstRun.model.large",
    "studio.firstRun.model.largeHint",
  ],
};

function ModelStep() {
  const t = useT();
  const modelPath = useDesktopStore((state) => state.whisperConfig.modelPath);
  const { models, status, installing, progress, error } = useModelInstall();
  const { cards, message, inUse } = useGraphicsCards(modelPath);
  const [picked, setPicked] = useState<ModelId>();
  const [file, setFile] = useState("");
  const [noFile, setNoFile] = useState(false);
  // Asked while the graphics cards are looked at: it takes a moment.
  const known = cards !== undefined || message !== "";
  const best = known
    ? recommendedModel({
        mac: isMacPlatform(),
        card: inUse,
        threads: navigator.hardwareConcurrency || 4,
      })
    : undefined;
  const ready = Boolean(status?.ready);
  const used = models.find(({ path }) => ready && path === status?.path)?.id;
  const selected =
    picked ?? MODEL_IDS.find((id) => id === (installing ?? used)) ?? best;
  const model = models.find(({ id }) => id === selected);
  const reason: LocaleKeys = isMacPlatform()
    ? "studio.firstRun.model.whyMac"
    : inUse
      ? "studio.firstRun.model.whyCard"
      : best === "small-q8_0"
        ? "studio.firstRun.model.whySmall"
        : "studio.firstRun.model.whyBase";

  const takeFile = async () => {
    const before = store().whisperConfig;
    const path = file.trim();
    setNoFile(false);
    store().setWhisperConfig({ ...before, modelPath: path });
    await lookForModels(path);
    if (useModelInstall.getState().status?.ready) return;
    // The one from before stays in use.
    store().setWhisperConfig(before);
    await lookForModels(before.modelPath);
    setNoFile(true);
  };

  return (
    <>
      <fieldset disabled={installing !== null}>
        <legend className="studio-first-hidden">
          {t("studio.firstRun.model.name")}
        </legend>
        <div className="studio-first-models">
          {MODEL_IDS.map((id) => {
            const [name, hint] = MODEL_TEXTS[id];
            const size = models.find((one) => one.id === id)?.sizeBytes;
            return (
              <label className="studio-choice" key={id}>
                <input
                  type="radio"
                  name="first-model"
                  checked={selected === id}
                  onChange={() => setPicked(id)}
                />
                <strong>
                  {t(name)}
                  {best === id && (
                    <span className="studio-tag green">
                      {t("studio.firstRun.model.best")}
                    </span>
                  )}
                  {used === id && (
                    <span className="studio-tag">
                      {t("studio.palette.now")}
                    </span>
                  )}
                </strong>
                <small>{t(hint)}</small>
                {size !== undefined && (
                  <small className="studio-first-size">
                    {sizeOf(size, t.locale)}
                  </small>
                )}
              </label>
            );
          })}
        </div>
      </fieldset>
      <p className="studio-muted">
        {best
          ? t(reason, { card: cards?.chosen ?? "" })
          : t("studio.firstRun.model.looking")}
      </p>
      <div className="studio-first-action">
        {installing ? (
          <>
            <progress
              className="studio-progress"
              max={100}
              value={progress}
              aria-label={t("studio.settings.downloading", { progress })}
            />
            <p>{t("studio.firstRun.model.downloading", { progress })}</p>
          </>
        ) : model?.installed ? (
          model.id !== used && (
            <button
              type="button"
              className="studio-button"
              onClick={() => selectModel(model.id, model.path)}
            >
              {t("studio.settings.whisperUseInstalled")}
            </button>
          )
        ) : (
          <button
            type="button"
            className="studio-button"
            disabled={!selected || !isTauriRuntime()}
            onClick={() => selected && void installModel(selected)}
          >
            <Download size={15} aria-hidden="true" />
            {model
              ? t("studio.firstRun.model.download", {
                  size: sizeOf(model.sizeBytes, t.locale),
                })
              : t("studio.settings.install")}
          </button>
        )}
      </div>
      {error && !installing && (
        <p role="alert" className="studio-notice">
          {t("studio.firstRun.model.failed")} {error}
        </p>
      )}
      <Works
        text={ready && !installing ? t("studio.firstRun.model.ready") : ""}
      />
      <details className="studio-details">
        <summary>{t("studio.settings.existingModel")}</summary>
        <label>
          {t("studio.settings.modelPath")}
          <span className="studio-first-file">
            <input
              value={file}
              aria-describedby="first-file"
              onChange={(event) => {
                setFile(event.target.value);
                setNoFile(false);
              }}
            />
            <button
              type="button"
              className="studio-button secondary"
              disabled={!file.trim() || installing !== null}
              onClick={() => void takeFile()}
            >
              {t("studio.firstRun.model.useFile")}
            </button>
          </span>
        </label>
        <p className="studio-muted" id="first-file" role="status">
          {noFile && t("studio.firstRun.model.noFile")}
        </p>
      </details>
    </>
  );
}

/** To the nearest megabyte: nobody needs more to decide. */
const sizeOf = (bytes: number, locale: string) =>
  formatSize(Math.round(bytes / 1e6) * 1e6, locale);

/* 3. Microphone */

/** Long enough to find the switch of a headset. */
const CHECK_MS = 60_000;
/** A voice takes a moment to come. After that, help is welcome. */
const SILENCE_MS = 5000;

function MicrophoneStep({ done }: StepProps) {
  const t = useT();
  const test = useMicrophoneTest(CHECK_MS);
  const { testing, heard } = test;
  const [silent, setSilent] = useState(false);
  useEffect(() => {
    if (heard) stepDone("microphone");
  }, [heard]);
  useEffect(() => {
    if (!testing || heard) return;
    const timer = setTimeout(() => setSilent(true), SILENCE_MS);
    return () => {
      clearTimeout(timer);
      setSilent(false);
    };
  }, [testing, heard]);
  return (
    <>
      <MicrophoneChoice
        microphones={test.microphones}
        nameOf={test.nameOf}
        onChange={() => {
          void test.stop();
          test.clearMessage();
        }}
      />
      <div className="studio-first-action">
        <button
          type="button"
          className={`studio-button ${testing || done ? "secondary" : ""}`}
          disabled={test.busy || test.opening}
          onClick={() => void (testing ? test.stop() : test.start())}
        >
          <Mic size={15} aria-hidden="true" />
          {t(testing ? "studio.mic.stopTest" : "studio.mic.test")}
        </button>
        <div
          className={`studio-mic-meter ${testing ? "live" : ""}`}
          role="meter"
          aria-label={t("studio.mic.level")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={test.percent}
        >
          <i style={{ width: `${test.percent}%` }} />
        </div>
      </div>
      {!heard && (
        <p className="studio-muted" role="status">
          {test.message ||
            (silent
              ? t("studio.firstRun.microphone.silent")
              : testing
                ? t("studio.firstRun.microphone.speak")
                : "")}
        </p>
      )}
      <Works text={done ? t("studio.firstRun.microphone.works") : ""} />
    </>
  );
}

/* 4. Shortcut */

const HOLD = "pushToTalk";
const SLOT = { action: HOLD } as const;

function ShortcutStep({ done }: StepProps) {
  const t = useT();
  const keysText = useKeysText();
  const nameOf = useShortcutName();
  const shortcuts = useDesktopStore((state) => state.shortcuts);
  const states = useDesktopStore((state) => state.shortcutStates);
  const tapToLock = useDictationSettings((state) => state.tapToLock);
  const keys = shortcuts[HOLD];
  const [state, setState] = useState<ShortcutState>();
  const [held, setHeld] = useState(false);
  const [recording, setRecording] = useState(false);
  const [refused, setRefused] = useState("");

  // The keys only light up here: a dictation belongs to the next step.
  useEffect(() => {
    if (recording) return;
    let gone = false;
    let letGo: (() => Promise<void>) | undefined;
    store().setShortcutsSuspended(true);
    void registerShortcut(keys, ({ state }) => {
      if (gone) return;
      setHeld(state === "down");
      if (state === "up") stepDone("shortcut");
    }).then((shortcut) => {
      if (gone) return void shortcut.unregister();
      letGo = shortcut.unregister;
      setState(shortcut.state);
      store().setShortcutState(keys, shortcut.state);
    });
    return () => {
      gone = true;
      setHeld(false);
      setState(undefined);
      void letGo?.();
      store().setShortcutsSuspended(false);
    };
  }, [keys, recording]);

  const choose = async (accelerator: string) => {
    const refusal = shortcutRefusal(accelerator, HOLD);
    if (refusal) return setRefused(t(refusal));
    if (accelerator !== keys) {
      const usedFor = findShortcutConflict(shortcuts, HOLD, accelerator);
      if (usedFor)
        return setRefused(
          t("studio.settings.shortcutConflict", { action: nameOf(usedFor) }),
        );
      const state = await tryShortcut(accelerator);
      if (state !== "works") {
        store().setShortcutState(accelerator, state);
        return setRefused(
          t(
            state === "taken"
              ? "studio.shortcuts.keptTaken"
              : "studio.shortcuts.keptImpossible",
            { keys: keysText(accelerator) },
          ),
        );
      }
      store().setShortcut(HOLD, [accelerator]);
    }
    setRefused("");
    setRecording(false);
  };
  useRecordedKeys(
    recording ? SLOT : null,
    (_, accelerator) => choose(accelerator),
    () => {
      setRefused("");
      setRecording(false);
    },
  );
  const fails = state !== undefined && state !== "works";
  const other = fails ? suggestShortcut(shortcuts, HOLD, states) : undefined;
  return (
    <>
      <div className="studio-first-stage">
        {recording ? (
          <p>{t("studio.settings.shortcutPressKeys")}</p>
        ) : (
          <KeyCaps keys={keys} lit={held} />
        )}
      </div>
      <p className="studio-muted" role="status">
        {recording
          ? refused ||
            t(
              hooksAvailable()
                ? "studio.shortcuts.pressHintAlone"
                : "studio.shortcuts.pressHint",
            )
          : fails
            ? t(
                state === "taken"
                  ? "studio.firstRun.shortcut.taken"
                  : "studio.firstRun.shortcut.impossible",
              )
            : done
              ? ""
              : t("studio.firstRun.shortcut.press")}
      </p>
      {!recording && (
        <Works
          text={done && !fails ? t("studio.firstRun.shortcut.works") : ""}
        />
      )}
      <div className="studio-first-action">
        {other && !recording && (
          <button
            type="button"
            className="studio-button"
            onClick={() => void choose(other)}
          >
            {t("studio.shortcuts.useInstead", { keys: keysText(other) })}
          </button>
        )}
        <button
          type="button"
          className="studio-button secondary"
          onClick={() => {
            setRefused("");
            setRecording(!recording);
          }}
        >
          <Keyboard size={15} aria-hidden="true" />
          {t(
            recording
              ? "studio.settings.shortcutCancelEdit"
              : "studio.firstRun.shortcut.change",
          )}
        </button>
      </div>
      {!recording && tapToLock !== "off" && (
        <p className="studio-muted">
          {t(
            tapToLock === "tap"
              ? "studio.firstRun.shortcut.tap"
              : "studio.firstRun.shortcut.doubleTap",
          )}
        </p>
      )}
    </>
  );
}

/* 5. Practice */

function PracticeStep({
  done,
  onModel,
}: StepProps & {
  /** Back to the model: nothing works without one. */
  onModel: () => void;
}) {
  const t = useT();
  const keys = useDesktopStore((state) => state.shortcuts[HOLD]);
  const { recordingState, dictationSource, liveTranscript, voiceError } =
    useDesktopStore(
      useShallow((state) => ({
        recordingState: state.recordingState,
        dictationSource: state.dictationSource,
        liveTranscript: state.liveTranscript,
        voiceError: state.voiceError,
      })),
    );
  const outcome = useDesktopStore((state) => state.dictationOutcome);
  const { status, installing, progress, error } = useModelInstall();
  const kept = useDictationSettings(
    (state) => state.keepDictations !== "nothing",
  );
  const [text, setText] = useState("");
  const [seconds, setSeconds] = useState<number>();
  const stoppedAt = useRef<number>(undefined);
  // The user's own speech service needs no model here.
  const service = useProviderStore((state) => state.preferences);
  const cloud = useDesktopStore((state) => state.privacyLevel === "cloud");
  const ready =
    (Boolean(status?.ready) && !installing) || goesToService(service, cloud);
  const mine = dictationSource !== "app";
  const listening = mine && recordingState === "recording";
  const starting = mine && recordingState === "requesting-permission";
  const writing = mine && recordingState === "uploading";

  useEffect(() => {
    if (writing) stoppedAt.current = performance.now();
  }, [writing]);
  useEffect(() => {
    if (!ready) return;
    const stop = practiseIn((said) => {
      setText((before) => (before ? `${before.trimEnd()} ${said}` : said));
      if (stoppedAt.current !== undefined)
        setSeconds(
          Math.ceil((performance.now() - stoppedAt.current) / 100) / 10,
        );
      stepDone("practice");
    });
    return () => {
      stop();
      const { recordingState, dictationSource } = store();
      if (dictationSource === "app") return;
      // Nobody would see what becomes of it.
      if (
        recordingState === "recording" ||
        recordingState === "requesting-permission"
      )
        store().cancelVoiceCapture();
      // It was read here: Home has nothing to say about it.
      else if (recordingState !== "uploading") store().resetVoiceCapture();
    };
  }, [ready]);

  if (!ready)
    return installing ? (
      <div className="studio-first-stage">
        <progress
          className="studio-progress"
          max={100}
          value={progress}
          aria-label={t("studio.settings.downloading", { progress })}
        />
        <p role="status">{t("studio.firstRun.practice.wait")}</p>
        <p className="studio-muted">
          {t("studio.settings.downloading", { progress })}
        </p>
      </div>
    ) : (
      <div className="studio-first-stage">
        <p role="status">
          {error
            ? `${t("studio.firstRun.model.failed")} ${error}`
            : t("studio.firstRun.practice.noModel")}
        </p>
        <button type="button" className="studio-button" onClick={onModel}>
          {t("studio.firstRun.practice.toModel")}
        </button>
      </div>
    );

  const failure = !mine
    ? ""
    : recordingState === "error" && voiceError
      ? t.message(voiceError)
      : outcome?.kind === "error"
        ? t.message(outcome.message)
        : outcome?.kind === "empty"
          ? t("studio.firstRun.practice.nothing")
          : "";
  return (
    <>
      <blockquote>{t("studio.firstRun.practice.sentence")}</blockquote>
      <div className="studio-first-hold">
        <KeyCaps keys={keys} lit={listening} />
        <button
          type="button"
          className="studio-button secondary"
          disabled={starting || writing}
          onClick={() => store().toggleRecording("hotkey")}
        >
          <Mic size={15} aria-hidden="true" />
          {t(
            listening
              ? "studio.tray.stop"
              : "studio.firstRun.practice.withoutKeys",
          )}
        </button>
      </div>
      <label>
        {t("studio.firstRun.practice.field")}
        <textarea
          rows={4}
          value={text}
          className={listening ? "live" : ""}
          placeholder={
            listening && liveTranscript
              ? liveTranscript
              : t("studio.firstRun.practice.here")
          }
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <p className="studio-muted" role="status">
        {starting
          ? t("studio.dock.starting")
          : listening
            ? t("studio.firstRun.practice.listening")
            : writing
              ? t("studio.dock.processing")
              : failure}
      </p>
      <Works
        text={
          done && !listening && !writing && !failure
            ? seconds === undefined
              ? t("studio.firstRun.practice.works")
              : t("studio.firstRun.practice.took", {
                  seconds: seconds.toLocaleString(t.locale),
                })
            : ""
        }
      />
      {done && (
        <p className="studio-muted">
          {t("studio.firstRun.practice.next")}{" "}
          {kept && t("studio.firstRun.practice.kept")}
        </p>
      )}
    </>
  );
}

/* All of them */

const NAMES: Record<FirstStep, LocaleKeys> = {
  language: "studio.firstRun.language.name",
  model: "studio.firstRun.model.name",
  microphone: "studio.mic.title",
  shortcut: "studio.firstRun.shortcut.name",
  practice: "studio.firstRun.practice.name",
};

/**
 * The first steps, one screen at a time and nothing else around them. Every
 * step can be passed, and the whole of it left.
 */
export function StudioFirstRun() {
  const t = useT();
  const { step, done } = useFirstRun(
    useShallow(({ step, done }) => ({ step, done })),
  );
  const modelPath = useDesktopStore((state) => state.whisperConfig.modelPath);
  const commandOpen = useDesktopStore((state) => state.commandOpen);
  const { status, installing, progress } = useModelInstall();
  const heading = useRef<HTMLHeadingElement>(null);
  const kept = useRef(false);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [step]);
  useEffect(() => {
    if (isTauriRuntime()) void lookForModels(modelPath);
  }, [modelPath]);
  const modelReady = Boolean(status?.ready) && !installing;
  useEffect(() => {
    if (modelReady) stepDone("model");
  }, [modelReady]);
  // There is nothing to navigate to from here.
  useEffect(() => {
    if (commandOpen) store().setCommandOpen(false);
  }, [commandOpen]);

  // The languages of the system are ticked to begin with.
  const [spoken, setSpoken] = useState(() =>
    languagesToBegin(
      useDictationSettings.getState().languages,
      store().sttLanguage,
      navigator.languages ?? [],
      STT_LANGUAGES.map(({ code }) => code),
    ),
  );
  /** With the first thing the user does: just looking saves nothing. */
  const keep = () => {
    if (!kept.current) keepFirstRun();
    kept.current = true;
  };

  const works = done.includes(step);
  const goTo = (next: FirstStep) => keepFirstRun({ step: next });
  const end = () => {
    keepFirstRun({ finished: true });
    store().setActiveView("home");
  };
  const next = stepFrom(step, 1);
  const before = stepFrom(step, -1);
  const passes =
    works || step === "language" || (step === "model" && installing !== null);
  return (
    <main
      className="studio-first"
      onClickCapture={keep}
      onKeyDownCapture={keep}
    >
      <header>
        <p className="studio-brand">
          sonolect<span>.</span>
        </p>
        <button
          type="button"
          className="studio-button ghost"
          onClick={() => {
            store().setActiveView("home");
            store().addToast("studio.firstRun.later.toast");
          }}
        >
          {t("studio.firstRun.later")}
        </button>
      </header>
      <nav aria-label={t("studio.firstRun.card")}>
        <ol>
          {FIRST_STEPS.map((one, index) => (
            <li key={one}>
              <button
                type="button"
                aria-current={one === step ? "step" : undefined}
                className={done.includes(one) ? "done" : ""}
                onClick={() => goTo(one)}
              >
                <i aria-hidden="true">
                  {done.includes(one) ? <Check size={13} /> : index + 1}
                </i>
                <span>
                  {t(NAMES[one])}
                  {done.includes(one) && (
                    <span className="studio-first-hidden">
                      {" "}
                      ({t("studio.firstRun.done")})
                    </span>
                  )}
                </span>
                {one === "model" && installing && (
                  <small>{t("studio.firstRun.percent", { progress })}</small>
                )}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <section className="studio-first-body" aria-labelledby="first-title">
        <h1 id="first-title" ref={heading} tabIndex={-1}>
          {t(`studio.firstRun.${step}.title`)}
        </h1>
        <p>{t(`studio.firstRun.${step}.text`)}</p>
        <div className="studio-first-step" key={step}>
          {step === "language" && (
            <LanguageStep
              spoken={spoken}
              onChange={(languages) => {
                setSpoken(languages);
                saveLanguages(languages);
              }}
            />
          )}
          {step === "model" && <ModelStep />}
          {step === "microphone" && <MicrophoneStep done={works} />}
          {step === "shortcut" && <ShortcutStep done={works} />}
          {step === "practice" && (
            <PracticeStep done={works} onModel={() => goTo("model")} />
          )}
        </div>
        <footer>
          {before && (
            <button
              type="button"
              className="studio-button ghost"
              onClick={() => goTo(before)}
            >
              {t("studio.palette.back")}
            </button>
          )}
          <button
            type="button"
            className={`studio-button ${passes ? "" : "secondary"}`}
            onClick={() => {
              if (step === "language") {
                // What was ticked from the start counts once it is confirmed.
                if (!useDictationSettings.getState().languages.length)
                  saveLanguages(spoken);
                stepDone("language");
              }
              if (next) goTo(next);
              else end();
            }}
          >
            {t(
              !next
                ? works
                  ? "studio.firstRun.finish"
                  : "studio.firstRun.finishWithout"
                : passes
                  ? "studio.firstRun.next"
                  : "studio.firstRun.skip",
            )}
          </button>
        </footer>
      </section>
    </main>
  );
}

/** The card in the settings that opens them, for the first time or again. */
export function FirstStepsCard() {
  const t = useT();
  const { done, left, finished } = useFirstRun(
    useShallow(({ done, left, finished }) => ({ done, left, finished })),
  );
  if (!isTauriRuntime()) return null;
  return (
    <section className="studio-card">
      <h3>{t("studio.firstRun.card")}</h3>
      <p className="studio-muted">{t("studio.firstRun.card.hint")}</p>
      <button
        type="button"
        className="studio-button secondary studio-first-open"
        onClick={openFirstSteps}
      >
        {left && !finished ? (
          t("studio.firstRun.resume", {
            done: done.length,
            all: FIRST_STEPS.length,
          })
        ) : (
          <>
            {finished && <RotateCcw size={15} aria-hidden="true" />}
            {t(finished ? "studio.firstRun.again" : "studio.firstRun.open")}
          </>
        )}
      </button>
    </section>
  );
}
