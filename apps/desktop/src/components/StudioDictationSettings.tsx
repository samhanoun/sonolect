import { useT } from "../i18n";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { StudioOption } from "./StudioOption";

/** How a dictation goes into the app in front. */
export function StudioDictationSettings() {
  const t = useT();
  const { spaceAfter } = useDictationSettings();
  return (
    <section className="studio-card" aria-labelledby="dictation-settings">
      <h3 id="dictation-settings">{t("studio.dictationSettings.title")}</h3>
      <p className="studio-muted">{t("studio.dictationSettings.hint")}</p>
      <StudioOption
        title={t("studio.dictationSettings.spaceAfter")}
        effect={t("studio.dictationSettings.spaceAfter.effect")}
        checked={spaceAfter}
        onChange={(spaceAfter) => changeDictationSettings({ spaceAfter })}
      />
    </section>
  );
}
