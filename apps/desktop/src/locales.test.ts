import assert from "node:assert/strict";
import { test } from "node:test";
import {
  TEXTS,
  checkLocale,
  rustSentences,
  unusedTexts,
  untranslatedSentences,
} from "../scripts/locales";
import { withSpokenNames } from "./codeNames";
import { applySpokenCommands } from "./dictationText";
import { LAUNCH_LOCALES } from "./i18n";
import { STT_LANGUAGES } from "./sttLanguages";
import { DEFAULT_TEXT_RULES, applyLists } from "./textRules";
import { composeDictation } from "./wisprWorkflow";

const show = (findings: { key: string; why: string }[]) =>
  findings.map(({ key, why }) => `${key}  ${why}`);

for (const locale of LAUNCH_LOCALES)
  test(`${locale} has every text, and none looks wrong`, () => {
    if (locale === "en") return;
    const { missing, extra, suspicious } = checkLocale(locale, TEXTS[locale]);
    assert.deepEqual(show(missing), []);
    assert.deepEqual(show(extra), []);
    assert.deepEqual(show(suspicious), []);
  });

test("Arabic, which is not offered yet, has no text that English lacks", () => {
  assert.deepEqual(show(checkLocale("ar", TEXTS.ar).extra), []);
});

test("every text is used", () => {
  assert.deepEqual(unusedTexts(), []);
});

test("every sentence of the native side that a page shows has a text", () => {
  assert.deepEqual(untranslatedSentences(), []);
});

test("a missing, an extra and a wrong text are found", () => {
  const english = {
    a: "Save {name}",
    b: "Delete it?",
    c: "Copy the text",
    d: "MP3 (.md)",
    e: "Yes.",
  };
  const found = checkLocale(
    "de",
    { a: "Sichern", b: "Löschen ?", c: "Copy the text", d: "MP3", f: "x" },
    english,
    [],
  );
  assert.deepEqual(
    found.missing.map(({ key }) => key),
    ["e"],
  );
  assert.deepEqual(
    found.extra.map(({ key }) => key),
    ["f"],
  );
  assert.deepEqual(
    found.suspicious.map(({ key, why }) => `${key} ${why.split(":")[0]}`),
    [
      "a placeholders, English has {name}",
      "b a space before a sign",
      "c the same as in English",
    ],
  );
  // What is said to be the same must be.
  assert.equal(
    checkLocale("de", { a: "x" }, { a: "y" }, ["a"]).suspicious.length,
    1,
  );
});

test("each language keeps to its own signs", () => {
  const wrong = (locale: "de" | "es" | "fr", text: string) =>
    checkLocale(locale, { a: text }, { a: "{x}" + text.slice(-1) }, [])
      .suspicious.map(({ why }) => why.split(":")[0])
      .filter((why) => !why!.startsWith("placeholders"));
  assert.deepEqual(wrong("de", "Mit „Nur lokal“ geht das."), []);
  assert.deepEqual(wrong("de", 'Mit "Nur lokal" geht das.'), [
    "quotes that are not „…“",
  ]);
  assert.deepEqual(wrong("de", "Speichere dein Diktat."), [
    "du instead of Sie",
  ]);
  assert.deepEqual(wrong("es", "Con «Solo local» funciona."), []);
  assert.deepEqual(wrong("es", "Con “Solo local” funciona."), [
    "quotes that are not «…»",
  ]);
  assert.deepEqual(wrong("es", "Borrar todo?"), ["a question without ¿"]);
  assert.deepEqual(wrong("es", "Guarda tu dictado."), ["tú"]);
  assert.deepEqual(wrong("fr", "Avec « cela » :"), [
    "a space that can break before or after a sign",
  ]);
});

test("a text that nothing shows is found", () => {
  const page = 't("a.b"); t(`c.${level}.title`); t.count("d.e", 2);';
  assert.deepEqual(
    unusedTexts(
      ["a.b", "a.c", "studio.d.title", "d.e.one", "d.e.other", "native.x"],
      [page],
    ),
    ["a.c", "studio.d.title"],
  );
  assert.deepEqual(
    unusedTexts(
      ["studio.cleanup.light.effect"],
      ["`studio.cleanup.${x}.effect`"],
    ),
    [],
  );
});

