/**
 * The translation of the transcript in the editor, from its start to its
 * end. It goes on while another page is open, and changes nothing until all
 * of it is there.
 */
import { create } from "zustand";
import { useDictationSettings } from "./dictationSettings";
import { getT } from "./i18n";
import { languageTitle } from "./languageList";
import { useDesktopStore } from "./store/appStore";
import { cancelTextTask, textModelFrom, textRunner } from "./textEngine";
import { translateTexts } from "./translation";

const JOB = "translate-transcript";

type State = {
  /** How far it is. Undefined when nothing is translated. */
  progress: { done: number; all: number } | undefined;
  message: string;
};

export const useTranscriptTranslation = create<State>(() => ({
  progress: undefined,
  message: "",
}));

/** Counts the runs: only the last one may change anything. */
let run = 0;

/** Leaves the transcript as it is. */
export function stopTranslation(): void {
  if (!useTranscriptTranslation.getState().progress) return;
  run += 1;
  useTranscriptTranslation.setState({
    progress: undefined,
    message: getT()("studio.translation.stopped"),
  });
  void cancelTextTask(JOB);
}

/** Forgets what was said about another transcript. */
export function clearTranslation(): void {
  stopTranslation();
  useTranscriptTranslation.setState({ message: "" });
}

/** Translates into the language that is chosen for it. */
export async function translateTranscript(): Promise<void> {
  if (useTranscriptTranslation.getState().progress) return;
  const own = ++run;
  const { transcriptSegments: segments } = useDesktopStore.getState();
  const { transformLanguage: to, ...settings } =
    useDictationSettings.getState();
  const say = (message: string) => {
    if (own === run)
      useTranscriptTranslation.setState({ progress: undefined, message });
  };
  useTranscriptTranslation.setState({
    progress: { done: 0, all: 0 },
    message: "",
  });
  try {
    const { texts, changed, failed } = await translateTexts(
      segments.map(({ text }) => text),
      {
        to,
        job: JOB,
        run: textRunner(
          textModelFrom(settings),
          () => useDesktopStore.getState().privacyLevel === "cloud",
        ),
        stopped: () => own !== run,
        onPart: (done, all) => {
          if (own === run)
            useTranscriptTranslation.setState({ progress: { done, all } });
        },
      },
    );
    if (own !== run) return;
    const t = getT();
    const language = languageTitle(to, t);
    if (!changed)
      return say(
        t(
          failed
            ? "studio.transforms.fault.changed"
            : "studio.translation.already",
          { language },
        ),
      );
    if (!useDesktopStore.getState().setTranslation(segments, texts, to))
      return say(t("studio.translation.edited"));
    const done = t("studio.translation.done", { language });
    say(
      failed ? `${done} ${t.count("studio.translation.failed", failed)}` : done,
    );
  } catch (error) {
    say(error instanceof Error ? error.message : String(error));
  }
}
