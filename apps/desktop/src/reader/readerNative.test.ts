import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { setLocale } from "../i18n";
import * as native from "./readerNative";
import type { ImportedDocument } from "./types";

const WAV = [..."RIFF\0\0\0\0WAVEfmt "].map((c) => c.charCodeAt(0));

/** What `reader_speak` sends: a length, a header and a WAV. */
function answer(header: unknown, sound: number[] = WAV): ArrayBuffer {
  const json = new TextEncoder().encode(
    typeof header === "string" ? header : JSON.stringify(header),
  );
  const bytes = new Uint8Array(4 + json.length + sound.length);
  new DataView(bytes.buffer).setUint32(0, json.length, true);
  bytes.set(json, 4);
  bytes.set(sound, 4 + json.length);
  return bytes.buffer;
}
const HEADER = {
  durationMs: 900,
  sentences: [
    { startMs: 0, endMs: 400 },
    { startMs: 450, endMs: 900 },
  ],
};

describe("the answer of reader_speak", () => {
  it("gives the sound and the times of the sentences", async () => {
    const spoken = native.decodeSpokenPiece(answer(HEADER), 2);
    assert.equal(spoken.durationMs, 900);
    assert.deepEqual(spoken.sentences, HEADER.sentences);
    assert.equal(spoken.audio.type, "audio/wav");
    const sound = new Uint8Array(await spoken.audio.arrayBuffer());
    assert.deepEqual([...sound], WAV);
  });

  it("reads a header that is not only ASCII", () => {
    const header = { ...HEADER, voice: "Élodie, ça va" };
    assert.equal(native.decodeSpokenPiece(answer(header), 2).durationMs, 900);
  });

  it("refuses anything that is not what was agreed", () => {
    const times = (...sentences: unknown[]) => ({ durationMs: 900, sentences });
    const bad: [string, ArrayBuffer][] = [
      ["nothing", new ArrayBuffer(0)],
      ["a length alone", answer(HEADER).slice(0, 4)],
      ["a header cut short", answer(HEADER).slice(0, 20)],
      ["a length past the end", new Uint8Array([255, 255, 255, 255]).buffer],
      ["no JSON", answer("private words")],
      ["null", answer("null")],
      ["no duration", answer({ sentences: HEADER.sentences })],
      ["a negative duration", answer({ ...HEADER, durationMs: -1 })],
      ["one time for two sentences", answer(times({ startMs: 0, endMs: 1 }))],
      ["a time that is null", answer(times(null, null))],
      [
        "times out of order",
        answer(times({ startMs: 5, endMs: 9 }, { startMs: 1, endMs: 9 })),
      ],
      [
        "an end before its start",
        answer(times({ startMs: 0, endMs: 1 }, { startMs: 5, endMs: 4 })),
      ],
      ["no sound", answer(HEADER, [])],
      ["another sound", answer(HEADER, [...WAV].reverse())],
    ];
    for (const [what, bytes] of bad)
      assert.throws(
        () => native.decodeSpokenPiece(bytes, 2),
        // Nothing of the answer is in the message.
        { message: "The voice sent a sound that cannot be read." },
        what,
      );
  });
});

