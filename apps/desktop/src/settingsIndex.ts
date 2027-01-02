import type { LocaleKeys } from "./locales/en";

/**
 * Every setting by name, for the search of the settings page and for the
 * command palette. The cards stay the source of what is on the page: an entry
 * only says which card it is in and which words are written next to it.
 */

/** What a voice goes through, in this order. */
const DICTATION = [
  "shortcuts",
  "microphone",
  "languages",
  "model",
  "writing",
  "cleanup",
  "paste",
  "bubble",
] as const;
const TOOLS = ["calls", "assistant", "connect"] as const;
const APP = ["look", "privacy", "system", "help"] as const;

export const SETTINGS_GROUPS = [...DICTATION, ...TOOLS, ...APP] as const;
export type SettingsGroup = (typeof SETTINGS_GROUPS)[number];

/** The list of the settings. */
export const SETTINGS_PARTS: readonly {
  id: string;
  title: LocaleKeys;
  groups: readonly SettingsGroup[];
}[] = [
  { id: "path", title: "studio.settings.path", groups: DICTATION },
  { id: "tools", title: "studio.settings.tools", groups: TOOLS },
  { id: "app", title: "studio.group.sonolect", groups: APP },
];

const own = <Group extends SettingsGroup>(group: Group) =>
  ({
    title: `studio.group.${group}`,
    hint: `studio.group.${group}.hint`,
  }) as const;

export const GROUP_TEXTS: Record<
  SettingsGroup,
  { title: LocaleKeys; hint: LocaleKeys }
> = {
  shortcuts: {
    title: "studio.setup.shortcuts",
    hint: "studio.group.shortcuts.hint",
  },
  microphone: own("microphone"),
  languages: own("languages"),
  model: own("model"),
  writing: own("writing"),
  cleanup: own("cleanup"),
  paste: own("paste"),
  bubble: own("bubble"),
  calls: own("calls"),
  assistant: {
    title: "studio.assistant.title",
    hint: "studio.group.assistant.hint",
  },
  connect: own("connect"),
  look: { title: "studio.look.title", hint: "studio.group.look.hint" },
  privacy: own("privacy"),
  system: own("system"),
  help: own("help"),
};

/** What a setting needs to be on the page at all. */
export type SettingNeeds = "windows" | "app" | "sync";

export type SettingEntry = {
  id: string;
  group: SettingsGroup;
  /** The heading of its card. */
  card: LocaleKeys;
  /** The words next to it. Without them, the entry is the whole card. */
  label?: LocaleKeys;
  /** The words of the setting that brings it, while it is not there. */
  within?: LocaleKeys;
  /** Texts and other names it can be found by. */
  words?: readonly LocaleKeys[];
  needs?: SettingNeeds;
};

type Rest = Pick<SettingEntry, "words" | "needs" | "within">;

/**
 * A card with the settings in it, each named by the words next to it. An id
 * with a point is whole: the setting was in another card when it got it.
 */
function card(
  group: SettingsGroup,
  id: string,
  heading: LocaleKeys,
  rest: Rest = {},
  settings: Record<string, readonly [LocaleKeys, Rest?]> = {},
): SettingEntry[] {
  return [
    { id, group, card: heading, ...rest },
    ...Object.entries(settings).map(([name, [label, own]]) => ({
      id: name.includes(".") ? name : `${id}.${name}`,
      group,
      card: heading,
      label,
      ...(rest.needs ? { needs: rest.needs } : {}),
      ...own,
    })),
  ];
}

