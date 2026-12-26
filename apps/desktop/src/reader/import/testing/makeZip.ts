/** Small zip archives made in memory, good ones and bad ones. Not for the app. */
import { deflateRawSync } from "node:zlib";

export type ZipPart = {
  content: string | Uint8Array;
  /** Kept as it is instead of deflated. */
  stored?: boolean;
  /** The size that the headers announce, when it is a lie. */
  announcedBytes?: number;
  encrypted?: boolean;
};

export function makeZip(
  parts: Record<string, string | Uint8Array | ZipPart>,
): Uint8Array {
  const files: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, value] of Object.entries(parts)) {
    const part =
      typeof value === "string" || value instanceof Uint8Array
        ? { content: value }
        : value;
    const content = Buffer.from(part.content);
    const data = part.stored ? content : deflateRawSync(content);
    const fields = Buffer.alloc(26);
    fields.writeUInt16LE(20, 0);
    fields.writeUInt16LE(part.encrypted ? 0x801 : 0x800, 2);
    fields.writeUInt16LE(part.stored ? 0 : 8, 4);
    fields.writeUInt32LE(data.length, 14);
    fields.writeUInt32LE(part.announcedBytes ?? content.length, 18);
    fields.writeUInt16LE(Buffer.byteLength(name), 22);
    const local = Buffer.concat([
      mark(0x04034b50),
      fields,
      Buffer.from(name),
      data,
    ]);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(offset, 10);
    directory.push(
      Buffer.concat([
        mark(0x02014b50),
        Buffer.from([20, 0]),
        fields.subarray(0, 24),
        Buffer.alloc(2),
        place,
        Buffer.from(name),
      ]),
    );
    files.push(local);
    offset += local.length;
  }
  const names = Buffer.concat(directory);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(directory.length & 0xffff, 4);
  end.writeUInt16LE(directory.length & 0xffff, 6);
  end.writeUInt32LE(names.length, 8);
  end.writeUInt32LE(offset, 12);
  return new Uint8Array(
    Buffer.concat([...files, names, mark(0x06054b50), end]),
  );
}

function mark(value: number): Buffer {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
}
