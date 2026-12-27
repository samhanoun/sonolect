import { useId } from "react";
import { isWindowsPlatform } from "../desktopNative";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { playSound } from "../dictationSounds";
import { useT, type LocaleKeys } from "../i18n";
import type { MediaWhileDictating } from "../mediaWhileDictating";
import "../styles/shell.css";
import { StudioOption } from "./StudioOption";

const MEDIA = [
  ["off", "studio.sounds.media.off", "studio.sounds.media.off.effect"],
  ["pause", "studio.sounds.media.pause", "studio.sounds.media.pause.effect"],
  ["mute", "studio.sounds.media.mute", "studio.sounds.media.mute.effect"],
] as const satisfies readonly (readonly [
  MediaWhileDictating,
  LocaleKeys,
  LocaleKeys,
])[];

/** Whether other apps play on: for the settings and for the first steps. */
export function MediaChoice() {
  const t = useT();
  const id = useId();
  const chosen = useDictationSettings((state) => state.mediaWhileDictating);
  if (!isWindowsPlatform()) return null;
  return (
    <>
      <p className="studio-muted studio-shell-question" id={id}>
        {t("studio.sounds.media")}
      </p>
      <div className="studio-choices" role="radiogroup" aria-labelledby={id}>
        {MEDIA.map(([choice, title, effect]) => (
          <label key={choice} className="studio-choice">
            <input
              type="radio"
              name="media-while-dictating"
              checked={chosen === choice}
              onChange={() =>
                changeDictationSettings({ mediaWhileDictating: choice })
              }
            />
            <strong>{t(title)}</strong>
            <small>{t(effect)}</small>
          </label>
        ))}
      </div>
    </>
  );
}

/** Whether Sonolect plays its sounds. */
export function SoundsOption() {
  const t = useT();
  const sounds = useDictationSettings((state) => state.sounds);
  return (
    <StudioOption
      title={t("studio.sounds.on")}
      effect={t("studio.sounds.on.effect")}
      checked={sounds}
      onChange={(sounds) => changeDictationSettings({ sounds })}
    />
  );
}

/** What the user hears during a dictation: Sonolect's sounds, and the others. */
export function StudioSoundSettings() {
  const t = useT();
  const { sounds, soundVolume } = useDictationSettings();
  return (
    <section className="studio-card" aria-labelledby="sound-settings">
      <h3 id="sound-settings">{t("studio.sounds.title")}</h3>
      <SoundsOption />
      {sounds && (
        <div className="studio-shell-volume">
          <label>
            {t("studio.sounds.volume")}
            <input
              type="range"
              min={5}
              max={100}
              step={5}
              value={soundVolume}
              aria-valuetext={`${soundVolume} %`}
              onChange={(event) =>
                changeDictationSettings({
                  soundVolume: Number(event.target.value),
                })
              }
            />
          </label>
          <button
            type="button"
            className="studio-button secondary"
            onClick={() => void playSound("start", soundVolume)}
          >
            {t("studio.sounds.try")}
          </button>
        </div>
      )}
      <MediaChoice />
    </section>
  );
}
