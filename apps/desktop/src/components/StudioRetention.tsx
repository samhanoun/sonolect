import { useRef, useState } from "react";
import { isTauriRuntime } from "../desktopNative";
import { useT } from "../i18n";
import {
  RETENTION_DAY_CHOICES,
  applyCaptureRetention,
  countExpiredCaptures,
  loadCaptureRetentionDays,
  retentionLabel,
  saveCaptureRetentionDays,
  type RetentionDays,
} from "../privacyControls";
import { nativeProviderCall } from "../providerSettings";
import { listSavedCaptures } from "./StudioLibrary";

/**
 * How long recordings are kept: for the settings and for the first steps.
 * What comes of a change is said through `onMessage`.
 */
export function RetentionChoice({
  onMessage,
  onRemoved,
}: {
  onMessage: (message: string) => void;
  onRemoved?: (() => unknown) | undefined;
}) {
  const t = useT();
  const [retention, setRetention] = useState<RetentionDays>(() =>
    loadCaptureRetentionDays(),
  );
  const native = isTauriRuntime();
  // One question at a time: on Windows each arrow key on the closed list
  // is a change.
  const asking = useRef(false);
  const change = async (days: RetentionDays) => {
    if (asking.current) return;
    if (native && days !== 0) {
      // A period shorter than the recordings deletes them now, for good, so
      // it is asked first. Declined, the list keeps the old choice.
      asking.current = true;
      try {
        let expired: number | undefined;
        try {
          expired = countExpiredCaptures(await listSavedCaptures(), days);
        } catch {
          expired = undefined;
        }
        const period = retentionLabel(days);
        if (
          expired !== 0 &&
          !window.confirm(
            expired === undefined
              ? t("studio.privacy.confirmRetentionUnknown", { period })
              : t.count("studio.privacy.confirmRetention", expired, {
                  period,
                }),
          )
        )
          return;
      } finally {
        asking.current = false;
      }
    }
    setRetention(days);
    saveCaptureRetentionDays(days);
    if (!native || days === 0) {
      onMessage(
        days === 0
          ? t("studio.privacy.keptForever")
          : t("studio.privacy.savedPreview"),
      );
      return;
    }
    try {
      const removed = await applyCaptureRetention(nativeProviderCall, days);
      if (removed) void onRemoved?.();
      onMessage(
        removed
          ? t.count("studio.privacy.savedDeleted", removed, {
              period: retentionLabel(days),
            })
          : t("studio.privacy.savedAuto", { period: retentionLabel(days) }),
      );
    } catch (error) {
      onMessage(error instanceof Error ? error.message : String(error));
    }
  };
  return (
    <label>
      {t("studio.privacy.keep")}
      <select
        value={retention}
        onChange={(event) =>
          void change(Number(event.target.value) as RetentionDays)
        }
      >
        {RETENTION_DAY_CHOICES.map((days) => (
          <option key={days} value={days}>
            {retentionLabel(days)}
          </option>
        ))}
      </select>
    </label>
  );
}
