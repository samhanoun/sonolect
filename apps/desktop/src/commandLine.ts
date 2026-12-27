/**
 * What `sonolect_desktop.exe --language French` means: the names after a
 * word, and what is answered. The native side only hands over words it knows
 * (command_line.rs); a name is looked up here in a list, and nothing else is
 * done with it.
 */
import type { LocaleKeys } from "./locales/en";
import type { Microphone } from "./microphone";
import type { STTLanguage } from "./sttLanguages";
import {
  READY_TRANSFORMS,
  transformName,
  type OwnTransform,
  type TransformId,
} from "./transforms";

/** What became of a word. The second start ends with a number for each. */
export type Answer = "done" | "failed" | "unknown" | "nothing";

const same = (a: string, b: string) =>
  a.localeCompare(b, undefined, { sensitivity: "base" }) === 0;

/** "fr", "French" or "français"; "auto" is one of them. */
export function languageCalled(
  name: string,
  languages: readonly STTLanguage[],
): string | undefined {
  return (
    languages.find(({ code }) => same(code, name)) ??
    languages.find((one) => same(one.name, name) || same(one.nativeName, name))
  )?.code;
}

/** The one with this name, or the only one with these words in its name. */
export function microphoneCalled(
  name: string,
  microphones: readonly Microphone[],
): string | undefined {
  if (same(name, "default")) return "";
  const exact = microphones.find(({ label }) => same(label, name));
  if (exact) return exact.deviceId;
  const part = name.toLocaleLowerCase();
  const [one, ...others] = microphones.filter(({ label }) =>
    label.toLocaleLowerCase().includes(part),
  );
  return others.length ? undefined : one?.deviceId;
}

/** A ready-made one by its English word or its name in the app, or one's own. */
export function transformCalled(
  name: string,
  own: readonly OwnTransform[],
  t: (key: LocaleKeys) => string,
): TransformId | undefined {
  return (
    READY_TRANSFORMS.find((id) => same(id, name)) ??
    [...READY_TRANSFORMS, ...own.map(({ id }) => id)].find((id) =>
      same(transformName(id, own, t) ?? "", name),
    )
  );
}

/**
 * Something to copy for a tool that starts Sonolect. PowerShell does not wait
 * for a program with a window, and has no number of it, unless it reads what
 * the program prints: hence the pipes.
 */
export function examplesFor(program: string) {
  // In AutoHotkey, ` is the escape sign.
  const forAutoHotkey = program.replaceAll(/[`']/g, "`$&");
  return {
    powerShell: [
      `$sonolect = '${program.replaceAll("'", "''")}'`,
      "& $sonolect --transform polish | Out-Null",
      'if ($LASTEXITCODE -ne 0) { "Sonolect: $LASTEXITCODE" }',
      "",
      "[Console]::OutputEncoding = [Text.Encoding]::UTF8",
      "& $sonolect --list-microphones | Out-String",
    ].join("\n"),
    autoHotkey: [
      "#Requires AutoHotkey v2.0",
      `sonolect := '"${forAutoHotkey}"'`,
      "^!d::Run sonolect ' --toggle'",
      "^!f::Run sonolect ' --language French'",
    ].join("\n"),
    streamDeck: `"${program}" --toggle`,
  };
}
