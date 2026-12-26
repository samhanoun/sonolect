import { CalendarDays } from "lucide-react";
import type { CalendarEvent } from "../calendar";
import { chooseEvent, isSameEvent, useCallCalendar } from "../callCalendar";
import { useT } from "../i18n";
import "../styles/calendar.css";

/** The event of the calendar that a call belongs to, and what else fits. */
export function StudioCallEvent({
  openSettings,
}: {
  openSettings: () => void;
}) {
  const t = useT();
  const { chosen, fitting, problem } = useCallCalendar();
  const about = ({ title, startMs, endMs }: CalendarEvent) => {
    // "10:00 AM" stays on one line.
    const clock = (ms: number) =>
      new Date(ms)
        .toLocaleTimeString(t.locale, { timeStyle: "short" })
        .replace(/\s/g, "\u00a0");
    return { title, from: clock(startMs), to: clock(endMs) };
  };
  const icon = <CalendarDays size={15} aria-hidden="true" />;
  const [first] = fitting;
  if (!first && !problem) return null;
  return (
    <div
      className="studio-call-event"
      role="group"
      aria-label={t("studio.call.event.label")}
    >
      {first &&
        (fitting.length > 1 ? (
          <label>
            <span>
              {icon}
              {t("studio.call.event.label")}
            </span>
            <select
              value={fitting.findIndex((one) => isSameEvent(one, chosen))}
              onChange={(event) =>
                void chooseEvent(fitting[Number(event.target.value)])
              }
            >
              {fitting.map((event, index) => (
                <option key={index} value={index}>
                  {t("studio.call.event.choice", about(event))}
                </option>
              ))}
              <option value={-1}>{t("studio.call.event.none")}</option>
            </select>
          </label>
        ) : (
          <>
            <span>
              {icon}
              <span dir="auto">
                {t(
                  chosen ? "studio.call.event" : "studio.call.event.unused",
                  about(chosen ?? first),
                )}
              </span>
            </span>
            <button
              type="button"
              className="studio-link"
              onClick={() => void chooseEvent(chosen ? undefined : first)}
            >
              {t(chosen ? "studio.call.event.remove" : "studio.call.event.use")}
            </button>
          </>
        ))}
      <span role="status">
        {problem && (
          <>
            {problem}{" "}
            {!first && (
              <button
                type="button"
                className="studio-link"
                onClick={openSettings}
              >
                {t("studio.call.settings")}
              </button>
            )}
          </>
        )}
      </span>
    </div>
  );
}
