import { useEffect, useState, type ReactNode } from "react";
import { UsersRound } from "lucide-react";
import { useT } from "../i18n";
import { isTauriRuntime } from "../desktopNative";
import { hasPlayableAudio, useAudiolessCaptures } from "../captureAudio";
import {
  fromSeveralRecordings,
  singleCaptureId,
  type TranscriptSegment,
} from "../segmentEditor";
import { useSpeakerDetection } from "../speakerDetection";
import {
  discardSpeakerModelPart,
  getSpeakerModel,
  lookForSpeakerModel,
  stopSpeakerModel,
  useSpeakerModel,
} from "../speakerModel";
import { SPEAKER_COUNTS } from "../speakersNative";
import {
  DownloadControls,
  paceTexts,
  pausedText,
  sizeOf,
} from "./StudioDownload";

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/**
 * "Detect speakers" and how many there are. Only the desktop app can
 * detect, and only in a transcript of one saved recording whose audio is on
 * this device: a note that came through sync has none.
 */
export function SpeakerTools({ segments }: { segments: TranscriptSegment[] }) {
  const t = useT();
  const { current, speakers, setSpeakers, start } = useSpeakerDetection();
  const audioless = useAudiolessCaptures((state) => state.ids);
  if (!isTauriRuntime()) return null;
  if (fromSeveralRecordings(segments))
    return (
      <p className="studio-muted studio-speaker-tools">
        {t("studio.speakers.oneRecording")}
      </p>
    );
  if (!hasPlayableAudio(singleCaptureId(segments), audioless)) return null;
  const busy = current.step !== "idle";
  return (
    <div className="studio-speaker-tools">
      <button
        className="studio-button secondary"
        disabled={busy}
        onClick={() => void start()}
      >
        <UsersRound size={15} />
        {t("studio.speakers.detect")}
      </button>
      <label className="studio-speaker-count">
        {t("studio.speakers.count")}
        <select
          value={speakers ?? ""}
          disabled={busy}
          onChange={(event) =>
            setSpeakers(
              event.target.value ? Number(event.target.value) : undefined,
            )
          }
        >
          <option value="">{t("studio.speakers.auto")}</option>
          {SPEAKER_COUNTS.map((count) => (
            <option key={count} value={count}>
              {count}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/** How fast the speaker model comes, after "Downloading… 40%". */
export function SpeakerModelPace() {
  const t = useT();
  const download = useSpeakerModel();
  const texts = paceTexts(t, download);
  if (!texts.length) return null;
  // It changes all the time: whoever hears the page asks for it.
  return <span aria-live="off"> · {texts.join(" · ")}</span>;
}

/**
 * What speaker detection asks or reports, for the editor's status line.
 * Nothing while it is idle, unless the last attempt was about this
 * transcript and no segment is selected.
 */
export function useSpeakerStatus(
  segments: TranscriptSegment[],
  selecting: boolean,
): ReactNode {
  const t = useT();
  const { current, outcome, download, pause, choose, cancel } =
    useSpeakerDetection();
  switch (current.step) {
    case "consent":
      return (
        <>
          {outcome && <span>{outcome.message}</span>}
          <span>
            {current.partialBytes
              ? pausedText(t, current.partialBytes, current.sizeBytes)
              : t("studio.speakers.consent", {
                  size: sizeOf(current.sizeBytes, t.locale),
                })}
          </span>
          <button
            className="studio-link"
            autoFocus
            onClick={() => void download()}
          >
            {current.partialBytes
              ? t("studio.modelDownload.continue")
              : t("studio.speakers.download")}
          </button>
          <button className="studio-link muted" onClick={() => void cancel()}>
            {t("studio.speakers.notNow")}
          </button>
        </>
      );
    case "downloading":
      return (
        <>
          <span>
            {t("studio.speakers.downloading", { progress: current.progress })}
            <SpeakerModelPace />
          </span>
          <progress
            className="studio-progress"
            max={100}
            value={current.progress}
            aria-hidden="true"
          />
          <button className="studio-link" onClick={() => void pause()}>
            {t("studio.modelDownload.pause")}
          </button>
          <button className="studio-link muted" onClick={() => void cancel()}>
            {t("studio.speakers.cancel")}
          </button>
        </>
      );
    case "choose":
      return (
        <>
          <span>{t("studio.speakers.keepOrReplace")}</span>
          <button
            className="studio-link"
            autoFocus
            onClick={() => void choose(false)}
          >
            {t("studio.speakers.keep")}
          </button>
          <button className="studio-link" onClick={() => void choose(true)}>
            {t("studio.speakers.replace")}
          </button>
          <button className="studio-link muted" onClick={() => void cancel()}>
            {t("studio.speakers.cancel")}
          </button>
        </>
      );
    case "detecting":
      return (
        <>
          <span>
            {t("studio.speakers.detecting", { progress: current.progress })}
          </span>
          <progress
            className="studio-progress"
            max={100}
            value={current.progress}
            aria-hidden="true"
          />
          <button
            className="studio-link"
            disabled={current.cancelling}
            onClick={() => void cancel()}
          >
            {t("studio.speakers.cancel")}
          </button>
        </>
      );
    default:
      return !selecting &&
        outcome &&
        outcome.captureId === singleCaptureId(segments) ? (
        <span>{outcome.message}</span>
      ) : undefined;
  }
}

/** The speaker model, in Settings next to the Whisper model. */
export function SpeakerModelSettings() {
  const t = useT();
  const native = isTauriRuntime();
  const { status, running, ...download } = useSpeakerModel();
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!native) return;
    lookForSpeakerModel().catch((error) => setMessage(messageOf(error)));
  }, [native]);
  const say = async (what: () => Promise<unknown>) => {
    setMessage("");
    await what().catch((error) => setMessage(messageOf(error)));
  };
  const size = status ? ` · ${sizeOf(status.sizeBytes, t.locale)}` : "";
  return (
    <div className="studio-model-row">
      <h4>{t("studio.settings.speakerModelTitle")}</h4>
      <p className="studio-muted">
        {t("studio.settings.speakerModelMeta")}
        {size}
      </p>
      <p className="studio-muted">
        {status?.ready
          ? t("studio.settings.speakerModelReady")
          : t("studio.settings.speakerModelMissing")}
      </p>
      <DownloadControls
        download={
          running
            ? download
            : {
                doneBytes: status?.partialBytes ?? 0,
                totalBytes: status?.sizeBytes ?? 0,
                pace: null,
                stalled: false,
              }
        }
        running={running}
        label={t("studio.modelDownload.label", {
          model: t("studio.settings.speakerModelTitle"),
        })}
        start={
          status?.ready
            ? t("studio.settings.speakerModelReinstall")
            : t("studio.settings.speakerModelInstall")
        }
        secondary
        onStart={() =>
          void say(async () => {
            if (await getSpeakerModel())
              setMessage(t("studio.settings.speakerModelDownloaded"));
          })
        }
        onStop={(keep) => void say(() => stopSpeakerModel(keep))}
        onDiscard={() => void say(discardSpeakerModelPart)}
      />
      {message && (
        <p role="status" className="studio-muted">
          {message}
        </p>
      )}
    </div>
  );
}
