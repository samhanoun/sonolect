/**
 * A picture of a window or of the screen, for a question to the assistant.
 * The native side takes it, and keeps it in memory under a number: no page
 * gets the picture itself, only a small one to show (`screen_picture.rs`).
 */
import type { AnswerFrom } from "./assistant";
import { nativeProviderCall } from "./providerSettings";
import type { TargetApp } from "./pasteTarget";

export type PictureOf = "window" | "screen";

export type ScreenPicture = {
  id: number;
  what: PictureOf;
  /** What it takes of the context of a model, at most. */
  tokens: number;
  /**
   * It was taken for a question by voice, without being looked at first. Such
   * a picture never leaves this computer.
   */
  byItself: boolean;
  /**
   * Where the user was told that it goes, before they sent it. It goes to no
   * other place, also when another model is chosen afterwards.
   */
  goesTo?: AnswerFrom | undefined;
};

/** Whether this picture may go to a model that runs there. */
export const mayGoTo = (
  { goesTo }: ScreenPicture,
  { place, name }: AnswerFrom,
): boolean =>
  place === "here" || (goesTo?.place === place && goesTo.name === name);

/** Nobody was told that it leaves this computer: then no answer about it does. */
export const staysHere = ({ goesTo }: ScreenPicture): boolean =>
  !goesTo || goesTo.place === "here";

export type TakenPicture = {
  picture: ScreenPicture;
  /** The window it is of, or that is on that screen, for the answer. */
  target?: number | undefined;
  app?: TargetApp | undefined;
};

/**
 * Takes one of the window the user was in last, or of `target`. Fails with a
 * sentence for the user.
 */
export async function takePicture(
  what: PictureOf,
  { target, byItself = false }: { target?: number; byItself?: boolean } = {},
): Promise<TakenPicture> {
  const { id, tokens, ...of } = await nativeProviderCall<{
    id: number;
    tokens: number;
    target?: number | null;
    app?: TargetApp | null;
  }>("screen_picture_take", { what, target, byItself });
  return {
    picture: { id, what, tokens, byItself },
    target: of.target ?? undefined,
    app: of.app ?? undefined,
  };
}

/** The small one, as the address of an image. Whoever asks gives it back. */
export async function smallPicture(id: number): Promise<string> {
  const file = await nativeProviderCall<ArrayBuffer>("screen_picture_small", {
    id,
  });
  return URL.createObjectURL(new Blob([file], { type: "image/png" }));
}

/** Forgets these pictures. Without numbers, all there are. */
export const forgetPictures = (ids?: readonly number[]): Promise<void> =>
  nativeProviderCall<void>("screen_picture_forget", { ids: ids ?? null }).catch(
    () => undefined,
  );
