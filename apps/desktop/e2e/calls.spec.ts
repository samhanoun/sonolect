import { expect, test, type Page } from "@playwright/test";
import {
  aConversation,
  calendarOf,
  callState,
  heardInCall,
  speaking,
  statesOfCalls,
  workFile,
} from "./support/calls";
import { faintThings } from "./support/contrast";
import {
  CALL_ID,
  emitNativeEvent,
  installMockTauri,
  nativeCalls,
  pressShortcut,
  releaseNative,
  type MockCapture,
} from "./support/mockTauri";

const savedCall: MockCapture = {
  id: "1700000000000-7",
  createdAtMs: Date.UTC(2026, 10, 19, 9, 30),
  durationMs: 65_000,
  transcript: "Hello Ada.\nHello!\nShall we?",
  error: null,
  language: "en",
  kind: "call",
  ownNotes: "Send the plan to Grace.",
  segments: [
    {
      startMs: 0,
      endMs: 900,
      text: "Hello Ada.",
      speaker: "Others",
      track: "others",
    },
    {
      startMs: 1_000,
      endMs: 1_900,
      text: "Hello!",
      speaker: "You",
      track: "you",
    },
    {
      startMs: 2_000,
      endMs: 2_900,
      text: "Shall we?",
      speaker: "Others",
      track: "others",
    },
  ],
};

const BUBBLE_ACTION = "sonolect://bubble/action";

type Options = NonNullable<Parameters<typeof installMockTauri>[2]> & {
  captures?: MockCapture[];
  /** What the user chose before, by the name of the setting. */
  dictation?: object;
  settings?: Record<string, string>;
  platform?: "Win32" | "MacIntel" | "Linux x86_64";
};

/** The page for calls, by somebody who read about the agreement. */
async function openCalls(page: Page, options: Options = {}) {
  const {
    captures,
    dictation,
    settings,
    platform = "Win32",
    ...rest
  } = options;
  await installMockTauri(page, captures ?? [], { systemAudio: true, ...rest });
  await page.addInitScript(
    ({ saved, platform }) => {
      Object.defineProperty(navigator, "platform", { get: () => platform });
      for (const [name, value] of Object.entries(saved))
        window.localStorage.setItem(`sonolect.${name}`, value);
    },
    {
      saved: {
        "dictation.v1": JSON.stringify({
          callAgreementRead: true,
          ...dictation,
        }),
        ...settings,
      },
      platform,
    },
  );
  await page.goto("/");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: /^(Calls|Appels)/ })
    .click();
}

const start = (page: Page) =>
  page.getByRole("button", { name: "Start recording", exact: true });
const stop = (page: Page) =>
  page.getByRole("button", { name: "Stop recording", exact: true }).first();
const said = (page: Page) =>
  page.getByRole("region", { name: /^What (is|was) said$/ });

const notes = (page: Page) => page.getByRole("textbox", { name: "My notes" });
const saved = (page: Page) =>
  page.getByRole("heading", { name: "The call is saved" });
const goTo = (page: Page, name: string | RegExp) =>
  page.getByRole("navigation").getByRole("button", { name }).first().click();
/** Speech goes to an online service, and "Local only" is off. */
const ONLINE = {
  privacyLevel: "cloud",
  "providers.v1": JSON.stringify({
    stt: { provider: "groq", model: "whisper-large-v3-turbo" },
  }),
};

/** Starts a call, and waits until it is recorded. */
async function begin(page: Page) {
  await start(page).click();
  await expect(stop(page)).toBeVisible();
  await callState(page);
}

