import { useRef, useState } from "react";
import { CornerDownLeft, X } from "lucide-react";
import { useT, type LocaleKeys } from "../i18n";
import { useDesktopStore } from "../store/appStore";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import {
  SNIPPET_VARIABLES,
  fillSnippet,
  unknownVariables,
  type SnippetVariable,
} from "../snippetVariables";
import {
  mergeSnippets,
  mergeWords,
  putBack,
  readSnippets,
  readWords,
  snippetsAsJson,
  wordsAsCsv,
  type SnippetRow,
  type WordRow,
} from "../vocabularyFile";
import type { DictionaryEntry, Snippet } from "../wisprWorkflow";
import { StudioEntryList } from "./StudioEntryList";
import { StudioOption } from "./StudioOption";
import { useVocabularyFile, type FileOf } from "./StudioVocabularyFile";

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

/**
 * Deletes and imports that can be taken back: what the list was before stays
 * until the next one.
 */
function useUndoable<Item extends { id: string }>(
  list: Item[],
  setList: (list: Item[]) => void,
  saidAs: (item: Item) => string,
) {
  const t = useT();
  const [done, setDone] = useState<{ what: string; before: Item[] }>();
  const change = (next: Item[], what: string) => {
    setDone({ what, before: list });
    setList(next);
  };
  const notice = done && (
    <p role="status" className="studio-notice studio-undoable">
      {done.what}
      <button
        type="button"
        className="studio-button secondary"
        onClick={() => {
          setList(putBack(list, done.before, saidAs));
          setDone(undefined);
        }}
      >
        {t("studio.common.undo")}
      </button>
    </p>
  );
  const remove = (ids: string[]) =>
    change(
      list.filter(({ id }) => !ids.includes(id)),
      t.count("studio.vocab.deleted", ids.length),
    );
  const imported = (next: Item[], count: number) =>
    change(next, t.count("studio.vocab.imported", count));
  return { notice, remove, imported, forget: () => setDone(undefined) };
}

const WORDS_FILE: FileOf<WordRow, DictionaryEntry> = {
  filename: "sonolect-dictionary.csv",
  mimeType: "text/csv;charset=utf-8",
  accept: ".csv,.tsv,.txt,.json",
  write: wordsAsCsv,
  read: readWords,
  merge: mergeWords,
  line: ({ spoken, replacement }) =>
    spoken === replacement ? replacement : `${spoken} → ${replacement}`,
};

const SNIPPETS_FILE: FileOf<SnippetRow, Snippet> = {
  filename: "sonolect-snippets.json",
  mimeType: "application/json;charset=utf-8",
  accept: ".json,.csv,.tsv",
  write: snippetsAsJson,
  read: readSnippets,
  merge: mergeSnippets,
  line: ({ trigger, body }) => `${trigger} → ${body}`,
};

function Dictionary() {
  const t = useT();
  const entries = useDesktopStore((state) => state.dictionaryEntries);
  const save = useDesktopStore((state) => state.addDictionaryEntry);
  const setEntries = useDesktopStore((state) => state.setDictionaryEntries);
  const { notice, remove, imported, forget } = useUndoable(
    entries,
    setEntries,
    ({ spoken }) => spoken,
  );
  const { tools, card } = useVocabularyFile(WORDS_FILE, entries, imported);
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
            // "sono lect, sonnet lect" are two ways to hear one word.
            const ways = heard.split(/[,;]/).filter((way) => way.trim());
            (ways.length ? ways : [""]).forEach((way, index) =>
              save(way, word, index ? undefined : editing),
            );
            forget();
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
      {card}
      {notice}
      <StudioEntryList
        title={t("studio.dictionary.listTitle")}
        tools={tools}
        entries={entries.map((entry) => ({
          id: entry.id,
          first: entry.replacement,
          second:
            entry.spoken === entry.replacement
              ? ""
              : t("studio.dictionary.heardAs", { spoken: entry.spoken }),
          starred: entry.starred,
        }))}
        onStar={(id) => {
          forget();
          setEntries(
            entries.map((entry) =>
              entry.id === id ? { ...entry, starred: !entry.starred } : entry,
            ),
          );
        }}
        onEdit={(id) => {
          const entry = entries.find((item) => item.id === id);
          if (!entry) return;
          setEditing(id);
          setWord(entry.replacement);
          setHeard(entry.spoken === entry.replacement ? "" : entry.spoken);
        }}
        onRemove={(ids) => {
          remove(ids);
          if (editing && ids.includes(editing)) reset();
        }}
      />
    </div>
  );
}

