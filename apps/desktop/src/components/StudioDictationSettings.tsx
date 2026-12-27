import { isWindowsPlatform } from "../desktopNative";
import { useT } from "../i18n";
import {
  LEARN_WORDS,
  changeDictationSettings,
  useDictationSettings,
  type LearnWords,
} from "../dictationSettings";
import { StudioOption } from "./StudioOption";

/** How a dictation goes into the app in front. */
export function StudioDictationSettings() {
  const t = useT();
  const {
    spaceAfter,
    fitCursor,
    commandsInTerminals,
    commandsInEditors,
    learnWords,
    autoPaste,
  } = useDictationSettings();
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
        <StudioOption
          title={t("studio.dictationSettings.fitCursor")}
          effect={t("studio.dictationSettings.fitCursor.effect")}
          checked={fitCursor}
          disabled={!autoPaste}
          onChange={(fitCursor) => changeDictationSettings({ fitCursor })}
        />
      )}
      <label>
        {t("studio.dictationSettings.learnWords")}
        <select
          value={learnWords}
          onChange={({ target }) =>
            changeDictationSettings({ learnWords: target.value as LearnWords })
          }
        >
          {LEARN_WORDS.map((way) => (
            <option key={way} value={way}>
              {t(`studio.dictationSettings.learnWords.${way}`)}
            </option>
          ))}
        </select>
        <small className="studio-capture-effect">
          {t(
            isWindowsPlatform() && autoPaste
              ? "studio.dictationSettings.learnWords.effect"
              : "studio.dictationSettings.learnWords.transcripts",
          )}
        </small>
      </label>
      {isWindowsPlatform() && (
        <>
          <details className="studio-details">
            <summary>{t("studio.commands.title")}</summary>
            <StudioOption
              title={t("studio.commands.terminals")}
              effect={t("studio.commands.terminals.effect")}
              checked={commandsInTerminals}
              onChange={(commandsInTerminals) =>
                changeDictationSettings({ commandsInTerminals })
              }
            />
            <StudioOption
              title={t("studio.commands.editors")}
              effect={t("studio.commands.editors.effect")}
              checked={commandsInEditors}
              onChange={(commandsInEditors) =>
                changeDictationSettings({ commandsInEditors })
              }
            />
          </details>
        </>
      )}
    </section>
  );
}
