import assert from "node:assert/strict";
import { test } from "node:test";
import type { SavedCapture } from "./captureStorage";
import {
  captureTexts,
  countByFilter,
  excerpt,
  foldText,
  groupByDay,
  highlight,
  joinCaptures,
  languageChoices,
  libraryView,
  searchTerms,
  shownText,
  textBefore,
} from "./libraryView";

const capture = (
  id: string,
  change: Partial<SavedCapture> = {},
): SavedCapture => ({
  id,
  createdAtMs: 1_000,
  durationMs: 5_000,
  transcript: "hello",
  error: null,
  language: "en",
  ...change,
});

const ids = (captures: SavedCapture[]) => captures.map(({ id }) => id);
const marked = (text: string, query: string) =>
  highlight(text, searchTerms(query))
    .map((part) => (part.hit ? `[${part.text}]` : part.text))
    .join("");

test("what was pasted is shown first, until the transcript is changed", () => {
  const dictated = capture("1", {
    transcript: "hello ada",
    finalText: "Hello Ada. ",
  });
  assert.deepEqual(captureTexts(dictated), [
    { view: "final", text: "Hello Ada." },
    { view: "said", text: "hello ada" },
  ]);
  assert.equal(
    shownText({ ...dictated, transcript: "hello Bob", finalIsOlder: true }),
    "hello Bob",
  );
  // Rules that changed nothing leave one text.
  assert.deepEqual(captureTexts(capture("2", { finalText: "hello " })), [
    { view: "said", text: "hello" },
  ]);
  // The phone shows the refined text of a note, and so does the library.
  assert.equal(shownText(capture("3", { refinedText: "Hello!" })), "Hello!");
  assert.deepEqual(captureTexts(capture("4", { transcript: null })), []);
});

test("the text from before a second transcription is still there", () => {
  const refined = capture("2", {
    previous: { transcript: "um yellow", refinedText: "Yellow." },
  });
  assert.deepEqual(captureTexts(refined).at(-1), {
    view: "previous",
    text: "Yellow.",
  });
  const again = capture("1", { previous: { transcript: "yellow" } });
  assert.deepEqual(
    captureTexts(again).map(({ view }) => view),
    ["said", "previous"],
  );
});

test("each filter shows its recordings, and older ones count as recordings", () => {
  const captures = [
    capture("dictated", { kind: "dictation", pinned: true }),
    capture("old"),
    capture("meeting", { kind: "recording", error: "It stopped." }),
    capture("song", { kind: "file" }),
    capture("call", { kind: "call" }),
    // From another computer: only the word that syncs says what it is.
    capture("elsewhere", { extra: { dictated: true } }),
  ];
  assert.deepEqual(countByFilter(captures), {
    all: 6,
    dictations: 2,
    recordings: 2,
    calls: 1,
    files: 1,
    favourites: 1,
    failed: 1,
  });
  assert.deepEqual(ids(libraryView(captures, { filter: "failed" })), [
    "meeting",
  ]);
});

const spoken = [
  { startMs: 0, endMs: 900, text: "Can you hear me?", speaker: "Others" },
  { startMs: 900, endMs: 1_500, text: "Yes.", speaker: "You" },
  { startMs: 1_500, endMs: 2_400, text: "Good.", speaker: "Others" },
];
const inCall = capture("call", {
  kind: "call",
  transcript: "Can you hear me?\nYes.\nGood.",
  segments: spoken,
  ownNotes: "Send the plan to Ada.",
});

test("the text of a call says who said what", () => {
  const [text] = captureTexts(inCall);
  assert.equal(
    text?.text,
    "Others: Can you hear me?\n\nYou: Yes.\n\nOthers: Good.",
  );
  // An ordinary recording stays as it was transcribed.
  const plain = capture("a", { transcript: "Yes.", segments: spoken });
  assert.equal(captureTexts(plain)[0]?.text, "Yes.");
});

