import { useEffect, useId, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { useT } from "../i18n";
import {
  LONGEST_TAG,
  MOST_TAGS,
  sameTag,
  suggestTags,
  tidyTag,
  type TagCount,
} from "../tags";
import "../styles/tags.css";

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
