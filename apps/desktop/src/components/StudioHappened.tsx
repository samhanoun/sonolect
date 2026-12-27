import { useLastDictation, waitedMs } from "../dictationSteps";
import { useT } from "../i18n";
import { useLastNotices } from "../lastNotices";

/** How long the last dictation took, and what the bubble said. */
export function Happened() {
  const t = useT();
  const last = useLastDictation((state) => state.last);
  const notices = useLastNotices((state) => state.notices);
  const time = (at: number) =>
    new Date(at).toLocaleTimeString(t.locale, { timeStyle: "short" });
  const seconds = (ms: number) =>
    t("studio.happened.seconds", {
      seconds: (ms / 1000).toLocaleString(t.locale, {
        minimumFractionDigits: 1,
        maximumFractionDigits: ms < 100 ? 2 : 1,
      }),
    });
  return (
    <details className="studio-details studio-happened">
      <summary>{t("studio.happened.title")}</summary>
      {last ? (
        <>
          <h4>
            {t("studio.happened.dictation", {
              time: time(last.at),
            })}
          </h4>
          <dl>
            {last.steps.map(({ step, ms }) => (
              <div key={step}>
                <dt>{t(`studio.happened.step.${step}`)}</dt>
                <dd>{seconds(ms)}</dd>
              </div>
            ))}
            <div className="studio-happened-sum">
              <dt>{t("studio.happened.waited")}</dt>
              <dd>{seconds(waitedMs(last))}</dd>
            </div>
          </dl>
        </>
      ) : (
        <p>{t("studio.happened.none")}</p>
      )}
      <h4>{t("studio.happened.notices")}</h4>
      {notices.length ? (
        <ul>
          {notices.map(({ at, kind, text }) => (
            <li key={`${at}-${kind}`}>
              <time>{time(at)}</time>
              <span>{text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p>{t("studio.happened.notices.none")}</p>
      )}
      <p>{t("studio.happened.kept")}</p>
    </details>
  );
}
