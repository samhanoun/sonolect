import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import {
  hooksAvailable,
  isMacPlatform,
  isTauriRuntime,
  setRecordingShortcut,
  tryShortcut,
  type ShortcutState,
} from "../desktopNative";
import { displayAccelerator } from "../dictationBubble";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import type { TapToLock } from "../holdOrTap";
import { useT, type LocaleKeys } from "../i18n";
import { askForSetting } from "../settingsPage";
import { shortcutTroubleSeen, useShortcutTrouble } from "../shortcutTrouble";
import {
  EXTRA_ACTIONS,
  MOST_COMBINATIONS,
  SHORTCUT_ACTIONS,
  combinationsOf,
  createShortcutRecorder,
  findShortcutConflict,
  shortcutKeyNames,
  shortcutRefusal,
  shortcutWarning,
  suggestExtra,
  suggestShortcut,
  transformOf,
  transformUse,
  type ExtraAction,
  type ShortcutAction,
  type ShortcutUse,
} from "../shortcuts";
import { useDesktopStore } from "../store/appStore";
import { transformName } from "../transforms";
import { OptionalShortcut } from "./OptionalShortcut";
import { StudioHoldTime } from "./StudioHoldTime";
import "../styles/keys.css";

const LABELS: Record<ShortcutAction | ExtraAction, LocaleKeys> = {
  toggle: "studio.settings.shortcutToggle",
  pushToTalk: "studio.settings.shortcutHold",
  cancel: "studio.settings.shortcutCancel",
  commandPalette: "studio.settings.shortcutNav",
  pasteLast: "studio.tray.pasteLast",
  copyLast: "studio.tray.copyLast",
  retryFailed: "studio.tray.retryFailed",
  undoCancel: "studio.tray.undoCancel",
  recordCall: "studio.tray.recordCall",
  assistant: "studio.tray.ask",
  nextLanguage: "studio.shortcuts.nextLanguage",
  notesWindow: "studio.tray.notes",
};
/** When a shortcut works that does not always do so. */
const LIMITS: Partial<Record<ShortcutAction, LocaleKeys>> = {
  cancel: "studio.shortcuts.cancelWhen",
  commandPalette: "studio.shortcuts.navWhen",
};
const TAPS: readonly TapToLock[] = ["tap", "doubleTap", "off"];

/** The combination being recorded: the `index`th of `action`. */
type Slot = { action: ShortcutAction; index: number };
/** What is said about a row, or about all of them. */
type Notice = { text: string; action?: ShortcutAction; suggest?: Slot };

/** What a combination is used for, in words. */
export function useShortcutName() {
  const t = useT();
  const own = useDictationSettings((state) => state.transforms);
  return (use: ShortcutUse): string => {
    const id = transformOf(use);
    return id === undefined
      ? t(LABELS[use as ShortcutAction | ExtraAction])
      : (transformName(id, own, t) ?? id);
  };
}

export function useKeysText() {
  const t = useT();
  const names = shortcutKeyNames(t);
  return (accelerator: string) =>
    displayAccelerator(accelerator, isMacPlatform(), names);
}

export function StateTag({ state }: { state: ShortcutState | undefined }) {
  const t = useT();
  if (!state) return null;
  return (
    <span className={`studio-tag ${state === "works" ? "green" : "amber"}`}>
      {t(`studio.shortcuts.${state}`)}
    </span>
  );
}

/**
 * Calls `onKeys` with every combination pressed while `slot` waits for one.
 * The shortcuts do nothing meanwhile, and no key reaches the page.
 */
