import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  applyDictionary,
  buildInsertionPlan,
  expandSnippets,
  isOnboardingComplete,
  normalizeDictionaryEntry,
  normalizeSnippet,
  onboardingProgress,
  polishDictation,
} from "./wisprWorkflow";

describe("Wispr-style dictation workflow helpers", () => {
  it("polishes raw speech by removing filler words and adding sentence punctuation", () => {
    assert.equal(
      polishDictation("um please send this to sam you know it is ready"),
      "Please send this to sam you know it is ready.",
    );
  });

  it("removes fillers in French and in a row, and keeps words that look like one", () => {
    for (const [said, written] of [
      ["Euh, je pense que euh… oui.", "Je pense que oui."],
      ["So, um, uh, we agree.", "So, we agree."],
      ["Uh-huh, that works.", "Uh-huh, that works."],
      ["The album is on the forum.", "The album is on the forum."],
      ["Heureusement, il est là.", "Heureusement, il est là."],
      ["Je crois, heu, que oui.", "Je crois, que oui."],
    ] as const)
      assert.equal(polishDictation(said), written);
  });

  it("keeps the end of a sentence that ends in a filler", () => {
    for (const [said, written] of [
      ["Tu viens demain, euh ?", "Tu viens demain ?"],
      ["Je voulais te dire que, euh…", "Je voulais te dire que…"],
      ["C'était bien, euh. On y va.", "C'était bien. On y va."],
      ["Ça marche euh ? Oui.", "Ça marche ? Oui."],
      ["Oui. Euh… Non.", "Oui. Non."],
      ["You agree, um?", "You agree?"],
      ["First point, um.\n\nSecond point.", "First point.\n\nSecond point."],
      ["Um. Yes.", "Yes."],
      ["Euh…", ""],
    ] as const)
      assert.equal(polishDictation(said, { language: "fr" }), written);
  });

  it('keeps the word "heu" where it is one', () => {
    const hay = "Das Heu liegt in der Scheune.";
    for (const language of ["de", "auto", undefined])
      assert.equal(polishDictation(hay, { language }), hay);
    assert.equal(
      polishDictation("No heu de venir.", { language: "ca" }),
      "No heu de venir.",
    );
  });

  it('keeps the word "um" in German and Portuguese', () => {
    const german = "Wir treffen uns um 5 Uhr um zu reden.";
    assert.equal(polishDictation(german, { language: "de" }), german);
    assert.equal(polishDictation(german, { language: "auto" }), german);
    assert.equal(
      polishDictation("Eu tenho um carro.", { language: "pt-BR" }),
      "Eu tenho um carro.",
    );
    assert.equal(
      polishDictation("Um, I have, uh, a car.", { language: "en" }),
      "I have, a car.",
    );
  });

  it("keeps French punctuation, and ends no sentence twice", () => {
    for (const text of [
      "Comment vas-tu ? Très bien !",
      "Il a dit : « Bonjour. »",
      "Attends…",
      "Open the .env file.",
      'She said "yes."',
    ])
      assert.equal(polishDictation(text), text);
    assert.equal(polishDictation("Hello , world ."), "Hello, world.");
    assert.equal(polishDictation("call me (tomorrow)"), "Call me (tomorrow).");
  });

  it("applies personal dictionary entries before insertion", () => {
    assert.equal(
      polishDictation("send it to ismail hanoun", {
        dictionary: [
          { id: "1", spoken: "ismail hanoun", replacement: "Ismail Hanoun" },
        ],
      }),
      "Send it to Ismail Hanoun.",
    );
  });

  it("applies entries that start or end with an accented letter or a symbol", () => {
    const entry = (spoken: string, replacement: string) => ({
      id: spoken,
      spoken,
      replacement,
    });
    assert.equal(
      applyDictionary("je bois un café ce matin", [
        entry("café", "Café Lumière"),
      ]),
      "je bois un Café Lumière ce matin",
    );
    assert.equal(
      applyDictionary("Éric est là, éric aussi", [
        entry("Éric", "Eric Dupont"),
      ]),
      "Eric Dupont est là, Eric Dupont aussi",
    );
    assert.equal(
      applyDictionary("I write C++ daily. C++.", [entry("C++", "C plus plus")]),
      "I write C plus plus daily. C plus plus.",
    );
    assert.equal(
      polishDictation("je bois un café", {
        dictionary: [entry("café", "Café Lumière")],
      }),
      "Je bois un Café Lumière.",
    );
  });

  it("only replaces whole words, in any script", () => {
    const entries = [{ id: "1", spoken: "café", replacement: "X" }];
    assert.equal(
      applyDictionary("cafés, décafé et café", entries),
      "cafés, décafé et X",
    );
    // A combining accent is part of the word before it.
    assert.equal(
      applyDictionary("café", [{ id: "2", spoken: "cafe", replacement: "X" }]),
      "café",
    );
    assert.equal(
      applyDictionary("sonolectx sonolect_ sonolect", [
        { id: "3", spoken: "sonolect", replacement: "Sonolect" },
      ]),
      "sonolectx sonolect_ Sonolect",
    );
  });

  it("expands slash snippets inside polished dictation", () => {
    assert.equal(
      expandSnippets("Please add /sig", [
        { id: "s1", trigger: "/sig", body: "Best, Ismail" },
      ]),
      "Please add Best, Ismail",
    );
  });

  it("normalizes dictionary entries and snippet triggers", () => {
    const entry = normalizeDictionaryEntry({
      id: "d",
      spoken: " flow ",
      replacement: " Wispr Flow ",
    });
    assert.deepEqual(entry, {
      id: "d",
      spoken: "flow",
      replacement: "Wispr Flow",
    });
    const snippet = normalizeSnippet({
      id: "s",
      trigger: "thanks",
      body: "Thank you!",
    });
    assert.deepEqual(snippet, {
      id: "s",
      trigger: "/thanks",
      body: "Thank you!",
    });
  });

  it("chooses native insertion before clipboard fallback when active app automation is available", () => {
    assert.deepEqual(buildInsertionPlan(" hello world ", true, true), {
      method: "native-insert",
      text: "hello world",
      status: "Inserted polished dictation into the active app.",
    });
  });

  it("chooses clipboard fallback insertion when active app automation is unavailable", () => {
    assert.deepEqual(buildInsertionPlan(" hello world ", true), {
      method: "clipboard-fallback",
      text: "hello world",
      status:
        "Copied polished dictation to clipboard. Paste into the app you were using.",
    });
  });

  it("tracks onboarding completion across mic, shortcut, Whisper, and privacy setup", () => {
    const checklist = {
      micPermission: true,
      shortcutPrimer: true,
      whisperSetup: false,
      privacyChoice: true,
    };
    assert.equal(onboardingProgress(checklist), 75);
    assert.equal(isOnboardingComplete(checklist), false);
    assert.equal(
      isOnboardingComplete({ ...checklist, whisperSetup: true }),
      true,
    );
  });
});
