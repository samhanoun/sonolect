/**
 * The services that turn speech into text with a key of the user's own, and a
 * server the user runs. What they are asked is up to the native side
 * (speech_services.rs).
 */

/** Services for speech alone. "server" is the user's own. */
export const SPEECH_SERVICES = [
  "openai",
  "groq",
  "deepgram",
  "server",
] as const;
export type SpeechService = (typeof SPEECH_SERVICES)[number];

/** Everything that can have a key in the store of the system. */
export const KEY_OWNERS = [
  "openrouter",
  "opencode",
  ...SPEECH_SERVICES,
] as const;

export const isSpeechService = (provider: string): provider is SpeechService =>
  (SPEECH_SERVICES as readonly string[]).includes(provider);

/** The models of each service, the one to begin with first. */
export const SPEECH_MODELS: Record<
  SpeechService,
  readonly { id: string; name: string }[]
> = {
  openai: [{ id: "gpt-transcribe", name: "GPT Transcribe" }],
  groq: [
    { id: "whisper-large-v3-turbo", name: "Whisper Large v3 Turbo" },
    { id: "whisper-large-v3", name: "Whisper Large v3" },
  ],
  deepgram: [
    { id: "nova-3", name: "Nova-3" },
    { id: "nova-2", name: "Nova-2" },
  ],
  // It is asked for them.
  server: [],
};

/** Whether a server at this address runs on this computer. */
export function isOnThisComputer(address: string): boolean {
  const typed = address.trim();
  if (!typed) return false;
  try {
    const { hostname } = new URL(
      typed.includes("://") ? typed : `http://${typed}`,
    );
    return (
      hostname === "localhost" ||
      hostname === "[::1]" ||
      /^127\.\d+\.\d+\.\d+$/.test(hostname)
    );
  } catch {
    return false;
  }
}

/**
 * Whether a recording goes to the chosen service. With "Local only" on, just
 * a server on this computer may have it; the local model does the rest.
 */
export const goesToService = (
  {
    stt,
    speechServer = "",
  }: { stt: { provider: string }; speechServer?: string },
  cloud: boolean,
): boolean =>
  stt.provider !== "local" &&
  (cloud || (stt.provider === "server" && isOnThisComputer(speechServer)));
