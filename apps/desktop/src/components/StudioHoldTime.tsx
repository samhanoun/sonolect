import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { setRecordingShortcut } from "../desktopNative";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import {
  LONGEST_HOLD_MS,
  SHORTEST_HOLD_MS,
  createPressTimer,
} from "../holdOrTap";
import { useT } from "../i18n";
import { useDesktopStore } from "../store/appStore";

const MOUSE = "mouse";

/**
 * How long a press has to be to count as holding, with a field that tells what
 * a press was. `onTry` is called when it is used.
 */
export function StudioHoldTime({ onTry }: { onTry: () => void }) {
  const t = useT();
  const holdMs = useDictationSettings((state) => state.holdMs);
  const off = useDictationSettings((state) => state.tapToLock === "off");
  const seconds = (ms: number) =>
    (ms / 1000).toLocaleString(t.locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  return (
    <details className="studio-details">
      <summary>{t("studio.shortcuts.holdTime")}</summary>
      <label className="studio-hold-time">
        {t("studio.shortcuts.holdTime.from", { seconds: seconds(holdMs) })}
        <input
          type="range"
          min={SHORTEST_HOLD_MS}
          max={LONGEST_HOLD_MS}
          step={50}
          value={holdMs}
          disabled={off}
          aria-valuetext={`${seconds(holdMs)} s`}
          onChange={({ target }) =>
            changeDictationSettings({ holdMs: Number(target.value) })
          }
        />
        <small className="studio-capture-effect">
          {t("studio.shortcuts.holdTime.effect")}
        </small>
      </label>
      {!off && <TryIt holdMs={holdMs} seconds={seconds} onTry={onTry} />}
    </details>
  );
}

function TryIt({
  holdMs,
  seconds,
  onTry,
}: {
  holdMs: number;
  seconds: (ms: number) => string;
  onTry: () => void;
}) {
  const t = useT();
  const [here, setHere] = useState(false);
  /** Pressed right now, or how long the last press was. */
  const [press, setPress] = useState<"down" | number>();
  const timer = useMemo(
    () => createPressTimer(() => performance.now(), setPress),
    [],
  );
  // The shortcuts do nothing meanwhile: the user's own keys can be tried.
  useEffect(() => {
    if (!here) return;
    const { setShortcutsSuspended } = useDesktopStore.getState();
    setShortcutsSuspended(true);
    void setRecordingShortcut(true);
    const letGo = () => timer.up(MOUSE);
    window.addEventListener("pointerup", letGo);
    return () => {
      window.removeEventListener("pointerup", letGo);
      timer.clear();
      void setRecordingShortcut(false);
      setShortcutsSuspended(false);
    };
  }, [here, timer]);
  const held = typeof press === "number" && press >= holdMs;
  return (
    <>
      <button
        type="button"
        className="studio-hold-try"
        data-press={press === "down" ? "down" : held ? "held" : undefined}
        style={{ "--hold": `${holdMs}ms` } as CSSProperties}
        onFocus={() => {
          onTry();
          setHere(true);
        }}
        onBlur={() => {
          setHere(false);
          setPress(undefined);
        }}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.focus();
          timer.down(MOUSE);
        }}
        onKeyDown={(event) => {
          // These two lead away from here, as everywhere.
          if (event.key === "Tab" || event.key === "Escape") return;
          event.preventDefault();
          if (!event.repeat) timer.down(event.code);
        }}
        onKeyUp={(event) => {
          event.preventDefault();
          timer.up(event.code);
        }}
      >
        {t("studio.shortcuts.holdTime.try")}
      </button>
      <p role="status" className="studio-keys-status">
        {typeof press === "number" &&
          t(
            held
              ? "studio.shortcuts.holdTime.hold"
              : "studio.shortcuts.holdTime.tap",
            { seconds: seconds(press) },
          )}
      </p>
    </>
  );
}
