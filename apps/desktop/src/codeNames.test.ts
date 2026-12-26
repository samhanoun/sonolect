import assert from "node:assert/strict";
import { test } from "node:test";
import { spokenNames, withSpokenNames } from "./codeNames";
import { DEFAULT_TEXT_RULES } from "./textRules";
import { composeDictation } from "./wisprWorkflow";

const write = (raw: string, inCode = false) =>
  composeDictation(raw, withSpokenNames(raw, {}, inCode)).text;

for (const [said, written] of [
  [
    "Rename camel case user name to snake case user name.",
    "Rename userName to user_name.",
  ],
  [
    "The type is pascal case user profile, please.",
    "The type is UserProfile, please.",
  ],
  ["Set constant case max retry count to 5", "Set MAX_RETRY_COUNT to 5."],
  [
    "The class kebab case main button is missing",
    "The class main-button is missing.",
  ],
  // Alone it is no sentence.
  ["Camel case user name.", "userName"],
  ["snake-case user id", "user_id"],
  // A pause lets a name begin with any word.
  ["Call camel case, is valid and return", "Call isValid and return."],
  [
    "Renomme camel case nom d'utilisateur en snake case clé étrangère.",
    "Renomme nomDUtilisateur en cle_etrangere.",
  ],
  [
    "La constante est constant case durée maximale.",
    "La constante est DUREE_MAXIMALE.",
  ],
  [
    "Open camel case user profile dot tsx and main dot t s x.",
    "Open userProfile.tsx and main.tsx.",
  ],
  ["Ouvre le fichier index point html.", "Ouvre le fichier index.html."],
  ["Öffne die Datei index Punkt html.", "Öffne die Datei index.html."],
  ["Abre el archivo index punto html.", "Abre el archivo index.html."],
  ["Apri il file index punto html.", "Apri il file index.html."],
  ["Abra o arquivo index ponto html.", "Abra o arquivo index.html."],
  [
    "um put it in camel case user um name, then stop",
    "Put it in userName, then stop.",
  ],
  // Talk about code, not a name.
  ["We use camel case for variables.", "We use camel case for variables."],
  ["Convert camel case to snake case.", "Convert camel case to snake case."],
  [
    "In this case the red dot goes away.",
    "In this case the red dot goes away.",
  ],
  [
    "Camel case is better than snake case.",
    "Camel case is better than snake case.",
  ],
] as const)
  test(`names for code: ${said}`, () => assert.equal(write(said), written));

test("files are tagged only where code is written", () => {
  const said = "Look at tag main.tsx and tag app dot go, not dot env.";
  assert.equal(write(said, true), "Look at @main.tsx and @app.go, not .env.");
  assert.equal(write(said), said);
});

test("files are tagged in the words of each language", () => {
  for (const [said, written] of [
    ["Mentionne main point tsx.", "@main.tsx"],
    ["Erwähne main Punkt tsx.", "@main.tsx"],
    ["Menciona main punto tsx.", "@main.tsx"],
    ["Menziona main punto tsx.", "@main.tsx"],
    ["Mencione main ponto tsx.", "@main.tsx"],
  ] as const)
    assert.equal(write(said, true), written);
});

test("a file is written each time it is said", () => {
  assert.equal(
    write("Open tag main dot tsx and main dot tsx.", true),
    "Open @main.tsx and main.tsx.",
  );
  assert.equal(
    write("Move camel case user list dot tsx next to list dot tsx."),
    "Move userList.tsx next to list.tsx.",
  );
});

test("the rule can be switched off", () => {
  const raw = "Rename camel case user name.";
  const rules = { ...DEFAULT_TEXT_RULES, codeNames: false };
  assert.deepEqual(withSpokenNames(raw, { rules }), { rules });
});

test("a long dictation is searched at once", () => {
  const start = performance.now();
  for (const piece of [
    "camel case user name ",
    "dot ",
    "tag a ",
    "camel case ",
  ])
    spokenNames(piece.repeat(20_000 / piece.length), true);
  assert.ok(performance.now() - start < 1000);
});
