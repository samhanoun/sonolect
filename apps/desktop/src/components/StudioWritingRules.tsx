import { useState } from "react";
import { withSpokenNames } from "../codeNames";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { useT, type LocaleKeys } from "../i18n";
import { useDesktopStore } from "../store/appStore";
import {
  RULE_PRESETS,
  presetOf,
  type RulePreset,
  type TextRules,
} from "../textRules";
import { composeDictation } from "../wisprWorkflow";
import { StudioOption } from "./StudioOption";

const PRESETS: [preset: RulePreset, name: LocaleKeys, effect: LocaleKeys][] = [
  ["written", "studio.rules.written", "studio.rules.written.effect"],
  ["chat", "studio.rules.chat", "studio.rules.chat.effect"],
  ["small", "studio.rules.small", "studio.rules.small.effect"],
  ["asSaid", "studio.rules.asSaid", "studio.rules.asSaid.effect"],
];

/** The rules that are on or off. */
const SWITCHES: [
  rule:
    "capitals" | "fillers" | "punctuation" | "lists" | "digits" | "codeNames",
  name: LocaleKeys,
  effect: LocaleKeys,
][] = [
  ["capitals", "studio.rules.capitals", "studio.rules.capitals.effect"],
  ["fillers", "studio.rules.fillers", "studio.rules.fillers.effect"],
  [
    "punctuation",
    "studio.rules.punctuation",
    "studio.rules.punctuation.effect",
  ],
  ["lists", "studio.rules.lists", "studio.rules.lists.effect"],
  ["digits", "studio.rules.digits", "studio.rules.digits.effect"],
  ["codeNames", "studio.rules.codeNames", "studio.rules.codeNames.effect"],
];

const STOPS: [stop: TextRules["finalStop"], name: LocaleKeys][] = [
  ["always", "studio.rules.finalStop.always"],
  ["several", "studio.rules.finalStop.several"],
  ["never", "studio.rules.finalStop.never"],
];

/** How a dictation is written down, tried out on a sentence as it changes. */
export function StudioWritingRules() {
  const t = useT();
  const { rules } = useDictationSettings();
  const dictionary = useDesktopStore((state) => state.dictionaryEntries);
  const snippets = useDesktopStore((state) => state.snippets);
  const [example, setExample] = useState<string>();
  const said = example ?? t("studio.rules.example");
  const change = (change: Partial<TextRules>) =>
    changeDictationSettings({ rules: { ...rules, ...change } });
  const preset = presetOf(rules);
  return (
    <section className="studio-card" aria-labelledby="writing-rules">
      <h3 id="writing-rules">{t("studio.rules.title")}</h3>
      <p className="studio-muted">{t("studio.rules.hint")}</p>
      <div
        className="studio-choices"
        role="radiogroup"
        aria-labelledby="writing-rules"
      >
        {PRESETS.map(([name, title, effect]) => (
          <label key={name} className="studio-choice">
            <input
              type="radio"
              name="writing-rules"
              checked={preset === name}
              onChange={() =>
                change({
                  ...RULE_PRESETS[name],
                  moreFillers: rules.moreFillers,
                })
              }
            />
            <strong>{t(title)}</strong>
            <small>{t(effect)}</small>
          </label>
        ))}
      </div>
      <div className="studio-tryout">
        <label>
          {t("studio.rules.said")}
          <textarea
            rows={3}
            value={said}
            onChange={(event) => setExample(event.target.value)}
          />
        </label>
        <div>
          <span id="writing-rules-result">{t("studio.rules.result")}</span>
          <output aria-labelledby="writing-rules-result">
            {
              composeDictation(
                said,
                withSpokenNames(said, {
                  rules,
                  dictionary,
                  snippets,
                  language: t.locale,
                }),
              ).text
            }
          </output>
        </div>
      </div>
      <details className="studio-details">
        <summary>{t("studio.rules.more")}</summary>
        {SWITCHES.map(([rule, title, effect]) => (
          <StudioOption
            key={rule}
            title={t(title)}
            effect={t(effect)}
            checked={rules[rule]}
            onChange={(on) => change({ [rule]: on })}
          />
        ))}
        <div className="studio-form-grid studio-form-grid-two">
          <label>
            {t("studio.rules.finalStop")}
            <select
              value={rules.finalStop}
              onChange={(event) =>
                change({
                  finalStop: event.target.value as TextRules["finalStop"],
                })
              }
            >
              {STOPS.map(([stop, title]) => (
                <option key={stop} value={stop}>
                  {t(title)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("studio.rules.moreFillers")}
            <input
              value={rules.moreFillers}
              disabled={!rules.fillers}
              placeholder={t("studio.rules.moreFillers.placeholder")}
              onChange={(event) => change({ moreFillers: event.target.value })}
            />
          </label>
        </div>
      </details>
    </section>
  );
}
