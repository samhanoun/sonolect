/**
 * The speech service of the user's choice: its model, its address and key,
 * where a recording goes, and a test.
 */
import { useEffect, useMemo, useState } from "react";
import { Cpu, Globe, LockKeyhole, Play, RefreshCw } from "lucide-react";
import { useT, type LocaleKeys, type Translator } from "../i18n";
import { hearsNothingOf, unheard } from "../localModel";
import { localModel, lookForLocalModel } from "../preflight";
import {
  nativeProviderCall,
  providerName,
  setProviderMode,
  useProviderStore,
  type ProviderId,
} from "../providerSettings";
import { useDictationSettings } from "../dictationSettings";
import {
  SPEECH_MODELS,
  SPEECH_SERVICES,
  goesToService,
  isOnThisComputer,
  type SpeechService,
} from "../speechServices";
import { useDesktopStore } from "../store/appStore";
import "../styles/services.css";
import { isTauriRuntime } from "../desktopNative";
import { useServerStatus } from "../useServerStatus";
import { askForSetting } from "../settingsPage";
import { ProviderKeyDetails } from "./ProviderKey";
import { ServerAddress } from "./ServerAddress";
import { languageList } from "./StudioModelHints";

const OTHER = "\u0000other";

type ServerStatus = {
  running: boolean;
  address: string;
  here: boolean;
  unencrypted: boolean;
  models: string[];
};

