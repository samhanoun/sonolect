import { useEffect, useMemo, useRef, useState } from "react";
import { Tag } from "lucide-react";
import { useT } from "../../i18n";
import { loadLibraryTags, useLibraryTags } from "../../libraryTags";
import { useScratchpad, type Note } from "../../scratchpad";
import { sameTag, tagCounts, tagsOf } from "../../tags";
import { TagField } from "../TagField";

/** The tags of a note, and where they are written. */
export function NoteTags({ note }: { note: Note }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const notes = useScratchpad((state) => state.notes);
  const captures = useLibraryTags((state) => state.captures);
  useEffect(() => {
    if (open) void loadLibraryTags();
  }, [open]);
  const all = useMemo(() => tagCounts(notes, captures), [notes, captures]);
  const tags = tagsOf(note);
  const { tag } = useScratchpad.getState();
  if (open)
    return (
      <TagField
        have={tags}
        all={all}
        onAdd={(one) => void tag(note.id, [...tags, one])}
        onRemove={(one) =>
          void tag(
            note.id,
            tags.filter((own) => !sameTag(own, one)),
          )
        }
        onClose={() => {
          setOpen(false);
          requestAnimationFrame(() => button.current?.focus());
        }}
      />
    );
  return (
    <div className="studio-notes-own-tags">
      {tags.map((one) => (
        <span key={one} className="studio-tag-plain" dir="auto">
          #{one}
        </span>
      ))}
      <button
        ref={button}
        type="button"
        className="studio-link muted"
        onClick={() => setOpen(true)}
      >
        <Tag size={13} aria-hidden="true" />
        {t(tags.length ? "studio.tags.change" : "studio.tags.addFirst")}
      </button>
    </div>
  );
}
