/**
 * The user's setup as one file, to carry it to another computer: words,
 * snippets, ways of writing, transforms, shortcuts and switches. Never keys,
 * recordings, or where texts are sent.
 */
import { TEXT_SIZES, THEMES, type Appearance } from "./appearance";
import { APP_KINDS, type AppKind } from "./appStyles";
import {
  inTodaysWords,
  parseDictationSettings,
  type DictationSettings,
} from "./dictationSettings";
import { isSupportedLocale, type SupportedLocale } from "./i18n";
import {
  EXTRA_ACTIONS,
  SHORTCUT_ACTIONS,
  combinationsOf,
  findShortcutConflict,
  parseShortcuts,
  serializeShortcuts,
  shortcutRefusal,
  transformUse,
  withCombinations,
  withExtraShortcut,
  withTransformShortcut,
  type ShortcutConfig,
} from "./shortcuts";
import { clipboardSnippets } from "./snippetVariables";
import { getLanguageByCode } from "./sttLanguages";
import { MOST_TEMPLATES } from "./summaries";
import { MOST_OWN_TRANSFORMS } from "./transforms";
import {
  mergeSnippets,
  mergeWords,
  readSnippets,
  readWords,
  type Merged,
} from "./vocabularyFile";
import type { DictionaryEntry, Snippet } from "./wisprWorkflow";

export const SETUP_PARTS = [
  "words",
  "snippets",
  "writing",
  "transforms",
  "shortcuts",
  "switches",
  "look",
] as const;
export type SetupPart = (typeof SETUP_PARTS)[number];

/** Five thousand long snippets, and room for the rest. */
export const LARGEST_SETUP = 25 * 1024 * 1024;
const VERSION = 1;

/**
 * The part each setting belongs to. `null` stays on this computer: who the
 * user is, what others may see, and which model reads the texts and where.
 */
const PART_OF: Record<keyof DictationSettings, SetupPart | null> = {
  rules: "writing",
  spaceAfter: "writing",
  fitCursor: "writing",
  commandsInTerminals: "writing",
  commandsInEditors: "writing",
  learnWords: "writing",
  cleanupLevel: "writing",
  cleanupSeconds: "writing",
  cleanupLanguages: "writing",
  translateTo: "writing",
  translateWith: "writing",
  appStyles: "writing",
  transforms: "transforms",
  transformLanguage: "transforms",
  summaryTemplates: "transforms",
  editInstruction: "transforms",
  spokenEnter: "switches",
  tapToLock: "switches",
  holdMs: "switches",
  autoPaste: "switches",
  pasteWhere: "switches",
  keepOnClipboard: "switches",
  appRules: "switches",
  sounds: "switches",
  soundVolume: "switches",
  bubbleText: "switches",
  mediaWhileDictating: "switches",
  tailMs: "switches",
  stopAfterSilence: "switches",
  longestDictation: "switches",
  quietVoice: "switches",
  languages: "switches",
  typingSpeed: "switches",
  callReminder: "switches",
  longestCall: "switches",
  // What a computer keeps and holds open is decided there.
  micReadySeconds: null,
  keepDictations: null,
  freeModelAfter: null,
  // Who uses that computer has not read it.
  callAgreementRead: null,
  hideBubbleFromSharing: null,
  // So is what a model may see and do.
  assistantReads: null,
  assistantAdds: null,
  assistantSees: null,
  // And whether it listens all the time, to whom.
  spokenStart: null,
  spokenStartWords: null,
  spokenStartLearned: null,
  spokenStartOpens: null,
  spokenStartPause: null,
  name: null,
  email: null,
  textSource: null,
  textAddress: null,
  textModel: null,
  textKeepMinutes: null,
};
const settingsOf = (part: SetupPart) =>
  (Object.keys(PART_OF) as (keyof DictationSettings)[]).filter(
    (name) => PART_OF[name] === part,
  );

/** Everything a setup file is made of, as it is on this computer. */
export type Setup = {
  words: readonly DictionaryEntry[];
  snippets: readonly Snippet[];
  dictation: DictationSettings;
  shortcuts: ShortcutConfig;
  /** The language the user speaks, and that of the interface. */
  sttLanguage: string;
  locale: SupportedLocale;
  look: Appearance;
};

export function setupAsFile(setup: Setup, savedAt: Date): string {
  return JSON.stringify(
    {
      app: "sonolect",
      kind: "setup",
      version: VERSION,
      savedAt: savedAt.toISOString(),
      words: setup.words.map(({ id: _id, ...word }) => word),
      snippets: setup.snippets.map(({ trigger, body }) => ({ trigger, body })),
      dictation: Object.fromEntries(
        SETUP_PARTS.flatMap(settingsOf).map((name) => [
          name,
          setup.dictation[name],
        ]),
      ),
      shortcuts: JSON.parse(serializeShortcuts(setup.shortcuts)) as unknown,
      sttLanguage: setup.sttLanguage,
      locale: setup.locale,
      look: { theme: setup.look.theme, textSize: setup.look.textSize },
    },
    null,
    2,
  );
}

