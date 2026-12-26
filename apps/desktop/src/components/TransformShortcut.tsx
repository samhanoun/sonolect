import { transformUse } from "../shortcuts";
import { useDesktopStore } from "../store/appStore";
import type { TransformId } from "../transforms";
import { OptionalShortcut } from "./OptionalShortcut";

/** The shortcut that rewrites a selection with the transform `id`. */
export function TransformShortcut({
  id,
  name,
}: {
  id: TransformId;
  name: string;
}) {
  const accelerator = useDesktopStore(
    (state) => state.shortcuts.transforms?.[id],
  );
  return (
    <OptionalShortcut
      use={transformUse(id)}
      name={name}
      accelerator={accelerator}
      onChange={(keys) =>
        useDesktopStore.getState().setTransformShortcut(id, keys)
      }
    />
  );
}
