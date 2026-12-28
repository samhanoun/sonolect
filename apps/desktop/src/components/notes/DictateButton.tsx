import { Mic, Square } from "lucide-react";
import { useT } from "../../i18n";
import type { NotesHearing } from "../../notesWindow";

/** Speaks into the note that is open, or stops. */
export function DictateButton({
  hearing,
  keys = "",
  onPress,
}: {
  hearing: NotesHearing;
  /** The shortcut that does it from everywhere. */
  keys?: string;
  onPress: () => void;
}) {
  const t = useT();
  const Icon = hearing === "listening" ? Square : Mic;
  return (
    <button
      type="button"
      className="studio-button secondary"
      disabled={hearing === "writing"}
      title={keys || undefined}
      // A click leaves the cursor where it is.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPress}
    >
      <Icon size={14} aria-hidden="true" />
      {t(
        hearing === "writing"
          ? "studio.library.transcribing"
          : hearing === "listening"
            ? "studio.notes.stop"
            : "studio.notes.dictate",
      )}
    </button>
  );
}
