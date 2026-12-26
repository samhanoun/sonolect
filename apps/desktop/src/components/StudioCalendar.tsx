import { useEffect, useId, useState } from "react";
import { CalendarDays, LockKeyhole, Trash2 } from "lucide-react";
import {
  chooseCalendarAddress,
  chooseCalendarFile,
  forgetCalendar,
  loadCalendar,
  type CalendarState,
} from "../calendarNative";
import { isTauriRuntime } from "../desktopNative";
import { useT } from "../i18n";
import { setProviderMode } from "../providerSettings";
import { useDesktopStore } from "../store/appStore";
import "../styles/calendar.css";

/** Which calendar gives calls their titles: a file, or a private address. */
export function StudioCalendar() {
  const t = useT();
  const native = isTauriRuntime();
  const cloud = useDesktopStore((state) => state.privacyLevel === "cloud");
  const [calendar, setCalendar] = useState<CalendarState | null>(null);
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [titleId, addressId] = [useId(), useId()];
  const work = async (task: () => Promise<void>) => {
    setBusy(true);
    setProblem("");
    try {
      await task();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (native) void loadCalendar().then(setCalendar, () => undefined);
  }, [native]);
  return (
    <div className="studio-calendar" role="group" aria-labelledby={titleId}>
      <h4 id={titleId}>{t("studio.calendar.title")}</h4>
      <p>{t("studio.calendar.hint")}</p>
      {calendar && (
        <div className="studio-calendar-used">
          <CalendarDays size={16} aria-hidden="true" />
          <span>
            <strong dir="auto">
              {calendar.kind === "file" ? calendar.name : calendar.host}
            </strong>
            <small>
              {t(
                calendar.kind === "address"
                  ? cloud
                    ? "studio.calendar.address.used"
                    : "studio.calendar.address.waits"
                  : calendar.found
                    ? "studio.calendar.file.used"
                    : "studio.calendar.file.gone",
              )}
            </small>
          </span>
          <button
            type="button"
            className="studio-button ghost"
            disabled={busy}
            onClick={() =>
              void work(async () => {
                await forgetCalendar();
                setCalendar(null);
              })
            }
          >
            <Trash2 size={15} aria-hidden="true" />
            {t("studio.calendar.remove")}
          </button>
        </div>
      )}
      <button
        type="button"
        className="studio-button secondary"
        disabled={busy || !native}
        onClick={() =>
          void work(async () =>
            setCalendar(await chooseCalendarFile(t("studio.calendar.kind"))),
          )
        }
      >
        <CalendarDays size={15} aria-hidden="true" />
        {t("studio.calendar.choose")}
      </button>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void work(async () => {
            // The switch at the top may have been moved a moment ago.
            await setProviderMode(cloud);
            setCalendar(await chooseCalendarAddress(address));
            setAddress("");
          });
        }}
      >
        <label htmlFor={addressId}>{t("studio.calendar.address")}</label>
        <div className="studio-input-action">
          <input
            id={addressId}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={address}
            placeholder={t("studio.calendar.address.placeholder")}
            onChange={(event) => setAddress(event.target.value)}
          />
          <button
            type="submit"
            className="studio-button secondary"
            disabled={busy || !native || !address.trim()}
          >
            {t(
              busy && address
                ? "studio.calendar.address.asking"
                : "studio.calendar.address.use",
            )}
          </button>
        </div>
        <p className="studio-key-note">
          <LockKeyhole size={12} aria-hidden="true" />{" "}
          {t("studio.calendar.address.secret")}
        </p>
      </form>
      <div role="status">
        {problem && <p className="studio-notice">{problem}</p>}
      </div>
      <details className="studio-details">
        <summary>{t("studio.calendar.where")}</summary>
        <ul>
          <li>{t("studio.calendar.where.google")}</li>
          <li>{t("studio.calendar.where.outlook")}</li>
          <li>{t("studio.calendar.where.apple")}</li>
        </ul>
      </details>
    </div>
  );
}
