import { useRef } from "react";
import { FolderInput, Square } from "lucide-react";
import { isTauriRuntime } from "../desktopNative";
import { useT, type LocaleKeys } from "../i18n";
import { useImportDialog } from "../importAsked";
import { localizeNativeMessage } from "../nativeMessages";
import { useNotesFolder, type LeftOut } from "../notesFolder";
import "../styles/words.css";

/** How many of those left out are listed. */
const LISTED = 50;

const REASONS: Record<LeftOut["why"], LocaleKeys> = {
  link: "studio.notes.folder.why.link",
  hidden: "studio.notes.folder.why.hidden",
  tooLong: "studio.notes.folder.why.long",
  unreadable: "studio.transcripts.problem.unreadable",
  tooMany: "studio.notes.folder.why.many",
  empty: "studio.transcripts.problem.empty",
  failed: "studio.notes.folder.why.failed",
};

/** Asks for a folder of Markdown files. Only the app can read one. */
export function NotesFolderButton() {
  const t = useT();
  const button = useRef<HTMLButtonElement>(null);
  const busy = useNotesFolder(({ step }) =>
    ["looking", "adding", "undoing"].includes(step),
  );
  useImportDialog("notes", button);
  if (!isTauriRuntime()) return null;
  return (
    <button
      ref={button}
      type="button"
      className="studio-button secondary"
      title={t("studio.notes.folder.effect")}
      disabled={busy}
      onClick={() => void useNotesFolder.choose()}
    >
      <FolderInput size={15} aria-hidden="true" />
      {t("studio.notes.folder")}
    </button>
  );
}

/** What is in the folder, how far the copy is, and what became of it. */
export function NotesFolderCard() {
  const t = useT();
  const now = useNotesFolder();
  if (now.step === "none" || now.step === "undoing") return null;
  const stop = (
    <button
      type="button"
      className="studio-button secondary"
      onClick={useNotesFolder.stop}
    >
      <Square size={14} aria-hidden="true" />
      {t("studio.notes.stop")}
    </button>
  );
  const close = (
    <button
      type="button"
      className="studio-button secondary"
      onClick={useNotesFolder.close}
    >
      {t("studio.quickNav.close")}
    </button>
  );
  return (
    <section
      className="studio-card words-folder"
      aria-label={t("studio.notes.folder.card")}
    >
      {now.step === "looking" && (
        <>
          <p role="status">{t("studio.notes.folder.looking")}</p>
          <div className="studio-form-buttons">{stop}</div>
        </>
      )}
      {now.step === "failed" && (
        <>
          <p role="alert">{localizeNativeMessage(now.message, t)}</p>
          <div className="studio-form-buttons">{close}</div>
        </>
      )}
      {now.step === "adding" && (
        <>
          <h3>{t("studio.notes.folder.title", { name: now.found.name })}</h3>
          <progress
            className="studio-progress"
            aria-label={t("studio.notes.folder.card")}
            max={now.of}
            value={now.done}
          />
          <p>
            {t("studio.notes.folder.adding", {
              done: now.done,
              count: now.of,
            })}
          </p>
          <div className="studio-form-buttons">{stop}</div>
        </>
      )}
      {now.step === "found" && (
        <>
          <h3>{t("studio.notes.folder.title", { name: now.found.name })}</h3>
          <p role="status">
            {[
              t.count("studio.notes.folder.found", now.found.files.length),
              now.there && t.count("studio.notes.folder.there", now.there),
              now.found.others &&
                t.count("studio.notes.folder.others", now.found.others),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <LeftOutList {...now.found} />
          <p className="studio-muted">
            {t(
              !now.found.files.length
                ? "studio.notes.folder.none"
                : now.there === now.found.files.length
                  ? "studio.notes.folder.all"
                  : "studio.notes.folder.hint",
            )}
          </p>
          <div className="studio-form-buttons">
            {now.found.files.length > now.there ? (
              <>
                <button
                  type="button"
                  className="studio-button"
                  onClick={() => void useNotesFolder.add()}
                >
                  {t.count(
                    "studio.notes.folder.add",
                    now.found.files.length - now.there,
                  )}
                </button>
                <button
                  type="button"
                  className="studio-button secondary"
                  onClick={useNotesFolder.close}
                >
                  {t("studio.common.cancel")}
                </button>
              </>
            ) : (
              close
            )}
          </div>
        </>
      )}
      {now.step === "over" && (
        <>
          <p role="status">
            {[
              t.count("studio.notes.folder.added", now.added.length),
              now.there && t.count("studio.notes.folder.there", now.there),
              now.left && t.count("studio.notes.folder.left", now.left),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <LeftOutList {...now} />
          <div className="studio-form-buttons">
            {now.added.length > 0 && (
              <button
                type="button"
                className="studio-button secondary"
                onClick={() => void useNotesFolder.undo()}
              >
                {t("studio.common.undo")}
              </button>
            )}
            {close}
          </div>
        </>
      )}
    </section>
  );
}

function LeftOutList({
  leftOut,
  leftOutCount,
}: {
  leftOut: readonly LeftOut[];
  leftOutCount: number;
}) {
  const t = useT();
  if (!leftOutCount) return null;
  const listed = leftOut.slice(0, LISTED);
  return (
    <details className="words-left-out">
      <summary>{t.count("studio.notes.folder.leftOut", leftOutCount)}</summary>
      <ul className="words-problems">
        {listed.map(({ path, why }) => (
          <li key={path}>
            <strong>{path}</strong> {t(REASONS[why])}
          </li>
        ))}
        {leftOutCount > listed.length && (
          <li>
            {t("studio.notes.folder.more", {
              count: leftOutCount - listed.length,
            })}
          </li>
        )}
      </ul>
    </details>
  );
}
