import { useEffect, useRef } from "react";

/** A status line that scrolls itself into view so feedback is never below the fold. */
export function StatusNotice({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [text]);
  return (
    <p ref={ref} role="status" className="studio-notice">
      {text}
    </p>
  );
}
