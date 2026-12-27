import { strict as assert } from "node:assert";
import { afterEach, describe, it } from "node:test";
import {
  doMessageAction,
  mayKnowTray,
  messageNow,
  offerQuietVoice,
  sayInBubble,
  tellOnce,
  unsay,
  useBubbleMessages,
  wentToTray,
} from "./bubbleMessages";
import { useBubblePlace } from "./bubblePlace";
import {
  changeDictationSettings,
  useDictationSettings,
} from "./dictationSettings";
import { getT } from "./i18n";
import { takeTarget } from "./settingsPage";
import { useDesktopStore } from "./store/appStore";

const storage = () => {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  } as Storage;
};
const codes = () =>
  useBubbleMessages.getState().waiting.map(({ code }) => code);

describe("what the bubble says once", () => {
  afterEach(() => {
    useBubbleMessages.setState({ waiting: [] });
    useBubblePlace.setState({ hiddenUntil: undefined });
  });

  it("says one after the other, each only once", () => {
    sayInBubble("pageLoaded");
    sayInBubble("shortcutTaken", { keys: "F9" });
    sayInBubble("pageLoaded");
    assert.deepEqual(codes(), ["shortcutTaken", "pageLoaded"]);
    assert.deepEqual(messageNow()?.values, { keys: "F9" });
    unsay("shortcutTaken");
    unsay("staysInTray");
    assert.deepEqual(codes(), ["pageLoaded"]);
  });

  it("offers the quiet voice once, and to nobody who has it", () => {
    const kept = storage();
    changeDictationSettings({ quietVoice: true });
    assert.equal(offerQuietVoice(kept), false);
    changeDictationSettings({ quietVoice: false });
    assert.equal(offerQuietVoice(kept), true);
    assert.deepEqual(codes(), ["quietVoice"]);
    doMessageAction(messageNow()!, () => undefined);
    assert.equal(useDictationSettings.getState().quietVoice, true);
    assert.deepEqual(codes(), []);
    changeDictationSettings({ quietVoice: false });
    assert.equal(offerQuietVoice(kept), false, "never again");
    assert.equal(offerQuietVoice(undefined), false);
    assert.deepEqual(codes(), []);
  });

  it("tells about the tray the first time the window is closed", () => {
    const kept = storage();
    wentToTray(kept);
    assert.deepEqual(codes(), ["staysInTray"]);
    unsay("staysInTray");
    wentToTray(kept);
    assert.deepEqual(codes(), [], "never again");
  });

  it("tells nobody about the tray who used Sonolect before", () => {
    const known = storage();
    mayKnowTray(false, known);
    wentToTray(known);
    assert.deepEqual(codes(), []);
    // A new user has settings at the next start, and was not told yet.
    const kept = storage();
    mayKnowTray(true, kept);
    mayKnowTray(false, kept);
    wentToTray(kept);
    assert.deepEqual(codes(), ["staysInTray"]);
    unsay("staysInTray");
    wentToTray(kept);
    mayKnowTray(true, kept);
    wentToTray(kept);
    assert.deepEqual(codes(), [], "only once");
  });

  it("keeps quiet about the tray while the bubble is put away", () => {
    const kept = storage();
    useBubblePlace.setState({ hiddenUntil: Date.now() + 1000 });
    wentToTray(kept);
    assert.deepEqual(codes(), []);
    useBubblePlace.setState({ hiddenUntil: undefined });
    wentToTray(kept);
    assert.deepEqual(codes(), ["staysInTray"], "the next time");
    unsay("staysInTray");
    // Without a place to remember it, it would be said each time.
    wentToTray(undefined);
    assert.deepEqual(codes(), []);
  });

  it("opens what helps", () => {
    const opened: string[] = [];
    const act = (code: Parameters<typeof sayInBubble>[0]) => {
      sayInBubble(code);
      doMessageAction({ code }, (page) => opened.push(page));
    };
    act("shortcutTaken");
    assert.equal(takeTarget(), "shortcuts");
    act("pageLoadedRecording");
    act("pageLoadedCall");
    assert.deepEqual(opened, ["settings", "library", "library"]);
    assert.deepEqual(codes(), []);
  });

  it("tells who works in the window there", () => {
    const { addToast } = useDesktopStore.getState();
    const toasts: string[] = [];
    useDesktopStore.setState({ addToast: (text) => void toasts.push(text) });
    const had = Object.getOwnPropertyDescriptor(globalThis, "document");
    const look = (focused: boolean) =>
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: { hasFocus: () => focused },
      });
    try {
      look(true);
      tellOnce("pageLoaded", getT());
      assert.equal(toasts.length, 1);
      assert.deepEqual(codes(), []);
      look(false);
      tellOnce("pageLoaded", getT());
      assert.equal(toasts.length, 1);
      assert.deepEqual(codes(), ["pageLoaded"]);
    } finally {
      if (had) Object.defineProperty(globalThis, "document", had);
      else Reflect.deleteProperty(globalThis, "document");
      useDesktopStore.setState({ addToast });
    }
  });
});
