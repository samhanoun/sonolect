import { strict as assert } from "node:assert";
import { after, before, describe, it } from "node:test";
import { practiceField, practiseIn } from "./practice";

describe("the field to practise in", () => {
  const document = Object.getOwnPropertyDescriptor(globalThis, "document");
  let focused = true;
  before(() =>
    Object.defineProperty(globalThis, "document", {
      value: { hasFocus: () => focused },
      configurable: true,
    }),
  );
  after(() => {
    if (document) Object.defineProperty(globalThis, "document", document);
    else Reflect.deleteProperty(globalThis, "document");
  });

  it("takes a dictation only while Sonolect is in front", () => {
    const take = () => undefined;
    assert.equal(practiceField(), undefined);
    const stop = practiseIn(take);
    assert.equal(practiceField(), take);
    focused = false;
    assert.equal(practiceField(), undefined);
    focused = true;
    stop();
    assert.equal(practiceField(), undefined);
  });

  it("is not ended by the one before it", () => {
    const first = practiseIn(() => undefined);
    const take = () => undefined;
    const second = practiseIn(take);
    first();
    assert.equal(practiceField(), take);
    second();
  });
});
