import assert from "node:assert/strict";
import { test } from "node:test";
import {
  momentOf,
  savedSummary,
  summaryOf,
  templateOf,
  textMark,
  ticked,
  toSave,
} from "./savedSummary";
import {
  parseSummary,
  summarize,
  summaryAsText,
  type OwnSummaryTemplate,
} from "./summaries";
import type { TextTask } from "./textEngine";

const SUMMARY = {
  tasks: ["Ada writes to the printers", "Bob pays"],
  summary: ["The harbour plan was discussed."],
};
const save = (before?: Parameters<typeof toSave>[1]["before"]) =>
  toSave(SUMMARY, {
    template: "meeting",
    language: "",
    model: "a-model",
    text: "We meet at noon.",
    before,
    now: 5,
  });

test("a summary says how it was made, and comes back as it was", () => {
  const saved = save();
  assert.deepEqual(saved, {
    template: "meeting",
    language: "",
    model: "a-model",
    madeAtMs: 5,
    of: textMark("We meet at noon."),
    parts: [
      { key: "summary", lines: SUMMARY.summary },
      { key: "tasks", lines: SUMMARY.tasks },
    ],
    done: [],
  });
  const back = savedSummary({
    extra: { summary: JSON.parse(JSON.stringify(saved)) as unknown },
  });
  assert.deepEqual(back, saved);
  assert.deepEqual(Object.keys(summaryOf(back!)), ["summary", "tasks"]);
  assert.equal(templateOf(back!), "meeting");
});

test("a new summary is later than the one it replaces", () => {
  const ahead = { ...save(), madeAtMs: 900 };
  assert.equal(save(ahead).madeAtMs, 901);
  assert.equal(save({ ...ahead, madeAtMs: 3 }).madeAtMs, 5);
});

test("what another version wrote is read as far as it can be", () => {
  const read = (summary: unknown) => savedSummary({ extra: { summary } });
  assert.equal(read(undefined), undefined);
  assert.equal(read("text"), undefined);
  assert.equal(read({ parts: [{ key: "summary", lines: [] }] }), undefined);
  const odd = read({
    parts: [null, { key: "later", lines: ["Something", 3] }],
    template: "later",
  });
  assert.deepEqual(odd?.parts, [{ key: "later", lines: ["Something"] }]);
  assert.equal(templateOf(odd!), undefined);
  assert.equal(savedSummary(undefined), undefined);
});

test("a summary knows whether the words are still the same", () => {
  const mark = textMark("We meet at noon.");
  assert.equal(textMark("  We meet\n\nat noon. "), mark);
  assert.notEqual(textMark("We meet at one."), mark);
  assert.notEqual(textMark("We me etat noon."), mark);
  assert.notEqual(textMark(""), mark);
});

test("a tick stays, also when the summary is made again", () => {
  const done = ticked(save(), "Bob pays");
  assert.deepEqual(done.done, ["Bob pays"]);
  assert.deepEqual(ticked(done, "Bob pays").done, []);
  assert.deepEqual(save(done).done, ["Bob pays"]);
  // A task that is not there any more has no tick to keep.
  assert.deepEqual(save({ ...done, done: ["Gone"] }).done, []);
  assert.match(
    summaryAsText(summaryOf(done), (key) => key, done.done),
    /- \[ \] Ada writes to the printers\n- \[x\] Bob pays/,
  );
});

const OWN: OwnSummaryTemplate = {
  id: "t1",
  name: "Site visit",
  wish: "Say what is dangerous.",
  headings: ["summary", { title: "Risks" }, { title: "Risks and costs" }],
};

test("a template of the user's own has headings of its own", async () => {
  const asked: TextTask[] = [];
  const found = await summarize(
    "We looked at the old harbour wall for a long time. The wall is loose, and it will cost 400 to repair it before the winter comes.",
    {
      template: OWN,
      language: "",
      job: "test",
      run: async (task) => {
        asked.push(task);
        return {
          text: "# Risks and costs\n- It costs 400\n# Risks\n- The wall is loose\n# Summary\nThe wall was looked at.\n# Decisions\n- None of this",
          complete: true,
          ms: 1,
        };
      },
    },
  );
  assert.match(asked[0]!.system, /Say what is dangerous\./);
  assert.match(asked[0]!.system, /# Risks\n/);
  assert.deepEqual(Object.entries(found), [
    ["summary", ["The wall was looked at."]],
    ["own:Risks", ["The wall is loose"]],
    ["own:Risks and costs", ["It costs 400"]],
  ]);
  const saved = toSave(found, {
    template: OWN,
    language: "",
    model: "m",
    text: "t",
  });
  assert.deepEqual([saved.template, saved.own], ["Site visit", true]);
  assert.equal(templateOf(saved), undefined);
  assert.match(
    summaryAsText(summaryOf(saved), (key) => key),
    /## Risks\n\n- The wall is loose/,
  );
});

test("a heading may have signs that mean something elsewhere", () => {
  const template = { ...OWN, headings: [{ title: "Who? (names) *" }] };
  assert.deepEqual(parseSummary("# Who? (names) *\n- Ada", template), {
    "own:Who? (names) *": ["Ada"],
  });
});

const part = (startMs: number, text: string) => ({
  startMs,
  endMs: startMs + 4_000,
  text,
});
const TALK = [
  part(0, "Good morning everybody, thank you for coming today."),
  part(5_000, "The harbour wall has to be repaired before the winter."),
  part(10_000, "Ada will write to the printers"),
  part(15_000, "about the drawings before Friday."),
  part(20_000, "The harbour wall was built long ago."),
];

test("a sentence leads to its moment only where that is sure", () => {
  assert.equal(
    momentOf("The harbour wall must be repaired before winter.", TALK),
    5_000,
  );
  // It goes over two of them.
  assert.equal(
    momentOf("Ada writes to the printers about the drawings by Friday", TALK),
    10_000,
  );
  assert.equal(momentOf("The harbour wall.", TALK), undefined);
  assert.equal(
    momentOf("Everybody agreed on the new budget for the summer.", TALK),
    undefined,
  );
  // Said twice: nobody knows which one is meant.
  const twice = [...TALK, part(60_000, TALK[1]!.text)];
  assert.equal(
    momentOf("The harbour wall has to be repaired before winter.", twice),
    undefined,
  );
  // A text without times.
  const untimed = TALK.map((one) => ({ ...one, startMs: 0, endMs: 0 }));
  assert.equal(
    momentOf("The harbour wall must be repaired before winter.", untimed),
    undefined,
  );
});
