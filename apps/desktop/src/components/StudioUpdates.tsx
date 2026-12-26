import { Download, RefreshCw, RotateCcw } from "lucide-react";
import { callIsBusy, useCall } from "../callStore";
import { dictationIsBusy } from "../dictationBusy";
import { useFileQueue } from "../fileQueue";
import { useT } from "../i18n";
import { useReaderStore } from "../reader/readerStore";
import { useDesktopStore } from "../store/appStore";
import {
  THIS_VERSION,
  asksAboutUpdates,
  canRestart,
  lookEveryDay,
  lookForUpdate,
  openUpdates,
  restartForUpdate,
  updatesHere,
  useUpdates,
} from "../updates";
import "../styles/updates.css";
import { StudioOption } from "./StudioOption";

function NewVersion({ version, notes }: { version: string; notes: string }) {
  const t = useT();
  const dictating = useDesktopStore(dictationIsBusy);
  const files = useFileQueue((state) => state.files);
  const savingAudio = useReaderStore(({ exporting }) => exporting !== null);
  const inCall = useCall(callIsBusy);
  const free = canRestart(dictating || inCall, files, savingAudio);
  return (
    <div className="studio-update-ready">
      <strong>{t("studio.updates.ready", { version })}</strong>
      <p className="studio-muted">
        {t(free ? "studio.updates.ready.hint" : "studio.updates.ready.busy")}
      </p>
      {notes && (
        <details>
          <summary>{t("studio.updates.notes")}</summary>
          <p>{notes}</p>
        </details>
      )}
      <button
        type="button"
        className="studio-button"
        disabled={!free}
        onClick={() => void restartForUpdate()}
      >
        <RotateCcw size={15} aria-hidden="true" />
        {t("studio.updates.restart")}
      </button>
    </div>
  );
}

/** The version, and how a newer one gets here. */
export function StudioUpdates() {
  const t = useT();
  const { daily, answeredAt, step, percent, ready, problem } = useUpdates();
  if (!updatesHere()) return null;
  const busy = step === "looking" || step === "fetching";
  const said =
    step === "looking"
      ? t("studio.updates.looking")
      : step === "fetching"
        ? t("studio.updates.fetching")
        : ready
          ? ""
          : step === "newest"
            ? t("studio.updates.newest")
            : step === "unknown"
              ? t("studio.updates.unknown")
              : "";
  return (
    <section className="studio-card" aria-labelledby="update-settings">
      <h3 id="update-settings">{t("studio.updates.title")}</h3>
      <p className="studio-muted">
        {t("studio.updates.this", { version: THIS_VERSION })}
        {answeredAt !== undefined && (
          <>
            {" "}
            {t("studio.updates.answered", {
              when: new Date(answeredAt).toLocaleString(t.locale, {
                dateStyle: "medium",
                timeStyle: "short",
              }),
            })}
          </>
        )}
      </p>
      {ready && <NewVersion {...ready} />}
      <StudioOption
        title={t("studio.updates.daily")}
        effect={t("studio.updates.daily.effect")}
        checked={daily ?? false}
        onChange={lookEveryDay}
      />
      <button
        type="button"
        className="studio-button secondary studio-update-look"
        disabled={busy}
        onClick={() => void lookForUpdate()}
      >
        <RefreshCw size={15} aria-hidden="true" />
        {t("studio.updates.look")}
      </button>
      {step === "fetching" && (
        <progress
          className="studio-progress"
          aria-label={t("studio.updates.fetching")}
          max={100}
          value={percent}
        />
      )}
      <p role="status" className="studio-update-said">
        {said}
      </p>
      {problem && (
        <p role="alert" className="studio-notice">
          {problem}
        </p>
      )}
    </section>
  );
}

/** Asked once, on the home page, after some use. */
export function UpdateQuestion({ recordings }: { recordings: number }) {
  const t = useT();
  const daily = useUpdates((state) => state.daily);
  if (!updatesHere() || !asksAboutUpdates({ daily }, recordings)) return null;
  return (
    <section className="studio-update-question" aria-labelledby="update-ask">
      <div>
        <h2 id="update-ask">{t("studio.updates.ask")}</h2>
        <p>{t("studio.updates.daily.effect")}</p>
      </div>
      <div className="studio-form-buttons">
        <button
          type="button"
          className="studio-button"
          onClick={() => lookEveryDay(true)}
        >
          {t("studio.updates.ask.yes")}
        </button>
        <button
          type="button"
          className="studio-button secondary"
          onClick={() => lookEveryDay(false)}
        >
          {t("studio.updates.ask.no")}
        </button>
      </div>
    </section>
  );
}

/** At the foot of the sidebar: the version, or the one that waits. */
export function SidebarVersion() {
  const t = useT();
  const waiting = useUpdates((state) => state.ready?.version);
  return (
    <>
      {waiting && (
        <button
          type="button"
          className="studio-update-waits"
          onClick={openUpdates}
        >
          <Download size={14} aria-hidden="true" />
          {t("studio.updates.waits", { version: waiting })}
        </button>
      )}
      <p className="studio-version">
        {t("studio.version")} <span>{THIS_VERSION}</span>
      </p>
    </>
  );
}
