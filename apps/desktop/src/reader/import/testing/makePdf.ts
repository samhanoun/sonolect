/** Small PDF files made in memory, with text at exact places. Not for the app. */
import { createHash } from "node:crypto";

export type PdfText = {
  x: number;
  y: number;
  text: string;
  size?: number;
  /** Quarter turns against the clock. */
  turn?: 0 | 1 | 2 | 3;
};

export type PdfSource = {
  pages: PdfText[][];
  width?: number;
  height?: number;
  info?: Record<string, string>;
  language?: string;
  /** Pages from 1, `top` in points from the bottom. */
  outline?: { title: string; page: number; top?: number }[];
  password?: string;
};

/** Every letter is half as wide as it is high. */
export const LETTER_WIDTH = 0.5;

/** The lines of a paragraph with both sides straight, but for the last one. */
export function justified(
  text: string,
  place: {
    x: number;
    y: number;
    width: number;
    size?: number;
    indent?: number;
  },
): PdfText[] {
  const { x, y, width, size = 10, indent = 0 } = place;
  const lines: string[][] = [[]];
  let room = width - indent;
  for (const word of text.split(" ")) {
    const needed = (word.length + 1) * size * LETTER_WIDTH;
    if (needed > room + size * LETTER_WIDTH && lines.at(-1)!.length > 0) {
      lines.push([]);
      room = width;
    }
    lines.at(-1)!.push(word);
    room -= needed;
  }
  return lines.flatMap((words, at) => {
    const start = at === 0 ? x + indent : x;
    const letters = words.join("").length * size * LETTER_WIDTH;
    const space =
      at === lines.length - 1 || words.length === 1
        ? size * LETTER_WIDTH
        : (x + width - start - letters) / (words.length - 1);
    let left = start;
    return words.map((word) => {
      const piece = { x: left, y: y - at * size * 1.2, text: word, size };
      left += word.length * size * LETTER_WIDTH + space;
      return piece;
    });
  });
}

