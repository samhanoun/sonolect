import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { numbersAsDigits } from "./spokenNumbers";
import {
  DEFAULT_TEXT_RULES,
  RULE_PRESETS,
  applyLists,
  applySpokenPunctuation,
  parseTextRules,
  presetOf,
  withPreset,
  withoutStumbles,
  type TextRules,
} from "./textRules";
import { composeDictation } from "./wisprWorkflow";

/** Checks a list of [said, written]. */
function check(rule: (text: string) => string, cases: [string, string][]) {
  for (const [said, written] of cases) assert.equal(rule(said), written, said);
}

describe("words said twice", () => {
  it("are said once, unless it was on purpose", () => {
    check(withoutStumbles, [
      ["the the report", "the report"],
      ["The, the the report", "The report"],
      ["je je pense que que oui", "je pense que oui"],
      ["report report report done", "report done"],
      ["it was very very good", "it was very very good"],
      ["no no no", "no no no"],
      ["I know that that is", "I know that that is"],
      ["nous nous voyons", "nous nous voyons"],
      ["to a tot", "to a tot"],
      ["What it is is irrelevant.", "What it is is irrelevant."],
      ["Is it on on Monday?", "Is it on on Monday?"],
      ["Without it it fails.", "Without it it fails."],
      ["Pour elle elle est prête.", "Pour elle elle est prête."],
      ["Die, die das wissen.", "Die, die das wissen."],
      ["is it it's", "is it it's"],
    ]);
  });
});

describe("marks said by name", () => {
  it("are written between two pauses", () => {
    check(applySpokenPunctuation, [
      ["apples, comma, pears", "apples, pears"],
      ["Are you there. Question mark.", "Are you there?"],
      ["Tu viens, point d'interrogation", "Tu viens ?"],
      ["pain, virgule, lait, point.", "pain, lait."],
      ["Wait. Question mark, exclamation mark.", "Wait?!"],
      ["Achtung, Ausrufezeichen.", "Achtung!"],
    ]);
  });

  it("are words anywhere else", () => {
    for (const said of [
      "the comma is missing.",
      "On fait le point.",
      "Put a comma, not a colon there.",
      "Period.",
      "A long period, a point of view.",
    ])
      assert.equal(applySpokenPunctuation(said), said);
  });

  it("open and close", () => {
    check(applySpokenPunctuation, [
      [
        "he said open quote, hello. Close quote and left",
        "he said “hello” and left",
      ],
      [
        "il dit ouvrez les guillemets ça va ? fermez les guillemets",
        "il dit « ça va ? »",
      ],
      ["done open parenthesis at last close parenthesis", "done (at last)"],
      ["open quote alone", "open quote alone"],
    ]);
  });
});

describe("a list said aloud", () => {
  it("is written as one", () => {
    check(applyLists, [
      [
        "We need, number one, milk. Number two, eggs, and number three bread.",
        "We need:\n1. Milk\n2. Eggs\n3. Bread.",
      ],
      [
        "Numéro un, le lait. Numéro deux, les œufs.",
        "1. Le lait\n2. Les œufs.",
      ],
      ["Number one, who? Number two, when?", "1. Who?\n2. When?"],
      ["Buy bullet point milk bullet point eggs", "Buy:\n- Milk\n- Eggs"],
    ]);
  });

  it("is not made of what only sounds like one", () => {
    for (const said of [
      "She is number one. He is number two.",
      "Number one, we are late.",
      "Number two, then number one, it is odd.",
      "Number one, number two.",
      "That is a bullet point.",
    ])
      assert.equal(applyLists(said), said);
  });
});

