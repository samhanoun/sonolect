import { invoke } from "@tauri-apps/api/core";
import { tellOnce } from "./bubbleMessages";
import { isTauriRuntime } from "./desktopNative";
import { getT } from "./i18n";
import { nativeProviderCall } from "./providerSettings";

/**
 * The page's part of `page_watch.rs`, which loads it again when it crashed or
 * hangs.
 */

/**
 * A question of `window.confirm` stops the whole page until it is answered:
 * the native side is told, so that it does not take that for a page that
 * hangs. `call` has to send at once: nothing leaves later than the question.
 */
export function tellAboutQuestions(
  page: Pick<Window, "confirm">,
  call: (command: string, args: { open: boolean }) => Promise<unknown> = invoke,
): void {
  const ask = page.confirm.bind(page);
  const tell = (open: boolean) =>
    void call("page_asks", { open }).catch(() => undefined);
  page.confirm = (question) => {
    tell(true);
    try {
      return ask(question);
    } finally {
      tell(false);
    }
  };
}

/** The page before this one was lost: says so, once. */
export async function tellAboutLostPage(
  call: typeof nativeProviderCall = nativeProviderCall,
): Promise<void> {
  const lost = await call<{ recording: boolean } | null>("page_was_lost").catch(
    () => null,
  );
  if (lost)
    tellOnce(lost.recording ? "pageLoadedRecording" : "pageLoaded", getT());
}

export function startPageWatch(): void {
  if (!isTauriRuntime()) return;
  tellAboutQuestions(window);
  void tellAboutLostPage();
}
