import { Download, RefreshCw, RotateCcw } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useT } from "../i18n";
import {
  THIS_VERSION,
  asksAboutUpdates,
  lookEveryDay,
  lookForUpdate,
  mayRestartNow,
  openUpdates,
  restartForUpdate,
  updateLater,
  updatesHere,
  useUpdates,
  whenRestartChanges,
} from "../updates";
import "../styles/updates.css";
import { StudioOption } from "./StudioOption";

/** Whether a restart would interrupt nothing, as it changes. */
const useFree = () => useSyncExternalStore(whenRestartChanges, mayRestartNow);

function NewVersion({ version, notes }: { version: string; notes: string }) {
  const t = useT();
  const free = useFree();
  const restarting = useUpdates(({ step }) => step === "restarting");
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
        disabled={!free || restarting}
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
  const busy =
    step === "looking" || step === "fetching" || step === "restarting";
  const said =
    step === "looking"
      ? t("studio.updates.looking")
      : step === "fetching"
        ? t("studio.updates.fetching")
        : step === "restarting"
          ? t("studio.updates.restarting")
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

/** Above every page: the new version, and the one click that brings it. */
export function UpdateNotice() {
  const t = useT();
  const { ready, failed, later, step } = useUpdates();
  const free = useFree();
  if (!updatesHere()) return null;
  const restarting = step === "restarting";
  const version = ready?.version ?? failed;
  const shown = version !== undefined && (version !== later || restarting);
  const title = t(ready ? "studio.updates.ready" : "studio.updates.failed", {
    version: version ?? "",
  });
  const hint = restarting
    ? "studio.updates.restarting"
    : ready && !free
      ? "studio.updates.ready.busy"
      : failed === version
        ? "studio.updates.failed.hint"
        : "studio.updates.now.hint";
  return (
    <>
      {/* Always there, so that a screen reader says what appears in it. */}
      <p role="status" className="studio-update-heard">
        {restarting ? t(hint) : shown ? title : ""}
      </p>
      {shown && (
        <section
          className="studio-update-notice"
          aria-labelledby="update-notice"
        >
          <Download size={18} aria-hidden="true" />
          <div>
            <h2 id="update-notice">{title}</h2>
            <p>{t(hint)}</p>
            {ready?.notes && (
              <details>
                <summary>{t("studio.updates.notes")}</summary>
                <p>{ready.notes}</p>
              </details>
            )}
          </div>
          <div className="studio-form-buttons">
            {ready ? (
              <button
                type="button"
                className="studio-button"
                disabled={!free || restarting}
                onClick={() => void restartForUpdate()}
              >
                {t("studio.updates.now")}
              </button>
            ) : (
              <button
                type="button"
                className="studio-button"
                // The card shows how far it is, and what is in its way.
                onClick={() => {
                  openUpdates();
                  void lookForUpdate();
                }}
              >
                {t("studio.updates.failed.again")}
              </button>
            )}
            <button
              type="button"
              className="studio-button secondary"
              disabled={restarting}
              onClick={() => {
                updateLater();
                // The button that goes had the focus. This one brings the
                // new version too, when there is one.
                document
                  .querySelector<HTMLElement>(".studio-update-waits")
                  ?.focus();
              }}
            >
              {t("studio.updates.later")}
            </button>
          </div>
        </section>
      )}
    </>
  );
}

/** At the foot of the sidebar: the version, or the one that waits. */
export function SidebarVersion() {
  const t = useT();
  const waiting = useUpdates((state) => state.ready?.version);
  const waits = waiting && t("studio.updates.waits", { version: waiting });
  return (
    <>
      {waits && (
        <button
          type="button"
          className="studio-update-waits"
          title={waits}
          // While something is going on, the card says what it waits for.
          onClick={() =>
            mayRestartNow() ? void restartForUpdate() : openUpdates()
          }
        >
          <Download size={18} aria-hidden="true" />
          <span className="studio-nav-name">{waits}</span>
        </button>
      )}
      <p className="studio-version">
        {t("studio.version")} <span>{THIS_VERSION}</span>
      </p>
    </>
  );
}
