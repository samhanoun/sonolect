import { useRef, useState } from "react";
import { isTauriRuntime } from "../desktopNative";
import { useT } from "../i18n";
import {
  RETENTION_DAY_CHOICES,
  applyCaptureRetention,
  countExpiredCaptures,
  countExpiredSounds,
  loadCaptureRetentionDays,
  loadSoundRetentionDays,
  retentionLabel,
  saveCaptureRetentionDays,
  saveSoundRetentionDays,
  soundChoices,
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
  withSound = false,
}: {
  onMessage: (message: string) => void;
  onRemoved?: (() => unknown) | undefined;
  /** Whether the sound can go before the text, too. */
  withSound?: boolean;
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
    <>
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
      {withSound && (
        <SoundChoice
          // What can be chosen depends on how long the text stays.
          key={retention}
          text={retention}
          onMessage={onMessage}
          onRemoved={onRemoved}
        />
      )}
    </>
  );
}

/** How long the sound stays, when that is not as long as the text. */
function SoundChoice({
  text,
  onMessage,
  onRemoved,
}: {
  text: RetentionDays;
  onMessage: (message: string) => void;
  onRemoved: (() => unknown) | undefined;
}) {
  const t = useT();
  const [sound, setSound] = useState(() => loadSoundRetentionDays(text));
  const asking = useRef(false);
  const change = async (days: RetentionDays) => {
    if (asking.current) return;
    const native = isTauriRuntime();
    const period = retentionLabel(days);
    if (native && days) {
      // The sounds that are older go now, for good.
      asking.current = true;
      try {
        const expired = await listSavedCaptures()
          .then((captures) => countExpiredSounds(captures, days))
          .catch(() => undefined);
        if (
          expired !== 0 &&
          !window.confirm(
            expired === undefined
              ? t("studio.privacy.confirmSoundUnknown", { period })
              : t.count("studio.privacy.confirmSound", expired, { period }),
          )
        )
          return;
      } finally {
        asking.current = false;
      }
    }
    setSound(days);
    saveSoundRetentionDays(days);
    if (!native) return onMessage(t("studio.privacy.savedPreview"));
    if (!days) return onMessage(t("studio.privacy.soundStays"));
    try {
      await applyCaptureRetention(nativeProviderCall, text, days);
      onMessage(t("studio.privacy.soundSaved", { period }));
    } catch (error) {
      onMessage(error instanceof Error ? error.message : String(error));
    }
    void onRemoved?.();
  };
  return (
    <label>
      {t("studio.privacy.sound")}
      <select
        value={sound}
        onChange={(event) =>
          void change(Number(event.target.value) as RetentionDays)
        }
      >
        {soundChoices(text).map((days) => (
          <option key={days} value={days}>
            {days ? retentionLabel(days) : t("studio.privacy.soundAsText")}
          </option>
        ))}
      </select>
    </label>
  );
}
