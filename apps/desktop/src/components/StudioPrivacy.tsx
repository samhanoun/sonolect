import { useState } from "react";
import { Archive, Trash2 } from "lucide-react";
import {
  CAPTURE_FORMATS,
  compressCaptures,
  formatSize,
  loadCaptureFormat,
  saveCaptureFormat,
  type CaptureFormat,
} from "../captureStorage";
import { isTauriRuntime } from "../desktopNative";
import { clearFiles } from "../fileQueue";
import { useT } from "../i18n";
import { stopSaving } from "../persistence";
import { deleteAllLocalData } from "../privacyControls";
import { nativeProviderCall } from "../providerSettings";
import { useDesktopStore } from "../store/appStore";
import { syncActionErrorText } from "../sync/syncMessages";
import { getSyncController, useSyncView } from "../sync/useSync";
import { RetentionChoice } from "./StudioRetention";

/** While a recording is being made, nothing of it is changed or deleted. */
const useCapturing = () =>
  useDesktopStore(
    ({ recordingState }) =>
      recordingState === "recording" ||
      recordingState === "uploading" ||
      recordingState === "requesting-permission",
  );

/** `onLibraryChanged` reloads the library list once recordings were deleted. */
export function RecordingsKept({
  onLibraryChanged,
}: {
  onLibraryChanged?: (() => unknown) | undefined;
}) {
  const capturing = useCapturing();
  const t = useT();
  const [message, setMessage] = useState("");
  const native = isTauriRuntime();
  const [format, setFormat] = useState<CaptureFormat>(() =>
    loadCaptureFormat(),
  );
  const [compressing, setCompressing] = useState(false);
  const compressNow = async () => {
    setCompressing(true);
    setMessage("");
    try {
      const done = await compressCaptures(nativeProviderCall);
      const parts = [
        done.recordings
          ? t.count("studio.storage.compressed", done.recordings, {
              size: formatSize(done.bytesFreed, t.locale),
            })
          : done.failed
            ? ""
            : t("studio.storage.nothingToCompress"),
        done.failed ? t.count("studio.storage.failed", done.failed) : "",
      ];
      setMessage(parts.filter(Boolean).join(" "));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setCompressing(false);
    }
  };
  const changeFormat = (next: CaptureFormat) => {
    setFormat(next);
    saveCaptureFormat(next);
    setMessage(
      !native
        ? t("studio.privacy.savedPreview")
        : next === "opus"
          ? t("studio.storage.savedOpus")
          : next === "hq"
            ? t("studio.storage.savedHq")
            : t("studio.storage.savedWav"),
    );
  };
  return (
    <section className="studio-card" aria-labelledby="recordings-kept">
      <h3 id="recordings-kept">{t("studio.privacy.title")}</h3>
      <p className="studio-muted">{t("studio.privacy.subtitle")}</p>
      <RetentionChoice
        withSound
        onMessage={setMessage}
        onRemoved={onLibraryChanged}
      />
      <label className="studio-long-choice">
        {t("studio.storage.format")}
        <select
          value={format}
          onChange={(event) =>
            changeFormat(event.target.value as CaptureFormat)
          }
        >
          {CAPTURE_FORMATS.map((choice) => (
            <option key={choice} value={choice}>
              {t(`studio.storage.${choice}`)}
            </option>
          ))}
        </select>
      </label>
      {native && format !== "wav" && (
        <button
          type="button"
          className="studio-button secondary"
          disabled={compressing || capturing}
          onClick={() => void compressNow()}
        >
          <Archive size={15} />
          {compressing
            ? t("studio.storage.compressing")
            : t("studio.storage.compressNow")}
        </button>
      )}
      <p className="studio-muted">{t("studio.settings.storageHint")}</p>
      {message && (
        <p role="status" className="studio-notice">
          {message}
        </p>
      )}
    </section>
  );
}

/** The one button that cannot be taken back, in a place of its own. */
export function DeleteEverything({
  onLibraryChanged,
}: {
  onLibraryChanged?: (() => unknown) | undefined;
}) {
  const t = useT();
  const capturing = useCapturing();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const native = isTauriRuntime();
  const sync = getSyncController();
  const syncAvailable = useSyncView().available;
  const deleteEverything = async () => {
    if (!window.confirm(t("studio.privacy.confirmDeleteAll"))) return;
    setBusy(true);
    setMessage("");
    try {
      // With sync on, the server copy can go first; the other devices then
      // turn sync off and keep their notes. If that fails, nothing is deleted.
      if (
        sync?.getView().phase === "on" &&
        window.confirm(t("studio.sync.deleteAllServer"))
      ) {
        try {
          await sync.turnOff({ deleteServerCopy: true });
        } catch (error) {
          setMessage(syncActionErrorText(error, t));
          return;
        }
      }
      clearFiles();
      const result = await deleteAllLocalData(
        native
          ? nativeProviderCall
          : async <T,>() =>
              0 as unknown as T /* browser preview: nothing native */,
        undefined,
        sync ? { forgetSync: () => sync.forgetLocal() } : {},
      );
      if (result.problems.length) {
        setMessage(
          t("studio.privacy.partialFailure", {
            problems: result.problems.join("; "),
          }),
        );
        // The rest is gone all the same.
        onLibraryChanged?.();
        return;
      }
      // Start again from a clean state, exactly like a first launch.
      stopSaving();
      window.location.reload();
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      className="studio-card studio-danger"
      aria-labelledby="delete-everything"
    >
      <h3 id="delete-everything">{t("studio.privacy.everything")}</h3>
      <p className="studio-muted">
        {t("studio.privacy.deleteAllHint")}
        {syncAvailable ? ` ${t("studio.sync.deleteAllHint")}` : ""}
      </p>
      <button
        type="button"
        className="studio-button danger"
        disabled={busy || capturing}
        onClick={() => void deleteEverything()}
      >
        <Trash2 size={15} />
        {busy ? t("studio.privacy.deleting") : t("studio.privacy.deleteAll")}
      </button>
      {message && (
        <p role="status" className="studio-notice">
          {message}
        </p>
      )}
    </section>
  );
}
