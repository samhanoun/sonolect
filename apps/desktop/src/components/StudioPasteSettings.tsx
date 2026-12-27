import { useId, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { isTauriRuntime, isWindowsPlatform } from "../desktopNative";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { useT, type LocaleKeys } from "../i18n";
import {
  ENTER_KEYS,
  PASTE_METHODS,
  addAppRule,
  lastApp,
  type AppRule,
  type EnterKey,
  type PasteMethod,
} from "../pasteTarget";
import { StudioMacAccess } from "./StudioMacAccess";
import { StudioOption } from "./StudioOption";

const WHERE = [
  ["start", "studio.paste.where.start", "studio.paste.where.start.effect"],
  [
    "current",
    "studio.paste.where.current",
    "studio.paste.where.current.effect",
  ],
] as const satisfies readonly (readonly [string, LocaleKeys, LocaleKeys])[];

export const METHOD_NAMES: Record<PasteMethod, LocaleKeys> = {
  auto: "studio.paste.method.auto",
  "ctrl-v": "studio.paste.method.ctrlV",
  "ctrl-shift-v": "studio.paste.method.ctrlShiftV",
  "shift-insert": "studio.paste.method.shiftInsert",
  type: "studio.paste.method.type",
  copy: "studio.paste.method.copy",
};

export const ENTER_NAMES: Record<EnterKey, LocaleKeys> = {
  none: "studio.paste.enter.none",
  enter: "studio.paste.enter.enter",
  "ctrl-enter": "studio.paste.enter.ctrlEnter",
};

/** Where dictations go, and how. Only Windows says which window is in front. */
export function StudioPasteSettings() {
  const t = useT();
  const { autoPaste, pasteWhere, keepOnClipboard } = useDictationSettings();
  const windows = isWindowsPlatform();
  return (
    <section className="studio-card" aria-labelledby="paste-settings">
      <h3 id="paste-settings">{t("studio.paste.title")}</h3>
      <p className="studio-muted">{t("studio.paste.hint")}</p>
      {autoPaste && <StudioMacAccess />}
      <StudioOption
        title={t("studio.paste.auto")}
        effect={t("studio.paste.auto.effect")}
        checked={autoPaste}
        onChange={(autoPaste) => changeDictationSettings({ autoPaste })}
      />
      {windows && autoPaste && (
        <>
          <div
            className="studio-choices"
            role="radiogroup"
            aria-label={t("studio.paste.where")}
          >
            {WHERE.map(([where, title, effect]) => (
              <label key={where} className="studio-choice">
                <input
                  type="radio"
                  name="paste-where"
                  checked={pasteWhere === where}
                  onChange={() =>
                    changeDictationSettings({ pasteWhere: where })
                  }
                />
                <strong>{t(title)}</strong>
                <small>{t(effect)}</small>
              </label>
            ))}
          </div>
        </>
      )}
      {isTauriRuntime() && autoPaste && (
        <StudioOption
          title={t("studio.paste.keep")}
          effect={t(
            windows
              ? "studio.paste.keep.effect"
              : "studio.paste.keep.effect.text",
          )}
          checked={keepOnClipboard}
          onChange={(keepOnClipboard) =>
            changeDictationSettings({ keepOnClipboard })
          }
        />
      )}
      {windows && autoPaste && <AppRules />}
    </section>
  );
}

function AppRules() {
  const t = useT();
  const title = useId();
  const { appRules } = useDictationSettings();
  const [message, setMessage] = useState("");

  const change = (exe: string, change: Partial<AppRule>) =>
    changeDictationSettings({
      appRules: appRules.map((rule) =>
        rule.exe === exe ? { ...rule, ...change } : rule,
      ),
    });

  const addLast = async () => {
    const app = await lastApp();
    if (!app) {
      setMessage(t("studio.paste.rules.noApp"));
      return;
    }
    // Read again: the rules may have changed while the app was looked up.
    const rules = useDictationSettings.getState().appRules;
    const next = addAppRule(rules, app);
    if (next !== rules) changeDictationSettings({ appRules: next });
    setMessage(
      t(
        next === rules
          ? "studio.paste.rules.already"
          : "studio.paste.rules.added",
        { app: app.name },
      ),
    );
  };

  const remove = ({ exe, name }: AppRule) => {
    changeDictationSettings({
      appRules: appRules.filter((rule) => rule.exe !== exe),
    });
    setMessage(t("studio.paste.rules.removed", { app: name }));
  };

  return (
    <div className="studio-paste-rules" role="group" aria-labelledby={title}>
      <h4 id={title}>{t("studio.paste.rules.title")}</h4>
      <p className="studio-muted">{t("studio.paste.rules.hint")}</p>
      {appRules.length > 0 && (
        <ul>
          {appRules.map((rule, index) => (
            <li key={rule.exe}>
              <span className="studio-paste-app">
                <strong id={`${title}-${index}`}>{rule.name}</strong>
                {rule.name !== rule.exe && <small>{rule.exe}</small>}
              </span>
              <label>
                {t("studio.paste.rules.method")}
                <select
                  value={rule.method}
                  aria-describedby={`${title}-${index}`}
                  onChange={(event) =>
                    change(rule.exe, {
                      method: event.target.value as PasteMethod,
                    })
                  }
                >
                  {PASTE_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {t(METHOD_NAMES[method])}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("studio.paste.rules.enter")}
                <select
                  value={rule.enter}
                  disabled={rule.method === "copy"}
                  aria-describedby={`${title}-${index}`}
                  onChange={(event) =>
                    change(rule.exe, { enter: event.target.value as EnterKey })
                  }
                >
                  {ENTER_KEYS.map((enter) => (
                    <option key={enter} value={enter}>
                      {t(ENTER_NAMES[enter])}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="studio-button ghost"
                aria-label={t("studio.paste.rules.remove", { app: rule.name })}
                title={t("studio.paste.rules.remove", { app: rule.name })}
                onClick={() => remove(rule)}
              >
                <Trash2 size={15} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="studio-paste-add">
        <button
          type="button"
          className="studio-button secondary"
          onClick={() => void addLast()}
        >
          <Plus size={15} aria-hidden="true" />
          {t("studio.paste.rules.add")}
        </button>
        <span role="status">{message}</span>
      </div>
    </div>
  );
}
