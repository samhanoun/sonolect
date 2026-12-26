import { strict as assert } from "node:assert";
import { beforeEach, test } from "node:test";
import { readEvents, type CalendarQuestion } from "./calendarReader";

/** The worker of the page: it answers when the test says so. */
class FakeWorker {
  static last: FakeWorker;
  onmessage?: (answer: { data: unknown }) => void;
  onerror?: () => void;
  asked?: CalendarQuestion;
  ended = 0;
  constructor() {
    FakeWorker.last = this;
  }
  postMessage(question: CalendarQuestion) {
    this.asked = question;
  }
  terminate() {
    this.ended++;
  }
}
beforeEach(() => void Object.assign(globalThis, { Worker: FakeWorker }));

const NOT_READ = { message: "The calendar could not be read." };

test("the events come from a worker, which ends with its answer", async () => {
  const reading = readEvents("BEGIN:VCALENDAR", 5);
  const worker = FakeWorker.last;
  assert.deepEqual(worker.asked, { text: "BEGIN:VCALENDAR", nowMs: 5 });
  const events = [{ title: "Plan", startMs: 1, endMs: 9, people: [] }];
  worker.onmessage!({ data: events });
  assert.deepEqual(await reading, events);
  assert.equal(worker.ended, 1);
});

test("a calendar that takes too long is given up, and so is its worker", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const reading = readEvents("", 0);
  const worker = FakeWorker.last;
  t.mock.timers.tick(9_999);
  assert.equal(worker.ended, 0);
  t.mock.timers.tick(1);
  await assert.rejects(reading, NOT_READ);
  assert.equal(worker.ended, 1);
});

test("a worker that fails is said in words", async () => {
  const reading = readEvents("", 0);
  FakeWorker.last.onerror!();
  await assert.rejects(reading, NOT_READ);
  assert.equal(FakeWorker.last.ended, 1);
});
