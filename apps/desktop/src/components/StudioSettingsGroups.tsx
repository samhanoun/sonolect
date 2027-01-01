import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Search, X } from "lucide-react";
import { isTauriRuntime, isWindowsPlatform } from "../desktopNative";
import { find, findAlmost, prepare } from "../findText";
import { useT, type Translator } from "../i18n";
import { lightUp } from "../lightUp";
import {
  GROUP_TEXTS,
  SETTINGS_GROUPS,
  findOnPage,
  settingsHere,
  type SettingEntry,
  type SettingsGroup,
} from "../settingsIndex";
import {
  askForSetting,
  rememberGroup,
  takeTarget,
  useSettingsPage,
} from "../settingsPage";
import { useSyncView } from "../sync/useSync";
import { useActiveOption } from "./useActiveOption";
import "../styles/settings.css";

/** A setting that is still being loaded gets this long to appear. */
const WAIT_MS = 100;
const WAITS = 15;

const headingId = (group: SettingsGroup) => `settings-${group}`;

/** The settings of this computer, as the search names them. */
export function useSettingEntries() {
  const t = useT();
  const sync = useSyncView().available;
  return useMemo(
    () =>
      settingsHere({
        windows: isWindowsPlatform(),
        app: isTauriRuntime(),
        sync,
      }).map((entry) => namedSetting(entry, t)),
    [sync, t],
  );
}

function namedSetting(entry: SettingEntry, t: Translator) {
  const group = t(GROUP_TEXTS[entry.group].title);
  const card = t(entry.card);
  const title = t(entry.label ?? entry.card);
  return {
    id: entry.id,
    entry,
    title,
    where:
      title === group
        ? ""
        : entry.label && card !== group
          ? `${group} · ${card}`
          : group,
    words: [group, card, ...(entry.words ?? []).map((key) => t(key))].join(" "),
  };
}

const CONTROL =
  "input:not(:disabled),select:not(:disabled),textarea:not(:disabled),button:not(:disabled),summary";

/** Brings `found` into view and lights it up. */
function show(found: HTMLElement, whole: boolean) {
  for (let part: HTMLElement | null = found; part; part = part.parentElement)
    if (part instanceof HTMLDetailsElement) part.open = true;
  found.scrollIntoView({ block: whole ? "start" : "center" });
  lightUp(found);
}

/** Puts the focus on `found`. False while it cannot be used yet. */
function focusOn(found: HTMLElement, whole: boolean): boolean {
  const control = found.matches(CONTROL)
    ? found
    : found.querySelector<HTMLElement>(whole ? "h3" : CONTROL);
  // A heading takes the focus only here, and not by Tab.
  if (whole && control) control.tabIndex = -1;
  control?.focus({ preventScroll: true });
  return control !== null;
}

/** Shows a setting, and its card until the setting is there. */
function showSetting({ card, label }: SettingEntry, t: Translator) {
  let shown: HTMLElement | undefined;
  let focused = false;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  const look = (left: number) => {
    const place = findOnPage(document, t(card), label && t(label));
    if (place && place.found !== shown) {
      shown = place.found;
      focused = false;
      show(shown, shown === place.card);
    }
    if (place && !focused) focused = focusOn(place.found, !label);
    const there = focused && (!label || place?.found !== place?.card);
    if (!there && left) waiting = setTimeout(() => look(left - 1), WAIT_MS);
  };
  look(WAITS);
  return () => clearTimeout(waiting);
}

/** The field that finds a setting by its words. */
function SettingsSearch({ onChoose }: { onChoose: (id: string) => void }) {
  const t = useT();
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const entries = useSettingEntries();
  const prepared = useMemo(() => prepare(entries), [entries]);
  const found = useMemo(() => {
    if (!query.trim()) return [];
    const exact = find(prepared, query);
    return exact.length ? exact : findAlmost(prepared, query);
  }, [prepared, query]);
  const { active, point, optionId, move } = useActiveOption(
    found.length,
    query,
    `${id}-option`,
  );
  const shown = open && query.trim() !== "";
  const choose = (setting: (typeof found)[number] | undefined) => {
    if (!setting) return;
    setOpen(false);
    onChoose(setting.id);
  };
  return (
    <div
      className="studio-settings-search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <Search size={15} aria-hidden="true" />
      <input
        type="text"
        role="combobox"
        aria-label={t("studio.settings.search")}
        placeholder={t("studio.settings.search.placeholder")}
        aria-expanded={shown}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={
          shown && found.length ? optionId(active) : undefined
        }
        autoComplete="off"
        spellCheck={false}
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && query) {
            // The first Esc empties the field, and does nothing else.
            event.stopPropagation();
            setQuery("");
          } else if (event.key === "Enter") {
            event.preventDefault();
            choose(found[active]);
          } else if (shown) move(event);
          else if (event.key === "ArrowDown") setOpen(true);
        }}
      />
      {query && (
        <button
          type="button"
          aria-label={t("studio.settings.search.clear")}
          onClick={(event) => {
            setQuery("");
            event.currentTarget.parentElement?.querySelector("input")?.focus();
          }}
        >
          <X size={14} />
        </button>
      )}
      <div
        className="studio-settings-results"
        hidden={!shown}
        // The focus stays in the field while the mouse chooses.
        onMouseDown={(event) => event.preventDefault()}
      >
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label={t("studio.settings.search")}
        >
          {found.map((setting, index) => (
            <li
              key={setting.id}
              id={optionId(index)}
              role="option"
              data-setting={setting.id}
              aria-selected={index === active}
              onMouseMove={() => point(index)}
              onClick={() => choose(setting)}
            >
              <span>{setting.title}</span>
              {setting.where && <small>{setting.where}</small>}
            </li>
          ))}
        </ul>
        <p
          role="status"
          className={found.length ? "studio-settings-count" : ""}
        >
          {shown &&
            (found.length
              ? t.count("studio.settings.search.found", found.length)
              : t("studio.settings.search.none", { query: query.trim() }))}
        </p>
      </div>
    </div>
  );
}

