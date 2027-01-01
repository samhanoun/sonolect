import { useEffect, useState } from "react";
import { Copy } from "lucide-react";
import { examplesFor } from "../commandLine";
import { isTauriRuntime, isWindowsPlatform } from "../desktopNative";
import { useDictationSettings } from "../dictationSettings";
import { useT, type LocaleKeys } from "../i18n";
import { copyText } from "../pasteTarget";
import { nativeProviderCall } from "../providerSettings";
import "../styles/shell.css";
import { hideBubbleFromSharing } from "../trayBridge";
import { StudioOption } from "./StudioOption";

type WithWindows = { supported: boolean; on: boolean; program?: string };

/** What the running Sonolect does when it is started again with a word. */
const WORDS = [
  ["--toggle", "studio.startup.word.toggle"],
  ["--start", "studio.startup.word.start"],
  ["--stop", "studio.startup.word.stop"],
  ["--cancel", "studio.startup.word.cancel"],
  ["--paste-last", "studio.startup.word.pasteLast"],
  ["--copy-last", "studio.startup.word.copyLast"],
  ["--transform polish", "studio.startup.word.transform"],
  ["--language French", "studio.startup.word.language"],
  ["--microphone Headset", "studio.startup.word.microphone"],
  ["--notes", "studio.startup.word.notes"],
  ["--show", "studio.startup.word.show"],
  ["--list-models", "studio.startup.word.listModels"],
  ["--list-microphones", "studio.startup.word.listMicrophones"],
] as const satisfies readonly (readonly [string, LocaleKeys])[];

const TOOLS = [
  ["powerShell", "PowerShell", "studio.startup.example.powerShell"],
  ["autoHotkey", "AutoHotkey", "studio.startup.example.autoHotkey"],
  ["streamDeck", "Stream Deck", "studio.startup.example.streamDeck"],
] as const satisfies readonly (readonly [string, string, LocaleKeys])[];

/**
 * Whether Sonolect starts with Windows: for the settings and for the first
 * steps. Nothing where Windows does not start it.
 */
export function StartsWithWindows() {
  const t = useT();
  const [on, setOn] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const windows = isWindowsPlatform();

  useEffect(() => {
    if (!windows || !isTauriRuntime()) return;
    let gone = false;
    const look = () => {
      void nativeProviderCall<WithWindows>("starts_with_windows")
        .then(({ supported, on }) => {
          if (!gone && supported) setOn(on);
        })
        .catch(() => undefined);
    };
    look();
    // It can be switched off in the Task Manager meanwhile.
    window.addEventListener("focus", look);
    return () => {
      gone = true;
      window.removeEventListener("focus", look);
    };
  }, [windows]);

  if (!windows) return null;
  const change = async (on: boolean) => {
    setBusy(true);
    setError("");
    try {
      setOn(
        (await nativeProviderCall<WithWindows>("start_with_windows", { on }))
          .on,
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <StudioOption
        title={t("studio.startup.withWindows")}
        effect={t("studio.startup.withWindows.effect")}
        checked={on ?? false}
        disabled={busy || on === undefined}
        onChange={(on) => void change(on)}
      />
      {error && (
        <p className="studio-shell-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

/** Dictation from scripts and key pads: the words, and examples to copy. */
export function ScriptSettings() {
  const t = useT();
  const [program, setProgram] = useState("sonolect_desktop.exe");
  const [said, setSaid] = useState("");
  const examples = examplesFor(program);
  useEffect(() => {
    if (!isTauriRuntime()) return;
    void nativeProviderCall<WithWindows>("starts_with_windows")
      .then(({ program }) => program && setProgram(program))
      .catch(() => undefined);
  }, []);
  if (!isWindowsPlatform()) return null;
  return (
    <section className="studio-card" aria-labelledby="script-settings">
      <h3 id="script-settings">{t("studio.startup.words")}</h3>
      <p className="studio-muted">{t("studio.startup.words.hint")}</p>
      <details className="studio-shell-words">
        <summary>{t("studio.startup.words.all")}</summary>
        <dl>
          {WORDS.map(([word, effect]) => (
            <div key={word}>
              <dt>
                <code>{word}</code>
              </dt>
              <dd>{t(effect)}</dd>
            </div>
          ))}
        </dl>
        <p className="studio-muted">{t("studio.startup.codes")}</p>
        {TOOLS.map(([id, name, hint]) => (
          <section key={id} aria-labelledby={`startup-${id}`}>
            <h4 id={`startup-${id}`}>{name}</h4>
            <p className="studio-muted">{t(hint)}</p>
            <pre className="studio-code" tabIndex={0}>
              {examples[id]}
            </pre>
            <button
              type="button"
              className="studio-button secondary"
              aria-label={t("studio.startup.example.copy", { name })}
              onClick={() =>
                void copyText(examples[id]).then((copied) =>
                  setSaid(
                    t(
                      copied
                        ? "studio.startup.example.copied"
                        : "studio.transcribe.copyBlocked",
                      { name },
                    ),
                  ),
                )
              }
            >
              <Copy size={15} />
              {t("studio.common.copy")}
            </button>
          </section>
        ))}
        {said && (
          <p role="status" className="studio-notice">
            {said}
          </p>
        )}
      </details>
    </section>
  );
}

/** Keeps the bubble out of what others see of this screen. */
export function HideFromSharing() {
  const t = useT();
  const hidden = useDictationSettings((state) => state.hideBubbleFromSharing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!isWindowsPlatform()) return null;
  const hide = async (on: boolean) => {
    setBusy(true);
    setError(undefined);
    try {
      await hideBubbleFromSharing(on);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <StudioOption
        title={t("studio.startup.hideBubble")}
        effect={t("studio.startup.hideBubble.effect")}
        checked={hidden}
        disabled={busy}
        onChange={(on) => void hide(on)}
      />
      {error && (
        <p className="studio-shell-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

/** How Sonolect sits in Windows. Elsewhere there is nothing to set yet. */
export function StudioStartupSettings() {
  const t = useT();
  if (!isWindowsPlatform()) return null;
  return (
    <section className="studio-card" aria-labelledby="startup-settings">
      <h3 id="startup-settings">{t("studio.startup.title")}</h3>
      <StartsWithWindows />
    </section>
  );
}
