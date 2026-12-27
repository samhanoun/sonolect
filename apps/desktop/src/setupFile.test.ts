import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_DICTATION_SETTINGS } from "./dictationSettings";
import {
  changedItems,
  changesOf,
  setupAsFile,
  setupWarnings,
  type Setup,
  type SetupChanges,
} from "./setupFile";
import {
  defaultShortcuts,
  withCombinations,
  withTransformShortcut,
} from "./shortcuts";

const AT = new Date("2026-12-26T10:00:00Z");
const BARE: Setup = {
  words: [],
  snippets: [],
  dictation: DEFAULT_DICTATION_SETTINGS,
  shortcuts: defaultShortcuts(),
  sttLanguage: "auto",
  locale: "en",
};
const FULL: Setup = {
  words: [
    { id: "1", spoken: "ada", replacement: "Ada Lovelace", starred: true },
    { id: "2", spoken: "sono lect", replacement: "Sonolect" },
  ],
  snippets: [{ id: "3", trigger: "sign", body: "Kind regards,\nAda" }],
  dictation: {
    ...DEFAULT_DICTATION_SETTINGS,
    name: "Ada Lovelace",
    email: "ada@example.com",
    textSource: "server",
    textAddress: "http://192.168.1.20:8080",
    textModel: "small:2b",
    cleanupLevel: "medium",
    translateTo: "fr",
    transforms: [{ id: "own", name: "Pirate", prompt: "Write like a pirate." }],
    tapToLock: "doubleTap",
    soundVolume: 70,
  },
  shortcuts: withTransformShortcut(
    withCombinations(defaultShortcuts(), "toggle", ["F8"]),
    "own",
    "F9",
  ),
  sttLanguage: "fr",
  locale: "fr",
};
const file = (setup: Setup, change: object = {}) =>
  JSON.stringify({
    ...(JSON.parse(setupAsFile(setup, AT)) as object),
    ...change,
  });
const read = (content: string, now = BARE): SetupChanges => {
  const changes = changesOf(content, now);
  assert.ok(typeof changes === "object", String(changes));
  return changes;
};

test("a setup comes back on another computer", () => {
  const changes = read(file(FULL));
  assert.deepEqual(
    changes.words?.list.map(({ spoken, replacement, starred }) => [
      spoken,
      replacement,
      starred,
    ]),
    [
      ["ada", "Ada Lovelace", true],
      ["sono lect", "Sonolect", undefined],
    ],
  );
  assert.equal(changes.snippets?.list[0]?.body, "Kind regards,\nAda");
  assert.deepEqual(changes.writing, {
    cleanupLevel: "medium",
    translateTo: "fr",
  });
  assert.deepEqual(changes.transforms, {
    transforms: FULL.dictation.transforms,
  });
  assert.deepEqual(changes.shortcuts, FULL.shortcuts);
  assert.deepEqual(changes.switches, {
    dictation: { tapToLock: "doubleTap", soundVolume: 70 },
    sttLanguage: "fr",
    locale: "fr",
  });
  // Where it is already so, nothing changes.
  assert.deepEqual(read(file(FULL), FULL), {});
});

test("who the user is and where texts go stay out of the file", () => {
  const content = setupAsFile(FULL, AT);
  for (const kept of ["ada@example.com", "192.168.1.20", "small:2b"])
    assert.ok(!content.includes(kept), kept);
  // And a file cannot set them.
  const { dictation } = JSON.parse(content) as { dictation: object };
  const changes = read(
    file(FULL, {
      dictation: {
        ...dictation,
        textSource: "server",
        textAddress: "https://example.com",
        hideBubbleFromSharing: true,
      },
      privacyLevel: "cloud",
    }),
  );
  assert.doesNotMatch(
    JSON.stringify(changes),
    /textAddress|textSource|hideBubble|privacyLevel/,
  );
});

test("what is on this computer only is kept", () => {
  const now: Setup = {
    ...BARE,
    words: [{ id: "9", spoken: "grace", replacement: "Grace Hopper" }],
    dictation: {
      ...DEFAULT_DICTATION_SETTINGS,
      transforms: [{ id: "here", name: "Haiku", prompt: "As a haiku." }],
    },
  };
  const changes = read(file(FULL), now);
  assert.equal(changes.words?.list.length, 3);
  assert.deepEqual(
    changes.transforms?.transforms?.map(({ id }) => id),
    ["here", "own"],
  );
  // Only so many are kept: those of this computer are not pushed out.
  const full = Array.from({ length: 30 }, (_, index) => ({
    id: `here-${index}`,
    name: `Mine ${index}`,
    prompt: "As a haiku.",
  }));
  const crowded = read(file(FULL), {
    ...now,
    dictation: { ...now.dictation, transforms: full },
  });
  assert.deepEqual(crowded.transforms?.transforms, full);
  assert.equal(crowded.transformsLeft, 1);
});

test("a damaged field is left out, and the rest is read", () => {
  const changes = read(
    file(BARE, {
      dictation: {
        soundVolume: "loud",
        tapToLock: "never",
        rules: null,
        autoPaste: {},
        transforms: {},
        spaceAfter: false,
      },
      words: [{ spoken: 7 }, "Ada", null],
      snippets: "none",
      shortcuts: { toggle: 5 },
      sttLanguage: "klingon",
      locale: "xx",
    }),
  );
  assert.deepEqual(Object.keys(changes).sort(), ["words", "writing"]);
  assert.deepEqual(changes.writing, { spaceAfter: false });
  assert.equal(changes.words?.added, 1);
});

