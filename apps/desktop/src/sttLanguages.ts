/** The languages Whisper can write down, and how well it does. */
export type STTLanguage = {
  code: string;
  /** In English, as a text model is told. */
  name: string;
  /** As those who speak it call it. */
  nativeName: string;
};

/**
 * How many words of a hundred OpenAI's own measurement found wrong, for the
 * models base, small and large v2. Large v3 and its turbo came later and do a
 * little better in most languages; there are no such numbers for them. Of
 * Japanese, Chinese, Korean and Thai, it counted characters. A language without
 * numbers was not measured. From table 13 (Fleurs) of the paper on Whisper:
 * https://arxiv.org/abs/2212.04356
 */
type Row = readonly [
  name: string,
  base?: number,
  small?: number,
  large?: number,
];

/** Those most people look for. */
const COMMON: Record<string, Row> = {
  en: ["English", 9, 6, 4],
  fr: ["French", 28, 15, 8],
  es: ["Spanish", 10, 6, 3],
  de: ["German", 18, 10, 4],
  it: ["Italian", 18, 10, 4],
  pt: ["Portuguese", 13, 7, 4],
  ja: ["Japanese", 23, 12, 5],
  zh: ["Chinese", 34, 21, 15],
  ko: ["Korean", 28, 20, 14],
  ar: ["Arabic", 49, 31, 16],
  ru: ["Russian", 20, 11, 6],
  nl: ["Dutch", 33, 16, 7],
  hi: ["Hindi", 101, 38, 22],
};

/**
 * All others. Not Cantonese: only large v3 knows its mark, which older models
 * take for "translate this".
 */
const OTHERS: Record<string, Row> = {
  af: ["Afrikaans", 82, 61, 37],
  sq: ["Albanian"],
  am: ["Amharic", 197, 120, 140],
  hy: ["Armenian", 126, 87, 45],
  as: ["Assamese", 102, 108, 106],
  az: ["Azerbaijani", 76, 49, 23],
  ba: ["Bashkir"],
  eu: ["Basque"],
  be: ["Belarusian", 91, 75, 45],
  bn: ["Bengali", 101, 104, 104],
  bs: ["Bosnian", 67, 39, 16],
  br: ["Breton"],
  bg: ["Bulgarian", 65, 37, 15],
  my: ["Burmese", 123, 110, 116],
  ca: ["Catalan", 29, 16, 7],
  hr: ["Croatian", 59, 33, 13],
  cs: ["Czech", 66, 38, 13],
  da: ["Danish", 58, 33, 14],
  et: ["Estonian", 78, 51, 22],
  fo: ["Faroese"],
  fi: ["Finnish", 43, 24, 10],
  gl: ["Galician", 47, 30, 15],
  ka: ["Georgian", 115, 118, 105],
  el: ["Greek", 54, 31, 12],
  gu: ["Gujarati", 101, 106, 103],
  ht: ["Haitian Creole"],
  ha: ["Hausa", 99, 90, 89],
  haw: ["Hawaiian"],
  he: ["Hebrew", 62, 44, 27],
  hu: ["Hungarian", 65, 39, 17],
  is: ["Icelandic", 96, 73, 38],
  id: ["Indonesian", 33, 16, 7],
  jw: ["Javanese"],
  kn: ["Kannada", 107, 100, 37],
  kk: ["Kazakh", 109, 70, 38],
  km: ["Khmer", 102, 104, 100],
  lo: ["Lao", 105, 102, 102],
  la: ["Latin"],
  lv: ["Latvian", 80, 53, 23],
  ln: ["Lingala", 97, 91, 76],
  lt: ["Lithuanian", 87, 66, 28],
  lb: ["Luxembourgish", 101, 100, 88],
  mk: ["Macedonian", 60, 37, 16],
  mg: ["Malagasy"],
  ms: ["Malay", 35, 19, 9],
  ml: ["Malayalam", 107, 101, 101],
  mt: ["Maltese", 98, 92, 77],
  mi: ["Maori", 78, 60, 38],
  mr: ["Marathi", 100, 60, 38],
  mn: ["Mongolian", 126, 144, 110],
  ne: ["Nepali", 102, 70, 47],
  no: ["Norwegian", 44, 24, 10],
  nn: ["Norwegian Nynorsk"],
  oc: ["Occitan", 83, 87, 75],
  ps: ["Pashto", 99, 93, 94],
  fa: ["Persian", 86, 56, 33],
  pl: ["Polish", 31, 15, 5],
  pa: ["Punjabi", 102, 104, 102],
  ro: ["Romanian", 56, 30, 14],
  sa: ["Sanskrit"],
  sr: ["Serbian", 64, 42, 34],
  sn: ["Shona", 126, 140, 121],
  sd: ["Sindhi", 104, 132, 156],
  si: ["Sinhala"],
  sk: ["Slovak", 61, 33, 12],
  sl: ["Slovenian", 75, 49, 23],
  so: ["Somali", 110, 105, 103],
  su: ["Sundanese"],
  sw: ["Swahili", 92, 74, 39],
  sv: ["Swedish", 37, 21, 8],
  tl: ["Tagalog", 46, 28, 14],
  tg: ["Tajik", 109, 84, 86],
  ta: ["Tamil", 59, 35, 18],
  tt: ["Tatar"],
  te: ["Telugu", 105, 98, 99],
  th: ["Thai", 38, 22, 12],
  bo: ["Tibetan"],
  tr: ["Turkish", 28, 16, 8],
  tk: ["Turkmen"],
  uk: ["Ukrainian", 38, 19, 9],
  ur: ["Urdu", 52, 37, 23],
  uz: ["Uzbek", 114, 108, 90],
  vi: ["Vietnamese", 40, 21, 10],
  cy: ["Welsh", 85, 59, 33],
  yi: ["Yiddish"],
  yo: ["Yoruba", 102, 116, 95],
};

