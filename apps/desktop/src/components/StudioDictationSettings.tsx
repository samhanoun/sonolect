import { isWindowsPlatform } from "../desktopNative";
import { useT } from "../i18n";
import {
  LEARN_WORDS,
  changeDictationSettings,
  useDictationSettings,
  type LearnWords,
} from "../dictationSettings";
import { StudioOption } from "./StudioOption";

/** How a dictation fits into what is written already. */
export function AroundTheCursor() {
  const t = useT();
  const { spaceAfter, fitCursor, autoPaste } = useDictationSettings();
  return (
    <section className="studio-card" aria-labelledby="dictation-settings">
      <h3 id="dictation-settings">{t("studio.dictationSettings.title")}</h3>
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
    </section>
  );
}

/** What Sonolect does with a word that the user corrects. */
export function LearnWordsSettings() {
  const t = useT();
  const { learnWords, autoPaste } = useDictationSettings();
  return (
    <section className="studio-card" aria-labelledby="learn-words">
      <h3 id="learn-words">{t("studio.dictationSettings.learning")}</h3>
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
    </section>
  );
}

/** Commands are written as they are typed, and not as sentences. */
export function CommandSettings() {
  const t = useT();
  const { commandsInTerminals, commandsInEditors } = useDictationSettings();
  if (!isWindowsPlatform()) return null;
  return (
    <section className="studio-card" aria-labelledby="command-settings">
      <h3 id="command-settings">{t("studio.commands.title")}</h3>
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
    </section>
  );
}
