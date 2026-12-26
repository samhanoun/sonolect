import { ImportError } from "./errors";
import { orCancelled, stopIfCancelled } from "./steps";

/** A small file can inflate to anything, so what comes out is what counts. */
export type ZipLimits = {
  entryBytes: number;
  totalBytes: number;
  entries: number;
};

const LIMITS: ZipLimits = {
  entryBytes: 64 * 1024 * 1024,
  totalBytes: 256 * 1024 * 1024,
  entries: 10_000,
};

const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_ENTRY = 0x04034b50;

/** Compressed bytes given at once: each can become a thousand. */
const INPUT_CHUNK = 16 * 1024;

type Entry = {
  method: number;
  encrypted: boolean;
  compressedBytes: number;
  offset: number;
};

/** Reads single files of a zip archive (.docx, .epub) kept in memory. */
export class ZipFile {
  private readonly bytes: Uint8Array;
  private readonly view: DataView;
  private readonly limits: ZipLimits;
  private readonly entries = new Map<string, Entry>();
  /** For archives whose own links get the case of a name wrong. */
  private readonly lowerCase = new Map<string, string>();
  private inflatedBytes = 0;

  constructor(bytes: Uint8Array, limits: ZipLimits = LIMITS) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.limits = limits;
    try {
      this.readDirectory();
    } catch (error) {
      if (error instanceof ImportError) throw error;
      // An offset outside the file.
      throw new ImportError("damaged");
    }
  }

  has(name: string): boolean {
    return this.find(name) !== undefined;
  }

  /** The content of a file, or undefined when the archive has none. */
  async read(
    name: string,
    signal: AbortSignal,
  ): Promise<Uint8Array | undefined> {
    const entry = this.find(name);
    if (!entry) return undefined;
    if (entry.encrypted) throw new ImportError("protected");
    const data = this.compressedData(entry);
    if (entry.method === 0) {
      this.count(data.length, data.length);
      return data;
    }
    if (entry.method !== 8) throw new ImportError("damaged");
    return this.inflate(data, signal);
  }

  private find(name: string): Entry | undefined {
    return (
      this.entries.get(name) ??
      this.entries.get(this.lowerCase.get(name.toLowerCase()) ?? "")
    );
  }

  private readDirectory() {
    const end = this.findEnd();
    const size = this.view.getUint32(end + 12, true);
    const offset = this.view.getUint32(end + 16, true);
    // Bytes put before the archive move every offset by as much.
    const shift = end - size - offset;
    if (shift < 0) throw new ImportError("damaged");
    let at = offset + shift;
    while (at < end && this.view.getUint32(at, true) === DIRECTORY_ENTRY) {
      if (this.entries.size >= this.limits.entries)
        throw new ImportError("tooLarge");
      const nameLength = this.view.getUint16(at + 28, true);
      const name = new TextDecoder().decode(
        this.bytes.subarray(at + 46, at + 46 + nameLength),
      );
      this.entries.set(name, {
        method: this.view.getUint16(at + 10, true),
        encrypted: (this.view.getUint16(at + 8, true) & 1) === 1,
        compressedBytes: this.view.getUint32(at + 20, true),
        offset: this.view.getUint32(at + 42, true) + shift,
      });
      this.lowerCase.set(name.toLowerCase(), name);
      at +=
        46 +
        nameLength +
        this.view.getUint16(at + 30, true) +
        this.view.getUint16(at + 32, true);
    }
  }

  /** The end record, before a comment of 65,535 bytes at most. */
  private findEnd(): number {
    const last = this.bytes.length - 22;
    for (let at = last; at >= 0 && at >= last - 65_535; at -= 1)
      if (this.view.getUint32(at, true) === END_OF_DIRECTORY) return at;
    throw new ImportError("damaged");
  }

  private compressedData(entry: Entry): Uint8Array {
    const { offset, compressedBytes } = entry;
    if (
      offset + 30 > this.bytes.length ||
      this.view.getUint32(offset, true) !== LOCAL_ENTRY
    )
      throw new ImportError("damaged");
    const start =
      offset +
      30 +
      this.view.getUint16(offset + 26, true) +
      this.view.getUint16(offset + 28, true);
    if (start + compressedBytes > this.bytes.length)
      throw new ImportError("damaged");
    return this.bytes.subarray(start, start + compressedBytes);
  }

  private async inflate(
    data: Uint8Array,
    signal: AbortSignal,
  ): Promise<Uint8Array> {
    const reader = inflated(data).getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for (;;) {
        stopIfCancelled(signal);
        const { done, value } = await orCancelled(reader.read(), signal);
        if (done) break;
        size += value.length;
        this.count(value.length, size);
        chunks.push(value);
      }
    } catch (error) {
      reader.cancel().catch(() => undefined);
      throw error instanceof ImportError ? error : new ImportError("damaged");
    }
    return joinChunks(chunks, size);
  }

  /** Stops as soon as there is too much, whatever the headers announced. */
  private count(added: number, entrySize: number) {
    this.inflatedBytes += added;
    if (
      entrySize > this.limits.entryBytes ||
      this.inflatedBytes > this.limits.totalBytes
    )
      throw new ImportError("tooLarge");
  }
}

function inflated(data: Uint8Array): ReadableStream<Uint8Array> {
  let inflater: DecompressionStream;
  try {
    inflater = new DecompressionStream("deflate-raw");
  } catch {
    // The web engine of macOS 12 and older.
    throw new ImportError("unsupported");
  }
  let at = 0;
  const source = new ReadableStream<BufferSource>({
    pull(controller) {
      if (at >= data.length) {
        controller.close();
        return;
      }
      // A copy: the stream may keep what it is given.
      controller.enqueue(data.slice(at, at + INPUT_CHUNK));
      at += INPUT_CHUNK;
    },
  });
  return source.pipeThrough(inflater);
}

function joinChunks(chunks: readonly Uint8Array[], size: number): Uint8Array {
  const joined = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    joined.set(chunk, at);
    at += chunk.length;
  }
  return joined;
}
