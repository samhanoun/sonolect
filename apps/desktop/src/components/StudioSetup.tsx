import { useRef, useState } from "react";
import { Download, Undo2, Upload } from "lucide-react";
import { changeAppearance, useAppearance } from "../appearance";
import {
  changeDictationSettings,
  useDictationSettings,
  type DictationSettings,
} from "../dictationSettings";
import { formsOf } from "../dictionaryForms";
import { useT, type LocaleKeys } from "../i18n";
import { saveTextFile } from "../saveTextFile";
import {
  LARGEST_SETUP,
  SETUP_PARTS,
  changedItems,
  changesOf,
  setupAsFile,
  setupWarnings,
  type Setup,
  type SetupChanges,
  type SetupPart,
} from "../setupFile";
import {
  EXTRA_ACTIONS,
  SHORTCUT_ACTIONS,
  combinationsOf,
  transformUse,
  type ShortcutConfig,
  type ShortcutUse,
} from "../shortcuts";
import { useDesktopStore } from "../store/appStore";
import { decodeText, type Merged } from "../vocabularyFile";
import { KIND_NAMES } from "./StudioCleanup";
import { StudioOption } from "./StudioOption";
import { ENTER_NAMES, METHOD_NAMES } from "./StudioPasteSettings";
import { useKeysText, useShortcutName } from "./StudioShortcuts";
import "../styles/setup.css";

const NAMES: Record<SetupPart, LocaleKeys> = {
  words: "studio.setup.words",
  snippets: "studio.setup.snippets",
  writing: "studio.setup.writing",
  transforms: "studio.setup.transforms",
  shortcuts: "studio.setup.shortcuts",
  switches: "studio.setup.switches",
  look: "studio.look.title",
};
const EFFECTS: Partial<Record<SetupPart, LocaleKeys>> = {
  writing: "studio.setup.writing.effect",
  transforms: "studio.setup.transforms.effect",
  shortcuts: "studio.setup.shortcuts.effect",
  switches: "studio.setup.switches.effect",
};

function setupNow(): Setup {
  const { dictionaryEntries, snippets, shortcuts, sttLanguage, locale } =
    useDesktopStore.getState();
  return {
    words: dictionaryEntries,
    snippets,
    dictation: useDictationSettings.getState(),
    shortcuts,
    sttLanguage,
    locale,
    look: useAppearance.getState(),
  };
}

/** Saves everything the user chose here in a file. */
export function saveSetup(): void {
  const now = new Date();
  saveTextFile(
    `sonolect-setup-${now.toISOString().slice(0, 10)}.json`,
    setupAsFile(setupNow(), now),
    "application/json",
  );
}

/** Puts the chosen parts in place, and gives back what undoes it. */
function load(changes: SetupChanges, chosen: ReadonlySet<SetupPart>) {
  const before = setupNow();
  const store = useDesktopStore.getState();
  const undo: (() => void)[] = [];
  const settings = (change: Partial<DictationSettings> | undefined) => {
    if (!change) return;
    const former = Object.fromEntries(
      Object.keys(change).map((name) => [
        name,
        before.dictation[name as keyof DictationSettings],
      ]),
    ) as Partial<DictationSettings>;
    changeDictationSettings(change);
    undo.push(() => changeDictationSettings(former));
  };
  if (chosen.has("words") && changes.words) {
    store.setDictionaryEntries(changes.words.list);
    undo.push(() => store.setDictionaryEntries([...before.words]));
  }
  if (chosen.has("snippets") && changes.snippets) {
    store.setSnippets(changes.snippets.list);
    undo.push(() => store.setSnippets([...before.snippets]));
  }
  if (chosen.has("writing")) settings(changes.writing);
  if (chosen.has("transforms")) settings(changes.transforms);
  if (chosen.has("shortcuts") && changes.shortcuts) {
    store.setShortcuts(changes.shortcuts);
    undo.push(() => store.setShortcuts(before.shortcuts));
  }
  if (chosen.has("switches") && changes.switches) {
    const { dictation, sttLanguage, locale } = changes.switches;
    settings(dictation);
    if (sttLanguage) {
      store.setSttLanguage(sttLanguage);
      undo.push(() => store.setSttLanguage(before.sttLanguage));
    }
    if (locale) {
      store.setLocale(locale);
      undo.push(() => store.setLocale(before.locale));
    }
  }
  if (chosen.has("look") && changes.look) {
    changeAppearance(changes.look);
    undo.push(() => changeAppearance(before.look));
  }
  return () => undo.forEach((step) => step());
}

type Row = { name: string; text: string; was?: string | undefined };