/** What loading a file would change. A part that is not in here stays. */
export type SetupChanges = {
  words?: Merged<DictionaryEntry>;
  snippets?: Merged<Snippet>;
  writing?: Partial<DictationSettings>;
  transforms?: Partial<DictationSettings>;
  /** How many transforms of the file find no room. */
  transformsLeft?: number;
  shortcuts?: ShortcutConfig;
  switches?: {
    dictation: Partial<DictationSettings>;
    sttLanguage?: string;
    locale?: SupportedLocale;
  };
  look?: Partial<Appearance>;
};

const fields = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const same = (one: unknown, other: unknown) =>
  JSON.stringify(one) === JSON.stringify(other);

/**
 * Reads a setup and compares it with the one there is. Every field goes
 * through the check it goes through when the app starts, and a damaged one is
 * left out. "newer": a later version of Sonolect wrote the file.
 */
export function changesOf(
  content: string,
  now: Setup,
): SetupChanges | "unknown" | "newer" {
  let file: Record<string, unknown>;
  try {
    file = fields(JSON.parse(content));
  } catch {
    return "unknown";
  }
  if (file.app !== "sonolect" || file.kind !== "setup") return "unknown";
  if (typeof file.version !== "number" || file.version > VERSION)
    return "newer";

  const changes: SetupChanges = {};
  const changed = (merged: Merged<unknown>) => merged.added + merged.changed;
  const words = mergeWords(
    now.words,
    readWords(JSON.stringify({ words: file.words })).rows,
  );
  if (changed(words)) changes.words = words;
  const snippets = mergeSnippets(
    now.snippets,
    readSnippets(JSON.stringify({ snippets: file.snippets })).rows,
  );
  if (changed(snippets)) changes.snippets = snippets;

  const written = inTodaysWords(fields(file.dictation));
  const read = parseDictationSettings(JSON.stringify(written));
  const settings = (
    part: SetupPart,
  ): Partial<DictationSettings> | undefined => {
    const names = settingsOf(part).filter(
      (name) =>
        name in written &&
        // A plain value that was not taken as it is, is damaged.
        (typeof read[name] === "object"
          ? typeof written[name] === "object" &&
            written[name] !== null &&
            Array.isArray(written[name]) === Array.isArray(read[name])
          : written[name] === read[name]) &&
        !same(read[name], now.dictation[name]),
    );
    return names.length
      ? Object.fromEntries(names.map((name) => [name, read[name]]))
      : undefined;
  };
  const writing = settings("writing");
  if (writing) changes.writing = writing;
  const transforms = settings("transforms");
  if (transforms) {
    const { change, left } = withThoseThere(transforms, now.dictation);
    changes.transforms = change;
    if (left) changes.transformsLeft = left;
  }
  const keys = fields(file.shortcuts);
  if (Object.keys(keys).length) {
    const shortcuts = usableShortcuts(keys, now.shortcuts);
    if (!same(usesIn(shortcuts), usesIn(now.shortcuts)))
      changes.shortcuts = shortcuts;
  }

  const { sttLanguage, locale } = file;
  const spoken =
    typeof sttLanguage === "string" &&
    sttLanguage !== now.sttLanguage &&
    (sttLanguage === "auto" || getLanguageByCode(sttLanguage))
      ? { sttLanguage }
      : {};
  const shown =
    isSupportedLocale(locale) && locale !== now.locale ? { locale } : {};
  const switches = settings("switches");
  if (switches || "sttLanguage" in spoken || "locale" in shown)
    changes.switches = { dictation: switches ?? {}, ...spoken, ...shown };
  const look = lookOf(fields(file.look), now.look);
  if (Object.keys(look).length) changes.look = look;
  return changes;
}

/** A file of an older Sonolect has nothing of it, and changes nothing. */
function lookOf(
  written: Record<string, unknown>,
  now: Appearance,
): Partial<Appearance> {
  const theme = THEMES.find((one) => one === written.theme);
  const textSize = TEXT_SIZES.find((one) => one === written.textSize);
  return {
    ...(theme && theme !== now.theme ? { theme } : {}),
    ...(textSize && textSize !== now.textSize ? { textSize } : {}),
  };
}

/** Every combination, in one order whatever was set first. */
const usesIn = (config: ShortcutConfig) => [
  SHORTCUT_ACTIONS.map((action) => combinationsOf(config, action)),
  EXTRA_ACTIONS.map((action) => config[action]),
  Object.entries(config.transforms ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)),
];

/**
 * The shortcuts of a file, held to what holds for one that is recorded: keys
 * this computer can watch, that still type what they type, each with one use.
 * An action left without any keeps the ones it has here.
 */
