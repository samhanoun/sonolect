import {
  Activity,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { isTauriRuntime, isWindowsPlatform } from "../desktopNative";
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
  onGroupOpened,
  rememberGroup,
  takeTarget,
  useSettingsPage,
} from "../settingsPage";
import { useSyncView } from "../sync/useSync";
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
  return control !== null && document.activeElement === control;
}

/** Shows a setting, and its card until the setting is there. */
function showSetting({ card, label, within }: SettingEntry, t: Translator) {
  let shown: HTMLElement | undefined;
  let focused = false;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  const look = (left: number) => {
    const place = findOnPage(
      document,
      t(card),
      [label, within].flatMap((words) => (words ? [t(words)] : [])),
    );
    if (place && !place.card.checkVisibility()) {
      // Its page is still on its way.
      if (left) waiting = setTimeout(() => look(left - 1), WAIT_MS);
      return;
    }
    if (place && place.found !== shown) {
      shown = place.found;
      focused = false;
      show(shown, shown === place.card);
    }
    if (place && !focused) focused = focusOn(place.found, !label);
    const there = focused && place?.exact;
    if (!there && left) waiting = setTimeout(() => look(left - 1), WAIT_MS);
  };
  look(WAITS);
  return () => clearTimeout(waiting);
}

/**
 * The pages of the settings, one in sight at a time. The others keep what was
 * typed in them, and do nothing until they are opened.
 */
export function StudioSettingsGroups({
  pages,
}: {
  pages: Record<SettingsGroup, ReactNode>;
}) {
  const t = useT();
  const { group: current, target } = useSettingsPage();
  const body = useRef<HTMLDivElement>(null);
  const stopLooking = useRef<() => void>(undefined);

  const toTop = useCallback(
    () => body.current?.closest(".studio-main")?.scrollTo({ top: 0 }),
    [],
  );
  useLayoutEffect(() => {
    toTop();
  }, [current, toTop]);

  useEffect(
    () =>
      onGroupOpened((group) => {
        // What was looked for on another page is not wanted any more.
        stopLooking.current?.();
        // Once it is in sight.
        requestAnimationFrame(() => {
          toTop();
          document
            .getElementById(headingId(group))
            ?.focus({ preventScroll: true });
        });
      }),
    [toTop],
  );

  useEffect(() => {
    if (target === null) return;
    // Once the page stands.
    const timer = setTimeout(() => {
      const id = takeTarget();
      const entry = settingsHere({ windows: true, app: true, sync: true }).find(
        (one) => one.id === id,
      );
      if (!entry) return;
      // The page has to stand before something on it can be brought into view.
      flushSync(() => rememberGroup(entry.group));
      stopLooking.current?.();
      stopLooking.current = showSetting(entry, t);
    });
    return () => clearTimeout(timer);
  }, [target, t]);
  useEffect(() => () => stopLooking.current?.(), []);

  return (
    <div ref={body}>
      {SETTINGS_GROUPS.map((group) => (
        <Activity key={group} mode={group === current ? "visible" : "hidden"}>
          {/* No region of its own: the cards in it are the regions. */}
          <div className="studio-settings-group">
            <header>
              <h2 id={headingId(group)} tabIndex={-1}>
                {t(GROUP_TEXTS[group].title)}
              </h2>
              <p>{t(GROUP_TEXTS[group].hint)}</p>
            </header>
            {pages[group]}
          </div>
        </Activity>
      ))}
    </div>
  );
}
