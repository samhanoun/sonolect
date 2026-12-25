import { useState } from "react";
import { CornerDownLeft, Pencil, Search, Trash2, X } from "lucide-react";
import { useT, type LocaleKeys } from "../i18n";
import { useDesktopStore } from "../store/appStore";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";

/** From this many entries on, the list can be searched. */
const SEARCH_FROM = 8;

type Entry = { id: string; first: string; second: string };

/** What can be said in a dictation, and what it does. */
const SPOKEN_COMMANDS: [phrase: LocaleKeys, effect: LocaleKeys][] = [
  ["studio.spoken.newLine", "studio.spoken.newLine.effect"],
  ["studio.spoken.newParagraph", "studio.spoken.newParagraph.effect"],
  ["studio.spoken.scratch", "studio.spoken.scratch.effect"],
];

/** The dictionary, or the snippets: a form, and the list it adds to. */
export function StudioVocabulary({ snippets = false }: { snippets?: boolean }) {
  return snippets ? <Snippets /> : <Dictionary />;
}

function Dictionary() {
  const t = useT();
  const entries = useDesktopStore((state) => state.dictionaryEntries);
  const save = useDesktopStore((state) => state.addDictionaryEntry);
  const remove = useDesktopStore((state) => state.removeDictionaryEntry);
  const [editing, setEditing] = useState<string>();
  const [word, setWord] = useState("");
  const [heard, setHeard] = useState("");
  const reset = () => {
    setEditing(undefined);
    setWord("");
    setHeard("");
  };
  return (
    <div className="studio-page">
      <Heading
        title={t("studio.dictionary.title")}
        subtitle={t("studio.dictionary.subtitle")}
      />
      <section className="studio-card">
        <form
          className="studio-form-grid"
          onSubmit={(event) => {
            event.preventDefault();
            if (!word.trim()) return;
            save(heard, word, editing);
            reset();
          }}
        >
          <label>
            {t("studio.dictionary.replacementLabel")}
            <input
              value={word}
              onChange={(event) => setWord(event.target.value)}
              placeholder={t("studio.dictionary.replacementPlaceholder")}
            />
          </label>
          <label>
            {t("studio.dictionary.spokenLabel")}
            <input
              value={heard}
              onChange={(event) => setHeard(event.target.value)}
              placeholder={t("studio.dictionary.spokenPlaceholder")}
            />
          </label>
          <FormButtons
            add={t("studio.dictionary.add")}
            ready={Boolean(word.trim())}
            editing={editing !== undefined}
            onCancel={reset}
          />
        </form>
        <p className="studio-form-hint">{t("studio.dictionary.hint")}</p>
      </section>
      <EntryList
        title={t("studio.dictionary.listTitle")}
        entries={entries.map((entry) => ({
          id: entry.id,
          first: entry.replacement,
          second:
            entry.spoken === entry.replacement
              ? ""
              : t("studio.dictionary.heardAs", { spoken: entry.spoken }),
        }))}
        onEdit={(id) => {
          const entry = entries.find((item) => item.id === id);
          if (!entry) return;
          setEditing(id);
          setWord(entry.replacement);
          setHeard(entry.spoken === entry.replacement ? "" : entry.spoken);
        }}
        onRemove={(id) => {
          remove(id);
          if (id === editing) reset();
        }}
      />
    </div>
  );
}

function Snippets() {
  const t = useT();
  const snippets = useDesktopStore((state) => state.snippets);
  const save = useDesktopStore((state) => state.addSnippet);
  const remove = useDesktopStore((state) => state.removeSnippet);
  const [editing, setEditing] = useState<string>();
  const [trigger, setTrigger] = useState("");
  const [body, setBody] = useState("");
  const ready = Boolean(trigger.trim() && body.trim());
  const reset = () => {
    setEditing(undefined);
    setTrigger("");
    setBody("");
  };
  return (
    <div className="studio-page">
      <Heading
        title={t("studio.snippets.title")}
        subtitle={t("studio.snippets.subtitle")}
      />
      <section className="studio-card">
        <form
          className="studio-form-grid studio-form-grid-text"
          onSubmit={(event) => {
            event.preventDefault();
            if (!ready) return;
            save(trigger, body, editing);
            reset();
          }}
        >
          <label>
            {t("studio.snippets.triggerLabel")}
            <input
              value={trigger}
              onChange={(event) => setTrigger(event.target.value)}
              placeholder={t("studio.snippets.triggerPlaceholder")}
            />
          </label>
          <label>
            {t("studio.snippets.bodyLabel")}
            <textarea
              rows={3}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder={t("studio.snippets.bodyPlaceholder")}
            />
          </label>
          <FormButtons
            add={t("studio.snippets.add")}
            ready={ready}
            editing={editing !== undefined}
            onCancel={reset}
          />
        </form>
        <p className="studio-form-hint">{t("studio.snippets.hint")}</p>
      </section>
      <EntryList
        title={t("studio.snippets.listTitle")}
        entries={snippets.map((snippet) => ({
          id: snippet.id,
          first: snippet.trigger,
          second: snippet.body,
        }))}
        onEdit={(id) => {
          const snippet = snippets.find((item) => item.id === id);
          if (!snippet) return;
          setEditing(id);
          setTrigger(snippet.trigger);
          setBody(snippet.body);
        }}
        onRemove={(id) => {
          remove(id);
          if (id === editing) reset();
        }}
      />
      <SpokenCommands />
    </div>
  );
}

