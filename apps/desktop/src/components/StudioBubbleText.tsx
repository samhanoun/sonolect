/** How much of what is heard the bubble shows while the user dictates. */
import { BUBBLE_TEXTS, type BubbleText } from "../dictationBubble";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { useT, type LocaleKeys } from "../i18n";
import { MODEL_TEXTS, PARAKEET } from "../modelInstall";
import "../styles/live.css";

const NAMES: Record<BubbleText, LocaleKeys> = {
  off: "studio.settings.bubbleTextOff",
  line: "studio.settings.bubbleTextLine",
  panel: "studio.settings.bubbleTextPanel",
};

export function StudioBubbleText({ disabled }: { disabled: boolean }) {
  const t = useT();
  const bubbleText = useDictationSettings((state) => state.bubbleText);
  return (
    <>
      <label className="studio-bubble-text">
        {t("studio.settings.bubbleText")}
        <select
          value={bubbleText}
          disabled={disabled}
          aria-describedby="bubble-text-hint"
          onChange={(event) =>
            changeDictationSettings({
              bubbleText: event.target.value as BubbleText,
            })
          }
        >
          {BUBBLE_TEXTS.map((name) => (
            <option key={name} value={name}>
              {t(NAMES[name])}
            </option>
          ))}
        </select>
      </label>
      <p id="bubble-text-hint" className="studio-muted">
        {t("studio.settings.bubbleTextHint", {
          model: t(MODEL_TEXTS[PARAKEET].name),
        })}
      </p>
    </>
  );
}