describe("numbers in words", () => {
  it("become digits from ten up", () => {
    check(numbersAsDigits, [
      ["twenty-five people and two dogs", "25 people and two dogs"],
      ["a hundred and five", "105"],
      ["three thousand two hundred", "3200"],
      ["in twenty twenty-six", "in 2026"],
      ["nineteen ninety nine", "1999"],
      ["one million five hundred thousand", "1500000"],
      ["five percent of it", "5% of it"],
      ["two point five", "2.5"],
      ["three point five million dollars", "3.5 million dollars"],
      ["two point twenty-five billion", "2.25 billion"],
      ["three point five percent", "3.5%"],
      ["ten and twenty", "10 and 20"],
      ["one two three", "one two three"],
      ["a point of view", "a point of view"],
      ["one of them", "one of them"],
    ]);
  });

  it("become digits in French too", () => {
    check(numbersAsDigits, [
      ["vingt et un ans", "21 ans"],
      ["soixante-dix-sept", "77"],
      ["soixante et onze", "71"],
      ["quatre-vingts", "80"],
      ["quatre-vingt-douze", "92"],
      ["quatre-vingt-dix-neuf", "99"],
      ["deux cent cinquante mille", "250000"],
      ["mille neuf cent quatre-vingt-quatre", "1984"],
      ["deux virgule cinq", "2,5"],
      ["dix pour cent", "10\u00a0%"],
      ["un chat et deux chiens", "un chat et deux chiens"],
      ["il est dix heures", "il est 10 heures"],
    ]);
  });
});

describe("a dictation under each set of rules", () => {
  const said =
    "Um, the the report is ready. I told Ada. Number one, call. Number two, write.";
  const compose = (text: string, rules: TextRules, language = "en") =>
    composeDictation(text, {
      rules,
      language,
      dictionary: [{ id: "a", spoken: "Ada", replacement: "Ada" }],
      snippets: [{ id: "s", trigger: "my sign", body: "Thanks, Ada." }],
    }).text;

  it("is written, chatted, in small letters or as it was said", () => {
    const { written, chat, small, asSaid } = RULE_PRESETS;
    assert.equal(
      compose(said, written),
      "The report is ready. I told Ada.\n1. Call.\n2. Write.",
    );
    assert.equal(
      compose(said, chat),
      "The report is ready. I told Ada.\n1. Call\n2. Write",
    );
    assert.equal(
      compose("The report. Ada wrote it, NASA too. IPhones.", small),
      "the report. Ada wrote it, NASA too. IPhones",
    );
    assert.equal(
      compose("um, the the report, comma", asSaid),
      "Um, the the report, comma.",
    );
  });

  it("ends a chat message without a full stop, unless there are several", () => {
    const { chat } = RULE_PRESETS;
    assert.equal(compose("see you soon", chat), "See you soon");
    assert.equal(compose("Really?", chat), "Really?");
    assert.equal(compose("Yes. See you.", chat), "Yes. See you.");
    assert.equal(compose("cups, plates, etc.", chat), "Cups, plates, etc.");
    // The text of a snippet is the user's own.
    assert.equal(compose("my sign", chat), "Thanks, Ada.");
  });

  it("leaves out what the user never wants, and writes digits when asked", () => {
    const rules = {
      ...RULE_PRESETS.written,
      moreFillers: "basically, en gros",
      digits: true,
    };
    assert.equal(
      compose("so basically, we need twenty five, en gros", rules),
      "So we need 25.",
    );
    const german = { ...RULE_PRESETS.small };
    assert.equal(compose("Hunde bellen.", german, "de"), "Hunde bellen");
  });
});

describe("a list in a language nobody named", () => {
  it('keeps its first number, although "um" is a filler elsewhere', () => {
    const said = "Número um, leite. Número dois, ovos.";
    for (const language of ["pt", "auto", undefined])
      assert.equal(
        composeDictation(said, language ? { language } : {}).text,
        "1. Leite.\n2. Ovos.",
        language,
      );
  });
});

describe("the saved rules", () => {
  it("are read one by one", () => {
    assert.deepEqual(parseTextRules(null), DEFAULT_TEXT_RULES);
    assert.deepEqual(
      parseTextRules({ capitals: false, finalStop: "x", digits: 3 }),
      { ...DEFAULT_TEXT_RULES, capitals: false },
    );
    assert.equal(parseTextRules({ finalStop: "never" }).finalStop, "never");
  });

  it("know the ready-made sets", () => {
    const chat = { ...RULE_PRESETS.chat, moreFillers: "basically" };
    assert.equal(presetOf(chat), "chat");
    assert.equal(presetOf(DEFAULT_TEXT_RULES), "written");
    assert.equal(presetOf({ ...chat, digits: true }), undefined);
    // Another set leaves the words alone that the user added.
    assert.deepEqual(withPreset({ ...chat, digits: true }, "small"), {
      ...RULE_PRESETS.small,
      moreFillers: "basically",
    });
  });
});
