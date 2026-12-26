import assert from "node:assert/strict";
import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  sign,
} from "node:crypto";
import { describe, it } from "node:test";
import { updateManifest } from "./update-manifest.mjs";

const pack = (...lines) =>
  Buffer.from(`${lines.join("\n")}\n`).toString("base64");

/** Signs as `tauri signer sign` does, with a key that lives for this test. */
function signer() {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const id = randomBytes(8);
  const raw = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
  return {
    publicKey: pack(
      "untrusted comment: minisign public key",
      Buffer.concat([Buffer.from("Ed"), id, raw]).toString("base64"),
    ),
    sign(file, version) {
      const hash = createHash("blake2b512").update(file).digest();
      const own = sign(null, hash, privateKey);
      const trusted = `timestamp:1700000000\tfile:setup.exe\tversion:${version}`;
      const whole = sign(
        null,
        Buffer.concat([own, Buffer.from(trusted)]),
        privateKey,
      );
      return pack(
        "untrusted comment: signature from tauri secret key",
        Buffer.concat([Buffer.from("ED"), id, own]).toString("base64"),
        `trusted comment: ${trusted}`,
        whole.toString("base64"),
      );
    },
  };
}

const NAME = "Sonolect_0.2.0_x64-setup.exe";
const mine = signer();
const installer = Buffer.from("the installer");

function manifest(change = {}, files = {}) {
  const all = {
    [NAME]: installer,
    [`${NAME}.sig`]: mine.sign(installer, "0.2.0"),
    "SHA256SUMS.txt": "",
    ...files,
  };
  return updateManifest({
    files: Object.keys(all).filter((name) => all[name] !== undefined),
    read: (name) => Buffer.from(all[name]),
    tag: "v0.2.0",
    repo: "example/app",
    publicKey: mine.publicKey,
    appVersion: "0.2.0",
    notes: "Faster.\n",
    now: new Date("2026-11-20T10:00:00Z"),
    ...change,
  });
}

describe("the description of an update", () => {
  it("names the version, the packages and their signatures", () => {
    const { platforms, ...rest } = manifest();
    assert.deepEqual(rest, {
      version: "0.2.0",
      notes: "Faster.",
      pub_date: "2026-11-20T10:00:00.000Z",
    });
    assert.deepEqual(Object.keys(platforms), [
      "windows-x86_64-nsis",
      "windows-x86_64",
    ]);
    assert.equal(
      platforms["windows-x86_64"].url,
      `https://github.com/example/app/releases/download/v0.2.0/${NAME}`,
    );
  });

  it("keeps the two kinds of installer apart", () => {
    const msi = "Sonolect_0.2.0_x64_en-US.msi";
    const { platforms } = manifest(
      {},
      { [msi]: "msi", [`${msi}.sig`]: mine.sign("msi", "0.2.0") },
    );
    assert.match(platforms["windows-x86_64-msi"].url, /\.msi$/);
    assert.match(platforms["windows-x86_64"].url, /setup\.exe$/);
  });

  it("refuses what no app would install", () => {
    const signature = (by, file, version) => ({
      [`${NAME}.sig`]: by.sign(file, version),
    });
    assert.throws(
      () => manifest({}, signature(signer(), installer, "0.2.0")),
      /by another key/,
    );
    assert.throws(
      () => manifest({}, signature(mine, "something else", "0.2.0")),
      /does not fit the file/,
    );
    assert.throws(
      () => manifest({}, signature(mine, installer, "0.1.0")),
      /not for version 0\.2\.0/,
    );
    assert.throws(
      () => manifest({}, { [`${NAME}.sig`]: undefined }),
      /has no signature/,
    );
    assert.throws(() => manifest({ appVersion: "0.1.0" }), /not the version/);
    assert.throws(() => manifest({}, { [NAME]: undefined }), /no package/);
  });
});
