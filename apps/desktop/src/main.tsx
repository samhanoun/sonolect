import React, { useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  saveTranscriptDraft,
  clearTranscriptDraft,
  whenSaveFails,
} from "./persistence";
import { transcriptUndoAction } from "./transcriptUndo";
import {
  isTauriRuntime,
  registerNativeDictationShortcuts,
} from "./desktopNative";
import { matchesShortcutEvent, matchesShortcutKeyUp } from "./shortcuts";
import DictationBubble from "./components/DictationBubble";
import { useDictationBubbleBridge } from "./bubbleBridge";
import { useSyncLifecycle } from "./sync/useSync";
import "./tailwind.css";
import StudioShell from "./components/StudioShell";
import { startPushToTalk, stopPushToTalk } from "./pushToTalk";
import { useDesktopStore } from "./store/appStore";
import { nativeProviderCall, useProviderStore } from "./providerSettings";
import { vocabularyOf } from "./dictationText";
/* ── App Shell ───────────────────────────────────────────────── */

const TRAY_TOGGLE_DICTATION_EVENT = "sonolect://tray/toggle-dictation";

/** Hotkey captures paste into the focused app, unless Sonolect itself has focus. */
function hotkeySource(): "app" | "hotkey" {
  return document.hasFocus() ? "app" : "hotkey";
}