function usableShortcuts(
  written: Record<string, unknown>,
  now: ShortcutConfig,
): ShortcutConfig {
  const file = parseShortcuts(JSON.stringify(written));
  let config = now;
  for (const id of Object.keys(now.transforms ?? {}))
    config = withTransformShortcut(config, id, undefined);
  for (const action of EXTRA_ACTIONS)
    config = withExtraShortcut(config, action, undefined);
  for (const action of SHORTCUT_ACTIONS)
    config = withCombinations(
      config,
      action,
      combinationsOf(file, action).filter(
        (keys) =>
          // What is damaged gets the default when it is read.
          typeof written[action] === "string" && !shortcutRefusal(keys, action),
      ),
    );
  // Two actions on the same keys, one of them perhaps from here.
  for (const action of SHORTCUT_ACTIONS)
    if (
      combinationsOf(config, action).some((keys) =>
        findShortcutConflict(config, action, keys),
      )
    )
      return now;
  for (const action of EXTRA_ACTIONS) {
    const keys = file[action];
    if (
      keys &&
      !shortcutRefusal(keys, action) &&
      !findShortcutConflict(config, action, keys)
    )
      config = withExtraShortcut(config, action, keys);
  }
  for (const [id, keys] of Object.entries(file.transforms ?? {})) {
    const use = transformUse(id);
    if (!shortcutRefusal(keys, use) && !findShortcutConflict(config, use, keys))
      config = withTransformShortcut(config, id, keys);
  }
  return config;
}

/** What a file adds to a list or changes in it, with what was there. */
export function changedItems<Item extends { id: string }>(
  { list }: Merged<Item>,
  before: readonly Item[],
): { item: Item; was: Item | undefined }[] {
  const known = new Map(before.map((item) => [item.id, item]));
  return list
    .map((item) => ({ item, was: known.get(item.id) }))
    .filter(({ item, was }) => item !== was);
}

/** Both lists, those of this computer first, as far as there is room. */
function joined<One extends { id: string }>(
  here: readonly One[],
  loaded: readonly One[],
  most: number,
): { list: One[]; left: number } {
  const all = new Map([...here, ...loaded].map((one) => [one.id, one]));
  return {
    list: [...all.values()].slice(0, most),
    left: Math.max(0, all.size - most),
  };
}

/**
 * The transforms and templates of a file with those of this computer, which
 * all stay: only so many are kept, and the last ones would be gone at the next
 * start.
 */
function withThoseThere(
  change: Partial<DictationSettings>,
  now: DictationSettings,
): { change: Partial<DictationSettings>; left: number } {
  const { transforms, summaryTemplates } = change;
  const own =
    transforms && joined(now.transforms, transforms, MOST_OWN_TRANSFORMS);
  const templates =
    summaryTemplates &&
    joined(now.summaryTemplates, summaryTemplates, MOST_TEMPLATES);
  return {
    change: {
      ...change,
      ...(own ? { transforms: own.list } : {}),
      ...(templates ? { summaryTemplates: templates.list } : {}),
    },
    left: (own?.left ?? 0) + (templates?.left ?? 0),
  };
}

/**
 * What the user should read before loading: instructions to the text model
 * from the file, whether something will press Enter by itself, whether a way
 * to paste is chosen (in an editor, lines are then no longer joined), and the
 * snippets that are not from `there` and paste what was copied last.
 */
export function setupWarnings(
  changes: SetupChanges,
  there: readonly Snippet[] = [],
): {
  /**
   * With the name of the transform, or the kind of app it is for. `edit`: it
   * is what the online edit of the Studio asks for.
   */
  prompts: { name?: string; kind?: AppKind; edit?: true; text: string }[];
  enter: boolean;
  method: boolean;
  /** What they are called. */
  clipboard: string[];
} {
  const { snippets } = changes;
  const { spokenEnter, appRules } = changes.switches?.dictation ?? {};
  const kinds = changes.writing?.appStyles?.kinds;
  const { editInstruction } = changes.transforms ?? {};
  return {
    prompts: [
      ...(editInstruction
        ? [{ edit: true as const, text: editInstruction }]
        : []),
      ...(changes.transforms?.transforms ?? []).map(({ name, prompt }) => ({
        name,
        text: prompt,
      })),
      ...(changes.transforms?.summaryTemplates ?? []).flatMap(
        ({ name, wish }) => (wish ? [{ name, text: wish }] : []),
      ),
      ...APP_KINDS.flatMap((kind) =>
        kinds?.[kind].note ? [{ kind, text: kinds[kind].note }] : [],
      ),
    ],
    enter:
      spokenEnter === true ||
      (appRules ?? []).some(({ enter }) => enter !== "none"),
    method: (appRules ?? []).some(
      ({ method }) => method !== "auto" && method !== "copy",
    ),
    clipboard: clipboardSnippets(
      snippets ? changedItems(snippets, there).map(({ item }) => item) : [],
    ),
  };
}