const ROWS: Record<string, Row> = { ...COMMON, ...OTHERS };

/**
 * Written down by hand for the common ones, and for those that the web view
 * has no names for. All others are named by `Intl.DisplayNames`.
 */
const NATIVE_NAMES: Record<string, string> = {
  en: "English",
  fr: "Français",
  es: "Español",
  de: "Deutsch",
  it: "Italiano",
  pt: "Português",
  ja: "日本語",
  zh: "中文",
  ko: "한국어",
  ar: "العربية",
  ru: "Русский",
  nl: "Nederlands",
  hi: "हिन्दी",
  sq: "Shqip",
  hy: "Հայերեն",
  as: "অসমীয়া",
  ba: "Башҡортса",
  eu: "Euskara",
  be: "Беларуская",
  br: "Brezhoneg",
  my: "မြန်မာ",
  fo: "Føroyskt",
  gl: "Galego",
  ka: "ქართული",
  ht: "Kreyòl ayisyen",
  ha: "Hausa",
  haw: "ʻŌlelo Hawaiʻi",
  is: "Íslenska",
  jw: "Basa Jawa",
  km: "ខ្មែរ",
  lo: "ລາວ",
  la: "Latina",
  ln: "Lingála",
  lb: "Lëtzebuergesch",
  mk: "Македонски",
  mg: "Malagasy",
  mt: "Malti",
  mi: "Māori",
  mn: "Монгол",
  ne: "नेपाली",
  nn: "Norsk nynorsk",
  oc: "Occitan",
  ps: "پښتو",
  sa: "संस्कृतम्",
  sn: "ChiShona",
  si: "සිංහල",
  so: "Soomaali",
  su: "Basa Sunda",
  tl: "Tagalog",
  tg: "Тоҷикӣ",
  tt: "Татарча",
  bo: "བོད་སྐད་",
  tk: "Türkmençe",
  cy: "Cymraeg",
  yi: "ייִדיש",
  yo: "Yorùbá",
};

function nativeNameOf(code: string, name: string): string {
  try {
    // Without its data, the answer would be in another language.
    if (!Intl.DisplayNames.supportedLocalesOf(code).length) return name;
    const own = new Intl.DisplayNames([code], { type: "language" }).of(code);
    return own && own !== code
      ? own.charAt(0).toLocaleUpperCase(code) + own.slice(1)
      : name;
  } catch {
    return name;
  }
}

function asLanguage([code, [name]]: [string, Row]): STTLanguage {
  let nativeName = NATIVE_NAMES[code];
  return {
    code,
    name,
    // Only when it is asked for: eighty of them take a moment.
    get nativeName() {
      return (nativeName ??= nativeNameOf(code, name));
    },
  };
}

const AUTO: STTLanguage = { code: "auto", name: "Auto", nativeName: "Auto" };

/** For a short list: a menu, or the first thing somebody sees. */
export const COMMON_LANGUAGES: readonly STTLanguage[] = [
  AUTO,
  ...Object.entries(COMMON).map(asLanguage),
];

/** All of them, with "auto" first. */
export const STT_LANGUAGES: readonly STTLanguage[] = [
  ...COMMON_LANGUAGES,
  ...Object.entries(OTHERS).map(asLanguage),
];

const BY_CODE = new Map(STT_LANGUAGES.map((one) => [one.code, one]));

export function getLanguageByCode(code: string): STTLanguage | undefined {
  return BY_CODE.get(code);
}

/** The languages of a recording, as far as they are known. */
export function languagesOf({
  language,
  languages,
}: {
  language?: string | null | undefined;
  languages?: string[] | undefined;
}): string[] {
  if (languages?.length) return languages;
  const code = language?.split(/[-_]/)[0]?.toLowerCase();
  return code && code !== "auto" ? [code] : [];
}

/** What Windows and browsers call by another code than Whisper. */
const OTHER_CODES: Record<string, string> = { nb: "no", fil: "tl", jv: "jw" };

/** The language of a tag of the system, such as "pt" for "pt-BR". */
export function languageOfTag(tag: string): string {
  const code = tag.split("-")[0]!.toLowerCase();
  return OTHER_CODES[code] ?? code;
}

/**
 * How well a language is understood by the best models: well up to one wrong
 * word in four, poorly up to one in two, and barely beyond that. OpenAI itself
 * only lists the languages with fewer than half of the words wrong:
 * https://platform.openai.com/docs/guides/speech-to-text
 * Of some nobody has published how many are wrong.
 */
export const UNDERSTOOD = ["well", "poorly", "barely", "unmeasured"] as const;
export type Understood = (typeof UNDERSTOOD)[number];

export function understood(code: string): Understood {
  const large = ROWS[code]?.[3];
  if (large === undefined) return "unmeasured";
  return large <= 25 ? "well" : large <= 50 ? "poorly" : "barely";
}

/** Where a smaller model gets too much wrong to be of use. */
const TOO_MANY = 40;

/**
 * Whether a model with so many layers makes far more mistakes in a language
 * than a large one would. Base has 6, small 12, medium 24 and large 32.
 */
export function needsLargerModel(code: string, layers: number): boolean {
  const row = ROWS[code];
  const [, base, small, large] = row ?? [];
  if (base === undefined || small === undefined || large === undefined)
    return false;
  const wrong = layers < 12 ? base : layers < 24 ? small : large;
  return wrong > TOO_MANY && large <= wrong * 0.7;
}
