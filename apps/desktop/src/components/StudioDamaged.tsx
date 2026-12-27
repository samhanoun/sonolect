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
export function StudioDamaged({ kind }: { kind: DamagedKind }) {
  const t = useT();
  const id = useId();
  const copies = useDamagedLists((state) => state[kind]);
  const [bringBack, setBringBack] = useState<() => void>();
  const { title, part, file } = TEXTS[kind];
  if (!copies.length)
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
  return (
    <section className="studio-card studio-damaged" aria-labelledby={id}>
      <h3 id={id}>
        <TriangleAlert size={17} aria-hidden="true" />
        {t(inPart ? part : title)}
      </h3>
      <p className="studio-muted">
        {t(
          inPart
            ? "studio.damaged.part.hint"
            : kind === "settings"
              ? "studio.damaged.settings.hint"
              : "studio.damaged.hint",
        )}{" "}
        {t("studio.damaged.kept")}
      </p>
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
