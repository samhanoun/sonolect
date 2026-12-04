import { useLocales } from "expo-localization";
import { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from "react-native";
import { useLocalSearchParams } from "expo-router";

import { openPrivacyPolicy, privacyPolicyUrl } from "../src/appInfo";
import {
  DICTATION_LANGUAGES,
  RETENTION_DAY_CHOICES,
  keepsHistory,
  type CompanionSettings,
  type PrivacyLevel,
  type RetentionDays,
} from "../src/domain";
import { API_FEATURES_ENABLED } from "../src/features";
import { LANGUAGE_NAMES, strings } from "../src/i18n";
import { formattingLocale } from "../src/library";
import { isAllowedApiUrl } from "../src/localApi";
import { noticeText, storageBanner } from "../src/notices";
import {
  clearHistoryPrompt,
  historyOffConfirmation,
  historyOffPrompt,
  retentionPrompt,
} from "../src/settingsPolicy";
import { syncController, useCompanionStore } from "../src/store";
import { useSyncView } from "../src/sync/useSync";
import { showFailure } from "../src/ui/actions";
import {
  Button,
  Card,
  Chip,
  Label,
  NoticeBanner,
  Segmented,
  TextLink,
  Title,
  ToggleRow,
  inputColors,
} from "../src/ui/components";
import { confirm } from "../src/ui/confirm";
import { askEraseAll } from "../src/ui/eraseAll";
import { FadeIn, GlassScreen } from "../src/ui/glass";
import { useTabBarClearance } from "../src/ui/GlassTabBar";
import { OnlineEditingSection } from "../src/ui/OnlineEditingSection";
import { SyncSection } from "../src/ui/SyncSection";
import { colors, fonts, glass, radius, space } from "../src/ui/theme";
import { VoiceKeyboardCard } from "../src/ui/VoiceKeyboardCard";

type TestState = "idle" | "testing" | "ok" | "fail";

/** Fixed for the build (app.config.js); null hides the link. */
const POLICY_URL = privacyPolicyUrl();

export default function SettingsScreen() {
  const settings = useCompanionStore((s) => s.settings);
  const history = useCompanionStore((s) => s.history);
  const apiToken = useCompanionStore((s) => s.apiToken);
  const dictionary = useCompanionStore((s) => s.dictionary);
  const snippets = useCompanionStore((s) => s.snippets);
  const updateSettings = useCompanionStore((s) => s.updateSettings);
  const setApiToken = useCompanionStore((s) => s.setApiToken);
  const addDictionaryEntry = useCompanionStore((s) => s.addDictionaryEntry);
  const removeDictionaryEntry = useCompanionStore(
    (s) => s.removeDictionaryEntry,
  );
  const addSnippet = useCompanionStore((s) => s.addSnippet);
  const removeSnippet = useCompanionStore((s) => s.removeSnippet);
  const clearHistory = useCompanionStore((s) => s.clearHistory);
  const eraseAll = useCompanionStore((s) => s.eraseAll);
  const notice = useCompanionStore((s) => s.notice);
  const storageDegraded = useCompanionStore((s) => s.storageDegraded);
  const dismissNotice = useCompanionStore((s) => s.dismissNotice);
  const t = strings(settings.uiLanguage);
  const banner = storageBanner(notice, storageDegraded);
  const clearance = useTabBarClearance();
  // Builds with a sync server only (features.ts SYNC_URL, never on web).
  const sync = syncController();
  const syncOn = useSyncView(sync)?.status === "on";
  const locale = formattingLocale(
    settings.uiLanguage,
    useLocales()[0]?.languageTag,
  );

  const [url, setUrl] = useState(settings.localApiUrl ?? "");
  const [token, setToken] = useState(apiToken ?? "");
  const [apiMessage, setApiMessage] = useState<string | null>(null);
  const [test, setTest] = useState<TestState>("idle");
  const [spoken, setSpoken] = useState("");
  const [written, setWritten] = useState("");
  const [trigger, setTrigger] = useState("");
  const [body, setBody] = useState("");
  /** Bumped by Erase all data, so the online editing fields start empty. */
  const [erased, setErased] = useState(0);

  // A Capture notice's "Online editing settings" lands on that section.
  const params = useLocalSearchParams<{ section?: string; at?: string }>();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const onlineY = useRef<number | null>(null);
  const scrollToOnline = useRef(false);
  const showOnline = () => {
    const y = onlineY.current;
    if (y === null) return false;
    scrollRef.current?.scrollTo({
      y: Math.max(0, y - space.md),
      animated: true,
    });
    return true;
  };
  useEffect(() => {
    if (params.section !== "online") return;
    scrollToOnline.current = !showOnline();
  }, [params.section, params.at]);

  const urlValid = !url.trim() || isAllowedApiUrl(url.trim());

  // One confirmation at a time: a second tap while it is open does nothing.
  const confirming = useRef(false);

  /**
   * Applies a settings change. A change that turns history off deletes the
   * saved notes, so it asks first; Cancel leaves the settings as they were
   * (data-4, ux-7).
   */
  const changeSettings = async (patch: Partial<CompanionSettings>) => {
    if (confirming.current) return;
    const state = useCompanionStore.getState();
    const confirmation = historyOffConfirmation(
      state.settings,
      { ...state.settings, ...patch },
      state.history.length,
      state.storageDegraded,
    );
    if (confirmation) {
      confirming.current = true;
      try {
        const confirmed = await confirm({
          ...historyOffPrompt(t, confirmation),
          confirmLabel: t.settings.deleteNotes,
          cancelLabel: t.common.cancel,
          destructive: true,
        });
        if (!confirmed) return;
      } finally {
        confirming.current = false;
      }
    }
    await updateSettings(patch);
  };

  /**
   * Changes how long notes are kept. A shorter limit deletes the notes
   * already past it, so it asks first and says how many.
   */
  const changeRetention = async (retentionDays: RetentionDays) => {
    if (confirming.current) return;
    const state = useCompanionStore.getState();
    if (retentionDays === state.settings.retentionDays) return;
    const prompt = state.storageDegraded
      ? null
      : retentionPrompt(t, state.history, retentionDays, Date.now());
    if (prompt) {
      confirming.current = true;
      try {
        const confirmed = await confirm({
          ...prompt,
          confirmLabel: t.settings.deleteNotes,
          cancelLabel: t.common.cancel,
          destructive: true,
        });
        if (!confirmed) return;
      } finally {
        confirming.current = false;
      }
    }
    await updateSettings({ retentionDays });
  };

  const clearPrompt = clearHistoryPrompt(
    t,
    history.length,
    storageDegraded,
    syncOn,
  );

  /**
   * Erase all data. With sync on it also forgets the sync key, and offers
   * to delete the server copy first; when that fails, nothing is erased.
   */
  const erase = async () => {
    if (confirming.current) return;
    confirming.current = true;
    let choice: "here" | "everywhere" | null;
    try {
      choice = await askEraseAll(t, syncOn);
    } finally {
      confirming.current = false;
    }
    if (!choice) return;
    const outcome = await eraseAll({
      deleteServerCopy: choice === "everywhere",
    });
    if (outcome === "serverCopyKept") {
      showFailure(t.sync.deleteFailed);
      return;
    }
    setUrl("");
    setToken("");
    setErased((count) => count + 1);
  };

  const saveApi = async () => {
    if (!urlValid) return;
    await updateSettings({ localApiUrl: url.trim() || undefined });
    await setApiToken(token);
    setApiMessage(t.settings.apiSaved);
    setTest("idle");
  };

  const testApi = async () => {
    if (!url.trim() || !urlValid) return;
    setTest("testing");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(new URL("/health", url.trim()).toString(), {
        signal: controller.signal,
        headers: { accept: "application/json" },
      });
      setTest(response.ok ? "ok" : "fail");
    } catch {
      setTest("fail");
    } finally {
      clearTimeout(timer);
    }
  };

  const privacyOptions: { value: PrivacyLevel; label: string }[] = [
    { value: "standard", label: t.settings.privacyLevels.standard },
    { value: "local_first", label: t.settings.privacyLevels.local_first },
    { value: "ephemeral", label: t.settings.privacyLevels.ephemeral },
  ];

  return (
    <GlassScreen>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.container,
            { paddingBottom: clearance + space.xl },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <FadeIn>
            <Title>{t.settings.title}</Title>
          </FadeIn>
          {banner ? (
            <NoticeBanner
              text={noticeText(t, banner.notice)}
              {...(banner.dismissable
                ? {
                    actionLabel: t.capture.actions.dismiss,
                    onAction: dismissNotice,
                  }
                : {})}
            />
          ) : null}

          <FadeIn index={1} style={styles.section}>
            <Label heading>{t.settings.privacy}</Label>
            <Segmented
              accessibilityLabel={t.settings.privacy}
              options={privacyOptions}
              value={settings.privacyLevel}
              onChange={(privacyLevel) => void changeSettings({ privacyLevel })}
            />
            <Text style={styles.help}>
              {t.settings.privacyHelp[settings.privacyLevel]}
            </Text>
            {settings.privacyLevel !== "standard" ? (
              <>
                <Card style={styles.toggles}>
                  <ToggleRow
                    label={t.settings.allowSystemService}
                    value={settings.allowSystemService}
                    onChange={(allowSystemService) =>
                      void updateSettings({ allowSystemService })
                    }
                    last
                  />
                </Card>
                <Text style={styles.help}>
                  {t.settings.allowSystemServiceHelp}
                </Text>
              </>
            ) : null}
          </FadeIn>

          <Card style={styles.toggles} enterIndex={2}>
            <ToggleRow
              label={t.settings.saveHistory}
              value={
                settings.saveHistory && settings.privacyLevel !== "ephemeral"
              }
              // Ephemeral never saves: the switch would only snap back.
              disabled={settings.privacyLevel === "ephemeral"}
              onChange={(saveHistory) => void changeSettings({ saveHistory })}
            />
            <ToggleRow
              label={t.settings.haptics}
              value={settings.hapticsEnabled}
              onChange={(hapticsEnabled) =>
                void updateSettings({ hapticsEnabled })
              }
              last={!API_FEATURES_ENABLED}
            />
            {API_FEATURES_ENABLED ? (
              <ToggleRow
                label={t.settings.sync}
                value={settings.cloudSyncEnabled}
                onChange={(cloudSyncEnabled) =>
                  void updateSettings({ cloudSyncEnabled })
                }
                last
              />
            ) : null}
          </Card>

          {keepsHistory(settings) ? (
            <FadeIn index={2} style={styles.section}>
              <Label heading>{t.settings.retention}</Label>
              <View style={styles.chips}>
                {RETENTION_DAY_CHOICES.map((days) => (
                  <Chip
                    key={days}
                    label={t.settings.retentionChoices[days]}
                    selected={settings.retentionDays === days}
                    onPress={() => void changeRetention(days)}
                  />
                ))}
              </View>
              <Text style={styles.help}>
                {t.settings.retentionHelp(settings.retentionDays)}
              </Text>
            </FadeIn>
          ) : null}

          {sync ? (
            <SyncSection
              sync={sync}
              t={t}
              locale={locale}
              noteCount={history.length}
              enterIndex={3}
            />
          ) : null}

          <VoiceKeyboardCard enterIndex={3} />

          <FadeIn index={4} style={styles.section}>
            <Label heading>{t.settings.dictation}</Label>
            <View style={styles.chips}>
              {DICTATION_LANGUAGES.map((language) => (
                <Chip
                  key={language}
                  label={LANGUAGE_NAMES[language] ?? language}
                  selected={settings.language === language}
                  onPress={() => void updateSettings({ language })}
                />
              ))}
            </View>
          </FadeIn>

          <FadeIn index={5} style={styles.section}>
            <Label heading>{t.settings.interface}</Label>
            <Segmented
              accessibilityLabel={t.settings.interface}
              options={[
                { value: "en", label: "English" },
                { value: "fr", label: "Français" },
              ]}
              value={settings.uiLanguage}
              onChange={(uiLanguage) => void updateSettings({ uiLanguage })}
            />
          </FadeIn>

          {/* Independent of the API: the phone calls the provider itself. */}
          <View
            onLayout={(event) => {
              onlineY.current = event.nativeEvent.layout.y;
              if (scrollToOnline.current)
                scrollToOnline.current = !showOnline();
            }}
          >
            <OnlineEditingSection key={erased} />
          </View>

          {API_FEATURES_ENABLED ? (
            <View style={styles.section}>
              <Label heading>{t.settings.api}</Label>
              <Card>
                <Text style={styles.fieldLabel} nativeID="api-url-label">
                  {t.settings.apiUrl}
                </Text>
                <TextInput
                  accessibilityLabelledBy="api-url-label"
                  accessibilityLabel={t.settings.apiUrl}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  placeholder="https://api.example.com"
                  placeholderTextColor={colors.muted}
                  value={url}
                  onChangeText={(value) => {
                    setUrl(value);
                    setApiMessage(null);
                  }}
                  style={[styles.input, !urlValid && styles.inputError]}
                  {...inputColors}
                />
                <Text style={styles.fieldLabel}>{t.settings.apiToken}</Text>
                <TextInput
                  accessibilityLabel={t.settings.apiToken}
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry
                  placeholder="••••••••"
                  placeholderTextColor={colors.muted}
                  value={token}
                  onChangeText={setToken}
                  style={styles.input}
                  {...inputColors}
                />
                <Text
                  style={[styles.help, !urlValid && { color: colors.danger }]}
                >
                  {!urlValid
                    ? t.settings.apiInvalid
                    : (apiMessage ??
                      (test === "ok"
                        ? t.settings.testOk
                        : test === "fail"
                          ? t.settings.testFail
                          : settings.localApiUrl
                            ? settings.localApiUrl
                            : t.settings.apiNotSet))}
                </Text>
                <View style={styles.row}>
                  <Button
                    variant="primary"
                    label={t.settings.save}
                    disabled={!urlValid}
                    onPress={() => void saveApi()}
                  />
                  <Button
                    label={
                      test === "testing" ? t.settings.testing : t.settings.test
                    }
                    disabled={!url.trim() || !urlValid || test === "testing"}
                    onPress={() => void testApi()}
                  />
                </View>
              </Card>
            </View>
          ) : null}

          <View style={styles.section}>
            <Label heading>{t.settings.dictionary}</Label>
            <Card>
              <Text style={styles.help}>{t.settings.dictionaryHelp}</Text>
              {dictionary.map((entry) => (
                <View key={entry.id} style={styles.entry}>
                  <Text style={styles.entryText} numberOfLines={2}>
                    {entry.spoken} <Text style={{ color: colors.lime }}>→</Text>{" "}
                    {entry.replacement}
                  </Text>
                  <Button
                    compact
                    icon="close"
                    accessibilityLabel={`${t.settings.remove} ${entry.spoken}`}
                    onPress={() => void removeDictionaryEntry(entry.id)}
                  />
                </View>
              ))}
              <View style={styles.pair}>
                <TextInput
                  accessibilityLabel={t.settings.spoken}
                  placeholder={t.settings.spoken}
                  placeholderTextColor={colors.muted}
                  value={spoken}
                  onChangeText={setSpoken}
                  style={[styles.input, styles.pairInput]}
                  {...inputColors}
                />
                <TextInput
                  accessibilityLabel={t.settings.written}
                  placeholder={t.settings.written}
                  placeholderTextColor={colors.muted}
                  value={written}
                  onChangeText={setWritten}
                  style={[styles.input, styles.pairInput]}
                  {...inputColors}
                />
              </View>
              <Button
                icon="plus"
                label={t.settings.add}
                disabled={!spoken.trim() || !written.trim()}
                onPress={async () => {
                  if (await addDictionaryEntry(spoken, written)) {
                    setSpoken("");
                    setWritten("");
                  }
                }}
              />
            </Card>
          </View>

          <View style={styles.section}>
            <Label heading>{t.settings.snippets}</Label>
            <Card>
              <Text style={styles.help}>{t.settings.snippetsHelp}</Text>
              {snippets.map((snippet) => (
                <View key={snippet.id} style={styles.entry}>
                  <View style={styles.flex}>
                    <Text style={styles.entryText}>{snippet.trigger}</Text>
                    <Text style={styles.help} numberOfLines={2}>
                      {snippet.body}
                    </Text>
                  </View>
                  <Button
                    compact
                    icon="close"
                    accessibilityLabel={`${t.settings.remove} ${snippet.trigger}`}
                    onPress={() => void removeSnippet(snippet.id)}
                  />
                </View>
              ))}
              <TextInput
                accessibilityLabel={t.settings.trigger}
                placeholder={t.settings.trigger}
                placeholderTextColor={colors.muted}
                value={trigger}
                onChangeText={setTrigger}
                style={styles.input}
                {...inputColors}
              />
              <TextInput
                accessibilityLabel={t.settings.body}
                placeholder={t.settings.body}
                placeholderTextColor={colors.muted}
                value={body}
                onChangeText={setBody}
                multiline
                style={[styles.input, styles.multiline]}
                {...inputColors}
              />
              <Button
                icon="plus"
                label={t.settings.add}
                disabled={!trigger.trim() || !body.trim()}
                onPress={async () => {
                  if (await addSnippet(trigger, body)) {
                    setTrigger("");
                    setBody("");
                  }
                }}
              />
            </Card>
          </View>

          <View style={styles.section}>
            <Label heading>{t.settings.data}</Label>
            <View style={styles.row}>
              <Button
                variant="danger"
                icon="trash"
                label={t.settings.clearHistory}
                // Nothing to delete: no notes, and none that couldn't be read.
                disabled={clearPrompt === null}
                onPress={async () => {
                  if (
                    clearPrompt !== null &&
                    (await confirm({
                      ...clearPrompt,
                      confirmLabel: t.settings.clearButton,
                      cancelLabel: t.common.cancel,
                      destructive: true,
                    }))
                  )
                    await clearHistory("everywhere");
                }}
              />
              <Button
                variant="danger"
                label={t.settings.eraseAll}
                onPress={() => void erase()}
              />
            </View>
            <Text style={styles.help}>
              {syncOn ? t.sync.about : t.settings.about}
            </Text>
            {POLICY_URL ? (
              <TextLink
                label={t.settings.privacyPolicy}
                onPress={() => openPrivacyPolicy(POLICY_URL)}
              />
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </GlassScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: space.xl, gap: space.xl },
  section: { gap: space.sm },
  toggles: { paddingVertical: 4, gap: 0 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  help: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
  },
  fieldLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.text,
  },
  input: {
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.md,
    // Set into the glass card: darker than it, with a 3:1 outline (ux-26).
    backgroundColor: glass.well,
    borderWidth: 1,
    borderColor: colors.lineInteractive,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 15,
  },
  inputError: { borderColor: colors.danger },
  multiline: { minHeight: 80, textAlignVertical: "top" },
  row: { flexDirection: "row", gap: space.sm, flexWrap: "wrap" },
  pair: { flexDirection: "row", gap: space.sm },
  // Two fields share the row; without minWidth 0 a field keeps its
  // intrinsic width and pushes the second one past the card's edge.
  pairInput: { flex: 1, minWidth: 0 },
  entry: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  entryText: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: colors.text,
  },
});
