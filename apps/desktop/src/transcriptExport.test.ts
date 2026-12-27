import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  exportTranscript,
  type TranscriptExportFormat,
} from "./transcriptExport";
import type { TranscriptSegment } from "./segmentEditor";

const segments: TranscriptSegment[] = [
  { id: "a", text: "Hello world.", startMs: 0, endMs: 1234, speaker: "A" },
  { id: "b", text: "Second line.", startMs: 1500, endMs: 3500 },
];

describe("transcript export formats", () => {
  it("exports plain text and markdown", () => {
    assert.equal(
      exportTranscript({ format: "txt", transcript: "Hello world." }).content,
      "Hello world.",
    );
    const markdown = exportTranscript({
      format: "md",
      transcript: "Hello world.",
      title: "Demo",
    });
    assert.equal(markdown.filename, "transcript.md");
    assert.equal(markdown.mimeType, "text/markdown;charset=utf-8");
    assert.equal(markdown.content, "# Demo\n\nHello world.");
  });

  it("exports SRT and VTT cues using segment timestamps", () => {
    const srt = exportTranscript({ format: "srt", transcript: "", segments });
    assert.match(
      srt.content,
      /1\n00:00:00,000 --> 00:00:01,234\nA: Hello world\./,
    );
    assert.match(
      srt.content,
      /2\n00:00:01,500 --> 00:00:03,500\nSecond line\./,
    );

    const vtt = exportTranscript({ format: "vtt", transcript: "", segments });
    assert.ok(vtt.content.startsWith("WEBVTT\n\n"));
    assert.match(
      vtt.content,
      /00:00:00\.000 --> 00:00:01\.234\nA: Hello world\./,
    );
  });

  it("exports JSON with transcript, segments, and metadata", () => {
    const json = exportTranscript({
      format: "json",
      transcript: "Hello world.",
      segments,
      sessionId: "session-1",
      title: "Demo",
    });
    const payload = JSON.parse(json.content);
    assert.equal(json.filename, "transcript.json");
    assert.equal(payload.sessionId, "session-1");
    assert.equal(payload.title, "Demo");
    assert.equal(payload.transcript, "Hello world.");
    assert.equal(payload.segments.length, 2);
  });

  it("puts the notes of a call below its text", () => {
    const notes = { heading: "My notes", text: "Ask Ada." };
    const file = (format: TranscriptExportFormat) =>
      exportTranscript({ format, transcript: "A: Yes.", segments, notes });
    assert.equal(file("txt").content, "A: Yes.\n\nMy notes\n\nAsk Ada.");
    assert.match(file("md").content, /\n\n## My notes\n\nAsk Ada\.$/);
    assert.equal(JSON.parse(file("json").content).notes, "Ask Ada.");
    // Subtitles are what was said, and nothing else.
    assert.ok(!file("srt").content.includes("Ada"));
  });

  it("supports every required desktop export format", () => {
    const formats: TranscriptExportFormat[] = [
      "txt",
      "md",
      "srt",
      "vtt",
      "json",
    ];
    for (const format of formats) {
      assert.ok(
        exportTranscript({ format, transcript: "Body", segments }).content
          .length > 0,
      );
    }
  });
});

describe("a recording that was summed up", () => {
  const summary = {
    heading: "Summary",
    text: "## Decisions\n\n- Open on the 14th\n\n## Tasks\n\n- [x] Write to the printers",
  };
  const written = (format: TranscriptExportFormat) =>
    exportTranscript({
      format,
      transcript: "Hello world.",
      title: "Demo",
      segments,
      summary,
    }).content as string;

  it("has it above its text", () => {
    assert.equal(
      written("txt"),
      "Summary\n\nDecisions\n\n- Open on the 14th\n\nTasks\n\n- [x] Write to the printers\n\nHello world.",
    );
    assert.equal(
      written("md"),
      "# Demo\n\n## Summary\n\n### Decisions\n\n- Open on the 14th\n\n### Tasks\n\n- [x] Write to the printers\n\n---\n\nHello world.",
    );
    assert.equal(
      (JSON.parse(written("json")) as { summary: string }).summary,
      summary.text,
    );
  });

  it("has nothing of it in subtitles", () => {
    for (const format of ["srt", "vtt"] as const)
      assert.doesNotMatch(written(format), /Decisions|printers/);
  });
});
