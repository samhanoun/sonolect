import { useState } from "react";
import { useT } from "../../i18n";
import { useReaderStore } from "../../reader/readerStore";
import { ReaderDialog } from "./ReaderDialog";
import { forgetFile, importFile, useReaderView } from "./pageState";

/**
 * Asks for the password of a file. It is used once to open the file, and is
 * kept nowhere.
 */
export function PasswordDialog() {
  const t = useT();
  const [password, setPassword] = useState("");
  const file = useReaderView((state) => state.file);
  const problem = useReaderStore((state) => state.problem);
  const asking =
    problem?.code === "passwordNeeded" || problem?.code === "passwordWrong";
  if (!file || !asking) return null;
  const close = () => {
    setPassword("");
    forgetFile();
  };
  return (
    <ReaderDialog title={t("studio.reader.passwordTitle")} onClose={close}>
      <form
        className="reader-dialog-body"
        onSubmit={(event) => {
          event.preventDefault();
          setPassword("");
          void importFile(file, password);
        }}
      >
        <p role="alert">{problem.text}</p>
        <p className="reader-note" dir="auto">
          {file.name}
        </p>
        <label className="reader-field">
          {t("studio.reader.password")}
          <input
            data-first
            type="password"
            autoComplete="off"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <div className="reader-dialog-actions">
          <button type="button" className="studio-button ghost" onClick={close}>
            {t("studio.reader.cancel")}
          </button>
          <button type="submit" className="studio-button" disabled={!password}>
            {t("studio.reader.openFile")}
          </button>
        </div>
      </form>
    </ReaderDialog>
  );
}