export const SETTINGS: readonly SettingEntry[] = [
  ...card(
    "shortcuts",
    "shortcuts",
    "studio.settings.shortcutsTitle",
    { words: ["studio.words.shortcuts"] },
    {
      toggle: [
        "studio.settings.shortcutToggle",
        { words: ["studio.words.shortcuts"] },
      ],
      hold: [
        "studio.settings.shortcutHold",
        { words: ["studio.words.shortcuts"] },
      ],
      cancel: [
        "studio.settings.shortcutCancel",
        { words: ["studio.words.shortcuts"] },
      ],
      navigation: [
        "studio.settings.shortcutNav",
        { words: ["studio.words.shortcuts"] },
      ],
      tap: ["studio.shortcuts.tap"],
      time: ["studio.shortcuts.holdTime", { words: ["studio.words.holdTime"] }],
    },
  ),
  ...card(
    "shortcuts",
    "more-shortcuts",
    "studio.shortcuts.more",
    { words: ["studio.words.shortcuts"], needs: "app" },
    {
      "shortcuts.paste": [
        "studio.tray.pasteLast",
        { words: ["studio.words.shortcuts"] },
      ],
      "shortcuts.copy": [
        "studio.tray.copyLast",
        { words: ["studio.words.shortcuts"] },
      ],
      "shortcuts.retry": [
        "studio.tray.retryFailed",
        { words: ["studio.words.shortcuts"] },
      ],
      "shortcuts.undo": [
        "studio.tray.undoCancel",
        { words: ["studio.words.shortcuts"] },
      ],
      "shortcuts.call": [
        "studio.tray.recordCall",
        {
          words: ["studio.words.shortcuts", "studio.words.calls"],
        },
      ],
      "shortcuts.notesWindow": [
        "studio.tray.notes",
        {
          words: ["studio.words.shortcuts", "studio.words.notesWindow"],
        },
      ],
      "shortcuts.ask": [
        "studio.tray.ask",
        { words: ["studio.words.shortcuts", "studio.words.assistant"] },
      ],
      "shortcuts.language": [
        "studio.shortcuts.nextLanguage",
        { words: ["studio.words.shortcuts", "studio.words.languages"] },
      ],
    },
  ),
  ...card(
    "microphone",
    "microphone",
    "studio.mic.title",
    { words: ["studio.mic.meta", "studio.words.microphone"] },
    {
      choose: ["studio.mic.choose", { words: ["studio.words.microphone"] }],
      source: [
        "studio.source.label",
        {
          words: ["studio.source.system", "studio.words.microphone"],
          within: "studio.mic.choose",
        },
      ],
      order: ["studio.mic.order", { words: ["studio.mic.order.effect"] }],
      test: ["studio.mic.test", { words: ["studio.mic.level"] }],
    },
  ),
  ...card(
    "microphone",
    "start",
    "studio.capture.title",
    {},
    {
      ready: [
        "studio.capture.ready",
        { words: ["studio.capture.ready.effect"] },
      ],
      tail: ["studio.capture.tail", { words: ["studio.capture.tail.effect"] }],
      silence: [
        "studio.capture.silence",
        { words: ["studio.capture.silence.effect", "studio.words.silence"] },
      ],
      longest: [
        "studio.capture.longest",
        { words: ["studio.capture.longest.effect"] },
      ],
      quiet: [
        "studio.capture.quiet",
        { words: ["studio.capture.quiet.effect", "studio.words.quiet"] },
      ],
    },
  ),
  ...card(
    "microphone",
    "spoken-start",
    "studio.voiceStart.title",
    { words: ["studio.words.spokenStart"], needs: "windows" },
    {
      on: [
        "studio.voiceStart.on",
        { words: ["studio.voiceStart.on.effect", "studio.words.spokenStart"] },
      ],
      words: [
        "studio.voiceStart.words",
        {
          words: ["studio.words.spokenStart"],
          within: "studio.voiceStart.on",
        },
      ],
      opens: [
        "studio.voiceStart.opens",
        {
          words: ["studio.words.spokenStart"],
          within: "studio.voiceStart.on",
        },
      ],
      pause: [
        "studio.voiceStart.pause",
        {
          words: ["studio.words.spokenStart"],
          within: "studio.voiceStart.on",
        },
      ],
    },
  ),
  ...card(
    "microphone",
    "sounds",
    "studio.sounds.title",
    { words: ["studio.words.sounds"] },
    {
      on: ["studio.sounds.on", { words: ["studio.words.sounds"] }],
      volume: [
        "studio.sounds.volume",
        { words: ["studio.words.sounds"], within: "studio.sounds.on" },
      ],
      media: [
        "studio.sounds.media",
        {
          words: ["studio.sounds.media.pause", "studio.sounds.media.mute"],
          needs: "windows",
        },
      ],
    },
  ),
  ...card(
    "languages",
    "speech-language",
    "studio.tray.language",
    { words: ["studio.words.languages"] },
    { choose: ["studio.settings.dictationLanguage"] },
  ),
  ...card("languages", "languages", "studio.capture.languages", {
    words: ["studio.words.languages", "studio.languages.find"],
  }),
  ...card(
    "languages",
    "translation",
    "studio.cleanup.translation",
    { words: ["studio.words.translate"] },
    {
      "limits.translate": [
        "studio.cleanup.translate",
        { words: ["studio.cleanup.translateWith", "studio.words.translate"] },
      ],
    },
  ),
  ...card(
    "model",
    "model",
    "studio.settings.whisperTitle",
    { words: ["studio.settings.whisperMeta", "studio.words.model"] },
    {
      choose: [
        "studio.settings.whisperPresetLabel",
        { words: ["studio.words.model"] },
      ],
      card: [
        "studio.settings.graphicsLabel",
        { words: ["studio.words.graphics"], needs: "app" },
      ],
      file: [
        "studio.settings.existingModel",
        { words: ["studio.modelDownload.ownHint"] },
      ],
      speakers: [
        "studio.settings.speakerModelTitle",
        { words: ["studio.settings.speakerModelMeta"] },
      ],
      memory: [
        "studio.modelNow.title",
        {
          words: ["studio.modelNow.free", "studio.words.memory"],
          needs: "app",
        },
      ],
    },
  ),
  ...card(
    "model",
    "memory",
    "studio.capture.memory",
    { words: ["studio.words.memory"] },
    {
      "keep.memory": [
        "studio.capture.free",
        { words: ["studio.capture.free.effect"] },
      ],
      "keep.now": [
        "studio.capture.free.now",
        { words: ["studio.words.memory"], needs: "app" },
      ],
    },
  ),
  ...card(
    "writing",
    "style",
    "studio.rules.title",
    { words: ["studio.rules.hint"] },
    {
      capitals: ["studio.rules.capitals"],
      fillers: ["studio.rules.fillers"],
      punctuation: [
        "studio.rules.punctuation",
        { words: ["studio.rules.punctuation.effect"] },
      ],
      lists: ["studio.rules.lists", { words: ["studio.rules.lists.effect"] }],
      digits: [
        "studio.rules.digits",
        { words: ["studio.rules.digits.effect"] },
      ],
      code: [
        "studio.rules.codeNames",
        { words: ["studio.rules.codeNames.effect"] },
      ],
      stop: ["studio.rules.finalStop"],
      more: ["studio.rules.moreFillers"],
    },
  ),
  ...card(
    "writing",
    "learning",
    "studio.dictationSettings.learning",
    {},
    {
      "text.learn": [
        "studio.dictationSettings.learnWords",
        {
          words: [
            "studio.dictationSettings.learnWords.effect",
            "studio.dictationSettings.learnWords.ask",
          ],
        },
      ],
    },
  ),
  ...card(
    "writing",
    "commands",
    "studio.commands.title",
    { words: ["studio.words.appRules"], needs: "windows" },
    {
      "text.terminals": [
        "studio.commands.terminals",
        {
          words: ["studio.commands.terminals.effect", "studio.words.appRules"],
        },
      ],
      "text.editors": [
        "studio.commands.editors",
        {
          words: ["studio.commands.editors.effect"],
        },
      ],
    },
  ),
  ...card("cleanup", "cleanup", "studio.cleanup.title", {
    words: ["studio.cleanup.hint", "studio.words.cleanup"],
  }),
  ...card(
    "cleanup",
    "text-model",
    "studio.textModel.title",
    { words: ["studio.textModel.hint", "studio.words.textModel"] },
    {
      source: [
        "studio.textModel.source",
        { words: ["studio.words.textModel"] },
      ],
      model: ["studio.textModel.model", { words: ["studio.words.textModel"] }],
      keep: [
        "studio.textModel.keep",
        {
          words: ["studio.words.memory", "studio.words.textModel"],
          within: "studio.textModel.source",
        },
      ],
    },
  ),
  ...card(
    "cleanup",
    "limits",
    "studio.cleanup.limits",
    {},
    {
      seconds: [
        "studio.cleanup.seconds",
        { words: ["studio.cleanup.seconds.hint"] },
      ],
      languages: ["studio.cleanup.languages.hint"],
    },
  ),
  ...card(
    "cleanup",
    "styles",
    "studio.styles.title",
    { words: ["studio.styles.hint", "studio.styles.tone"] },
    { apps: ["studio.styles.apps", { words: ["studio.styles.apps.hint"] }] },
  ),
  ...card(
    "paste",
    "paste",
    "studio.paste.title",
    { words: ["studio.words.paste"] },
    {
      auto: [
        "studio.paste.auto",
        { words: ["studio.paste.auto.effect", "studio.words.paste"] },
      ],
      where: [
        "studio.paste.where",
        {
          words: ["studio.paste.where.start", "studio.paste.where.current"],
          needs: "windows",
        },
      ],
      keep: [
        "studio.paste.keep",
        { words: ["studio.paste.keep.effect"], needs: "app" },
      ],
      rules: [
        "studio.paste.rules.title",
        {
          words: ["studio.paste.rules.hint", "studio.words.appRules"],
          needs: "windows",
        },
      ],
    },
  ),
  ...card(
    "paste",
    "text",
    "studio.dictationSettings.title",
    {},
    {
      space: [
        "studio.dictationSettings.spaceAfter",
        { words: ["studio.dictationSettings.spaceAfter.effect"] },
      ],
      fit: [
        "studio.dictationSettings.fitCursor",
        {
          words: ["studio.dictationSettings.fitCursor.effect"],
          needs: "windows",
        },
      ],
    },
  ),
  ...card(
    "bubble",
    "bubble",
    "studio.settings.bubbleTitle",
    { words: ["studio.words.bubble"] },
    {
      show: ["studio.settings.bubbleShow", { words: ["studio.words.bubble"] }],
      text: [
        "studio.settings.bubbleText",
        {
          words: ["studio.settings.bubbleTextHint", "studio.words.bubble"],
        },
      ],
      place: [
        "studio.bubble.place",
        {
          words: ["studio.bubble.place.hint", "studio.words.bubble"],
          needs: "app",
        },
      ],
      screen: [
        "studio.bubble.screen",
        {
          words: [
            "studio.bubble.screen.window",
            "studio.bubble.screen.mouse",
            "studio.words.bubble",
          ],
          needs: "windows",
        },
      ],
      "windows.sharing": [
        "studio.startup.hideBubble",
        {
          words: ["studio.startup.hideBubble.effect", "studio.words.bubble"],
          needs: "windows",
        },
      ],
    },
  ),
  ...card(
    "calls",
    "calls",
    "studio.callSettings.title",
    { words: ["studio.words.calls"] },
    {
      longest: [
        "studio.callSettings.longest",
        {
          words: ["studio.callSettings.longest.effect", "studio.words.calls"],
        },
      ],
      reminder: [
        "studio.callSettings.reminder",
        {
          words: ["studio.callSettings.reminder.effect", "studio.words.calls"],
          needs: "windows",
        },
      ],
      calendar: [
        "studio.calendar.title",
        { words: ["studio.calendar.hint", "studio.words.calendar"] },
      ],
    },
  ),
  ...card("calls", "summaries", "studio.summary.templates", {
    words: ["studio.summary.templates.hint", "studio.words.summaries"],
  }),
  ...card(
    "assistant",
    "assistant",
    "studio.assistant.title",
    {
      words: ["studio.assistant.hint", "studio.words.assistant"],
      needs: "app",
    },
    {
      shortcut: ["studio.assistant.shortcut"],
      reads: [
        "studio.assistant.reads",
        { words: ["studio.assistant.reads.effect"] },
      ],
      adds: [
        "studio.assistant.adds",
        { words: ["studio.assistant.adds.effect"] },
      ],
      sees: [
        "studio.assistant.sees",
        { words: ["studio.assistant.sees.effect"], needs: "windows" },
      ],
    },
  ),
  ...card(
    "connect",
    "ai-tools",
    "studio.aiTools.title",
    { words: ["studio.aiTools.hint", "studio.words.aiTools"] },
    {
      read: ["studio.aiTools.enabled", { words: ["studio.words.aiTools"] }],
      dictations: [
        "studio.aiTools.dictations",
        {
          words: ["studio.aiTools.dictations.effect", "studio.words.aiTools"],
          within: "studio.aiTools.enabled",
        },
      ],
    },
  ),
  ...card("connect", "own-program", "studio.ownProgram.title", {
    words: ["studio.ownProgram.hint", "studio.words.ownProgram"],
  }),
  ...card(
    "connect",
    "script",
    "studio.startup.words",
    { words: ["studio.words.script"], needs: "windows" },
    { "windows.script": ["studio.startup.words.all"] },
  ),
  ...card(
    "look",
    "look",
    "studio.look.title",
    { words: ["studio.look.hint", "studio.words.look"] },
    {
      theme: ["studio.look.theme", { words: ["studio.words.look"] }],
      size: ["studio.look.size", { words: ["studio.words.look"] }],
    },
  ),
  ...card(
    "look",
    "language",
    "studio.settings.ownLanguage",
    {},
    {
      choose: [
        "studio.settings.interfaceLanguage",
        { words: ["studio.words.interface"] },
      ],
    },
  ),
  ...card(
    "privacy",
    "online",
    "studio.settings.onlineTitle",
    { words: ["studio.settings.modeHint", "studio.words.online"] },
    { mode: ["studio.mode.label", { words: ["studio.words.online"] }] },
  ),
  ...card("privacy", "keep", "studio.capture.keep", {
    words: ["studio.capture.keep.effect"],
  }),
  ...card(
    "privacy",
    "recordings",
    "studio.privacy.title",
    { words: ["studio.words.recordings"] },
    {
      days: ["studio.privacy.keep", { words: ["studio.words.recordings"] }],
      sound: ["studio.privacy.sound", { words: ["studio.words.sound"] }],
      format: [
        "studio.storage.format",
        { words: ["studio.storage.wav", "studio.storage.opus"] },
      ],
      compress: [
        "studio.storage.compressNow",
        { within: "studio.storage.format", needs: "app" },
      ],
    },
  ),
  ...card(
    "privacy",
    "everything",
    "studio.privacy.everything",
    {},
    { "recordings.delete": ["studio.privacy.deleteAll"] },
  ),
  ...card(
    "system",
    "windows",
    "studio.startup.title",
    { needs: "windows" },
    {
      start: [
        "studio.startup.withWindows",
        { words: ["studio.startup.withWindows.effect"] },
      ],
    },
  ),
  ...card(
    "system",
    "updates",
    "studio.updates.title",
    {
      needs: "windows",
      words: ["studio.updates.look", "studio.words.updates"],
    },
    {
      daily: [
        "studio.updates.daily",
        { words: ["studio.updates.daily.effect"] },
      ],
    },
  ),
  ...card(
    "system",
    "setup",
    "studio.setup.title",
    { words: ["studio.setup.hint", "studio.words.setup"] },
    {
      save: ["studio.setup.save", { words: ["studio.words.setup"] }],
      load: ["studio.setup.load", { words: ["studio.words.setup"] }],
    },
  ),
  ...card("system", "sync", "studio.sync.title", {
    words: ["studio.sync.subtitle"],
    needs: "sync",
  }),
  ...card("help", "first-steps", "studio.firstRun.card", {
    words: ["studio.firstRun.card.hint"],
    needs: "app",
  }),
  ...card(
    "help",
    "report",
    "studio.report.title",
    {
      words: [
        "studio.report.hint",
        "studio.happened.title",
        "studio.words.report",
      ],
    },
    {
      folder: [
        "studio.report.folder",
        { words: ["studio.words.report"], needs: "app" },
      ],
    },
  ),
];

