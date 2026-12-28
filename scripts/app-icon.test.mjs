import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  committed,
  draw,
  fromIco,
  fromPng,
  ICO_SIZES,
  PNG_SIZE,
} from "./app-icon.mjs";

const pixel = (rgba, size, x, y) => [
  ...rgba.subarray((y * size + x) * 4, (y * size + x) * 4 + 4),
];
const isInk = ([red, green, blue]) => red < 20 && green < 24 && blue < 20;

describe("the icon of the desktop app", () => {
  // The pixels, not the bytes: another Node can pack the same picture otherwise.
  it("is what the script draws", () => {
    const { ico, png } = committed();
    const pictures = fromIco(ico);
    assert.deepEqual(
      pictures.map(({ size }) => size),
      ICO_SIZES,
    );
    for (const { size, rgba } of [...pictures, fromPng(png)]) {
      assert.ok(rgba.equals(draw(size)), `${size} pixels`);
    }
    assert.equal(fromPng(png).size, PNG_SIZE);
  });

  it("has sharp bars and a full stop in every size", () => {
    for (const size of ICO_SIZES) {
      const rgba = draw(size);
      // Through the middle: lime and ink, and nothing between them.
      const middle = Array.from({ length: size }, (_, x) =>
        pixel(rgba, size, x, size / 2),
      );
      const runs = middle
        .map((colour) => (isInk(colour) ? "#" : "."))
        .join("")
        .match(/#+/g);
      assert.equal(runs?.length, 3, `${size} pixels: ${runs}`);
      assert.equal(new Set(runs).size, 1, `${size} pixels: ${runs}`);
      const mixed = middle.filter(
        (colour) => !isInk(colour) && colour[0] < 190,
      );
      assert.deepEqual(mixed, [], `${size} pixels`);
      // Room on both sides, and clear corners.
      assert.ok(!isInk(middle[1]) && !isInk(middle[size - 2]));
      assert.ok(pixel(rgba, size, 0, 0)[3] < 128, `${size} pixels`);
    }
  });
});
