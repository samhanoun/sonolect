import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  applyKnownWords,
  applySpokenCommands,
  vocabularyOf,
} from "./dictationText";
import {
  composeDictation,
  polishDictation,
  type DictionaryEntry,
} from "./wisprWorkflow";

const snippet = (trigger: string, body: string) => ({
  id: trigger,
  trigger,
  body,
});
const word = (spoken: string, replacement = spoken): DictionaryEntry => ({
  id: spoken,
  spoken,
  replacement,
});

describe("spoken commands", () => {
  const said = (text: string) => composeDictation(text).text;

  it("starts a line or a paragraph where the speaker says so", () => {
    assert.equal(
      said("Hello John, new line, thank you for the report."),
      "Hello John,\nThank you for the report.",
    );
    assert.equal(
      said("First idea. New paragraph. Second idea."),
      "First idea.\n\nSecond idea.",
    );
    assert.equal(
      said("Bonjour Marie, à la ligne, merci pour ton message."),
      "Bonjour Marie,\nMerci pour ton message.",
    );
    // One after the other leave an empty line.
    assert.equal(said("One. New line. New line. Two."), "One.\n\nTwo.");
    // Said first or last, for a text that goes on in the app.
    assert.equal(said("New line. One. New paragraph."), "\nOne.\n\n");
    assert.equal(said("New line."), "\n");
  });

  it("leaves the same words alone inside a sentence", () => {
    for (const text of [
      "We need a new line of products.",
      "Start a new paragraph when the topic changes.",
      "Please delete that file.",
      "Then press enter to go on, and wait.",
    ])
      assert.deepEqual(composeDictation(text, { spokenEnter: true }), {
        text,
        pressEnter: false,
      });
  });

  it("takes back the last sentence, and only that one", () => {
    assert.equal(
      said(
        "See you soon. Let's meet on Monday. Scratch that. Let's meet on Tuesday.",
      ),
      "See you soon. Let's meet on Tuesday.",
    );
    assert.equal(
      said("Let's meet on Monday, scratch that, let's meet on Tuesday."),
      "Let's meet on Tuesday.",
    );
    assert.equal(said("Rien de bon. Efface ça."), "");
    assert.equal(
      said("Title. New line. Wrong words, scratch that. Right words."),
      "Title.\nRight words.",
    );
  });

  it("presses Enter only when it is the last thing said", () => {
    assert.deepEqual(
      composeDictation("On my way. Press enter.", { spokenEnter: true }),
      {
        text: "On my way.",
        pressEnter: true,
      },
    );
    assert.deepEqual(
      composeDictation("J'arrive, appuie sur entrée.", { spokenEnter: true }),
      { text: "J'arrive.", pressEnter: true },
    );
    // Not switched on: they are words.
    assert.deepEqual(composeDictation("On my way. Press enter."), {
      text: "On my way. Press enter.",
      pressEnter: false,
    });
    assert.deepEqual(
      applySpokenCommands("Press enter, then wait.", { spokenEnter: true }),
      {
        text: "Press enter, then wait.",
        pressEnter: false,
      },
    );
  });

  it("does nothing of the kind to a text that is only polished", () => {
    assert.equal(polishDictation("One. New line. Two."), "One. New line. Two.");
  });
});

