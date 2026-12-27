import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  BUBBLE_ACTIVE_SIZE,
  BUBBLE_IDLE_SIZE,
  BUBBLE_PANEL_SIZE,
  bubbleDetailFor,
  bubbleLiveDetail,
  bubblePhaseFor,
  bubbleSizeFor,
  canCancel,
  compactAccelerator,
  displayAccelerator,
  formatElapsed,
  isBubbleAction,
  isDictation,
  levelFromSamples,
  lingerMsFor,
  liveTail,
  parseBubbleVisibility,
  previewDetail,
  pushLevel,
  shouldShowBubble,
} from "./dictationBubble";
import { getT, setLocale } from "./i18n";

const french = <T>(run: () => T): T => {
  setLocale("fr");
  try {
    return run();
  } finally {
    setLocale("en");
  }
};

describe("dictation bubble phases", () => {
  it("maps capture states to bubble phases", () => {
    assert.equal(bubblePhaseFor("idle", undefined, "hotkey"), "idle");
    assert.equal(
      bubblePhaseFor("requesting-permission", undefined, "hotkey"),
      "listening",
    );
    assert.equal(bubblePhaseFor("recording", undefined, "app"), "listening");
    assert.equal(
      bubblePhaseFor("uploading", undefined, "bubble"),
      "transcribing",
    );
    assert.equal(bubblePhaseFor("error", undefined, "hotkey"), "error");
  });

  it("shows the delivery outcome once transcription completes", () => {
    assert.equal(
      bubblePhaseFor("completed", { kind: "inserted", text: "hi" }, "hotkey"),
      "inserted",
    );
    assert.equal(
      bubblePhaseFor(
        "completed",
        { kind: "copied", text: "hi", reason: "x" },
        "bubble",
      ),
      "copied",
    );
    assert.equal(
      bubblePhaseFor("completed", { kind: "error", message: "no" }, "hotkey"),
      "error",
    );
    // Nothing heard is said too: a bubble that just goes away looks like a
    // paste that went missing.
    assert.equal(
      bubblePhaseFor("completed", { kind: "empty" }, "hotkey"),
      "error",
    );
    assert.equal(
      bubbleDetailFor("error", { kind: "empty" }, undefined, getT()),
      "No speech was detected.",
    );
  });

  it("keeps showing progress while the text is being pasted", () => {
    // Transcribed but the paste has not reported back yet: no idle flicker.
    assert.equal(
      bubblePhaseFor("completed", undefined, "hotkey"),
      "transcribing",
    );
  });

  it("goes idle after in-app captures, which land in the editor", () => {
    assert.equal(bubblePhaseFor("completed", undefined, "app"), "idle");
    assert.equal(
      bubblePhaseFor("completed", { kind: "inserted", text: "x" }, "app"),
      "idle",
    );
  });

  it("writes short, human detail lines", () => {
    const t = getT();
    assert.equal(
      bubbleDetailFor(
        "inserted",
        { kind: "inserted", text: "Hello   world" },
        undefined,
        t,
      ),
      "Hello world",
    );
    assert.match(
      bubbleDetailFor(
        "copied",
        { kind: "copied", text: "a", reason: "r" },
        undefined,
        t,
      ) ?? "",
      /Ctrl\+V/,
    );
    assert.equal(
      bubbleDetailFor("error", undefined, "error.micPermissionDenied", t),
      "Microphone access was denied.",
    );
    assert.equal(
      bubbleDetailFor("error", undefined, undefined, t),
      "Something went wrong.",
    );
    assert.equal(bubbleDetailFor("listening", undefined, undefined, t), null);
    const long = previewDetail("x".repeat(200));
    assert.ok(long.length <= 64);
    assert.ok(long.endsWith("…"));
    assert.equal(previewDetail("😀".repeat(40)), `${"😀".repeat(31)}…`);
  });

  it("writes the detail lines in the interface language", () => {
    const t = french(() => getT());
    assert.equal(
      bubbleDetailFor(
        "copied",
        { kind: "copied", text: "a", reason: "r" },
        undefined,
        t,
      ),
      "Copié. Appuyez sur Ctrl+V pour coller.",
    );
    // On macOS the paste key is Cmd+V.
    assert.equal(
      bubbleDetailFor(
        "copied",
        { kind: "copied", text: "a", reason: "r" },
        undefined,
        t,
        displayAccelerator("CommandOrControl+V", true),
      ),
      "Copié. Appuyez sur ⌘V pour coller.",
    );
    assert.equal(
      bubbleDetailFor("error", undefined, "error.micPermissionDenied", t),
      "L'accès au micro a été refusé.",
    );
    assert.equal(
      bubbleDetailFor("error", undefined, undefined, t),
      "Une erreur s'est produite.",
    );
  });

  it("keeps every error line whole under the pill, in each language", () => {
    for (const t of [getT(), french(() => getT())]) {
      for (const code of [
        "error.micUnavailable",
        "error.micPermissionDenied",
        "error.mediaRecorderUnsupported",
        "error.recordingError",
        "error.sendFailed",
      ]) {
        const line = bubbleDetailFor("error", undefined, code, t) ?? "";
        assert.ok(line.length > 0 && !line.endsWith("…"), `${code}: ${line}`);
      }
      const pasteFailed = bubbleDetailFor(
        "error",
        { kind: "error", message: t("bubble.pasteFailed") },
        undefined,
        t,
      );
      assert.equal(pasteFailed, t("bubble.pasteFailed"));
    }
  });

  it("keeps what to do next in an error with a long cause", () => {
    for (const t of [getT(), french(() => getT())]) {
      const line =
        bubbleDetailFor(
          "error",
          undefined,
          t("capture.keptForRetry", { error: t("error.sendFailed") }),
          t,
        ) ?? "";
      assert.ok(line.length > 64 && !line.endsWith("…"), line);
    }
    assert.ok(lingerMsFor("error") > lingerMsFor("inserted"));
    assert.ok(bubbleSizeFor("error").height > bubbleSizeFor("copied").height);
  });

  it("shows the last words heard, from the start of a word", () => {
    assert.equal(bubbleLiveDetail("  "), null);
    assert.equal(bubbleLiveDetail("Hello\nthere."), "Hello there.");
    assert.equal(bubbleLiveDetail("Hello there.", "off"), null);
    const long = "so many words ".repeat(12).trim();
    assert.equal(bubbleLiveDetail(long, "panel"), long);
    assert.ok((bubbleLiveDetail(long, "line") ?? "").length < 45);
    const line =
      bubbleLiveDetail(
        "The first sentence is long gone by now. These are the last words.",
      ) ?? "";
    assert.ok(line.length <= 43, line);
    assert.match(line, /^…\S+ .*the last words\.$/);
    // One long word has no start to cut at, and still shows its end.
    assert.equal(liveTail("x".repeat(20), 5), "…xxxxx");
    // Wide characters take the room of two.
    const japanese =
      "明日の会議の資料を 準備しておいてください。佐藤さんにも連絡をお願いします";
    const shown = bubbleLiveDetail(japanese) ?? "";
    assert.equal(shown.length, 22, shown);
    assert.ok(japanese.endsWith(shown.slice(1)));
    assert.equal(bubbleLiveDetail("明日の 会議"), "明日の 会議");
  });

  it("shows other errors as the store reports them", () => {
    const t = getT();
    // Another error key is translated; a plain message is shown as it is.
    assert.equal(
      bubbleDetailFor("error", undefined, "voice.uploadFailed", t),
      t("voice.uploadFailed"),
    );
    assert.equal(
      bubbleDetailFor("error", undefined, "Backend offline", t),
      "Backend offline",
    );
  });
});

