import { languageName, useT, type Translator } from "../i18n";
import { unheard } from "../localModel";
import { askForSetting } from "../settingsPage";
import {
  getLanguageByCode,
  needsLargerModel,
  understood,
} from "../sttLanguages";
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
  const others = model ? unheard(model, languages) : [];
  if (!others.length) return null;
  return (
    <p role="status" className="studio-notice">
      {t("studio.speechModels.unheardInUse", {
        languages: languageList(others, t),
      })}{" "}
      {choose && <ChooseModel />}
    </p>
  );
}

/** Leads to the speech models. */
function ChooseModel() {
  const t = useT();
  const setActiveView = useDesktopStore((state) => state.setActiveView);
  return (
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
  );
}

/**
 * Says how well some languages are understood, where that is not well. The
 * numbers are those of OpenAI, so it is only said of Whisper.
 */
export function WeakLanguages({
  languages,
  choose = true,
}: {
  languages: readonly string[];
  choose?: boolean;
}) {
  const t = useT();
  const model = useModelThatHears();
  if (!model || model.languages || !model.layers) return null;
  const { layers } = model;
  const larger = languages.filter((code) => needsLargerModel(code, layers));
  const weak = languages.filter((code) =>
    ["poorly", "barely"].includes(understood(code)),
  );
  if (!larger.length && !weak.length) return null;
  return (
    <div role="status">
      {larger.length > 0 && (
        <p className="studio-muted">
          {t("studio.speechModels.needsLarger", {
            languages: languageList(larger, t),
          })}{" "}
          {choose && <ChooseModel />}
        </p>
      )}
      {weak.length > 0 && (
        <p className="studio-muted">
          {t("studio.speechModels.weak", { languages: languageList(weak, t) })}
        </p>
      )}
    </div>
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
  return (
    <>
      <UnheardNotice languages={languages} />
      <WeakLanguages languages={languages} />
    </>
  );
}
