import { create } from "zustand";
import { useBubblePlace } from "./bubblePlace";
import type { LocaleKeys, Translator } from "./i18n";
import { askForSetting } from "./settingsPage";
import { useDesktopStore, type ViewId } from "./store/appStore";

/**
 * What the bubble says once although nobody dictates: something the user has
 * to know while the window is closed. One after the other, and never again.
 */
export type MessageCode =
  "staysInTray" | "shortcutTaken" | "pageLoaded" | "pageLoadedRecording";

const MESSAGES: Record<MessageCode, { text: LocaleKeys; action?: LocaleKeys }> =
  {
    staysInTray: { text: "bubble.message.staysInTray" },
    shortcutTaken: {
      text: "bubble.message.shortcutTaken",
      action: "bubble.message.changeShortcut",
    },
    pageLoaded: { text: "bubble.message.pageLoaded" },
    pageLoadedRecording: {
      text: "bubble.message.pageLoadedRecording",
      action: "notice.action.openLibrary",
    },
  };

export type BubbleMessage = {
  code: MessageCode;
  values?: Record<string, string>;
};

export const useBubbleMessages = create<{ waiting: readonly BubbleMessage[] }>(
  () => ({ waiting: [] }),
);

/** What the bubble says now, once nothing else needs it. */
export const messageNow = (): BubbleMessage | undefined =>
  useBubbleMessages.getState().waiting[0];

/** No longer true, said long enough, or dismissed. */
export function unsay(code: MessageCode): void {
  const { waiting } = useBubbleMessages.getState();
  if (waiting.some((message) => message.code === code))
    useBubbleMessages.setState({
      waiting: waiting.filter((message) => message.code !== code),
    });
}

/** Has the bubble say it, as soon as it is free. */
export function sayInBubble(
  code: MessageCode,
  values?: Record<string, string>,
): void {
  const message = { code, ...(values ? { values } : {}) };
  const { waiting } = useBubbleMessages.getState();
  useBubbleMessages.setState({
    waiting: [...waiting.filter((one) => one.code !== code), message],
  });
}

export const messageText = (
  { code, values }: BubbleMessage,
  t: Translator,
): string => t(MESSAGES[code].text, values);

export function messageAction(
  { code }: BubbleMessage,
  t: Translator,
): string | undefined {
  const { action } = MESSAGES[code];
  return action && t(action);
}

/** Does what the message offers. `open` shows a page of the window. */
export function doMessageAction(
  { code }: BubbleMessage,
  open: (page: ViewId) => void,
): void {
  if (code === "shortcutTaken") {
    askForSetting("shortcuts");
    open("settings");
  } else if (code === "pageLoadedRecording") open("library");
  unsay(code);
}

/**
 * Tells the user where they look: in the window while they work with it,
 * otherwise with the bubble.
 */
export function tellOnce(code: MessageCode, t: Translator): void {
  if (globalThis.document?.hasFocus())
    useDesktopStore.getState().addToast(messageText({ code }, t));
  else sayInBubble(code);
}

const TOLD_TRAY_KEY = "sonolect.toldTray";

/**
 * The window was closed, and Sonolect goes on. Said the first time only, and
 * not to somebody who has put the bubble away for a while.
 */
export function wentToTray(storage: Storage | undefined): void {
  if (useBubblePlace.getState().hiddenUntil !== undefined) return;
  try {
    if (!storage || storage.getItem(TOLD_TRAY_KEY)) return;
    storage.setItem(TOLD_TRAY_KEY, "1");
  } catch {
    // Better never than each time.
    return;
  }
  sayInBubble("staysInTray");
}