describe("snippets said out loud", () => {
  const say = (text: string, ...snippets: ReturnType<typeof snippet>[]) =>
    composeDictation(text, { snippets }).text;

  it("finds a trigger as the engine writes it", () => {
    const email = snippet("my email address", "sam@example.com");
    assert.equal(
      say("You can write to my email address.", email),
      "You can write to sam@example.com.",
    );
    assert.equal(
      say("My e-mail is new. My Email Address", email),
      "My e-mail is new. sam@example.com",
    );
    assert.equal(
      say("Slash signature.", snippet("/signature", "Best,\nSam")),
      "Best,\nSam",
    );
    assert.equal(
      say("Add /sig.", snippet("/sig", "Best, Sam")),
      "Add Best, Sam.",
    );
  });

  it("writes a snippet to the letter, and once", () => {
    const body = "um… see https://example.com/a?b=1 . ok\n\n\n  end";
    assert.equal(say("standup notes", snippet("standup notes", body)), body);
    // What a snippet holds is not looked at for other snippets or words.
    assert.equal(
      composeDictation("intro", {
        snippets: [snippet("intro", "outro sam"), snippet("outro", "X")],
        dictionary: [word("sam", "Sam")],
      }).text,
      "outro sam",
    );
  });

  it("prefers the longer trigger, and whole words", () => {
    const short = snippet("my email", "short");
    const long = snippet("my email address", "long");
    assert.equal(
      say("Here is my email address.", short, long),
      "Here is long.",
    );
    assert.equal(say("Here is my email.", short, long), "Here is short.");
    assert.equal(say("my emails are long", short), "My emails are long.");
    assert.equal(
      say("the signature is missing", snippet("/signature", "X")),
      "The signature is missing.",
    );
  });
});

describe("words the dictionary teaches", () => {
  it("fixes the case and the spacing of a known word", () => {
    const known = [word("Sonolect"), word("OpenWhispr"), word("C++")];
    assert.equal(
      applyKnownWords("sonolect, Sono lect and open-whispr use c++.", known),
      "Sonolect, Sonolect and OpenWhispr use C++.",
    );
    assert.equal(
      applyKnownWords("vitamin c is good", known),
      "vitamin c is good",
    );
    // A comma keeps two words apart.
    assert.equal(applyKnownWords("sono, lect", known), "sono, lect");
  });

  it("forgives one letter in a long name, and none in a short one", () => {
    assert.equal(
      applyKnownWords("Sonolekt works", [word("Sonolect")]),
      "Sonolect works",
    );
    assert.equal(
      applyKnownWords("ask Kubernetis", [word("Kubernetes")]),
      "ask Kubernetes",
    );
    assert.equal(applyKnownWords("berry jam", [word("Barry")]), "berry jam");
    assert.equal(applyKnownWords("a cloud", [word("Claude")]), "a cloud");
  });

  it("leaves everyday words alone", () => {
    const say = (text: string, ...known: string[]) =>
      composeDictation(text, { dictionary: known.map((item) => word(item)) })
        .text;
    assert.equal(
      say("tell us about it, I will wait", "US", "IT", "Will"),
      "Tell us about it, I will wait.",
    );
    assert.equal(say("la côte est belle", "Côté"), "La côte est belle.");
    assert.equal(
      say("call jose about aws", "José", "AWS"),
      "Call José about AWS.",
    );
    // Taught together with what is heard, it is asked for.
    assert.equal(
      composeDictation("the us team", { dictionary: [word("us", "US")] }).text,
      "The US team.",
    );
  });

  it("keeps the small letter a word starts with", () => {
    const start = (text: string, ...dictionary: ReturnType<typeof word>[]) =>
      composeDictation(text, { dictionary }).text;
    assert.equal(start("iphone is here", word("iPhone")), "iPhone is here.");
    assert.equal(start("npm run dev", word("npm")), "npm run dev.");
    assert.equal(
      start("btw it works", word("btw", "by the way,")),
      "By the way, it works.",
    );
    assert.equal(start("npmx is new", word("npm")), "Npmx is new.");
  });

  it("works in scripts that have no spaces and other full stops", () => {
    const dictionary = [word("ソノレクト", "Sonolect"), word("Proxmox")];
    const say = (text: string) =>
      composeDictation(text, {
        dictionary,
        snippets: [snippet("私の住所", "東京都千代田区1-1")],
      }).text;
    assert.equal(
      say("今日はソノレクトを使います。"),
      "今日はSonolectを使います。",
    );
    assert.equal(say("私はproxmoxを使います"), "私はProxmoxを使います。");
    assert.equal(
      say("送り先は私の住所です。"),
      "送り先は東京都千代田区1-1です。",
    );
    for (const text of ["今天天气很好。", "यह अच्छा है।", "هل أنت بخير؟"])
      assert.equal(say(text), text);
    assert.equal(say("यह अच्छा है"), "यह अच्छा है।");
    assert.equal(say("สวัสดีครับ"), "สวัสดีครับ");
  });

  it("leaves a word with its own replacement to the exact match", () => {
    assert.equal(
      applyKnownWords("sonolekt", [word("sonolect", "Sonolect Studio")]),
      "sonolekt",
    );
    assert.equal(
      composeDictation("sonolect", {
        dictionary: [word("sonolect", "Sonolect Studio")],
      }).text,
      "Sonolect Studio.",
    );
  });

  it("tells the engine the spellings to expect, the newest last", () => {
    assert.deepEqual(
      vocabularyOf([
        word("a", "Lovelace"),
        word("Sonolect"),
        word("b", "Lovelace"),
        word("sig", "x".repeat(61)),
      ]),
      ["Sonolect", "Lovelace"],
    );
    const many = Array.from({ length: 200 }, (_, index) =>
      word(`Name${index}`),
    );
    const words = vocabularyOf(many);
    assert.ok(words.join(", ").length <= 600);
    assert.equal(words.at(-1), "Name199");
    // A starred one is never left out, and is heeded most.
    many[0] = { ...many[0]!, starred: true };
    assert.equal(vocabularyOf(many).at(-1), "Name0");
  });
});

