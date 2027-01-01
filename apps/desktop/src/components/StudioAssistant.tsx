import { MessageSquareText } from "lucide-react";
import { roughly, useAnswerPace, usualMs } from "../answerPace";
import { openAssistant } from "../assistantBridge";
import { isTauriRuntime, isWindowsPlatform } from "../desktopNative";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { useT } from "../i18n";
import { askForSetting } from "../settingsPage";
import { suggestExtra } from "../shortcuts";
import { useDesktopStore } from "../store/appStore";
import { textModelFrom } from "../textEngine";
import { OptionalShortcut } from "./OptionalShortcut";
import { StudioOption } from "./StudioOption";
import "../styles/assistant.css";

/** Its shortcut, and what the assistant may see and do. */
export function StudioAssistant() {
  const t = useT();
  const settings = useDictationSettings();
  const { assistantReads, assistantAdds, assistantSees, textModel } = settings;
  const usual = usualMs(useAnswerPace(), textModelFrom(settings));
  const shortcuts = useDesktopStore((state) => state.shortcuts);
  const states = useDesktopStore((state) => state.shortcutStates);
  if (!isTauriRuntime()) return null;
  const shortcut = t("studio.assistant.shortcut");
  return (
    <section className="studio-card" aria-labelledby="assistant-settings">
      <h3 id="assistant-settings">{t("studio.assistant.title")}</h3>
      <p className="studio-muted">{t("studio.assistant.hint")}</p>
      {!textModel && (
        <div className="studio-assistant-model">
          <span>{t("studio.assistant.noModel")}</span>
          <button
            type="button"
            className="studio-button secondary"
            onClick={() => askForSetting("text-model")}
          >
            {t("assistant.noModel.lead")}
          </button>
        </div>
      )}
      {textModel && usual !== undefined && (
        <p className="studio-muted">
          {t("studio.assistant.usual", {
            model: textModel,
            time: roughly(usual, t.locale),
          })}
        </p>
      )}
      <div className="studio-assistant-keys" role="group" aria-label={shortcut}>
        <div>
          <strong>{shortcut}</strong>
          <small>{t("studio.shortcuts.assistant.what")}</small>
        </div>
        <OptionalShortcut
          use="assistant"
          name={t("studio.tray.ask")}
          accelerator={shortcuts.assistant}
          suggestion={suggestExtra(shortcuts, "assistant", states)}
          onChange={(keys) =>
            useDesktopStore.getState().setExtraShortcut("assistant", keys)
          }
        />
      </div>
      <StudioOption
        title={t("studio.assistant.reads")}
        effect={t("studio.assistant.reads.effect")}
        checked={assistantReads}
        onChange={(on) => changeDictationSettings({ assistantReads: on })}
      />
      <StudioOption
        title={t("studio.assistant.adds")}
        effect={t("studio.assistant.adds.effect")}
        checked={assistantAdds}
        onChange={(on) => changeDictationSettings({ assistantAdds: on })}
      />
      {isWindowsPlatform() && (
        <StudioOption
          title={t("studio.assistant.sees")}
          effect={t("studio.assistant.sees.effect")}
          checked={assistantSees}
          onChange={(on) => changeDictationSettings({ assistantSees: on })}
        />
      )}
      <button
        type="button"
        className="studio-button secondary studio-assistant-open"
        onClick={openAssistant}
      >
        <MessageSquareText size={15} />
        {t("studio.assistant.type")}
      </button>
    </section>
  );
}
