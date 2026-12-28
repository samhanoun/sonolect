/**
 * How the studio looks: its theme and the size of its texts. The bubble has
 * its own dark glass and is not part of it.
 */
import { create } from "zustand";
import { isTauriRuntime } from "./desktopNative";
import { loadSettings, saveSettings, SETTINGS_KEYS } from "./persistence";

export const THEMES = ["dark", "light", "system"] as const;
export type Theme = (typeof THEMES)[number];
export const TEXT_SIZES = [100, 110, 125, 150] as const;
export type TextSize = (typeof TEXT_SIZES)[number];
export type Appearance = { theme: Theme; textSize: TextSize };

const oneOf = <T>(all: readonly T[], value: unknown, otherwise: T): T =>
  all.find((each) => each === value) ?? otherwise;

/** What was saved, or how Sonolect looks from the first start on. */
export function parseAppearance(
  theme: string | null,
  textSize: string | null,
): Appearance {
  return {
    theme: oneOf(THEMES, theme, "dark"),
    textSize: oneOf(TEXT_SIZES, Number(textSize), 100),
  };
}

const load = () =>
  parseAppearance(
    loadSettings(SETTINGS_KEYS.theme),
    loadSettings(SETTINGS_KEYS.textSize),
  );

export const useAppearance = create<Appearance>(load);

/** What the page is told, on its root element. As in public/look.js. */
export function shownAs({ theme, textSize }: Appearance, systemLight: boolean) {
  const light = theme === "light" || (theme === "system" && systemLight);
  return {
    theme: light ? ("light" as const) : ("dark" as const),
    textSize: String(textSize),
  };
}

const systemIsLight = () =>
  typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia("(prefers-color-scheme: light)")
    : undefined;

function show() {
  const { theme, textSize } = shownAs(
    useAppearance.getState(),
    systemIsLight()?.matches ?? false,
  );
  Object.assign(document.documentElement.dataset, { theme, textSize });
}

/** Tells when the system goes from dark to light, or back. */
export function onSystemLook(changed: () => void): () => void {
  const system = systemIsLight();
  system?.addEventListener?.("change", changed);
  return () => system?.removeEventListener?.("change", changed);
}

/** The frame of the window follows, now and at the next start. */
async function tellWindow(theme: Theme) {
  if (!isTauriRuntime()) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("window_theme", { theme });
}

export function changeAppearance(change: Partial<Appearance>): void {
  useAppearance.setState(change);
  const { theme, textSize } = useAppearance.getState();
  saveSettings(SETTINGS_KEYS.theme, theme);
  saveSettings(SETTINGS_KEYS.textSize, String(textSize));
  show();
  if (change.theme) void tellWindow(theme).catch(() => undefined);
}

/**
 * Keeps the page as the settings, and the system, say. Returns what stops it.
 */
export function followAppearance(): () => void {
  show();
  void tellWindow(useAppearance.getState().theme).catch(() => undefined);
  return onSystemLook(() => {
    show();
    const { theme } = useAppearance.getState();
    if (theme === "system") void tellWindow(theme).catch(() => undefined);
  });
}
