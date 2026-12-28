import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { parse } from "yaml";

const rootPackage = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);
const desktopPackage = JSON.parse(
  readFileSync(
    new URL("../apps/desktop/package.json", import.meta.url),
    "utf8",
  ),
);
const tauriConfig = JSON.parse(
  readFileSync(
    new URL("../apps/desktop/src-tauri/tauri.conf.json", import.meta.url),
    "utf8",
  ),
);
const ciWorkflow = readFileSync(
  new URL("../.github/workflows/ci.yml", import.meta.url),
  "utf8",
);

const releaseWorkflow = readFileSync(
  new URL("../.github/workflows/release.yml", import.meta.url),
  "utf8",
);
const cargoConfig = readFileSync(
  new URL("../.cargo/config.toml", import.meta.url),
  "utf8",
);

const cargoToml = readFileSync(
  new URL("../apps/desktop/src-tauri/Cargo.toml", import.meta.url),
  "utf8",
);

const cargoLock = readFileSync(
  new URL("../apps/desktop/src-tauri/Cargo.lock", import.meta.url),
  "utf8",
);

const releaseDocs = readFileSync(
  new URL("../docs/release.md", import.meta.url),
  "utf8",
);

describe("release and package readiness", () => {
  it("keeps npm, desktop, and Tauri versions aligned", () => {
    assert.equal(desktopPackage.version, rootPackage.version);
    assert.equal(tauriConfig.version, rootPackage.version);
    // The one the log and the problem report name.
    const [, native] = /^version = "([^"]+)"$/m.exec(cargoToml) ?? [];
    assert.equal(native, rootPackage.version);
    // CI builds with --locked.
    const [, locked] =
      /name = "sonolect_desktop"\r?\nversion = "([^"]+)"/.exec(cargoLock) ?? [];
    assert.equal(locked, rootPackage.version);
  });

  it("documents unsigned PR-safe signing and updater readiness", () => {
    assert.match(releaseDocs, /TAURI_SIGNING_PRIVATE_KEY/);
    assert.match(releaseDocs, /latest\.json/);
    assert.match(releaseDocs, /version/);
    assert.match(releaseDocs, /pub_date/);
    assert.match(releaseDocs, /signature/);
    assert.match(ciWorkflow, /Release package validation/);
    assert.doesNotMatch(ciWorkflow, /APPLE_CERTIFICATE:/);
  });

  it("configures updater metadata without committing signing secrets", () => {
    assert.equal(
      tauriConfig.bundle.createUpdaterArtifacts,
      false,
      "Default desktop builds stay unsigned/PR-safe; the release workflow signs the installers in a job of its own.",
    );
    assert.ok(
      tauriConfig.plugins?.updater,
      "Tauri updater plugin config exists",
    );
    assert.match(tauriConfig.plugins.updater.pubkey, /^[A-Za-z0-9+/=]+$/);
    assert.doesNotMatch(
      Buffer.from(tauriConfig.plugins.updater.pubkey, "base64").toString(
        "utf8",
      ),
      /PLACEHOLDER|TODO|SONOLECT_UPDATER_PUBLIC_KEY/i,
    );
    assert.ok(
      tauriConfig.plugins.updater.endpoints.some((endpoint) =>
        endpoint.includes("latest.json"),
      ),
    );
    assert.doesNotMatch(
      JSON.stringify(tauriConfig),
      /PRIVATE_KEY|BEGIN [A-Z ]+ KEY/,
    );
  });

  it("keeps release dry-run validation in CI secret-free for PRs", () => {
    assert.equal(
      rootPackage.scripts["release:dry-run"],
      "pnpm test:release-readiness",
    );
    assert.match(ciWorkflow, /Release readiness dry-run validation/);
    assert.match(ciWorkflow, /pnpm release:dry-run/);
    assert.doesNotMatch(ciWorkflow, /TAURI_SIGNING_PRIVATE_KEY:/);
    assert.doesNotMatch(ciWorkflow, /TAURI_UPDATER_PRIVATE_KEY:/);
  });

  it("shows the signing key to nothing but the signing tool", () => {
    const { jobs } = parse(releaseWorkflow);
    const names = Object.keys(jobs).filter((name) =>
      JSON.stringify(jobs[name]).includes("secrets.TAURI_SIGNING"),
    );
    assert.deepEqual(names, ["sign"]);
    // The environment decides which branches and tags get the key.
    assert.equal(jobs.sign.environment, "release");
    assert.equal(jobs.sign.env, undefined);
    const install = jobs.sign.steps.find(({ run }) =>
      run?.includes("pnpm install"),
    );
    assert.match(install.run, /--ignore-scripts/);
    assert.equal(install.env, undefined);
  });

  it("lets nobody have a release before somebody has tried it", () => {
    const { jobs } = parse(releaseWorkflow);
    const { run } = jobs.publish.steps.find(({ run }) =>
      run?.includes("release create"),
    );
    // A test release is none that installed copies look at.
    assert.match(
      run,
      /if \[ "\$IS_PRERELEASE" = "true" \]; then\s+args\+=\(--prerelease\)\s+else\s+args\+=\(--draft\)/,
    );
    assert.doesNotMatch(run, /--draft=false/);
    // A second run looks first whether installed copies fetch these files.
    assert.match(
      run,
      /--json isDraft,isPrerelease[\s\S]*"\$found" != "\$replaceable"[\s\S]*exit 1[\s\S]*--clobber/,
    );
  });

  it("installs an update also while an antivirus holds the old program", () => {
    const { installerHooks } = tauriConfig.bundle.windows.nsis;
    const hooks = readFileSync(
      new URL(`../apps/desktop/src-tauri/${installerHooks}`, import.meta.url),
      "utf8",
    );
    const before = /!macro NSIS_HOOK_PREINSTALL([\s\S]*?)!macroend/.exec(hooks);
    // By hand, only while Sonolect does not run: Tauri asks to close it.
    assert.match(
      before[1],
      /\$\{If\} \$UpdateMode = 1\s+\$\{OrIf\} \$R0 <> 0[\s\S]*Rename \$Program \$OldProgram/,
    );
    // Nothing is touched before the new one could be written.
    assert.ok(before[1].indexOf('File "/oname=') > 0);
    assert.ok(
      before[1].indexOf('File "/oname=') < before[1].indexOf("Rename "),
    );
    assert.match(hooks, /^AllowSkipFiles off$/m);
    // And put back if the update breaks off.
    assert.match(
      hooks,
      /Function \.onInstFailed[\s\S]*Rename \$OldProgram \$Program[\s\S]*FunctionEnd/,
    );
  });

  it("tells Windows that the icon may have changed, before the new one starts", () => {
    const { installerHooks } = tauriConfig.bundle.windows.nsis;
    const hooks = readFileSync(
      new URL(`../apps/desktop/src-tauri/${installerHooks}`, import.meta.url),
      "utf8",
    );
    const after = /!macro NSIS_HOOK_POSTINSTALL([\s\S]*?)!macroend/.exec(hooks);
    // Of all messages, only SHCNE_ASSOCCHANGED reaches the taskbar.
    assert.match(
      after[1],
      /System::Call "shell32::SHChangeNotify\(i 0x08000000, /,
    );
  });

  it("only takes updates that are signed for their version", () => {
    const { updater } = tauriConfig.plugins;
    assert.equal(updater.requireSignedVersion, true);
    assert.ok(updater.endpoints.every((url) => url.startsWith("https://")));
    assert.doesNotMatch(JSON.stringify(updater), /dangerous|allowDowngrades/i);
    assert.match(releaseWorkflow, /tauri signer sign --app-version/);
    assert.match(releaseWorkflow, /node scripts\/update-manifest\.mjs/);
  });

  it("validates macOS and Windows desktop package jobs in CI", () => {
    assert.match(ciWorkflow, /macos-latest/);
    assert.match(ciWorkflow, /windows-latest/);
    assert.match(ciWorkflow, /tauri build --bundles/);
    assert.match(ciWorkflow, /Validate macOS bundle/);
    assert.match(ciWorkflow, /Validate Windows installer/);
  });

  it("builds the speech engine with optimization and checks it on Windows", () => {
    const include = cargoConfig.match(
      /^CMAKE_PROJECT_INCLUDE = \{ value = "([^"]+)", relative = true \}/m,
    )?.[1];
    assert.ok(include, ".cargo/config.toml sets CMAKE_PROJECT_INCLUDE");
    const cmake = readFileSync(
      new URL(`../${include}`, import.meta.url),
      "utf8",
    );
    assert.match(cmake, /\/O2 \/Ob2 \/DNDEBUG/);
    for (const workflow of [ciWorkflow, releaseWorkflow])
      assert.match(workflow, /run: \.\/scripts\/check-speech-engine\.ps1/);
  });

  it("builds Windows installers that can use the graphics card", () => {
    for (const workflow of [ciWorkflow, releaseWorkflow]) {
      assert.match(workflow, /run: \.\/scripts\/install-vulkan-sdk\.ps1/);
      assert.match(
        workflow,
        /if \[ "\$RUNNER_OS" = Windows \]; then features=\(--features vulkan\); fi/,
      );
    }
  });

  it("runs GitHub-hosted Node checks on active LTS/current versions", () => {
    assert.doesNotMatch(ciWorkflow, /node-version:\s*20\b/);
    assert.doesNotMatch(ciWorkflow, /node-version:\s*\[20,/);
    assert.match(ciWorkflow, /node-version:\s*\[22, 24\]/);
  });
});

