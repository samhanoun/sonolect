import { useRef, useState } from "react";
import {
  BookOpen,
  ClipboardPaste,
  FileUp,
  Mic2,
  Pencil,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useT } from "../../i18n";
import { useReaderStore } from "../../reader/readerStore";
import type { BookSummary } from "../../reader/types";
import { PasteDialog } from "./PasteDialog";
import { ReaderProblems } from "./ReaderProblems";
import { VoiceDialog } from "./VoiceDialog";
import { formatName, isReading, percentText, shareRead } from "./readerFormat";
import { importFile, readBook, useReaderView } from "./pageState";

/** As `ACCEPTED_FILES` of the import, which is only loaded when needed. */
const ACCEPTED_FILES = ".pdf,.epub,.docx,.txt,.md,.markdown,.doc";
const MAX_TITLE = 300;

/** The documents of the user, and the ways to add one. */
export function ReaderLibrary() {
  const t = useT();
  const { books, importing, failed } = useReaderStore(
    useShallow((state) => ({
      books: state.books,
      importing: state.importing !== null,
      failed: state.problem !== null,
    })),
  );
  const [pasting, setPasting] = useState(false);
  const [voices, setVoices] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const addFile = (
    <button
      type="button"
      className="studio-button"
      disabled={importing}
      onClick={() => picker.current?.click()}
    >
      <FileUp size={16} /> {t("studio.reader.chooseFile")}
    </button>
  );
  const addText = (
    <button
      type="button"
      className="studio-button secondary"
      disabled={importing}
      onClick={() => setPasting(true)}
    >
      <ClipboardPaste size={16} /> {t("studio.reader.pasteText")}
    </button>
  );
  return (
    <div className="studio-page reader-library">
      <div className="studio-page-heading">
        <div>
          <p className="studio-eyebrow">{t("studio.speech.eyebrow")}</p>
          <h1>{t("studio.speech.title")}</h1>
          <p>{t("studio.speech.subtitle")}</p>
        </div>
        <button
          type="button"
          className="studio-button ghost"
          aria-haspopup="dialog"
          onClick={() => setVoices(true)}
        >
          <Mic2 size={16} /> {t("studio.reader.voices")}
        </button>
      </div>
      <input
        ref={picker}
        type="file"
        hidden
        accept={ACCEPTED_FILES}
        aria-label={t("studio.reader.chooseFile")}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // The same file can then be chosen again.
          event.target.value = "";
          if (file) void importFile(file);
        }}
      />
      {!pasting && !voices && <ReaderProblems />}
      <ImportProgress />
      {books === null && failed && (
        <button
          type="button"
          className="studio-button secondary"
          onClick={() => void useReaderStore.getState().load()}
        >
          {t("studio.reader.tryAgain")}
        </button>
      )}
      {books === null && !failed ? (
        <p className="reader-note">{t("studio.reader.libraryLoading")}</p>
      ) : books?.length ? (
        <section aria-label={t("studio.reader.documents")}>
          <div className="studio-section-heading reader-library-heading">
            <h2>{t("studio.reader.documents")}</h2>
            <div>
              {addText}
              {addFile}
            </div>
          </div>
          <ul className="reader-books">
            {books.map((book) => (
              <ReaderCard key={book.id} book={book} />
            ))}
          </ul>
        </section>
      ) : (
        <div className="studio-empty">
          <BookOpen size={30} />
          <h2>{t("studio.reader.emptyTitle")}</h2>
          <p>{t("studio.reader.emptyBody")}</p>
          <div className="reader-empty-actions">
            {addFile}
            {addText}
          </div>
        </div>
      )}
      <p className="reader-note reader-private">
        <ShieldCheck size={15} /> {t("studio.reader.localNote")}
      </p>
      {pasting && <PasteDialog onClose={() => setPasting(false)} />}
      {voices && <VoiceDialog book={null} onClose={() => setVoices(false)} />}
    </div>
  );
}

const STAGES = {
  reading: "studio.reader.import.reading",
  cleaning: "studio.reader.import.cleaning",
  saving: "studio.reader.import.saving",
} as const;

