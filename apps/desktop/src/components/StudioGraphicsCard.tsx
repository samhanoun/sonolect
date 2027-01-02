import { useEffect, useRef, useState } from "react";
import { useT, type LocaleKeys } from "../i18n";
import { isTauriRuntime } from "../desktopNative";
import { nativeProviderCall } from "../providerSettings";

type GraphicsCards = {
  names: string[];
  /** The card to transcribe with, or null for the processor. */
  chosen: string | null;
  /** Why the processor is used all the same. */
  problem: "failed" | "noRoom" | "stopped" | "restart" | null;
};

const PROBLEMS: Record<NonNullable<GraphicsCards["problem"]>, LocaleKeys> = {
  failed: "studio.settings.graphicsFailed",
  noRoom: "studio.settings.graphicsNoRoom",
  stopped: "studio.settings.graphicsStopped",
  restart: "studio.settings.graphicsRestart",
};

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** The graphics cards the local speech engine can use, and the chosen one. */
export function useGraphicsCards(modelPath: string) {
  const [cards, setCards] = useState<GraphicsCards>();
  const [preparing, setPreparing] = useState(false);
  const [message, setMessage] = useState("");
  // Only the answer to the last request counts.
  const request = useRef(0);
  const choosing = useRef(false);
  const ask = async (command: string, args?: Record<string, unknown>) => {
    const own = ++request.current;
    try {
      const result = await nativeProviderCall<GraphicsCards>(command, args);
      if (own === request.current && Array.isArray(result?.names))
        setCards(result);
    } catch (error) {
      if (own === request.current) setMessage(messageOf(error));
    } finally {
      if (own === request.current) {
        choosing.current = false;
        setPreparing(false);
      }
    }
  };
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    // A choice brings its own answer, once the model has been loaded there.
    const refresh = () => {
      if (!cancelled && !choosing.current) void ask("graphics_cards");
    };
    refresh();
    // The model was changed, or a recording has tried the card again.
    void import("@tauri-apps/api/event")
      .then(({ listen }) => listen("local-model-loaded", refresh))
      .then(
        (off) => {
          if (cancelled) return off();
          unlisten = off;
          // It may have been loaded just before.
          refresh();
        },
        () => undefined,
      );
    return () => {
      // The answer to a choice still counts: loading the model takes a while,
      // and the user may look at another page meanwhile.
      cancelled = true;
      unlisten?.();
    };
  }, []);
  return {
    cards,
    preparing,
    message,
    /** Whether the local model runs on a card, as far as is known. */
    inUse: Boolean(cards?.chosen && !cards.problem),
    choose: (name: string | null) => {
      setMessage("");
      choosing.current = true;
      setPreparing(true);
      setCards((now) => now && { ...now, chosen: name, problem: null });
      void ask("choose_graphics_card", { name, modelPath: modelPath || null });
    },
    retry: () => void ask("retry_graphics_cards"),
  };
}

/** Where the local model runs. Nothing on a computer without a usable card. */
export function GraphicsCardSettings({
  cards,
  preparing,
  message,
  choose,
  retry,
}: ReturnType<typeof useGraphicsCards>) {
  const t = useT();
  return (
    <>
      {cards && cards.names.length > 0 && (
        <label>
          {t("studio.settings.graphicsLabel")}
          <select
            value={cards.chosen ?? ""}
            onChange={(event) => choose(event.target.value || null)}
          >
            {cards.names.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            <option value="">{t("studio.settings.graphicsProcessor")}</option>
          </select>
        </label>
      )}
      <p role="status" className="studio-muted">
        {message ||
          (preparing
            ? t("studio.settings.graphicsPreparing")
            : cards?.problem
              ? t(PROBLEMS[cards.problem])
              : "")}
      </p>
      {cards?.problem === "stopped" && (
        <button
          type="button"
          className="studio-button secondary"
          onClick={retry}
        >
          {t("studio.settings.graphicsRetry")}
        </button>
      )}
    </>
  );
}
