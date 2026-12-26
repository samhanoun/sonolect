import { useState } from "react";
import {
  CircleAlert,
  CircleCheck,
  Clock3,
  LoaderCircle,
  RotateCcw,
  Upload,
  X,
} from "lucide-react";
import { formatSize } from "../captureStorage";
import {
  clearFinishedFiles,
  openFile,
  pickFiles,
  removeFile,
  retryFile,
  useFileQueue,
  type QueuedFile,
} from "../fileQueue";
import { useT, type Translator } from "../i18n";
import { formatTimestamp } from "../lib/format";
import "../styles/files.css";

const ICONS = {
  waiting: Clock3,
  working: LoaderCircle,
  done: CircleCheck,
  failed: CircleAlert,
};

function detail(file: QueuedFile, t: Translator): string {
  switch (file.state) {
    case "waiting":
      return `${formatSize(file.sizeBytes, t.locale)} · ${t("studio.files.waiting")}`;
    case "working":
      return file.durationMs === undefined
        ? t("studio.files.working")
        : t("studio.transcribe.progress", {
            done: formatTimestamp(file.transcribedMs),
            total: formatTimestamp(file.durationMs),
          });
    case "failed":
      return t.message(file.error ?? "");
    case "done": {
      const length = formatTimestamp(file.durationMs ?? 0);
      if (!file.result?.text)
        return `${length} · ${t("studio.transcribe.noSpeech")}`;
      return `${length} · ${t(file.cut ? "studio.files.cut" : "studio.files.saved")}`;
    }
  }
}

function FileRow({ file }: { file: QueuedFile }) {
  const t = useT();
  const Icon = ICONS[file.state];
  return (
    <li className={`studio-file ${file.state}`}>
      <Icon size={17} aria-hidden="true" />
      <div>
        <strong title={file.name}>{file.name}</strong>
        <small>{detail(file, t)}</small>
        {file.state === "working" && (
          <>
            <progress
              aria-label={t("studio.files.progress", { name: file.name })}
              max={1}
              {...(file.durationMs
                ? { value: Math.min(1, file.transcribedMs / file.durationMs) }
                : {})}
            />
            {file.heard && <p aria-hidden="true">{file.heard}</p>}
          </>
        )}
      </div>
      {file.state === "done" && file.result?.text && (
        <button
          className="studio-link"
          aria-label={t("studio.files.openNamed", { name: file.name })}
          onClick={() => void openFile(file.id)}
        >
          {t("studio.files.open")}
        </button>
      )}
      {file.state === "failed" && (
        <button
          className="studio-icon-button"
          aria-label={t("studio.files.retry", { name: file.name })}
          title={t("studio.files.retry", { name: file.name })}
          onClick={() => retryFile(file.id)}
        >
          <RotateCcw size={15} />
        </button>
      )}
      <button
        className="studio-icon-button"
        aria-label={t(
          file.state === "working"
            ? "studio.files.cancel"
            : "studio.files.remove",
          { name: file.name },
        )}
        title={t(
          file.state === "working"
            ? "studio.files.cancel"
            : "studio.files.remove",
          { name: file.name },
        )}
        onClick={() => removeFile(file.id)}
      >
        <X size={15} />
      </button>
    </li>
  );
}

/** The files being transcribed, or where to drop some. */
export function StudioFileQueue() {
  const t = useT();
  const files = useFileQueue((queue) => queue.files);
  const [error, setError] = useState("");
  const pick = () => {
    setError("");
    pickFiles(t("studio.files.kind")).catch((error: unknown) =>
      setError(error instanceof Error ? error.message : String(error)),
    );
  };
  const ended = files.filter(
    ({ state }) => state === "done" || state === "failed",
  ).length;
  return (
    <section className="studio-files" aria-label={t("studio.files.title")}>
      <div className="studio-files-bar">
        <Upload size={17} aria-hidden="true" />
        <p>
          <strong>{t("studio.files.drop")}</strong>
          <small>{t("studio.files.hint")}</small>
        </p>
        <button className="studio-button secondary" onClick={pick}>
          {t("studio.files.pick")}
        </button>
      </div>
      {error && <p className="studio-notice">{t.message(error)}</p>}
      {files.length > 0 && (
        <>
          <div className="studio-files-heading">
            <span role="status">
              {t("studio.files.count", { done: ended, total: files.length })}
            </span>
            {ended > 0 && (
              <button className="studio-link" onClick={clearFinishedFiles}>
                {t("studio.files.clear")}
              </button>
            )}
          </div>
          <ul>
            {files.map((file) => (
              <FileRow key={file.id} file={file} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** Covers the window while files are held over it. */
export function FileDropCover() {
  const t = useT();
  const over = useFileQueue((queue) => queue.over);
  if (!over) return null;
  return (
    <div className="studio-drop-cover" role="status">
      <div>
        <Upload size={30} aria-hidden="true" />
        <strong>{t("studio.files.dropNow")}</strong>
        <p>{t("studio.files.hint")}</p>
      </div>
    </div>
  );
}
