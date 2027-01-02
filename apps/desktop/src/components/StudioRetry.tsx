import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Columns2, RefreshCw, X } from "lucide-react";
import { restorePreviousText, type SavedCapture } from "../captureStorage";
import { CLEANUP_LEVELS, type CleanupLevel } from "../cleanup";
import { useDictationSettings } from "../dictationSettings";
import { getT, useT, type LocaleKeys } from "../i18n";
import { captureKind, shownText, textBefore } from "../libraryView";
import {
  compareTexts,
  sayInLibrary,
  stopTranscribing,
  useLibraryWork,
} from "../libraryWork";
import { unheard, useLocalModel } from "../localModel";
import { localizeNativeMessage } from "../nativeMessages";
import {
  nativeProviderCall,
  useProviderStore,
  usesSpeechService,
} from "../providerSettings";
import {
  OWN_LANGUAGE,
  retrySeen,
  useRetries,
  type RetryChoice,
} from "../retries";
import { useDesktopStore } from "../store/appStore";
import { getLanguageByCode, languagesOf } from "../sttLanguages";
import { diffTexts, type DiffPart } from "../textDiff";
import { LanguageOptions } from "./StudioLanguages";
import { languageList } from "./StudioModelHints";
import { useLanguagesInUse } from "./useSpeechModel";
import "../styles/retry.css";

const MODEL_NAMES: Record<string, LocaleKeys | undefined> = {
  "base-q8_0": "studio.settings.whisperPresetBase",
  "small-q8_0": "studio.settings.whisperPresetSmall",
  "large-v3-turbo-q5_0": "studio.settings.whisperPresetTurbo",
  "parakeet-tdt-0.6b-v3-q4_k": "studio.settings.parakeetPreset",
};

type ModelFile = {
  id: string;
  filename: string;
  path: string;
  installed: boolean;
  languages?: readonly string[] | null;
};

const ONLINE = "online";

/**
 * Asks how recordings are transcribed again. The language is that of the
 * recording as far as it is known: the one that is dictated in now says
 * nothing about it.
 */
