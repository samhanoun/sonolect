import { useEffect, useState } from "react";
import { isTauriRuntime, isWindowsPlatform } from "../desktopNative";
import { useDictationSettings } from "../dictationSettings";
import { useT, type LocaleKeys } from "../i18n";
import { nativeProviderCall } from "../providerSettings";
import "../styles/shell.css";
import { hideBubbleFromSharing } from "../trayBridge";
import { StudioOption } from "./StudioOption";

type StartsWithWindows = { supported: boolean; on: boolean };

/** What the running Sonolect does when it is started again with a word. */
const WORDS = [
  ["--toggle", "studio.startup.word.toggle"],
  ["--start", "studio.startup.word.start"],
  ["--stop", "studio.startup.word.stop"],
  ["--cancel", "studio.startup.word.cancel"],
  ["--paste-last", "studio.startup.word.pasteLast"],
  ["--show", "studio.startup.word.show"],
] as const satisfies readonly (readonly [string, LocaleKeys])[];

/** How Sonolect sits in Windows. Elsewhere there is nothing to set yet. */
export function StudioStartupSettings() {
  const t = useT();
  const hidden = useDictationSettings((state) => state.hideBubbleFromSharing);
  const [withWindows, setWithWindows] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const windows = isWindowsPlatform();

  useEffect(() => {
    if (!windows || !isTauriRuntime()) return;
    let gone = false;
    const look = () => {
      void nativeProviderCall<StartsWithWindows>("starts_with_windows")
        .then(({ supported, on }) => {
          if (!gone && supported) setWithWindows(on);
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

  const change = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="studio-card" aria-labelledby="startup-settings">
      <h3 id="startup-settings">{t("studio.startup.title")}</h3>
      <StudioOption
        title={t("studio.startup.withWindows")}
        effect={t("studio.startup.withWindows.effect")}
        checked={withWindows ?? false}
        disabled={busy || withWindows === undefined}
        onChange={(on) =>
          void change(async () => {
            const now = await nativeProviderCall<StartsWithWindows>(
              "start_with_windows",
              { on },
            );
            setWithWindows(now.on);
          })
        }
      />
      <StudioOption
        title={t("studio.startup.hideBubble")}
        effect={t("studio.startup.hideBubble.effect")}
        checked={hidden}
        disabled={busy}
        onChange={(on) => void change(() => hideBubbleFromSharing(on))}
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
