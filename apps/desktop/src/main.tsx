import React, { useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  saveTranscriptDraft,
  clearTranscriptDraft,
  whenSaveFails,
} from "./persistence";
import { transcriptUndoAction } from "./transcriptUndo";
import { isTauriRuntime } from "./desktopNative";
import {
  combinationsOf,
  keepShortcuts,
  matchesShortcutEvent,
} from "./shortcuts";
import AssistantWindow from "./components/AssistantWindow";
import DictationBubble from "./components/DictationBubble";
import { startAssistantBridge } from "./assistantBridge";
import { startNotesWindowBridge } from "./notesWindowBridge";
import { startSpokenStart } from "./spokenStartBridge";
import { useDictationBubbleBridge } from "./bubbleBridge";
import { followAppearance } from "./appearance";
import { startDictationSounds } from "./dictationSounds";
import { startQuietMedia } from "./mediaWhileDictating";
import { followModelNow } from "./modelNow";
import { restoreBubbleSharing, startTrayBridge } from "./trayBridge";
import { startUpdates } from "./updates";
import { startCalls } from "./callStore";
import { startPageWatch } from "./pageWatch";
import { useSyncLifecycle } from "./sync/useSync";
import { watchProblems } from "./watchProblems";
import { watchNotices } from "./lastNotices";
import "./tailwind.css";
import StudioShell from "./components/StudioShell";
import { ShortcutSheet } from "./components/StudioShortcuts";
import { bindDictationShortcuts } from "./pushToTalk";
import { useDesktopStore } from "./store/appStore";
import { nativeProviderCall, useProviderStore } from "./providerSettings";
import { goesToService } from "./speechServices";
import { vocabularyOf } from "./dictationText";
import { asksSpeechModel } from "./cleanup";
import { useDictationSettings } from "./dictationSettings";
import { sendDictationOptions } from "./liveCaptureNative";
import { followMicrophonePermission, lookForLocalModel } from "./preflight";
import { followMicrophones, microphoneKeeper } from "./warmMicrophone";
/* ── App Shell ───────────────────────────────────────────────── */

function App() {
  useDictationBubbleBridge();
  // Note sync runs in the main window only, and only in a build that has it.
  useSyncLifecycle();
  const setCommandOpen = useDesktopStore((state) => state.setCommandOpen);
  const activeSessionId = useDesktopStore((state) => state.activeSessionId);
  const transcript = useDesktopStore((state) => state.transcript);
  const transcriptSegments = useDesktopStore(
    (state) => state.transcriptSegments,
  );
  const selectedSegmentIds = useDesktopStore(
    (state) => state.selectedSegmentIds,
  );
  const openedVersion = useDesktopStore((state) => state.openedVersion);
  const translated = useDesktopStore((state) => state.translated);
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

  // The speech model is loaded before the first dictation needs it, and again
  // when another one is chosen.
  const modelPath = useDesktopStore((state) => state.whisperConfig.modelPath);
  const providerPreferences = useProviderStore((state) => state.preferences);
  // In Local only mode, a recording never uses the online model chosen.
  const transcribesLocally = useDesktopStore(
    (state) =>
      !goesToService(providerPreferences, state.privacyLevel === "cloud"),
  );
  useEffect(() => {
    if (!isTauriRuntime() || !transcribesLocally) return;
    void nativeProviderCall("warm_local_model", {
      modelPath: modelPath || null,
    }).catch(() => undefined);
  }, [modelPath, transcribesLocally]);

  // How dictations work, for the native side and the microphone.
  const settings = useDictationSettings();
  const { languages, quietVoice, keepDictations, freeModelAfter, bubbleText } =
    settings;
  const inEnglish = asksSpeechModel(settings);
  useEffect(() => {
    if (!isTauriRuntime()) return;
    void sendDictationOptions({
      languages,
      quietVoice,
      inEnglish,
      keep: keepDictations,
      freeModelAfter,
      hidesWords: bubbleText === "off",
    }).catch(() => undefined);
  }, [
    languages,
    quietVoice,
    inEnglish,
    keepDictations,
    freeModelAfter,
    bubbleText,
  ]);
  const micReadySeconds = useDictationSettings(
    (state) => state.micReadySeconds,
  );
  useEffect(() => microphoneKeeper.keepFor(micReadySeconds), [micReadySeconds]);
  useEffect(() => {
    if (!isTauriRuntime()) return;
    void followMicrophonePermission();
    return followMicrophones();
  }, []);
  // Asked for before the first dictation, so that none has to wait for it.
  useEffect(() => {
    if (isTauriRuntime()) void lookForLocalModel(modelPath);
  }, [modelPath]);

  // The speech engine is told the names it would otherwise guess at.
  const dictionaryEntries = useDesktopStore((state) => state.dictionaryEntries);
  useEffect(() => {
    if (!isTauriRuntime()) return;
    void nativeProviderCall("set_expected_words", {
      words: vocabularyOf(dictionaryEntries),
    }).catch(() => undefined);
  }, [dictionaryEntries]);
  const { speechServer = "" } = providerPreferences;
  useEffect(() => {
    if (!isTauriRuntime()) return;
    void nativeProviderCall("set_speech_service_options", {
      address: speechServer,
      words: vocabularyOf(dictionaryEntries),
    }).catch(() => undefined);
  }, [dictionaryEntries, speechServer]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        !shortcutsSuspended &&
        combinationsOf(shortcuts, "commandPalette").some((accelerator) =>
          matchesShortcutEvent(event, accelerator),
        )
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
      if (event.key === "Escape") {
        setCommandOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    shortcuts,
    shortcutsSuspended,
    setCommandOpen,
    undoTranscriptEdit,
    redoTranscriptEdit,
  ]);

  useEffect(() => {
    if (shortcutsSuspended) return;
    return bindDictationShortcuts(shortcuts);
  }, [shortcuts, shortcutsSuspended]);

  useEffect(() => {
    // Before what is clicked saves a setting of its own.
    const keep = () => keepShortcuts(useDesktopStore.getState().shortcuts);
    const events = ["click", "keydown", "input"];
    const once = { capture: true, once: true };
    for (const event of events) window.addEventListener(event, keep, once);
    return () => {
      for (const event of events) window.removeEventListener(event, keep, once);
    };
  }, []);

  useEffect(() => {
    void restoreBubbleSharing();
    const stops = [
      followAppearance(),
      startTrayBridge(),
      startAssistantBridge(),
      startDictationSounds(),
      startQuietMedia(),
      startUpdates(),
      followModelNow(),
      startCalls(),
      startNotesWindowBridge(),
      startSpokenStart(),
    ];
    return () => stops.forEach((stop) => stop());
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
      translated,
    });
  }, [
    activeSessionId,
    transcript,
    transcriptSegments,
    selectedSegmentIds,
    openedVersion,
    translated,
  ]);

  return (
    <>
      <StudioShell />
      <ShortcutSheet />
    </>
  );
}

/* ── Mount ───────────────────────────────────────────────────── */

const windowName = new URLSearchParams(window.location.search).get("window");
const Page =
  windowName === "recorder"
    ? DictationBubble
    : windowName === "assistant"
      ? AssistantWindow
      : App;

// From the first moment on: what fails now shows nothing at all. The small
// windows say nothing: an answer has no place in a problem report.
if (Page === App) {
  watchProblems();
  watchNotices();
  startPageWatch();
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Page />
  </React.StrictMode>,
);
