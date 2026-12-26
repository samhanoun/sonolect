#!/usr/bin/env node
/**
 * Writes `latest.json`, by which an installed Sonolect finds its update.
 *
 *   node scripts/update-manifest.mjs <folder> <tag> <owner/repo> [notes file]
 *
 * The folder holds the installers of the release, each with the `.sig` file
 * that `tauri build` wrote next to it. Every signature is checked here as the
 * app checks it: with the public key in tauri.conf.json, and for exactly this
 * version. A release that no app could install fails now, not at the users.
 */
import { createHash, createPublicKey, verify } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** The packages that can take the place of a version, and for whom. */
const PACKAGES = [
  { end: "-setup.exe", targets: ["windows-x86_64-nsis", "windows-x86_64"] },
  { end: ".msi", targets: ["windows-x86_64-msi"] },
];
/** What comes before the 32 bytes of an Ed25519 key in its DER form. */
const ED25519 = Buffer.from("302a300506032b6570032100", "hex");

/** The lines of a minisign text, which Tauri packs in base64 once more. */
const lines = (packed) =>
  Buffer.from(packed.trim(), "base64").toString("utf8").trim().split(/\r?\n/);

function readKey(packed) {
  const bytes = Buffer.from(lines(packed)[1] ?? "", "base64");
  if (bytes.length !== 42) throw new Error("The public key cannot be read.");
  return {
    id: bytes.subarray(2, 10),
    key: createPublicKey({
      key: Buffer.concat([ED25519, bytes.subarray(10)]),
      format: "der",
      type: "spki",
    }),
  };
}

/** Throws unless `signature` is by `publicKey`, for `file` and `version`. */
export function checkSignature(file, signature, publicKey, version) {
  const { id, key } = readKey(publicKey);
  const [, signed = "", comment = "", whole = ""] = lines(signature);
  const bytes = Buffer.from(signed, "base64");
  if (bytes.length !== 74) throw new Error("The signature cannot be read.");
  if (!bytes.subarray(2, 10).equals(id))
    throw new Error(
      "The signature is by another key than the one in tauri.conf.json.",
    );
  const own = bytes.subarray(10);
  const text =
    bytes.subarray(0, 2).toString() === "ED"
      ? createHash("blake2b512").update(file).digest()
      : file;
  if (!verify(null, text, key, own))
    throw new Error("The signature does not fit the file.");
  const trusted = comment.replace(/^trusted comment: /, "");
  if (
    !verify(
      null,
      Buffer.concat([own, Buffer.from(trusted)]),
      key,
      Buffer.from(whole, "base64"),
    )
  )
    throw new Error("The comment of the signature was changed.");
  if (!trusted.split("\t").includes(`version:${version}`))
    throw new Error(`The signature is not for version ${version}.`);
}

/** The description of the release, or an error that says what is missing. */
export function updateManifest({
  files,
  read,
  tag,
  repo,
  publicKey,
  appVersion,
  notes = "",
  now = new Date(),
}) {
  const version = tag.replace(/^v/, "");
  if (version !== appVersion)
    throw new Error(
      `The tag ${tag} is not the version of the app, ${appVersion}.`,
    );
  const platforms = {};
  for (const { end, targets } of PACKAGES) {
    const found = files.filter((name) => name.endsWith(end));
    if (found.length > 1) throw new Error(`Several packages end in ${end}.`);
    const [name] = found;
    if (!name) continue;
    if (!files.includes(`${name}.sig`))
      throw new Error(`${name} has no signature.`);
    const signature = read(`${name}.sig`).toString("utf8").trim();
    try {
      checkSignature(read(name), signature, publicKey, version);
    } catch (error) {
      throw new Error(`${name}: ${error.message}`, { cause: error });
    }
    for (const target of targets)
      platforms[target] = {
        signature,
        url: `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(name)}`,
      };
  }
  if (!Object.keys(platforms).length)
    throw new Error("There is no package an app could update from.");
  return {
    version,
    notes: notes.trim(),
    pub_date: now.toISOString(),
    platforms,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [folder, tag, repo, notesFile] = process.argv.slice(2);
  if (!folder || !tag || !repo) {
    console.error(
      "Usage: update-manifest.mjs <folder> <tag> <owner/repo> [notes file]",
    );
    process.exit(2);
  }
  const config = JSON.parse(
    readFileSync(
      join(
        fileURLToPath(new URL("..", import.meta.url)),
        "apps/desktop/src-tauri/tauri.conf.json",
      ),
      "utf8",
    ),
  );
  try {
    const manifest = updateManifest({
      files: readdirSync(folder),
      read: (name) => readFileSync(join(folder, name)),
      tag,
      repo,
      publicKey: config.plugins.updater.pubkey,
      appVersion: config.version,
      notes: notesFile ? readFileSync(notesFile, "utf8") : "",
    });
    writeFileSync(
      join(folder, "latest.json"),
      `${JSON.stringify(manifest, null, 2)}\n`,
    );
    console.log(
      `latest.json: ${manifest.version} for ${Object.keys(manifest.platforms).join(", ")}`,
    );
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
