import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  goesToService,
  isOnThisComputer,
  isSpeechService,
} from "./speechServices";

describe("where a recording goes", () => {
  const to = (provider: string, speechServer?: string) => ({
    stt: { provider },
    ...(speechServer === undefined ? {} : { speechServer }),
  });

  it("asks a service only when online processing is allowed", () => {
    for (const provider of ["openrouter", "openai", "groq", "deepgram"]) {
      assert.equal(goesToService(to(provider), true), true);
      assert.equal(goesToService(to(provider), false), false);
    }
    assert.equal(goesToService(to("local"), true), false);
  });

  it("may always ask a server on this computer", () => {
    assert.equal(goesToService(to("server", "localhost:8000"), false), true);
    assert.equal(goesToService(to("server", "10.0.0.5:8000"), false), false);
    assert.equal(goesToService(to("server", "10.0.0.5:8000"), true), true);
    assert.equal(goesToService(to("server"), false), false);
    // The address of a server that is not the one chosen.
    assert.equal(goesToService(to("openai", "localhost:8000"), false), false);
  });

  it("knows this computer by its addresses", () => {
    for (const address of [
      "localhost",
      "LOCALHOST:8000/v1",
      " http://127.0.0.1:8000 ",
      "127.5.5.5",
      "http://[::1]:8000",
    ])
      assert.equal(isOnThisComputer(address), true, address);
    for (const address of [
      "",
      "http://",
      "localhost.example.com",
      "127.0.0.1.example.com",
      "192.168.1.5:8000",
      "https://speech.example.com",
    ])
      assert.equal(isOnThisComputer(address), false, address);
  });

  it("tells the services for speech alone from the others", () => {
    assert.equal(isSpeechService("groq"), true);
    assert.equal(isSpeechService("openrouter"), false);
    assert.equal(isSpeechService("local"), false);
  });
});