describe("cancelling from the bubble", () => {
  it("tells a dictation from a recording made in the Studio", () => {
    assert.equal(isDictation("bubble"), true);
    assert.equal(isDictation("hotkey"), true);
    assert.equal(isDictation("app"), false);
  });

  it("cancels a dictation while it listens or transcribes", () => {
    assert.equal(canCancel("listening", true), true);
    assert.equal(canCancel("transcribing", true), true);
  });

  it("never cancels a recording made in the Studio", () => {
    for (const phase of [
      "idle",
      "listening",
      "transcribing",
      "inserted",
      "copied",
      "error",
    ] as const) {
      assert.equal(canCancel(phase, false), false, phase);
    }
  });

  it("has nothing to cancel once a dictation is over", () => {
    for (const phase of ["idle", "inserted", "copied", "error"] as const) {
      assert.equal(canCancel(phase, true), false, phase);
    }
  });
});

describe("dictation bubble visibility and size", () => {
  it("parses the saved visibility with a safe default", () => {
    assert.equal(parseBubbleVisibility("off"), "off");
    assert.equal(parseBubbleVisibility("dictating"), "dictating");
    assert.equal(parseBubbleVisibility("always"), "always");
    assert.equal(parseBubbleVisibility("bogus"), "dictating");
    assert.equal(parseBubbleVisibility(null), "dictating");
  });

  it("only shows the idle pill when set to always", () => {
    assert.equal(shouldShowBubble("always", "idle"), true);
    assert.equal(shouldShowBubble("dictating", "idle"), false);
    assert.equal(shouldShowBubble("dictating", "listening"), true);
    assert.equal(shouldShowBubble("off", "listening"), false);
  });

  it("shows a call, and asks about one even without a bubble", () => {
    assert.equal(shouldShowBubble("dictating", "call"), true);
    assert.equal(shouldShowBubble("off", "call"), false);
    // Who turned the reminder on wants to be asked.
    assert.equal(shouldShowBubble("off", "callNoticed"), true);
    // Neither ✕ nor Esc throws a call away.
    assert.equal(canCancel("call", true), false);
    assert.equal(canCancel("callEnding", true), false);
  });

  it("uses a compact window when idle", () => {
    assert.deepEqual(bubbleSizeFor("idle"), BUBBLE_IDLE_SIZE);
    assert.deepEqual(bubbleSizeFor("listening"), BUBBLE_ACTIVE_SIZE);
    assert.deepEqual(
      bubbleSizeFor("listening", false, true),
      BUBBLE_PANEL_SIZE,
    );
    assert.ok(
      bubbleSizeFor("listening", true, true).height > BUBBLE_PANEL_SIZE.height,
      "a notice needs room for its button",
    );
    assert.ok(BUBBLE_IDLE_SIZE.width < BUBBLE_ACTIVE_SIZE.width);
  });

  it("accepts only known actions from the bubble window", () => {
    assert.equal(isBubbleAction("toggle"), true);
    assert.equal(isBubbleAction("cancel"), true);
    assert.equal(isBubbleAction("rm -rf"), false);
    assert.equal(isBubbleAction({ action: "toggle" }), false);
  });
});