test("the sentences of a Rust file are read without its tests", () => {
  const source = [
    '// "This is a comment."',
    'fn a() { Err("The file cannot be read.".into()) }',
    'fn b() { let c = \'"\'; Err(format!("It said \\"no\\" to {name} again")) }',
    'fn c() { "short name" }',
    '#[cfg(test)] mod tests { fn d() { "Only a test says this." } }',
    'fn e() { "Said over \\\n        two lines." }',
  ].join("\n");
  assert.deepEqual(rustSentences(source), [
    "The file cannot be read.",
    'It said "no" to {name} again',
    "Said over two lines.",
  ]);
});

const quoted = (text: string) =>
  [...text.matchAll(/[“„«]\s*(.+?)\s*[”“»]/g)].map(([, said = ""]) => said);

for (const locale of LAUNCH_LOCALES) {
  const text = (key: string) => TEXTS[locale][key]!;
  const write = (said: string) =>
    composeDictation(said, withSpokenNames(said, {})).text;

  // What a page promises, the writing rules must do in that language.
  test(`${locale}: the example of the clean-up is what the rules write`, () => {
    assert.equal(
      write(text("studio.cleanup.example")),
      text("studio.cleanup.off.example"),
    );
  });

  test(`${locale}: the example of the writing rules shows them at work`, () => {
    const said = text("studio.rules.example");
    const written = write(said);
    assert.match(said, /^\p{L}+, (\p{L}+) \1 .+\. \p{L}+, /u);
    assert.match(written, /^\p{Lu}[^.,]+, [^.,]+\.$/u);
    assert.doesNotMatch(written, /(?<!\p{L})(\p{L}+) \1(?!\p{L})/iu);
    const [twice = "", once = "", stays = ""] = quoted(
      text("studio.rules.fillers.effect"),
    ).slice(-3);
    assert.equal(write(twice).toLowerCase(), `${once}.`.toLowerCase());
    assert.equal(write(stays), `${stays}.`);
  });

  test(`${locale}: the words to say while dictating are understood`, () => {
    const say = (key: string) => quoted(text(key))[0]!;
    const command = (key: string) =>
      applySpokenCommands(`A b. ${say(key)}. C d.`).text;
    assert.equal(command("studio.spoken.newLine"), "A b.\nC d.");
    assert.equal(command("studio.spoken.newParagraph"), "A b.\n\nC d.");
    assert.equal(command("studio.spoken.scratch"), "C d.");
    const enter = `A b. ${say("studio.spoken.pressEnter")}.`;
    assert.deepEqual(applySpokenCommands(enter, { spokenEnter: true }), {
      text: "A b.",
      pressEnter: true,
    });
  });

  test(`${locale}: signs, lists and names are said as the page says`, () => {
    const [question = "", comma = "", pair = ""] = quoted(
      text("studio.rules.punctuation.effect"),
    );
    assert.match(write(`So, ${question}. Ja.`), /^So\s?\? Ja\.$/);
    assert.equal(write(`So, ${comma}, ja.`), "So, ja.");
    const [open = "", close = ""] = pair.split(" … ");
    assert.match(
      write(`A ${open} b c ${close} d.`),
      /^A [“„«]\s?b c\s?[”“»] d\.$/,
    );
    const [numbers = "", bullet = ""] = quoted(
      text("studio.rules.lists.effect"),
    );
    const [one = "", two = ""] = numbers.split(/ …,? ?/);
    assert.equal(applyLists(`${one}, a. ${two}, b`), "1. A\n2. B");
    assert.equal(applyLists(`${bullet} a. ${bullet} b`), "- A\n- B");
    const names = quoted(text("studio.rules.codeNames.effect"));
    assert.equal(write(names[0]!), "userName");
    assert.equal(write(names[1]!), "main.tsx");
    const tagged = names.at(-1)!;
    assert.equal(
      composeDictation(tagged, withSpokenNames(tagged, {}, true)).text,
      "@main.tsx",
    );
  });
}

test("the app is offered only in languages that can be dictated", () => {
  for (const locale of LAUNCH_LOCALES)
    assert.ok(STT_LANGUAGES.some(({ code }) => code === locale));
  assert.equal(DEFAULT_TEXT_RULES.fillers, true);
});
