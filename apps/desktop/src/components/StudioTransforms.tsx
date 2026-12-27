import { StudioDamaged } from "./StudioDamaged";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Copy, Pencil, Play, Plus, Trash2, X } from "lucide-react";
import {
  changeDictationSettings,
  useDictationSettings,
} from "../dictationSettings";
import { languageName, useT, type LocaleKeys } from "../i18n";
import { copyText } from "../pasteTarget";
import { SETTINGS_KEYS } from "../persistence";
import { useDesktopStore } from "../store/appStore";
import { STT_LANGUAGES } from "../sttLanguages";
import { cancelTextTask, textModelFrom, textRunner } from "../textEngine";
import {
  LONGEST_NAME,
  LONGEST_PROMPT,
  MOST_OWN_TRANSFORMS,
  READY_TRANSFORMS,
  TRANSFORM_FAULTS,
  TRANSFORM_NAMES,
  TransformError,
  ownTransform,
  transformName,
  transformText,
  type OwnTransform,
  type ReadyTransform,
  type TransformId,
} from "../transforms";

const EFFECTS: Record<ReadyTransform, LocaleKeys> = {
  polish: "studio.transforms.polish.effect",
  shorter: "studio.transforms.shorter.effect",
  longer: "studio.transforms.longer.effect",
  formal: "studio.transforms.formal.effect",
  friendly: "studio.transforms.friendly.effect",
  spelling: "studio.transforms.spelling.effect",
  list: "studio.transforms.list.effect",
  translate: "studio.transforms.translate.effect",
  reply: "studio.transforms.reply.effect",
};

const JOB = "transform-tryout";

/**
 * The page of the transforms. `shortcutFor` draws the shortcut of one, where
 * shortcuts can be set.
 */