describe("dictation bubble meter and labels", () => {
  it("turns PCM blocks into a 0..1 level", () => {
    assert.equal(levelFromSamples([]), 0);
    assert.equal(levelFromSamples(new Float32Array(512)), 0);
    const loud = levelFromSamples(new Float32Array(512).fill(0.5));
    assert.equal(loud, 1);
    const speech = levelFromSamples(new Float32Array(512).fill(0.05));
    assert.ok(speech > 0.3 && speech < 1);
  });

  it("shows a whisper too, where one is listened for", () => {
    const whisper = [0.002];
    assert.ok(levelFromSamples(whisper) < 0.15);
    const seen = levelFromSamples(whisper, true);
    assert.ok(seen > 0.35 && seen < 0.6, String(seen));
    // A silent room stays low, and a normal voice still moves.
    assert.ok(levelFromSamples([0.0003], true) < 0.1);
    assert.equal(levelFromSamples([0], true), 0);
    assert.ok(levelFromSamples([0.02], true) < 0.9);
    assert.equal(levelFromSamples([0.2], true), 1);
  });

  it("keeps a rolling level history", () => {
    let history: number[] = [];
    for (let i = 0; i < 25; i += 1) history = pushLevel(history, i / 25, 18);
    assert.equal(history.length, 18);
    assert.equal(history.at(-1), 24 / 25);
    assert.deepEqual(pushLevel([], 4), [1]);
  });

  it("formats the timer and the hotkey", () => {
    assert.equal(formatElapsed(0), "0:00");
    assert.equal(formatElapsed(65_400), "1:05");
    assert.equal(
      displayAccelerator("CommandOrControl+Shift+M"),
      "Ctrl+Shift+M",
    );
    assert.equal(displayAccelerator("CommandOrControl+Shift+M", true), "⌘⇧M");
    // Keys take their name in the interface language; macOS keeps symbols.
    assert.equal(
      displayAccelerator("CommandOrControl+Shift+M", false, { Shift: "Maj" }),
      "Ctrl+Maj+M",
    );
    assert.equal(
      displayAccelerator("CommandOrControl+Shift+M", true, { Shift: "Maj" }),
      "⌘⇧M",
    );
    assert.equal(
      displayAccelerator("Escape", false, { Escape: "Échap" }),
      "Échap",
    );
    assert.equal(displayAccelerator("Escape"), "Esc");
    // The short form for small key caps.
    assert.equal(compactAccelerator("CommandOrControl+Shift+M"), "Ctrl ⇧ M");
    assert.equal(compactAccelerator("CommandOrControl+Shift+M", true), "⌘⇧M");
    assert.equal(compactAccelerator("CommandOrControl+K"), "Ctrl K");
  });
});

