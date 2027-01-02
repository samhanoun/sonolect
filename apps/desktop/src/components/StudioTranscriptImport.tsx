import { useMemo, useRef, useState } from "react";
import { FileInput } from "lucide-react";
import type { SavedCapture } from "../captureStorage";
import { isTauriRuntime } from "../desktopNative";
import { useT, type LocaleKeys, type Translator } from "../i18n";
import { useImportDialog } from "../importAsked";
import { countWords } from "../insights";
import { timeSpan } from "../lib/format";
import { localizeNativeMessage } from "../nativeMessages";
import { nativeProviderCall } from "../providerSettings";
import {
  LARGEST_TRANSCRIPT_FILE,
  alreadyThere,
  readTranscripts,
  type ImportedTranscript,
  type TranscriptProblem,
} from "../transcriptImport";
import { decodeText } from "../vocabularyFile";
import "../styles/words.css";

/** How many are drawn at once. */
const ROWS = 50;
/** As many as the native side takes in one go. */
const AT_ONCE = 500;
/** How much of a text shows which one it is. */
const FIRST_WORDS = 160;

type Read = ImportedTranscript & {
  createdAtMs: number;
  /** The file does not say when it was recorded: this is its own date. */
  dateOfFile: boolean;
};
type Problem = { name: string; why: TranscriptProblem | "unreadable" };
type Opened = { files: number; found: Read[]; problems: Problem[] };

const PROBLEMS: Record<Problem["why"], LocaleKeys> = {
  empty: "studio.transcripts.problem.empty",
  "not-a-transcript": "studio.transcripts.problem.unknown",
  "too-long": "studio.transcripts.problem.long",
  unreadable: "studio.transcripts.problem.unreadable",
};

async function readFiles(files: readonly File[]): Promise<Opened> {
  const found: Read[] = [];
  const problems: Problem[] = [];
  for (const file of files) {
    if (file.size > LARGEST_TRANSCRIPT_FILE) {
      problems.push({ name: file.name, why: "too-long" });
      continue;
    }
    try {
      const { transcripts, problem } = readTranscripts(
        file.name,
        decodeText(new Uint8Array(await file.arrayBuffer())),
      );
      if (problem) problems.push({ name: file.name, why: problem });
      for (const transcript of transcripts)
        found.push({
          ...transcript,
          createdAtMs: transcript.createdAtMs ?? file.lastModified,
          dateOfFile: transcript.createdAtMs === undefined,
        });
    } catch {
      problems.push({ name: file.name, why: "unreadable" });
    }
  }
  found.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return { files: files.length, found, problems };
}

/** "5 March 2026, 14:07 · 12 min · 340 words · Ada, Grace" */
function aboutIt(read: Read, t: Translator): string {
  const date = new Date(read.createdAtMs).toLocaleString(t.locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return [
    read.dateOfFile ? t("studio.transcripts.dateOfFile", { date }) : date,
    read.durationMs > 0 && timeSpan(read.durationMs, t.locale),
    t.count("studio.transcribe.words", countWords(read.transcript)),
    read.speakers.length > 3
      ? t.count("studio.transcripts.speakers", read.speakers.length)
      : read.speakers.join(", "),
    !read.timed && t("studio.transcripts.noTimes"),
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Takes transcripts of other apps into the library, after showing what is in
 * the files. Gives the button, and what goes under the heading of the page.
 */
export function useTranscriptImport(
  captures: readonly SavedCapture[],
  refresh: () => Promise<void>,
) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  useImportDialog("transcripts", input);
  const [opened, setOpened] = useState<Opened>();
  /** Other files are looked at afresh. */
  const [turn, setTurn] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  /** Those just added, while that can be undone. */
  const [added, setAdded] = useState<string[]>([]);

  const work = async (job: () => Promise<void>) => {
    setBusy(true);
    setMessage("");
    try {
      await job();
    } catch (error) {
      setMessage(
        localizeNativeMessage(
          error instanceof Error ? error.message : String(error),
          t,
        ),
      );
    } finally {
      setBusy(false);
      await refresh();
    }
  };
  const open = async (files: File[]) => {
    setAdded([]);
    setMessage("");
    setBusy(true);
    setOpened(await readFiles(files));
    setTurn((turn) => turn + 1);
    setBusy(false);
  };
  const add = (chosen: readonly Read[]) =>
    work(async () => {
      const ids: string[] = [];
      try {
        for (let from = 0; from < chosen.length; from += AT_ONCE)
          ids.push(
            ...(await nativeProviderCall<string[]>("add_local_transcripts", {
              transcripts: chosen
                .slice(from, from + AT_ONCE)
                .map(
                  ({
                    title,
                    createdAtMs,
                    durationMs,
                    language,
                    transcript,
                    segments,
                  }) => ({
                    title,
                    createdAtMs: Math.round(createdAtMs),
                    durationMs,
                    ...(language ? { language } : {}),
                    transcript,
                    segments,
                  }),
                ),
            })),
          );
        setOpened(undefined);
      } finally {
        setAdded(ids);
      }
    });
  const undo = () =>
    work(async () => {
      const kept = await nativeProviderCall<string[]>("delete_local_captures", {
        ids: added,
        // Its file is still there: it does not have to go to the trash.
        forGood: true,
      });
      setAdded(kept);
      if (kept.length) setMessage(t("studio.library.notDeleted"));
    });

  const button = isTauriRuntime() && (
    <>
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept=".txt,.md,.markdown,.srt,.vtt,.json"
        aria-label={t("studio.transcripts.import")}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // The same files can be chosen again.
          event.target.value = "";
          if (files.length) void open(files);
        }}
      />
      <button
        type="button"
        className="studio-button secondary"
        title={`${t("studio.transcripts.import")}. ${t("studio.transcripts.import.effect")}`}
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        <FileInput size={15} aria-hidden="true" />
        {t("studio.transcripts.import.short")}
      </button>
    </>
  );
  const card = (
    <>
      {message && (
        <p className="studio-notice" role="alert">
          {message}
        </p>
      )}
      {added.length > 0 && (
        <p className="studio-notice studio-undoable" role="status">
          {t.count("studio.transcripts.added", added.length)}
          <button
            type="button"
            className="studio-button secondary"
            disabled={busy}
            onClick={() => void undo()}
          >
            {t("studio.common.undo")}
          </button>
        </p>
      )}
      {opened && (
        <Preview
          key={turn}
          opened={opened}
          captures={captures}
          busy={busy}
          onAdd={(chosen) => void add(chosen)}
          onClose={() => setOpened(undefined)}
        />
      )}
    </>
  );
  return { button, card };
}

