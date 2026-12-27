import { useRef } from "react";
import { Download, Pause, Play } from "lucide-react";
import { formatSize } from "../captureStorage";
import { isTauriRuntime } from "../desktopNative";
import { percentOf, type DownloadState } from "../downloadWatch";
import { useT, type Translator } from "../i18n";

/** To the nearest megabyte: nobody needs more to decide. */
export const sizeOf = (bytes: number, locale: string) =>
  formatSize(Math.round(bytes / 1e6) * 1e6, locale);

/** "8.2 MB/s" */
function paceText(pace: number, locale: string) {
  const mega = pace >= 1e6;
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: mega ? "megabyte-per-second" : "kilobyte-per-second",
    unitDisplay: "short",
    maximumFractionDigits: mega && pace < 1e7 ? 1 : 0,
  }).format(pace / (mega ? 1e6 : 1e3));
}

function timeLeft(t: Translator, bytes: number, pace: number) {
  const seconds = bytes / pace;
  return seconds < 60
    ? t("studio.modelDownload.soon")
    : t.count("studio.modelDownload.minutes", Math.ceil(seconds / 60));
}

/** How fast it is and how long still, or that nothing comes. */
export function paceTexts(
  t: Translator,
  { doneBytes, totalBytes, pace, stalled }: DownloadState,
): string[] {
  if (stalled) return [t("studio.modelDownload.waiting")];
  // Slower than this is no pace to tell the time from.
  if (pace === null || pace < 1000) return [];
  return [paceText(pace, t.locale), timeLeft(t, totalBytes - doneBytes, pace)];
}

/** "Paused: 11 MB of 28 MB" */
export const pausedText = (t: Translator, done: number, total: number) =>
  t("studio.modelDownload.paused", { amount: amountText(t, done, total) });

const amountText = (t: Translator, done: number, total: number) =>
  t("studio.modelDownload.amount", {
    done: sizeOf(done, t.locale),
    total: sizeOf(total, t.locale),
  });

/**
 * A download: to start, to pause, to go on with and to give up. One button
 * does the first three, so that the focus stays where it is.
 */
export function DownloadControls({
  download,
  running,
  label,
  start,
  secondary = false,
  disabled = false,
  onStart,
  onStop,
  onDiscard,
}: {
  /** Of one that is stopped: what it has left. */
  download: DownloadState;
  running: boolean;
  /** What the bar is about, for those who hear the page. */
  label: string;
  /** What the button says before anything has come. */
  start: string;
  secondary?: boolean;
  disabled?: boolean;
  onStart: () => void;
  onStop: (keep: boolean) => void;
  onDiscard: () => void;
}) {
  const t = useT();
  const main = useRef<HTMLButtonElement>(null);
  const { doneBytes, totalBytes } = download;
  const partial = !running && doneBytes > 0;
  const text = running
    ? [amountText(t, doneBytes, totalBytes), ...paceTexts(t, download)].join(
        " · ",
      )
    : pausedText(t, doneBytes, totalBytes);
  return (
    <div className="studio-model-download">
      {(running || partial) && (
        <>
          <progress
            className="studio-progress"
            max={100}
            value={percentOf(doneBytes, totalBytes)}
            aria-label={label}
            aria-valuetext={text}
          />
          <p>{text}</p>
        </>
      )}
      <div className="studio-editor-actions">
        <button
          ref={main}
          type="button"
          className={
            running || secondary ? "studio-button secondary" : "studio-button"
          }
          disabled={!isTauriRuntime() || disabled}
          onClick={() => (running ? onStop(true) : onStart())}
        >
          {running ? (
            <Pause size={15} aria-hidden="true" />
          ) : partial ? (
            <Play size={15} aria-hidden="true" />
          ) : (
            <Download size={15} aria-hidden="true" />
          )}
          {running
            ? t("studio.modelDownload.pause")
            : partial
              ? t("studio.modelDownload.continue")
              : start}
        </button>
        {(running || partial) && (
          <button
            type="button"
            className="studio-button secondary"
            onClick={() => {
              main.current?.focus();
              if (running) onStop(false);
              else onDiscard();
            }}
          >
            {t("studio.modelDownload.cancel")}
          </button>
        )}
      </div>
    </div>
  );
}
