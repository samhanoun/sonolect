import { memo, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useDictationSettings } from "../dictationSettings";
import { useT, type LocaleKeys } from "../i18n";
import {
  bothNames,
  findLanguages,
  languageGroups,
  nameIn,
  shortList,
  type LanguageGroup,
} from "../languageList";
import { MOST_LANGUAGES } from "../liveCapture";
import { STT_LANGUAGES, type STTLanguage } from "../sttLanguages";
import "../styles/capture.css";

const GROUP_NAMES: Record<LanguageGroup["id"], LocaleKeys> = {
  mine: "studio.capture.languages",
  well: "studio.languages.well",
  poorly: "studio.languages.poorly",
  barely: "studio.languages.barely",
  unmeasured: "studio.languages.unmeasured",
};

/**
 * All languages for a `<select>`: those of the user first, then by how well
 * they are understood. `own` also names each as those who speak it do.
 */
export const LanguageOptions = memo(function LanguageOptions({
  own = false,
}: {
  own?: boolean;
}) {
  const t = useT();
  const mine = useDictationSettings((state) => state.languages);
  const groups = useMemo(() => languageGroups(mine, t.locale), [mine, t]);
  return groups.map(({ id, languages }) => (
    <optgroup key={id} label={t(GROUP_NAMES[id])}>
      {languages.map((one) => (
        <option key={one.code} value={one.code}>
          {own ? bothNames(one, t.locale) : nameIn(t.locale, one)}
        </option>
      ))}
    </optgroup>
  ));
});

/**
 * The languages a text model writes in: those of the user, those most people
 * look for, and the one that is chosen.
 */
export function WrittenLanguageOptions({ chosen }: { chosen: string }) {
  const t = useT();
  const mine = useDictationSettings((state) => state.languages);
  return shortList([...mine, chosen]).map((one) => (
    <option key={one.code} value={one.code}>
      {nameIn(t.locale, one)}
    </option>
  ));
}

/**
 * The languages somebody speaks, to tick. The common ones are there at once,
 * and all others are found by their name.
 */
export function LanguagePicker({
  chosen,
  onChange,
  labelledBy,
  describedBy,
}: {
  chosen: readonly string[];
  onChange: (languages: string[]) => void;
  labelledBy?: string;
  describedBy?: string;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  // Nothing moves under somebody's hands: the order is that of the first look,
  // and what was found since stays at the end, ticked or not.
  const [first] = useState(() => shortList(chosen));
  const [found, setFound] = useState<readonly string[]>([]);
  const later = STT_LANGUAGES.filter(
    (one) =>
      !first.includes(one) &&
      (found.includes(one.code) || chosen.includes(one.code)),
  );
  const looking = query.trim() !== "";
  const shown = looking ? findLanguages(query, t.locale) : [...first, ...later];
  const full = chosen.length >= MOST_LANGUAGES;
  const change = (code: string, spoken: boolean) => {
    if (!found.includes(code)) setFound([...found, code]);
    onChange(
      spoken ? [...chosen, code] : chosen.filter((other) => other !== code),
    );
  };
  return (
    <>
      <label className="studio-capture-find">
        <Search size={14} aria-hidden="true" />
        <input
          type="search"
          value={query}
          aria-label={t("studio.languages.find")}
          placeholder={t("studio.languages.find")}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div
        className="studio-capture-languages"
        role="group"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
      >
        {shown.map((one) => (
          <LanguagePill
            key={one.code}
            language={one}
            translated={looking}
            checked={chosen.includes(one.code)}
            disabled={full && !chosen.includes(one.code)}
            onChange={(spoken) => change(one.code, spoken)}
          />
        ))}
      </div>
      <p className="studio-muted studio-capture-found" role="status">
        {looking &&
          (shown.length
            ? t.count("studio.languages.found", shown.length)
            : t("studio.languages.notFound"))}
      </p>
    </>
  );
}

function LanguagePill({
  language,
  translated,
  checked,
  disabled,
  onChange,
}: {
  language: STTLanguage;
  /** Says its name in the language of the page too. */
  translated: boolean;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const t = useT();
  const name = nameIn(t.locale, language);
  const own = language.nativeName;
  return (
    <label>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span lang={language.code}>{own}</span>
      {translated && name.toLowerCase() !== own.toLowerCase() && (
        <small>{name}</small>
      )}
    </label>
  );
}
