/** A tone for each kind of app: a chat is not written like a letter. */

export const APP_KINDS = [
  "chat",
  "email",
  "documents",
  "code",
  "other",
] as const;
export type AppKind = (typeof APP_KINDS)[number];

export const TONES = ["asSpoken", "casual", "neutral", "formal"] as const;
export type Tone = (typeof TONES)[number];

export type AppStyle = {
  /** Whether a text model cleans up what is dictated there. */
  cleanup: boolean;
  tone: Tone;
  /** The user's own words to the model: "sign with my first name". */
  note: string;
};

/** An app or website the user put in a kind. */
export type StyledApp = {
  /** The file name of the program, or words from the title of its window. */
  match: string;
  name: string;
  kind: AppKind;
};

export type AppStyles = {
  kinds: Record<AppKind, AppStyle>;
  apps: StyledApp[];
};

export const DEFAULT_APP_STYLES: AppStyles = {
  kinds: {
    chat: { cleanup: true, tone: "casual", note: "" },
    email: { cleanup: true, tone: "neutral", note: "" },
    documents: { cleanup: true, tone: "neutral", note: "" },
    // In a terminal, each character counts.
    code: { cleanup: false, tone: "asSpoken", note: "" },
    other: { cleanup: true, tone: "asSpoken", note: "" },
  },
  apps: [],
};

export const LONGEST_NOTE = 500;
const MOST_APPS = 100;

/** Reads each part of the saved styles by itself. */
export function parseAppStyles(value: unknown): AppStyles {
  const saved = fields(value);
  const kinds = fields(saved.kinds);
  const apps = new Map<string, StyledApp>();
  for (const one of Array.isArray(saved.apps) ? saved.apps : []) {
    const { match, name, kind } = fields(one);
    if (typeof match !== "string" || !match.trim()) continue;
    const key = match.trim().toLowerCase();
    if (apps.has(key) || !APP_KINDS.some((known) => known === kind)) continue;
    apps.set(key, {
      match: match.trim(),
      name: typeof name === "string" && name.trim() ? name.trim() : match,
      kind: kind as AppKind,
    });
  }
  return {
    kinds: Object.fromEntries(
      APP_KINDS.map((kind) => {
        const usual = DEFAULT_APP_STYLES.kinds[kind];
        const { cleanup, tone, note } = fields(kinds[kind]);
        return [
          kind,
          {
            cleanup: typeof cleanup === "boolean" ? cleanup : usual.cleanup,
            tone: TONES.find((known) => known === tone) ?? usual.tone,
            note: typeof note === "string" ? note.slice(0, LONGEST_NOTE) : "",
          },
        ];
      }),
    ) as Record<AppKind, AppStyle>,
    apps: [...apps.values()].slice(0, MOST_APPS),
  };
}

function fields(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

/** Programs by their file name, without what stands after the dot. */
const PROGRAMS: Record<Exclude<AppKind, "other">, string> = {
  chat:
    "slack discord discordptb discordcanary teams ms-teams telegram whatsapp " +
    "whatsapp.root signal element messenger zoom skype viber wechat line " +
    "beeper zulip mattermost rocket.chat messages",
  email:
    "outlook olk thunderbird hxoutlook hxmail mailspring em-client " +
    "mailclient postbox protonmail betterbird mail spark superhuman",
  documents:
    "winword word soffice swriter wps notion obsidian onenote onenotem " +
    "evernote joplin typora logseq pages scrivener craft bear powerpnt",
  code:
    "code cursor windsurf devenv rider64 idea64 pycharm64 webstorm64 " +
    "clion64 goland64 phpstorm64 studio64 zed sublime_text notepad++ vim " +
    "gvim nvim-qt windowsterminal wt cmd powershell pwsh powershell_ise " +
    "conhost openconsole wezterm-gui alacritty kitty mintty putty warp " +
    "terminal iterm2 xcode",
};
const KIND_OF_PROGRAM = new Map(
  (Object.keys(PROGRAMS) as (keyof typeof PROGRAMS)[]).flatMap((kind) =>
    PROGRAMS[kind].split(" ").map((program) => [program, kind] as const),
  ),
);

/** Websites by the name they put in the title of the window. */
const SITES: Record<Exclude<AppKind, "other">, string[]> = {
  chat: [
    "whatsapp",
    "whatsapp web",
    "slack",
    "discord",
    "messenger",
    "telegram",
    "telegram web",
    "microsoft teams",
    "google chat",
  ],
  email: [
    "gmail",
    "outlook",
    "proton mail",
    "yahoo mail",
    "fastmail",
    "zoho mail",
  ],
  documents: ["google docs", "google slides", "notion", "overleaf", "word"],
  code: ["github", "gitlab", "stack overflow", "codesandbox", "replit"],
};
const KIND_OF_SITE = new Map(
  (Object.keys(SITES) as (keyof typeof SITES)[]).flatMap((kind) =>
    SITES[kind].map((site) => [site, kind] as const),
  ),
);
const BROWSERS = new Set(
  "chrome msedge firefox brave opera vivaldi arc zen librewolf chromium safari".split(
    " ",
  ),
);

/** What is known of the app a dictation goes to. */
export type AppInFront = {
  exe: string;
  title?: string | undefined;
  kind?: string | undefined;
};

const programOf = (exe: string) =>
  exe
    .split(/[\\/]/)
    .pop()!
    .toLowerCase()
    .replace(/\.(?:exe|app)$/, "");

/** "(3) Inbox - Gmail - Google Chrome": the parts between the dashes. */
const partsOf = (title: string) =>
  title
    .toLowerCase()
    .split(/\s[-–—|·•]\s/)
    .map((part) => part.replace(/^\(\d+\+?\)\s*/, "").trim());

/** Which kind an app is: as the user said, or else as far as it is known. */
export function kindOfApp(
  app: AppInFront | null | undefined,
  apps: readonly StyledApp[] = [],
): AppKind {
  if (!app) return "other";
  const program = programOf(app.exe);
  const title = app.title?.toLowerCase() ?? "";
  const chosen = apps.find(({ match }) => {
    const said = match.toLowerCase();
    return said.endsWith(".exe")
      ? programOf(said) === program
      : programOf(said) === program || title.includes(said);
  });
  if (chosen) return chosen.kind;
  if (BROWSERS.has(program)) {
    // The name of the site comes last, before that of the browser.
    for (const part of partsOf(title).reverse()) {
      const kind = KIND_OF_SITE.get(part);
      if (kind) return kind;
    }
    return "other";
  }
  return (
    KIND_OF_PROGRAM.get(program) ??
    (app.kind === "terminal" || app.kind === "editor" ? "code" : "other")
  );
}

export function styleFor(
  app: AppInFront | null | undefined,
  { kinds, apps }: AppStyles,
): AppStyle {
  return kinds[kindOfApp(app, apps)];
}

const TONE_LINES: Record<Tone, string> = {
  asSpoken: "",
  casual:
    "It goes into a chat: keep it relaxed, keep contractions and slang, and do not make it formal.",
  neutral: "Keep a neutral, natural tone.",
  formal:
    "Use a polite and formal tone, without contractions or slang. Do not add greetings, thanks or a signature that were not said.",
};

/** What the model is told about the app. Empty when there is nothing to say. */
export function styleLines({ tone, note }: AppStyle): string {
  // One line: a note cannot look like another part of the prompt.
  const own = note.replace(/\s+/g, " ").trim().slice(0, LONGEST_NOTE);
  return [TONE_LINES[tone], own && `The user also asks: ${own}`]
    .filter(Boolean)
    .join("\n");
}
