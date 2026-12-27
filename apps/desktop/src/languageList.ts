/**
 * The languages as somebody looks for them: their own first, and those that a
 * speech model hardly understands last.
 */
import { find, prepare } from "./findText";
import { languageName, type SupportedLocale, type Translator } from "./i18n";
import {
  COMMON_LANGUAGES,
  STT_LANGUAGES,
  UNDERSTOOD,
  getLanguageByCode,
  understood,
  type STTLanguage,
  type Understood,
} from "./sttLanguages";

const ALL = STT_LANGUAGES.filter(({ code }) => code !== "auto");
const COMMON = COMMON_LANGUAGES.filter(({ code }) => code !== "auto");

export const nameIn = (locale: SupportedLocale, one: STTLanguage): string =>
  languageName(one.code, locale, one.name);

/** The name of a choice in the language of the page, "auto" included. */
export const languageTitle = (code: string, t: Translator): string =>
  code === "auto"
    ? t("studio.settings.languageAuto")
    : languageName(code, t.locale, getLanguageByCode(code)?.name ?? code);

/** "Deutsch (German)" in English, "Deutsch (allemand)" in French. */
export function bothNames(one: STTLanguage, locale: SupportedLocale): string {
  const translated = nameIn(locale, one);
  return translated.toLocaleLowerCase(locale) ===
    one.nativeName.toLocaleLowerCase(locale)
    ? one.nativeName
    : `${one.nativeName} (${translated})`;
}

/**
 * For a list that has to stay short: the languages somebody chose, then those
 * most people look for.
 */
export const shortList = (chosen: readonly string[]): STTLanguage[] => [
  ...ALL.filter(({ code }) => chosen.includes(code)),
  ...COMMON.filter(({ code }) => !chosen.includes(code)),
];

export type LanguageGroup = {
  id: "mine" | Understood;
  languages: STTLanguage[];
};

/** For a list to scroll through: by name, in groups. An empty one is left out. */
export function languageGroups(
  mine: readonly string[],
  locale: SupportedLocale,
): LanguageGroup[] {
  const name = new Map(ALL.map((one) => [one.code, nameIn(locale, one)]));
  const { compare } = new Intl.Collator(locale);
  const groups = new Map<LanguageGroup["id"], STTLanguage[]>(
    ["mine" as const, ...UNDERSTOOD].map((id) => [id, []]),
  );
  for (const one of ALL)
    groups
      .get(mine.includes(one.code) ? "mine" : understood(one.code))!
      .push(one);
  return [...groups]
    .filter(([, languages]) => languages.length)
    .map(([id, languages]) => ({
      id,
      languages: languages.sort((a, b) =>
        compare(name.get(a.code)!, name.get(b.code)!),
      ),
    }));
}

/**
 * The languages with a name like that, in the language of the page, in their
 * own or in English; the ones understood best first where it fits as well.
 */
export function findLanguages(
  query: string,
  locale: SupportedLocale,
): STTLanguage[] {
  const items = UNDERSTOOD.flatMap((how) =>
    ALL.filter(({ code }) => understood(code) === how),
  ).map((language) => ({
    id: language.code,
    title: nameIn(locale, language),
    words: `${language.nativeName} ${language.name}`,
    language,
  }));
  return find(prepare(items), query).map(({ language }) => language);
}
