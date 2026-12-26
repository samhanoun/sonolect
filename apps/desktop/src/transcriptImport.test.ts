import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { exportTranscript } from "./transcriptExport";
import {
  alreadyThere,
  readTranscripts,
  type ImportedTranscript,
  type TranscriptProblem,
} from "./transcriptImport";

const one = (name: string, content: string): ImportedTranscript => {
  const { transcripts, problem } = readTranscripts(name, content);
  assert.equal(problem, undefined);
  assert.equal(transcripts.length, 1);
  return transcripts[0]!;
};
const refused = (name: string, content: string, why: TranscriptProblem) =>
  assert.equal(readTranscripts(name, content).problem, why, name);
/** "0-1200 Ada: Hello" */
const shown = ({ segments }: ImportedTranscript) =>
  segments.map(
    ({ startMs, endMs, speaker, text }) =>
      `${startMs}-${endMs} ${speaker ? `${speaker}: ` : ""}${text}`,
  );
const local = (...parts: [number, number, number, number, number]) =>
  new Date(...parts).getTime();

describe("subtitles from other apps", () => {
  it("reads SRT with its times and who speaks", () => {
    const read = one(
      "Weekly meeting.srt",
      "\uFEFF1\r\n00:00:01,000 --> 00:00:03,500\r\nAda Lovelace: Good morning.\r\n\r\n" +
        "2\r\n00:00:04,000 --> 00:01:06,250\r\nGrace: Hello &amp; welcome,\r\nall of you.\r\n\r\n" +
        "3\r\n01:00:07,000 --> 01:00:08,000\r\n<i>Thanks.</i>\r\n",
    );
    assert.deepEqual(shown(read), [
      "1000-3500 Ada Lovelace: Good morning.",
      "4000-66250 Grace: Hello & welcome, all of you.",
      "3607000-3608000 Thanks.",
    ]);
    assert.equal(read.title, "Weekly meeting");
    assert.equal(read.durationMs, 3_608_000);
    assert.deepEqual(read.speakers, ["Ada Lovelace", "Grace"]);
    assert.equal(
      read.transcript,
      "Good morning.\n\nHello & welcome, all of you.\n\nThanks.",
    );
  });

  it("does not need the empty lines or the numbers of a damaged SRT", () => {
    assert.deepEqual(
      shown(
        one(
          "a.srt",
          "1\n00:01,000 --> 00:02,000\nOne\n2\n00:02,000 --> 00:03,000\nTwo\n00:03,000 --> 00:01,000\nThree\n4\n00:04,000 --> 00:05,000\n",
        ),
      ),
      ["1000-2000 One", "2000-3000 Two", "3000-3000 Three"],
    );
  });

  it("does not take a colon in a sentence for a name", () => {
    assert.deepEqual(
      one(
        "a.srt",
        "1\n00:00:01,000 --> 00:00:02,000\nNote: this is it\n\n2\n00:00:02,000 --> 00:00:03,000\nand it goes on: like this\n",
      ).speakers,
      [],
    );
  });

  it("reads VTT with voices, notes, styles and names of parts", () => {
    const read = one(
      "GMT20260305-140700_Recording.transcript.vtt",
      "WEBVTT\nKind: captions\nLanguage: fr-FR\n\nSTYLE\n::cue { color: lime }\n\nNOTE\nMade by hand\n\n" +
        "intro\n00:01.000 --> 00:02.500 align:start\n<v.loud Ada Lovelace>Bonjour <b>à tous</b></v>\n\n" +
        "NOTE nothing here\n\nend\n00:00:03.000 --> 00:00:04.000\n<v Grace>Merci\n",
    );
    assert.deepEqual(shown(read), [
      "1000-2500 Ada Lovelace: Bonjour à tous",
      "3000-4000 Grace: Merci",
    ]);
    assert.equal(read.language, "fr");
    assert.equal(read.createdAtMs, Date.UTC(2026, 2, 5, 14, 7));
    assert.equal(read.title, "GMT20260305-140700_Recording");
  });

  it("takes marks out once, and leaves the rest as text", () => {
    const { transcripts } = readTranscripts(
      "marks.srt",
      "1\n00:00:01,000 --> 00:00:02,000\n{\\an8}<font color=red>Is 1 < 2?</font> <<b>i>Yes\n",
    );
    assert.equal(transcripts[0]!.transcript, "Is 1 < 2? <i>Yes");
  });

  it("writes each line of live captions once", () => {
    assert.deepEqual(
      shown(
        one(
          "a.vtt",
          "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\n \nhello<00:00:00.500><c> there</c>\n\n" +
            "00:00:02.000 --> 00:00:02.010\nhello there\n \n\n" +
            "00:00:02.010 --> 00:00:04.000\nhello there\nhow<00:00:02.500><c> are you</c>\n",
        ),
      ),
      ["0-2010 hello there", "2010-4000 how are you"],
    );
  });
});

