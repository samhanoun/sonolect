import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  asSpeech,
  SpeechBeginnings,
  type Answer,
  type Beginning,
  type Started,
} from "./spokenStart";

const NOTHING: Answer = { starts: false, goesOn: false, alone: false };
const WORDS: Answer = { starts: true, goesOn: false, alone: true };

/** Somebody at a microphone. `say` speaks at a loudness, `still` is silence. */
function room({ quiet = false, noise = 0.0005 } = {}) {
  const asked: (Beginning & { answer: (answer?: Answer) => Promise<void> })[] =
    [];
  const started: Started[] = [];
  const beginnings = new SpeechBeginnings({
    quiet: () => quiet,
    ask: (beginning) =>
      new Promise((resolve) => {
        asked.push({
          ...beginning,
          answer: async (answer) => {
            resolve(answer);
            await new Promise((done) => setTimeout(done, 0));
          },
        });
      }),
    start: (one) => void started.push(one),
  });
  const say = (ms: number, level = 0.05) => {
    for (let gone = 0; gone < ms; gone += 64)
      beginnings.hear(new Float32Array(1024).fill(level), 16000, 1);
  };
  return {
    beginnings,
    asked,
    started,
    say,
    still: (ms: number) => say(ms, noise),
  };
}
const lengthOf = ({ blocks }: { blocks: Beginning["blocks"] }) =>
  blocks.length * 64;

describe("the beginnings of speech", () => {
  it("asks about the first words after a silence, once they are over", () => {
    const { asked, say, still } = room();
    still(1000);
    say(900);
    still(320);
    assert.equal(asked.length, 0, "it may go on");
    still(64);
    assert.equal(asked.length, 1);
    assert.equal(asked[0]!.atPause, true);
    // The words, the pause and the moment before them.
    assert.ok(lengthOf(asked[0]!) >= 1500 && lengthOf(asked[0]!) <= 1700);
  });

  it("asks in the middle of a sentence too, and once only", async () => {
    const { asked, started, say, still } = room();
    still(1000);
    say(2300);
    assert.equal(asked.length, 1);
    assert.equal(asked[0]!.atPause, false);
    await asked[0]!.answer(NOTHING);
    say(20_000);
    still(300);
    say(3000);
    assert.equal(asked.length, 1, "nobody had been silent before that");
    still(1000);
    say(600);
    still(400);
    assert.equal(asked.length, 2);
    assert.equal(started.length, 0);
  });

  it("does not ask who was speaking already, nor about a click or a hum", () => {
    const { asked, say, still } = room();
    say(3000);
    still(400);
    say(1000);
    still(1000);
    assert.equal(asked.length, 0);
    say(64, 0.3);
    still(300);
    say(64, 0.3);
    still(1000);
    assert.equal(asked.length, 0);
    // Right after a click somebody speaks.
    say(64, 0.3);
    still(400);
    say(800);
    still(400);
    assert.equal(asked.length, 1);

    const fan = room({ noise: 0.006 });
    fan.say(60_000, 0.006);
    assert.equal(fan.asked.length <= 1, true, "a fan is heard once at most");
    fan.asked.length = 0;
    fan.say(700, 0.05);
    fan.still(400);
    assert.equal(fan.asked.length, 1, "a voice stands out of it");
  });

  it("begins after the words when a pause follows them", async () => {
    const { asked, started, say, still } = room();
    still(1000);
    say(900);
    still(384);
    // The model takes its time, and the user goes on.
    say(256, 0.07);
    await asked[0]!.answer(WORDS);
    assert.equal(started.length, 1);
    const [begun] = started;
    assert.equal(begun!.hasWords, false);
    assert.equal(begun!.blocks.length, 4);
    assert.ok(begun!.blocks.every(([samples]) => samples[0]! > 0.06));
    assert.ok(begun!.noise < 0.002, `${begun!.noise}`);
    // All of that is forgotten: it is the dictation's now.
    still(1000);
    say(900);
    still(400);
    assert.equal(asked.length, 2);
  });

  it("begins with the words when the sentence goes on", async () => {
    for (const answer of [WORDS, { ...WORDS, alone: false }]) {
      const { asked, started, say, still } = room();
      still(1000);
      say(answer.alone ? 2200 : 1500);
      if (!answer.alone) still(384);
      const length = asked[0]!.blocks.length;
      say(128);
      await asked[0]!.answer(answer);
      assert.equal(started[0]!.hasWords, true);
      assert.equal(started[0]!.blocks.length, length + 2);
    }
  });

  it("waits for the rest when somebody stopped between the words", async () => {
    const { asked, started, say, still } = room();
    const goesOn = { ...NOTHING, goesOn: true };
    still(1000);
    say(400);
    still(400);
    await asked[0]!.answer(goesOn);
    still(600);
    assert.equal(asked.length, 1, "nothing was said since");
    say(600);
    still(400);
    assert.equal(asked.length, 2);
    assert.ok(asked[1]!.blocks.length > asked[0]!.blocks.length + 15);
    await asked[1]!.answer(goesOn);
    say(600);
    still(400);
    assert.equal(asked.length, 2, "once more only");
    assert.equal(started.length, 0);

    const other = room();
    other.still(1000);
    other.say(400);
    other.still(400);
    await other.asked[0]!.answer(goesOn);
    other.still(5000);
    other.say(600);
    other.still(400);
    assert.equal(other.asked.length, 2);
    assert.ok(lengthOf(other.asked[1]!) < 1500, "a beginning of its own");
  });

  it("starts nothing that was forgotten, came too late or failed", async () => {
    const forgotten = room();
    forgotten.still(1000);
    forgotten.say(900);
    forgotten.still(400);
    forgotten.beginnings.forget();
    await forgotten.asked[0]!.answer(WORDS);
    assert.equal(forgotten.started.length, 0);

    const late = room();
    late.still(1000);
    late.say(900);
    late.still(9000);
    await late.asked[0]!.answer(WORDS);
    assert.equal(late.started.length, 0);
    late.say(900);
    late.still(400);
    assert.equal(late.asked.length, 2, "the next one counts");
    await late.asked[1]!.answer(undefined);
    assert.equal(late.started.length, 0);
  });

  it("keeps no more than a few seconds while an answer does not come", async () => {
    const { asked, say, still } = room();
    for (let round = 0; round < 6; round += 1) {
      still(1000);
      say(900);
      still(9000);
    }
    assert.equal(asked.length, 1);
    still(1000);
    say(900);
    await asked[0]!.answer(undefined);
    still(400);
    assert.equal(asked.length, 2);
    assert.ok(lengthOf(asked[1]!) < 2000, `${lengthOf(asked[1]!)}`);
  });

  it("hears a whisper when it is asked to", () => {
    for (const quiet of [true, false]) {
      const { asked, say, still } = room({ quiet, noise: 0.0003 });
      still(2000);
      say(900, 0.002);
      still(400);
      assert.equal(asked.length, quiet ? 1 : 0);
    }
  });

  it("gives the model 16 kHz and one channel", () => {
    const stereo = new Float32Array(2048);
    for (let frame = 0; frame < 1024; frame += 1) stereo[frame * 2] = 0.5;
    const speech = asSpeech([
      [stereo, 48000, 2],
      [stereo, 48000, 2],
      [stereo, 48000, 2],
    ]);
    assert.equal(speech.length, 1024);
    assert.ok(speech.every((sample) => Math.abs(sample - 0.25) < 1e-6));
    assert.equal(asSpeech([]).length, 0);
  });
});
