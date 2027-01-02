import { useEffect, useRef, useState } from "react";
import { hooksAvailable, isTauriRuntime, tryShortcut } from "../desktopNative";
import { useT } from "../i18n";
import {
  findShortcutConflict,
  shortcutRefusal,
  shortcutWarning,
  type ShortcutUse,
} from "../shortcuts";
import { useDesktopStore } from "../store/appStore";
import {
  StateTag,
  useKeysText,
  useRecordedKeys,
  useShortcutName,
} from "./StudioShortcuts";

/** A shortcut that nothing needs: there is one combination, or none. */
export function OptionalShortcut({
  use,
  name,
  accelerator,
  suggestion,
  onChange,
}: {
  use: ShortcutUse;
  name: string;
  accelerator: string | undefined;
  /** One to take with a click. */
  suggestion?: string | undefined;
  onChange: (accelerator?: string) => void;
}) {
  const t = useT();
  const keysText = useKeysText();
  const nameOf = useShortcutName();
  const state = useDesktopStore((store) =>
    accelerator ? store.shortcutStates[accelerator] : undefined,
  );
  const { setShortcutState } = useDesktopStore.getState();
  const [slot, setSlot] = useState<{ action: string } | null>(null);
  const [notice, setNotice] = useState("");
  const button = useRef<HTMLButtonElement>(null);
  /** Tells an answer for the keys of now from one that was left since. */
  const attempt = useRef(0);
  const wasOpen = useRef(false);
  useEffect(() => {
    // The button comes back, and the focus with it.
    if (!slot && wasOpen.current) button.current?.focus();
    wasOpen.current = slot !== null;
  }, [slot]);
  // Who leaves the page is not recording keys any more, also once back.
  useEffect(
    () => () => {
      attempt.current += 1;
      wasOpen.current = false;
      setSlot(null);
      setNotice("");
    },
    [],
  );

  const edit = (open: boolean) => {
    attempt.current += 1;
    setSlot(open ? { action: use } : null);
    setNotice("");
  };
  const choose = async (_: unknown, wanted: string) => {
    const refusal = shortcutRefusal(wanted, use);
    if (refusal) return setNotice(t(refusal));
    const usedFor = findShortcutConflict(
      useDesktopStore.getState().shortcuts,
      use,
      wanted,
    );
    if (usedFor)
      return setNotice(
        t("studio.settings.shortcutConflict", { action: nameOf(usedFor) }),
      );
    if (isTauriRuntime()) {
      const keys = keysText(wanted);
      const mine = (attempt.current += 1);
      setNotice(t("studio.shortcuts.trying", { keys }));
      const works = await tryShortcut(wanted);
      if (mine !== attempt.current) return;
      setShortcutState(wanted, works);
      if (works !== "works")
        return setNotice(
          t(
            works === "taken"
              ? "studio.shortcuts.keptTaken"
              : "studio.shortcuts.keptImpossible",
            { keys },
          ),
        );
    }
    onChange(wanted);
    setSlot(null);
    setNotice(t("studio.settings.shortcutSaved"));
  };
  useRecordedKeys(slot, choose, () => edit(false));

  const warning = accelerator && shortcutWarning(accelerator, use);
  return (
    <div className="studio-textai-keys">
      <div>
        {slot ? (
          <>
            <span className="studio-keys-recording">
              {t("studio.settings.shortcutPressKeys")}
            </span>
            <button
              type="button"
              className="studio-button ghost"
              onClick={() => edit(false)}
            >
              {t("studio.settings.shortcutCancelEdit")}
            </button>
          </>
        ) : accelerator ? (
          <>
            {state !== "works" && <StateTag state={state} />}
            <kbd>{keysText(accelerator)}</kbd>
            <button
              ref={button}
              type="button"
              className="studio-button secondary"
              aria-label={t("studio.shortcuts.changeKeys", {
                keys: keysText(accelerator),
                action: name,
              })}
              onClick={() => edit(true)}
            >
              {t("studio.settings.shortcutChange")}
            </button>
            <button
              type="button"
              className="studio-button ghost"
              aria-label={t("studio.shortcuts.removeKeys", {
                keys: keysText(accelerator),
                action: name,
              })}
              onClick={() => {
                edit(false);
                onChange();
              }}
            >
              {t("studio.shortcuts.remove")}
            </button>
          </>
        ) : (
          <>
            {suggestion && (
              <button
                type="button"
                className="studio-button secondary"
                aria-label={t("studio.shortcuts.useFor", {
                  keys: keysText(suggestion),
                  action: name,
                })}
                onClick={() => void choose(null, suggestion)}
              >
                {t("studio.shortcuts.use", { keys: keysText(suggestion) })}
              </button>
            )}
            <button
              ref={button}
              type="button"
              className="studio-button ghost"
              aria-label={t("studio.transforms.shortcuts.setFor", { name })}
              onClick={() => edit(true)}
            >
              {t("studio.transforms.shortcuts.set")}
            </button>
          </>
        )}
      </div>
      {/* Always there, so that a screen reader says what appears. */}
      <small role="status">
        {notice ||
          (slot &&
            t(
              hooksAvailable()
                ? "studio.shortcuts.pressHintAlone"
                : "studio.shortcuts.pressHint",
            )) ||
          (warning && t(warning))}
      </small>
    </div>
  );
}
