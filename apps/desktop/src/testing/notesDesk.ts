/**
 * What the native side does with the notes of all windows
 * (`local_history/notes.rs`), small enough for the tests of the pages.
 */
import type { NativeCall } from "../privacyControls";
import type { Note, NoteNews, NoteVersion } from "../scratchpad";

type Kept = { rev: number; note: Note };

export class NotesDesk {
  readonly notes = new Map<string, Kept>();
  /** What can be brought back. */
  readonly trash = new Map<string, Kept>();
  /** What was deleted since Sonolect began, and with which change. */
  private readonly gone = new Map<string, Kept>();
  /** The states that somebody can put back, the newest first. */
  readonly versions = new Map<string, NoteVersion[]>();
  rev = 0;
  /** What it could not write yet. The answers say so. */
  problem: string | undefined;
  private emptied = 0;
  private readonly windows = new Map<string, (news: NoteNews) => void>();

  constructor(saved: readonly Note[] = []) {
    for (const note of saved) this.notes.set(note.id, { rev: 0, note });
  }

  /** A window that hears of every change, its own ones too. */
  join(window: string, hear: (news: NoteNews) => void): () => void {
    this.windows.set(window, hear);
    return () => void this.windows.delete(window);
  }

  private tell(news: NoteNews) {
    for (const hear of this.windows.values()) hear(structuredClone(news));
  }

  text = (id: string): string | undefined => this.notes.get(id)?.note.text;

  private take(id: string, note: Note) {
    const rev = (this.rev += 1);
    this.trash.delete(id);
    this.gone.delete(id);
    this.notes.set(id, { rev, note: structuredClone(note) });
    this.tell({ rev, id, note, was: null });
    return { rev, ...(this.problem ? { problem: this.problem } : {}) };
  }

  /** The answer to one of the commands about notes. */
  answer(command: string, args: Record<string, unknown> = {}): unknown {
    const id = args["id"] as string;
    switch (command) {
      case "list_notes":
        return {
          rev: this.rev,
          notes: [...this.notes.values()]
            .filter(({ note }) => note.text.trim())
            .sort((one, two) => two.note.updatedAtMs - one.note.updatedAtMs)
            .map(({ rev, note }) => ({ ...structuredClone(note), rev })),
        };
      case "save_note": {
        const { note, base, seen } = args as {
          note: Note;
          base: number | null;
          seen: number | null;
        };
        const keep = ({ text, updatedAtMs: atMs }: Note) => {
          const isEmptied = !note.text.trim();
          if (text === note.text || !text.trim()) return;
          if (!args["step"] && !isEmptied) return;
          const before = this.versions.get(note.id) ?? [];
          this.versions.set(note.id, [{ atMs, text }, ...before]);
        };
        if ((seen ?? Infinity) < this.emptied)
          return { rev: this.emptied, gone: true };
        // From a file: what the user deleted under its id does not stop it,
        // and stays in the trash.
        if (args["copied"]) {
          const mine = this.trash.get(note.id);
          if (
            mine &&
            (mine.note.text !== note.text || mine.note.tags?.length)
          ) {
            const beside = `${note.id}-before`;
            this.trash.set(beside, {
              ...mine,
              note: { ...mine.note, id: beside },
            });
          }
          this.trash.delete(note.id);
          this.gone.delete(note.id);
          if (!this.text(note.id)?.trim() && !this.versions.has(note.id))
            this.notes.delete(note.id);
        }
        const gone = this.gone.get(note.id);
        if (gone && gone.rev !== base)
          return { rev: gone.rev, was: gone.note.text };
        if (gone) keep(gone.note);
        const kept = this.notes.get(note.id);
        if (kept && kept.rev !== base)
          return { rev: kept.rev, note: structuredClone(kept.note) };
        if (kept) keep(kept.note);
        return this.take(note.id, note);
      }
      case "delete_note": {
        const kept = this.notes.get(id);
        const asItCame = args["asItCame"];
        // Only one that nobody wrote in.
        if (
          asItCame !== undefined &&
          (kept?.note.text !== asItCame ||
            kept.note.tags?.length ||
            this.versions.has(id))
        )
          return { rev: 0 };
        const before = this.gone.get(id);
        if (before) return { rev: before.rev, was: before.note.text };
        const rev = (this.rev += 1);
        this.notes.delete(id);
        // Emptied before it was deleted: what it had goes there.
        const [last] = this.versions.get(id) ?? [];
        const note = kept && {
          ...kept.note,
          text: kept.note.text.trim() ? kept.note.text : (last?.text ?? ""),
        };
        if (note) this.gone.set(id, { rev, note });
        // Its file is still there.
        if (note && asItCame === undefined) this.trash.set(id, { rev, note });
        const was = note?.text ?? null;
        this.tell({ rev, id, note: null, was });
        return { rev, was };
      }
      case "note_versions":
        return structuredClone(this.versions.get(id) ?? []);
      default:
        throw new Error(`Not about notes: ${command}`);
    }
  }

  restore(id: string) {
    const kept = this.trash.get(id);
    if (kept) this.take(id, kept.note);
  }

  /** "Delete all my data". */
  empty() {
    this.emptied = this.rev += 1;
    this.notes.clear();
    this.trash.clear();
    this.gone.clear();
    this.versions.clear();
    this.tell({ rev: this.rev, id: null, note: null, was: null });
  }

  /** Sonolect ends, and starts again: it counts anew. */
  restart() {
    this.rev = 0;
    this.emptied = 0;
    for (const kept of [...this.notes.values(), ...this.trash.values()])
      kept.rev = 0;
    this.gone.clear();
    for (const [id, { note }] of this.notes)
      if (!note.text.trim() && !this.versions.has(id)) this.notes.delete(id);
  }

  call: NativeCall = async <T>(
    command: string,
    args?: Record<string, unknown>,
  ) => this.answer(command, args) as T;
}
