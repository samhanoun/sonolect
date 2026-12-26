import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/** A button that opens a small panel beside it. */
export function Flyout({
  name,
  button,
  className = "",
  children,
}: {
  /** What the button and its panel are called. */
  name: string;
  button: ReactNode;
  className?: string;
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const panel = useId();
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [open]);
  const close = () => {
    setOpen(false);
    opener.current?.focus();
  };
  return (
    <div
      ref={root}
      className={`reader-flyout ${className}`}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        // Only this panel: the rest of the app has its own use for Escape.
        event.stopPropagation();
        event.preventDefault();
        close();
      }}
    >
      <button
        ref={opener}
        type="button"
        className="reader-button"
        aria-label={name}
        title={name}
        aria-expanded={open}
        aria-controls={open ? panel : undefined}
        onClick={() => setOpen(!open)}
      >
        {button}
      </button>
      {open && (
        <div
          id={panel}
          role="group"
          aria-label={name}
          className="reader-flyout-panel"
        >
          {typeof children === "function" ? children(close) : children}
        </div>
      )}
    </div>
  );
}
