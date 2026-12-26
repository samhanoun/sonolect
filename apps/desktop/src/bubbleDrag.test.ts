import { strict as assert } from "node:assert";
import { beforeEach, describe, it } from "node:test";
import { watchDrag } from "./bubbleDrag";

/** The page as far as a drag is concerned. */
class FakePage extends EventTarget {
  captured: number[] = [];
  classes = new Set<string>();
  document = {
    documentElement: {
      setPointerCapture: (id: number) => this.captured.push(id),
      classList: {
        add: (name: string) => this.classes.add(name),
        remove: (name: string) => this.classes.delete(name),
      },
    } as unknown as HTMLElement,
  };

  send(type: string, x = 0, y = 0, more: object = {}) {
    const event = Object.assign(new Event(type, { cancelable: true }), {
      screenX: x,
      screenY: y,
      button: 0,
      buttons: 1,
      pointerType: "mouse",
      pointerId: 3,
      ...more,
    });
    this.dispatchEvent(event);
    return event;
  }
}

describe("bubble: dragging it", () => {
  let page = new FakePage();
  let said: string[] = [];
  let stop = () => {};

  beforeEach(() => {
    page = new FakePage();
    said = [];
    stop = watchDrag(page as never, (action) => said.push(action));
  });

  it("takes a hand that shakes for a click", () => {
    page.send("pointerdown", 100, 100);
    page.send("pointermove", 102, 101);
    page.send("pointerup", 102, 101);
    assert.equal(page.send("click").defaultPrevented, false);
    assert.deepEqual(said, []);
    assert.deepEqual(page.captured, []);
  });

  it("drags, and swallows the click after it but not the next one", async () => {
    page.send("pointerdown", 100, 100);
    page.send("pointermove", 104, 100);
    page.send("pointermove", 300, 100);
    assert.deepEqual(said, ["drag"]);
    assert.deepEqual(page.captured, [3]);
    assert.ok(page.classes.has("is-dragged"));
    page.send("pointerup", 300, 100);
    page.send("lostpointercapture");
    assert.equal(page.send("click").defaultPrevented, true);
    assert.deepEqual(said, ["drag", "drop"]);
    assert.equal(page.classes.size, 0);
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(page.send("click").defaultPrevented, false);
  });

  it("puts the bubble back when the system takes the pointer away", () => {
    page.send("pointerdown");
    page.send("pointermove", 20, 20);
    page.send("pointercancel");
    page.send("pointermove", 90, 90);
    assert.deepEqual(said, ["drag", "drag-cancel"]);

    // The window goes in the middle of a drag.
    page.send("pointerdown");
    page.send("pointermove", 20, 20);
    stop();
    assert.deepEqual(said, ["drag", "drag-cancel", "drag", "drag-cancel"]);
    page.send("pointerdown");
    page.send("pointermove", 20, 20);
    assert.equal(said.length, 4);
  });

  it("is for the left button of a mouse or a pen", () => {
    page.send("pointerdown", 0, 0, { button: 2 });
    page.send("pointermove", 50, 0, { buttons: 2 });
    page.send("pointerdown", 0, 0, { pointerType: "touch" });
    page.send("pointermove", 50, 0, { pointerType: "touch" });
    // Let go outside the window: the next move is none.
    page.send("pointerdown");
    page.send("pointermove", 50, 0, { buttons: 0 });
    page.send("pointermove", 90, 0);
    assert.deepEqual(said, []);
  });
});