/** What is in the files, to choose from. */
function Preview({
  opened: { files, found, problems },
  captures,
  busy,
  onAdd,
  onClose,
}: {
  opened: Opened;
  captures: readonly SavedCapture[];
  busy: boolean;
  onAdd: (chosen: Read[]) => void;
  onClose: () => void;
}) {
  const t = useT();
  // As the library was when the files were opened.
  const [there] = useState(() => alreadyThere(captures, found));
  const [on, setOn] = useState<ReadonlySet<number>>(
    () => new Set(found.flatMap((_, at) => (there[at] ? [] : [at]))),
  );
  const [drawn, setDrawn] = useState(ROWS);
  const chosen = useMemo(
    () => found.filter((_, at) => on.has(at)),
    [found, on],
  );
  const known = there.filter(Boolean).length;
  return (
    <section
      className="studio-card studio-vocabulary-file words-transcripts"
      aria-label={t("studio.transcripts.preview")}
    >
      <h3>{t("studio.transcripts.preview")}</h3>
      <p role="status">
        {[
          t.count("studio.transcripts.files", files),
          t.count("studio.transcripts.found", found.length),
          known && t.count("studio.vocab.file.same", known),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {problems.length > 0 && (
        <ul className="words-problems">
          {problems.map(({ name, why }, at) => (
            <li key={at}>
              <strong>{name}</strong> {t(PROBLEMS[why])}
            </li>
          ))}
        </ul>
      )}
      {found.length > 1 && (
        <div className="words-preview-tools">
          <label className="words-check">
            <input
              type="checkbox"
              checked={on.size === found.length}
              onChange={(event) =>
                setOn(
                  new Set(event.target.checked ? found.map((_, at) => at) : []),
                )
              }
            />
            {t.count("studio.vocab.file.tickAll", found.length)}
          </label>
        </div>
      )}
      {found.length > 0 && (
        <ul className="words-preview">
          {found.slice(0, drawn).map((read, at) => (
            <li key={at}>
              <label>
                <input
                  type="checkbox"
                  aria-label={read.title}
                  checked={on.has(at)}
                  onChange={(event) => {
                    const next = new Set(on);
                    if (event.target.checked) next.add(at);
                    else next.delete(at);
                    setOn(next);
                  }}
                />
                <span className="words-transcript">
                  <strong>{read.title}</strong>
                  <small>{aboutIt(read, t)}</small>
                  <span>{read.transcript.slice(0, FIRST_WORDS)}</span>
                </span>
                {there[at] && (
                  <span className="words-state">
                    {t("studio.vocab.file.state.same")}
                  </span>
                )}
              </label>
            </li>
          ))}
        </ul>
      )}
      {found.length > drawn && (
        <button
          type="button"
          className="studio-button ghost"
          onClick={() => setDrawn(drawn + ROWS * 4)}
        >
          {t("studio.vocab.more", { count: found.length - drawn })}
        </button>
      )}
      <div className="studio-form-buttons">
        {found.length > 0 && (
          <button
            type="button"
            className="studio-button"
            disabled={busy || !chosen.length}
            onClick={() => onAdd(chosen)}
          >
            {t.count("studio.transcripts.add", chosen.length)}
          </button>
        )}
        <button
          type="button"
          className="studio-button secondary"
          disabled={busy}
          onClick={onClose}
        >
          {t(found.length ? "studio.common.cancel" : "studio.quickNav.close")}
        </button>
      </div>
    </section>
  );
}
