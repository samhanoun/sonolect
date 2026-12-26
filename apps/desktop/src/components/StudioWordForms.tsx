import { useId, useRef } from "react";
import { X } from "lucide-react";
import { useT } from "../i18n";
import "../styles/words.css";

/** Parts of what was typed: a comma, or a semicolon, ends each. */
const typed = (text: string) => text.split(/[,;\n]/).map((part) => part.trim());

/** What is in the field, with what was typed last. */
export const allForms = (forms: readonly string[], rest: string) => [
  ...new Set([...forms, ...typed(rest)].filter(Boolean)),
];

/** The ways a word is heard, each to take away, and room for one more. */
export function StudioWordForms({
  label,
  placeholder,
  forms,
  rest,
  onChange,
}: {
  label: string;
  placeholder: string;
  forms: string[];
  /** Typed, and not ended with a comma yet. */
  rest: string;
  onChange: (forms: string[], rest: string) => void;
}) {
  const t = useT();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="words-field">
      <label htmlFor={id}>{label}</label>
      <div
        className="words-forms"
        onMouseDown={(event) => {
          // The whole box is the field.
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          input.current?.focus();
        }}
      >
        {forms.length > 0 && (
          <ul>
            {forms.map((form) => (
              <li key={form}>
                <span>{form}</span>
                <button
                  type="button"
                  aria-label={t("studio.dictionary.removeForm", { form })}
                  onClick={() => {
                    onChange(
                      forms.filter((one) => one !== form),
                      rest,
                    );
                    input.current?.focus();
                  }}
                >
                  <X size={12} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          id={id}
          ref={input}
          value={rest}
          placeholder={
            forms.length ? t("studio.dictionary.oneMoreForm") : placeholder
          }
          onChange={({ target }) => {
            const parts = typed(target.value);
            const last = parts.pop() ?? "";
            onChange(
              parts.length ? allForms(forms, parts.join(",")) : forms,
              parts.length ? last : target.value,
            );
          }}
          onKeyDown={(event) => {
            const last = forms.at(-1);
            if (event.key !== "Backspace" || rest || !last) return;
            // Back in the field, to correct it.
            event.preventDefault();
            onChange(forms.slice(0, -1), last);
          }}
        />
      </div>
    </div>
  );
}