test.describe("Calls", () => {
  test("asks about the agreement of the others once", async ({ page }) => {
    await openCalls(page, { dictation: { callAgreementRead: false } });
    await start(page).click();
    const question = page.getByRole("region", { name: "Do the others know?" });
    await expect(question).toBeVisible();
    const yes = question.getByRole("button", { name: "They know, start" });
    await expect(yes).toBeFocused();
    expect(await nativeCalls(page, "call_begin")).toHaveLength(0);
    // Esc records nothing.
    await page.keyboard.press("Escape");
    await expect(question).toBeHidden();
    await expect(start(page)).toBeEnabled();

    await start(page).click();
    await yes.click();
    await expect(stop(page)).toBeVisible();
    await callState(page);
    await stop(page).click();
    await page.getByRole("button", { name: "New call" }).click();
    await start(page).click();
    await expect(stop(page)).toBeVisible();
    await expect(question).toBeHidden();
  });

  test("records both sides and puts them in order", async ({ page }) => {
    await openCalls(page);
    await begin(page);
    expect((await nativeCalls(page, "call_begin"))[0]?.args).toMatchObject({
      you: "You",
      others: "Others",
      longestMinutes: 120,
    });
    await aConversation(page);
    const turns = said(page).getByRole("listitem");
    await expect(turns).toHaveText([
      /^0:01.*Others.*Good morning\. Can you hear me\?/,
      /^0:04.*You.*Yes, loud and clear\./,
      /^0:06.*Others.*Then let us begin with the plan\. The first step is$/,
    ]);
    await expect(page.getByRole("timer")).toHaveText("0:19");
    for (const name of ["You", "Others"])
      await expect(
        page.getByRole("meter", { name: `How loud: ${name}` }),
      ).toHaveAttribute("aria-valuenow", /^\d+$/);
    // The page sends the microphone, and only that.
    await expect
      .poll(async () => (await nativeCalls(page, "call_append")).length)
      .toBeGreaterThan(0);
    expect((await nativeCalls(page, "call_append"))[0]?.args).toMatchObject({
      capture: CALL_ID,
    });

    // The finished sentence takes the place of the one that was spoken.
    await heardInCall(page, "others", 19_000, "The first step is a list.");
    await expect(turns).toHaveCount(3);
    await expect(turns.last()).toHaveText(/plan\. The first step is a list\.$/);
  });

  test("keeps notes with the call and saves it at the end", async ({
    page,
  }) => {
    await openCalls(page, { hold: ["call_finish"], speakerModel: false });
    await begin(page);
    await aConversation(page);
    const notes = page.getByRole("textbox", { name: "My notes" });
    await notes.fill("Ask Grace for the list.");
    await stop(page).click();
    await expect(page.getByText("Writing down the last words…")).toBeVisible();
    // Notes can be finished while the last words are written down.
    await expect(notes).toHaveValue("Ask Grace for the list.");
    await releaseNative(page, "call_finish");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "The call is saved",
    );
    expect((await nativeCalls(page, "call_notes")).at(-1)?.args).toEqual({
      id: CALL_ID,
      notes: "Ask Grace for the list.",
    });
    // The model for the voices is offered, with what it costs.
    await expect(
      page.getByText(/tell the voices of the others apart. It needs a model/),
    ).toBeVisible();
    expect(await nativeCalls(page, "download_speaker_model")).toHaveLength(0);

    await page.getByRole("button", { name: "Open the Library" }).click();
    await page
      .getByRole("button", { name: /^Calls/ })
      .last()
      .click();
    const card = page.locator("article", { hasText: "Good morning" });
    await expect(card).toContainText("Ask Grace for the list.");
  });

  test("tells the others apart by itself when it can", async ({ page }) => {
    await openCalls(page, {
      speakerTurns: {
        [CALL_ID]: [
          { startMs: 0, endMs: 3_000, speaker: 1 },
          { startMs: 6_000, endMs: 9_000, speaker: 2 },
        ],
      },
    });
    await begin(page);
    await heardInCall(page, "others", 1_000, "Good morning.");
    await heardInCall(page, "you", 4_000, "Good morning to both of you.");
    await heardInCall(page, "others", 6_500, "And from me.");
    await stop(page).click();
    await expect(page.getByText(/^2 voices were heard/)).toBeVisible();
    await expect(said(page).getByRole("listitem")).toHaveText([
      /Speaker 1.*Good morning\./,
      /You.*Good morning to both of you\./,
      /Speaker 2.*And from me\./,
    ]);
  });

  test("a side that is silent is named, with what to do", async ({ page }) => {
    await openCalls(page);
    await begin(page);
    const notices = page.locator(".studio-call-notices");
    await callState(page, {
      elapsedMs: 12_000,
      you: { heard: false, deadMs: 12_000 },
    });
    await expect(notices).toContainText(
      "Nothing has come from your microphone yet. Is it muted?",
    );
    await expect(
      notices.getByRole("button", { name: "Choose a microphone" }),
    ).toBeVisible();
    await callState(page, {
      elapsedMs: 25_000,
      others: { heard: false, deadMs: 25_000 },
    });
    await expect(notices).toContainText("No sound has played on this computer");
    await expect(notices).not.toContainText("microphone yet");
    await callState(page, {
      elapsedMs: 26_000,
      othersProblem: "There is no playback device to record.",
    });
    await expect(notices).toContainText(
      "The others are not recorded right now.",
    );
    // The call goes on.
    await expect(stop(page)).toBeVisible();
    await callState(page, { elapsedMs: 27_000 });
    await expect(notices).toHaveText("");
  });

  test("goes on without a microphone, and says so", async ({ page }) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () =>
        Promise.reject(new DOMException("None", "NotFoundError"));
    });
    await openCalls(page);
    await begin(page);
    await expect(page.getByText(/^No microphone is connected\./)).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await heardInCall(page, "others", 1_000, "Is somebody there?");
    await expect(said(page)).toContainText("Is somebody there?");
    // Only said while it is true.
    const others = page.getByText("The others are recorded.");
    await expect(others).toBeVisible();
    await callState(page, { othersProblem: "There is no playback device." });
    await expect(others).toBeHidden();
  });

  test("asks whether a silent call is over, and ends it at the limit", async ({
    page,
  }) => {
    await openCalls(page);
    await begin(page);
    const quiet = { quietMs: 61_000 };
    await callState(page, { elapsedMs: 90_000, you: quiet, others: quiet });
    const question = page.getByText(/Is the call over\?/);
    await expect(question).toBeVisible();
    await page.getByRole("button", { name: "Keep recording" }).click();
    await expect(question).toBeHidden();
    await callState(page, { elapsedMs: 91_000, you: quiet, others: quiet });
    await expect(question).toBeHidden();

    await callState(page, { elapsedMs: 116 * 60_000 });
    await expect(
      page.getByText(/^The recording ends in 4 minutes/),
    ).toBeVisible();
    await callState(page, { elapsedMs: 120 * 60_000, full: true });
    await expect(
      page.getByText("The recording reached the limit you set."),
    ).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "The call is saved",
    );
  });

  test("throws a call away only after a question", async ({ page }) => {
    await openCalls(page);
    await begin(page);
    await page.getByRole("button", { name: "Throw away" }).click();
    const question = page.getByRole("alertdialog");
    await expect(
      question.getByRole("button", { name: "Keep it" }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(question).toBeHidden();
    expect(await nativeCalls(page, "call_cancel")).toHaveLength(0);
    await page.getByRole("button", { name: "Throw away" }).click();
    await question.getByRole("button", { name: "Throw away" }).click();
    await expect(start(page)).toBeEnabled();
    expect((await nativeCalls(page, "call_cancel"))[0]?.args).toEqual({
      id: CALL_ID,
    });
    await expect(page.getByText("Your last calls")).toBeHidden();
  });

  test("a call goes on behind another page", async ({ page }) => {
    await openCalls(page);
    await begin(page);
    await heardInCall(page, "others", 1_000, "Are you still there?");
    const calls = page
      .getByRole("navigation")
      .getByRole("button", { name: /^Calls/ });
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Library" })
      .first()
      .click();
    await heardInCall(page, "you", 4_000, "Yes, I am.");
    await calls.click();
    await expect(said(page).getByRole("listitem")).toHaveCount(2);
  });

  test("a dictation meanwhile is a recording of its own", async ({ page }) => {
    await openCalls(page);
    await begin(page);
    const sent = async (command: string) =>
      (await nativeCalls(page, command)).length;
    await pressShortcut(page, "toggle", "Pressed", false);
    await expect.poll(() => sent("capture_append")).toBeGreaterThan(0);
    // Both go on. What is dictated is not said to the others.
    const before = await sent("call_append");
    await expect.poll(() => sent("call_append")).toBeGreaterThan(before);
    const aside = page.getByText("You are speaking to Sonolect.");
    await expect(aside).toBeVisible();
    await pressShortcut(page, "toggle", "Pressed", false);
    await expect.poll(() => sent("capture_finish")).toBe(1);
    await expect(aside).toHaveCount(0);
    await expect(stop(page)).toBeVisible();
    // Its words are no words of the call.
    await expect(said(page)).toHaveCount(0);
    expect(await sent("call_finish")).toBe(0);
  });

  test("a dictation that was cancelled comes back during a call", async ({
    page,
  }) => {
    await openCalls(page);
    await begin(page);
    const sent = async (command: string) =>
      (await nativeCalls(page, command)).length;
    const bubble = async () =>
      (await nativeCalls(page, "plugin:event|emit_to"))
        .map(({ args }) => args as { payload?: { phase?: string } })
        .flatMap(({ payload }) => payload?.phase ?? [])
        .at(-1);
    await expect.poll(bubble).toBe("call");
    await pressShortcut(page, "toggle", "Pressed", false);
    await expect.poll(() => sent("capture_append")).toBeGreaterThan(2);
    await expect.poll(bubble).toBe("listening");
    // The bubble stops the dictation, and not the call.
    await emitNativeEvent(page, BUBBLE_ACTION, "cancel");
    await expect.poll(bubble).toBe("cancelled");
    await expect
      .poll(async () => (await nativeCalls(page, "capture_cancel"))[0]?.args)
      .toMatchObject({ undo: true });
    await emitNativeEvent(page, BUBBLE_ACTION, "undo-cancel");
    await expect.poll(() => sent("capture_cancel_undo")).toBe(1);
    await expect.poll(() => sent("insert_text_into_active_app")).toBe(1);
    await expect(stop(page)).toBeVisible();
    await expect.poll(bubble, { timeout: 15_000 }).toBe("call");
    expect(await sent("call_finish")).toBe(0);
    expect(await sent("call_cancel")).toBe(0);
  });

  test("a file is written down beside a call", async ({ page }) => {
    await openCalls(page, { hold: ["audio_file_transcribe"] });
    await begin(page);
    await emitNativeEvent(page, "audio-files-dropped", {
      files: [{ id: "file-1", name: "lecture.mp3", sizeBytes: 5_000_000 }],
      others: 0,
    });
    await expect
      .poll(
        async () => (await nativeCalls(page, "audio_file_transcribe")).length,
      )
      .toBe(1);
    const toCalls = page
      .getByRole("navigation")
      .getByRole("button", { name: /^Calls/ });
    await toCalls.click();
    await heardInCall(page, "others", 1_000, "Go on.");
    await releaseNative(page, "audio_file_transcribe");
    // What the file says is no part of the call, and does not end it.
    await expect(said(page).getByRole("listitem")).toHaveCount(1);
    await stop(page).click();
    await expect(
      page.getByRole("heading", { name: "The call is saved" }),
    ).toBeVisible();
    expect(await nativeCalls(page, "audio_file_cancel")).toEqual([]);
    expect(await nativeCalls(page, "call_cancel")).toEqual([]);
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Library" })
      .first()
      .click();
    await expect(page.locator(".studio-transcript-preview")).toHaveCount(2);
  });

  test("an update waits for the end of a call", async ({ page }) => {
    await openCalls(page, {
      update: { state: "ready", version: "0.2.0", notes: "" },
    });
    await begin(page);
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Settings", exact: true })
      .click();
    await page
      .getByRole("navigation", { name: "Parts of the settings" })
      .getByRole("button", { name: "Sonolect" })
      .click();
    await page.getByRole("button", { name: "Look for updates now" }).click();
    const restart = page.getByRole("button", { name: "Restart and update" });
    await expect(restart).toBeDisabled();
    await page
      .getByRole("navigation")
      .getByRole("button", { name: /^Calls/ })
      .click();
    await stop(page).click();
    await expect(
      page.getByRole("heading", { name: "The call is saved" }),
    ).toBeVisible();
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Settings", exact: true })
      .click();
    await expect(restart).toBeEnabled();
  });

  test("the reminder is off, and nothing starts by itself", async ({
    page,
  }) => {
    await openCalls(page);
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Settings", exact: true })
      .click();
    const card = page.getByRole("region", { name: "Calls", exact: true });
    const reminder = card.getByRole("checkbox", {
      name: /^Ask to record when a call begins/,
    });
    await expect(reminder).not.toBeChecked();
    expect((await nativeCalls(page, "watch_for_calls")).at(-1)).toMatchObject({
      args: { on: false },
    });
    await reminder.check({ force: true });
    await expect
      .poll(async () => (await nativeCalls(page, "watch_for_calls")).at(-1))
      .toMatchObject({ args: { on: true } });
    await emitNativeEvent(page, "call-noticed", "Meetings");
    await expect
      .poll(async () =>
        (await nativeCalls(page, "plugin:event|emit_to"))
          .map(({ args }) => args as { payload?: { phase?: string } })
          .some(({ payload }) => payload?.phase === "callNoticed"),
      )
      .toBe(true);
    expect(await nativeCalls(page, "call_begin")).toHaveLength(0);
    await card.getByLabel("End a call after").selectOption("240");
    expect(
      await page.evaluate(() => localStorage.getItem("sonolect.dictation.v1")),
    ).toContain('"longestCall":240');
  });

  test("the library has its own filter for calls, with their notes", async ({
    page,
  }) => {
    await openCalls(page, {
      captures: [
        savedCall,
        {
          id: "1700000000000-8",
          createdAtMs: Date.UTC(2026, 10, 18, 9, 30),
          durationMs: 1000,
          transcript: "Buy some milk.",
          error: null,
          language: "en",
          kind: "recording",
        },
      ],
    });
    await expect(page.getByText("Your last calls")).toBeVisible();
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Library" })
      .first()
      .click();
    await page
      .getByRole("button", { name: /^Calls/ })
      .last()
      .click();
    const cards = page.locator("article");
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText("Send the plan to Grace.");
    await cards.getByRole("button", { name: "Edit the notes" }).click();
    const notes = cards.getByRole("textbox", { name: "My notes" });
    await expect(notes).toBeFocused();
    await notes.fill("Sent.");
    await cards.getByRole("button", { name: "Save the notes" }).click();
    await expect(cards).toContainText("Sent.");
    expect(
      (await nativeCalls(page, "update_capture_details"))[0]?.args,
    ).toMatchObject({ id: savedCall.id, ownNotes: "Sent." });
  });

  test("the palette starts a call", async ({ page }) => {
    await openCalls(page);
    await page.keyboard.press("Control+k");
    await page.getByLabel("Find a page").fill("record a call");
    await page.keyboard.press("Enter");
    await expect(stop(page)).toBeVisible();
  });

  test("a double click on the end waits for the last words", async ({
    page,
  }) => {
    await openCalls(page, { hold: ["call_finish"] });
    await begin(page);
    await stop(page).dblclick();
    const doNotWait = page.getByRole("button", { name: "Do not wait" });
    await expect(doNotWait).toBeVisible();
    await expect(doNotWait).toBeEnabled();
    expect(await nativeCalls(page, "capture_cancel")).toHaveLength(0);
    await doNotWait.click();
    await expect(saved(page)).toBeVisible();
    expect((await nativeCalls(page, "capture_cancel"))[0]?.args).toMatchObject({
      id: CALL_ID,
    });
    // The text is missing: that does not mean that nobody spoke.
    await expect(page.getByText(/Nobody was heard/)).toBeHidden();
    await expect(
      page.getByText(
        /is not there yet\. .*open the Library and choose “Transcribe again”/,
      ),
    ).toBeVisible();
  });

  test("notes written in the Library are not lost on the page of the call", async ({
    page,
  }) => {
    await openCalls(page);
    await begin(page);
    await heardInCall(page, "others", 1_000, "Good morning.");
    await notes(page).fill("Ask Grace.");
    await stop(page).click();
    await expect(saved(page)).toBeVisible();

    await goTo(page, "Library");
    const card = page.locator("article", { hasText: "Good morning" });
    await card.getByRole("button", { name: "Edit the notes" }).click();
    await card.getByRole("textbox").last().fill("Ask Grace. She said yes.");
    await card.getByRole("button", { name: "Save the notes" }).click();
    await expect(card).toContainText("She said yes.");

    await goTo(page, /^Calls/);
    await expect(notes(page)).toHaveValue("Ask Grace. She said yes.");
    await notes(page).press("Control+End");
    await notes(page).pressSequentially(" Thank her.");
    await goTo(page, "Library");
    await expect(card).toContainText("Ask Grace. She said yes. Thank her.");
  });

  test("a call that is deleted in the Library is not said to be saved", async ({
    page,
  }) => {
    await openCalls(page);
    await begin(page);
    await heardInCall(page, "others", 1_000, "Good morning.");
    await stop(page).click();
    await expect(saved(page)).toBeVisible();
    await goTo(page, "Library");
    await page
      .locator("article", { hasText: "Good morning" })
      .getByRole("button", { name: "Delete" })
      .click();
    await goTo(page, /^Calls/);
    await expect(start(page)).toBeEnabled();
    await expect(saved(page)).toBeHidden();
    // It can be brought back, and is on the page again.
    await goTo(page, "Library");
    await page.getByRole("button", { name: "Undo" }).click();
    await goTo(page, /^Calls/);
    await expect(saved(page)).toBeVisible();
    await expect(said(page)).toContainText("Good morning.");
  });

  test("names the online service before a call and while it goes on", async ({
    page,
  }) => {
    await openCalls(page, {
      dictation: { callAgreementRead: false },
      settings: ONLINE,
      speechServices: { keys: ["groq"] },
    });
    const goes = page.getByText("Both sides are sent to Groq");
    await expect(goes).toHaveCount(1);
    await start(page).click();
    // The others agree to that as well.
    await expect(
      page.getByRole("region", { name: "Do the others know?" }),
    ).toContainText("Both sides are sent to Groq to be written down.");
    await page.getByRole("button", { name: "They know, start" }).click();
    await expect(stop(page)).toBeVisible();
    await expect(goes).toBeVisible();
    expect((await nativeCalls(page, "call_begin"))[0]?.args).toMatchObject({
      provider: "groq",
    });
    await callState(page);
    await stop(page).click();
    await expect(saved(page)).toBeVisible();
    await expect(goes).toBeHidden();
  });

  test("a new limit holds for the call that goes on", async ({ page }) => {
    await openCalls(page);
    await begin(page);
    await callState(page, { elapsedMs: 116 * 60_000 });
    const ends = page.getByText(/^The recording ends in 4 minutes/);
    await expect(ends).toBeVisible();
    await page.getByRole("button", { name: "Settings for calls" }).click();
    await page.getByLabel("End a call after").selectOption("240");
    await goTo(page, /^Calls/);
    await expect(stop(page)).toBeVisible();
    await expect(ends).toBeHidden();
    expect((await nativeCalls(page, "call_may_last"))[0]?.args).toEqual({
      id: CALL_ID,
      longestMinutes: 240,
    });
  });

  test("the keyboard goes from step to step", async ({ page }) => {
    await openCalls(page, {
      dictation: { callAgreementRead: false },
      hold: ["call_finish"],
    });
    await start(page).focus();
    await page.keyboard.press("Enter");
    const yes = page.getByRole("button", { name: "They know, start" });
    await expect(yes).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(start(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await yes.press("Enter");
    await expect(stop(page)).toBeFocused();
    await callState(page);
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("button", { name: "Do not wait" }),
    ).toBeFocused();
    await releaseNative(page, "call_finish");
    await expect(saved(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "New call" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(start(page)).toBeFocused();

    // Who writes notes goes on writing.
    await page.keyboard.press("Enter");
    await expect(stop(page)).toBeFocused();
    await notes(page).focus();
    await callState(page, { elapsedMs: 7_200_000, full: true });
    await expect(page.getByText("Writing down the last words…")).toBeVisible();
    await expect(notes(page)).toBeFocused();
    await releaseNative(page, "call_finish");
    await expect(saved(page)).toBeVisible();
    await expect(notes(page)).toBeFocused();
  });

  test("a call that begins elsewhere takes no focus", async ({ page }) => {
    await openCalls(page);
    await page.getByRole("heading", { level: 1 }).click();
    await page.keyboard.press("Control+k");
    await page.getByLabel("Find a page").fill("record a call");
    await page.keyboard.press("Enter");
    await expect(stop(page)).toBeVisible();
    await expect(stop(page)).not.toBeFocused();
  });

  test("the question about the others comes to the front", async ({ page }) => {
    await openCalls(page, { dictation: { callAgreementRead: false } });
    await start(page).click();
    await goTo(page, "Library");
    const question = page.getByRole("region", { name: "Do the others know?" });
    await expect(question).toBeHidden();
    // The menu of the tray can say nothing by itself.
    await emitNativeEvent(page, "sonolect://tray/action", "call");
    await expect(question).toBeVisible();
  });

  for (const online of [false, true])
    test(`a summary by a model ${online ? "elsewhere" : "here"} has the notes only as said`, async ({
      page,
    }) => {
      await openCalls(page, {
        dictation: { textModel: "llama3.2" },
        settings: { privacyLevel: "cloud" },
        textModels: [{ id: "llama3.2", online }],
        textAnswer:
          "# Summary\nThe harbour plan was discussed and the second drawing was chosen.",
      });
      await begin(page);
      await heardInCall(
        page,
        "others",
        1_000,
        "We talked about the harbour plan. We take the second drawing. Ada sends the files on Monday. It was a long talk.",
      );
      await notes(page).fill("Do not trust the price.");
      await stop(page).click();
      const include = page.getByRole("checkbox", { name: /^Include my notes/ });
      await expect(include).toBeChecked({ checked: !online });
      if (online)
        await expect(
          page.getByText(/^The text model you chose is not on this computer/),
        ).toBeVisible();
      const asked = async () =>
        JSON.stringify(
          (await nativeCalls(page, "text_engine_run")).at(-1)?.args ?? "",
        );
      await page.getByRole("button", { name: "Sum up" }).click();
      await expect(
        page.getByText(/the second drawing was chosen/),
      ).toBeVisible();
      expect(await asked()).toContain("We take the second drawing.");
      expect((await asked()).includes("Do not trust the price.")).toBe(!online);

      await include.setChecked(online, { force: true });
      await page.getByRole("button", { name: "Sum up again" }).click();
      await expect
        .poll(async () => (await asked()).includes("Do not trust the price."))
        .toBe(online);
    });

  test("a call whose names were cleared is still summed up", async ({
    page,
  }) => {
    await openCalls(page, {
      dictation: { textModel: "llama3.2" },
      textModels: [{ id: "llama3.2" }],
      textAnswer: "# Summary\nThe second drawing was chosen.",
    });
    await begin(page);
    await heardInCall(
      page,
      "others",
      1_000,
      "We talked about the harbour plan. We take the second drawing. Ada sends the files on Monday. It was a long talk.",
    );
    await stop(page).click();
    await page.getByRole("button", { name: "Open editor" }).click();
    await page.getByRole("button", { name: "Segments", exact: true }).click();
    const name = page.getByLabel(/^Speaker of segment 1/);
    await expect(name).toHaveValue("Others");
    await name.fill("");
    await name.press("Enter");
    await page.getByRole("button", { name: "Save to library" }).click();
    await goTo(page, /^Calls/);
    // The page still says which side it was, and so does the summary.
    await expect(said(page)).toContainText("Others");
    await page.getByRole("button", { name: "Sum up" }).click();
    await expect(
      page.getByText("The second drawing was chosen."),
    ).toBeVisible();
    const asked = await nativeCalls(page, "text_engine_run");
    expect(JSON.stringify(asked)).toContain(
      "Others: We talked about the harbour",
    );
  });

  test("the keyboard stays with the download of the voices", async ({
    page,
  }) => {
    await openCalls(page, {
      speakerModel: false,
      hold: ["download_speaker_model"],
      speakerTurns: {
        [CALL_ID]: [
          { startMs: 0, endMs: 3_000, speaker: 1 },
          { startMs: 6_000, endMs: 9_000, speaker: 2 },
        ],
      },
    });
    await begin(page);
    await aConversation(page);
    await stop(page).click();
    const button = (name: string) =>
      page.locator(".studio-call-voices").getByRole("button", { name });
    // Each press takes the button away that was pressed.
    await button("Download").press("Enter");
    await expect(button("Pause")).toBeFocused();
    // Before anything has come, there is nothing to go on with.
    await expect(page.locator(".studio-call-voices")).toContainText("50%");
    await button("Pause").press("Enter");
    await expect(button("Continue")).toBeFocused();
    await button("Continue").press("Enter");
    await expect(button("Pause")).toBeFocused();
    await button("Cancel").press("Enter");
    await expect(button("Download")).toBeFocused();
    await button("Download").press("Enter");
    await expect(button("Pause")).toBeFocused();
    // The rest comes by itself.
    await releaseNative(page, "download_speaker_model");
    await expect(page.getByText(/^2 voices were heard/)).toBeFocused();
  });

  test("the names of the voices go into the note that is open", async ({
    page,
  }) => {
    await openCalls(page, {
      hold: ["detect_speakers"],
      speakerTurns: {
        [CALL_ID]: [
          { startMs: 0, endMs: 3_000, speaker: 1 },
          { startMs: 6_000, endMs: 9_000, speaker: 2 },
        ],
      },
    });
    await begin(page);
    await heardInCall(page, "others", 1_000, "Good morning.");
    await heardInCall(page, "others", 6_500, "And from me.");
    await stop(page).click();
    await page.getByRole("button", { name: "Open editor" }).click();
    await expect(page.getByLabel("Transcript editor")).toHaveValue(
      /Good morning/,
    );
    await releaseNative(page, "detect_speakers");
    await goTo(page, /^Calls/);
    const open = page.getByText(/in the note that is open in the editor/);
    await expect(open).toBeVisible();
    await expect(said(page)).not.toContainText("Speaker 1");
    await goTo(page, "Transcribe");
    await page.getByRole("button", { name: "Save to library" }).click();
    await goTo(page, /^Calls/);
    await expect(said(page)).toContainText("Speaker 1");
    await expect(said(page)).toContainText("Speaker 2");
    await expect(open).toBeHidden();
    await expect(page.getByText(/^2 voices were heard/)).toBeVisible();
  });

  for (const [platform, sentence] of [
    ["Win32", /cannot be recorded right now/],
    ["MacIntel", /BlackHole/],
    ["Linux x86_64", /pactl and parec/],
  ] as const)
    test(`says what is missing on ${platform}`, async ({ page }) => {
      await openCalls(page, { platform, systemAudio: false });
      await expect(page.getByText(sentence)).toBeVisible();
      await expect(start(page)).toBeEnabled();
    });
});

const eventOf = (page: Page) =>
  page.getByRole("group", { name: "From your calendar" });

test.describe("The calendar", () => {
  test("a call has the title of its event, in the library too", async ({
    page,
  }) => {
    await openCalls(page, {
      calendar: { used: workFile, text: calendarOf("Plan of the week") },
      hold: ["calendar_read"],
      settings: { privacyLevel: "local" },
      dictation: { textModel: "llama3.2" },
      textModels: [{ id: "llama3.2" }],
      textAnswer: "# Summary\nEverybody knows what to do.",
    });
    // The recording is on before the calendar was read.
    await begin(page);
    await expect(eventOf(page)).toBeHidden();
    await releaseNative(page, "calendar_read");
    await expect(eventOf(page)).toContainText(
      /From your calendar: Plan of the week, \d.* to \d/,
    );
    await heardInCall(
      page,
      "others",
      1_000,
      "We begin with the harbour. Then we look at the drawings. Everybody gets one task until Friday. It was a long talk.",
    );
    await stop(page).click();
    await expect(
      page.getByRole("heading", { name: "Plan of the week" }),
    ).toBeVisible();
    // The summary is told what it was about, but not who was invited.
    await page.getByRole("button", { name: "Sum up" }).click();
    await expect(page.getByText("Everybody knows what to do.")).toBeVisible();
    const asked = JSON.stringify(await nativeCalls(page, "text_engine_run"));
    expect(asked).toContain("Plan of the week");
    expect(asked).not.toContain("Hopper");
    const kept = await nativeCalls(page, "call_event");
    expect(kept).toHaveLength(1);
    expect(kept[0]!.args).toMatchObject({
      id: CALL_ID,
      event: {
        title: "Plan of the week",
        people: ["Ada Lovelace", "Grace Hopper"],
      },
    });
    await page.getByRole("button", { name: "Open the Library" }).click();
    const card = page.locator("article").first();
    await expect(card).toContainText("Plan of the week");
    await expect(card).not.toContainText("Hopper");
  });

  test("another event can be taken, or none", async ({ page }) => {
    await openCalls(page, {
      calendar: { used: workFile, text: calendarOf("Plan", "Lunch") },
    });
    await begin(page);
    const choice = page.getByLabel("From your calendar", { exact: true });
    await expect(choice.getByRole("combobox")).toHaveValue("0");
    await choice.getByRole("combobox").selectOption({ label: "No event" });
    await stop(page).click();
    await expect(saved(page)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Plan" })).toBeHidden();
    // It can still be given one.
    await choice.getByRole("combobox").selectOption("1");
    await expect(page.getByRole("heading", { name: "Lunch" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Lunch" })).toHaveCount(1);
  });

  test("an event is taken away and used again", async ({ page }) => {
    await openCalls(page, {
      calendar: { used: workFile, text: calendarOf("Plan") },
    });
    await begin(page);
    await eventOf(page).getByRole("button", { name: "Do not use it" }).click();
    await expect(eventOf(page)).toContainText("In your calendar at this time");
    await eventOf(page).getByRole("button", { name: "Use it" }).click();
    await expect(eventOf(page)).toContainText("From your calendar: Plan");
    await expect
      .poll(async () =>
        (await nativeCalls(page, "call_event")).map(
          ({ args }) =>
            (args as { event: { title: string } | null }).event?.title,
        ),
      )
      .toEqual(["Plan", undefined, "Plan"]);
  });

  test("nothing is shown when no event fits", async ({ page }) => {
    await openCalls(page, { calendar: { used: workFile } });
    await begin(page);
    await heardInCall(page, "others", 1_000, "Good morning.");
    await expect(said(page)).toContainText("Good morning.");
    await expect(eventOf(page)).toBeHidden();
    expect(await nativeCalls(page, "call_event")).toHaveLength(0);
  });

  test("a calendar that is gone is one quiet line, with a way to it", async ({
    page,
  }) => {
    await openCalls(page, {
      calendar: {
        used: { ...workFile, found: false },
        fails: "The calendar file is no longer there. Choose it again.",
      },
    });
    await begin(page);
    await expect(eventOf(page)).toContainText("is no longer there");
    await expect(page.getByRole("alert")).toHaveCount(0);
    await stop(page).click();
    await expect(saved(page)).toBeVisible();
    await eventOf(page).getByRole("button", { name: "Settings" }).click();
    const part = page.getByRole("group", { name: "Your calendar" });
    await expect(part).toBeInViewport();
    await expect(part).toContainText("This file is no longer there.");
  });

  test("a calendar made to take forever holds nothing up", async ({ page }) => {
    await page.clock.install();
    // Each of them is counted from the year 1000.
    const endless = Array.from({ length: 2_000 }, (_, index) => [
      "BEGIN:VEVENT",
      "DTSTART:10000101T090000Z",
      "DTEND:10000101T100000Z",
      "RRULE:FREQ=MONTHLY;COUNT=99999;BYDAY=MO,TU,WE,TH,FR",
      `SUMMARY:Event ${index}`,
      "END:VEVENT",
    ]);
    await openCalls(page, {
      calendar: {
        used: workFile,
        text: ["BEGIN:VCALENDAR", ...endless.flat(), "END:VCALENDAR"].join(
          "\r\n",
        ),
      },
      hold: ["calendar_read"],
    });
    await begin(page);
    const reader = page.waitForEvent("worker");
    await releaseNative(page, "calendar_read");
    const ended = (await reader).waitForEvent("close");
    // The page still listens to the user.
    await stop(page).click({ timeout: 3_000 });
    await expect(saved(page)).toBeVisible({ timeout: 3_000 });
    await expect(eventOf(page)).toBeHidden();
    await page.clock.fastForward(10_000);
    await expect(eventOf(page)).toContainText(
      "The calendar could not be read.",
    );
    await ended;
  });

  test("the invited people are suggested for the voices, nothing more", async ({
    page,
  }) => {
    await openCalls(page, {
      calendar: { used: workFile, text: calendarOf("Plan") },
      speakerTurns: {
        [CALL_ID]: [
          { startMs: 0, endMs: 3_000, speaker: 1 },
          { startMs: 6_000, endMs: 9_000, speaker: 2 },
        ],
      },
    });
    await begin(page);
    await heardInCall(page, "others", 1_000, "Good morning.");
    await heardInCall(page, "you", 3_500, "Hello.");
    await heardInCall(page, "others", 6_500, "And from me.");
    await stop(page).click();
    const names = page.getByRole("group", { name: "Who is who?" });
    await expect(names.getByRole("combobox")).toHaveCount(2);
    // No voice has a name before the user gives it one.
    await expect(said(page)).toContainText("Speaker 1");
    await expect(said(page)).not.toContainText("Lovelace");
    const second = names.getByRole("combobox", { name: /Speaker 2/ });
    const list = (await second.getAttribute("list"))!;
    expect(
      await page
        .locator(`datalist[id="${list}"] option`)
        .evaluateAll((options) =>
          options.map((option) => (option as HTMLOptionElement).value),
        ),
    ).toEqual(["Ada Lovelace", "Grace Hopper"]);
    await second.fill("");
    await second.press("Enter");
    await expect(second).toHaveValue("Speaker 2");
    await second.fill("Grace Hopper");
    await second.press("Enter");
    await expect(said(page)).toContainText("Grace Hopper");
    await expect(said(page)).toContainText("Speaker 1");
    // The editor suggests them too, after the names that are in use.
    await page.getByRole("button", { name: "Open editor" }).click();
    await expect(page.getByLabel("Transcript editor")).toHaveValue(
      /Good morning/,
    );
    await page.getByRole("button", { name: "Segments", exact: true }).click();
    const first = page.getByRole("combobox", { name: "Speaker of segment 1" });
    const offered = (await first.getAttribute("list"))!;
    await expect(
      page.locator(`datalist[id="${offered}"] option[value="Ada Lovelace"]`),
    ).toHaveCount(1);
    await expect(
      page.locator(`datalist[id="${offered}"] option[value="Grace Hopper"]`),
    ).toHaveCount(1);
  });

  test("a calendar is chosen, and removed, in the settings", async ({
    page,
  }) => {
    await openCalls(page, { settings: { privacyLevel: "local" } });
    await goTo(page, "Settings");
    const part = page.getByRole("group", { name: "Your calendar" });
    // Whoever has the address can read the calendar: it is not shown.
    const address = part.getByLabel("Or the private address");
    await expect(address).toHaveAttribute("type", "password");
    await address.fill("webcal://calendar.example.com/private-1234/basic.ics");
    await part.getByRole("button", { name: "Use this address" }).click();
    await expect(part.getByRole("status")).toContainText(
      "Local only is on. Choose a file instead",
    );
    await part.getByRole("button", { name: "Choose a calendar file" }).click();
    await expect(part.getByText("Work.ics")).toBeVisible();
    await expect(part.getByRole("status")).toBeEmpty();
    await part.getByRole("button", { name: "Use it no longer" }).click();
    await expect(part.getByText("Work.ics")).toBeHidden();
  });

  test("an address is asked, and only its host is shown", async ({ page }) => {
    await openCalls(page, { settings: ONLINE });
    await goTo(page, "Settings");
    const part = page.getByRole("group", { name: "Your calendar" });
    const address = part.getByLabel("Or the private address");
    await address.fill("https://calendar.example.com/private-1234/basic.ics");
    await address.press("Enter");
    await expect(part.getByText("calendar.example.com")).toBeVisible();
    await expect(address).toHaveValue("");
    await expect(page.locator("body")).not.toContainText("private-1234");
    expect(
      await page.evaluate(() => JSON.stringify({ ...window.localStorage })),
    ).not.toContain("private-1234");
    await expect(part).toContainText("Read online when a call begins.");
    // With "Local only", it is left alone, and the card says so.
    await page
      .getByRole("combobox", { name: "Processing mode" })
      .first()
      .selectOption("local");
    await expect(part).toContainText(
      "Local only is on, so this address is not read.",
    );
  });
});

for (const theme of ["dark", "light"])
  test(`every state of a call is easy to read in the ${theme} theme`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await openCalls(page, {
      captures: [savedCall],
      dictation: { callAgreementRead: false, textModel: "llama3.2" },
      settings: { theme, ...ONLINE },
      speechServices: { keys: ["groq"] },
      textModels: [{ id: "llama3.2", online: true }],
      hold: ["call_finish"],
      speakerModel: false,
      calendar: { used: workFile, text: calendarOf("Plan of the week") },
    });
    for await (const state of statesOfCalls(page)) {
      // Colours change over a moment.
      await page.waitForTimeout(250);
      expect.soft(await faintThings(page), state).toEqual([]);
    }
  });

for (const [width, textSize] of [
  [900, "100"],
  [900, "125"],
  [900, "150"],
  [1200, "150"],
] as const)
  test(`a call fits ${width} px at ${textSize} %`, async ({ page }) => {
    await page.setViewportSize({ width, height: 760 });
    await openCalls(page, {
      settings: { textSize, ...ONLINE },
      speechServices: { keys: ["groq"] },
      hold: ["call_finish"],
      speakerModel: false,
      dictation: { callAgreementRead: false },
      captures: [savedCall],
      calendar: {
        used: workFile,
        text: calendarOf(
          "Plan of the week with everybody who would like to have a say in it",
          "Lunch",
        ),
      },
    });
    for await (const state of statesOfCalls(page))
      expect(
        await page
          .locator(".studio-main")
          .evaluate((main) => main.scrollWidth - main.clientWidth),
        state,
      ).toBeLessThanOrEqual(1);
  });