export function StudioTransforms({
  shortcutFor,
}: {
  shortcutFor?: (id: TransformId, name: string) => ReactNode;
}) {
  const t = useT();
  const [chosen, setChosen] = useState<TransformId>("polish");
  const { transforms } = useDictationSettings();
  // One that was deleted is not chosen any more.
  const current = transformName(chosen, transforms, t) ? chosen : "polish";
  return (
    <div className="studio-page">
      <div className="studio-page-heading">
        <div>
          <p className="studio-eyebrow">{t("studio.transforms.eyebrow")}</p>
          <h1>{t("studio.transforms.title")}</h1>
          <p>{t("studio.transforms.hint")}</p>
        </div>
      </div>
      <div className="studio-textai-stack">
        <StudioDamaged kind="settings" about={SETTINGS_KEYS.dictation} />
        <section className="studio-card" aria-labelledby="transforms-try">
          <h3 id="transforms-try">{t("studio.transforms.try")}</h3>
          <Choice chosen={current} onChoose={setChosen} />
          <TryOut id={current} />
        </section>
        <Own shortcutFor={shortcutFor} onDeleted={() => setChosen("polish")} />
        {shortcutFor && (
          <section className="studio-card" aria-labelledby="transforms-keys">
            <h3 id="transforms-keys">{t("studio.transforms.shortcuts")}</h3>
            <p className="studio-muted">
              {t("studio.transforms.shortcuts.hint")}
            </p>
            <ul className="studio-textai-rows">
              {READY_TRANSFORMS.map((id) => (
                <li key={id}>
                  <span className="studio-textai-name">
                    <strong>{t(TRANSFORM_NAMES[id])}</strong>
                    <small>{t(EFFECTS[id])}</small>
                  </span>
                  {shortcutFor(id, t(TRANSFORM_NAMES[id]))}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function Choice({
  chosen,
  onChoose,
}: {
  chosen: TransformId;
  onChoose: (id: TransformId) => void;
}) {
  const t = useT();
  const { transforms, transformLanguage } = useDictationSettings();
  const options: [id: TransformId, name: string, effect: string][] = [
    ...READY_TRANSFORMS.map(
      (id) =>
        [id, t(TRANSFORM_NAMES[id]), t(EFFECTS[id])] as [
          string,
          string,
          string,
        ],
    ),
    ...transforms.map(
      ({ id, name, prompt }) => [id, name, prompt] as [string, string, string],
    ),
  ];
  return (
    <>
      <div
        className="studio-choices studio-textai-transforms"
        role="radiogroup"
        aria-label={t("studio.transforms.which")}
      >
        {options.map(([id, name, effect]) => (
          <label key={id} className="studio-choice">
            <input
              type="radio"
              name="transform"
              checked={chosen === id}
              onChange={() => onChoose(id)}
            />
            <strong>{name}</strong>
            <small>{effect}</small>
          </label>
        ))}
      </div>
      {chosen === "translate" && (
        <label className="studio-textai-keep">
          {t("studio.transforms.language")}
          <select
            value={transformLanguage}
            onChange={(event) =>
              changeDictationSettings({ transformLanguage: event.target.value })
            }
          >
            {STT_LANGUAGES.filter(({ code }) => code !== "auto").map(
              ({ code, name }) => (
                <option key={code} value={code}>
                  {languageName(code, t.locale, name)}
                </option>
              ),
            )}
          </select>
        </label>
      )}
    </>
  );
}

function TryOut({ id }: { id: TransformId }) {
  const t = useT();
  const title = useId();
  const [text, setText] = useState("");
  const [result, setResult] = useState("");
  const [message, setMessage] = useState("");
  const [part, setPart] = useState<{ done: number; all: number }>();
  const { textModel } = useDictationSettings();
  /** Counts the runs: only the last one may show its result. */
  const run = useRef(0);
  useEffect(
    () => () => {
      run.current += 1;
      void cancelTextTask(JOB);
    },
    [],
  );

  const start = async () => {
    const own = ++run.current;
    const { transforms, transformLanguage, ...settings } =
      useDictationSettings.getState();
    setResult("");
    setMessage("");
    setPart({ done: 0, all: 1 });
    try {
      const changed = await transformText(text, id, {
        own: transforms,
        translateTo: transformLanguage,
        run: textRunner(
          textModelFrom(settings),
          () => useDesktopStore.getState().privacyLevel === "cloud",
        ),
        job: JOB,
        onPart: (done, all) => {
          // Cancelled between two parts: the next one is not asked for.
          if (own !== run.current) throw new TransformError("empty");
          setPart({ done, all });
        },
      });
      if (own === run.current) setResult(changed);
    } catch (error) {
      if (own === run.current)
        setMessage(
          error instanceof TransformError
            ? t(TRANSFORM_FAULTS[error.fault])
            : error instanceof Error
              ? error.message
              : String(error),
        );
    } finally {
      if (own === run.current) setPart(undefined);
    }
  };
  const stop = () => {
    run.current += 1;
    setPart(undefined);
    void cancelTextTask(JOB);
  };

  return (
    <>
      <div className="studio-tryout">
        <label>
          {t("studio.transforms.text")}
          <textarea
            rows={8}
            value={text}
            placeholder={t("studio.transforms.text.placeholder")}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <div>
          <span id={title}>{t("studio.transforms.result")}</span>
          <output aria-labelledby={title}>{result}</output>
        </div>
      </div>
      <div className="studio-textai-actions">
        {part ? (
          <button
            type="button"
            className="studio-button secondary"
            onClick={stop}
          >
            <X size={15} aria-hidden="true" />
            {t("studio.common.cancel")}
          </button>
        ) : (
          <button
            type="button"
            className="studio-button"
            disabled={!text.trim() || !textModel}
            onClick={() => void start()}
          >
            <Play size={15} aria-hidden="true" />
            {t("studio.transforms.run")}
          </button>
        )}
        {result && (
          <>
            <button
              type="button"
              className="studio-button secondary"
              onClick={() =>
                void copyText(result).then((copied) =>
                  setMessage(
                    t(
                      copied
                        ? "studio.transforms.copied"
                        : "studio.transcribe.copyBlocked",
                    ),
                  ),
                )
              }
            >
              <Copy size={15} aria-hidden="true" />
              {t("studio.common.copy")}
            </button>
            <button
              type="button"
              className="studio-button ghost"
              onClick={() => {
                setText(result);
                setResult("");
                setMessage("");
              }}
            >
              {t("studio.transforms.again")}
            </button>
          </>
        )}
        <span role="status">
          {part
            ? part.all > 1
              ? t("studio.transforms.part", {
                  part: part.done + 1,
                  all: part.all,
                })
              : t("studio.common.working")
            : message || (!textModel && t("studio.textModel.none"))}
        </span>
      </div>
    </>
  );
}

function Own({
  shortcutFor,
  onDeleted,
}: {
  shortcutFor: ((id: TransformId, name: string) => ReactNode) | undefined;
  onDeleted: () => void;
}) {
  const t = useT();
  const { transforms } = useDictationSettings();
  const [edited, setEdited] = useState<Partial<OwnTransform>>();
  const [message, setMessage] = useState("");
  const add = useRef<HTMLButtonElement>(null);
  const name = useRef<HTMLInputElement>(null);
  const editing = edited !== undefined;
  const editedId = edited?.id;
  useEffect(() => {
    if (editing) name.current?.focus();
  }, [editing, editedId]);

  const close = () => {
    setEdited(undefined);
    // Once the button is there again.
    requestAnimationFrame(() => add.current?.focus());
  };
  const save = () => {
    const own = edited && ownTransform(edited);
    if (!own) return;
    changeDictationSettings({
      transforms: transforms.some(({ id }) => id === own.id)
        ? transforms.map((one) => (one.id === own.id ? own : one))
        : [...transforms, own],
    });
    setMessage(t("studio.transforms.own.saved", { name: own.name }));
    close();
  };

  return (
    <section className="studio-card" aria-labelledby="transforms-own">
      <h3 id="transforms-own">{t("studio.transforms.own")}</h3>
      <p className="studio-muted">{t("studio.transforms.own.hint")}</p>
      {transforms.length > 0 && (
        <ul className="studio-textai-rows">
          {transforms.map((own) => (
            <li key={own.id}>
              <span className="studio-textai-name">
                <strong>{own.name}</strong>
                <small>{own.prompt}</small>
              </span>
              {shortcutFor?.(own.id, own.name)}
              <button
                type="button"
                className="studio-button ghost"
                aria-label={t("studio.transforms.own.edit", { name: own.name })}
                title={t("studio.transforms.own.edit", { name: own.name })}
                onClick={() => setEdited(own)}
              >
                <Pencil size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="studio-button ghost"
                aria-label={t("studio.transforms.own.delete", {
                  name: own.name,
                })}
                title={t("studio.transforms.own.delete", { name: own.name })}
                onClick={() => {
                  changeDictationSettings({
                    transforms: transforms.filter(({ id }) => id !== own.id),
                  });
                  // Its keys go back to the other apps.
                  useDesktopStore.getState().setTransformShortcut(own.id);
                  setMessage(
                    t("studio.transforms.own.deleted", { name: own.name }),
                  );
                  onDeleted();
                  close();
                }}
              >
                <Trash2 size={15} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {edited ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
        >
          <label>
            {t("studio.transforms.own.name")}
            <input
              ref={name}
              value={edited.name ?? ""}
              maxLength={LONGEST_NAME}
              onChange={(event) =>
                setEdited({ ...edited, name: event.target.value })
              }
            />
          </label>
          <label>
            {t("studio.transforms.own.prompt")}
            <textarea
              rows={4}
              value={edited.prompt ?? ""}
              maxLength={LONGEST_PROMPT}
              placeholder={t("studio.transforms.own.prompt.placeholder")}
              onChange={(event) =>
                setEdited({ ...edited, prompt: event.target.value })
              }
            />
          </label>
          <div className="studio-textai-actions">
            <button
              type="submit"
              className="studio-button"
              disabled={!ownTransform(edited)}
            >
              {t("studio.transforms.own.save")}
            </button>
            <button
              type="button"
              className="studio-button ghost"
              onClick={close}
            >
              {t("studio.common.cancel")}
            </button>
          </div>
        </form>
      ) : (
        <div className="studio-textai-actions">
          <button
            ref={add}
            type="button"
            className="studio-button secondary"
            disabled={transforms.length >= MOST_OWN_TRANSFORMS}
            onClick={() => {
              setMessage("");
              setEdited({});
            }}
          >
            <Plus size={15} aria-hidden="true" />
            {t("studio.transforms.own.add")}
          </button>
          <span role="status">{message}</span>
        </div>
      )}
    </section>
  );
}
