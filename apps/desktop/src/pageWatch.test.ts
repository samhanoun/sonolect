import { strict as assert } from "node:assert";
import { afterEach, describe, it } from "node:test";
import { useBubbleMessages } from "./bubbleMessages";
import { useNotesChanged } from "./notesChanged";
import {
  followWhatEnds,
  lostPageMessages,
  tellAboutLostPage,
  tellAboutQuestions,
} from "./pageWatch";

describe("a page that was loaded again", () => {
  afterEach(() => useBubbleMessages.setState({ waiting: [] }));
  const waiting = () =>
    useBubbleMessages.getState().waiting.map(({ code }) => code);

  it("tells the native side about a question before it asks", () => {
    const log: string[] = [];
    let answer: () => boolean = () => true;
    const page = {
      confirm: (question?: string) => {
        log.push(`asks ${question}`);
        return answer();
      },
    };
    tellAboutQuestions(page, async (command, { open }) => {
      log.push(`${command} ${open}`);
    });
    assert.equal(page.confirm("Delete it?"), true);
    assert.deepEqual(log, [
      "page_asks true",
      "asks Delete it?",
      "page_asks false",
    ]);

    answer = () => {
      throw new Error("no window");
    };
    assert.throws(() => page.confirm("Delete it?"));
    assert.equal(log.at(-1), "page_asks false", "never left open");
  });

  it("says so once, and where a recording is", async () => {
    const answers = [{ recording: true }, null];
    const call = (async (command: string) => {
      assert.equal(command, "page_was_lost");
      return answers.shift();
    }) as never;
    await tellAboutLostPage(call);
    assert.deepEqual(waiting(), ["pageLoadedRecording"]);
    useBubbleMessages.setState({ waiting: [] });
    await tellAboutLostPage(call);
    assert.deepEqual(waiting(), []);
  });

  it("tells of a call and of files that nobody goes on with", async () => {
    const said = (call: boolean, recording: boolean, files: boolean) =>
      lostPageMessages({ call, recording, files });
    assert.deepEqual(said(false, false, false), ["pageLoaded"]);
    assert.deepEqual(said(false, true, false), ["pageLoadedRecording"]);
    // That the library has it is part of the first message.
    assert.deepEqual(said(true, true, false), ["pageLoadedCall"]);
    assert.deepEqual(said(false, false, true), ["pageLoadedFiles"]);
    await tellAboutLostPage((async () => ({
      recording: false,
      call: true,
      files: true,
    })) as never);
    assert.deepEqual(waiting(), ["pageLoadedCall", "pageLoadedFiles"]);
  });

  it("reads the library again for what ends without its page", async () => {
    const changes = () => useNotesChanged.getState().version;
    const answers = (lost: unknown) => (async () => lost) as never;
    let end = () => {};
    const listen = async (event: string, changed: () => void) => {
      assert.equal(event, "library-changed");
      end = changed;
    };
    let before = changes();
    await followWhatEnds(listen, answers(null));
    assert.equal(changes(), before, "no page was lost");
    end();
    assert.equal(changes(), before + 1);
    // Something can have ended before anybody listened.
    before = changes();
    await followWhatEnds(listen, answers({ recording: true }));
    assert.equal(changes(), before + 1);
    assert.deepEqual(waiting(), ["pageLoadedRecording"]);
  });

  it("says nothing when the native side does not know", async () => {
    await tellAboutLostPage((async () => {
      throw new Error("unknown command");
    }) as never);
    assert.deepEqual(waiting(), []);
  });
});
