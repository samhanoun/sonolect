import { useId, useRef } from "react";
import { Check, ExternalLink } from "lucide-react";
import { useT } from "../i18n";
import { openMacAccess, useMacAccess } from "../macAccess";
import "../styles/macaccess.css";

/**
 * On a Mac: what pasting needs, for as long as it is missing. Nothing
 * elsewhere, and nothing for somebody who has allowed it long ago.
 */
export function StudioMacAccess() {
  const t = useT();
  const title = useId();
  const access = useMacAccess();
  const wasMissing = useRef(false);
  if (access === "missing") wasMissing.current = true;
  if (!access || !wasMissing.current) return null;
  if (access === "allowed")
    return (
      <p role="status" className="studio-mac-access done">
        <Check size={15} aria-hidden="true" />
        {t("studio.macAccess.done")}
      </p>
    );
  return (
    <div className="studio-mac-access" role="group" aria-labelledby={title}>
      <strong id={title}>{t("studio.macAccess.title")}</strong>
      <p>{t("studio.macAccess.hint")}</p>
      <button
        type="button"
        className="studio-button secondary"
        onClick={openMacAccess}
      >
        <ExternalLink size={14} aria-hidden="true" />
        {t("studio.macAccess.open")}
      </button>
    </div>
  );
}