const workflowsDir = new URL("../.github/workflows/", import.meta.url);
const workflows = readdirSync(workflowsDir)
  .filter((name) => /\.ya?ml$/.test(name))
  .map((name) => ({
    name,
    workflow: parse(readFileSync(new URL(name, workflowsDir), "utf8")),
  }));

const osvScannerJob = parse(
  readFileSync(new URL("security.yml", workflowsDir), "utf8"),
).jobs["osv-scanner"];

// Runs the "Scan lockfiles" step the way GitHub runs a step without a
// shell (bash -e), with a stand-in scanner that exits with the given code.
const runOsvScanStep = (scannerExitCode) => {
  const step = osvScannerJob.steps.find(
    (candidate) => candidate.name === "Scan lockfiles",
  );
  assert.ok(step, "The osv-scanner job has a Scan lockfiles step");
  const dir = mkdtempSync(join(tmpdir(), "sonolect-osv-step-"));
  try {
    writeFileSync(
      join(dir, "osv-scanner"),
      `#!/usr/bin/env bash\necho '{}' > osv.sarif\nexit ${scannerExitCode}\n`,
    );
    chmodSync(join(dir, "osv-scanner"), 0o755);
    writeFileSync(join(dir, "step.sh"), step.run);
    return spawnSync("bash", ["-e", "step.sh"], { cwd: dir, encoding: "utf8" })
      .status;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

describe("CI workflows", () => {
  it("gives every job a timeout, so a hung step cannot hold a runner for 6 hours", () => {
    const missing = workflows.flatMap(({ name, workflow }) =>
      Object.entries(workflow.jobs)
        .filter(([, job]) => job["timeout-minutes"] === undefined)
        .map(([id]) => `${name}: ${id}`),
    );
    assert.deepEqual(missing, []);
  });

  it("tolerates only the osv-scanner exit code for vulnerabilities found", () => {
    assert.equal(runOsvScanStep(0), 0, "no vulnerabilities");
    assert.equal(runOsvScanStep(1), 0, "vulnerabilities found");
    assert.equal(runOsvScanStep(127), 127, "general error");
    assert.equal(runOsvScanStep(128), 128, "no packages found");
  });

  it("fails the osv-scanner job when the scan wrote no SARIF", () => {
    const keep = osvScannerJob.steps.find(
      (step) => step.name === "Keep SARIF as artifact",
    );
    assert.equal(keep?.with?.path, "osv.sarif");
    assert.equal(keep.with["if-no-files-found"], "error");
  });
});