describe("a snippet that fills itself in", () => {
  const values = {
    now: new Date(2026, 2, 5, 14, 7),
    language: "en-GB",
    name: "Ada Lovelace",
  };

  it("does so when it is pasted, to the letter", () => {
    assert.equal(
      composeDictation("best regards my sign", {
        snippets: [snippet("my sign", "{{first_name}} . {{date:iso}}")],
        values,
      }).text,
      "Best regards Ada . 2026-03-05",
    );
  });

  it("leaves what was said alone", () => {
    assert.equal(
      composeDictation("write {{date}}", { values }).text,
      "Write {{date}}.",
    );
  });
});

describe("the space after a dictation", () => {
  const spaced = (text: string, ...snippets: ReturnType<typeof snippet>[]) =>
    composeDictation(text, { spaceAfter: true, spokenEnter: true, snippets })
      .text;

  it("keeps the next one apart, and only then", () => {
    assert.equal(spaced("one two"), "One two. ");
    assert.equal(spaced("Ça va ?"), "Ça va ? ");
    assert.equal(composeDictation("one two").text, "One two.");
    // A line break already does.
    assert.equal(spaced("one two, new line"), "One two.\n");
    assert.equal(spaced("one two. Press enter."), "One two.");
    assert.equal(spaced("今天天气很好。"), "今天天气很好。");
    assert.equal(spaced(""), "");
  });

  it("leaves a snippet said alone as it is", () => {
    const mail = snippet("my email", "ada@example.com");
    assert.equal(spaced("My email.", mail), "ada@example.com");
    assert.equal(
      spaced("Write to my email.", mail),
      "Write to ada@example.com. ",
    );
  });
});

describe("a dictionary of thousands", () => {
  it("does not slow a dictation down", () => {
    const names = Array.from({ length: 5000 }, (_, index) =>
      word(`Lovelace${String.fromCharCode(97 + (index % 26))}${index}`),
    );
    const heard = Array.from({ length: 5000 }, (_, index) =>
      word(`heard ${index}`, `Written ${index}`),
    );
    const snippets = Array.from({ length: 5000 }, (_, index) =>
      snippet(`snippet ${index}`, `Text ${index}`),
    );
    const text = `${"a few words that are said in a row ".repeat(12)} heard 4999 and snippet 4998`;
    const options = { dictionary: [...names, ...heard], snippets };
    composeDictation(text, options);
    const start = performance.now();
    const result = composeDictation(text, options).text;
    const took = performance.now() - start;
    assert.match(result, /Written 4999 and Text 4998$/);
    assert.ok(took < 250, `${took} ms`);
    console.log(`# 15,000 entries: ${Math.round(took)} ms`);
  });
});
