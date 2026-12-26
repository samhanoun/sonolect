import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { MAX_CHARACTERS } from "./limits";
import { runAtOnce } from "./steps";
import { failsWith, outline } from "./testing/expectations";
import { checkIsText, decodeText, textBlocks } from "./text";

const read = (text: string) => outline({ blocks: runAtOnce(textBlocks(text)) });
const utf16 = (text: string, mark = "") =>
  new Uint8Array(Buffer.from(mark + text, "utf16le"));
const swapped = (bytes: Uint8Array) => bytes.map((_, at) => bytes[at ^ 1] ?? 0);
const latin = (text: string) => new Uint8Array(Buffer.from(text, "latin1"));

const FRENCH = "L’été, « déjà » ! Où êtes-vous ? 😀";
const ARABIC = "كان يا ما كان في قديم الزمان ملك عادل يحب الناس.";

describe("the encoding of a text file", () => {
  it("is UTF-8, with a mark or without", () => {
    const bytes = new TextEncoder().encode(FRENCH);
    assert.equal(decodeText(bytes), FRENCH);
    assert.equal(
      decodeText(new Uint8Array([0xef, 0xbb, 0xbf, ...bytes])),
      FRENCH,
    );
  });

  it("is UTF-16, with a mark or without, in both orders", () => {
    for (const text of [FRENCH, ARABIC]) {
      assert.equal(decodeText(utf16(text, "\ufeff")), text);
      assert.equal(decodeText(swapped(utf16(text, "\ufeff"))), text);
      assert.equal(decodeText(utf16(text)), text);
      assert.equal(decodeText(swapped(utf16(text))), text);
    }
  });

  it("is Windows-1252 when it is nothing else", () => {
    assert.equal(
      decodeText(latin("L\x92\xe9t\xe9, \x85 \x9cuvre \x80 10")),
      "L’été, … œuvre € 10",
    );
  });

  it("stays UTF-8 when only a few bytes are damaged", () => {
    const good = new TextEncoder().encode("é".repeat(50));
    assert.equal(
      decodeText(new Uint8Array([...good, 0xff, ...good])).replace(
        "\ufffd",
        "",
      ),
      "é".repeat(100),
    );
  });

  it("does not take a binary file for a text", () => {
    const picture = Array.from({ length: 4_000 }, (_, at) => (at * 37) % 256);
    assert.throws(
      () => checkIsText(decodeText(new Uint8Array(picture))),
      failsWith("unsupported"),
    );
    // Old text files have a form feed between their pages.
    checkIsText("Une page.\f\nUne autre.\x1a");
  });

  it("refuses more bytes than any text can need", () => {
    assert.throws(
      () => decodeText(new Uint8Array(MAX_CHARACTERS * 3 + 4)),
      failsWith("tooLarge"),
    );
  });
});

describe("the paragraphs of a plain text", () => {
  it("are its lines when nothing cut them", () => {
    assert.deepEqual(
      read("Un court texte.\r\nUne autre ligne.\r\rUne troisième.\n"),
      ["Un court texte.", "Une autre ligne.", "Une troisième."],
    );
  });

  it("are joined again when their lines have a fixed length", () => {
    const wrapped = [
      "Le vieil homme regardait la mer depuis le début de la mati-",
      "née, et la mer ne lui disait rien. Il pensait à son frère,",
      "parti vingt ans plus tôt sur un bateau de pêche, et à toutes",
      "les lettres sans réponse.",
      "— Tu viens manger ? demanda sa femme.",
      "— Bientôt, dit-il sans tourner la tête vers la maison ni se",
      "lever de sa chaise.",
      "",
      "   Le soir tomba. On entendait les enfants du village qui re-",
      "venaient de l’école en chantant une chanson très ancienne.",
      "   Personne ne savait qui l’avait écrite, ni à quel moment on",
      "avait commencé à la chanter ici.",
    ].join("\n");
    assert.deepEqual(read(wrapped), [
      "Le vieil homme regardait la mer depuis le début de la matinée, et la mer ne lui disait rien. Il pensait à son frère, parti vingt ans plus tôt sur un bateau de pêche, et à toutes les lettres sans réponse.",
      "— Tu viens manger ? demanda sa femme.",
      "— Bientôt, dit-il sans tourner la tête vers la maison ni se lever de sa chaise.",
      "Le soir tomba. On entendait les enfants du village qui revenaient de l’école en chantant une chanson très ancienne.",
      "Personne ne savait qui l’avait écrite, ni à quel moment on avait commencé à la chanter ici.",
    ]);
  });

  it("keep the lines of a poem inside a wrapped text", () => {
    const prose =
      "Il se souvenait encore de la chanson que chantait sa mère le\nsoir, quand la lampe était éteinte et que le vent soufflait\nsur la lande déserte et noire.";
    const poem = "Dors, mon enfant,\nLa nuit descend,\nLe vent se tait.";
    assert.deepEqual(read(`${prose}\n\n${poem}\n\n${prose}`).slice(1, 4), [
      "Dors, mon enfant,",
      "La nuit descend,",
      "Le vent se tait.",
    ]);
  });

  it("make headings of the titles of chapters", () => {
    assert.deepEqual(
      read("Chapitre 1\n\nIl pleut.\n\nChapitre 2\n\nIl neige."),
      ["# Chapitre 1", "Il pleut.", "# Chapitre 2", "Il neige."],
    );
  });

  it("are read in a time that grows with the text and not faster", () => {
    // No paragraph ever ends here: each line is joined to the ones before.
    const line = "le temps passait et rien ne changeait dans la grande maison";
    const steps = textBlocks(Array(40_000).fill(line).join("\n"));
    const started = performance.now();
    const blocks = runAtOnce(steps);
    assert.ok(performance.now() - started < 5_000);
    assert.equal(
      blocks.reduce((sum, block) => sum + block.text.length + 1, 0),
      40_000 * (line.length + 1),
    );
  });

  it("stop at the limit", () => {
    assert.throws(
      () => read("a".repeat(MAX_CHARACTERS + 1)),
      failsWith("tooLarge"),
    );
  });
});
