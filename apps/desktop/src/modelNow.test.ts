import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  cardIsPreparing,
  modelIsLoaded,
  parseModelNow,
  useModelNow,
} from "./modelNow";

afterEach(() => useModelNow.setState({ now: null }));

test("only what the native side can say is taken", () => {
  assert.deepEqual(parseModelNow({ path: "a.bin", state: "onCard" }), {
    path: "a.bin",
    state: "onCard",
  });
  for (const other of [null, undefined, "onCard", {}, { path: "a.bin" }])
    assert.equal(parseModelNow(other), null);
  assert.equal(parseModelNow({ path: "a.bin", state: "asleep" }), null);
});

test("a model that is on its way cannot be freed yet", () => {
  assert.equal(modelIsLoaded(), false);
  for (const [state, preparing, loaded] of [
    ["loading", false, false],
    ["preparing", true, false],
    ["onCard", false, true],
    ["onProcessor", false, true],
  ] as const) {
    useModelNow.setState({ now: { path: "a.bin", state } });
    assert.equal(cardIsPreparing(), preparing, state);
    assert.equal(modelIsLoaded(), loaded, state);
  }
});
