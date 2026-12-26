import { isWindowsPlatform } from "../desktopNative";
import {
  CALL_LENGTHS,
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { useT } from "../i18n";
import { timeSpan } from "../lib/format";
import "../styles/capture.css";
import { StudioCalendar } from "./StudioCalendar";
import { StudioOption } from "./StudioOption";

/**
 * When a call is over at the latest, whether to ask when one begins, and the
 * calendar that names it.
 */
export function StudioCallSettings() {
  const t = useT();
  const { longestCall, callReminder } = useDictationSettings();
  return (
    <section className="studio-card" aria-labelledby="call-settings">
      <h3 id="call-settings">{t("studio.callSettings.title")}</h3>
      <div className="studio-capture-grid">
        <label>
          {t("studio.callSettings.longest")}
          <select
            value={longestCall}
            onChange={(event) =>
              changeDictationSettings({
                longestCall: Number(event.target.value),
              })
            }
          >
            {CALL_LENGTHS.map((minutes) => (
              <option key={minutes} value={minutes}>
                {timeSpan(minutes * 60_000, t.locale)}
              </option>
            ))}
          </select>
          <small className="studio-capture-effect">
            {t("studio.callSettings.longest.effect")}
          </small>
        </label>
      </div>
      {isWindowsPlatform() && (
        <StudioOption
          title={t("studio.callSettings.reminder")}
          effect={t("studio.callSettings.reminder.effect")}
          checked={callReminder}
          onChange={(callReminder) => changeDictationSettings({ callReminder })}
        />
      )}
      <StudioCalendar />
    </section>
  );
}