function ImportProgress() {
  const t = useT();
  const importing = useReaderStore((state) => state.importing);
  const file = useReaderView((state) => state.file);
  if (!importing) return null;
  const { stage, done, total } = importing;
  const text = t(STAGES[stage]);
  return (
    <div className="studio-card reader-import">
      <div>
        <strong dir="auto">
          {file?.name ?? t("studio.reader.pastedText")}
        </strong>
        <p role="status">{text}</p>
        <progress
          className="studio-progress"
          aria-label={text}
          max={total || undefined}
          value={total ? done : undefined}
        />
      </div>
      <button
        type="button"
        className="studio-button secondary"
        onClick={useReaderStore.getState().cancelImport}
      >
        {t("studio.reader.cancel")}
      </button>
    </div>
  );
}

function ReaderCard({ book }: { book: BookSummary }) {
  const t = useT();
  const { id, title, author, format } = book;
  const [renaming, setRenaming] = useState(false);
  const rename = useRef<HTMLButtonElement>(null);
  const { state, opening } = useReaderStore(
    useShallow(({ book, player, opening }) => ({
      state: book?.id === id ? player.state : null,
      opening: opening === id,
    })),
  );
  const { deleteBook } = useReaderStore.getState();
  const share = shareRead(book);
  const percent = percentText(share, t.locale);
  const action = opening
    ? "studio.reader.opening"
    : share >= 1
      ? "studio.reader.again"
      : share > 0
        ? "studio.reader.continue"
        : "studio.reader.start";
  const remove = () => {
    if (window.confirm(t("studio.reader.confirmDelete", { title })))
      void deleteBook(id);
  };
  const stopRenaming = () => {
    setRenaming(false);
    // The field with the focus is gone: it goes back where it came from.
    requestAnimationFrame(() => rename.current?.focus());
  };
  return (
    <li className="studio-card reader-book">
      {renaming ? (
        <RenameForm book={book} onDone={stopRenaming} />
      ) : (
        <div className="reader-book-title">
          <h3 dir="auto">{title}</h3>
          {author && <p dir="auto">{author}</p>}
        </div>
      )}
      <div className="reader-book-facts">
        <span className="studio-tag">{formatName(t, format)}</span>
        {state && isReading(state) && (
          <span className="studio-tag green">
            {t("studio.reader.readingNow")}
          </span>
        )}
        <span className="reader-figures">
          {t("studio.reader.percentRead", { percent })}
        </span>
      </div>
      <progress
        className="studio-progress"
        aria-label={t("studio.reader.percentRead", { percent })}
        max={1}
        value={share}
      />
      <div className="reader-book-actions">
        <button
          type="button"
          className="studio-button"
          aria-label={`${t(action)} · ${title}`}
          disabled={opening}
          onClick={() => void readBook(id)}
        >
          {t(action)}
        </button>
        <button
          ref={rename}
          type="button"
          className="studio-icon-button"
          aria-label={t("studio.reader.rename", { title })}
          title={t("studio.reader.renameShort")}
          onClick={() => setRenaming(true)}
        >
          <Pencil size={15} />
        </button>
        <button
          type="button"
          className="studio-icon-button"
          aria-label={t("studio.reader.delete", { title })}
          title={t("studio.reader.deleteShort")}
          onClick={remove}
        >
          <Trash2 size={15} />
        </button>
      </div>
    </li>
  );
}

function RenameForm({
  book: { id, title },
  onDone,
}: {
  book: BookSummary;
  onDone: () => void;
}) {
  const t = useT();
  const [value, setValue] = useState(title);
  return (
    <form
      className="reader-rename"
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim() !== title)
          void useReaderStore.getState().renameBook(id, value);
        onDone();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onDone();
      }}
    >
      <input
        autoFocus
        dir="auto"
        aria-label={t("studio.reader.newTitle")}
        maxLength={MAX_TITLE}
        value={value}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setValue(event.target.value)}
      />
      <button
        type="submit"
        className="studio-button secondary"
        disabled={!value.trim()}
      >
        {t("studio.reader.save")}
      </button>
      <button type="button" className="studio-button ghost" onClick={onDone}>
        {t("studio.reader.cancel")}
      </button>
    </form>
  );
}
