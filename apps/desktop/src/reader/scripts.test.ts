import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { scriptOfBlocks, scriptOfLanguage, scriptOfText } from "./scripts";
import type { Block } from "./types";

const TEXTS = {
  latn: "La vieille maison se dressait au bout du chemin.",
  cyrl: "Старый дом стоял в конце дороги.",
  grek: "Το παλιό σπίτι βρισκόταν στο τέλος του δρόμου.",
  arab: "كان البيت القديم في نهاية الطريق.",
  hebr: "הבית הישן עמד בסוף הדרך.",
  hani: "老房子矗立在小路的尽头，多年来无人居住。",
  jpan: "古い家は道の終わりに立っていました。",
  kore: "오래된 집은 길 끝에 서 있었다.",
  deva: "पुराना घर रास्ते के अंत में खड़ा था।",
};

describe("the letters of a text", () => {
  it("are told apart", () => {
    for (const [script, text] of Object.entries(TEXTS))
      assert.equal(scriptOfText(text), script, text);
  });

  it("are those of most of it, whatever it quotes", () => {
    assert.equal(scriptOfText(`${TEXTS.cyrl} Windows, macOS.`), "cyrl");
    assert.equal(scriptOfText(`${TEXTS.latn} «Старый дом»`), "latn");
    assert.equal(scriptOfText(`${TEXTS.hani.repeat(4)} の`), "hani");
  });

  it("are Latin when there are none: any voice says a number", () => {
    for (const text of ["", "12 + 30 = 42", "***"])
      assert.equal(scriptOfText(text), "latn", text);
  });

  it("are not taken for others when nobody here knows them", () => {
    assert.equal(scriptOfText("ᎠᏂᏴᏫᏯᎢ ᏣᎳᎩ"), "zzzz");
  });
});

describe("the letters of a document", () => {
  const paragraph = (text: string): Block => ({ kind: "paragraph", text });

  it("are those of what is read aloud, all along it", () => {
    const blocks = [
      paragraph("Foreword"),
      { kind: "note" as const, text: TEXTS.latn.repeat(100) },
      ...Array.from({ length: 1_000 }, () => paragraph(TEXTS.cyrl)),
    ];
    assert.equal(scriptOfBlocks(blocks), "cyrl");
    assert.equal(scriptOfBlocks([]), "latn");
  });

  it("are found at once in a very long one", () => {
    const blocks = Array.from({ length: 200_000 }, () =>
      paragraph(TEXTS.grek.repeat(4)),
    );
    const start = performance.now();
    assert.equal(scriptOfBlocks(blocks), "grek");
    assert.ok(performance.now() - start < 500);
  });
});

describe("the letters of a language", () => {
  it("are known from its tag", () => {
    for (const [tag, script] of [
      ["en-US", "latn"],
      ["fr", "latn"],
      ["ru-RU", "cyrl"],
      ["uk", "cyrl"],
      ["el-GR", "grek"],
      ["ar-SA", "arab"],
      ["fa", "arab"],
      ["he-IL", "hebr"],
      ["zh-CN", "hani"],
      ["zh-TW", "hani"],
      ["ja-JP", "jpan"],
      ["ko-KR", "kore"],
      ["hi_IN", "deva"],
    ] as const)
      assert.equal(scriptOfLanguage(tag), script, tag);
  });

  it("are not known for a tag that is not one", () => {
    assert.equal(scriptOfLanguage(""), "");
    assert.equal(scriptOfLanguage("not a tag!"), "");
  });
});
