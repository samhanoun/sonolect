import { useEffect, useRef, useState } from "react";
import { Cpu, Download, Play } from "lucide-react";
import { useDesktopStore } from "../store/appStore";
import { isTauriRuntime } from "../desktopNative";
import {
  useProviderStore,
  listLocalVoices,
  speakLocally,
  speakUsingProvider,
  type LocalVoice,
  type SpeechFormat,
} from "../providerSettings";
import { StudioModelSelector } from "./StudioModels";
import { StatusNotice } from "./StudioNotice";
import { useT } from "../i18n";

export function StudioSpeech() {
  const [format, setFormat] = useState<SpeechFormat>("mp3");
  const [sampleRate, setSampleRate] = useState(24000);
  const [extension, setExtension] = useState("mp3");
  const [localVoices, setLocalVoices] = useState<LocalVoice[]>([]);
  const [localVoice, setLocalVoice] = useState("");
  const [localRate, setLocalRate] = useState(1.0);
  const [text, setText] = useState(""),
    [url, setUrl] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const {
    preferences,
    models,
    setVoice,
    selectModel,
    refreshModels,
    busy: catalogBusy,
  } = useProviderStore();
  const mode = useDesktopStore((s) => s.privacyLevel);
  const t = useT();
  const mounted = useRef(true);
  const autoLoadedCatalog = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  const isLocalTts = preferences.tts.provider === "local";
  const selected = isLocalTts
    ? undefined
    : models.openrouter.find((model) => model.id === preferences.tts.model);
  useEffect(() => {
    if (!isTauriRuntime() || !isLocalTts) return;
    let cancelled = false;
    void listLocalVoices()
      .then((voices) => {
        if (!cancelled) setLocalVoices(voices);
      })
      .catch((error) => {
        if (!cancelled) {
          setLocalVoices([]);
          setMessage(
            t("studio.speech.localVoicesUnavailable", {
              reason: error instanceof Error ? error.message : String(error),
            }),
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isLocalTts, t]);
  useEffect(() => {
    if (
      !isTauriRuntime() ||
      isLocalTts ||
      mode !== "cloud" ||
      models.openrouter.length > 0 ||
      catalogBusy ||
      autoLoadedCatalog.current
    ) {
      return;
    }
    autoLoadedCatalog.current = true;
    void refreshModels("openrouter");
  }, [isLocalTts, mode, models.openrouter.length, catalogBusy, refreshModels]);
  useEffect(() => {
    if (isLocalTts || !selected) return;
    if (
      selected.voices.length > 0 &&
      (!preferences.voice || !selected.voices.includes(preferences.voice))
    ) {
      setVoice(selected.voices[0] ?? "");
    }
    if (
      selected.formats &&
      selected.formats.length > 0 &&
      !selected.formats.includes(format)
    ) {
      setFormat(
        selected.formats.includes("mp3")
          ? "mp3"
          : selected.formats.includes("wav")
            ? "wav"
            : "pcm",
      );
    }
    if (selected.id.startsWith("heygen/")) {
      if (sampleRate !== 44100) setSampleRate(44100);
    } else if (sampleRate === 44100) {
      setSampleRate(24000);
    }
  }, [isLocalTts, selected, preferences.voice, format, sampleRate, setVoice]);
  const supportsFormat = (candidate: SpeechFormat) =>
    !selected?.formats?.length || selected.formats.includes(candidate);
  const generate = async () => {
    setBusy(true);
    setMessage("");
    try {
      const blob = isLocalTts
        ? await speakLocally(text, localVoice, localRate)
        : await speakUsingProvider(
            text,
            preferences.tts,
            preferences.voice,
            () => useDesktopStore.getState().privacyLevel === "cloud",
            format,
            sampleRate,
          );
      if (mounted.current) {
        setUrl(URL.createObjectURL(blob));
        setExtension(blob.type === "audio/wav" ? "wav" : "mp3");
      }
    } catch (error) {
      if (mounted.current)
        setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  return (
    <div className="studio-page">
      <div className="studio-page-heading">
        <div>
          <p className="studio-eyebrow">{t("studio.speech.eyebrow")}</p>
          <h1>{t("studio.speech.title")}</h1>
          <p>{t("studio.speech.subtitle")}</p>
        </div>
      </div>
      <div className="studio-editor-layout">
        <section className="studio-card studio-editor">
          <div className="studio-section-heading">
            <h3>{t("studio.speech.question")}</h3>
            <span className="studio-tag">{t("studio.task.tts")}</span>
          </div>
          <textarea
            aria-label={t("studio.speech.inputLabel")}
            maxLength={12000}
            placeholder={t("studio.speech.placeholder")}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <div className="studio-editor-footer">
            <span>
              {t("studio.speech.characters", {
                count: text.length.toLocaleString(t.locale),
                max: (12000).toLocaleString(t.locale),
              })}
            </span>
          </div>
          <div className="studio-editor-actions">
            <button
              className="studio-button"
              disabled={!text.trim() || busy}
              onClick={() => void generate()}
            >
              <Play size={16} />
              {busy
                ? t("studio.speech.generating")
                : t("studio.speech.generate")}
            </button>
            {url && (
              <a
                className="studio-button secondary"
                href={url}
                download={`sonolect-speech.${extension}`}
              >
                <Download size={16} />
                {t("studio.speech.download", {
                  format: extension.toUpperCase(),
                })}
              </a>
            )}
          </div>
          {url && <audio className="studio-audio" controls src={url} />}
          {mode === "local" && !isLocalTts && (
            <div className="studio-notice">
              <p>{t("studio.speech.localNotice")}</p>
              <button
                type="button"
                className="studio-button secondary"
                onClick={() => {
                  selectModel("tts", { provider: "local", model: "" });
                  setMessage("");
                }}
              >
                {t("studio.speech.switchToLocal")}
              </button>
            </div>
          )}
          {message && <StatusNotice text={message} />}
        </section>
        <aside className="studio-editor-tools">
          <section className="studio-card">
            <h3>{t("studio.speech.modelVoice")}</h3>
            <StudioModelSelector task="tts" inlineStatus />
            {isLocalTts ? (
              <>
                <label>
                  {t("studio.speech.voice")}
                  <select
                    value={localVoice}
                    onChange={(event) => setLocalVoice(event.target.value)}
                  >
                    <option value="">
                      {t("studio.speech.localVoiceDefault")}
                    </option>
                    {localVoices.map((voice) => (
                      <option key={voice.id} value={voice.id}>
                        {voice.language
                          ? `${voice.name} (${voice.language})`
                          : voice.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("studio.speech.speed")}
                  <select
                    value={localRate}
                    onChange={(event) =>
                      setLocalRate(Number(event.target.value))
                    }
                  >
                    {[0.75, 1, 1.25, 1.5].map((speed) => (
                      <option key={speed} value={speed}>
                        {speed}×
                      </option>
                    ))}
                  </select>
                </label>
                <p className="studio-muted">
                  {t("studio.speech.localOfflineHint")}
                </p>
              </>
            ) : (
              <>
                <label>
                  {t("studio.speech.format")}
                  <select
                    value={format}
                    onChange={(event) =>
                      setFormat(event.target.value as SpeechFormat)
                    }
                  >
                    {supportsFormat("mp3") && <option value="mp3">MP3</option>}
                    {selected?.formats?.includes("wav") && (
                      <option value="wav">
                        {t("studio.speech.wavOption")}
                      </option>
                    )}
                    {supportsFormat("pcm") && (
                      <option value="pcm">
                        {t("studio.speech.pcmOption")}
                      </option>
                    )}
                  </select>
                </label>
                {format === "pcm" && (
                  <label>
                    {t("studio.speech.sampleRate")}
                    <select
                      value={sampleRate}
                      onChange={(event) =>
                        setSampleRate(Number(event.target.value))
                      }
                    >
                      {[16000, 22050, 24000, 44100, 48000].map((rate) => (
                        <option value={rate} key={rate}>
                          {rate.toLocaleString(t.locale)} Hz
                        </option>
                      ))}
                    </select>
                    <small>{t("studio.speech.sampleRateHint")}</small>
                  </label>
                )}
                <p className="studio-muted">{t("studio.speech.formatHint")}</p>
                <label>
                  {t("studio.speech.voice")}
                  {selected?.voices.length ? (
                    <select
                      value={preferences.voice}
                      onChange={(event) => setVoice(event.target.value)}
                    >
                      <option value="">
                        {t("studio.speech.voiceDefault")}
                      </option>
                      {selected.voices.map((voice) => (
                        <option key={voice} value={voice}>
                          {voice}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      placeholder={t("studio.speech.voicePlaceholder")}
                      value={preferences.voice}
                      onChange={(event) => setVoice(event.target.value)}
                    />
                  )}
                </label>
                <p className="studio-muted">{t("studio.speech.voiceHint")}</p>
              </>
            )}
          </section>
          <section className="studio-local-callout small">
            <Cpu size={22} />
            <p>{t("studio.speech.localCallout")}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
