import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Bubbles,
  ClipboardPaste,
  Cpu,
  Keyboard,
  Languages,
  LifeBuoy,
  MessageSquareText,
  Mic,
  Monitor,
  Palette,
  PenLine,
  Phone,
  Plug,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { find, findAlmost, prepare } from "../findText";
import { useT } from "../i18n";
import {
  GROUP_TEXTS,
  SETTINGS_PARTS,
  type SettingsGroup,
} from "../settingsIndex";
import { askForSetting, openGroup, useSettingsPage } from "../settingsPage";
import { useSettingEntries } from "./StudioSettingsGroups";
import { useActiveOption } from "./useActiveOption";
import "../styles/settings.css";

const ICONS: Record<SettingsGroup, typeof Mic> = {
  shortcuts: Keyboard,
  microphone: Mic,
  languages: Languages,
  model: Cpu,
  writing: PenLine,
  cleanup: Sparkles,
  paste: ClipboardPaste,
  bubble: Bubbles,
  calls: Phone,
  assistant: MessageSquareText,
  connect: Plug,
  look: Palette,
  privacy: ShieldCheck,
  system: Monitor,
  help: LifeBuoy,
};

/** The field that finds a setting by its words. */
function SettingsSearch({ onChoose }: { onChoose: (id: string) => void }) {
  const t = useT();
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const entries = useSettingEntries();
  const prepared = useMemo(() => prepare(entries), [entries]);
  const found = useMemo(() => {
    if (!query.trim()) return [];
    const exact = find(prepared, query);
    return exact.length ? exact : findAlmost(prepared, query);
  }, [prepared, query]);
  const { active, point, optionId, move } = useActiveOption(
    found.length,
    query,
    `${id}-option`,
  );
  const shown = open && query.trim() !== "";
  const choose = (setting: (typeof found)[number] | undefined) => {
    if (!setting) return;
    setOpen(false);
    onChoose(setting.id);
  };
  return (
    <div
      className="studio-settings-search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <Search size={15} aria-hidden="true" />
      <input
        type="text"
        role="combobox"
        aria-label={t("studio.settings.search")}
        placeholder={t("studio.settings.search.placeholder")}
        aria-expanded={shown}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={
          shown && found.length ? optionId(active) : undefined
        }
        autoComplete="off"
        spellCheck={false}
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && query) {
            // The first Esc empties the field, and does nothing else.
            event.stopPropagation();
            setQuery("");
          } else if (event.key === "Enter") {
            event.preventDefault();
            choose(found[active]);
          } else if (shown) move(event);
          else if (event.key === "ArrowDown") setOpen(true);
        }}
      />
      {query && (
        <button
          type="button"
          aria-label={t("studio.settings.search.clear")}
          onClick={(event) => {
            setQuery("");
            event.currentTarget.parentElement?.querySelector("input")?.focus();
          }}
        >
          <X size={14} />
        </button>
      )}
      <div
        className="studio-settings-results"
        hidden={!shown}
        // The focus stays in the field while the mouse chooses.
        onMouseDown={(event) => event.preventDefault()}
      >
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label={t("studio.settings.search")}
        >
          {found.map((setting, index) => (
            <li
              key={setting.id}
              id={optionId(index)}
              role="option"
              data-setting={setting.id}
              aria-selected={index === active}
              onMouseMove={() => point(index)}
              onClick={() => choose(setting)}
            >
              <span>{setting.title}</span>
              {setting.where && <small>{setting.where}</small>}
            </li>
          ))}
        </ul>
        <p
          role="status"
          className={found.length ? "studio-settings-count" : ""}
        >
          {shown &&
            (found.length
              ? t.count("studio.settings.search.found", found.length)
              : t("studio.settings.search.none", { query: query.trim() }))}
        </p>
      </div>
    </div>
  );
}

/**
 * The list of the settings, beside their pages. The stages of a dictation
 * stand on a line, in the order in which a voice goes through them.
 */
export function SettingsMenu() {
  const t = useT();
  const current = useSettingsPage((state) => state.group);
  const list = useRef<HTMLDivElement>(null);
  // In a low window the list is longer than its room.
  useEffect(() => {
    list.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView({ block: "nearest" });
  }, [current]);
  return (
    <div className="studio-settings-menu">
      <SettingsSearch onChoose={askForSetting} />
      <nav aria-label={t("studio.settings.groups")}>
        <div ref={list}>
          {SETTINGS_PARTS.map(({ id, title, groups }) => (
            <div key={id} role="group" aria-labelledby={`settings-part-${id}`}>
              <p id={`settings-part-${id}`}>{t(title)}</p>
              <ul className={id === "path" ? "studio-settings-path" : ""}>
                {groups.map((group) => {
                  const Icon = ICONS[group];
                  return (
                    <li key={group}>
                      <button
                        type="button"
                        data-settings-group={group}
                        aria-current={group === current ? "true" : undefined}
                        onClick={() => openGroup(group)}
                      >
                        <Icon size={17} />
                        {t(GROUP_TEXTS[group].title)}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </nav>
    </div>
  );
}
