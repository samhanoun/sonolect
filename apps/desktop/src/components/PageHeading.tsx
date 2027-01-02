import type { ReactNode } from "react";

/**
 * The top of every page: its name, as in the menu, what it is for if the name
 * does not say it, and what can be done with the whole page.
 */
export function PageHeading({
  title,
  hint,
  children,
}: {
  title: ReactNode;
  hint?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="studio-page-heading">
      <div>
        {typeof title === "string" ? <h1>{title}</h1> : title}
        {hint && <p>{hint}</p>}
      </div>
      {children && <div className="studio-page-actions">{children}</div>}
    </div>
  );
}
