import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useT, type Translator } from "../../i18n";
import { countWords } from "../../insights";
import { localizeNativeMessage } from "../../nativeMessages";
import {
  noteTitle,
  useScratchpad,
  type Note,
  type NoteVersion,
} from "../../scratchpad";

export const versionDate = (atMs: number, t: Translator) =>
  new Date(atMs).toLocaleString(t.locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/** What a note was before. Any of it can be put back. */
export function NoteVersions({
  note,
  keeps,
  onBack,
  onClose,
}: {
  note: Note;
  /** False when nothing of what is dictated stays on this computer. */
  keeps: boolean;
  onBack: (version: NoteVersion) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [found, setFound] = useState<readonly NoteVersion[]>();
  const [problem, setProblem] = useState("");
  const [chosen, setChosen] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const { id } = note;
  useEffect(() => {
    panel.current?.focus();
    let away = false;
    useScratchpad
      .getState()
      .versions(id)
      .then(
        (versions) => {
          if (away) return;
          setFound(versions);
          setChosen(0);
        },
        (error: unknown) => {
          if (!away) setProblem(localizeNativeMessage(String(error), t));
        },
      );
    return () => {
      away = true;
    };
    // Once: the sentences of a problem stay in the language they came in.
  }, [id]);
  const shown = found?.[chosen];
  return (
    <div
      ref={panel}
      tabIndex={-1}
      className="studio-note-versions"
      role="group"
      aria-label={t("studio.notes.versions")}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      {problem && <p role="status">{problem}</p>}
      {found && !found.length && (
        <p role="status">
          {t(
            keeps ? "studio.notes.versions.none" : "studio.notes.versions.off",
          )}
        </p>
      )}
      {found && found.length > 0 && (
        <>
          <ul>
            {found.map(({ atMs, text }, index) => (
              <li key={index}>
                <button
                  type="button"
                  aria-pressed={index === chosen}
                  onClick={() => setChosen(index)}
                >
                  <strong>{versionDate(atMs, t)}</strong>
                  <small dir="auto">
                    {noteTitle(text) || t("studio.notes.untitled")}
                  </small>
                </button>
              </li>
            ))}
          </ul>
          {shown && (
            <div
              className="studio-note-version"
              role="region"
              tabIndex={0}
              dir="auto"
              aria-label={t("studio.notes.versions.text", {
                date: versionDate(shown.atMs, t),
              })}
            >
              {shown.text}
            </div>
          )}
        </>
      )}
      <div className="studio-note-versions-bar">
        {shown && (
          <button
            type="button"
            className="studio-button secondary"
            onClick={() => onBack(shown)}
          >
            <RotateCcw size={14} aria-hidden="true" />
            {t("studio.notes.versions.back")}
          </button>
        )}
        <button type="button" className="studio-button ghost" onClick={onClose}>
          {t("studio.notes.versions.close")}
        </button>
        {shown && (
          <span>{t.count("studio.notes.words", countWords(shown.text))}</span>
        )}
      </div>
    </div>
  );
}