export function RetryForm({
  captures,
  onStart,
  onClose,
}: {
  captures: readonly SavedCapture[];
  onStart: (choice: RetryChoice) => void;
  onClose: () => void;
}) {
  const t = useT();
  const usual = useDesktopStore((state) => state.whisperConfig.modelPath);
  const sttLanguage = useDesktopStore((state) => state.sttLanguage);
  const cloud = useDesktopStore((state) => state.privacyLevel === "cloud");
  const online = useProviderStore((state) => state.preferences.stt);
  const { cleanupLevel, textModel } = useDictationSettings();
  const [models, setModels] = useState<ModelFile[]>([]);
  const [model, setModel] = useState(usual || "");
  const several = captures.length > 1;
  const known = useMemo(
    () => [
      ...new Set(
        captures.flatMap(languagesOf).filter((code) => getLanguageByCode(code)),
      ),
    ],
    [captures],
  );
  // The form stays while more recordings are selected: until the user has
  // chosen a language, it is the one that fits those of now. A recording with
  // several is heard piece by piece.
  const [picked, setLanguage] = useState<string>();
  const usualLanguage = several
    ? OWN_LANGUAGE
    : known.length > 1
      ? "auto"
      : (known[0] ?? sttLanguage);
  const language =
    picked && (several || picked !== OWN_LANGUAGE) ? picked : usualLanguage;
  const dictated = captures.some((one) => captureKind(one) === "dictation");
  const [cleanup, setCleanup] = useState<CleanupLevel>(
    textModel ? cleanupLevel : "off",
  );
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    form.current?.querySelector("select")?.focus();
    let gone = false;
    void nativeProviderCall<ModelFile[]>("list_local_models")
      .then((found) => {
        if (!gone && Array.isArray(found))
          setModels(found.filter((one) => one.installed));
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, []);
  const mine = useLanguagesInUse();
  // The language of the recording says more than those of the user.
  const spoken = known.length ? known : mine;
  const inUse = useLocalModel((state) => state.model);
  const others = models.filter(
    (one) => one.path !== usual && !unheard(one, spoken).length,
  );
  const named = (one: ModelFile) => {
    const name = MODEL_NAMES[one.id];
    return name ? t(name) : one.filename;
  };
  const current = models.find(({ path }) => path === usual);
  const chosen =
    model === ONLINE
      ? undefined
      : (models.find(({ path }) => path === model) ??
        (model === (usual || "") ? inUse : undefined));
  // Some models find the language out by themselves. The field only depends on
  // the model, so that it never goes away under somebody's hands.
  const asksLanguage = !chosen?.languages;
  const missed = chosen ? unheard(chosen, spoken) : [];
  const told = asksLanguage
    ? language
    : missed.length || !known.length
      ? "auto"
      : several
        ? OWN_LANGUAGE
        : known.length > 1
          ? "auto"
          : known[0]!;
  // The recording leaves the computer then: only where that is allowed.
  const mayGoOnline = usesSpeechService(cloud) && Boolean(online.model);
  const goesOnline = model === ONLINE && mayGoOnline;
  return (
    <form
      ref={form}
      className="studio-library-panel"
      aria-label={t("studio.library.transcribeAgain")}
      onSubmit={(event) => {
        event.preventDefault();
        onStart({
          ...(goesOnline
            ? {
                modelPath: null,
                language: told,
                provider: online.provider,
                model: online.model,
              }
            : {
                modelPath: model && model !== ONLINE ? model : null,
                language: told,
              }),
          ...(dictated ? { cleanup } : {}),
        });
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      {asksLanguage && (
        <label>
          {t("studio.common.language")}
          <select
            aria-label={t("studio.common.language")}
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
          >
            {several && (
              <option value={OWN_LANGUAGE}>
                {t("studio.retry.ownLanguage")}
              </option>
            )}
            <option value="auto">{t("studio.settings.languageAuto")}</option>
            <LanguageOptions />
          </select>
        </label>
      )}
      <label>
        {t("studio.library.retryModel")}
        <select
          aria-label={t("studio.library.retryModel")}
          value={model}
          onChange={(event) => setModel(event.target.value)}
        >
          <option value={usual || ""}>
            {current
              ? t("studio.library.retryUsual", { name: named(current) })
              : t("studio.library.retryUsualModel")}
          </option>
          {others.map((one) => (
            <option key={one.path} value={one.path}>
              {named(one)}
            </option>
          ))}
          {mayGoOnline && (
            <option value={ONLINE}>
              {t("studio.library.retryOnline", { name: online.model })}
            </option>
          )}
        </select>
      </label>
      {dictated && textModel && (
        <label>
          {t("studio.cleanup.title")}
          <select
            aria-label={t("studio.cleanup.title")}
            value={cleanup}
            onChange={(event) => setCleanup(event.target.value as CleanupLevel)}
          >
            {CLEANUP_LEVELS.map((level) => (
              <option key={level} value={level}>
                {t(`studio.cleanup.${level}`)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="studio-library-panel-buttons">
        <button className="studio-button">
          {t("studio.library.retryStart")}
        </button>
        <button type="button" className="studio-button ghost" onClick={onClose}>
          {t("studio.common.cancel")}
        </button>
      </div>
      <p className="studio-library-panel-note">
        {t(
          goesOnline
            ? "studio.library.retryOnlineNote"
            : "studio.library.retryNote",
        )}
        {!asksLanguage && ` ${t("studio.library.retryNoLanguage")}`}
        {missed.length > 0 &&
          ` ${t("studio.speechModels.unheard", {
            languages: languageList(missed, t),
          })}`}
      </p>
    </form>
  );
}

/** How far one recording is, or that it is still waiting. */
export function RetryState({ id }: { id: string }) {
  const t = useT();
  const running = useRetries((state) =>
    state.running?.id === id ? state.running : undefined,
  );
  const waiting = useRetries((state) => state.waiting.includes(id));
  if (!running)
    return waiting ? (
      <p className="studio-retry-state">{t("studio.retry.waiting")}</p>
    ) : null;
  const { percent, waits, cleaning } = running;
  return (
    <div className="studio-retry-state">
      <span role="status">
        {t(
          cleaning
            ? "studio.retry.cleaning"
            : waits
              ? "studio.retry.dictationFirst"
              : "studio.library.transcribing",
        )}
      </span>
      <progress
        aria-label={t("studio.retry.progress")}
        max={100}
        // Without a number nobody knows how long it takes.
        {...(cleaning || waits || !percent ? {} : { value: percent })}
      />
      {!cleaning && percent > 0 && (
        <span aria-hidden="true">
          {(percent / 100).toLocaleString(t.locale, { style: "percent" })}
        </span>
      )}
      <button
        type="button"
        className="studio-link"
        onClick={({ currentTarget }) => {
          // The button is gone once it has stopped.
          currentTarget.closest<HTMLElement>("[data-row]")?.focus();
          stopTranscribing();
        }}
      >
        <X size={14} aria-hidden="true" />
        {t("studio.common.cancel")}
      </button>
    </div>
  );
}

/** The same in a few words, for the list. Nothing is announced from there. */
export function RetryInShort({
  id,
  stops,
}: {
  id: string;
  /** Whether it can be stopped from here: it is not the one that is open. */
  stops: boolean;
}) {
  const t = useT();
  const running = useRetries((state) =>
    state.running?.id === id ? state.running : undefined,
  );
  const waiting = useRetries((state) => state.waiting.includes(id));
  const end = useRetries((state) => state.ends[id]);
  if (!running && !waiting)
    return end === "new" ? (
      <span className="studio-library-item-state">
        {t("studio.compare.isNew")}
      </span>
    ) : null;
  const counted = running && !running.cleaning && !running.waits;
  return (
    <span className="studio-library-item-state">
      <RefreshCw size={13} aria-hidden="true" />
      {t(
        !running
          ? "studio.retry.waiting"
          : running.cleaning
            ? "studio.retry.cleaning"
            : running.waits
              ? "studio.retry.dictationFirst"
              : "studio.library.transcribing",
      )}
      {counted && running.percent > 0 && (
        <span>
          {(running.percent / 100).toLocaleString(t.locale, {
            style: "percent",
          })}
        </span>
      )}
      {running && stops && (
        <button
          type="button"
          className="studio-library-item-button"
          aria-label={t("studio.common.cancel")}
          title={t("studio.common.cancel")}
          onClick={({ currentTarget }) => {
            // The button is gone once it has stopped.
            currentTarget.closest<HTMLElement>("[data-row]")?.focus();
            stopTranscribing();
          }}
        >
          <X size={13} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

/** Several recordings, one after the other: which one it is at. */
export function RetryRow({
  onStop,
}: {
  /** The button is gone once it has stopped. */
  onStop: () => void;
}) {
  const t = useT();
  const { running, done, all } = useRetries();
  if (!running || all < 2) return null;
  return (
    <div className="studio-retry-row">
      <span>
        {t("studio.retry.of", {
          number: (done + 1).toLocaleString(t.locale),
          all: all.toLocaleString(t.locale),
        })}
      </span>
      <progress
        aria-label={t("studio.retry.progress")}
        value={done + running.percent / 100}
        max={all}
      />
      <button
        type="button"
        className="studio-button ghost"
        onClick={() => {
          onStop();
          stopTranscribing();
        }}
      >
        {t("studio.retry.stopAll")}
      </button>
    </div>
  );
}

function Side({
  name,
  parts,
  mark: Mark,
}: {
  name: string;
  parts: readonly DiffPart[];
  mark: "del" | "ins";
}) {
  return (
    <section aria-label={name}>
      <h4>{name}</h4>
      <p dir="auto">
        {parts.map(({ text, changed }, index) => {
          if (!changed) return text;
          // The space after the last word is no change to be seen.
          const words = text.trimEnd();
          return (
            <Fragment key={index}>
              <Mark>{words}</Mark>
              {text.slice(words.length)}
            </Fragment>
          );
        })}
      </p>
    </section>
  );
}

/** The new text beside the one from before, with the words that changed. */
export function CompareTexts({
  capture,
  refresh,
}: {
  capture: SavedCapture;
  refresh: () => Promise<void>;
}) {
  const t = useT();
  const comparing = useLibraryWork((state) => state.comparing === capture.id);
  const asked = useLibraryWork(
    (state) => state.comparing === capture.id && state.comparisonAsked,
  );
  const texts = useRef<HTMLDivElement>(null);
  const end = useRetries((state) => state.ends[capture.id]);
  const [busy, setBusy] = useState(false);
  const { previous } = capture;
  const before = previous && textBefore(capture, previous);
  const after = shownText(capture);
  const diff = useMemo(
    () =>
      comparing && before !== undefined ? diffTexts(before, after) : undefined,
    [comparing, before, after],
  );
  const open = diff !== undefined;
  useEffect(() => {
    if (!open || !asked) return;
    useLibraryWork.setState({ comparisonAsked: false });
    texts.current?.focus();
  }, [open, asked]);
  if (before === undefined) return null;
  const close = () => {
    // Back to the recording: the buttons are gone with the comparison.
    texts.current?.closest<HTMLElement>("[data-row]")?.focus();
    compareTexts("");
    retrySeen(capture.id);
  };
  const keepOld = async () => {
    setBusy(true);
    try {
      await restorePreviousText(nativeProviderCall, capture.id);
      close();
      await refresh();
      sayInLibrary(getT()("studio.captureText.putBackDone"));
    } catch (error) {
      sayInLibrary(
        localizeNativeMessage(
          error instanceof Error ? error.message : String(error),
          getT(),
        ),
      );
    } finally {
      setBusy(false);
    }
  };
  if (!diff)
    return end === "new" ? (
      <div className="studio-retry-state">
        <span>{t("studio.compare.isNew")}</span>
        <button
          type="button"
          className="studio-link"
          onClick={() => compareTexts(capture.id, true)}
        >
          <Columns2 size={14} aria-hidden="true" />
          {t("studio.compare.open")}
        </button>
      </div>
    ) : null;
  return (
    <div
      ref={texts}
      tabIndex={-1}
      className="studio-compare"
      role="group"
      aria-label={t("studio.compare.title")}
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
      }}
    >
      <p className="studio-compare-count">
        {!diff.compared
          ? t("studio.compare.tooDifferent")
          : diff.words
            ? t.count("studio.compare.words", diff.words)
            : t("studio.compare.onlySigns")}
      </p>
      <div className="studio-compare-sides">
        <Side name={t("studio.compare.old")} parts={diff.before} mark="del" />
        <Side name={t("studio.compare.new")} parts={diff.after} mark="ins" />
      </div>
      <div className="studio-library-panel-buttons">
        <button
          type="button"
          className="studio-button"
          disabled={busy}
          onClick={close}
        >
          {t("studio.compare.keepNew")}
        </button>
        <button
          type="button"
          className="studio-button secondary"
          disabled={busy}
          onClick={() => void keepOld()}
        >
          {t("studio.compare.keepOld")}
        </button>
      </div>
    </div>
  );
}
