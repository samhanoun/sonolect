import { useEffect, useRef, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { useT } from "../i18n";
import {
  LONGEST_TEMPLATE_NAME,
  LONGEST_WISH,
  MOST_HEADINGS,
  MOST_TEMPLATES,
  SECTION_NAMES,
  SUMMARY_SECTIONS,
  headingsAsText,
  headingsFrom,
  ownSummaryTemplate,
} from "../summaries";

type Draft = { id?: string; name: string; headings: string; wish: string };

/** Kinds of summaries that the user makes: with which headings, and what for. */
export function StudioSummaryTemplates() {
  const t = useT();
  const { summaryTemplates: all } = useDictationSettings();
  const [draft, setDraft] = useState<Draft>();
  const [message, setMessage] = useState("");
  const add = useRef<HTMLButtonElement>(null);
  const name = useRef<HTMLInputElement>(null);
  const editing = draft !== undefined;
  const editedId = draft?.id;
  useEffect(() => {
    if (editing) name.current?.focus();
  }, [editing, editedId]);

  const close = () => {
    setDraft(undefined);
    // Once the button is there again.
    requestAnimationFrame(() => add.current?.focus());
  };
  const made =
    draft &&
    ownSummaryTemplate({
      ...draft,
      headings: headingsFrom(draft.headings, t),
    });
  const save = () => {
    if (!made) return;
    changeDictationSettings({
      summaryTemplates: all.some(({ id }) => id === made.id)
        ? all.map((one) => (one.id === made.id ? made : one))
        : [...all, made],
    });
    setMessage(t("studio.transforms.own.saved", { name: made.name }));
    close();
  };
  const has = draft
    ? headingsFrom(draft.headings, t).filter((one) => typeof one === "string")
    : [];

  return (
    <section className="studio-card" aria-labelledby="summary-templates">
      <h3 id="summary-templates">{t("studio.summary.templates")}</h3>
      <p className="studio-muted">{t("studio.summary.templates.hint")}</p>
      {all.length > 0 && (
        <ul className="studio-textai-rows">
          {all.map((own) => (
            <li key={own.id}>
              <span className="studio-textai-name">
                <strong>{own.name}</strong>
                <small>
                  {headingsAsText(own.headings, t).replaceAll("\n", " · ")}
                </small>
              </span>
              <button
                type="button"
                className="studio-button ghost"
                aria-label={t("studio.transforms.own.edit", { name: own.name })}
                title={t("studio.transforms.own.edit", { name: own.name })}
                onClick={() => {
                  setMessage("");
                  setDraft({
                    ...own,
                    headings: headingsAsText(own.headings, t),
                  });
                }}
              >
                <Pencil size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="studio-button ghost"
                aria-label={t("studio.transforms.own.delete", {
                  name: own.name,
                })}
                title={t("studio.transforms.own.delete", { name: own.name })}
                onClick={() => {
                  changeDictationSettings({
                    summaryTemplates: all.filter(({ id }) => id !== own.id),
                  });
                  setMessage(
                    t("studio.transforms.own.deleted", { name: own.name }),
                  );
                  close();
                }}
              >
                <Trash2 size={15} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {draft ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
        >
          <label>
            {t("studio.transforms.own.name")}
            <input
              ref={name}
              value={draft.name}
              maxLength={LONGEST_TEMPLATE_NAME}
              onChange={(event) =>
                setDraft({ ...draft, name: event.target.value })
              }
            />
          </label>
          <label>
            {t("studio.summary.templates.headings")}
            <textarea
              rows={4}
              value={draft.headings}
              placeholder={t("studio.summary.templates.headings.example")}
              onChange={(event) =>
                setDraft({ ...draft, headings: event.target.value })
              }
            />
          </label>
          <div
            className="studio-summary-ready"
            role="group"
            aria-label={t("studio.summary.templates.ready")}
          >
            {SUMMARY_SECTIONS.filter((section) => !has.includes(section)).map(
              (section) => (
                <button
                  key={section}
                  type="button"
                  className="studio-link"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      headings: [
                        draft.headings.trimEnd(),
                        t(SECTION_NAMES[section]),
                      ]
                        .filter(Boolean)
                        .join("\n"),
                    })
                  }
                >
                  <Plus size={13} aria-hidden="true" />
                  {t(SECTION_NAMES[section])}
                </button>
              ),
            )}
          </div>
          <p className="studio-muted">
            {t("studio.summary.templates.headings.hint", {
              most: MOST_HEADINGS,
            })}
          </p>
          <label>
            {t("studio.summary.templates.wish")}
            <textarea
              rows={3}
              value={draft.wish}
              maxLength={LONGEST_WISH}
              placeholder={t("studio.summary.templates.wish.example")}
              onChange={(event) =>
                setDraft({ ...draft, wish: event.target.value })
              }
            />
          </label>
          <div className="studio-textai-actions">
            <button type="submit" className="studio-button" disabled={!made}>
              {t("studio.transforms.own.save")}
            </button>
            <button
              type="button"
              className="studio-button ghost"
              onClick={close}
            >
              {t("studio.common.cancel")}
            </button>
          </div>
        </form>
      ) : (
        <div className="studio-textai-actions">
          <button
            ref={add}
            type="button"
            className="studio-button secondary"
            disabled={all.length >= MOST_TEMPLATES}
            onClick={() => {
              setMessage("");
              setDraft({ name: "", headings: "", wish: "" });
            }}
          >
            <Plus size={15} aria-hidden="true" />
            {t("studio.summary.templates.add")}
          </button>
          <span role="status">{message}</span>
        </div>
      )}
    </section>
  );
}
