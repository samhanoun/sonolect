import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import type { SavedCapture } from "../captureStorage";
import { languageName, useT, type LocaleKeys, type Translator } from "../i18n";
import {
  LIBRARY_TIMES,
  appChoices,
  languageChoices,
  type Choice,
  type LibraryNarrow,
  type LibraryTime,
} from "../libraryView";
import { sameTag, type TagCount } from "../tags";
import "../styles/tags.css";

const TIME_NAMES: Record<LibraryTime, LocaleKeys> = {
  today: "studio.filters.today",
  week: "studio.filters.week",
  month: "studio.filters.month",
  days: "studio.filters.days",
};

/** So many tags are offered before "All tags". */
const FEW_TAGS = 14;

/** What narrows the library down now, each with the way to take it away. */
function active(
  narrow: LibraryNarrow,
  t: Translator,
): { key: string; name: string; without: LibraryNarrow }[] {
  const { tags = [], app, language, time, from, to } = narrow;
  const without = (...keys: string[]) =>
    Object.fromEntries(
      Object.entries(narrow).filter(([key]) => !keys.includes(key)),
    ) as LibraryNarrow;
  // A date without a time is one of the user's own days.
  const day = (text: string) =>
    new Date(`${text}T12:00`).toLocaleDateString(t.locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  const days =
    from && to
      ? t("studio.filters.fromTo", { from: day(from), to: day(to) })
      : from
        ? t("studio.filters.from", { date: day(from) })
        : to
          ? t("studio.filters.until", { date: day(to) })
          : "";
  const period = time && (time === "days" ? days : t(TIME_NAMES[time]));
  return [
    ...tags.map((tag) => ({
      key: `tag:${tag}`,
      name: `#${tag}`,
      without: {
        ...without("tags"),
        ...(tags.length > 1
          ? { tags: tags.filter((one) => !sameTag(one, tag)) }
          : {}),
      },
    })),
    ...(app ? [{ key: "app", name: app, without: without("app") }] : []),
    ...(language
      ? [
          {
            key: "language",
            name: languageName(language, t.locale, language),
            without: without("language"),
          },
        ]
      : []),
    ...(period
      ? [
          {
            key: "time",
            name: period,
            without: without("time", "from", "to"),
          },
        ]
      : []),
  ];
}

/** The button that opens the filters. */
export function FiltersButton({
  button,
  open,
  count,
  onToggle,
}: {
  button: RefObject<HTMLButtonElement | null>;
  open: boolean;
  count: number;
  onToggle: () => void;
}) {
  const t = useT();
  return (
    <button
      ref={button}
      type="button"
      className="studio-filters-button"
      aria-expanded={open}
      data-active={count > 0}
      onClick={onToggle}
    >
      <SlidersHorizontal size={14} aria-hidden="true" />
      {t("studio.filters.title")}
      {count > 0 && <span>{count.toLocaleString(t.locale)}</span>}
    </button>
  );
}

/** What is chosen, to be taken away one by one. */
export function FilterChips({
  narrow,
  onChange,
  button,
}: {
  narrow: LibraryNarrow;
  onChange: (narrow: LibraryNarrow) => void;
  /** The button of the filters: it has the focus after the last chip. */
  button: RefObject<HTMLButtonElement | null>;
}) {
  const t = useT();
  const chips = active(narrow, t);
  const list = useRef<HTMLDivElement>(null);
  /** The place of the chip that was just taken away. */
  const gone = useRef<number>(undefined);
  // With it went the focus: the one that took its place has it now.
  useEffect(() => {
    const at = gone.current;
    if (at === undefined) return;
    gone.current = undefined;
    const left = list.current?.querySelectorAll<HTMLElement>("[data-chip]");
    (left?.[Math.min(at, left.length - 1)] ?? button.current)?.focus();
  });
  if (!chips.length) return null;
  return (
    <div
      ref={list}
      className="studio-filter-chips"
      role="group"
      aria-label={t("studio.filters.active")}
    >
      {chips.map(({ key, name, without }, index) => (
        <button
          key={key}
          type="button"
          data-chip={key}
          aria-label={t("studio.filters.remove", { name })}
          title={t("studio.filters.remove", { name })}
          onClick={() => {
            gone.current = index;
            onChange(without);
          }}
        >
          <span dir="auto">{name}</span>
          <X size={12} aria-hidden="true" />
        </button>
      ))}
      {chips.length > 1 && (
        <button
          type="button"
          className="studio-link muted"
          onClick={() => {
            gone.current = 0;
            onChange({});
          }}
        >
          {t("studio.filters.clear")}
        </button>
      )}
    </div>
  );
}

function Select({
  label,
  any,
  value,
  choices,
  name,
  onChange,
}: {
  label: string;
  any: string;
  value: string | undefined;
  choices: readonly Choice[];
  name: (value: string) => string;
  onChange: (value: string | undefined) => void;
}) {
  const t = useT();
  return (
    <label>
      {label}
      <select
        value={value ?? ""}
        disabled={!choices.length}
        onChange={(event) => onChange(event.target.value || undefined)}
      >
        <option value="">{any}</option>
        {choices.map((one) => (
          <option key={one.value} value={one.value}>
            {name(one.value)} ({one.count.toLocaleString(t.locale)})
          </option>
        ))}
      </select>
    </label>
  );
}

/** Tags, app, language and time: all of them together with the search. */
export function FiltersPanel({
  captures,
  tags,
  narrow,
  onChange,
  onManage,
  onClose,
}: {
  captures: readonly SavedCapture[];
  /** Those on recordings. */
  tags: readonly TagCount[];
  narrow: LibraryNarrow;
  onChange: (narrow: LibraryNarrow) => void;
  onManage: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const [allTags, setAllTags] = useState(false);
  const apps = useMemo(() => appChoices(captures), [captures]);
  const languages = useMemo(() => languageChoices(captures), [captures]);
  const { tags: chosen = [] } = narrow;
  const change = (changes: {
    [Key in keyof LibraryNarrow]?: LibraryNarrow[Key] | undefined;
  }) =>
    onChange(
      Object.fromEntries(
        Object.entries({ ...narrow, ...changes }).filter(
          ([, value]) =>
            value !== undefined && !(Array.isArray(value) && !value.length),
        ),
      ) as LibraryNarrow,
    );
  const isChosen = (tag: string) => chosen.some((one) => sameTag(one, tag));
  const shown = allTags
    ? tags
    : tags.filter(({ tag }, index) => index < FEW_TAGS || isChosen(tag));
  return (
    <div
      className="studio-library-panel studio-filters"
      role="group"
      aria-label={t("studio.filters.title")}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div className="studio-filters-tags">
        <span id="filters-tags">{t("studio.tags.title")}</span>
        {tags.length ? (
          <div
            className="studio-tag-pills"
            role="group"
            aria-labelledby="filters-tags"
          >
            {shown.map(({ tag, count }) => (
              <button
                key={tag}
                type="button"
                aria-pressed={isChosen(tag)}
                onClick={() =>
                  change({
                    tags: isChosen(tag)
                      ? chosen.filter((one) => !sameTag(one, tag))
                      : [...chosen, tag],
                  })
                }
              >
                <span dir="auto">{tag}</span>{" "}
                <small>{count.toLocaleString(t.locale)}</small>
              </button>
            ))}
            {shown.length < tags.length && (
              <button
                type="button"
                className="studio-link"
                onClick={() => setAllTags(true)}
              >
                {t.count("studio.tags.all", tags.length)}
              </button>
            )}
            <button
              type="button"
              className="studio-link muted"
              onClick={onManage}
            >
              {t("studio.tags.manage")}
            </button>
          </div>
        ) : (
          <p>{t("studio.tags.none")}</p>
        )}
      </div>
      <Select
        label={t("studio.filters.app")}
        any={t("studio.filters.anyApp")}
        value={narrow.app}
        choices={apps}
        name={(app) => app}
        onChange={(app) => change({ app })}
      />
      <Select
        label={t("studio.common.language")}
        any={t("studio.filters.anyLanguage")}
        value={narrow.language}
        choices={languages}
        name={(code) => languageName(code, t.locale, code)}
        onChange={(language) => change({ language })}
      />
      <label>
        {t("studio.filters.time")}
        <select
          value={narrow.time ?? ""}
          onChange={(event) => {
            const time = (event.target.value || undefined) as
              LibraryTime | undefined;
            change({
              time,
              ...(time === "days" ? {} : { from: undefined, to: undefined }),
            });
          }}
        >
          <option value="">{t("studio.filters.anyTime")}</option>
          {LIBRARY_TIMES.map((time) => (
            <option key={time} value={time}>
              {t(TIME_NAMES[time])}
            </option>
          ))}
        </select>
      </label>
      {narrow.time === "days" && (
        <>
          <label>
            {t("studio.filters.firstDay")}
            <input
              type="date"
              value={narrow.from ?? ""}
              max={narrow.to}
              onChange={(event) =>
                change({ from: event.target.value || undefined })
              }
            />
          </label>
          <label>
            {t("studio.filters.lastDay")}
            <input
              type="date"
              value={narrow.to ?? ""}
              min={narrow.from}
              onChange={(event) =>
                change({ to: event.target.value || undefined })
              }
            />
          </label>
        </>
      )}
    </div>
  );
}
