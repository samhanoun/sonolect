import assert from "node:assert/strict";
import { test } from "node:test";
import { hearingOf, parseNotesSays, type NotesInsert } from "./notesWindow";
import { createRemoteNote } from "./notesWindowBridge";
import { noteForDictation } from "./scratchpad";

const cursor = { before: "We need", after: " milk", selected: "" };

test("only what the small window can say is listened to", () => {
  assert.deepEqual(parseNotesSays({ says: "ready", more: 1 }), {
    says: "ready",
  });
  assert.deepEqual(parseNotesSays({ says: "cursor", id: "a", cursor }), {
    says: "cursor",
    id: "a",
    cursor: { ...cursor, oneLine: false },
  });
  for (const wrong of [
    null,
    "ready",
    { says: "delete" },
    { says: "inserted" },
    { says: "cursor", id: 4, cursor },
    { says: "cursor", id: "a", cursor: { before: "" } },
  ])
    assert.equal(parseNotesSays(wrong), undefined);
});

test("somebody is heard from the first moment on", () => {
  assert.equal(hearingOf("requesting-permission"), "listening");
  assert.equal(hearingOf("recording"), "listening");
  assert.equal(hearingOf("uploading"), "writing");
  assert.equal(hearingOf("error"), "no");
});

function remote({ arrives = true } = {}) {
  const sent: NotesInsert[] = [];
  const written: [string | undefined, string][] = [];
  const timers: (() => void)[] = [];
  const note = createRemoteNote({
    send: async (words) => {
      if (!arrives) throw new Error("There is no such window.");
      sent.push(words);
    },
    write: (id, text) => void written.push([id, text]),
    now: () => 1_000,
    later: (job) => void timers.push(job),
  });
  return {
    note,
    sent,
    written,
    time: () => timers.splice(0).forEach((job) => job()),
  };
}

test("a dictation goes to the small window while the user is in it", () => {
  const { note, sent, written, time } = remote();
  assert.equal(noteForDictation(), undefined);
  note.isInFront(true);
  note.cursorIs("a", { ...cursor, oneLine: false });
  const field = noteForDictation();
  assert.equal(field?.cursor().before, "We need");
  field?.insert("some bread", 4);
  const [words] = sent;
  assert.deepEqual(
    { ...words, token: 0 },
    { token: 0, id: "a", text: "some bread", cursorAt: 4, until: 4_000 },
  );
  note.inserted(words!.token);
  time();
  assert.deepEqual(written, []);
  note.isInFront(false);
  assert.equal(noteForDictation(), undefined);
  note.stop();
});

test("the note in which it began gets it, also when another is open now", () => {
  const { note, sent } = remote();
  note.isInFront(true);
  // Before the window has said which note that is.
  const field = noteForDictation();
  note.cursorIs("a", { ...cursor, oneLine: false });
  note.cursorIs("b", {
    before: "Tea",
    after: "",
    selected: "",
    oneLine: false,
  });
  field?.insert("bread");
  assert.equal(sent[0]?.id, "a");
  assert.equal(field?.cursor().before, "We need");
  assert.equal(noteForDictation()?.cursor().before, "Tea");
  note.stop();
});

test("what the small window does not take is written into the note", async () => {
  const silent = remote();
  silent.note.isInFront(true);
  silent.note.cursorIs("a", { ...cursor, oneLine: false });
  noteForDictation()?.insert("bread");
  assert.deepEqual(silent.written, []);
  silent.time();
  silent.time();
  assert.deepEqual(silent.written, [["a", "bread"]], "once");
  silent.note.stop();

  const gone = remote({ arrives: false });
  gone.note.isInFront(true);
  noteForDictation()?.insert("tea");
  await new Promise((resolve) => setImmediate(resolve));
  gone.time();
  assert.deepEqual(gone.written, [[undefined, "tea"]]);
  gone.note.stop();
});
