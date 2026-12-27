import { useMemo, useRef, useState } from "react";
import { ClipboardPaste, Columns2, Copy, RotateCcw } from "lucide-react";
import { restorePreviousText, type SavedCapture } from "../captureStorage";
import { isTauriRuntime } from "../desktopNative";
import { useDictationSettings } from "../dictationSettings";
import { useT, type LocaleKeys } from "../i18n";
import {
  captureKind,
  captureTexts,
  excerpt,
  highlight,
  type CaptureTextView,
  type TextPart,
} from "../libraryView";
import { compareTexts } from "../libraryWork";
import { localizeNativeMessage } from "../nativeMessages";
import { copyText, pasteDictation, rememberTarget } from "../pasteTarget";
import { nativeProviderCall } from "../providerSettings";
import { copyTranscript } from "../richClipboard";

/** A text with what was searched for marked. */
export function Highlighted({
  text,
  terms,
}: {
  text: string;
  terms: readonly string[];
}) {
  const parts: TextPart[] = terms.length
    ? highlight(text, terms)
    : [{ text, hit: false }];
  return parts.map((part, index) =>
    part.hit ? (
      <mark key={index} className="studio-library-hit">
        {part.text}
      </mark>
    ) : (
      part.text
    ),
  );
}

function viewName(view: CaptureTextView, capture: SavedCapture): LocaleKeys {
  if (view === "said") return "studio.captureText.said";
  if (view === "previous") return "studio.captureText.previous";
  // A text without an app comes from the phone, which cleaned it up.
  if (capture.finalText === undefined) return "studio.captureText.refined";
  return capture.outcome === "copied"
    ? "studio.captureText.copied"
    : "studio.captureText.pasted";
}

/** Shows a sentence at the top of the page. */
export type Say = (message: string) => void;

async function copyShown(
  view: CaptureTextView,
  text: string,
  capture: SavedCapture,
): Promise<boolean> {
  // With speakers, their names go along.
  if (
    view === "said" &&
    capture.segments?.some((segment) => segment.speaker?.trim())
  )
    return copyTranscript(text, capture.segments).then(
      () => true,
      () => false,
    );
  return copyText(text);
}

/** Pastes a text into the app the user was in before Sonolect. */
async function pasteShown(text: string) {
  const { keepOnClipboard, appRules } = useDictationSettings.getState();
  const target = await rememberTarget();
  return pasteDictation(
    { text, pressEnter: false },
    // Asked for with a click, so also where dictations are only copied.
    { target: target?.id, autoPaste: true, keepOnClipboard, rules: appRules },
  );
}

/**
 * The texts of one recording: as they were pasted, as they were said, and as
 * they were before it was transcribed again. Each can be copied and pasted.
 */
export function StudioCaptureText({
  capture,
  terms,
  busy,
  say,
  refresh,
}: {
  capture: SavedCapture;
  terms: readonly string[];
  busy: boolean;
  say: Say;
  refresh: () => Promise<void>;
}) {
  const t = useT();
  const [chosen, setChosen] = useState<CaptureTextView>();
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const block = useRef<HTMLDivElement>(null);
  const texts = useMemo(() => captureTexts(capture), [capture]);
  // What was searched for can be in another text than the first.
  const found = useMemo(
    () =>
      terms.length
        ? texts.find(({ text }) =>
            highlight(text, terms).some((part) => part.hit),
          )
        : undefined,
    [texts, terms],
  );
  const shown = texts.find(({ view }) => view === chosen) ?? found ?? texts[0];
  if (!shown)
    return (
      <p className="studio-transcript-preview studio-library-none">
        {t("studio.library.noTranscript")}
      </p>
    );
  const part = excerpt(shown.text, terms);
  const text = open ? shown.text : part.text;
  const inCall = captureKind(capture) === "call";

  const act = async (action: () => Promise<void>) => {
    setWorking(true);
    try {
      await action();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      say(localizeNativeMessage(message, t));
    } finally {
      setWorking(false);
    }
  };
  const copy = () =>
    act(async () => {
      const copied = await copyShown(shown.view, shown.text, capture);
      say(
        t(copied ? "studio.transcribe.copied" : "studio.library.copyBlocked"),
      );
    });
  const paste = () =>
    act(async () => {
      const outcome = await pasteShown(shown.text);
      if (outcome.kind === "error") say(outcome.message);
      else if (outcome.kind === "copied")
        say(outcome.note ?? t("studio.captureText.onlyCopied"));
      else say(t("studio.captureText.pastedAgain"));
    });
  const putBack = () =>
    act(async () => {
      await restorePreviousText(nativeProviderCall, capture.id);
      // Back to the recording: the button is gone with the old text.
      block.current?.closest<HTMLElement>("[data-row]")?.focus();
      setChosen(undefined);
      await refresh();
      say(t("studio.captureText.putBackDone"));
    });

  return (
    <div ref={block} className="studio-library-text">
      {texts.length > 1 && (
        <div
          className="studio-library-views"
          role="group"
          aria-label={t("studio.captureText.which")}
        >
          {texts.map(({ view }) => (
            <button
              key={view}
              type="button"
              aria-pressed={view === shown.view}
              onClick={() => setChosen(view)}
            >
              {t(viewName(view, capture))}
            </button>
          ))}
          {shown.view === "final" &&
            capture.writing &&
            capture.writing !== "rules" && (
              <span>{t("studio.captureText.cleanedUp")}</span>
            )}
          {shown.view === "final" && capture.byProgram && (
            <span>{t("studio.captureText.byProgram")}</span>
          )}
        </div>
      )}
      <p className="studio-transcript-preview" dir="auto">
        <Highlighted
          // A line for each turn of a call is enough here.
          text={inCall ? text.replaceAll("\n\n", "\n") : text}
          terms={terms}
        />
      </p>
      <div className="studio-library-text-actions">
        {part.cut && (
          <button
            type="button"
            className="studio-link"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {t(open ? "studio.captureText.less" : "studio.captureText.more")}
          </button>
        )}
        <button
          type="button"
          className="studio-link"
          disabled={working}
          onClick={() => void copy()}
        >
          <Copy size={14} aria-hidden="true" />
          {t("studio.common.copy")}
        </button>
        {isTauriRuntime() && (
          <button
            type="button"
            className="studio-link"
            disabled={working}
            onClick={() => void paste()}
          >
            <ClipboardPaste size={14} aria-hidden="true" />
            {t("studio.captureText.pasteAgain")}
          </button>
        )}
        {shown.view === "previous" && (
          <>
            <button
              type="button"
              className="studio-link"
              disabled={working || busy}
              onClick={() => void putBack()}
            >
              <RotateCcw size={14} aria-hidden="true" />
              {t("studio.captureText.putBack")}
            </button>
            <button
              type="button"
              className="studio-link"
              onClick={() => compareTexts(capture.id, true)}
            >
              <Columns2 size={14} aria-hidden="true" />
              {t("studio.compare.open")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
