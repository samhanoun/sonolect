import { useId, useState } from "react";
import { Download, TriangleAlert, Undo2, Upload } from "lucide-react";
import {
  damagedAsFile,
  dismissDamaged,
  onlyInPart,
  useDamagedLists,
  type DamagedKind,
} from "../damagedLists";
import { useT, type LocaleKeys } from "../i18n";
import { askForImport } from "../importAsked";
import { saveTextFile } from "../saveTextFile";
import { SETTINGS_KEYS } from "../persistence";
import { askForSetting } from "../settingsPage";
import { useDesktopStore } from "../store/appStore";
import "../styles/damaged.css";

const TEXTS: Record<
  DamagedKind,
  { title: LocaleKeys; part?: LocaleKeys; file: string }
> = {
  words: {
    title: "studio.damaged.words",
    part: "studio.damaged.words.part",
    file: "dictionary",
  },
  snippets: {
    title: "studio.damaged.snippets",
    part: "studio.damaged.snippets.part",
    file: "snippets",
  },
  settings: { title: "studio.damaged.settings", file: "settings" },
};

/**
 * Says that what was saved cannot be read, where one looks for it, and offers
 * what helps. Nothing when all is well.
 */
export function StudioDamaged({
  kind,
  about,
}: {
  kind: DamagedKind;
  /** Only when what is saved under this key is damaged. */
  about?: string;
}) {
  const t = useT();
  const id = useId();
  const copies = useDamagedLists((state) => state[kind]);
  const [bringBack, setBringBack] = useState<() => void>();
  const { title, part, file } = TEXTS[kind];
  const isDamaged = (saved: string) => copies.some(({ key }) => key === saved);
  if (!copies.length || (about && !isDamaged(about)))
    return (
      bringBack && (
        <p role="status" className="studio-notice studio-undoable">
          {t("studio.damaged.dismissed")}
          <button
            type="button"
            className="studio-button secondary"
            onClick={() => {
              bringBack();
              setBringBack(undefined);
            }}
          >
            <Undo2 size={14} aria-hidden="true" />
            {t("studio.common.undo")}
          </button>
        </p>
      )
    );
  const inPart = part !== undefined && onlyInPart(copies);
  const shortcuts = isDamaged(SETTINGS_KEYS.shortcuts);
  const onlyShortcuts = shortcuts && !isDamaged(SETTINGS_KEYS.dictation);
  const hints: LocaleKeys[] = [
    ...(inPart
      ? ["studio.damaged.part.hint" as const]
      : kind !== "settings"
        ? ["studio.damaged.hint" as const]
        : onlyShortcuts
          ? []
          : ["studio.damaged.settings.hint" as const]),
    ...(shortcuts ? ["studio.damaged.shortcuts.hint" as const] : []),
    copies.some(({ noRoom }) => noRoom)
      ? "studio.damaged.noRoom"
      : "studio.damaged.kept",
  ];
  return (
    <section className="studio-card studio-damaged" aria-labelledby={id}>
      <h3 id={id}>
        <TriangleAlert size={17} aria-hidden="true" />
        {t(inPart ? part : onlyShortcuts ? "studio.damaged.shortcuts" : title)}
      </h3>
      <p className="studio-muted">{hints.map((hint) => t(hint)).join(" ")}</p>
      <div className="studio-form-buttons">
        <button
          type="button"
          className="studio-button secondary"
          onClick={() =>
            saveTextFile(
              `sonolect-${file}-damaged.json`,
              damagedAsFile(copies),
              "application/json",
            )
          }
        >
          <Download size={14} aria-hidden="true" />
          {t("studio.damaged.save")}
        </button>
        <button
          type="button"
          className="studio-button secondary"
          onClick={() => {
            if (kind !== "settings") return askForImport(kind);
            askForSetting("setup.load");
            useDesktopStore.getState().setActiveView("settings");
          }}
        >
          <Upload size={14} aria-hidden="true" />
          {t("studio.damaged.backup")}
        </button>
        <button
          type="button"
          className="studio-button ghost"
          onClick={() => {
            const undo = dismissDamaged(kind);
            setBringBack(() => undo);
          }}
        >
          {t("studio.dock.dismiss")}
        </button>
      </div>
    </section>
  );
}