function Snippets() {
  const t = useT();
  const snippets = useDesktopStore((state) => state.snippets);
  const save = useDesktopStore((state) => state.addSnippet);
  const setSnippets = useDesktopStore((state) => state.setSnippets);
  const { notice, remove, imported, forget } = useUndoable(
    snippets,
    setSnippets,
    ({ trigger }) => trigger,
  );
  const { tools, card } = useVocabularyFile(SNIPPETS_FILE, snippets, imported);
  const { name, email } = useDictationSettings();
  const [editing, setEditing] = useState<string>();
  const [trigger, setTrigger] = useState("");
  const [body, setBody] = useState("");
  const text = useRef<HTMLTextAreaElement>(null);
  const ready = Boolean(trigger.trim() && body.trim());
  const reset = () => {
    setEditing(undefined);
    setTrigger("");
    setBody("");
  };
  const values = { now: new Date(), language: t.locale, name, email };
  const unknown = unknownVariables(body);
  const filled = fillSnippet(body, values);
  const insert = (variable: string) => {
    const field = text.current;
    const written = `{{${variable}}}`;
    const start = field?.selectionStart ?? body.length;
    const end = field?.selectionEnd ?? body.length;
    setBody(body.slice(0, start) + written + body.slice(end));
    field?.focus();
    requestAnimationFrame(() =>
      field?.setSelectionRange(start + written.length, start + written.length),
    );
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
            forget();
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
              ref={text}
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
        <div
          className="studio-variables"
          role="group"
          aria-label={t("studio.snippets.variables")}
        >
          <span className="studio-count">{t("studio.snippets.variables")}</span>
          {SNIPPET_VARIABLES.map((variable) => (
            <button
              key={variable}
              type="button"
              className="studio-chip"
              title={fillSnippet(`{{${variable}}}`, values)}
              onClick={() => insert(variable)}
            >
              {t(VARIABLE_NAMES[variable])}
            </button>
          ))}
        </div>
        {filled !== body && (
          <p className="studio-form-hint" role="status">
            {t("studio.snippets.preview", { text: filled })}
          </p>
        )}
        {unknown.length > 0 && (
          <p className="studio-form-hint" role="alert">
            {t("studio.snippets.unknown", { names: unknown.join(", ") })}
          </p>
        )}
        <p className="studio-form-hint">{t("studio.snippets.hint")}</p>
      </section>
      {card}
      {notice}
      <StudioEntryList
        title={t("studio.snippets.listTitle")}
        tools={tools}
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
        onRemove={(ids) => {
          remove(ids);
          if (editing && ids.includes(editing)) reset();
        }}
      />
      <section className="studio-card" aria-labelledby="snippets-about-you">
        <h3 id="snippets-about-you">{t("studio.snippets.you")}</h3>
        <p className="studio-muted">{t("studio.snippets.you.hint")}</p>
        <div className="studio-form-grid studio-form-grid-two">
          <label>
            {t("studio.snippets.you.name")}
            <input
              value={name}
              autoComplete="name"
              onChange={(event) =>
                changeDictationSettings({ name: event.target.value })
              }
            />
          </label>
          <label>
            {t("studio.snippets.you.email")}
            <input
              type="email"
              value={email}
              autoComplete="email"
              onChange={(event) =>
                changeDictationSettings({ email: event.target.value })
              }
            />
          </label>
        </div>
      </section>
      <SpokenCommands />
    </div>
  );
}

const VARIABLE_NAMES: Record<SnippetVariable, LocaleKeys> = {
  date: "studio.snippets.variable.date",
  "date:long": "studio.snippets.variable.dateLong",
  "date:iso": "studio.snippets.variable.dateIso",
  time: "studio.snippets.variable.time",
  weekday: "studio.snippets.variable.weekday",
  name: "studio.snippets.variable.name",
  first_name: "studio.snippets.variable.firstName",
  email: "studio.snippets.variable.email",
};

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
      <StudioOption
        title={t("studio.spoken.pressEnter")}
        effect={t("studio.spoken.pressEnter.effect")}
        checked={spokenEnter}
        onChange={(spokenEnter) => changeDictationSettings({ spokenEnter })}
      />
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
