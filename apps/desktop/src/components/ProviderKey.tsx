import { useId, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { isTauriRuntime } from "../desktopNative";
import { useT } from "../i18n";
import {
  providerName,
  useProviderStore,
  type ProviderId,
} from "../providerSettings";

/** Saves a key in the store of the system. It is never shown again. */
export function ProviderKey({
  provider,
  titled = false,
  onSaved,
}: {
  provider: ProviderId;
  /** What stands above says already that this is the key. */
  titled?: boolean;
  onSaved?: () => void;
}) {
  const t = useT();
  const field = useId();
  const { keys, saveKey } = useProviderStore();
  const [key, setKey] = useState("");
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      if (await saveKey(provider, key)) {
        setKey("");
        onSaved?.();
      }
    } finally {
      setSaving(false);
    }
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {!titled && <label htmlFor={field}>{t("studio.models.apiKey")}</label>}
      <div className="studio-input-action">
        <input
          id={field}
          type="password"
          aria-label={titled ? t("studio.models.apiKey") : undefined}
          autoComplete="off"
          spellCheck={false}
          value={key}
          onChange={(event) => setKey(event.target.value)}
          placeholder={
            keys[provider]
              ? t("studio.models.replaceKey")
              : provider === "server"
                ? t("studio.speechModel.serverKey")
                : t("studio.models.pasteKey", {
                    provider: providerName(provider),
                  })
          }
        />
        <button
          type="submit"
          className="studio-button"
          disabled={!key.trim() || saving || !isTauriRuntime()}
        >
          {saving ? t("studio.common.saving") : t("studio.models.saveKey")}
        </button>
      </div>
      <p className="studio-key-note">
        <LockKeyhole size={12} aria-hidden="true" />{" "}
        {t("studio.models.keyNote")}
      </p>
    </form>
  );
}

/** One line per service that opens to its key. */
export function ProviderKeyDetails({
  provider,
  title,
  open = false,
  onSaved,
}: {
  provider: ProviderId;
  title: string;
  /** Open while there is no key. */
  open?: boolean;
  onSaved?: () => void;
}) {
  const t = useT();
  const saved = useProviderStore((state) => state.keys[provider]);
  const removeKey = useProviderStore((state) => state.removeKey);
  return (
    <details
      className="studio-details studio-service-key"
      open={open && !saved}
    >
      <summary>
        <strong>{title}</strong>
        <span className={`studio-tag ${saved ? "green" : ""}`}>
          {t(saved ? "studio.models.keySaved" : "studio.models.noKey")}
        </span>
      </summary>
      <ProviderKey
        provider={provider}
        titled
        {...(onSaved ? { onSaved } : {})}
      />
      {saved && (
        <button
          type="button"
          className="studio-link muted"
          onClick={() => void removeKey(provider)}
        >
          {t("studio.models.removeKey")}
        </button>
      )}
    </details>
  );
}