function SpokenCommands() {
  const t = useT();
  const spokenEnter = useDictationSettings((state) => state.spokenEnter);
  return (
    <section className="studio-card studio-spoken">
      <h2>
        <CornerDownLeft size={16} aria-hidden="true" />
        {t("studio.spoken.title")}
      </h2>
      <p>{t("studio.spoken.subtitle")}</p>
      <dl>
        {SPOKEN_COMMANDS.map(([phrase, effect]) => (
          <div key={phrase}>
            <dt>{t(phrase)}</dt>
            <dd>{t(effect)}</dd>
          </div>
        ))}
      </dl>
      <label className="studio-spoken-enter">
        <input
          type="checkbox"
          checked={spokenEnter}
          onChange={(event) =>
            changeDictationSettings({ spokenEnter: event.target.checked })
          }
        />
        <span>
          <strong>{t("studio.spoken.pressEnter")}</strong>
          <small>{t("studio.spoken.pressEnter.effect")}</small>
        </span>
      </label>
    </section>
  );
}

function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  const t = useT();
  return (
    <div className="studio-page-heading">
      <div>
        <p className="studio-eyebrow">{t("studio.vocab.eyebrow")}</p>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
    </div>
  );
}

function FormButtons({
  add,
  ready,
  editing,
  onCancel,
}: {
  add: string;
  ready: boolean;
  editing: boolean;
  onCancel: () => void;
}) {
  const t = useT();
  return (
    <div className="studio-form-buttons">
      <button type="submit" className="studio-button" disabled={!ready}>
        {editing ? t("studio.vocab.save") : add}
      </button>
      {editing ? (
        <button
          type="button"
          className="studio-icon-button"
          aria-label={t("studio.vocab.cancelEdit")}
          onClick={onCancel}
        >
          <X size={15} />
        </button>
      ) : null}
    </div>
  );
}

function EntryList({
  title,
  entries,
  onEdit,
  onRemove,
}: {
  title: string;
  entries: Entry[];
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const wanted = query.trim().toLocaleLowerCase();
  const shown = wanted
    ? entries.filter((entry) =>
        `${entry.first}\n${entry.second}`.toLocaleLowerCase().includes(wanted),
      )
    : entries;
  return (
    <>
      <div className="studio-section-heading">
        <h2>{title}</h2>
        <span className="studio-muted">
          {t.count("studio.vocab.count", entries.length)}
        </span>
      </div>
      {entries.length ? (
        <section className="studio-card">
          {entries.length >= SEARCH_FROM ? (
            <label className="studio-vocabulary-search">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={t("studio.vocab.search")}
                placeholder={t("studio.vocab.search")}
              />
            </label>
          ) : null}
          {/* The newest first: it is the one just added. */}
          {[...shown].reverse().map((entry) => (
            <div className="studio-vocabulary-row" key={entry.id}>
              <strong>{entry.first}</strong>
              <p>{entry.second}</p>
              <button
                className="studio-icon-button"
                aria-label={t("studio.vocab.editLabel", { name: entry.first })}
                onClick={() => onEdit(entry.id)}
              >
                <Pencil size={14} />
              </button>
              <button
                className="studio-icon-button"
                aria-label={t("studio.vocab.deleteLabel", {
                  name: entry.first,
                })}
                onClick={() => onRemove(entry.id)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {shown.length ? null : (
            <p className="studio-muted">{t("studio.vocab.noMatch")}</p>
          )}
        </section>
      ) : (
        <div className="studio-empty compact">
          <p>{t("studio.vocab.empty")}</p>
        </div>
      )}
    </>
  );
}
