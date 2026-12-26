import { X } from "lucide-react";
import { useT } from "../../i18n";
import { useReaderStore } from "../../reader/readerStore";

/** What went wrong last, said once and until it is closed. */
export function ReaderProblems() {
  const t = useT();
  const problem = useReaderStore((state) => state.problem);
  // A missing password is asked for in its own window.
  const asking =
    problem?.code === "passwordNeeded" || problem?.code === "passwordWrong";
  if (!problem || asking) return null;
  return (
    <div className="reader-notice bad" role="alert">
      <p>{problem.text}</p>
      <button
        type="button"
        className="studio-icon-button"
        aria-label={t("studio.reader.dismiss")}
        onClick={useReaderStore.getState().clearProblem}
      >
        <X size={15} />
      </button>
    </div>
  );
}
