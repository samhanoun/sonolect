/**
 * What the bubble said last, for whoever did not get to read it. Kept in
 * memory until Sonolect ends. The log gets the kind of each notice only.
 *
 * What it learned from a correction is no part of it: that is a word of the
 * user.
 */
import { create } from "zustand";
import { messageText, useBubbleMessages } from "./bubbleMessages";
import { noteNotice } from "./diagnostics";
import {
  humanizeVoiceError,
  isDictation,
  type DictationOutcome,
} from "./dictationBubble";
import { noticeText, useDictationNotice } from "./dictationNotices";
import { getT, type Translator } from "./i18n";
import { pasteKeys } from "./shortcuts";
import { useDesktopStore } from "./store/appStore";

export type LastNotice = { at: number; kind: string; text: string };

/** More than this nobody looks through, and the report has the rest. */
export const MOST_NOTICES = 8;

export const useLastNotices = create<{ notices: readonly LastNotice[] }>(
  () => ({ notices: [] }),
);

export function remember(kind: string, text: string, at = Date.now()): void {
  const { notices } = useLastNotices.getState();
  // Said again at once, it is the same one.
  const before = notices[0]?.text === text ? notices.slice(1) : notices;
  useLastNotices.setState({
    notices: [{ at, kind, text }, ...before].slice(0, MOST_NOTICES),
  });
  noteNotice(kind);
}

/** What the bubble says about a dictation that is over, unless all is well. */
export function saidOf(
  outcome: DictationOutcome,
  t: Translator,
): Omit<LastNotice, "at"> | undefined {
  switch (outcome.kind) {
    case "copied":
      return {
        kind: "copied",
        text: outcome.note ?? t("bubble.copiedDetail", { key: pasteKeys(t) }),
      };
    case "empty":
      return { kind: "nothingHeard", text: t("studio.transcribe.noSpeech") };
    case "error":
      return { kind: "error", text: outcome.message };
    case "inserted":
      return outcome.note
        ? { kind: "insertedWithNote", text: outcome.note }
        : undefined;
    default:
      return undefined;
  }
}

/** Of a dictation into a password field nothing is remembered. */
const isHidden = () => useDesktopStore.getState().dictationSecret;

/** Follows what the bubble is told. Returns what stops it. */
export function watchNotices(): () => void {
  const stops = [
    useDictationNotice.subscribe(({ notice }, { notice: before }) => {
      if (notice && notice !== before && !isHidden())
        remember(notice.code, noticeText(notice));
    }),
    useBubbleMessages.subscribe(({ waiting }, { waiting: before }) => {
      for (const message of waiting)
        if (!before.includes(message))
          remember(message.code, messageText(message, getT()));
    }),
    useDesktopStore.subscribe((now, before) => {
      if (!isDictation(now.dictationSource) || isHidden()) return;
      const t = getT();
      const { dictationOutcome: outcome, voiceError } = now;
      if (outcome && outcome !== before.dictationOutcome) {
        const said = saidOf(outcome, t);
        if (said) remember(said.kind, said.text);
      }
      // A microphone that did not open has its notice already.
      if (
        now.recordingState === "error" &&
        before.recordingState !== "error" &&
        !voiceError?.startsWith("notice.")
      )
        remember(
          "error",
          voiceError
            ? humanizeVoiceError(voiceError, t)
            : t("bubble.error.generic"),
        );
    }),
  ];
  return () => stops.forEach((stop) => stop());
}
