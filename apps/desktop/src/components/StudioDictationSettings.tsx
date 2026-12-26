import { isWindowsPlatform } from "../desktopNative";
import { useT } from "../i18n";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { StudioOption } from "./StudioOption";

/** How a dictation goes into the app in front. */
export function StudioDictationSettings() {
  const t = useT();
  const { spaceAfter, fitCursor, learnWords, autoPaste } =
    useDictationSettings();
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
      {/* Only Windows tells what stands in the field of another app. */}
      {isWindowsPlatform() && (
        <>
          <StudioOption
            title={t("studio.dictationSettings.fitCursor")}
            effect={t("studio.dictationSettings.fitCursor.effect")}
            checked={fitCursor}
            disabled={!autoPaste}
            onChange={(fitCursor) => changeDictationSettings({ fitCursor })}
          />
          <StudioOption
            title={t("studio.dictationSettings.learnWords")}
            effect={t("studio.dictationSettings.learnWords.effect")}
            checked={learnWords}
            disabled={!autoPaste}
            onChange={(learnWords) => changeDictationSettings({ learnWords })}
          />
        </>
      )}
    </section>
  );
}
