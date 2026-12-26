import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  isReadAloud,
  nextParagraph,
  nextSentence,
  piecesFrom,
  previousParagraph,
  previousSentence,
  sentenceAt,
  sentenceSpanAt,
  sentencesOf,
  sentenceText,
  splitSentences,
  spokenCharacters,
} from "./sentences";
import type { Block, Position } from "./types";

const paragraph = (text: string): Block => ({ kind: "paragraph", text });
const note = (text: string): Block => ({ kind: "note", text });
const parts = (text: string, language?: string) =>
  splitSentences(text, language).map(({ start, end }) =>
    text.slice(start, end),
  );

/** Each text is written with "|" where a sentence should end. */
function splits(language: string, marked: string[]) {
  for (const line of marked) {
    const expected = line.split("|").map((part) => part.trim());
    assert.deepEqual(parts(line.replaceAll("|", ""), language), expected);
  }
}

/** What every split must hold, whatever the text. */
function assertWhole(text: string, language?: string) {
  let at = 0;
  for (const { start, end } of splitSentences(text, language)) {
    assert.ok(start >= at && end > start, "the spans are in order");
    assert.match(text.slice(at, start), /^\s*$/, "nothing is left out");
    assert.doesNotMatch(text.slice(start, end), /^\s|\s$/);
    const said = text.slice(start, end).match(/[\p{L}\p{N}].*[\p{L}\p{N}]/su);
    assert.ok((said?.[0].length ?? 0) <= 300, "a sentence can be said");
    at = end;
  }
  assert.match(text.slice(at), /^\s*$/, "nothing is left out at the end");
}