describe("the native commands", () => {
  const globals = globalThis as unknown as Record<string, unknown>;
  let calls: [string, unknown][] = [];
  let reply: (command: string) => unknown = () => null;
  const listeners = new Map<number, { event: string; handler: number }>();
  const callbacks = new Map<number, (message: unknown) => void>();
  let serial = 0;
  const send = (event: string, payload: unknown) => {
    for (const listener of listeners.values())
      if (listener.event === event)
        callbacks.get(listener.handler)?.({ event, id: 1, payload });
  };

  before(() => {
    globals.window = globalThis;
    globals.__TAURI_INTERNALS__ = {
      transformCallback: (callback: (message: unknown) => void) => {
        callbacks.set((serial += 1), callback);
        return serial;
      },
      unregisterCallback: () => undefined,
      invoke: async (command: string, args: Record<string, unknown>) => {
        if (command === "plugin:event|listen") {
          listeners.set((serial += 1), args as never);
          return serial;
        }
        if (command === "plugin:event|unlisten")
          return void listeners.delete(args.eventId as number);
        calls.push([command, args]);
        return reply(command);
      },
    };
    globals.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener: () => undefined,
    };
  });
  after(() => {
    setLocale("en");
    delete globals.window;
    delete globals.__TAURI_INTERNALS__;
    delete globals.__TAURI_EVENT_PLUGIN_INTERNALS__;
  });
  beforeEach(() => {
    calls = [];
    reply = () => null;
  });

  it("sends each command with the names Rust expects", async () => {
    const position = { block: 3, offset: 12 };
    await native.readerVoices();
    await native.cancelVoiceDownload();
    await native.removeVoices();
    await native.cancelSpeech(7);
    await native.listBooks();
    await native.openBook("1-0");
    await native.savePosition("1-0", position, 99);
    await native.renameBook("1-0", "Title");
    await native.setBookLanguage("1-0", "fr");
    await native.setBookLanguage("1-0", null);
    await native.deleteBook("1-0");
    await native.purgeBooks();
    await native.cancelExport();
    assert.deepEqual(
      calls.map(([command, args]) => [command, args ?? {}]),
      [
        ["reader_voices", {}],
        ["reader_cancel_voice_download", {}],
        ["reader_remove_voices", {}],
        ["reader_cancel_speech", { generation: 7 }],
        ["reader_list_books", {}],
        ["reader_open_book", { id: "1-0" }],
        ["reader_save_position", { id: "1-0", position, charactersRead: 99 }],
        ["reader_rename_book", { id: "1-0", title: "Title" }],
        ["reader_set_language", { id: "1-0", language: "fr" }],
        ["reader_set_language", { id: "1-0", language: null }],
        ["reader_delete_book", { id: "1-0" }],
        ["reader_purge_books", {}],
        ["reader_cancel_export", {}],
      ],
    );
  });

  it("asks for speech and reads the answer", async () => {
    reply = () => answer(HEADER);
    const spoken = await native.speakSentences("system:x", ["One.", "Two."], 4);
    assert.deepEqual(calls, [
      [
        "reader_speak",
        { voice: "system:x", sentences: ["One.", "Two."], generation: 4 },
      ],
    ]);
    assert.equal(spoken.sentences.length, 2);
  });

  it("saves a document the way the library keeps it", async () => {
    const document: ImportedDocument = {
      title: "Title",
      format: "paste",
      blocks: [{ kind: "paragraph", text: "Hello." }],
      chapters: [{ title: "One", block: 0 }],
      warnings: [{ code: "partsSkipped", count: 2 }],
    };
    reply = () => ({ id: "1-0", title: "Title" });
    const book = await native.saveBook(document);
    assert.equal(book.id, "1-0");
    assert.equal(book.blocks[0], document.blocks[0]);
    assert.deepEqual(book.chapterList, document.chapters);
    assert.deepEqual(book.warnings, document.warnings);
    assert.deepEqual(calls[0], [
      "reader_save_book",
      {
        book: {
          title: "Title",
          author: null,
          language: null,
          format: "paste",
          blocks: document.blocks,
          chapterList: document.chapters,
          warnings: document.warnings,
          characters: 6,
        },
      },
    ]);
  });

  it("sends no half of a character, and gives back what it sent", async () => {
    reply = () => ({ id: "1-0" });
    const book = await native.saveBook({
      title: "A \ud83d",
      author: "\udc00 B",
      format: "text",
      blocks: [
        { kind: "heading", text: "One \ud83d\ude00", level: 1 },
        { kind: "paragraph", text: "\ude00 Two \ud83d" },
      ],
      chapters: [{ title: "One \ud83d", block: 0 }],
      warnings: [],
    });
    const { book: sent } = calls[0]![1] as { book: Record<string, unknown> };
    assert.equal(sent.title, "A \ufffd");
    assert.equal(sent.author, "\ufffd B");
    assert.deepEqual(sent.chapterList, [{ title: "One \ufffd", block: 0 }]);
    assert.deepEqual(sent.blocks, [
      { kind: "heading", text: "One \u{1f600}", level: 1 },
      { kind: "paragraph", text: "\ufffd Two \ufffd" },
    ]);
    assert.deepEqual(book.blocks, sent.blocks);
    await native.renameBook("1-0", "C \ud83d");
    assert.deepEqual(calls[1]![1], { id: "1-0", title: "C \ufffd" });
  });

  it("hears the progress of a download and of an export until its end", async () => {
    const seen: unknown[] = [];
    reply = (command) => {
      const download = command === "reader_download_voice";
      send(
        download ? native.VOICE_PROGRESS_EVENT : native.EXPORT_PROGRESS_EVENT,
        download
          ? { voice: "natural:fr:estelle", doneBytes: 1, totalBytes: 2 }
          : { done: 1, total: 3, skipped: 0 },
      );
      return "C:/Downloads/Title.ogg";
    };
    await native.downloadVoice("natural:fr:estelle", (p) => seen.push(p));
    assert.equal(listeners.size, 0, "it stops listening");
    const path = await native.exportAudio(
      "Title",
      "system:x",
      [["One."]],
      (p) => seen.push(p),
    );
    assert.equal(path, "C:/Downloads/Title.ogg");
    assert.deepEqual(seen, [
      { voice: "natural:fr:estelle", doneBytes: 1, totalBytes: 2 },
      { done: 1, total: 3, skipped: 0 },
    ]);
    assert.deepEqual(calls[1], [
      "reader_export",
      { title: "Title", voice: "system:x", pieces: [["One."]] },
    ]);
    reply = () => {
      throw "The export was cancelled.";
    };
    await assert.rejects(
      native.exportAudio("Title", "system:x", [], () => undefined),
      { message: "The export was cancelled." },
    );
    assert.equal(listeners.size, 0, "nor after a failure");
  });

  it("gives a failure in the language of the interface", async () => {
    setLocale("fr");
    // A sentence the app already knows in French.
    reply = () => {
      throw "There is no playback device to record.";
    };
    await assert.rejects(native.listBooks(), (error: Error) => {
      assert.notEqual(error.message, "There is no playback device to record.");
      return true;
    });
  });
});

describe("in a browser", () => {
  it("says that the reader needs the app", async () => {
    await assert.rejects(native.listBooks(), /preview/);
  });
});
