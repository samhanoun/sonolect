import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, Pencil, Plus, Tag, Trash2, X } from "lucide-react";
import { changeTags, renameTag, type SavedCapture } from "../captureStorage";
import { isTauriRuntime } from "../desktopNative";
import { getT, useT } from "../i18n";
import { sayInLibrary } from "../libraryWork";
import { localizeNativeMessage } from "../nativeMessages";
import { nativeProviderCall } from "../providerSettings";
import { useScratchpad } from "../scratchpad";
import {
  LONGEST_TAG,
  MOST_TAGS,
  sameTag,
  suggestTags,
  tagCounts,
  tagsOf,
  tidyTag,
  type TagCount,
} from "../tags";
import "../styles/tags.css";

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** Every tag there is, on recordings and on notes. */
export function useAllTags(captures: readonly SavedCapture[]): TagCount[] {
  const notes = useScratchpad((state) => state.notes);
  const loaded = useScratchpad((state) => state.loaded);
  useEffect(() => {
    if (!loaded && isTauriRuntime()) void useScratchpad.getState().load();
  }, [loaded]);
  return useMemo(() => tagCounts(captures, notes), [captures, notes]);
}

/** The tags of a recording. A click shows everything that has the same one. */
export function TagPills({
  tags,
  onChoose,
}: {
  tags: readonly string[];
  onChoose: (tag: string) => void;
}) {
  const t = useT();
  if (!tags.length) return null;
  return (
    <ul className="studio-tag-pills" aria-label={t("studio.tags.title")}>
      {tags.map((tag) => (
        <li key={tag}>
          <button
            type="button"
            title={t("studio.tags.show", { tag })}
            onClick={() => onChoose(tag)}
          >
            <span aria-hidden="true">#</span>
            <span dir="auto">{tag}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Where tags are written. Enter adds what is typed, a click what is offered.
 * `have` are those that are there already.
 */
export function TagField({
  have,
  all,
  onAdd,
  onRemove,
  onClose,
  focus = true,
}: {
  have: readonly string[];
  all: readonly TagCount[];
  onAdd: (tag: string) => void;
  onRemove: (tag: string) => void;
  onClose?: () => void;
  focus?: boolean;
}) {
  const t = useT();
  const [typed, setTyped] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const inputId = useId();
  useEffect(() => {
    if (focus) input.current?.focus();
  }, [focus]);
  const full = have.length >= MOST_TAGS;
  const offered = full ? [] : suggestTags(all, typed, have);
  const add = (text: string) => {
    const tag = tidyTag(text);
    if (tag && !have.some((one) => sameTag(one, tag)))
      // As it is written elsewhere: "work" joins "Work".
      onAdd(all.find((one) => sameTag(one.tag, tag))?.tag ?? tag);
    setTyped("");
    input.current?.focus();
  };
  return (
    <div
      className="studio-tag-field"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !onClose) return;
        event.stopPropagation();
        onClose();
      }}
    >
      {have.length > 0 && (
        <ul className="studio-tag-pills">
          {have.map((tag) => (
            <li key={tag}>
              <button
                type="button"
                className="removable"
                aria-label={t("studio.tags.remove", { tag })}
                title={t("studio.tags.remove", { tag })}
                onClick={() => {
                  onRemove(tag);
                  input.current?.focus();
                }}
              >
                <span dir="auto">{tag}</span>
                <X size={12} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          add(typed);
        }}
      >
        <label htmlFor={inputId}>{t("studio.tags.new")}</label>
        <input
          id={inputId}
          ref={input}
          value={typed}
          dir="auto"
          maxLength={LONGEST_TAG + 1}
          disabled={full}
          placeholder={t(full ? "studio.tags.full" : "studio.tags.type")}
          onChange={(event) => setTyped(event.target.value)}
        />
        <button
          className="studio-button secondary"
          disabled={!tidyTag(typed) || full}
        >
          <Plus size={14} aria-hidden="true" />
          {t("studio.tags.add")}
        </button>
        {onClose && (
          <button
            type="button"
            className="studio-button ghost"
            onClick={onClose}
          >
            {t("studio.tags.done")}
          </button>
        )}
      </form>
      {offered.length > 0 && (
        <ul
          className="studio-tag-pills offered"
          aria-label={t("studio.tags.suggested")}
        >
          {offered.map((tag) => (
            <li key={tag}>
              <button type="button" onClick={() => add(tag)}>
                <Plus size={12} aria-hidden="true" />
                <span dir="auto">{tag}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Gives recordings a tag, or takes one from them. */
export async function tagRecordings(
  captures: readonly SavedCapture[],
  { add, remove }: { add?: string; remove?: string },
  refresh: () => Promise<void>,
) {
  const t = getT();
  // What was said about the last tag is not about this one.
  sayInLibrary("");
  try {
    const failed = await changeTags(nativeProviderCall, {
      recordings: captures.map(({ id }) => id),
      add: add ? [add] : [],
      remove: remove ? [remove] : [],
    });
    const full = captures.filter(
      (one) => failed.includes(one.id) && tagsOf(one).length >= MOST_TAGS,
    ).length;
    if (add && full && full === failed.length)
      sayInLibrary(
        t.count("studio.tags.notFit", full, { tag: add, most: MOST_TAGS }),
      );
    else if (failed.length) sayInLibrary(t("studio.tags.notChanged"));
  } catch (error) {
    sayInLibrary(localizeNativeMessage(messageOf(error), getT()));
  }
  await refresh();
}

/** Renames and removes tags wherever they are. */
export function ManageTags({
  all,
  refresh,
  onChanged,
  onClose,
}: {
  all: readonly TagCount[];
  refresh: () => Promise<void>;
  /** A tag has another name now, or none. */
  onChanged: (tag: string, to?: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [editing, setEditing] = useState<string>();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => panel.current?.focus(), []);
  /** What had the focus is gone then. */
  const stopEditing = () => {
    setEditing(undefined);
    panel.current?.focus();
  };
  const change = async (tag: string, to?: string) => {
    setBusy(true);
    try {
      // A note that is not saved yet would bring the old name back.
      await useScratchpad.getState().flush();
      const count = await renameTag(nativeProviderCall, tag, to);
      onChanged(tag, to);
      sayInLibrary(
        to
          ? t.count("studio.tags.renamed", count, { tag: to })
          : t.count("studio.tags.removedAll", count, { tag }),
      );
      stopEditing();
    } catch (error) {
      sayInLibrary(localizeNativeMessage(messageOf(error), t));
    } finally {
      await Promise.all([refresh(), useScratchpad.getState().load()]);
      setBusy(false);
    }
  };
  const into = all.find(
    (one) =>
      editing !== undefined &&
      !sameTag(one.tag, editing) &&
      sameTag(one.tag, tidyTag(name)),
  );
  return (
    <div
      ref={panel}
      tabIndex={-1}
      className="studio-library-panel studio-tag-manage"
      role="group"
      aria-label={t("studio.tags.manage")}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        if (editing === undefined) onClose();
        else stopEditing();
      }}
    >
      <div className="studio-tag-manage-head">
        <h2>{t("studio.tags.manage")}</h2>
        <button type="button" className="studio-button ghost" onClick={onClose}>
          {t("studio.tags.done")}
        </button>
      </div>
      <p className="studio-library-panel-note">{t("studio.tags.manageHint")}</p>
      <ul>
        {all.map(({ tag, count }) => (
          <li key={tag}>
            {editing === tag ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  const to = tidyTag(name);
                  if (to && to !== tag) void change(tag, into?.tag ?? to);
                  else stopEditing();
                }}
              >
                <input
                  autoFocus
                  value={name}
                  dir="auto"
                  maxLength={LONGEST_TAG + 1}
                  aria-label={t("studio.tags.newName", { tag })}
                  onFocus={(event) => event.target.select()}
                  onChange={(event) => setName(event.target.value)}
                />
                <button
                  className="studio-link"
                  disabled={busy || !tidyTag(name)}
                >
                  <Check size={14} aria-hidden="true" />
                  {t(into ? "studio.tags.join" : "studio.tags.save")}
                </button>
                <button
                  type="button"
                  className="studio-link muted"
                  onClick={stopEditing}
                >
                  {t("studio.common.cancel")}
                </button>
                {into && (
                  <small role="status">
                    {t("studio.tags.joinHint", { tag: into.tag })}
                  </small>
                )}
              </form>
            ) : (
              <>
                <Tag size={13} aria-hidden="true" />
                <span dir="auto">{tag}</span>
                <small>{t.count("studio.tags.count", count)}</small>
                <button
                  type="button"
                  className="studio-link"
                  disabled={busy}
                  aria-label={t("studio.tags.renameOne", { tag })}
                  onClick={() => {
                    setName(tag);
                    setEditing(tag);
                  }}
                >
                  <Pencil size={13} aria-hidden="true" />
                  {t("studio.library.rename")}
                </button>
                <button
                  type="button"
                  className="studio-link muted"
                  disabled={busy}
                  aria-label={t("studio.tags.removeOne", { tag })}
                  onClick={() => {
                    if (
                      window.confirm(
                        t.count("studio.tags.confirmRemove", count, { tag }),
                      )
                    )
                      void change(tag);
                  }}
                >
                  <Trash2 size={13} aria-hidden="true" />
                  {t("studio.tags.removeEverywhere")}
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      {!all.length && (
        <p className="studio-library-panel-note">{t("studio.tags.none")}</p>
      )}
    </div>
  );
}
