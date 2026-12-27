import assert from "node:assert/strict";
import { test } from "node:test";
import {
  headingsAsText,
  headingsFrom,
  isEmptySummary,
  LONGEST_HEADING,
  MOST_HEADINGS,
  MOST_TEMPLATES,
  ownSummaryTemplate,
  parseSummary,
  parseSummaryTemplates,
  summarize,
  summaryAsText,
  withoutInventions,
  type SummaryOptions,
} from "./summaries";
import type { TextTask } from "./textEngine";
import { TransformError } from "./transforms";

const TALK =
  "We looked at the plan for the harbour. We decided to open on the 14th. " +
  "Ada will write to the printers before Friday. Nobody knows who pays.";

const NOTES = `# Summary
(what it is about and what matters, in 2 to 5 sentences)
The plan for the harbour was discussed.
DECISIONS:
- Open on the 14th
**TASKS:**
- [ ] Ada writes to the printers before Friday
QUESTIONS:
- Who pays?`;

function summary(
  transcript: string,
  answer: (task: TextTask, index: number) => string,
  options: Partial<SummaryOptions> = {},
) {
  const asked: TextTask[] = [];
  const result = summarize(transcript, {
    template: "meeting",
    language: "",
    job: "test",
    run: async (task) => {
      asked.push(task);
      return { text: answer(task, asked.length), complete: true, ms: 1 };
    },
    ...options,
  });
  return { result, asked };
}

test("the answer is read section by section", async () => {
  const { result } = summary(TALK, () => NOTES);
  assert.deepEqual(await result, {
    summary: ["The plan for the harbour was discussed."],
    decisions: ["Open on the 14th"],
    tasks: ["Ada writes to the printers before Friday"],
    questions: ["Who pays?"],
  });
});

test("notes that were cut off are made again from smaller parts", async () => {
  const long = `${TALK} `.repeat(20).trim();
  const asked: TextTask[] = [];
  const run = (most: number) => async (task: TextTask) => {
    asked.push(task);
    const complete = task.text.length < most;
    return { text: complete ? NOTES : NOTES.slice(0, 40), complete, ms: 1 };
  };
  const options = { template: "meeting", language: "", job: "test" } as const;
  const found = await summarize(long, { ...options, run: run(long.length) });
  assert.deepEqual(found.tasks, ["Ada writes to the printers before Friday"]);
  assert.deepEqual(found.questions, ["Who pays?"]);
  assert.ok(asked.length > 2);
  // Never half a summary that looks like a whole one.
  await assert.rejects(
    summarize(long, { ...options, run: run(0) }),
    (error: unknown) =>
      error instanceof TransformError && error.fault === "cut",
  );
});

test("sections with nothing in them are left out", () => {
  const found = parseSummary(
    "Here are the notes:\nSUMMARY:\nA short talk.\nDECISIONS: NONE\nTASKS:\n- None.\nPOINTS:\n- Not asked for\nQUESTIONS:\n",
    "meeting",
  );
  assert.deepEqual(found, { summary: ["A short talk."] });
});

test("a sentence that starts like a heading is not one", () => {
  const found = parseSummary(
    "SUMMARY:\nTasks were not discussed\nQuestions remain",
    "meeting",
  );
  assert.deepEqual(found.summary, [
    "Tasks were not discussed",
    "Questions remain",
  ]);
});

test("numbers nobody said are left out", () => {
  const checked = withoutInventions(
    { tasks: ["Pay 300 euros", "Open on the 14th"], points: ["Costs 99"] },
    TALK,
  );
  assert.deepEqual(checked, { tasks: ["Open on the 14th"] });
});

test("nothing is made up for a transcript with nothing in it", async () => {
  const { result, asked } = summary("Hello? Hello. Bye.", () => NOTES);
  assert.ok(isEmptySummary(await result));
  assert.equal(asked.length, 0);
});

