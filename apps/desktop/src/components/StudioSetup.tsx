import { useRef, useState } from "react";
import { Download, Undo2, Upload } from "lucide-react";
import {
  changeDictationSettings,
  useDictationSettings,
  type DictationSettings,
} from "../dictationSettings";
import { useT, type LocaleKeys } from "../i18n";
import { saveTextFile } from "../saveTextFile";
import {
  LARGEST_SETUP,
  SETUP_PARTS,
  changesOf,
  setupAsFile,
  setupWarnings,
  type Setup,
  type SetupChanges,
  type SetupPart,
} from "../setupFile";
import { useDesktopStore } from "../store/appStore";
import { decodeText, type Merged } from "../vocabularyFile";
import { KIND_NAMES } from "./StudioCleanup";
import { StudioOption } from "./StudioOption";
import "../styles/setup.css";

const NAMES: Record<SetupPart, LocaleKeys> = {
  words: "studio.setup.words",
  snippets: "studio.setup.snippets",
  writing: "studio.setup.writing",
  transforms: "studio.setup.transforms",
  shortcuts: "studio.setup.shortcuts",
  switches: "studio.setup.switches",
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
  };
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
  return () => undo.forEach((step) => step());
}

/** Saves words, snippets and settings as a file, and loads such a file. */
export function StudioSetup() {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [opened, setOpened] = useState<{
    name: string;
    changes: SetupChanges;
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
    const changes = await file
      .arrayBuffer()
      .then((bytes) => changesOf(decodeText(new Uint8Array(bytes)), setupNow()))
      .catch(() => "unknown" as const);
    if (changes === "unknown")
      setMessage(t("studio.setup.unknown", { name: file.name }));
    else if (changes === "newer") setMessage(t("studio.setup.newer"));
    else if (Object.keys(changes).length)
      setOpened({ name: file.name, changes });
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
    const effect = EFFECTS[part];
    return effect ? t(effect) : "";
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
  const { prompts, enter } = setupWarnings(shown);

  return (
    <section className="studio-card" aria-labelledby="setup-settings">
      <h3 id="setup-settings">{t("studio.setup.title")}</h3>
      <p className="studio-muted">{t("studio.setup.hint")}</p>
      <div className="studio-form-buttons studio-setup-buttons">
        <button
          type="button"
          className="studio-button secondary"
          onClick={() => {
            const now = new Date();
            saveTextFile(
              `sonolect-setup-${now.toISOString().slice(0, 10)}.json`,
              setupAsFile(setupNow(), now),
              "application/json",
            );
          }}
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
          {parts.map((part) => (
            <StudioOption
              key={part}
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
          ))}
          {enter && (
            <p className="studio-notice">{t("studio.setup.warnEnter")}</p>
          )}
          {prompts.length > 0 && (
            <details>
              <summary>
                {t.count("studio.setup.prompts", prompts.length)}
              </summary>
              <ul>
                {prompts.map(({ name, kind, text }, index) => (
                  <li key={index}>
                    <strong>{kind ? t(KIND_NAMES[kind][0]) : name}</strong>
                    {text}
                  </li>
                ))}
              </ul>
            </details>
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