describe("splitSentences", () => {
  it("keeps English titles, initials, numbers and abbreviations whole", () => {
    splits("en", [
      "Dr. Smith met Mrs. Jones at 5 p.m. on Friday. | They talked.",
      "It costs 3.14 dollars, e.g. in the U.S. today. | Next one.",
      "Mr. J. R. R. Tolkien wrote it. | See Fig. 3 and p. 12.",
      "Apples, pears, etc. are fruit. | Apples, pears, etc. | They were fresh.",
      "So did I. | He left.",
      "Visit www.example.com. | Then leave.",
      "MR. SMITH LEFT. | THEN HE CAME BACK.",
      "1. Introduction",
      "Really?! | Yes!!! | No.",
    ]);
  });

  it("keeps ellipses and quotes with their sentence", () => {
    splits("en", [
      "He paused... then left. | “Is it you?” she asked. | “Yes.”",
      "He waited... | Then he left.",
      'He said "no." | Then he left. | (See below.) | Done.',
    ]);
  });

  it("reads French abbreviations, guillemets and dialogue dashes", () => {
    splits("fr-FR", [
      "M. Dupont a vu Mme Martin et le Dr. Leroy. | Ils ont parlé.",
      "Le taux est de 3,14 %, cf. p. 12 et art. 4. | Voir ci-dessous.",
      "Les fruits, p. ex. les pommes, sont bons. | Fin.",
      "« Est-ce toi ? » demanda-t-elle. | « Oui. » | Il partit…",
      "« Oui ! » | Elle sourit.",
      "— Tu viens ? | — Non ! dit-il. | Elle attendit… puis sortit.",
      "Au XIXe siècle, J.-J. Rousseau etc. furent lus. | Fin.",
      "Il attendit… | Elle vint.",
      "Il y a 3 000,50 € ici. | Bien.",
    ]);
  });

  it("reads French with the narrow spaces of a printed book", () => {
    const text =
      "«\u00a0Est-ce toi\u202f?\u00a0» demanda-t-elle. «\u00a0Oui.\u00a0»";
    assert.deepEqual(parts(text, "fr"), [
      "«\u00a0Est-ce toi\u202f?\u00a0» demanda-t-elle.",
      "«\u00a0Oui.\u00a0»",
    ]);
  });

  it("reads German, Spanish, Arabic and Japanese", () => {
    splits("de", [
      "Am 3. Oktober kam Dr. Müller, z. B. mit dem Zug. | Er blieb.",
      "„Kommst du?“, fragte sie. | „Ja.“ | Das kostet ca. 5 Euro.",
      "»Ja«, sagte er. | »Nein.« | Fin.",
    ]);
    splits("es", [
      "El Sr. García y la Sra. López llegaron. | ¿Vienes? | ¡Sí!",
      "—¿Vienes? —preguntó él. | EE. UU. es grande. | Fin.",
    ]);
    splits("ar", [
      "وصل د. أحمد إلى المدينة. | هل أنت هنا؟ | نعم! | ثم خرج.",
      "قال: «أنا هنا.» | ثم ذهب.",
      "ولد عام 1990 م. | ثم سافر.",
    ]);
    splits("ja", ["これは本です。|はい！|そうですか？"]);
  });

  it("does not need to know the language", () => {
    assert.deepEqual(parts("Hello there. How are you?"), [
      "Hello there.",
      "How are you?",
    ]);
    // A tag that is not one must not stop the reading.
    assert.deepEqual(parts("One. Two.", "not a tag!"), ["One.", "Two."]);
  });

  it("still splits when the web engine cannot", () => {
    const real = Intl.Segmenter;
    Object.assign(Intl, { Segmenter: undefined });
    try {
      // A language no other test asked for: the segmenters are kept.
      assert.deepEqual(parts("Ett. Dr. Berg kom. Är det du? Ja!", "sv"), [
        "Ett.",
        "Dr. Berg kom.",
        "Är det du?",
        "Ja!",
      ]);
    } finally {
      Object.assign(Intl, { Segmenter: real });
    }
  });

  it("never makes a sentence with nothing to say", () => {
    assert.deepEqual(parts("One. *** Two."), ["One.", "*** Two."]);
    assert.deepEqual(parts("One.\n\n***\n\nTwo."), ["One.\n\n***", "Two."]);
    const contents = `Chapter one ${".".repeat(900)} 12`;
    assert.deepEqual(parts(contents), [
      contents.slice(0, contents.length - 3),
      "12",
    ]);
    assert.deepEqual(parts("… Two."), ["… Two."]);
    assert.deepEqual(parts(""), []);
    assert.deepEqual(parts(" \n\t "), []);
  });

  it("cuts a long sentence at a semicolon, a comma, or a space", () => {
    const words = (count: number) => "words ".repeat(count).trim();
    const semicolon = `${words(30)}; ${words(10)}, ${words(30)}.`;
    assert.equal(parts(semicolon, "en")[0], `${words(30)};`);
    const comma = `${words(30)}, ${words(30)}.`;
    assert.equal(parts(comma, "en")[0], `${words(30)},`);
    const spaces = parts(`${words(200)}.`, "en");
    assert.ok(spaces.length > 3);
    assert.ok(spaces.every((part) => /^words.*words\.?$/.test(part)));
    for (const text of [semicolon, comma, `${words(200)}.`])
      assertWhole(text, "en");
  });

  it("cuts even a text without spaces, never through a character", () => {
    const text = "a" + "😀".repeat(500);
    assertWhole(text);
    // Throws on half a character.
    for (const part of parts(text)) encodeURIComponent(part);
  });

  it("loses no character of a random text", () => {
    let seed = 7;
    const random = (below: number) => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed % below;
    };
    const pieces = [
      ..."M. |Dr.|etc.|3.14|J.|«|»|“|”|—|…|...|?|!|. |, |; |\n|\n\n|***|(|)|a|Le|chat|été|Été|12|é\u0301|هل|؟|。|本|\u00a0|\u202f| | | ".split(
        "|",
      ),
    ];
    for (let round = 0; round < 400; round += 1) {
      let text = "";
      for (let index = random(120); index > 0; index -= 1)
        text += pieces[random(pieces.length)]! + (random(3) ? " " : "");
      assertWhole(text, ["fr", "en", "de", "ar", undefined][random(5)]);
    }
  });
});

