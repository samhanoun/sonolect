import type { ReactNode } from "react";

/** One thing to switch on or off, and what it does. */
export function StudioOption({
  title,
  effect,
  checked,
  disabled,
  onChange,
}: {
  title: ReactNode;
  effect?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="studio-option">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        <strong>{title}</strong>
        {effect && <small>{effect}</small>}
      </span>
    </label>
  );
}