export function makePdf(source: PdfSource): Uint8Array {
  const { pages, width = 400, height = 600, info = {}, outline = [] } = source;
  const letters = new Letters();
  const contents = pages.map((texts) =>
    texts.map((text) => drawText(text, letters)).join("\n"),
  );
  const objects: (string | { dictionary: string; stream: string })[] = [];
  const add = (object: (typeof objects)[number]) => objects.push(object);
  // The numbers of the objects, in the order they are added.
  const firstPage = 6;
  const pageNumber = (page: number) => firstPage + (page - 1) * 2;
  const outlineRoot = firstPage + pages.length * 2;
  add(
    `<</Type/Catalog/Pages 2 0 R${source.language ? `/Lang ${textString(source.language)}` : ""}${outline.length > 0 ? `/Outlines ${outlineRoot} 0 R` : ""}>>`,
  );
  add(
    `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, at) => `${pageNumber(at + 1)} 0 R`).join(" ")}]>>`,
  );
  add(letters.font(4));
  add({ dictionary: "", stream: letters.toUnicode() });
  add(
    `<<${Object.entries(info)
      .map(([name, value]) => `/${name} ${textString(value)}`)
      .join("")}>>`,
  );
  contents.forEach((stream, at) => {
    add(
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${width} ${height}]/Contents ${pageNumber(at + 1) + 1} 0 R/Resources<</Font<</F 3 0 R>>>>>>`,
    );
    add({ dictionary: "", stream });
  });
  if (outline.length > 0) {
    const item = (at: number) => outlineRoot + 1 + at;
    add(
      `<</Type/Outlines/First ${item(0)} 0 R/Last ${item(outline.length - 1)} 0 R/Count ${outline.length}>>`,
    );
    outline.forEach(({ title, page, top = height }, at) =>
      add(
        `<</Title ${textString(title)}/Parent ${outlineRoot} 0 R/Dest[${pageNumber(page)} 0 R/XYZ 0 ${top} 0]${at > 0 ? `/Prev ${item(at - 1)} 0 R` : ""}${at < outline.length - 1 ? `/Next ${item(at + 1)} 0 R` : ""}>>`,
      ),
    );
  }
  return writeFile(objects, source.password);
}

/** One font for every character used: its codes are given out as they come. */
class Letters {
  private readonly codes = new Map<string, number>();

  encode(text: string): string {
    return Array.from(text, (letter) => {
      const code = this.codes.get(letter) ?? this.codes.size + 1;
      if (code > 255) throw new Error("Too many different characters.");
      this.codes.set(letter, code);
      return hex(code, 2);
    }).join("");
  }

  font(toUnicode: number): string {
    const last = this.codes.size;
    const widths = Array.from({ length: last }, () => LETTER_WIDTH * 1000);
    const names = Array.from({ length: last }, (_, at) => `/g${at + 1}`);
    return `<</Type/Font/Subtype/Type1/BaseFont/Reader/FirstChar 1/LastChar ${last}/Widths[${widths.join(" ")}]/Encoding<</Type/Encoding/Differences[1 ${names.join("")}]>>/ToUnicode ${toUnicode} 0 R>>`;
  }

  toUnicode(): string {
    const lines = [...this.codes].map(([letter, code]) => {
      const units = Array.from({ length: letter.length }, (_, at) =>
        hex(letter.charCodeAt(at), 4),
      );
      return `1 beginbfchar <${hex(code, 2)}> <${units.join("")}> endbfchar`;
    });
    return `/CIDInit /ProcSet findresource begin begincmap
1 begincodespacerange <00> <FF> endcodespacerange
${lines.join("\n")}
endcmap end`;
  }
}

const TURNS = ["1 0 0 1", "0 1 -1 0", "-1 0 0 -1", "0 -1 1 0"] as const;

function drawText(piece: PdfText, letters: Letters): string {
  const { x, y, text, size = 10, turn = 0 } = piece;
  return `BT /F ${size} Tf ${TURNS[turn]} ${x.toFixed(2)} ${y.toFixed(2)} Tm <${letters.encode(text)}> Tj ET`;
}

function hex(value: number, length: number): string {
  return value.toString(16).padStart(length, "0");
}

/** A string for titles and properties, in UTF-16. */
function textString(text: string): string {
  const units = Array.from({ length: text.length }, (_, at) =>
    hex(text.charCodeAt(at), 4),
  );
  return `<feff${units.join("")}>`;
}

function writeFile(
  objects: (string | { dictionary: string; stream: string })[],
  password: string | undefined,
): Uint8Array {
  const lock = password === undefined ? undefined : new Lock(password);
  let file = "%PDF-1.4\n";
  const places: number[] = [];
  const write = (number: number, body: string) => {
    places.push(file.length);
    file += `${number} 0 obj\n${body}\nendobj\n`;
  };
  objects.forEach((object, at) => {
    const number = at + 1;
    const locked = (bytes: Buffer) => lock?.apply(bytes, number) ?? bytes;
    if (typeof object === "string") {
      write(
        number,
        object.replace(
          /(?<!<)<([0-9a-f]+)>/g,
          (_, digits: string) =>
            `<${locked(Buffer.from(digits, "hex")).toString("hex")}>`,
        ),
      );
      return;
    }
    const data = locked(Buffer.from(object.stream, "latin1"));
    write(
      number,
      `<<${object.dictionary}/Length ${data.length}>>stream\n${data.toString("latin1")}\nendstream`,
    );
  });
  if (lock) write(objects.length + 1, lock.dictionary);
  const start = file.length;
  const count = places.length + 1;
  file += `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (const place of places)
    file += `${String(place).padStart(10, "0")} 00000 n \n`;
  const id = lock
    ? `/Encrypt ${objects.length + 1} 0 R/ID[<${ID}><${ID}>]`
    : "";
  file += `trailer<</Size ${count}/Root 1 0 R/Info 5 0 R${id}>>\nstartxref\n${start}\n%%EOF`;
  return new Uint8Array(Buffer.from(file, "latin1"));
}

const ID = "000102030405060708090a0b0c0d0e0f";
const PADDING = Buffer.from(
  "28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a",
  "hex",
);

/** The first protection PDF had: 40 bits, enough to ask for a password. */
class Lock {
  private readonly key: Buffer;
  readonly dictionary: string;

  constructor(password: string) {
    const padded = Buffer.concat([Buffer.from(password), PADDING]).subarray(
      0,
      32,
    );
    const owner = rc4(md5(padded).subarray(0, 5), padded);
    const permissions = Buffer.from("fcffffff", "hex");
    this.key = md5(
      Buffer.concat([padded, owner, permissions, Buffer.from(ID, "hex")]),
    ).subarray(0, 5);
    const user = rc4(this.key, PADDING);
    this.dictionary = `<</Filter/Standard/V 1/R 2/P -4/O<${owner.toString("hex")}>/U<${user.toString("hex")}>>>`;
  }

  apply(bytes: Buffer, object: number): Buffer {
    const place = Buffer.from([object & 0xff, object >> 8, 0, 0, 0]);
    return rc4(md5(Buffer.concat([this.key, place])).subarray(0, 10), bytes);
  }
}

function md5(bytes: Buffer): Buffer {
  return createHash("md5").update(bytes).digest();
}

/** Node leaves this old cipher out. */
function rc4(key: Buffer, bytes: Buffer): Buffer {
  const state = Array.from({ length: 256 }, (_, at) => at);
  let b = 0;
  const swap = (at: number, other: number) => {
    [state[at], state[other]] = [state[other]!, state[at]!];
  };
  for (let at = 0; at < 256; at += 1) {
    b = (b + state[at]! + key[at % key.length]!) & 0xff;
    swap(at, b);
  }
  let a = 0;
  b = 0;
  return bytes.map((byte) => {
    a = (a + 1) & 0xff;
    b = (b + state[a]!) & 0xff;
    swap(a, b);
    return byte ^ state[(state[a]! + state[b]!) & 0xff]!;
  }) as Buffer;
}