export function useRecordedKeys<Place extends { action: string }>(
  slot: Place | null,
  onKeys: (slot: Place, accelerator: string) => Promise<void>,
  onLeave: () => void,
) {
  const handlers = useRef({ onKeys, onLeave });
  useEffect(() => {
    handlers.current = { onKeys, onLeave };
  });
  useEffect(() => {
    if (!slot) return;
    const { setShortcutsSuspended } = useDesktopStore.getState();
    setShortcutsSuspended(true);
    void setRecordingShortcut(true);
    const recorder = createShortcutRecorder();
    let busy = false;
    const take = (accelerator: string | null) => {
      if (accelerator === null || busy) return;
      busy = true;
      void handlers.current.onKeys(slot, accelerator).finally(() => {
        busy = false;
      });
    };
    const swallow = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      swallow(event);
      if (event.repeat) return;
      const alone = !(
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      );
      if (event.key === "Escape" && alone && slot.action !== "cancel")
        handlers.current.onLeave();
      else take(recorder.down(event));
    };
    const onKeyUp = (event: KeyboardEvent) => {
      swallow(event);
      take(recorder.up(event));
    };
    const onMouseDown = (event: MouseEvent) => {
      const accelerator = recorder.button(event);
      if (accelerator === null) return;
      swallow(event);
      take(accelerator);
    };
    // The side buttons go back and forward when they are let go.
    const onMouseUp = (event: MouseEvent) => {
      if (event.button > 2) swallow(event);
    };
    const options = { capture: true };
    window.addEventListener("keydown", onKeyDown, options);
    window.addEventListener("keyup", onKeyUp, options);
    window.addEventListener("mousedown", onMouseDown, options);
    window.addEventListener("mouseup", onMouseUp, options);
    window.addEventListener("blur", recorder.clear);
    return () => {
      window.removeEventListener("keydown", onKeyDown, options);
      window.removeEventListener("keyup", onKeyUp, options);
      window.removeEventListener("mousedown", onMouseDown, options);
      window.removeEventListener("mouseup", onMouseUp, options);
      window.removeEventListener("blur", recorder.clear);
      void setRecordingShortcut(false);
      setShortcutsSuspended(false);
    };
  }, [slot]);
}

