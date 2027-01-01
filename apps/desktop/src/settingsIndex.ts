import type { LocaleKeys } from "./locales/en";

/**
 * Every setting by name, for the search of the settings page and for the
 * command palette. The cards stay the source of what is on the page: an entry
 * only says which card it is in and which words are written next to it.
 */

export const SETTINGS_GROUPS = [
  "dictation",
  "microphone",
  "shortcuts",
  "model",
  "writing",
  "tools",
  "privacy",
  "sonolect",
] as const;
export type SettingsGroup = (typeof SETTINGS_GROUPS)[number];

export const GROUP_TEXTS: Record<
  SettingsGroup,
  { title: LocaleKeys; hint: LocaleKeys }
> = {
  dictation: {
    title: "studio.group.dictation",
    hint: "studio.group.dictation.hint",
  },
  microphone: {
    title: "studio.mic.title",
    hint: "studio.group.microphone.hint",
  },
  shortcuts: {
    title: "studio.setup.shortcuts",
    hint: "studio.group.shortcuts.hint",
  },
  model: { title: "studio.group.model", hint: "studio.group.model.hint" },
  writing: { title: "studio.group.writing", hint: "studio.group.writing.hint" },
  tools: { title: "studio.group.tools", hint: "studio.group.tools.hint" },
  privacy: { title: "studio.group.privacy", hint: "studio.group.privacy.hint" },
  sonolect: {
    title: "studio.group.sonolect",
    hint: "studio.group.sonolect.hint",
  },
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
  /** Texts and other names it can be found by. */
  words?: readonly LocaleKeys[];
  needs?: SettingNeeds;
};

type Rest = Pick<SettingEntry, "words" | "needs">;

