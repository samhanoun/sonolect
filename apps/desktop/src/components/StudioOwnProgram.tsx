import { useEffect, useState } from "react";
import { FileCode, Play, Trash2 } from "lucide-react";
import { isTauriRuntime, isWindowsPlatform } from "../desktopNative";
import { useT } from "../i18n";
import {
  askOwnProgram,
  chooseOwnProgram,
  forgetOwnProgram,
  loadOwnProgram,
  OWN_PROBLEMS,
  type OwnAnswer,
  type OwnProgram,
} from "../ownProgram";

const EXAMPLES = {
  windows: '$text = @($input) -join "`n"\n$text.Replace("ASAP", "today")',
  others: "#!/bin/sh\nsed 's/ASAP/today/g'",
};

/** Sends each dictation through a program the user has chosen, or not. */
export function StudioOwnProgram() {
  const t = useT();
  const native = isTauriRuntime();
  const windows = isWindowsPlatform();
  const [program, setProgram] = useState<OwnProgram | null>(null);
  const [busy, setBusy] = useState(false);
  const [sample, setSample] = useState<string>();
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
    if (native) void loadOwnProgram().then(setProgram, () => undefined);
  }, [native]);
  const text = sample ?? t("studio.ownProgram.sample");
  return (
    <section className="studio-card" aria-labelledby="own-program-settings">
      <h3 id="own-program-settings">{t("studio.ownProgram.title")}</h3>
      <p className="studio-muted">{t("studio.ownProgram.hint")}</p>
      {program && (
        <p className="studio-own-program">
          <FileCode size={15} aria-hidden />
          <code>{program.path}</code>
        </p>
      )}
      {program?.found === false && (
        <p className="studio-notice">{t("studio.ownProgram.gone")}</p>
      )}
      <div className="studio-editor-actions">
        <button
          type="button"
          className="studio-button secondary"
          disabled={busy || !native}
          onClick={() =>
            void work(async () =>
              setProgram(await chooseOwnProgram(t("studio.ownProgram.kind"))),
            )
          }
        >
          <FileCode size={15} />
          {t(
            program ? "studio.ownProgram.another" : "studio.ownProgram.choose",
          )}
        </button>
        {program && (
          <button
            type="button"
            className="studio-button secondary"
            disabled={busy}
            onClick={() =>
              void work(async () => {
                await forgetOwnProgram();
                setProgram(null);
              })
            }
          >
            <Trash2 size={15} />
            {t("studio.ownProgram.remove")}
          </button>
        )}
      </div>
      {program?.found && (
        <form
          className="studio-own-try"
          onSubmit={(event) => {
            event.preventDefault();
            void work(async () => setAnswer(await askOwnProgram(text)));
          }}
        >
          <label>
            {t("studio.ownProgram.try")}
            <input
              value={text}
              onChange={(event) => setSample(event.target.value)}
            />
          </label>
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
