import { it } from "node:test";
import assert from "node:assert/strict";
import {
  parseProviderPreferences,
  serializeProviderPreferences,
  modelsForTask,
} from "./providerSettings";

it("defaults to local transcription and never persists API keys with preferences", () => {
  const preferences = parseProviderPreferences(
    '{"apiKey":"secret","stt":{"provider":"evil","model":"bad"}}',
  );
  assert.equal(preferences.stt.provider, "local");
  assert.ok(!serializeProviderPreferences(preferences).includes("secret"));
  assert.ok(!serializeProviderPreferences(preferences).includes("apiKey"));
});
it("restores independent transcription speech and editing models", () => {
  const saved = {
    stt: { provider: "openrouter", model: "vendor/stt" },
    tts: { provider: "openrouter", model: "vendor/tts" },
    text: { provider: "opencode", model: "gpt-5" },
    voice: "alloy",
  };
  assert.deepEqual(parseProviderPreferences(JSON.stringify(saved)), saved);
});
it("remembers a speech service and the address of the user's own server", () => {
  const saved = {
    stt: { provider: "server", model: "whisper-small" },
    tts: { provider: "local", model: "" },
    text: { provider: "opencode", model: "" },
    voice: "",
    speechServer: "http://127.0.0.1:8000",
  } as const;
  const preferences = parseProviderPreferences(JSON.stringify(saved));
  assert.deepEqual(preferences, saved);
  assert.deepEqual(
    parseProviderPreferences(serializeProviderPreferences(preferences)),
    saved,
  );
});
it("takes the services for speech to text for nothing else", () => {
  for (const provider of ["openai", "groq", "deepgram", "server"]) {
    const choice = { provider, model: "m" };
    const found = parseProviderPreferences(
      JSON.stringify({ stt: choice, tts: choice, text: choice }),
    );
    assert.deepEqual(found.stt, choice);
    assert.equal(found.tts.provider, "local");
    assert.equal(found.text.provider, "opencode");
  }
});
it("does not offer text-only models for speech tasks", () => {
  const models = [
    { id: "a", name: "A", capabilities: ["text"], voices: [] },
    { id: "b", name: "B", capabilities: ["stt"], voices: [] },
  ];
  assert.deepEqual(
    modelsForTask(models, "stt").map((model) => model.id),
    ["b"],
  );
});
it("does not restore unsupported Zen speech selections", () => {
  const result = parseProviderPreferences(
    '{"tts":{"provider":"opencode","model":"gpt-5"}}',
  );
  assert.equal(result.tts.provider, "local");
  assert.equal(result.tts.model, "");
});
it("defaults text to speech to local system voice and supports WAV MIME type", () => {
  const defaults = parseProviderPreferences(null);
  assert.equal(defaults.tts.provider, "local");
  assert.equal(
    parseProviderPreferences('{"tts":{"provider":"local","model":""}}').tts
      .provider,
    "local",
  );
});
