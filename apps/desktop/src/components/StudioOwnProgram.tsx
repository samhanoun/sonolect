import { useEffect, useState } from "react";
import { FileCode, Play, ShieldCheck, Trash2 } from "lucide-react";
import { isTauriRuntime, isWindowsPlatform } from "../desktopNative";
import { useT } from "../i18n";
import {
  acceptOwnProgram,
  askOwnProgram,
  chooseForEach,
  chooseOwnProgram,
  forgetOwnProgram,
  loadOwnPrograms,
  MOST_OWN_PROGRAMS,
  OWN_PROBLEMS,
  programName,
  useOwnPrograms,
  type OwnAnswer,
  type OwnProgram,
} from "../ownProgram";
import { StudioOption } from "./StudioOption";

const EXAMPLES = {
  windows: '$text = @($input) -join "`n"\n$text.Replace("ASAP", "today")',
  others: "#!/bin/sh\nsed 's/ASAP/today/g'",
};

/** One of them: what it is for, and what is wrong with it. */
function Program({
  program,
  busy,
  onWork,
}: {
  program: OwnProgram;
  busy: boolean;
  onWork: (task: () => Promise<void>) => void;
}) {
  const t = useT();
  const { id, path, each, found, changed } = program;
  const name = programName(program);
  return (
    <div role="group" aria-label={name} className="studio-own-program">
      <div>
        <FileCode size={15} aria-hidden />
        <span>
          <strong>{name}</strong>
          <code>{path}</code>
        </span>
        <button
          type="button"
          className="studio-button ghost"
          disabled={busy}
          onClick={() => onWork(() => forgetOwnProgram(id))}
        >
          <Trash2 size={14} />
          {t("studio.ownProgram.remove")}
        </button>
      </div>
      {!found && <p className="studio-notice">{t("studio.ownProgram.gone")}</p>}
      {changed && (
        <div className="studio-notice studio-own-changed">
          <p>{t("studio.ownProgram.changed")}</p>
          <button
            type="button"
            className="studio-button secondary"
            disabled={busy}
            onClick={() => onWork(() => acceptOwnProgram(id))}
          >
            <ShieldCheck size={14} />
            {t("studio.ownProgram.accept")}
          </button>
        </div>
      )}
      <StudioOption
        title={t("studio.ownProgram.each")}
        checked={each}
        disabled={busy}
        onChange={(on) => onWork(() => chooseForEach(on ? id : null))}
      />
    </div>
  );
}

/**
 * Programs of the user's own: one that each dictation goes through, or some
 * to start from the menu of the bubble for what is selected.
 */
export function StudioOwnProgram() {
  const t = useT();
  const native = isTauriRuntime();
  const windows = isWindowsPlatform();
  const programs = useOwnPrograms((state) => state.programs);
  const [busy, setBusy] = useState(false);
  const [sample, setSample] = useState<string>();
  const [chosen, setChosen] = useState("");
  const [answer, setAnswer] = useState<OwnAnswer | null>(null);
  const [problem, setProblem] = useState("");
  const work = async (task: () => Promise<void>) => {
    setBusy(true);
    setAnswer(null);
    setProblem("");
    try {
      await task();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (native) void loadOwnPrograms(true).catch(() => undefined);
  }, [native]);
  const text = sample ?? t("studio.ownProgram.sample");
  const usable = programs.filter(({ found, changed }) => found && !changed);
  const tried = usable.find(({ id }) => id === chosen) ?? usable[0];
  return (
    <section className="studio-card" aria-labelledby="own-program-settings">
      <h3 id="own-program-settings">{t("studio.ownProgram.title")}</h3>
      <p className="studio-muted">
        {t(
          windows ? "studio.ownProgram.hint.windows" : "studio.ownProgram.hint",
        )}
      </p>
      {programs.map((program) => (
        <Program
          key={program.id}
          program={program}
          busy={busy}
          onWork={(task) => void work(task)}
        />
      ))}
      {programs.length < MOST_OWN_PROGRAMS && (
        <div className="studio-editor-actions">
          <button
            type="button"
            className="studio-button secondary"
            disabled={busy || !native}
            onClick={() =>
              void work(() => chooseOwnProgram(t("studio.ownProgram.kind")))
            }
          >
            <FileCode size={15} />
            {t(
              programs.length
                ? "studio.ownProgram.another"
                : "studio.ownProgram.choose",
            )}
          </button>
        </div>
      )}
      {tried && (
        <form
          className="studio-own-try"
          onSubmit={(event) => {
            event.preventDefault();
            void work(async () =>
              setAnswer(await askOwnProgram(text, {}, tried.id)),
            );
          }}
        >
          <label>
            {t("studio.ownProgram.try")}
            <input
              value={text}
              onChange={(event) => setSample(event.target.value)}
            />
          </label>
          {usable.length > 1 && (
            <label className="studio-own-which">
              {t("studio.ownProgram.which")}
              <select
                value={tried.id}
                onChange={(event) => setChosen(event.target.value)}
              >
                {usable.map((one) => (
                  <option key={one.id} value={one.id}>
                    {programName(one)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="submit"
            className="studio-button secondary"
            disabled={busy || !text.trim()}
          >
            <Play size={15} />
            {t("studio.ownProgram.run")}
          </button>
        </form>
      )}
      <div role="status">
        {answer &&
          (answer.how === "text" ? (
            <p className="studio-notice">
              {t("studio.ownProgram.answer")}{" "}
              <strong className="studio-own-answer">{answer.what}</strong>
            </p>
          ) : (
            <p className="studio-notice">
              {t(OWN_PROBLEMS[answer.how])}
              {"what" in answer && ` ${answer.what}`}
            </p>
          ))}
        {problem && <p className="studio-notice">{problem}</p>}
      </div>
      <details className="studio-details">
        <summary>{t("studio.ownProgram.how")}</summary>
        <p className="studio-muted">
          {t(
            windows
              ? "studio.ownProgram.how.windows"
              : "studio.ownProgram.how.others",
          )}
        </p>
        <pre className="studio-code" tabIndex={0}>
          {windows ? EXAMPLES.windows : EXAMPLES.others}
        </pre>
        <p className="studio-muted">{t("studio.ownProgram.how.more")}</p>
      </details>
    </section>
  );
}