/** A card with the settings in it, each named by the words next to it. */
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
      id: `${id}.${name}`,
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
    "dictation",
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
    "dictation",
    "spoken-start",
    "studio.voiceStart.title",
    { words: ["studio.words.spokenStart"], needs: "windows" },
    {
      on: [
        "studio.voiceStart.on",
        { words: ["studio.voiceStart.on.effect", "studio.words.spokenStart"] },
      ],
    },
  ),
  ...card(
    "dictation",
    "speech-language",
    "studio.tray.language",
    { words: ["studio.words.languages"] },
    { choose: ["studio.settings.dictationLanguage"] },
  ),
  ...card("dictation", "languages", "studio.capture.languages", {
    words: ["studio.words.languages", "studio.languages.find"],
  }),
  ...card(
    "dictation",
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
    "dictation",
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
      learn: [
        "studio.dictationSettings.learnWords",
        {
          words: [
            "studio.dictationSettings.learnWords.effect",
            "studio.dictationSettings.learnWords.ask",
          ],
        },
      ],
      terminals: [
        "studio.commands.terminals",
        {
          words: ["studio.commands.terminals.effect", "studio.words.appRules"],
          needs: "windows",
        },
      ],
      editors: [
        "studio.commands.editors",
        {
          words: ["studio.commands.editors.effect", "studio.commands.title"],
          needs: "windows",
        },
      ],
    },
  ),
  ...card(
    "dictation",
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
    },
  ),
  ...card(
    "dictation",
    "sounds",
    "studio.sounds.title",
    { words: ["studio.words.sounds"] },
    {
      on: ["studio.sounds.on", { words: ["studio.words.sounds"] }],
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
    "dictation",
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
  ...card(
    "microphone",
    "microphone",
    "studio.mic.title",
    { words: ["studio.mic.meta", "studio.words.microphone"] },
    {
      choose: ["studio.mic.choose", { words: ["studio.words.microphone"] }],
      test: ["studio.mic.test", { words: ["studio.mic.level"] }],
    },
  ),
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
      retry: [
        "studio.tray.retryFailed",
        { words: ["studio.words.shortcuts"], needs: "app" },
      ],
      undo: [
        "studio.tray.undoCancel",
        { words: ["studio.words.shortcuts"], needs: "app" },
      ],
      call: [
        "studio.tray.recordCall",
        {
          words: ["studio.words.shortcuts", "studio.words.calls"],
          needs: "app",
        },
      ],
      notesWindow: [
        "studio.tray.notes",
        {
          words: ["studio.words.shortcuts", "studio.words.notesWindow"],
          needs: "app",
        },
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
  ...card("writing", "cleanup", "studio.cleanup.title", {
    words: ["studio.cleanup.hint", "studio.words.cleanup"],
  }),
  ...card("writing", "text-model", "studio.textModel.title", {
    words: ["studio.textModel.hint", "studio.words.textModel"],
  }),
  ...card(
    "writing",
    "limits",
    "studio.cleanup.limits",
    {},
    {
      seconds: [
        "studio.cleanup.seconds",
        { words: ["studio.cleanup.seconds.hint"] },
      ],
      translate: [
        "studio.cleanup.translate",
        { words: ["studio.cleanup.translateWith", "studio.words.translate"] },
      ],
      languages: ["studio.cleanup.languages.hint"],
    },
  ),
  ...card(
    "writing",
    "styles",
    "studio.styles.title",
    { words: ["studio.styles.hint", "studio.styles.tone"] },
    { apps: ["studio.styles.apps", { words: ["studio.styles.apps.hint"] }] },
  ),
  ...card("writing", "summaries", "studio.summary.templates", {
    words: ["studio.summary.templates.hint", "studio.words.summaries"],
  }),
  ...card("writing", "own-program", "studio.ownProgram.title", {
    words: ["studio.ownProgram.hint", "studio.words.ownProgram"],
  }),
  ...card(
    "tools",
    "ai-tools",
    "studio.aiTools.title",
    { words: ["studio.aiTools.hint", "studio.words.aiTools"] },
    { read: ["studio.aiTools.enabled", { words: ["studio.words.aiTools"] }] },
  ),
  ...card(
    "tools",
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
  ...card("tools", "sync", "studio.sync.title", {
    words: ["studio.sync.subtitle"],
    needs: "sync",
  }),
  ...card(
    "privacy",
    "online",
    "studio.settings.onlineTitle",
    { words: ["studio.settings.modeHint", "studio.words.online"] },
    { mode: ["studio.mode.label", { words: ["studio.words.online"] }] },
  ),
  ...card(
    "privacy",
    "keep",
    "studio.capture.keep",
    { words: ["studio.capture.keep.effect"] },
    {
      memory: [
        "studio.capture.free",
        { words: ["studio.capture.free.effect"] },
      ],
    },
  ),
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
      delete: ["studio.privacy.deleteAll"],
    },
  ),
  ...card(
    "privacy",
    "setup",
    "studio.setup.title",
    { words: ["studio.setup.hint", "studio.words.setup"] },
    {
      save: ["studio.setup.save", { words: ["studio.words.setup"] }],
      load: ["studio.setup.load", { words: ["studio.words.setup"] }],
    },
  ),
  ...card(
    "sonolect",
    "look",
    "studio.look.title",
    { words: ["studio.look.hint", "studio.words.look"] },
    {
      theme: ["studio.look.theme", { words: ["studio.words.look"] }],
      size: ["studio.look.size", { words: ["studio.words.look"] }],
    },
  ),
  ...card(
    "sonolect",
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
    "sonolect",
    "windows",
    "studio.startup.title",
    { needs: "windows" },
    {
      start: [
        "studio.startup.withWindows",
        { words: ["studio.startup.withWindows.effect"] },
      ],
      sharing: [
        "studio.startup.hideBubble",
        { words: ["studio.startup.hideBubble.effect"] },
      ],
      script: ["studio.startup.words", { words: ["studio.words.script"] }],
    },
  ),
  ...card(
    "sonolect",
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
  ...card("sonolect", "first-steps", "studio.firstRun.card", {
    words: ["studio.firstRun.card.hint"],
    needs: "app",
  }),
  ...card("sonolect", "report", "studio.report.title", {
    words: [
      "studio.report.hint",
      "studio.happened.title",
      "studio.words.report",
    ],
  }),
];

/** The settings that are on the page of this computer. */
export const settingsHere = (
  has: Record<SettingNeeds, boolean>,
): SettingEntry[] => SETTINGS.filter(({ needs }) => !needs || has[needs]);

/** The part of a page that a setting is looked for in. */
type Page = Pick<Document, "querySelectorAll" | "getElementById">;

const sameText = (element: Element | null, text: string) =>
  element?.textContent?.trim().startsWith(text) ?? false;

/** Where `card` and `label`, as they are written here, are on the page. */
export function findOnPage(
  page: Page,
  heading: string,
  label: string | undefined,
): { card: HTMLElement; found: HTMLElement } | null {
  const card = [...page.querySelectorAll<HTMLElement>(".studio-card")].find(
    (one) =>
      [...one.querySelectorAll("h3")].some(
        (title) => title.textContent?.trim() === heading,
      ),
  );
  if (!card) return null;
  if (!label) return { card, found: card };
  const named = [...card.querySelectorAll<HTMLElement>("[role]")].find(
    (one) =>
      one.getAttribute("aria-label") === label ||
      sameText(
        page.getElementById(one.getAttribute("aria-labelledby") ?? ""),
        label,
      ),
  );
  const written = [
    ...card.querySelectorAll<HTMLElement>("label,legend,summary,h4,button"),
  ].find((one) => sameText(one, label));
  // A heading or a title of a part alone would light up without its part.
  const found =
    named ??
    (written && /^(H4|SUMMARY|LEGEND)$/.test(written.tagName)
      ? written.parentElement
      : written);
  return { card, found: found ?? card };
}