describe("what the voice is given of a sentence", () => {
  const said = (text: string) =>
    splitSentences(text).map((span) => sentenceText(text, span));

  it("is never longer than the native side takes, whatever is around it", () => {
    for (const signs of ["_", ".", "- ", "\u{1f600}", "\u{1f468}\u200d"])
      for (const text of [
        `Nom : ${signs.repeat(13_000)}`,
        `${signs.repeat(13_000)} Nom`,
        `${signs.repeat(13_000)} Nom : ${signs.repeat(13_000)}. Date : ${signs.repeat(13_000)}`,
      ])
        for (const sentence of said(text)) {
          assert.ok(sentence.length <= 400, `${sentence.length} characters`);
          assert.match(sentence, /Nom|Date/);
          // Throws on half a character.
          encodeURIComponent(sentence);
        }
  });

  it("is an ordinary sentence as it is written", () => {
    for (const text of [
      "Chapter one ............ 12",
      `${"words ".repeat(49)}***`,
      "One.\n\n***",
    ])
      assert.deepEqual(said(text).join(" "), text);
  });

  it("keeps every word of a long one", () => {
    const text = `${"mots ".repeat(55)}${"_".repeat(500)}`;
    assert.equal(said(text).join("").match(/mots/g)?.length, 55);
  });
});

describe("moving in a document", () => {
  const blocks: Block[] = [
    { kind: "heading", text: "Chapter one", level: 1 },
    paragraph("First here. Second here. Third here."),
    note("A note that is not read."),
    paragraph("* * *"),
    paragraph("After the note. The end."),
  ];
  const at = (block: number, offset: number): Position => ({ block, offset });

  it("finds the sentence at a position", () => {
    assert.deepEqual(sentenceAt(blocks, at(1, 0), "en"), at(1, 0));
    assert.deepEqual(sentenceAt(blocks, at(1, 15), "en"), at(1, 12));
    // The space between two sentences belongs to the next one.
    assert.deepEqual(sentenceAt(blocks, at(1, 11), "en"), at(1, 12));
    assert.deepEqual(sentenceSpanAt(blocks, at(1, 15), "en"), {
      start: 12,
      end: 24,
    });
    // Neither a note nor a line of stars is read.
    assert.deepEqual(sentenceAt(blocks, at(2, 4), "en"), at(4, 0));
    assert.deepEqual(sentenceAt(blocks, at(3, 0), "en"), at(4, 0));
    assert.deepEqual(sentenceAt(blocks, at(1, 999), "en"), at(4, 0));
    assert.equal(sentenceAt(blocks, at(4, 999), "en"), null);
    assert.equal(sentenceAt(blocks, at(99, 0), "en"), null);
    assert.equal(sentenceAt([], at(0, 0), "en"), null);
    assert.equal(sentenceSpanAt([], at(0, 0), "en"), null);
  });

  it("goes to the next and the previous sentence", () => {
    const forward: Position[] = [];
    let position: Position | null = at(0, 0);
    while (position) {
      forward.push(position);
      position = nextSentence(blocks, position, "en");
    }
    const all = [at(0, 0), at(1, 0), at(1, 12), at(1, 25), at(4, 0), at(4, 16)];
    assert.deepEqual(forward, all);
    const back: Position[] = [];
    position = previousSentence(blocks, at(99, 0), "en");
    while (position) {
      back.unshift(position);
      position = previousSentence(blocks, position, "en");
    }
    assert.deepEqual(back, all);
  });

  it("goes to the next and the previous paragraph", () => {
    assert.deepEqual(nextParagraph(blocks, at(0, 3), "en"), at(1, 0));
    assert.deepEqual(nextParagraph(blocks, at(1, 15), "en"), at(4, 0));
    assert.equal(nextParagraph(blocks, at(4, 0), "en"), null);
    // First the start of this paragraph, then the one before.
    assert.deepEqual(previousParagraph(blocks, at(4, 17), "en"), at(4, 0));
    assert.deepEqual(previousParagraph(blocks, at(4, 5), "en"), at(1, 0));
    assert.equal(previousParagraph(blocks, at(0, 4), "en"), null);
  });

  it("counts what is read aloud", () => {
    const [heading, first, , , last] = blocks.map(({ text }) => text.length);
    assert.equal(spokenCharacters(blocks), heading! + first! + last!);
    assert.equal(spokenCharacters(blocks, at(0, 0)), 0);
    assert.equal(spokenCharacters(blocks, at(1, 12)), heading! + 12);
    // A position in a note counts what comes before it.
    assert.equal(spokenCharacters(blocks, at(2, 9)), heading! + first!);
    assert.equal(
      spokenCharacters(blocks, at(4, 999)),
      heading! + first! + last!,
    );
    assert.equal(spokenCharacters(blocks, at(99, 0)), spokenCharacters(blocks));
    assert.equal(spokenCharacters([]), 0);
    assert.equal(isReadAloud(blocks[2]!), false);
    assert.equal(isReadAloud(blocks[3]!), false);
    assert.equal(isReadAloud(blocks[4]!), true);
  });
});