describe("bubble window configuration", () => {
  const config = JSON.parse(
    readFileSync(
      new URL("../src-tauri/tauri.conf.json", import.meta.url),
      "utf8",
    ),
  ) as { app: { windows: Array<Record<string, unknown>> } };
  const bubble = config.app.windows.find((w) => w.label === "recorder");
  const withFocus = ({ focus: _, ...window }: Record<string, unknown>) =>
    window;

  it("never takes focus from the app being dictated into", () => {
    assert.ok(bubble);
    assert.equal(bubble.focus, false);
    assert.equal(bubble.focusable, false);
    assert.equal(bubble.alwaysOnTop, true);
    assert.equal(bubble.skipTaskbar, true);
    assert.equal(bubble.visible, false);
    assert.equal(bubble.decorations, false);
    assert.equal(bubble.transparent, true);
  });

  it("lets no hidden window believe that it is in front", () => {
    // On Windows its page would: the first dictation after a start in the
    // tray was saved in Sonolect instead of being pasted.
    for (const { label, visible, focus } of config.app.windows)
      assert.deepEqual([label, visible, focus], [label, false, false]);
  });

  it("keeps the Linux window list in step with the main config", () => {
    // GTK keeps a non-resizable window at its content's natural size
    // (200×200 for a webview) whatever size is asked for, so on Linux the
    // bubble is resizable. A platform config replaces the whole windows
    // array, so everything else has to match the main config. And a window
    // made without the focus comes up there without the keyboard, so the main
    // one is made with it.
    const linux = JSON.parse(
      readFileSync(
        new URL("../src-tauri/tauri.linux.conf.json", import.meta.url),
        "utf8",
      ),
    ) as { app: { windows: Array<Record<string, unknown>> } };
    assert.equal(bubble?.resizable, false);
    assert.deepEqual(
      linux.app.windows,
      config.app.windows.map((w) =>
        w.label === "recorder" ? { ...w, resizable: true } : withFocus(w),
      ),
    );
  });

  it("grants the bubble window events only", () => {
    const capability = JSON.parse(
      readFileSync(
        new URL("../src-tauri/capabilities/bubble.json", import.meta.url),
        "utf8",
      ),
    ) as { windows: string[]; permissions: string[] };
    assert.deepEqual(capability.windows, ["recorder"]);
    for (const permission of capability.permissions) {
      assert.match(permission, /^core:event:/);
    }
  });
});
