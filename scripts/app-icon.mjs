// Draws the icon of the desktop app: a voice, as three bars, that ends in the
// full stop of the wordmark "sonolect.".
//
//   node scripts/app-icon.mjs            writes icon.ico and icon.png
//
// Each size is drawn on its own pixels, not scaled from a larger one: at 16
// pixels, a bar between two pixels is a grey smear.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";

const INK = [13, 17, 15];
// Around the lime of the app (#d4f27a): lighter at the head and deeper at the
// foot, so that the tile has an edge on a white title bar too.
const TOP = [221, 247, 142];
const FOOT = [197, 233, 95];

/** Width of a bar, gap, width of the full stop, in pixels, for each size. */
const GRID = {
  16: [2, 1, 3],
  20: [3, 1, 4],
  24: [3, 2, 4],
  28: [4, 2, 5],
  30: [4, 2, 6],
  32: [4, 2, 6],
  36: [4, 3, 7],
  40: [5, 3, 7],
  42: [5, 3, 8],
  48: [6, 4, 8],
  54: [7, 4, 9],
  56: [7, 4, 9],
  60: [7, 5, 10],
  64: [8, 5, 11],
  72: [9, 5, 12],
  80: [10, 6, 14],
  84: [10, 6, 14],
  96: [12, 7, 17],
  108: [13, 8, 17],
  120: [15, 8, 21],
  128: [16, 9, 21],
  144: [18, 10, 24],
  256: [32, 18, 42],
  512: [64, 36, 84],
};

/** What Windows asks for from 100 to 300 %: title bar, taskbar, desktop, tiles. */
export const ICO_SIZES = Object.keys(GRID)
  .map(Number)
  .filter((size) => size <= 256);
export const PNG_SIZE = 512;

const even = (value) => 2 * Math.round(value / 2);

/** Round ends need room: under four pixels they are only grey corners. */
function roundness(width) {
  if (width < 3) return 0;
  return width === 3 ? 1 : width / 2;
}

/** The shapes of one size, each a rectangle with round corners. */
function shapes(size) {
  const [bar, gap, stop] = GRID[size];
  const heights = [0.38, 0.72, 0.5].map((part) => even(part * size));
  // One pixel cannot be shared: it goes to the left, the heavy side.
  const left = Math.ceil((size - 3 * (bar + gap) - stop) / 2);
  const bars = heights.map((height, index) => ({
    x: left + index * (bar + gap),
    y: (size - height) / 2,
    width: bar,
    height,
    radius: roundness(bar),
  }));
  return [
    ...bars,
    {
      x: left + 3 * (bar + gap),
      y: (size + heights[2]) / 2 - stop,
      width: stop,
      height: stop,
      radius: roundness(stop),
    },
  ];
}

/** How much of the pixel around (x, y) a shape covers, from 0 to 1. */
function covered(shape, x, y) {
  const { width, height, radius } = shape;
  const dx = Math.abs(x - shape.x - width / 2) - width / 2 + radius;
  const dy = Math.abs(y - shape.y - height / 2) - height / 2 + radius;
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const distance = outside + Math.min(Math.max(dx, dy), 0) - radius;
  return Math.min(Math.max(0.5 - distance, 0), 1);
}

/** The icon in one size, as RGBA. */
export function draw(size) {
  const tile = { x: 0, y: 0, width: size, height: size, radius: size * 0.225 };
  const marks = shapes(size);
  const rgba = Buffer.alloc(size * size * 4);
  for (let row = 0; row < size; row += 1) {
    const down = (row + 0.5) / size;
    for (let column = 0; column < size; column += 1) {
      const [x, y] = [column + 0.5, row + 0.5];
      const ink = Math.max(...marks.map((mark) => covered(mark, x, y)));
      const at = (row * size + column) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        const lime = TOP[channel] + (FOOT[channel] - TOP[channel]) * down;
        rgba[at + channel] = Math.round(lime + (INK[channel] - lime) * ink);
      }
      rgba[at + 3] = Math.round(covered(tile, x, y) * 255);
    }
  }
  return rgba;
}

const CRC = Array.from({ length: 256 }, (_, start) => {
  let value = start;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  let crc = 0xffffffff;
  for (const byte of body) crc = CRC[(crc ^ byte) & 255] ^ (crc >>> 8);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, body.length + 4);
  return out;
}

const PNG_START = Buffer.from("\x89PNG\r\n\x1a\n", "latin1");

export function toPng(rgba, size) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6], 8);
  const lines = Buffer.alloc(size * (size * 4 + 1));
  for (let row = 0; row < size; row += 1) {
    rgba.copy(
      lines,
      row * (size * 4 + 1) + 1,
      row * size * 4,
      (row + 1) * size * 4,
    );
  }
  return Buffer.concat([
    PNG_START,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(lines, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** The pixels of a picture that `toPng` wrote. */
export function fromPng(png) {
  const size = png.readUInt32BE(16);
  const lines = inflateSync(png.subarray(41, 41 + png.readUInt32BE(33)));
  const rgba = Buffer.alloc(size * size * 4);
  for (let row = 0; row < size; row += 1) {
    const start = row * (size * 4 + 1) + 1;
    lines.copy(rgba, row * size * 4, start, start + size * 4);
  }
  return { size, rgba };
}

export function toIco(pictures) {
  const header = Buffer.alloc(6 + 16 * pictures.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pictures.length, 4);
  let offset = header.length;
  pictures.forEach(({ size, png }, index) => {
    const at = 6 + 16 * index;
    // 256 is written as 0.
    header.set([size & 255, size & 255], at);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...pictures.map(({ png }) => png)]);
}

/** The pictures in an icon file. */
export function fromIco(ico) {
  return Array.from({ length: ico.readUInt16LE(4) }, (_, index) => {
    const at = 6 + 16 * index;
    const start = ico.readUInt32LE(at + 12);
    return fromPng(ico.subarray(start, start + ico.readUInt32LE(at + 8)));
  });
}

const FOLDER = new URL("../apps/desktop/src-tauri/icons/", import.meta.url);

export const committed = () => ({
  ico: readFileSync(new URL("icon.ico", FOLDER)),
  png: readFileSync(new URL("icon.png", FOLDER)),
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const picture = (size) => ({ size, png: toPng(draw(size), size) });
  writeFileSync(new URL("icon.ico", FOLDER), toIco(ICO_SIZES.map(picture)));
  writeFileSync(new URL("icon.png", FOLDER), picture(PNG_SIZE).png);
}
