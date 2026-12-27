import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, RotateCcw, Trash2 } from "lucide-react";
import { useT, type LocaleKeys } from "../i18n";
import { timeSpan } from "../lib/format";
import { useLibraryWork } from "../libraryWork";
import { localizeNativeMessage } from "../nativeMessages";
import { useNotesChanged } from "../notesChanged";
import { formatSize } from "../captureStorage";
import { nativeProviderCall } from "../providerSettings";
import { useScratchpad } from "../scratchpad";
import { getSyncController } from "../sync/useSync";
import {
  TRASH_DAYS,
  daysLeft,
  deleteFromTrash,
  emptyTrash,
  listTrash,
  restoreFromTrash,
  type InTrash,
} from "../trash";
import "../styles/trash.css";

const KIND_NAMES: Record<NonNullable<InTrash["kind"]>, LocaleKeys> = {
  dictation: "studio.library.kindDictation",
  recording: "studio.library.kindRecording",
  call: "studio.library.kindCall",
  file: "studio.library.kindFile",
  note: "studio.trash.note",
};

/** How many are drawn at first, and again with "Show more". */
const ROWS = 50;

/** What was deleted: to bring it back, or to delete it for good. */
export function StudioTrash({
  refresh,
  onClose,
}: {
  /** Reads the library again. */
  refresh: () => Promise<void>;
  onClose: () => void;
}) {
  const t = useT();
  const [items, setItems] = useState<InTrash[]>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState(ROWS);
  const back = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  /** The place of the line that gets the focus. */
  const next = useRef<number>(undefined);
  // What the library deletes is on its way here for a moment, and a delete on
  // another device comes as soon as it arrives.
  const hidden = useLibraryWork((state) => state.hidden);
  const changed = useNotesChanged((state) => state.version);
  const load = useCallback(async () => {
    try {
      setItems(await listTrash(nativeProviderCall));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
      setItems((before) => before ?? []);
    }
  }, []);
  useEffect(() => void load(), [load, hidden, changed]);
  useEffect(() => back.current?.focus(), []);
  const sync = getSyncController()?.getView();
  const synced = sync?.available === true && sync.phase !== "off";

  /** Works on some of them, then says what came of it. */
  const work = async (
    chosen: readonly InTrash[],
    action: () => Promise<string[] | void>,
    done: string,
  ) => {
    const index = items?.findIndex(({ id }) => id === chosen[0]?.id) ?? 0;
    setBusy(true);
    try {
      const failed = (await action()) ?? [];
      setMessage(failed.length ? t("studio.trash.failed") : done);
    } catch (error) {
      setMessage(
        localizeNativeMessage(
          error instanceof Error ? error.message : String(error),
          t,
        ),
      );
    } finally {
      await Promise.all([
        load(),
        refresh(),
        ...(chosen.some(({ kind }) => kind === "note")
          ? [useScratchpad.getState().load()]
          : []),
      ]);
      next.current = index;
      setBusy(false);
    }
  };
  // The button that was pressed is gone with its line: the next one has the
  // focus as soon as it can be pressed.
  useEffect(() => {
    if (busy || next.current === undefined) return;
    const lines = list.current?.querySelectorAll("li") ?? [];
    const line = lines[Math.min(next.current, lines.length - 1)];
    next.current = undefined;
    (line?.querySelector("button") ?? back.current)?.focus();
  }, [busy]);
  const nameOf = (item: InTrash) =>
    item.title ||
    item.text.trim().split("\n")[0] ||
    t("studio.library.noTranscript");
  const restore = (item: InTrash) =>
    work(
      [item],
      () => restoreFromTrash(nativeProviderCall, [item]),
      t(item.kind === "note" ? "studio.trash.noteBack" : "studio.trash.back"),
    );
  const remove = (item: InTrash) => {
    if (window.confirm(t("studio.trash.confirmDelete")))
      void work(
        [item],
        () => deleteFromTrash(nativeProviderCall, [item]),
        t("studio.trash.gone"),
      );
  };
  const empty = () => {
    if (
      items &&
      window.confirm(t.count("studio.trash.confirmEmpty", items.length))
    )
      void work(
        items,
        () => emptyTrash(nativeProviderCall),
        t("studio.trash.emptied"),
      );
  };

  return (
    <>
      <div className="studio-page-heading">
        <div>
          <button
            ref={back}
            type="button"
            className="studio-link studio-trash-back"
            onClick={onClose}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {t("studio.trash.toLibrary")}
          </button>
          <h1>{t("studio.trash.title")}</h1>
          <p>
            {t.count("studio.trash.subtitle", TRASH_DAYS)}
            {synced && ` ${t("studio.trash.synced")}`}
          </p>
        </div>
        {Boolean(items?.length) && (
          <button
            type="button"
            className="studio-button secondary"
            // Not before everything is here that the question counts.
            disabled={busy || hidden.size > 0}
            onClick={empty}
          >
            <Trash2 size={15} aria-hidden="true" />
            {t("studio.trash.empty")}
          </button>
        )}
      </div>
      <p
        className={message ? "studio-notice" : "studio-library-spoken"}
        role="status"
      >
        {message}
      </p>
      {items && !items.length && (
        <div className="studio-empty">
          <Trash2 size={38} aria-hidden="true" />
          <h3>{t("studio.trash.nothing")}</h3>
          <p>{t("studio.trash.nothingHint")}</p>
        </div>
      )}
      {Boolean(items?.length) && (
        <ul
          ref={list}
          className="studio-trash-list"
          aria-label={t("studio.trash.title")}
        >
          {items!.slice(0, rows).map((item) => (
            <li key={`${item.kind === "note" ? "note" : ""}${item.id}`}>
              <div>
                <strong dir="auto">{nameOf(item)}</strong>
                <small>
                  {[
                    t(KIND_NAMES[item.kind ?? "recording"]),
                    new Date(item.createdAtMs).toLocaleDateString(t.locale, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    }),
                    item.durationMs > 0 && timeSpan(item.durationMs, t.locale),
                    item.hasAudio && formatSize(item.bytes, t.locale),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
              <span>{t.count("studio.trash.left", daysLeft(item))}</span>
              <button
                type="button"
                className="studio-button secondary"
                disabled={busy}
                aria-label={t("studio.trash.restoreOne", {
                  name: nameOf(item).slice(0, 60),
                })}
                onClick={() => void restore(item)}
              >
                <RotateCcw size={14} aria-hidden="true" />
                {t("studio.trash.restore")}
              </button>
              <button
                type="button"
                className="studio-button ghost"
                disabled={busy}
                aria-label={t("studio.trash.deleteOne", {
                  name: nameOf(item).slice(0, 60),
                })}
                onClick={() => remove(item)}
              >
                {t("studio.trash.delete")}
              </button>
            </li>
          ))}
        </ul>
      )}
      {(items?.length ?? 0) > rows && (
        <button
          type="button"
          className="studio-button secondary"
          onClick={() => setRows((count) => count + ROWS)}
        >
          {t("studio.library.showMore")}
        </button>
      )}
    </>
  );
}