test("the notes of a call are found, and go into the file with it", () => {
  const ids = libraryView([inCall], { query: "plan ada" }).map(({ id }) => id);
  assert.deepEqual(ids, ["call"]);
  const heading = () => "Call";
  const text = joinCaptures([inCall], "md", heading, "My notes");
  assert.match(text, /^## Call\n\nOthers: Can/);
  assert.match(text, /### My notes\n\nSend the plan to Ada\.\n$/);
  const [saved] = JSON.parse(joinCaptures([inCall], "json", heading));
  assert.equal(saved.notes, "Send the plan to Ada.");
});

test("a search finds every word, in any text, without accents or capitals", () => {
  const captures = [
    capture("1", { transcript: "Un été à la mer", title: "Vacances" }),
    capture("2", { transcript: "un été", finalText: "Un été au Café." }),
    capture("3", { transcript: "ein Sommer", app: "Editor" }),
    capture("4", { transcript: null, error: "The model is missing." }),
  ];
  const found = (query: string) => ids(libraryView(captures, { query }));
  assert.deepEqual(found("ETE"), ["1", "2"]);
  assert.deepEqual(found("  cafe été "), ["2"]);
  assert.deepEqual(found("vacances mer"), ["1"]);
  assert.deepEqual(found("editor"), ["3"]);
  assert.deepEqual(found("missing"), ["4"]);
  assert.deepEqual(found("  "), ["1", "2", "3", "4"]);
  assert.deepEqual(found("nowhere"), []);
});

test("recordings can be put in three orders without changing the list", () => {
  const captures = [
    capture("a", { createdAtMs: 2, durationMs: 1 }),
    capture("b", { createdAtMs: 3, durationMs: 9 }),
    capture("c", { createdAtMs: 1, durationMs: 5 }),
  ];
  assert.deepEqual(ids(libraryView(captures)), ["b", "a", "c"]);
  assert.deepEqual(ids(libraryView(captures, { sort: "oldest" })), [
    "c",
    "a",
    "b",
  ]);
  assert.deepEqual(ids(libraryView(captures, { sort: "longest" })), [
    "b",
    "c",
    "a",
  ]);
  assert.deepEqual(ids(captures), ["a", "b", "c"]);
});

test("days follow the calendar of the user", () => {
  const at = (day: number, hour: number) =>
    new Date(2026, 2, day, hour).getTime();
  const days = groupByDay(
    [
      capture("now", { createdAtMs: at(1, 9) }),
      capture("early", { createdAtMs: at(1, 0) }),
      capture("late", { createdAtMs: at(0, 23) }),
      capture("before", { createdAtMs: at(-1, 23) }),
    ],
    new Date(2026, 2, 1, 10),
  );
  assert.deepEqual(
    days.map(({ when, captures }) => [when, ids(captures)]),
    [
      ["today", ["now", "early"]],
      ["yesterday", ["late"]],
      ["earlier", ["before"]],
    ],
  );
});

test("what was searched for is marked where it is", () => {
  assert.equal(marked("Un été à la mer", "ete mer"), "Un [été] à la [mer]");
  assert.equal(marked("aaa", "aa a"), "[aaa]");
  assert.equal(marked("L'œuvre", "œuvre"), "L'[œuvre]");
  // Accents written as signs of their own, and letters of two halves.
  assert.equal(
    marked("e\u0301te\u0301 😀 fin", "ete fin"),
    "[e\u0301te\u0301] 😀 [fin]",
  );
  assert.equal(marked("한국어 문장", "국어"), "한[국어] 문장");
  assert.equal(marked("今日は会議です", "会議"), "今日は[会議]です");
  assert.equal(marked("ΛΟΓΟΣ λόγος", "λογος"), "[ΛΟΓΟΣ] [λόγος]");
  assert.equal(marked("a.b*c", ".b*"), "a[.b*]c");
  assert.equal(marked("nothing", ""), "nothing");
  assert.equal(foldText("Ångström"), "angstrom");
});

test("a long text is cut around the first match", () => {
  const text = `${"word ".repeat(200)}needle ${"tail ".repeat(200)}`.trim();
  const start = excerpt(text, []);
  assert.ok(
    start.cut && start.text.startsWith("word") && start.text.endsWith(" …"),
  );
  assert.ok(start.text.length <= 325);
  const around = excerpt(text, ["needle"]);
  assert.ok(around.text.startsWith("… word") && around.text.includes("needle"));
  assert.deepEqual(excerpt("short", ["short"]), { text: "short", cut: false });
  // Without a space, and never through the middle of a character.
  const faces = excerpt("😀".repeat(400), [], 321);
  assert.ok(!/[\ud800-\udbff](?![\udc00-\udfff])/.test(faces.text));
});

test("5,000 recordings are searched without a wait", () => {
  const text = "Some words that somebody said into the microphone. ".repeat(6);
  const captures = Array.from({ length: 5_000 }, (_, index) =>
    capture(String(index), {
      createdAtMs: index,
      transcript: `${text}${index}`,
      finalText: `${text}${index}.`,
    }),
  );
  const timed = (query: string) => {
    const start = performance.now();
    assert.ok(libraryView(captures, { query }).length > 0);
    return performance.now() - start;
  };
  const first = timed("microphone");
  const next = timed("microphone 49");
  console.log(`search: ${first.toFixed(0)} ms, then ${next.toFixed(0)} ms`);
  // Far above what it takes, so that a busy computer does not fail it.
  assert.ok(first < 2_000 && next < 500);
});

test("several recordings go into one file with what was pasted", () => {
  const captures = [
    capture("1", { finalText: "Hello!", title: "First" }),
    capture("2", { transcript: "bye" }),
  ];
  const heading = (one: SavedCapture) => one.title ?? "No name";
  assert.equal(
    joinCaptures(captures, "md", heading),
    "## First\n\nHello!\n\n## No name\n\nbye\n",
  );
  assert.equal(
    joinCaptures(captures, "txt", heading),
    "First\n\nHello!\n\nNo name\n\nbye\n",
  );
  const read = JSON.parse(joinCaptures(captures, "json", heading));
  assert.equal(read[0].text, "Hello!");
  assert.equal(read[0].transcript, "hello");
});

test("several recordings go out with their summaries and tags", () => {
  const call = {
    ...capture("1", { transcript: "We open on the 14th." }),
    tags: ["Budget"],
  };
  const join = (format: "txt" | "md" | "json") =>
    joinCaptures(
      [call, capture("2")],
      format,
      ({ id }) => `Recording ${id}`,
      "",
      {
        heading: "Summary",
        of: ({ id }) => (id === "1" ? "## Tasks\n\n- [ ] Call Ada" : undefined),
      },
    );
  assert.match(join("md"), /### Summary\n\n#### Tasks\n\n- \[ \] Call Ada/);
  assert.match(join("txt"), /Summary\n\nTasks\n\n- \[ \] Call Ada/);
  assert.equal(join("txt").match(/Summary/g)?.length, 1);
  const all = JSON.parse(join("json")) as {
    tags?: string[];
    summary?: string;
  }[];
  assert.deepEqual(all[0]?.tags, ["Budget"]);
  assert.match(all[0]?.summary ?? "", /Call Ada/);
  assert.ok(!("tags" in all[1]!) && !("summary" in all[1]!));
});

test("the text before a second transcription is the one that was pasted", () => {
  const again = capture("1", { transcript: "yellow" });
  const before = { transcript: "um hello", refinedText: "Hello" };
  assert.equal(textBefore(again, before), "Hello");
  const pasted = { text: "Hello Ada.", app: "mail.exe" };
  assert.equal(textBefore(again, { ...before, final: pasted }), "Hello Ada.");
  // It was changed after it was pasted: the change is what was there.
  assert.equal(
    textBefore(again, { ...before, final: pasted, finalIsOlder: true }),
    "Hello",
  );
});

test("a recording with two languages is found by each of them", () => {
  const captures = [
    capture("1", { language: "fr", languages: ["fr", "en"] }),
    capture("2", { language: "en_US" }),
    capture("3", { language: "auto" }),
  ];
  assert.deepEqual(languageChoices(captures), [
    { value: "en", count: 2 },
    { value: "fr", count: 1 },
  ]);
  const inOne = (language: string) =>
    ids(libraryView(captures, { narrow: { language } }));
  assert.deepEqual(inOne("en").sort(), ["1", "2"]);
  assert.deepEqual(inOne("fr"), ["1"]);
});