/** Every combination there is, by what it is for. */
const usesOf = (config: ShortcutConfig) =>
  new Map<ShortcutUse, readonly string[]>([
    ...SHORTCUT_ACTIONS.map(
      (action) => [action, combinationsOf(config, action)] as const,
    ),
    ...EXTRA_ACTIONS.flatMap((action) => {
      const keys = config[action];
      return keys ? [[action, [keys]] as const] : [];
    }),
    ...Object.entries(config.transforms ?? {}).map(
      ([id, keys]) => [transformUse(id), [keys]] as const,
    ),
  ]);

/** A list to look into. It can be long, so it is only made once it is open. */
function SetupList({ title, rows }: { title: string; rows: readonly Row[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{title}</summary>
      {open && (
        <ul>
          {rows.map(({ name, text, was }, index) => (
            <li key={index}>
              <strong>{name}</strong>
              {text}
              {was !== undefined && (
                <small>{t("studio.setup.was", { text: was })}</small>
              )}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

/** Saves words, snippets and settings as a file, and loads such a file. */
export function StudioSetup() {
  const t = useT();
  const keysText = useKeysText();
  const shortcutName = useShortcutName();
  const input = useRef<HTMLInputElement>(null);
  const [opened, setOpened] = useState<{
    name: string;
    changes: SetupChanges;
    before: Setup;
  }>();
  const [left, setLeft] = useState<ReadonlySet<SetupPart>>(new Set());
  const [message, setMessage] = useState("");
  const [undo, setUndo] = useState<() => void>();

  const open = async (file: File) => {
    setOpened(undefined);
    setUndo(undefined);
    setLeft(new Set());
    setMessage("");
    if (file.size > LARGEST_SETUP)
      return setMessage(t("studio.setup.tooLarge"));
    const before = setupNow();
    const changes = await file
      .arrayBuffer()
      .then((bytes) => changesOf(decodeText(new Uint8Array(bytes)), before))
      .catch(() => "unknown" as const);
    if (changes === "unknown")
      setMessage(t("studio.setup.unknown", { name: file.name }));
    else if (changes === "newer") setMessage(t("studio.setup.newer"));
    else if (Object.keys(changes).length)
      setOpened({ name: file.name, changes, before });
    else setMessage(t("studio.setup.nothing"));
  };
  const counts = ({ added, changed, left }: Merged<unknown>) =>
    [
      added && t.count("studio.vocab.file.new", added),
      changed && t.count("studio.vocab.file.changed", changed),
      left && t.count("studio.vocab.file.left", left),
    ]
      .filter(Boolean)
      .join(" · ");
  const effectOf = (part: SetupPart, changes: SetupChanges) => {
    if (part === "words" && changes.words) return counts(changes.words);
    if (part === "snippets" && changes.snippets)
      return counts(changes.snippets);
    if (part === "transforms" && changes.transformsLeft)
      return t.count("studio.vocab.file.left", changes.transformsLeft);
    if (part === "look") {
      const { theme, textSize } = changes.look ?? {};
      return [
        theme &&
          t("studio.setup.look.theme", { name: t(`studio.look.${theme}`) }),
        textSize &&
          t("studio.setup.look.size", {
            name: t(`studio.look.size.${textSize}`),
          }),
      ]
        .filter(Boolean)
        .join(" · ");
    }
    const effect = EFFECTS[part];
    return effect ? t(effect) : "";
  };
  /** What a part holds, to be read before it is taken. */
  const rowsOf = (
    part: SetupPart,
    changes: SetupChanges,
    before: Setup,
  ): Row[] => {
    if (part === "words" && changes.words)
      return changedItems(changes.words, before.words).map(({ item, was }) => ({
        name: formsOf(item).join(", "),
        text: item.replacement,
        was:
          was?.replacement === item.replacement
            ? formsOf(was).join(", ")
            : was?.replacement,
      }));
    if (part === "snippets" && changes.snippets)
      return changedItems(changes.snippets, before.snippets).map(
        ({ item, was }) => ({
          name: item.trigger,
          text: item.body,
          was: was?.body,
        }),
      );
    if (part === "shortcuts" && changes.shortcuts) {
      const text = (keys: readonly string[] = []) =>
        keys.map(keysText).join(", ");
      const former = usesOf(before.shortcuts);
      const own = new Map<ShortcutUse, string>(
        changes.transforms?.transforms?.map(({ id, name }) => [
          transformUse(id),
          name,
        ]),
      );
      return [...usesOf(changes.shortcuts)]
        .map(([use, keys]) => ({
          name: own.get(use) ?? shortcutName(use),
          text: text(keys),
          was: former.has(use) ? text(former.get(use)) : undefined,
        }))
        .filter(({ text, was }) => text !== was);
    }
    if (part === "switches")
      return (changes.switches?.dictation.appRules ?? []).map(
        ({ name, exe, method, enter }) => ({
          // The rule goes by the program, whatever the file calls it.
          name: name === exe ? exe : `${name} (${exe})`,
          text: t("studio.setup.rule", {
            method: t(METHOD_NAMES[method]),
            enter: t(ENTER_NAMES[enter]),
          }),
        }),
      );
    return [];
  };
  const parts = opened
    ? SETUP_PARTS.filter((part) => opened.changes[part] !== undefined)
    : [];
  const chosen = new Set(parts.filter((part) => !left.has(part)));
  const shown = Object.fromEntries(
    parts
      .filter((part) => chosen.has(part))
      .map((part) => [part, opened?.changes[part]]),
  ) as SetupChanges;
  const { prompts, enter, method, clipboard } = setupWarnings(
    shown,
    opened?.before.snippets,
  );

  return (
    <section className="studio-card" aria-labelledby="setup-settings">
      <h3 id="setup-settings">{t("studio.setup.title")}</h3>
      <p className="studio-muted">{t("studio.setup.hint")}</p>
      <div className="studio-form-buttons studio-setup-buttons">
        <button
          type="button"
          className="studio-button secondary"
          onClick={saveSetup}
        >
          <Download size={14} aria-hidden="true" />
          {t("studio.setup.save")}
        </button>
        <input
          ref={input}
          type="file"
          hidden
          accept=".json,application/json"
          aria-label={t("studio.setup.load")}
          onChange={(event) => {
            const file = event.target.files?.[0];
            // The same file can be chosen again.
            event.target.value = "";
            if (file) void open(file);
          }}
        />
        <button
          type="button"
          className="studio-button secondary"
          onClick={() => input.current?.click()}
        >
          <Upload size={14} aria-hidden="true" />
          {t("studio.setup.load")}
        </button>
      </div>
      {opened && (
        <div role="group" aria-label={opened.name} className="studio-setup">
          <h4>{t("studio.setup.changes", { name: opened.name })}</h4>
          {parts.map((part) => {
            const rows = rowsOf(part, opened.changes, opened.before);
            return (
              <div key={part} className="studio-setup-part">
                <StudioOption
                  title={t(NAMES[part])}
                  effect={effectOf(part, opened.changes)}
                  checked={!left.has(part)}
                  onChange={(taken) => {
                    const next = new Set(left);
                    if (taken) next.delete(part);
                    else next.add(part);
                    setLeft(next);
                  }}
                />
                {rows.length > 0 && (
                  <SetupList title={t("studio.setup.see")} rows={rows} />
                )}
              </div>
            );
          })}
          {enter && (
            <p className="studio-notice">{t("studio.setup.warnEnter")}</p>
          )}
          {method && (
            <p className="studio-notice">{t("studio.setup.warnMethod")}</p>
          )}
          {clipboard.length > 0 && (
            <p className="studio-notice">
              {t.count("studio.snippets.warnClipboard", clipboard.length, {
                name: clipboard[0] ?? "",
              })}
            </p>
          )}
          {prompts.length > 0 && (
            <SetupList
              title={t.count("studio.setup.prompts", prompts.length)}
              rows={prompts.map(({ name = "", kind, edit, text }) => ({
                name: edit
                  ? t("studio.transcribe.refineOnline")
                  : kind
                    ? t(KIND_NAMES[kind][0])
                    : name,
                text,
              }))}
            />
          )}
          <div className="studio-form-buttons">
            <button
              type="button"
              className="studio-button"
              disabled={!chosen.size}
              onClick={() => {
                const takeBack = load(opened.changes, chosen);
                setUndo(() => takeBack);
                setOpened(undefined);
                setMessage(t("studio.setup.loaded"));
              }}
            >
              {t("studio.setup.take")}
            </button>
            <button
              type="button"
              className="studio-button secondary"
              onClick={() => setOpened(undefined)}
            >
              {t("studio.common.cancel")}
            </button>
          </div>
        </div>
      )}
      <div role="status" className="studio-setup-status">
        {message}
        {undo && (
          <button
            type="button"
            className="studio-button ghost"
            onClick={() => {
              undo();
              setUndo(undefined);
              setMessage(t("studio.setup.undone"));
            }}
          >
            <Undo2 size={14} aria-hidden="true" />
            {t("studio.setup.undo")}
          </button>
        )}
      </div>
    </section>
  );
}
