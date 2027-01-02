import { useState, type ReactNode } from "react";
import { loadBubbleVisibility, saveBubbleVisibility } from "../bubbleBridge";
import { isMacPlatform, isTauriRuntime } from "../desktopNative";
import { displayAccelerator, type BubbleVisibility } from "../dictationBubble";
import { LAUNCH_LOCALES, LOCALE_NAMES, useT, type LaunchLocale } from "../i18n";
import type { SettingsGroup } from "../settingsIndex";
import { shortcutKeyNames } from "../shortcuts";
import { useDesktopStore } from "../store/appStore";
import { StudioAiTools } from "./StudioAiTools";
import { StudioAppearance } from "./StudioAppearance";
import { StudioAssistant } from "./StudioAssistant";
import { StudioBubblePlace } from "./StudioBubblePlace";
import { StudioBubbleText } from "./StudioBubbleText";
import { StudioCallSettings } from "./StudioCallSettings";
import {
  ModelMemory,
  MyLanguages,
  StartAndEnd,
  WhatStays,
} from "./StudioCaptureSettings";
import { StudioCleanup, TranslateDictations } from "./StudioCleanup";
import { StudioDamaged } from "./StudioDamaged";
import { StudioDiagnostics } from "./StudioDiagnostics";
import {
  AroundTheCursor,
  CommandSettings,
  LearnWordsSettings,
} from "./StudioDictationSettings";
import { FirstStepsCard } from "./StudioFirstRun";
import { LanguageOptions } from "./StudioLanguages";
import { StudioLocalModel } from "./StudioLocalModel";
import { MicrophoneSettings } from "./StudioMicrophone";
import { LanguageHint } from "./StudioModelHints";
import { StudioOwnProgram } from "./StudioOwnProgram";
import { StudioPasteSettings } from "./StudioPasteSettings";
import { DeleteEverything, RecordingsKept } from "./StudioPrivacy";
import { StudioSettingsGroups } from "./StudioSettingsGroups";
import { StudioSetup } from "./StudioSetup";
import { StudioShortcuts } from "./StudioShortcuts";
import { StudioSoundSettings } from "./StudioSoundSettings";
import { StudioSpokenStart } from "./StudioSpokenStart";
import {
  HideFromSharing,
  ScriptSettings,
  StudioStartupSettings,
} from "./StudioStartupSettings";
import { StudioSummaryTemplates } from "./StudioSummaryTemplates";
import { StudioSync } from "./StudioSync";
import { StudioUpdates } from "./StudioUpdates";
import { StudioWritingRules } from "./StudioWritingRules";