/** The shortcuts card of the settings: what each does, whether it works. */
export function StudioShortcuts() {
  const t = useT();
  const keysText = useKeysText();
  const nameOf = useShortcutName();
  const shortcuts = useDesktopStore((state) => state.shortcuts);
  const states = useDesktopStore((state) => state.shortcutStates);
  const tapToLock = useDictationSettings((state) => state.tapToLock);
  const {
    setShortcut,
    setShortcutState,
    setShortcutSheetOpen,
    resetShortcuts,
  } = useDesktopStore.getState();
  const [slot, setSlot] = useState<Slot | null>(null);
  const [notice, setNotice] = useState<Notice>({ text: "" });
  // Who sees the card knows it: the icon by the clock is as always again.
  const taken = useShortcutTrouble((state) => state.taken);
  useEffect(() => {
    const look = () => {
      if (document.hasFocus()) shortcutTroubleSeen();
    };
    look();
    window.addEventListener("focus", look);
    return () => window.removeEventListener("focus", look);
  }, [taken]);
  /** Tells an answer for the slot of now from one that was left since. */
  const attempt = useRef(0);
  const rows = useRef(new Map<ShortcutAction, HTMLElement>());

  /** What was worked on: its button goes away, and the focus with it. */
  const workedOn = useRef<Slot | null>(null);
  useEffect(() => {
    const target = workedOn.current;
    if (!target || slot || document.activeElement !== document.body) return;
    workedOn.current = null;
    const row = rows.current.get(target.action);
    const place = row?.querySelectorAll("li")[target.index] ?? row;
    place?.querySelector("button")?.focus();
  }, [slot, shortcuts, notice]);

  const edit = (next: Slot | null) => {
    attempt.current += 1;
    if (next) workedOn.current = next;
    setSlot(next);
    setNotice({ text: "" });
  };
  // Who leaves the page is not recording keys any more, also once back.
  useEffect(
    () => () => {
      attempt.current += 1;
      workedOn.current = null;
      setSlot(null);
      setNotice({ text: "" });
    },
    [],
  );

  /** Saves the combination once it is known to work; the old one stays until then. */
  const choose = async (target: Slot, accelerator: string) => {
    const { action, index } = target;
    const config = useDesktopStore.getState().shortcuts;
    const own = combinationsOf(config, action);
    const say = (text: string, suggest?: Slot) =>
      setNotice({ text, action, ...(suggest ? { suggest } : {}) });
    const refusal = shortcutRefusal(accelerator, action);
    if (refusal) return say(t(refusal));
    const usedFor = own.some((used, i) => used === accelerator && i !== index)
      ? action
      : findShortcutConflict(config, action, accelerator);
    if (usedFor)
      return say(
        t("studio.settings.shortcutConflict", { action: nameOf(usedFor) }),
      );
    if (isTauriRuntime() && action !== "commandPalette") {
      const keys = keysText(accelerator);
      const mine = (attempt.current += 1);
      say(t("studio.shortcuts.trying", { keys }));
      const state = await tryShortcut(accelerator);
      if (mine !== attempt.current) return;
      if (state !== "works") {
        setShortcutState(accelerator, state);
        return say(
          t(
            state === "taken"
              ? "studio.shortcuts.keptTaken"
              : "studio.shortcuts.keptImpossible",
            { keys },
          ),
          target,
        );
      }
    }
    const next = [...own];
    next[index] = accelerator;
    workedOn.current = target;
    setShortcut(action, next);
    setSlot(null);
    say(t("studio.settings.shortcutSaved"));
  };
  useRecordedKeys(slot, choose, () => edit(null));

  const remove = ({ action, index }: Slot) => {
    edit(null);
    workedOn.current = { action, index: 0 };
    setShortcut(
      action,
      combinationsOf(shortcuts, action).filter((_, i) => i !== index),
    );
  };
  const suggestion = (target: Slot) => {
    const keys = suggestShortcut(shortcuts, target.action, states);
    return keys ? (
      <button
        type="button"
        className="studio-button secondary"
        onClick={() => void choose(target, keys)}
      >
        {t("studio.shortcuts.useInstead", { keys: keysText(keys) })}
      </button>
    ) : null;
  };
  const recording = (
    <span className="studio-keys-recording">
      {t("studio.settings.shortcutPressKeys")}
    </span>
  );
  const leave = (
    <button
      type="button"
      className="studio-button ghost"
      onClick={() => edit(null)}
    >
      {t("studio.settings.shortcutCancelEdit")}
    </button>
  );

  return (
    <>
      <section
        className="studio-card studio-keys-card"
        aria-labelledby="main-shortcuts"
      >
        <div className="studio-shortcut-header">
          <h3 id="main-shortcuts">{t("studio.settings.shortcutsTitle")}</h3>
          <span>
            <button
              type="button"
              className="studio-button ghost"
              onClick={() => setShortcutSheetOpen(true)}
            >
              {t("studio.shortcuts.seeAll")}
            </button>
            <button
              type="button"
              className="studio-button ghost"
              onClick={() => {
                edit(null);
                resetShortcuts();
                setNotice({ text: t("studio.settings.shortcutResetDone") });
              }}
            >
              {t("studio.settings.shortcutReset")}
            </button>
          </span>
        </div>
        {SHORTCUT_ACTIONS.map((action) => {
          const label = t(LABELS[action]);
          const limit = LIMITS[action];
          const combinations = combinationsOf(shortcuts, action);
          const editing = slot?.action === action ? slot.index : -1;
          return (
            <div
              className="studio-keys-row"
              key={action}
              role="group"
              aria-label={label}
              ref={(row) => {
                if (row) rows.current.set(action, row);
                else rows.current.delete(action);
              }}
            >
              <div>
                <h4>{label}</h4>
                {limit && <p className="studio-keys-note">{t(limit)}</p>}
              </div>
              <ul>
                {combinations.map((accelerator, index) => {
                  const keys = keysText(accelerator);
                  if (editing === index)
                    return (
                      <li key={accelerator}>
                        {recording}
                        {leave}
                      </li>
                    );
                  const state = states[accelerator];
                  return (
                    <li key={accelerator}>
                      {/* The cancel key is only tried while dictating. */}
                      {!(action === "cancel" && state === "works") && (
                        <StateTag state={state} />
                      )}
                      <kbd>{keys}</kbd>
                      <button
                        type="button"
                        className="studio-button secondary"
                        aria-label={t("studio.shortcuts.changeKeys", {
                          keys,
                          action: label,
                        })}
                        onClick={() => edit({ action, index })}
                      >
                        {t("studio.settings.shortcutChange")}
                      </button>
                      {combinations.length > 1 && (
                        <button
                          type="button"
                          className="studio-button ghost"
                          aria-label={t("studio.shortcuts.removeKeys", {
                            keys,
                            action: label,
                          })}
                          onClick={() => remove({ action, index })}
                        >
                          {t("studio.shortcuts.remove")}
                        </button>
                      )}
                    </li>
                  );
                })}
                {editing === combinations.length && (
                  <li>
                    {recording}
                    {leave}
                  </li>
                )}
                {!limit && !slot && combinations.length < MOST_COMBINATIONS && (
                  <li className="studio-keys-add">
                    <button
                      type="button"
                      className="studio-button ghost"
                      aria-label={t("studio.shortcuts.addTo", {
                        action: label,
                      })}
                      onClick={() =>
                        edit({ action, index: combinations.length })
                      }
                    >
                      {t("studio.shortcuts.add")}
                    </button>
                  </li>
                )}
              </ul>
              {/* Always there, so that a screen reader says what appears. */}
              <div role="status" className="studio-keys-status">
                {(notice.action === action ? notice.text : "") ||
                  (slot?.action === action &&
                    t(
                      hooksAvailable()
                        ? "studio.shortcuts.pressHintAlone"
                        : "studio.shortcuts.pressHint",
                    ))}
              </div>
              {notice.action === action && notice.suggest && (
                <div className="studio-keys-more">
                  {suggestion(notice.suggest)}
                </div>
              )}
              {combinations.map((accelerator, index) => {
                const fails = (states[accelerator] ?? "works") !== "works";
                const warning = shortcutWarning(accelerator, action);
                if (slot || (!fails && !warning)) return null;
                return (
                  <div className="studio-keys-more" key={accelerator}>
                    {warning && (
                      <p className="studio-keys-note warn">{t(warning)}</p>
                    )}
                    {suggestion({ action, index })}
                  </div>
                );
              })}
            </div>
          );
        })}
        <label className="studio-long-choice">
          {t("studio.shortcuts.tap")}
          <select
            value={tapToLock}
            onChange={(event) =>
              changeDictationSettings({
                tapToLock: event.target.value as TapToLock,
              })
            }
          >
            {TAPS.map((tap) => (
              <option key={tap} value={tap}>
                {t(`studio.shortcuts.tap.${tap}`)}
              </option>
            ))}
          </select>
        </label>
        <StudioHoldTime onTry={() => edit(null)} />
        <div role="status" className="studio-keys-status">
          {!notice.action && notice.text}
        </div>
      </section>
      {isTauriRuntime() && (
        <section
          className="studio-card studio-keys-card"
          aria-labelledby="more-shortcuts"
        >
          <h3 id="more-shortcuts">{t("studio.shortcuts.more")}</h3>
          {EXTRA_ACTIONS.map((action) => {
            const label = t(LABELS[action]);
            return (
              <div
                className="studio-keys-row"
                key={action}
                role="group"
                aria-label={label}
              >
                <div>
                  <h4>{label}</h4>
                  <p className="studio-keys-note">
                    {t(`studio.shortcuts.${action}.what`)}
                  </p>
                </div>
                <OptionalShortcut
                  use={action}
                  name={label}
                  accelerator={shortcuts[action]}
                  suggestion={suggestExtra(shortcuts, action, states)}
                  onChange={(keys) =>
                    useDesktopStore.getState().setExtraShortcut(action, keys)
                  }
                />
              </div>
            );
          })}
        </section>
      )}
    </>
  );
}

