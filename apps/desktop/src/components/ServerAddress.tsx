import { useState } from "react";
import { useT } from "../i18n";

/**
 * The address of a server of the user's own. Asked only once it is typed in
 * full. Give it the address as key, so that it follows a change from outside.
 */
export function ServerAddress({
  address,
  example,
  hint,
  onConnect,
}: {
  address: string;
  example: string;
  hint: string;
  onConnect: (address: string) => void;
}) {
  const t = useT();
  const [typed, setTyped] = useState(address);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onConnect(typed.trim());
      }}
    >
      <label>
        {t("studio.textModel.address")}
        <span className="studio-input-action">
          <input
            value={typed}
            spellCheck={false}
            autoComplete="off"
            placeholder={example}
            onChange={(event) => setTyped(event.target.value)}
          />
          <button
            type="submit"
            className="studio-button secondary"
            disabled={typed.trim() === address}
          >
            {t("studio.textModel.connect")}
          </button>
        </span>
      </label>
      <p className="studio-muted studio-textai-status">{hint}</p>
    </form>
  );
}