/** Every setting, in the order in which a dictation comes to need it. */
export function StudioSettings({
  onLibraryChanged,
}: {
  onLibraryChanged?: () => unknown;
} = {}) {
  const state = useDesktopStore();
  const t = useT();
  // The shortcuts are CommandOrControl: Cmd on macOS, Ctrl elsewhere.
  const mac = isMacPlatform();
  const keyNames = shortcutKeyNames(t);
  const toggleKeys = displayAccelerator(state.shortcuts.toggle, mac, keyNames);
  const holdKeys = displayAccelerator(
    state.shortcuts.pushToTalk,
    mac,
    keyNames,
  );
  const cancelKeys = displayAccelerator(state.shortcuts.cancel, mac, keyNames);
  const [bubbleVisibility, setBubbleVisibility] =
    useState<BubbleVisibility>(loadBubbleVisibility);
  const interfaceLanguage = (
    <section className="studio-card" aria-labelledby="own-language">
      <h3 id="own-language">{t("studio.settings.ownLanguage")}</h3>
      <label>
        {t("studio.settings.interfaceLanguage")}
        <select
          value={
            (LAUNCH_LOCALES as readonly string[]).includes(state.locale)
              ? state.locale
              : "en"
          }
          onChange={(e) => state.setLocale(e.target.value as LaunchLocale)}
        >
          {LAUNCH_LOCALES.map((locale) => (
            <option value={locale} key={locale} lang={locale}>
              {LOCALE_NAMES[locale]}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
  const spokenLanguage = (
    <section className="studio-card" aria-labelledby="spoken-language">
      <h3 id="spoken-language">{t("studio.tray.language")}</h3>
      <label>
        {t("studio.settings.dictationLanguage")}
        <select
          value={state.sttLanguage}
          onChange={(e) => state.setSttLanguage(e.target.value)}
        >
          <option value="auto">{t("studio.settings.languageAuto")}</option>
          <LanguageOptions own />
        </select>
      </label>
      <LanguageHint
        languages={state.sttLanguage === "auto" ? [] : [state.sttLanguage]}
      />
    </section>
  );
  const processing = (
    <section className="studio-card" aria-labelledby="processing">
      <h3 id="processing">{t("studio.settings.onlineTitle")}</h3>
      <label>
        {t("studio.mode.label")}
        <select
          aria-describedby="processing-effect"
          value={state.privacyLevel}
          onChange={(e) =>
            state.setPrivacyLevel(e.target.value as "local" | "cloud")
          }
        >
          <option value="local">{t("studio.mode.local")}</option>
          <option value="cloud">{t("studio.mode.cloud")}</option>
        </select>
      </label>
      <p className="studio-muted" id="processing-effect">
        {t(
          state.privacyLevel === "local"
            ? "studio.mode.localHint"
            : "studio.mode.cloudHint",
        )}
      </p>
      <p className="studio-muted">{t("studio.settings.modeHint")}</p>
    </section>
  );
  const bubble = (
    <section className="studio-card" aria-labelledby="bubble-settings">
      <h3 id="bubble-settings">{t("studio.settings.bubbleTitle")}</h3>
      <p className="studio-muted">
        {t("studio.settings.bubbleHint", {
          toggle: toggleKeys,
          hold: holdKeys,
          cancel: cancelKeys,
        })}
      </p>
      <label>
        {t("studio.settings.bubbleShow")}
        <select
          value={bubbleVisibility}
          onChange={(e) => {
            const next = e.target.value as BubbleVisibility;
            setBubbleVisibility(next);
            saveBubbleVisibility(next);
          }}
        >
          <option value="dictating">
            {t("studio.settings.bubbleDictating")}
          </option>
          <option value="always">{t("studio.settings.bubbleAlways")}</option>
          <option value="off">{t("studio.settings.bubbleOff")}</option>
        </select>
      </label>
      <StudioBubbleText disabled={bubbleVisibility === "off"} />
      <StudioBubblePlace />
      <HideFromSharing />
    </section>
  );
  const pages: Record<SettingsGroup, ReactNode> = {
    shortcuts: <StudioShortcuts />,
    microphone: (
      <>
        <MicrophoneSettings />
        <StartAndEnd />
        <StudioSpokenStart />
        <StudioSoundSettings />
      </>
    ),
    languages: (
      <>
        {spokenLanguage}
        <MyLanguages />
        <TranslateDictations />
      </>
    ),
    model: (
      <>
        <StudioLocalModel />
        <ModelMemory />
      </>
    ),
    writing: (
      <>
        <StudioWritingRules />
        <LearnWordsSettings />
        <CommandSettings />
      </>
    ),
    cleanup: <StudioCleanup />,
    paste: (
      <>
        <StudioPasteSettings />
        <AroundTheCursor />
      </>
    ),
    bubble,
    calls: (
      <>
        <StudioCallSettings />
        <StudioSummaryTemplates />
      </>
    ),
    assistant: <StudioAssistant />,
    connect: (
      <>
        <StudioAiTools />
        <StudioOwnProgram />
        <ScriptSettings />
      </>
    ),
    look: (
      <>
        <StudioAppearance />
        {interfaceLanguage}
      </>
    ),
    privacy: (
      <>
        {processing}
        <WhatStays />
        <RecordingsKept onLibraryChanged={onLibraryChanged} />
        <DeleteEverything onLibraryChanged={onLibraryChanged} />
      </>
    ),
    system: (
      <>
        <StudioStartupSettings />
        <StudioUpdates />
        <StudioSetup />
        <StudioSync />
      </>
    ),
    help: (
      <>
        <FirstStepsCard />
        <StudioDiagnostics />
      </>
    ),
  };
  return (
    <div className="studio-page studio-settings">
      <h1 className="studio-heard">{t("studio.nav.settings")}</h1>
      <StudioDamaged kind="settings" />
      <StudioSettingsGroups pages={pages} />
      {!isTauriRuntime() && (
        <p className="studio-notice">{t("studio.settings.previewNotice")}</p>
      )}
    </div>
  );
}