describe("texts from other apps", () => {
  it("reads the text and the Markdown of OpenWhispr", () => {
    const head =
      "Planning\nMarch 5, 2026 02:07 PM\nParticipants: Ada, Grace\n\n";
    const text = one(
      "note.txt",
      `${head}──────────────────────────────────\n\n[00:00:02] Ada:\nGood morning.\n\n[00:01:10] Speaker 2:\nHello.\n`,
    );
    const markdown = one(
      "note.md",
      "# Planning\n\n**Date:** 5 mars 2026 14:07\n**Participants:** Ada, Grace\n\n---\n\n" +
        "**Ada** `00:00:02`\nGood morning.\n\n**Speaker 2** `00:01:10`\nHello.\n",
    );
    for (const read of [text, markdown]) {
      assert.equal(read.title, "Planning");
      assert.equal(read.createdAtMs, local(2026, 2, 5, 14, 7));
      assert.deepEqual(shown(read), [
        "2000-70000 Ada: Good morning.",
        "70000-70000 Speaker 2: Hello.",
      ]);
      assert.equal(read.timed, true);
    }
  });

  it("reads names with a time after them, as Otter has them", () => {
    const read = one(
      "otter.txt",
      "Weekly\n\nAda Lovelace  0:00\nShall we meet at\n9:30 or later?\n\nGrace  0:12\nLater.\n\nAda Lovelace  1:02:03\nGood.\n\nTranscribed by https://otter.ai\n",
    );
    assert.equal(read.title, "Weekly");
    assert.deepEqual(shown(read), [
      "0-12000 Ada Lovelace: Shall we meet at\n9:30 or later?",
      "12000-3723000 Grace: Later.",
      "3723000-3723000 Ada Lovelace: Good.",
    ]);
  });

  it("keeps who speaks when nothing says when", () => {
    const read = one(
      "talk.txt",
      "Ada: Hello.\nHow are you?\n\nGrace: Fine.\nAda: Good.\n",
    );
    assert.equal(read.timed, false);
    assert.equal(read.durationMs, 0);
    assert.deepEqual(shown(read), [
      "0-0 Ada: Hello.\nHow are you?",
      "0-0 Grace: Fine.",
      "0-0 Ada: Good.",
    ]);
  });

  it("leaves a text as it is when it is only a text", () => {
    for (const text of [
      "We met at 10:30 and it went well.\n\nThen we left.",
      "10:30 is when we met.",
      "Buy: milk\nCall: the bank",
      "[Music] And we begin.",
      "Meeting at 10:30\nEverybody came.",
    ]) {
      const read = one("Notes 2026-03-05 09.15.txt", text);
      assert.deepEqual(read.segments, [], text);
      assert.equal(read.transcript, text);
      assert.equal(read.createdAtMs, local(2026, 2, 5, 9, 15));
    }
  });

  it("takes the marks out of Markdown, and only there", () => {
    const text = "# Ideas\n\nSome **bold** words\\.\n\n## More\n- one\n";
    const read = one("a.md", text);
    assert.equal(read.title, "Ideas");
    assert.equal(read.transcript, "Some bold words.\n\nMore\n- one");
    assert.equal(one("a.txt", text).transcript, text.trim());
  });

  it("does not guess a date that can be read two ways", () => {
    const read = one("a.txt", "Planning\n05/03/2026\n-----\nHello.\n");
    assert.equal(read.createdAtMs, undefined);
    assert.match(read.transcript, /05\/03\/2026/);
  });
});