/** The settings that are on the page of this computer. */
export const settingsHere = (
  has: Record<SettingNeeds, boolean>,
): SettingEntry[] => SETTINGS.filter(({ needs }) => !needs || has[needs]);

/** The part of a page that a setting is looked for in. */
type Page = Pick<Document, "querySelectorAll" | "getElementById">;

const sameText = (element: Element | null, text: string) =>
  element?.textContent?.trim().startsWith(text) ?? false;

/** What in `card` is named `label`. */
function named(page: Page, card: HTMLElement, label: string) {
  const by = [...card.querySelectorAll<HTMLElement>("[role]")].find(
    (one) =>
      one.getAttribute("aria-label") === label ||
      sameText(
        page.getElementById(one.getAttribute("aria-labelledby") ?? ""),
        label,
      ),
  );
  if (by) return by;
  const written = [
    ...card.querySelectorAll<HTMLElement>("label,legend,summary,h4,button"),
  ].find((one) => sameText(one, label));
  // A heading or a title of a part alone would light up without its part.
  return written && /^(H4|SUMMARY|LEGEND)$/.test(written.tagName)
    ? written.parentElement
    : written;
}

/**
 * Where `card`, as it is written here, is on the page, and in it the first of
 * `labels` that is there. `exact` when that is what was looked for.
 */
export function findOnPage(
  page: Page,
  heading: string,
  labels: readonly string[],
): { card: HTMLElement; found: HTMLElement; exact: boolean } | null {
  const card = [...page.querySelectorAll<HTMLElement>(".studio-card")].find(
    (one) =>
      [...one.querySelectorAll("h3")].some(
        (title) => title.textContent?.trim() === heading,
      ),
  );
  if (!card) return null;
  for (const label of labels) {
    const found = named(page, card, label);
    if (found) return { card, found, exact: label === labels[0] };
  }
  return { card, found: card, exact: !labels.length };
}