function App() {
  useDictationBubbleBridge();
  // Note sync runs in the main window only, and only in a build that has it.
  useSyncLifecycle();
  const setCommandOpen = useDesktopStore((state) => state.setCommandOpen);
  const toggleRecording = useDesktopStore((state) => state.toggleRecording);
  const loadTranscriptHistory = useDesktopStore(
    (state) => state.loadTranscriptHistory,
  );
  const activeSessionId = useDesktopStore((state) => state.activeSessionId);
  const transcript = useDesktopStore((state) => state.transcript);
  const transcriptSegments = useDesktopStore(
    (state) => state.transcriptSegments,
  );
  const selectedSegmentIds = useDesktopStore(
    (state) => state.selectedSegmentIds,
  );
  const openedVersion = useDesktopStore((state) => state.openedVersion);
  const shortcuts = useDesktopStore((state) => state.shortcuts);
  const shortcutsSuspended = useDesktopStore(
    (state) => state.shortcutsSuspended,
  );
  const undoTranscriptEdit = useDesktopStore(
    (state) => state.undoTranscriptEdit,
  );
  const redoTranscriptEdit = useDesktopStore(
    (state) => state.redoTranscriptEdit,
  );

  // Said once a minute at most: a full storage refuses every change.
  useEffect(() => {
    let said = -60_000;
    whenSaveFails(() => {
      if (performance.now() - said < 60_000) return;
      said = performance.now();
      useDesktopStore.getState().addToast("toast.notSaved");
    });
  }, []);

  useEffect(() => {
    void loadTranscriptHistory();
  }, [loadTranscriptHistory]);

  // The speech model is loaded before the first dictation needs it, and again
  // when another one is chosen.
  const modelPath = useDesktopStore((state) => state.whisperConfig.modelPath);
  const localProvider = useProviderStore(
    (state) => state.preferences.stt.provider === "local",
  );
  // In Local only mode, a recording never uses the online model chosen.
  const transcribesLocally = useDesktopStore(
    (state) => localProvider || state.privacyLevel !== "cloud",
  );
  useEffect(() => {
    if (!isTauriRuntime() || !transcribesLocally) return;
    void nativeProviderCall("warm_local_model", {
      modelPath: modelPath || null,
    }).catch(() => undefined);
  }, [modelPath, transcribesLocally]);

  // The speech engine is told the names it would otherwise guess at.
  const dictionaryEntries = useDesktopStore((state) => state.dictionaryEntries);
  useEffect(() => {
    if (!isTauriRuntime()) return;
    void nativeProviderCall("set_expected_words", {
      words: vocabularyOf(dictionaryEntries),
    }).catch(() => undefined);
  }, [dictionaryEntries]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        !shortcutsSuspended &&
        matchesShortcutEvent(event, shortcuts.commandPalette)
      ) {
        event.preventDefault();
        setCommandOpen(true);
      }
      // Another field (the dictionary, the search) keeps its own undo.
      const undo = transcriptUndoAction(
        event,
        useDesktopStore.getState().activeView === "transcribe",
      );
      if (undo) {
        event.preventDefault();
        if (undo === "redo") redoTranscriptEdit();
        else undoTranscriptEdit();
      }
      // Browser preview shortcuts follow the user's customized bindings.
      if (
        !isTauriRuntime() &&
        !shortcutsSuspended &&
        matchesShortcutEvent(event, shortcuts.toggle)
      ) {
        event.preventDefault();
        toggleRecording();
      }
      if (
        !isTauriRuntime() &&
        !shortcutsSuspended &&
        matchesShortcutEvent(event, shortcuts.pushToTalk) &&
        !event.repeat
      ) {
        event.preventDefault();
        const { recordingState: rs } = useDesktopStore.getState();
        if (rs === "idle" || rs === "completed" || rs === "error") {
          if (rs === "completed" || rs === "error") {
            useDesktopStore.getState().resetVoiceCapture();
          }
          void useDesktopStore.getState().startVoiceCapture();
        }
      }
      if (event.key === "Escape") {
        setCommandOpen(false);
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (
        !isTauriRuntime() &&
        !shortcutsSuspended &&
        matchesShortcutKeyUp(event, shortcuts.pushToTalk)
      ) {
        const { recordingState: rs } = useDesktopStore.getState();
        if (rs === "recording" || rs === "requesting-permission") {
          useDesktopStore.getState().stopVoiceCapture();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [
    shortcuts,
    shortcutsSuspended,
    setCommandOpen,
    toggleRecording,
    undoTranscriptEdit,
    redoTranscriptEdit,
  ]);

  useEffect(() => {
    if (shortcutsSuspended) return;
    let cancelled = false;
    let unregister: (() => Promise<void>) | undefined;

    void registerNativeDictationShortcuts({
      toggleShortcut: shortcuts.toggle,
      pushToTalkShortcut: shortcuts.pushToTalk,
      onToggle: () =>
        useDesktopStore.getState().toggleRecording(hotkeySource()),
      onPushToTalkStart: () => startPushToTalk(hotkeySource()),
      onPushToTalkStop: stopPushToTalk,
    }).then((registration) => {
      if (cancelled) {
        void registration.unregister();
        return;
      }
      unregister = registration.unregister;
      if (!registration.enabled && isTauriRuntime()) {
        useDesktopStore.getState().addToast("toast.shortcutsUnavailable");
      }
    });

    return () => {
      cancelled = true;
      if (unregister) void unregister();
    };
  }, [shortcuts.toggle, shortcuts.pushToTalk, shortcutsSuspended]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void import("@tauri-apps/api/event")
      .then(({ listen }) =>
        listen(TRAY_TOGGLE_DICTATION_EVENT, () => {
          useDesktopStore.getState().toggleRecording("hotkey");
        }),
      )
      .then((stop) => {
        if (disposed) stop();
        else unlisten = stop;
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    if (!transcript.trim() && transcriptSegments.length === 0) {
      clearTranscriptDraft();
      return;
    }
    saveTranscriptDraft({
      activeSessionId,
      transcript,
      transcriptSegments,
      selectedSegmentIds,
      savedAt: new Date().toISOString(),
      openedVersion,
    });
  }, [
    activeSessionId,
    transcript,
    transcriptSegments,
    selectedSegmentIds,
    openedVersion,
  ]);

  return <StudioShell />;
}

/* ── Mount ───────────────────────────────────────────────────── */

const isBubbleWindow =
  new URLSearchParams(window.location.search).get("window") === "recorder";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {isBubbleWindow ? <DictationBubble /> : <App />}
  </React.StrictMode>,
);