/** The models a service is known for, or any other by its name. */
export function SpeechModelField({ provider }: { provider: SpeechService }) {
  const t = useT();
  const { preferences, models, selectModel } = useProviderStore();
  const { model } = preferences.stt;
  const [other, setOther] = useState(false);
  const offered =
    provider === "server" ? models.server : SPEECH_MODELS[provider];
  const typed =
    other ||
    !offered.length ||
    (model !== "" && !offered.some(({ id }) => id === model));
  const name = t("studio.models.modelFor", { task: t("studio.task.stt") });
  const choose = (model: string) => selectModel("stt", { provider, model });
  return (
    <>
      {offered.length > 0 && (
        <label>
          {t("studio.models.model")}
          <select
            aria-label={name}
            value={typed ? OTHER : model}
            onChange={({ target }) => {
              setOther(target.value === OTHER);
              choose(target.value === OTHER ? "" : target.value);
            }}
          >
            {!model && !typed && (
              <option value="">{t("studio.models.choose")}</option>
            )}
            {offered.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
            <option value={OTHER}>{t("studio.speechModel.another")}</option>
          </select>
        </label>
      )}
      {typed && (
        <label className={offered.length ? "studio-service-typed" : ""}>
          {t("studio.speechModel.name")}
          <input
            // Whoever wants another model types its name next.
            autoFocus={other}
            value={model}
            maxLength={200}
            spellCheck={false}
            autoComplete="off"
            placeholder="whisper-1"
            onChange={({ target }) => choose(target.value)}
          />
        </label>
      )}
    </>
  );
}

/** What a page without the rest of the settings says about a service. */
export function SpeechServiceMissing({
  provider,
}: {
  provider: SpeechService;
}) {
  const t = useT();
  const { keys, preferences, refreshKeyStatus } = useProviderStore();
  useEffect(() => void refreshKeyStatus(), [refreshKeyStatus]);
  const missing: string | false =
    provider === "server"
      ? !preferences.speechServer && t("studio.textModel.noAddress")
      : !keys[provider] &&
        t("studio.textModel.noKey", { provider: providerName(provider) });
  return missing ? (
    <p role="status" className="studio-inline-status">
      {missing}
    </p>
  ) : null;
}

/** Everything about the chosen service beside its model. */
export function SpeechServiceDetails() {
  const t = useT();
  const { preferences, keys, setSpeechServer } = useProviderStore();
  const cloud = useDesktopStore((state) => state.privacyLevel === "cloud");
  const { stt, speechServer = "" } = preferences;
  const { provider } = stt;
  const engine = useSpeechServer(
    provider === "server" ? speechServer : "",
    cloud,
  );
  // Another key deserves another test.
  const [saved, setSaved] = useState(0);
  if (provider === "local") return null;
  const usable = goesToService(preferences, cloud);
  return (
    <div className="studio-service">
      {provider === "server" && (
        <>
          <ServerAddress
            key={speechServer}
            address={speechServer}
            example="http://127.0.0.1:8000"
            hint={t("studio.speechModel.address.hint")}
            onConnect={setSpeechServer}
          />
          <div className="studio-textai-actions">
            <span role="status">
              {serverLine(t, speechServer, usable, engine)}
            </span>
            {speechServer && usable && (
              <button
                type="button"
                className="studio-button ghost"
                disabled={engine.looking}
                onClick={engine.look}
              >
                <RefreshCw size={15} aria-hidden="true" />
                {t("studio.textModel.look")}
              </button>
            )}
          </div>
        </>
      )}
      <ProviderKeyDetails
        key={provider}
        provider={provider}
        title={t(
          provider === "server"
            ? "studio.speechModel.serverKey"
            : "studio.models.apiKey",
        )}
        open={provider !== "server"}
        onSaved={() => setSaved((saved) => saved + 1)}
      />
      <WhereItGoes
        provider={provider}
        here={provider === "server" && isOnThisComputer(speechServer)}
        usable={usable}
        unencrypted={engine.status?.unencrypted ?? false}
      />
      <TestButton
        key={[provider, stt.model, speechServer, cloud, saved].join(" ")}
        provider={provider}
        model={stt.model}
        ready={
          usable &&
          stt.model.trim() !== "" &&
          (provider === "server" ? speechServer !== "" : keys[provider])
        }
      />
    </div>
  );
}

/** Asks the user's server for its models, and offers them. */
function useSpeechServer(address: string, cloud: boolean) {
  const ask = useMemo(
    () =>
      address && (cloud || isOnThisComputer(address))
        ? async () => {
            await setProviderMode(cloud);
            const status = await nativeProviderCall<ServerStatus>(
              "speech_server_status",
              { address },
            );
            const { preferences, models, selectModel } =
              useProviderStore.getState();
            // Another address was typed meanwhile.
            if (preferences.speechServer !== address) return status;
            useProviderStore.setState({
              models: {
                ...models,
                server: status.models.map((id) => ({
                  id,
                  name: id,
                  capabilities: ["stt"],
                  voices: [],
                })),
              },
            });
            const only = status.models.length === 1 && status.models[0];
            const { stt } = preferences;
            // Not when the user has gone back to another one meanwhile.
            if (only && stt.provider === "server" && !stt.model)
              selectModel("stt", { provider: "server", model: only });
            return status;
          }
        : undefined,
    [address, cloud],
  );
  return useServerStatus(ask);
}

/** One line on how the server is doing. */
function serverLine(
  t: Translator,
  address: string,
  usable: boolean,
  { status, error, looking }: ReturnType<typeof useSpeechServer>,
) {
  if (!address) return t("studio.textModel.noAddress");
  if (!usable) return null;
  if (looking && !status) return t("studio.speechModel.looking");
  if (error) return error;
  if (!status) return null;
  if (!status.running) return t("studio.textModel.noServer");
  return t(
    status.models.length
      ? "studio.speechModel.running"
      : "studio.speechModel.namesNoModels",
    { address: status.address },
  );
}

/** Where a recording goes, and what happens when nobody answers there. */
function WhereItGoes({
  provider,
  here,
  usable,
  unencrypted,
}: {
  provider: ProviderId;
  here: boolean;
  usable: boolean;
  unencrypted: boolean;
}) {
  const t = useT();
  const setActiveView = useDesktopStore((state) => state.setActiveView);
  const modelPath = useDesktopStore((state) => state.whisperConfig.modelPath);
  const [local, setLocal] = useState(() => localModel(modelPath));
  useEffect(() => {
    let current = true;
    void lookForLocalModel(modelPath).then(() => {
      if (current) setLocal(localModel(modelPath));
    });
    return () => {
      current = false;
    };
  }, [modelPath]);
  const sttLanguage = useDesktopStore((state) => state.sttLanguage);
  const mine = useDictationSettings((state) => state.languages);
  // What the local model would have to hear, and does not.
  const missed =
    local?.ready && hearsNothingOf(local, sttLanguage, mine)
      ? unheard(local, sttLanguage === "auto" ? mine : [sttLanguage])
      : [];
  const Icon = here ? Cpu : usable ? Globe : LockKeyhole;
  const goes: LocaleKeys = here
    ? "studio.speechModel.staysHere"
    : !usable
      ? "studio.speechModel.blocked"
      : provider === "server"
        ? "studio.speechModel.sentToServer"
        : "studio.speechModel.sent";
  return (
    <div className="studio-hint studio-service-where">
      <Icon size={18} aria-hidden="true" />
      <div>
        <p>
          {t(goes, { provider: providerName(provider) })}
          {provider === "deepgram" &&
            usable &&
            ` ${t("studio.speechModel.noTraining")}`}
        </p>
        {unencrypted && usable && <p>{t("studio.speechModel.unencrypted")}</p>}
        {usable && local !== undefined && (
          <p>
            {missed.length
              ? t("studio.speechModel.cannotTakeOver", {
                  languages: languageList(missed, t),
                })
              : t(
                  local.ready
                    ? "studio.speechModel.takesOver"
                    : "studio.speechModel.nobodyTakesOver",
                )}{" "}
            {(missed.length > 0 || !local.ready) && (
              <button
                type="button"
                className="studio-link"
                onClick={() => {
                  askForSetting("model");
                  setActiveView("settings");
                }}
              >
                {t(
                  missed.length
                    ? "notice.action.chooseOnlineModel"
                    : "notice.action.getModel",
                )}
              </button>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

function TestButton({
  provider,
  model,
  ready,
}: {
  provider: ProviderId;
  model: string;
  ready: boolean;
}) {
  const t = useT();
  const [state, setState] = useState<
    "idle" | "working" | { ms: number } | { error: string }
  >("idle");
  const test = async () => {
    setState("working");
    try {
      await setProviderMode(
        useDesktopStore.getState().privacyLevel === "cloud",
      );
      setState({
        ms: await nativeProviderCall<number>("test_speech_service", {
          provider,
          model,
        }),
      });
    } catch (error) {
      setState({
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };
  return (
    <div className="studio-textai-actions">
      <button
        type="button"
        className="studio-button secondary"
        disabled={!ready || state === "working" || !isTauriRuntime()}
        onClick={() => void test()}
      >
        <Play size={15} aria-hidden="true" />
        {t("studio.speechModel.test")}
      </button>
      <span role="status">
        {state === "idle" && t("studio.speechModel.test.hint")}
        {state === "working" && t("studio.speechModel.testing")}
        {typeof state === "object" &&
          ("ms" in state
            ? t("studio.speechModel.works", {
                time: new Intl.NumberFormat(t.locale, {
                  style: "unit",
                  unit: "second",
                  unitDisplay: "long",
                  maximumFractionDigits: 1,
                }).format(state.ms / 1000),
              })
            : state.error)}
      </span>
    </div>
  );
}

/** The keys of all services that do nothing but speech to text. */
export function SpeechServiceKeys() {
  const t = useT();
  return (
    <section className="studio-card" aria-labelledby="speech-services">
      <h3 id="speech-services">{t("studio.speechModel.services")}</h3>
      <p className="studio-muted">{t("studio.speechModel.services.hint")}</p>
      {SPEECH_SERVICES.map((provider) => (
        <ProviderKeyDetails
          key={provider}
          provider={provider}
          title={providerName(provider)}
        />
      ))}
    </section>
  );
}
