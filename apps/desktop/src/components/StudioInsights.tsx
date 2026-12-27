import { useDeferredValue, useMemo, useState } from "react";
import { ChartNoAxesColumn, Trash2 } from "lucide-react";
import type { SavedCapture } from "../captureStorage";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { languageName, useT, type LocaleKeys, type Translator } from "../i18n";
import {
  INSIGHT_PERIODS,
  TYPING_SPEEDS,
  buildInsights,
  busiest,
  dictationStreak,
  groupDays,
  isDictated,
  openingWords,
  topWords,
  type InsightPeriod,
  type InsightSpan,
  type Share,
} from "../insights";
import { timeSpan } from "../lib/format";
import { localizeNativeMessage } from "../nativeMessages";
import { nativeProviderCall } from "../providerSettings";
import { useDesktopStore } from "../store/appStore";
import { forgetUsage, useUsage } from "../usage";
import { useModelThatHears } from "./useSpeechModel";

const PERIOD_NAMES: Record<InsightPeriod, LocaleKeys> = {
  7: "studio.insights.period7",
  30: "studio.insights.period30",
  90: "studio.insights.period90",
  365: "studio.insights.period365",
  0: "studio.insights.periodAll",
};

const number = (value: number, t: Translator) => value.toLocaleString(t.locale);

