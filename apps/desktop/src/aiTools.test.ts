import { strict as assert } from "node:assert";
import { it } from "node:test";
import { aiToolsConfiguration } from "./aiTools";

it("writes a path with backslashes as JSON can read it", () => {
  const program = "C:\\Program Files\\Sonolect\\sonolect_desktop.exe";
  const { mcpServers } = JSON.parse(aiToolsConfiguration(program)) as {
    mcpServers: Record<string, { command: string; args: string[] }>;
  };
  assert.deepEqual(mcpServers.sonolect, { command: program, args: ["--mcp"] });
});
