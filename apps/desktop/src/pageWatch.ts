import { invoke } from "@tauri-apps/api/core";
import { tellOnce, type MessageCode } from "./bubbleMessages";
import { isTauriRuntime } from "./desktopNative";
import { getT } from "./i18n";
import { useNotesChanged } from "./notesChanged";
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

/** What was lost with the page before this one (`Lost` in `page_watch.rs`). */
export type LostPage = { recording: boolean; call?: boolean; files?: boolean };

/** What to say about it. A call that nobody records any more comes first. */
export function lostPageMessages(lost: LostPage): MessageCode[] {
  const files: MessageCode[] = lost.files ? ["pageLoadedFiles"] : [];
  if (lost.call) return ["pageLoadedCall", ...files];
  if (lost.recording) return ["pageLoadedRecording", ...files];
  return files.length ? files : ["pageLoaded"];
}

/** The page before this one was lost: says so, once. */
export async function tellAboutLostPage(
  call: typeof nativeProviderCall = nativeProviderCall,
): Promise<boolean> {
  const lost = await call<LostPage | null>("page_was_lost").catch(() => null);
  if (lost) for (const code of lostPageMessages(lost)) tellOnce(code, getT());
  return Boolean(lost);
}

/**
 * What the lost page waited for ends without it, and perhaps after this page
 * has listed the library.
 */
export async function followWhatEnds(
  listen: (event: string, changed: () => void) => Promise<unknown>,
  call?: typeof nativeProviderCall,
): Promise<void> {
  const changed = () => useNotesChanged.getState().bump();
  await listen("library-changed", changed).catch(() => undefined);
  // Something may have ended before anybody listened.
  if (await tellAboutLostPage(call)) changed();
}

export function startPageWatch(): void {
  if (!isTauriRuntime()) return;
  tellAboutQuestions(window);
  void followWhatEnds(async (event, changed) =>
    (await import("@tauri-apps/api/event")).listen(event, changed),
  );
}