function spanName({ span, atMs }: InsightSpan, t: Translator): string {
  const date = new Date(atMs);
  if (span === "month")
    return date.toLocaleDateString(t.locale, {
      month: "long",
      year: "numeric",
    });
  const day = date.toLocaleDateString(t.locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return span === "week" ? t("studio.insights.weekOf", { date: day }) : day;
}

/** Monday first, as `Insights.weekdays` has them. */
function weekdayName(
  index: number,
  t: Translator,
  weekday: "long" | "narrow" = "long",
) {
  // The first of January 2024 was a Monday.
  return new Date(2024, 0, 1 + index).toLocaleDateString(t.locale, { weekday });
}

const hourName = (hour: number, t: Translator) =>
  new Date(2024, 0, 1, hour).toLocaleTimeString(t.locale, { hour: "numeric" });

type Column = {
  key: number;
  /** What it is, for the line above the chart and for the table. */
  name: string;
  words: number;
  /** Written under the column. */
  mark?: string;
};

/** Words over time. The table says the same in figures. */
function Columns({
  title,
  what,
  columns,
}: {
  title: string;
  /** What each column is, as the head of the table. */
  what: string;
  columns: Column[];
}) {
  const t = useT();
  const [pointed, setPointed] = useState<number>();
  const most = Math.max(1, ...columns.map(({ words }) => words));
  const shown = columns.find(({ key }) => key === pointed);
  const marked = columns.some(({ mark }) => mark !== undefined);
  return (
    <section className="studio-card studio-library-chart">
      <h2>{title}</h2>
      <p className="studio-library-chart-value">
        {shown
          ? `${shown.name}: ${t.count("studio.insights.wordCount", shown.words)}`
          : t("studio.insights.most", { count: number(most, t) })}
      </p>
      <div
        className="studio-library-columns"
        aria-hidden="true"
        onPointerLeave={() => setPointed(undefined)}
      >
        {columns.map(({ key, words, mark }) => (
          <div
            key={key}
            className={key === pointed ? "pointed" : ""}
            onPointerEnter={() => setPointed(key)}
          >
            <span>
              {words > 0 && (
                <i
                  style={{ height: `${Math.max(1.5, (words / most) * 100)}%` }}
                />
              )}
            </span>
            {marked && <small>{mark}</small>}
          </div>
        ))}
      </div>
      {!marked && columns.length > 1 && (
        <div className="studio-library-chart-ends" aria-hidden="true">
          <span>{columns[0]?.name}</span>
          <span>{columns.at(-1)?.name}</span>
        </div>
      )}
      <details className="studio-library-table">
        <summary>{t("studio.insights.asTable")}</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">{what}</th>
              <th scope="col">{t("studio.insights.words")}</th>
            </tr>
          </thead>
          <tbody>
            {columns.map(({ key, name, words }) => (
              <tr key={key}>
                <th scope="row">{name}</th>
                <td>{number(words, t)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

const MOST_SHARES = 8;

function Shares({
  title,
  shares,
  empty,
  note,
}: {
  title: string;
  shares: Share[];
  empty: string;
  note?: string | undefined;
}) {
  const t = useT();
  const rest = shares.slice(MOST_SHARES);
  const listed = rest.length
    ? [
        ...shares.slice(0, MOST_SHARES),
        {
          name: t("studio.insights.others"),
          words: rest.reduce((total, { words }) => total + words, 0),
          dictations: rest.reduce(
            (total, { dictations }) => total + dictations,
            0,
          ),
        },
      ]
    : shares;
  const most = Math.max(1, ...listed.map(({ words }) => words));
  return (
    <section className="studio-card studio-library-chart">
      <h2>{title}</h2>
      {listed.length ? (
        <ul className="studio-library-shares">
          {listed.map(({ name, words, dictations }) => (
            <li key={name}>
              <span dir="auto">{name}</span>
              <span>
                {t.count("studio.insights.wordCount", words)} ·{" "}
                {t.count("studio.insights.dictationCount", dictations)}
              </span>
              <i
                aria-hidden="true"
                style={{ width: `${Math.max(0.5, (words / most) * 100)}%` }}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p>{empty}</p>
      )}
      {note && <p>{note}</p>}
    </section>
  );
}

function Figure({
  name,
  value,
  note,
  before,
}: Record<"name" | "value" | "note", string> & {
  /** The same for the days before, to compare. */
  before?: string | undefined;
}) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>
        <strong>{value}</strong>
        <span>{note}</span>
        {before && <span>{before}</span>}
      </dd>
    </div>
  );
}

/** What stands out in the period: the words, the day and the longest one. */
function LookBack({
  captures,
  period,
  busiestDay,
  busiestHour,
  longest,
}: {
  captures: SavedCapture[];
  period: InsightPeriod;
  busiestDay: string | undefined;
  busiestHour: string | undefined;
  longest: SavedCapture | undefined;
}) {
  const t = useT();
  const words = useMemo(
    () => topWords(captures, { period }),
    [captures, period],
  );
  return (
    <section className="studio-card studio-library-lookback">
      <h2>{t("studio.insights.lookBack")}</h2>
      <dl>
        {words.length > 0 && (
          <div>
            <dt>{t("studio.insights.topWords")}</dt>
            <dd>
              <ul>
                {words.map(({ word, count }) => (
                  <li key={word}>
                    <span dir="auto">{word}</span>{" "}
                    <small>{t.count("studio.insights.times", count)}</small>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
        {busiestDay && (
          <div>
            <dt>{t("studio.insights.busiestDay")}</dt>
            <dd>{busiestDay}</dd>
          </div>
        )}
        {busiestHour && (
          <div>
            <dt>{t("studio.insights.busiestHour")}</dt>
            <dd>{busiestHour}</dd>
          </div>
        )}
        {longest && (
          <div>
            <dt>{t("studio.insights.longest")}</dt>
            <dd dir="auto">
              {timeSpan(longest.durationMs, t.locale)} · {openingWords(longest)}
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}

/** That the numbers stay, since when they are counted, and how they go. */
function KeptNumbers({ sinceMs }: { sinceMs: number | undefined }) {
  const t = useT();
  const [problem, setProblem] = useState("");
  return (
    <div className="studio-library-numbers">
      <p>
        {t("studio.insights.stay")}
        {sinceMs !== undefined &&
          ` ${t("studio.insights.since", {
            date: new Date(sinceMs).toLocaleDateString(t.locale, {
              dateStyle: "long",
            }),
          })}`}
      </p>
      <button
        type="button"
        className="studio-button ghost"
        onClick={() => {
          if (!window.confirm(t("studio.insights.confirmForget"))) return;
          setProblem("");
          void forgetUsage(nativeProviderCall).catch((error: unknown) =>
            setProblem(
              localizeNativeMessage(
                error instanceof Error ? error.message : String(error),
                t,
              ),
            ),
          );
        }}
      >
        <Trash2 size={14} aria-hidden="true" />
        {t("studio.insights.forget")}
      </button>
      {problem && (
        <p className="studio-notice" role="status">
          {problem}
        </p>
      )}
    </div>
  );
}

/**
 * What the user dictated, in figures. Counted here: the numbers stay when a
 * recording is deleted, its text does not.
 */
export function StudioInsights({ captures }: { captures: SavedCapture[] }) {
  const t = useT();
  const [period, setPeriod] = useState<InsightPeriod>(30);
  const typingSpeed = useDictationSettings((state) => state.typingSpeed);
  const usage = useUsage((state) => state.usage);
  // The button answers at once, the figures follow.
  const counted = useDeferredValue(period);
  const insights = useMemo(
    () => buildInsights(captures, { period: counted, typingSpeed, usage }),
    [captures, counted, typingSpeed, usage],
  );
  const streak = useMemo(
    () => dictationStreak(captures, new Date(), usage),
    [captures, usage],
  );
  const any = useMemo(
    () =>
      usage ? Object.keys(usage.days).length > 0 : captures.some(isDictated),
    [captures, usage],
  );
  const { before } = insights;
  const spans = groupDays(insights.days);
  const bestDay = busiest(insights.days.map(({ words }) => words));
  const bestHour = busiest(insights.hours);
  const counting = (shares: Share[]) =>
    shares.reduce((total, { dictations }) => total + dictations, 0);
  const known = counting(insights.apps);
  const withLanguage = counting(insights.languages);
  const withoutLanguage = insights.dictations - withLanguage;
  const model = useModelThatHears();

  return (
    <div className="studio-page">
      <div className="studio-page-heading">
        <div>
          <p className="studio-eyebrow">{t("studio.insights.eyebrow")}</p>
          <h1>{t("studio.insights.title")}</h1>
          <p>{t("studio.insights.subtitle")}</p>
        </div>
      </div>
      {!any ? (
        <div className="studio-empty">
          <ChartNoAxesColumn size={38} aria-hidden="true" />
          <h3>{t("studio.insights.emptyTitle")}</h3>
          <p>
            {usage?.sinceMs === undefined
              ? t("studio.insights.emptyBody")
              : t("studio.insights.emptySince", {
                  date: new Date(usage.sinceMs).toLocaleDateString(t.locale, {
                    dateStyle: "long",
                  }),
                })}
          </p>
          <button
            type="button"
            className="studio-button"
            onClick={() =>
              useDesktopStore.getState().setActiveView("transcribe")
            }
          >
            {t("studio.library.createFirst")}
          </button>
        </div>
      ) : (
        <>
          <div className="studio-library-tools">
            <div
              className="studio-library-filters"
              role="group"
              aria-label={t("studio.insights.period")}
            >
              {INSIGHT_PERIODS.map((one) => (
                <button
                  key={one}
                  type="button"
                  aria-pressed={period === one}
                  onClick={() => setPeriod(one)}
                >
                  {t(PERIOD_NAMES[one])}
                </button>
              ))}
            </div>
          </div>
          <dl className="studio-library-figures">
            <Figure
              name={t("studio.insights.words")}
              value={number(insights.words, t)}
              note={t.count(
                "studio.insights.inDictations",
                insights.dictations,
              )}
              before={
                before &&
                (counted === 7
                  ? t("studio.insights.weekBefore", {
                      count: number(before.words, t),
                    })
                  : t("studio.insights.before", {
                      count: number(before.words, t),
                      days: counted,
                    }))
              }
            />
            <Figure
              name={t("studio.insights.speaking")}
              value={timeSpan(insights.speakingMs, t.locale)}
              note={
                insights.wordsPerMinute
                  ? t("studio.insights.perMinute", {
                      count: number(insights.wordsPerMinute, t),
                    })
                  : t("studio.insights.tooLittle")
              }
            />
            <Figure
              name={t("studio.insights.saved")}
              value={timeSpan(insights.savedMs, t.locale)}
              note={t("studio.insights.savedNote", { speed: typingSpeed })}
            />
            <Figure
              name={t("studio.insights.streak")}
              value={t.count("studio.insights.dayCount", streak.current)}
              note={t.count("studio.insights.longestStreak", streak.longest)}
            />
          </dl>
          <Columns
            title={t("studio.insights.overTime")}
            what={t("studio.insights.when")}
            columns={spans.map((one) => ({
              key: one.atMs,
              name: spanName(one, t),
              words: one.words,
            }))}
          />
          <div className="studio-library-charts">
            <Shares
              title={t("studio.insights.byApp")}
              shares={insights.apps}
              empty={t("studio.insights.noApps")}
              note={
                known && known < insights.dictations
                  ? t.count(
                      "studio.insights.appUnknown",
                      insights.dictations - known,
                    )
                  : undefined
              }
            />
            <Shares
              title={t("studio.insights.byLanguage")}
              shares={insights.languages.map((share) => ({
                ...share,
                name: languageName(share.name, t.locale, share.name),
              }))}
              empty={t("studio.insights.noLanguages")}
              note={[
                withLanguage > 0 &&
                  withoutLanguage > 0 &&
                  t.count("studio.insights.languageUnknown", withoutLanguage),
                withoutLanguage > 0 &&
                  model?.takesHints === false &&
                  t("studio.insights.languageUntold"),
              ]
                .filter(Boolean)
                .join(" ")}
            />
            <Columns
              title={t("studio.insights.byWeekday")}
              what={t("studio.insights.weekday")}
              columns={insights.weekdays.map((words, index) => ({
                key: index,
                name: weekdayName(index, t),
                words,
                mark: weekdayName(index, t, "narrow"),
              }))}
            />
            <Columns
              title={t("studio.insights.byHour")}
              what={t("studio.insights.hour")}
              columns={insights.hours.map((words, hour) => ({
                key: hour,
                name: hourName(hour, t),
                words,
                mark: hour % 6 === 0 ? String(hour) : "",
              }))}
            />
          </div>
          {insights.words > 0 && (
            <LookBack
              captures={captures}
              period={counted}
              busiestDay={
                bestDay === undefined
                  ? undefined
                  : `${spanName({ ...insights.days[bestDay]!, span: "day" }, t)} · ${t.count("studio.insights.wordCount", insights.days[bestDay]!.words)}`
              }
              busiestHour={
                bestHour === undefined
                  ? undefined
                  : t("studio.insights.fromTo", {
                      from: hourName(bestHour, t),
                      to: hourName((bestHour + 1) % 24, t),
                    })
              }
              longest={insights.longest}
            />
          )}
          <div className="studio-library-typing">
            <label>
              {t("studio.insights.typing")}
              <select
                aria-label={t("studio.insights.typing")}
                value={typingSpeed}
                onChange={(event) =>
                  changeDictationSettings({
                    typingSpeed: Number(event.target.value),
                  })
                }
              >
                {TYPING_SPEEDS.map((speed) => (
                  <option key={speed} value={speed}>
                    {t("studio.insights.typingSpeed", { count: speed })}
                  </option>
                ))}
              </select>
            </label>
            <p>{t("studio.insights.howCounted")}</p>
          </div>
          {usage && <KeptNumbers sinceMs={usage.sinceMs} />}
        </>
      )}
    </div>
  );
}