test("other files are told apart", () => {
  assert.equal(changesOf("Ada,Grace", BARE), "unknown");
  assert.equal(changesOf("[1, 2]", BARE), "unknown");
  assert.equal(changesOf('{"words": ["Ada"]}', BARE), "unknown");
  assert.equal(changesOf(file(FULL, { version: 2 }), BARE), "newer");
});

test("what acts by itself is said before it is loaded", () => {
  const { kinds } = DEFAULT_DICTATION_SETTINGS.appStyles;
  const strange: Setup = {
    ...FULL,
    dictation: {
      ...FULL.dictation,
      appStyles: {
        kinds: { ...kinds, email: { ...kinds.email, note: "Be brief." } },
        apps: [],
      },
      appRules: [
        { exe: "chat.exe", name: "Chat", method: "auto", enter: "enter" },
      ],
    },
  };
  const { prompts, enter, method } = setupWarnings(read(file(strange)));
  assert.deepEqual([enter, method], [true, false]);
  assert.deepEqual(prompts, [
    { name: "Pirate", text: "Write like a pirate." },
    { kind: "email", text: "Be brief." },
  ]);
  assert.equal(setupWarnings(read(file(FULL))).enter, false);
  // Lines are no longer joined where a way to paste was chosen.
  const chosen = {
    ...strange.dictation,
    appRules: [
      { exe: "code.exe", name: "Code", method: "ctrl-v", enter: "none" },
    ],
  };
  const { switches } = read(file(FULL, { dictation: chosen }));
  assert.ok(switches);
  const warned = setupWarnings({ switches });
  assert.deepEqual([warned.enter, warned.method], [false, true]);
});

test("a snippet from a file that reads the clipboard is told, and not those there", () => {
  const quote = { id: "q", trigger: "my quote", body: "“{{clipboard}}”" };
  const link = { id: "l", trigger: "my link", body: "<{{ Clipboard }}>" };
  const sign = { id: "s", trigger: "sign", body: "Ada" };
  const warned = (snippets: Setup["snippets"], there: Setup["snippets"]) => {
    const now = { ...BARE, snippets: there };
    return setupWarnings(read(file({ ...FULL, snippets }), now), there)
      .clipboard;
  };
  assert.deepEqual(warned([quote, sign], []), ["my quote"]);
  // One that was harmless until now.
  assert.deepEqual(warned([{ ...sign, body: "{{clipboard}}" }], [sign]), [
    "sign",
  ]);
  assert.deepEqual(warned([quote, link], [quote]), ["my link"]);
  assert.deepEqual(warned([quote, sign], [quote]), []);
});

test("a file takes no shortcut that could not be recorded", () => {
  const now: Setup = {
    ...BARE,
    shortcuts: withCombinations(defaultShortcuts(), "toggle", ["F7"]),
  };
  const loaded = (change: object) =>
    read(file(BARE, { shortcuts: { ...defaultShortcuts(), ...change } }), now)
      .shortcuts;
  assert.equal(loaded({ toggle: 5 }), undefined);
  // "A" would no longer be typed anywhere.
  assert.equal(loaded({ toggle: "A" })?.toggle, undefined);
  const both = loaded({ toggle: "Space", also: { toggle: ["F8"] } });
  assert.equal(both?.toggle, "F8");
  assert.equal(both?.also, undefined);
  const own = loaded({ transforms: { own: "B", other: "F9" } });
  assert.deepEqual(own?.transforms, { other: "F9" });
  const last = loaded({ pasteLast: "Alt+Shift+Z", copyLast: "C" });
  assert.equal(last?.pasteLast, "Alt+Shift+Z");
  assert.equal(last && "copyLast" in last, false);
  // F7 stays for the first one, so it cannot be had for the second.
  assert.equal(loaded({ toggle: "A", pushToTalk: "F7" }), undefined);
});

test("what a file puts in the place of something is told", () => {
  const now: Setup = {
    ...BARE,
    words: [
      { id: "8", spoken: "ada", replacement: "Ada King" },
      { id: "9", spoken: "grace", replacement: "Grace Hopper" },
    ],
  };
  const { words } = read(file(FULL), now);
  assert.deepEqual(
    changedItems(words!, now.words).map(({ item, was }) => [
      item.replacement,
      was?.replacement,
    ]),
    [
      ["Ada Lovelace", "Ada King"],
      ["Sonolect", undefined],
    ],
  );
});

test("the user's own summaries go with the setup, and none here is lost", () => {
  const template = (id: string) => ({
    id,
    name: `Template ${id}`,
    wish: id === "one" ? "Write to ada@example.com" : "",
    headings: ["tasks" as const],
  });
  const withTemplates = (...ids: string[]): Setup => ({
    ...BARE,
    dictation: {
      ...DEFAULT_DICTATION_SETTINGS,
      summaryTemplates: ids.map(template),
    },
  });
  const changes = read(
    file(withTemplates("one", "two")),
    withTemplates("here"),
  );
  assert.deepEqual(
    changes.transforms?.summaryTemplates?.map(({ id }) => id),
    ["here", "one", "two"],
  );
  // More than there is room for: those of this computer stay.
  const full = read(
    file(withTemplates("one", "two")),
    withTemplates(...Array.from({ length: 20 }, (_, at) => `own-${at}`)),
  );
  assert.equal(full.transforms?.summaryTemplates?.at(-1)?.id, "own-19");
});
