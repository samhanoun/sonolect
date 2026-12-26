import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useT } from "../../i18n";

/** A window over the page. It is open for as long as it is rendered. */
export function ReaderDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    // It opens on its first button, which only closes it: a field is better.
    element?.querySelector<HTMLElement>("[data-first]")?.focus();
    // Closing it, and not only removing it, gives the focus back.
    return () => element?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="reader-dialog"
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") event.stopPropagation();
      }}
    >
      <header>
        <h2 id={heading}>{title}</h2>
        <button
          type="button"
          className="studio-icon-button"
          aria-label={t("studio.reader.close")}
          onClick={onClose}
        >
          <X size={17} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
