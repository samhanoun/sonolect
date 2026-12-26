import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getT, setLocale, type SupportedLocale } from "../../i18n";
import { spokenCharacters } from "../../reader/sentences";
import type { Block, ReaderVoice } from "../../reader/types";
import {
  changedSpeed,
  downloadSize,
  percentText,
  positionAfter,
  shareRead,
  sleepText,
  speedText,
  textDirection,
  timeLeftText,
  voiceGroups,
  voiceToDownload,
} from "./readerFormat";

function translator(locale: SupportedLocale) {
  setLocale(locale);
  return getT();
}

const fr = translator("fr");
const en = translator("en");
const MINUTE = 60_000;

describe("the time left", () => {
  it("is in minutes, then in hours", () => {
    assert.equal(timeLeftText(en, 10_000), "Less than a minute left");
    assert.equal(timeLeftText(en, 1 * MINUTE), "1 min left");
    assert.equal(timeLeftText(en, 59 * MINUTE), "59 min left");
    assert.equal(timeLeftText(en, 60 * MINUTE), "1 h 00 min left");
    assert.equal(timeLeftText(en, 192 * MINUTE), "3 h 12 min left");
  });

  it("agrees in French, for one minute as for many", () => {
    assert.equal(timeLeftText(fr, 1 * MINUTE), "1 min restante");
    assert.equal(timeLeftText(fr, 12 * MINUTE), "12 min restantes");
  });
});

describe("numbers", () => {
  it("writes a speed the way of the language, without dust", () => {
    assert.equal(speedText(1.25, "en"), "1.25×");
    assert.equal(speedText(1.25, "fr"), "1,25×");
    let speed = 1;
    for (let step = 0; step < 7; step += 1) speed = changedSpeed(speed, 0.1);
    assert.equal(speed, 1.7);
  });

  it("only says 100% at the very end", () => {
    assert.equal(percentText(0, "en"), "0%");
    assert.equal(percentText(0.424, "en"), "42%");
    assert.equal(percentText(0.9999, "en"), "99%");
    assert.equal(percentText(1, "en"), "100%");
  });

  it("reads the share of a document that has no character as nothing", () => {
    assert.equal(shareRead({ characters: 0, charactersRead: 0 }), 0);
    assert.equal(shareRead({ characters: 10, charactersRead: 25 }), 1);
  });

  it("writes the size of a download in megabytes", () => {
    assert.match(downloadSize(226_600_000, "en"), /^227\s?MB$/);
  });
});

describe("the direction of a text", () => {
  it("is that of its first letter", () => {
    assert.equal(textDirection(""), "ltr");
    assert.equal(
      textDirection("Bonjour \u0645\u0631\u062d\u0628\u0627"),
      "ltr",
    );
    assert.equal(
      textDirection("\u0645\u0631\u062d\u0628\u0627 Bonjour"),
      "rtl",
    );
    assert.equal(textDirection("12. \u05e9\u05dc\u05d5\u05dd"), "rtl");
    assert.equal(textDirection("« Старый дом »"), "ltr");
    assert.equal(textDirection("12 + 30"), "ltr");
  });

  it("costs nothing for a very long line", () => {
    const line = "1".repeat(5_000_000);
    const start = performance.now();
    for (let key = 0; key < 100; key += 1) textDirection(line);
    assert.ok(performance.now() - start < 100);
  });
});

describe("a place on the progress bar", () => {
  const blocks: Block[] = [
    { kind: "heading", level: 1, text: "Title" },
    { kind: "note", text: "A note that is not read aloud." },
    { kind: "paragraph", text: "x".repeat(100) },
    { kind: "paragraph", text: "y".repeat(50) },
  ];

  it("leads to the text after that many characters", () => {
    assert.deepEqual(positionAfter(blocks, 0), { block: 0, offset: 0 });
    for (const characters of [3, 30, 104, 120]) {
      const position = positionAfter(blocks, characters);
      assert.equal(spokenCharacters(blocks, position), characters);
      assert.notEqual(blocks[position.block]!.kind, "note");
    }
  });

  it("stays in the document", () => {
    const position = positionAfter(blocks, 9_999);
    assert.equal(position.block, 3);
    assert.deepEqual(positionAfter([], 5).block, 0);
  });
});

describe("the sleep timer", () => {
  it("says how long is left, never zero", () => {
    const at = (left: number) => ({
      kind: "minutes" as const,
      endsAtMs: 1_000 + left,
    });
    assert.equal(sleepText(en, null, 1_000), "");
    assert.equal(sleepText(en, at(15 * MINUTE), 1_000), "Stops in 15 min");
    assert.equal(sleepText(en, at(14.2 * MINUTE), 1_000), "Stops in 15 min");
    assert.equal(sleepText(en, at(5), 1_000), "Stops in 1 min");
    assert.equal(
      sleepText(en, { kind: "chapter" }, 1_000),
      "At the end of the chapter",
    );
  });
});

describe("the voices", () => {
  const voice = (
    name: string,
    language: string,
    engine: ReaderVoice["engine"],
    downloadBytes = 0,
  ): ReaderVoice => ({
    id: `${engine}:${name}`,
    name,
    language,
    engine,
    installed: !downloadBytes,
    downloadBytes,
  });
  const voices = [
    voice("Zira", "en-US", "system"),
    voice("Old", "", "system"),
    voice("Hortense", "fr-FR", "system"),
    voice("Bria", "en", "natural", 300),
    voice("Alba", "en-GB", "natural", 200),
    voice("Hedda", "de-DE", "system"),
  ];
  const names: Record<string, string> = {
    en: "English",
    fr: "French",
    de: "German",
  };

  it("puts the wanted language first and the unknown one last", () => {
    const groups = voiceGroups(voices, "fr-CA", (code) => names[code] ?? "");
    assert.deepEqual(
      groups.map(({ language }) => language),
      ["fr", "en", "de", ""],
    );
    assert.deepEqual(
      groups[1]!.voices.map(({ name }) => name),
      ["Alba", "Bria", "Zira"],
    );
  });

  it("offers the smallest download that speaks the language", () => {
    assert.equal(voiceToDownload(voices, "en-US")?.name, "Alba");
    assert.equal(voiceToDownload(voices, "fr"), undefined);
    assert.equal(voiceToDownload([], "en"), undefined);
  });
});