describe("JSON from other apps", () => {
  const json = (value: unknown) => one("a.json", JSON.stringify(value));

  it("reads OpenWhispr", () => {
    const read = json({
      metadata: {
        title: "Planning",
        date: "March 5, 2026 02:07 PM",
        duration_seconds: 90,
      },
      speakers: ["Ada"],
      segments: [
        { speaker: "Ada", timestamp: 0, text: "Hello." },
        { speaker: null, timestamp: 61.5, text: "Bye." },
      ],
    });
    assert.deepEqual(shown(read), ["0-61500 Ada: Hello.", "61500-61500 Bye."]);
    assert.equal(read.durationMs, 90_000);
    assert.equal(read.createdAtMs, local(2026, 2, 5, 14, 7));
  });

  it("reads Whisper, whisper.cpp and Fireflies", () => {
    assert.deepEqual(
      json({
        text: " Hello. Bye.",
        language: "en",
        segments: [
          { id: 0, start: 0, end: 1.25, text: " Hello." },
          { id: 1, start: 1.25, end: 2, text: " Bye." },
        ],
      }).segments,
      [
        { startMs: 0, endMs: 1250, text: "Hello." },
        { startMs: 1250, endMs: 2000, text: "Bye." },
      ],
    );
    const cpp = json({
      result: { language: "fr" },
      transcription: [
        {
          timestamps: { from: "00:00:00,000", to: "00:00:02,000" },
          offsets: { from: 0, to: 2000 },
          text: " Bonjour.",
        },
      ],
    });
    assert.deepEqual(shown(cpp), ["0-2000 Bonjour."]);
    assert.equal(cpp.language, "fr");
    const fireflies = json({
      title: "Sync",
      dateString: "2026-03-05T14:07:00.000Z",
      sentences: [
        { speaker_name: "Ada", text: "Hi.", start_time: "1.5", end_time: 2 },
      ],
    });
    assert.deepEqual(shown(fireflies), ["1500-2000 Ada: Hi."]);
    assert.equal(fireflies.createdAtMs, Date.UTC(2026, 2, 5, 14, 7));
  });

  it("reads several recordings from one file", () => {
    const { transcripts } = readTranscripts(
      "sonolect-recordings.json",
      JSON.stringify([
        {
          createdAt: "2026-03-05T14:07:00.000Z",
          title: null,
          durationMs: 1200,
          language: "en",
          text: "Hello!",
          transcript: "hello",
        },
        { createdAt: "2026-03-06T14:07:00.000Z", transcript: null, text: "" },
        { createdAt: "2026-03-07T14:07:00.000Z", text: "Bye." },
      ]),
    );
    assert.deepEqual(
      transcripts.map(({ title, transcript, durationMs }) => [
        title,
        transcript,
        durationMs,
      ]),
      [
        ["sonolect-recordings", "hello", 1200],
        ["sonolect-recordings", "Bye.", 0],
      ],
    );
  });

  it("does not take in something else", () => {
    refused("a.json", "{ not json", "not-a-transcript");
    refused("a.json", '{"words":["Ada"]}', "not-a-transcript");
    refused("a.json", "[1, null]", "not-a-transcript");
    refused("a.txt", " \n", "empty");
    refused(
      "a.srt",
      "1\n00:00:01,000 --> 00:00:02,000\n\n",
      "not-a-transcript",
    );
    refused("a.txt", "PK\u0003\u0004\0\0\0", "not-a-transcript");
  });
});

describe("a transcript that goes out and comes back", () => {
  const segments = [
    { id: "1", text: "Good morning.", startMs: 0, endMs: 1500, speaker: "Ada" },
    { id: "2", text: "Hello.", startMs: 1500, endMs: 2250, speaker: "Grace" },
  ];
  for (const format of ["srt", "vtt", "json"] as const)
    it(`is the same as ${format}`, () => {
      const { content, filename } = exportTranscript({
        format,
        segments,
        transcript: "Good morning.\n\nHello.",
      });
      assert.deepEqual(shown(one(filename, content)), [
        "0-1500 Ada: Good morning.",
        "1500-2250 Grace: Hello.",
      ]);
    });

  it("is read quickly when it is long", () => {
    const lines = Array.from(
      { length: 20_001 },
      (_, at) =>
        `${at + 1}\n${new Date(at * 1000).toISOString().slice(11, 23)} --> ${new Date(at * 1000 + 900).toISOString().slice(11, 23)}\nAda: line ${at}\n`,
    );
    const began = performance.now();
    assert.equal(
      one("long.srt", lines.slice(1).join("\n")).segments.length,
      20_000,
    );
    refused("long.srt", lines.join("\n"), "too-long");
    refused("long.txt", "word ".repeat(500_000), "too-long");
    assert.ok(performance.now() - began < 4000);
  });

  it("are not held up by one long line", () => {
    const began = performance.now();
    for (const part of [" ", "\t ", "**a ", "`", "[0:01 "])
      for (const name of ["a.txt", "a.md", "a.srt"])
        readTranscripts(name, `Ada${part.repeat(30_000)}b`);
    readTranscripts(
      "a.vtt",
      `WEBVTT\n\n00:01.000 --> 00:02.000\n${"<v ".repeat(60_000)}`,
    );
    assert.ok(performance.now() - began < 4000);
    // A gap before the time, as when it stands in a column of its own.
    const wide = "Ada Lovelace" + " ".repeat(90);
    assert.deepEqual(
      shown(one("a.txt", `${wide}0:05\nHello.\n${wide}0:09\nBye.`)),
      ["5000-9000 Ada Lovelace: Hello.", "9000-9000 Ada Lovelace: Bye."],
    );
  });
});

describe("a transcript that is there already", () => {
  const at = Date.UTC(2026, 2, 5);
  const long = "It was a long text, and nobody says all of it twice in a row.";

  it("is found by its words, and a short one by its time as well", () => {
    const library = [
      { createdAtMs: at, transcript: long },
      { createdAtMs: at, transcript: "Yes." },
      { createdAtMs: at, transcript: null },
    ];
    assert.deepEqual(
      alreadyThere(library, [
        { createdAtMs: at + 9e6, transcript: long.replaceAll(" ", "\n") },
        { createdAtMs: at + 1000, transcript: "yes." },
        { createdAtMs: at + 9e6, transcript: "Yes." },
        { createdAtMs: at + 9e6, transcript: "Yes." },
        { createdAtMs: at, transcript: "No." },
      ]),
      [true, true, false, true, false],
    );
  });
});
