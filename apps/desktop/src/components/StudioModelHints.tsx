import { languageName, useT, type Translator } from "../i18n";
import { unheard } from "../localModel";
import { askForSetting } from "../settingsPage";
import { getLanguageByCode } from "../sttLanguages";
import { useDesktopStore } from "../store/appStore";
import { useModelThatHears } from "./useSpeechModel";

/** "Japanese and Korean", in the language of the page. */
export const languageList = (codes: readonly string[], t: Translator): string =>
  new Intl.ListFormat(t.locale, { type: "conjunction" }).format(
    codes.map((code) =>
      languageName(code, t.locale, getLanguageByCode(code)?.name ?? code),
    ),
  );

/** Says when the speech model in use does not hear one of these languages. */
export function UnheardNotice({
  languages,
  choose = true,
}: {
  languages: readonly string[];
  /** Leads to the models; for the pages that do not show them. */
  choose?: boolean;
}) {
  const t = useT();
  const model = useModelThatHears();
  const setActiveView = useDesktopStore((state) => state.setActiveView);
  const others = model ? unheard(model, languages) : [];
  if (!others.length) return null;
  return (
    <p role="status" className="studio-notice">
      {t("studio.speechModels.unheardInUse", {
        languages: languageList(others, t),
      })}{" "}
      {choose && (
        <button
          type="button"
          className="studio-link"
          onClick={() => {
            askForSetting("model");
            setActiveView("settings");
          }}
        >
          {t("notice.action.chooseOnlineModel")}
        </button>
      )}
    </p>
  );
}

/**
 * What the speech model in use makes of a choice of languages: it does not
 * hear them, or it finds the language out by itself, whatever is chosen.
 */
export function LanguageHint({ languages }: { languages: readonly string[] }) {
  const t = useT();
  const model = useModelThatHears();
  if (model && !model.takesHints && !unheard(model, languages).length)
    return (
      <p className="studio-muted">{t("studio.speechModels.findsLanguage")}</p>
    );
  return <UnheardNotice languages={languages} />;
}
