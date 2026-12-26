import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { failsWith } from "./testing/expectations";
import { makeZip } from "./testing/makeZip";
import { ZipFile } from "./zip";

const never = new AbortController().signal;
const text = (bytes: Uint8Array | undefined) =>
  bytes && new TextDecoder().decode(bytes);
const megabytes = (count: number) => new Uint8Array(count * 1024 * 1024);

describe("reading a zip archive", () => {
  it("gives files that are deflated or stored", async () => {
    const zip = new ZipFile(
      makeZip({
        "a/un.txt": "été ".repeat(50_000),
        "deux.txt": { content: "stored", stored: true },
        "vide.txt": "",
      }),
    );
    assert.equal(
      text(await zip.read("a/un.txt", never)),
      "été ".repeat(50_000),
    );
    assert.equal(text(await zip.read("deux.txt", never)), "stored");
    assert.equal(text(await zip.read("vide.txt", never)), "");
    assert.equal(await zip.read("trois.txt", never), undefined);
  });

  it("finds a file whose name has the wrong case", async () => {
    const zip = new ZipFile(makeZip({ "OPS/Un.xhtml": "un" }));
    assert.equal(zip.has("ops/un.XHTML"), true);
    assert.equal(text(await zip.read("ops/un.xhtml", never)), "un");
  });

  it("opens an archive with bytes before and after it", async () => {
    const zip = makeZip({ "un.txt": "un" });
    const bytes = new Uint8Array([1, 2, 3, ...zip, ...new Uint8Array(40)]);
    assert.equal(text(await new ZipFile(bytes).read("un.txt", never)), "un");
  });

  it("stops a file that inflates too much, whatever its header says", async () => {
    const zip = new ZipFile(
      makeZip({ "bomb.xml": { content: megabytes(65), announcedBytes: 10 } }),
    );
    await assert.rejects(zip.read("bomb.xml", never), failsWith("tooLarge"));
  });

  it("does not believe a header that announces too much", async () => {
    const zip = new ZipFile(
      makeZip({ "un.txt": { content: "un", announcedBytes: 0xffffffff } }),
    );
    assert.equal(text(await zip.read("un.txt", never)), "un");
  });

  it("counts all that was read, the same file twice included", async () => {
    const zip = new ZipFile(
      makeZip({ a: "a".repeat(400), b: "b".repeat(400) }),
      {
        entryBytes: 500,
        totalBytes: 1_000,
        entries: 10,
      },
    );
    await zip.read("a", never);
    await zip.read("b", never);
    await assert.rejects(zip.read("a", never), failsWith("tooLarge"));
  });

  it("refuses a stored file over the limit", async () => {
    const zip = new ZipFile(
      makeZip({ a: { content: "a".repeat(600), stored: true } }),
      { entryBytes: 500, totalBytes: 1_000, entries: 10 },
    );
    await assert.rejects(zip.read("a", never), failsWith("tooLarge"));
  });

  it("refuses more than 10,000 files", () => {
    const many = (count: number) =>
      makeZip(
        Object.fromEntries(
          Array.from({ length: count }, (_, at) => [
            `${at}`,
            { content: "", stored: true },
          ]),
        ),
      );
    assert.equal(new ZipFile(many(10_000)).has("9999"), true);
    assert.throws(() => new ZipFile(many(10_001)), failsWith("tooLarge"));
  });

  it("says that a file with a password is protected", async () => {
    const zip = new ZipFile(
      makeZip({ "un.txt": { content: "un", encrypted: true } }),
    );
    await assert.rejects(zip.read("un.txt", never), failsWith("protected"));
  });

  it("calls every damage by its name and never hangs", async () => {
    const whole = makeZip({ "un.txt": "été ".repeat(2_000) });
    assert.throws(
      () => new ZipFile(whole.subarray(0, whole.length - 30)),
      failsWith("damaged"),
    );
    assert.throws(() => new ZipFile(new Uint8Array(5)), failsWith("damaged"));
    const broken = whole.slice();
    broken.fill(0xff, 40, 60);
    await assert.rejects(
      new ZipFile(broken).read("un.txt", never),
      failsWith("damaged"),
    );
    // The directory points outside the file.
    const lost = whole.slice();
    new DataView(lost.buffer).setUint32(lost.length - 6, 0xfffffff0, true);
    assert.throws(() => new ZipFile(lost), failsWith("damaged"));
  });

  it("survives any byte being wrong", async () => {
    const whole = makeZip({ "un.txt": "un deux trois ".repeat(20), b: "b" });
    for (let at = 0; at < whole.length; at += 1)
      for (const value of [0, 0xff]) {
        const broken = whole.slice();
        broken[at] = value;
        try {
          await new ZipFile(broken).read("un.txt", never);
        } catch (error) {
          assert.match(
            (error as { code?: string }).code ?? String(error),
            /^(?:damaged|protected|tooLarge)$/,
          );
        }
      }
  });

  it("stops when the import is cancelled", async () => {
    const zip = new ZipFile(makeZip({ a: megabytes(30) }));
    const { signal, abort } = cancelling();
    const reading = zip.read("a", signal);
    setImmediate(abort);
    await assert.rejects(reading, failsWith("cancelled"));
  });
});

function cancelling() {
  const controller = new AbortController();
  return { signal: controller.signal, abort: () => controller.abort() };
}
