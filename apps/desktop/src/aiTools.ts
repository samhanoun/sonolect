import { nativeProviderCall } from "./providerSettings";

/** Whether AI tools on this computer may read the library. */
export type AiToolsSettings = {
  enabled: boolean;
  /** Whether what was dictated into other apps can be read too. */
  dictations: boolean;
};

export type AiToolsState = AiToolsSettings & {
  /** The program an AI tool starts to talk to Sonolect. */
  program: string;
  /** The last requests, the newest first. */
  used: { atMs: number; client: string; tool: string }[];
};

export const loadAiTools = () =>
  nativeProviderCall<AiToolsState>("ai_tools_state");

export const saveAiTools = ({ enabled, dictations }: AiToolsSettings) =>
  nativeProviderCall<AiToolsState>("set_ai_tools", {
    settings: { enabled, dictations },
  });

/** What most AI tools want in their configuration file. */
export function aiToolsConfiguration(program: string): string {
  return JSON.stringify(
    { mcpServers: { sonolect: { command: program, args: ["--mcp"] } } },
    null,
    2,
  );
}