describe("piecesFrom", () => {
  const sentence = (number: number) =>
    `Sentence number ${number} has some words in it to say aloud.`;
  const long = paragraph(
    Array.from({ length: 30 }, (_, index) => sentence(index)).join(" "),
  );
  const blocks = [{ kind: "heading", text: "Title" } as Block, note("x"), long];

  it("starts with one sentence, then a short piece, then longer ones", () => {
    const pieces = [
      ...piecesFrom(blocks, { block: 2, offset: 0 }, "en", {
        firstPieceShort: true,
      }),
    ];
    const sizes = pieces.map((piece) => piece.sentences.length);
    assert.equal(sizes[0], 1);
    assert.equal(sizes[1], 2);
    assert.equal(sizes[2], 5);
    // Every sentence of the block, once, in order.
    assert.deepEqual(
      pieces.flatMap((piece) => piece.sentences),
      sentencesOf(long, "en"),
    );
  });

  it("never mixes two blocks, and passes over notes", () => {
    const pieces = [...piecesFrom(blocks, { block: 0, offset: 0 }, "en")];
    assert.equal(pieces[0]?.block, 0);
    assert.equal(pieces[0]?.sentences.length, 1);
    assert.ok(pieces.slice(1).every((piece) => piece.block === 2));
  });

  it("starts at the sentence a position is in", () => {
    const inside = long.text.indexOf("number 7") + 3;
    const [first] = piecesFrom(blocks, { block: 2, offset: inside }, "en", {
      firstPieceShort: true,
    });
    const { start, end } = first!.sentences[0]!;
    assert.equal(long.text.slice(start, end), sentence(7));
  });

  it("has nothing to say after the end", () => {
    const end = { block: 2, offset: long.text.length };
    assert.deepEqual([...piecesFrom(blocks, end, "en")], []);
  });
});

describe("a book of two million characters", () => {
  const text =
    "M. Dupont regarda la mer… puis il parla à Mme Martin, qui l'attendait. « Viens-tu ? » demanda-t-elle. Il répondit que non. ";
  const book = Array.from({ length: 4_000 }, () => paragraph(text.repeat(4)));
  const ms = (run: () => void) => {
    const start = performance.now();
    run();
    return performance.now() - start;
  };

  it("starts at once, wherever the reading starts", () => {
    assert.ok(spokenCharacters(book) > 1_900_000);
    let read = 0;
    const watched = book.map((block) => ({
      kind: block.kind,
      get text() {
        read += 1;
        return block.text;
      },
    }));
    const taken = ms(() => {
      const pieces = piecesFrom(watched, { block: 3_000, offset: 0 }, "fr", {
        firstPieceShort: true,
      });
      for (let index = 0; index < 5; index += 1) pieces.next();
    });
    assert.ok(read < 100, `${read} looks at the text of the book`);
    assert.ok(taken < 100, `${taken} ms`);
  });

  it("splits all of it in a few seconds at most", () => {
    const taken = ms(() => {
      for (const block of book) sentencesOf(block, "fr");
    });
    assert.ok(taken < 5_000, `${taken} ms`);
  });

  it("does not search one huge paragraph to its end", () => {
    const huge = [paragraph(text.repeat(16_000))];
    let first = 0;
    const taken = ms(() => {
      const [piece] = piecesFrom(huge, { block: 0, offset: 0 }, "fr", {
        firstPieceShort: true,
      });
      first = piece!.sentences[0]!.end;
    });
    assert.equal(huge[0]!.text.slice(0, first).includes("attendait."), true);
    assert.ok(taken < 200, `${taken} ms`);
  });
});
