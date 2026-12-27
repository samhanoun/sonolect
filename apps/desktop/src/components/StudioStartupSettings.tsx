import { useEffect, useState } from "react";
import { isTauriRuntime, isWindowsPlatform } from "../desktopNative";
import { useDictationSettings } from "../dictationSettings";
import { useT, type LocaleKeys } from "../i18n";
import { nativeProviderCall } from "../providerSettings";
import "../styles/shell.css";
import { hideBubbleFromSharing } from "../trayBridge";
import { StudioOption } from "./StudioOption";

type WithWindows = { supported: boolean; on: boolean };

/** What the running Sonolect does when it is started again with a word. */
const WORDS = [
  ["--toggle", "studio.startup.word.toggle"],
  ["--start", "studio.startup.word.start"],
  ["--stop", "studio.startup.word.stop"],
  ["--cancel", "studio.startup.word.cancel"],
  ["--paste-last", "studio.startup.word.pasteLast"],
  ["--show", "studio.startup.word.show"],
] as const satisfies readonly (readonly [string, LocaleKeys])[];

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

/** How Sonolect sits in Windows. Elsewhere there is nothing to set yet. */
export function StudioStartupSettings() {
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
    <section className="studio-card" aria-labelledby="startup-settings">
      <h3 id="startup-settings">{t("studio.startup.title")}</h3>
      <StartsWithWindows />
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
      <details className="studio-shell-words">
        <summary>{t("studio.startup.words")}</summary>
        <p className="studio-muted">{t("studio.startup.words.hint")}</p>
        <ul>
          {WORDS.map(([word, effect]) => (
            <li key={word}>
              <code>sonolect_desktop.exe {word}</code> <span>{t(effect)}</span>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
