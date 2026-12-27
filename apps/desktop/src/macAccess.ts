import { useEffect, useState } from "react";
import { isMacPlatform, isTauriRuntime } from "./desktopNative";
import { nativeProviderCall } from "./providerSettings";

/**
 * macOS lets Sonolect press the keys that paste only once the user has said so
 * in its settings. Until then, a dictation is copied.
 */
export type MacAccess = "missing" | "allowed" | undefined;

/** Undefined where nobody is asked: on another system, or when it is unknown. */
export async function readMacAccess(): Promise<MacAccess> {
  if (!isTauriRuntime() || !isMacPlatform()) return undefined;
  try {
    const { status, platform } = await nativeProviderCall<{
      status: string;
      platform: string;
    }>("check_accessibility_permission");
    if (platform !== "macos") return undefined;
    return status === "granted" ? "allowed" : "missing";
  } catch {
    return undefined;
  }
}

/** Looked at again when the user comes back from the settings of the Mac. */
export function useMacAccess(): MacAccess {
  const [access, setAccess] = useState<MacAccess>();
  useEffect(() => {
    let gone = false;
    const look = () =>
      void readMacAccess().then((access) => {
        if (!gone) setAccess(access);
      });
    look();
    window.addEventListener("focus", look);
    return () => {
      gone = true;
      window.removeEventListener("focus", look);
    };
  }, []);
  return access;
}

/** macOS asks for it, and opens the page of its settings with the switch. */
export const openMacAccess = () =>
  void nativeProviderCall("open_accessibility_settings").catch(() => undefined);