test("a long transcript is read in parts, then joined", async () => {
  const progress: string[] = [];
  const { result, asked } = summary(
    `${TALK}\n`.repeat(120),
    (task, index) =>
      /^You join/.test(task.system) ? NOTES : `SUMMARY: Part ${index % 10}.`,
    { onProgress: (done, all) => progress.push(`${done}/${all}`) },
  );
  assert.deepEqual((await result).decisions, ["Open on the 14th"]);
  assert.ok(asked.length > 2);
  assert.match(asked.at(-1)!.text, /PART 1\n# Summary\n- Part 1/);
  assert.match(asked.at(-1)!.text, /notes in English/);
  assert.equal(progress.at(-1), `${asked.length - 1}/${asked.length}`);
});

test("notes in the wrong language are translated", async () => {
  const { result, asked } = summary(
    TALK,
    (task) =>
      /Translate it into French/.test(task.text)
        ? "Le plan pour le port est dans les mains de la ville."
        : "# Summary\nThe plan for the harbour is in the hands of the city.",
    { language: "fr" },
  );
  assert.deepEqual(await result, {
    summary: ["Le plan pour le port est dans les mains de la ville."],
  });
  assert.equal(asked.length, 2);
});

test("notes that never get shorter still come to an end", async () => {
  const { result, asked } = summary(
    `${TALK}\n`.repeat(200),
    (_task, index) =>
      `SUMMARY: ${`Very long notes, number ${index % 10}. `.repeat(120)}`,
  );
  assert.ok(!isEmptySummary(await result));
  assert.ok(asked.length < 60, String(asked.length));
});

test("a summary becomes text to paste", () => {
  assert.equal(
    summaryAsText(
      { summary: ["One.", "Two."], tasks: ["Write to Ada"] },
      (key) => key.split(".").pop()!,
    ),
    "## summary\n\nOne. Two.\n\n## tasks\n\n- [ ] Write to Ada",
  );
});

test("a template of the user's own is saved without what is missing or twice", () => {
  const made = ownSummaryTemplate({
    id: "one",
    name: "  Site visit ",
    wish: " Name the customer first. ",
    headings: [
      "summary",
      { title: "Risks  and\ncosts" },
      { title: "risks and costs" },
      { title: " " },
      "summary",
      { title: "x".repeat(200) },
    ],
  });
  assert.deepEqual(made, {
    id: "one",
    name: "Site visit",
    wish: "Name the customer first.",
    headings: [
      "summary",
      { title: "Risks and costs" },
      { title: "x".repeat(LONGEST_HEADING) },
    ],
  });
  // Without a name or a heading it is none.
  assert.equal(
    ownSummaryTemplate({ name: " ", headings: ["tasks"] }),
    undefined,
  );
  assert.equal(ownSummaryTemplate({ name: "Empty", headings: [] }), undefined);
  assert.ok(ownSummaryTemplate({ name: "New", headings: ["tasks"] })!.id);
  const many = Array.from({ length: 12 }, (_, at) => ({ title: `Part ${at}` }));
  assert.equal(
    ownSummaryTemplate({ name: "Long", headings: many })!.headings.length,
    MOST_HEADINGS,
  );
});

test("one broken template does not take the others with it", () => {
  const good = { id: "one", name: "One", wish: "", headings: ["tasks"] };
  assert.deepEqual(
    parseSummaryTemplates([null, 7, { id: "two" }, good, good]),
    [good],
  );
  assert.deepEqual(parseSummaryTemplates("nothing"), []);
  assert.equal(
    parseSummaryTemplates(
      Array.from({ length: 40 }, (_, at) => ({ ...good, id: String(at) })),
    ).length,
    MOST_TEMPLATES,
  );
});

test("headings are written one per line, and ours are known by their names", () => {
  const t = (key: string) =>
    key.endsWith("section.tasks") ? "Aufgaben" : key.split(".").pop()!;
  const headings = headingsFrom("# aufgaben\n\n - Risiken \n", t);
  assert.deepEqual(headings, ["tasks", { title: "Risiken" }]);
  assert.equal(headingsAsText(headings, t), "Aufgaben\nRisiken");
});