/**
 * All cards of the settings, one group after the other, with a list of the
 * groups beside them that follows the page. One long page keeps the search of
 * the eye working; the list and the field above it make it short.
 */
export function StudioSettingsGroups({
  groups,
}: {
  groups: Record<SettingsGroup, ReactNode>;
}) {
  const t = useT();
  const [current, setCurrent] = useState(
    () => useSettingsPage.getState().group,
  );
  const target = useSettingsPage((state) => state.target);
  const body = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLElement>(null);
  /** A group that was chosen stays the current one until the user scrolls. */
  const chosen = useRef(true);
  const stopLooking = useRef<() => void>(undefined);

  const go = useCallback((group: SettingsGroup) => {
    chosen.current = true;
    setCurrent(group);
    const main = body.current?.closest(".studio-main");
    if (group === SETTINGS_GROUPS[0]) main?.scrollTo({ top: 0 });
    else
      document
        .getElementById(headingId(group))
        ?.parentElement?.scrollIntoView({ block: "start" });
  }, []);

  useLayoutEffect(() => {
    const main = body.current?.closest(".studio-main");
    go(useSettingsPage.getState().group);
    // The next page starts at its top, not where this one was left.
    return () => main?.scrollTo({ top: 0 });
  }, [go]);

  useEffect(() => {
    if (target === null) return;
    // Once the page stands: opening it goes to the group used last first.
    const timer = setTimeout(() => {
      const id = takeTarget();
      const entry = settingsHere({ windows: true, app: true, sync: true }).find(
        (one) => one.id === id,
      );
      if (!entry) return;
      chosen.current = true;
      setCurrent(entry.group);
      rememberGroup(entry.group);
      stopLooking.current?.();
      stopLooking.current = showSetting(entry, t);
    });
    return () => clearTimeout(timer);
  }, [target, t]);
  useEffect(() => () => stopLooking.current?.(), []);

  useEffect(() => {
    const main = body.current?.closest<HTMLElement>(".studio-main");
    if (!main) return;
    let frame = 0;
    const follow = () => {
      frame = 0;
      if (chosen.current) return;
      const top = main.getBoundingClientRect().top + 140;
      const passed = SETTINGS_GROUPS.filter(
        (group) =>
          (document.getElementById(headingId(group))?.getBoundingClientRect()
            .top ?? Infinity) <= top,
      );
      const atEnd = main.scrollTop + main.clientHeight >= main.scrollHeight - 2;
      const now = atEnd
        ? SETTINGS_GROUPS.at(-1)!
        : (passed.at(-1) ?? SETTINGS_GROUPS[0]);
      setCurrent(now);
      rememberGroup(now);
    };
    const scrolled = () => {
      frame ||= requestAnimationFrame(follow);
    };
    const byHand = () => {
      chosen.current = false;
    };
    main.addEventListener("scroll", scrolled, { passive: true });
    const hands = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
    for (const hand of hands)
      main.addEventListener(hand, byHand, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(frame);
      main.removeEventListener("scroll", scrolled);
      for (const hand of hands)
        main.removeEventListener(hand, byHand, { capture: true });
    };
  }, []);

  // In a narrow window the groups are a row that scrolls sideways.
  useEffect(() => {
    const row = list.current;
    const button = row?.querySelector<HTMLElement>("[aria-current]");
    if (row && button && row.scrollWidth > row.clientWidth)
      row.scrollTo({
        left: button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2,
      });
  }, [current]);

  return (
    <div className="studio-settings">
      <div className="studio-settings-side">
        <SettingsSearch onChoose={askForSetting} />
        <nav aria-label={t("studio.settings.groups")} ref={list}>
          {SETTINGS_GROUPS.map((group) => (
            <button
              key={group}
              type="button"
              aria-current={group === current ? "true" : undefined}
              data-settings-group={group}
              onClick={() => {
                go(group);
                rememberGroup(group);
                document
                  .getElementById(headingId(group))
                  ?.focus({ preventScroll: true });
              }}
            >
              {t(GROUP_TEXTS[group].title)}
            </button>
          ))}
        </nav>
      </div>
      <div className="studio-settings-body" ref={body}>
        {SETTINGS_GROUPS.map((group) => (
          // No region of its own: the cards in it are the regions.
          <div key={group} className="studio-settings-group">
            <h2 id={headingId(group)} tabIndex={-1}>
              {t(GROUP_TEXTS[group].title)}
            </h2>
            <p className="studio-muted">{t(GROUP_TEXTS[group].hint)}</p>
            {groups[group]}
          </div>
        ))}
      </div>
    </div>
  );
}