/** Whether a "?" typed there is text. */
function takesText(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest("input, textarea, [contenteditable]") !== null &&
    // For a moment, the field of a window that was just closed has the focus.
    !target.closest("dialog:not([open])")
  );
}

/** The list of all shortcuts, opened with "?". */
export function ShortcutSheet() {
  const t = useT();
  const keysText = useKeysText();
  const nameOf = useShortcutName();
  const open = useDesktopStore((state) => state.shortcutSheetOpen);
  const shortcuts = useDesktopStore((state) => state.shortcuts);
  const states = useDesktopStore((state) => state.shortcutStates);
  const tapToLock = useDictationSettings((state) => state.tapToLock);
  const { setShortcutSheetOpen, setActiveView } = useDesktopStore.getState();
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => setShortcutSheetOpen(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== "?" ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        takesText(event.target) ||
        document.querySelector("dialog[open]")
      )
        return;
      event.preventDefault();
      setShortcutSheetOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setShortcutSheetOpen]);
  useEffect(() => {
    if (!open) dialog.current?.close();
    else if (!dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  const rowOf = (action: ShortcutAction, label = LABELS[action]) => ({
    label: t(label),
    keys: combinationsOf(shortcuts, action),
  });
  const rewrites = Object.entries(shortcuts.transforms ?? {}).map(
    ([id, keys]) => ({ label: nameOf(transformUse(id)), keys: [keys] }),
  );
  const groups = [
    {
      title: isTauriRuntime()
        ? ("studio.shortcuts.sheetEverywhere" as const)
        : ("studio.shortcuts.sheetPreview" as const),
      rows: [
        rowOf("toggle"),
        rowOf(
          "pushToTalk",
          tapToLock === "tap" ? "studio.shortcuts.holdOrTap" : undefined,
        ),
        // Outside the app nothing takes it.
        ...(isTauriRuntime() ? [rowOf("cancel")] : []),
        ...(isTauriRuntime() ? EXTRA_ACTIONS : []).flatMap((action) => {
          const keys = shortcuts[action];
          return keys ? [{ label: t(LABELS[action]), keys: [keys] }] : [];
        }),
      ],
    },
    ...(isTauriRuntime() && rewrites.length
      ? [{ title: "studio.shortcuts.sheetRewrite" as const, rows: rewrites }]
      : []),
    {
      title: "studio.shortcuts.sheetSonolect" as const,
      rows: [
        rowOf("commandPalette"),
        { label: t("studio.shortcuts.sheetShow"), keys: ["?"] },
      ],
    },
    {
      title: "studio.shortcuts.sheetLibrary" as const,
      rows: [
        { label: t("studio.shortcuts.listMove"), keys: ["Up", "Down"] },
        { label: t("studio.shortcuts.listOpen"), keys: ["Enter"] },
        {
          label: t("studio.shortcuts.listCopy"),
          keys: ["CommandOrControl+C"],
        },
        { label: t("studio.shortcuts.listDelete"), keys: ["Delete"] },
        {
          label: t("studio.shortcuts.listUndo"),
          keys: ["CommandOrControl+Z"],
        },
        { label: t("studio.shortcuts.listSelect"), keys: ["Space"] },
        {
          label: t("studio.shortcuts.listSelectAll"),
          keys: ["CommandOrControl+A"],
        },
      ],
    },
    {
      title: "studio.shortcuts.sheetTranscript" as const,
      rows: [
        {
          label: t("studio.shortcuts.undo"),
          keys: ["CommandOrControl+Z"],
        },
        {
          label: t("studio.shortcuts.redo"),
          keys: ["CommandOrControl+Shift+Z", "CommandOrControl+Y"],
        },
      ],
    },
  ];
  return (
    <dialog
      ref={dialog}
      className="studio-keys-sheet"
      aria-labelledby="studio-keys-sheet-title"
      onClose={close}
    >
      <header>
        <h2 id="studio-keys-sheet-title">{t("studio.shortcuts.sheetTitle")}</h2>
        <button
          type="button"
          className="studio-icon-button"
          aria-label={t("studio.shortcuts.sheetClose")}
          onClick={close}
        >
          <X size={17} />
        </button>
      </header>
      {groups.map(({ title, rows }) => (
        <section key={title}>
          <h3>{t(title)}</h3>
          <dl>
            {rows.map(({ label, keys }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {keys.map((accelerator) => (
                    <span key={accelerator}>
                      {(states[accelerator] ?? "works") !== "works" && (
                        <StateTag state={states[accelerator]} />
                      )}{" "}
                      <kbd>{keysText(accelerator)}</kbd>
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <footer>
        <button
          type="button"
          className="studio-button secondary"
          onClick={() => {
            close();
            askForSetting("shortcuts");
            setActiveView("settings");
          }}
        >
          {t("studio.shortcuts.sheetChange")}
        </button>
      </footer>
    </dialog>
  );
}
