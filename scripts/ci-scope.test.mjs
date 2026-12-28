import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

import { RULES, scopeOf } from "./ci-scope.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const { jobs } = parse(read(".github/workflows/ci.yml"));

const both = { desktop: true, mobile: true };
const none = { desktop: false, mobile: false };

describe("which builds a change needs", () => {
  it("builds the app that changed, and only that one", () => {
    assert.deepEqual(scopeOf(["apps/desktop/src/App.tsx"]), {
      desktop: true,
      mobile: false,
    });
    assert.deepEqual(scopeOf(["apps/mobile/app/index.tsx"]), {
      desktop: false,
      mobile: true,
    });
    assert.deepEqual(
      scopeOf(["apps/desktop/index.html", "apps/mobile/app.config.ts"]),
      both,
    );
  });

  it("builds no app for documents, services and infrastructure", () => {
    assert.deepEqual(
      scopeOf([
        "README.md",
        "docs/release-notes/v0.2.1.md",
        "services/api/src/index.ts",
        "infra/terraform/main.tf",
      ]),
      none,
    );
  });

  it("builds everything for what both apps share", () => {
    for (const file of [
      "pnpm-lock.yaml",
      "package.json",
      ".cargo/config.toml",
      ".github/workflows/ci.yml",
      "scripts/ci-scope.mjs",
      "patches/expo-clipboard@58.0.4.patch",
      "packages/sync-core/src/index.ts",
      "packages/types/src/index.ts",
      "tsconfig.base.json",
    ])
      assert.deepEqual(scopeOf(["README.md", file]), both, file);
  });

  it("builds everything when it does not know a place, or gets no list", () => {
    for (const file of ["new-folder/README.md", "apps/web/index.html", "docs"])
      assert.deepEqual(scopeOf([file]), both, file);
    assert.deepEqual(scopeOf([]), both);
  });

  it("knows no package that an app uses as one it can ignore", () => {
    const places = new Map();
    for (const parent of ["packages", "services", "tooling"])
      for (const entry of readdirSync(new URL(parent, root), {
        withFileTypes: true,
      })) {
        if (!entry.isDirectory()) continue;
        const path = `${parent}/${entry.name}/package.json`;
        try {
          places.set(JSON.parse(read(path)).name, path);
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
        }
      }

    for (const app of ["desktop", "mobile"]) {
      const seen = new Set();
      const visit = (path) => {
        const { dependencies, devDependencies } = JSON.parse(read(path));
        for (const name of Object.keys({ ...dependencies, ...devDependencies }))
          if (places.has(name) && !seen.has(name)) {
            seen.add(name);
            visit(places.get(name));
          }
      };
      visit(`apps/${app}/package.json`);
      assert.ok(seen.size > 0, `apps/${app} uses packages of this repository`);
      for (const name of seen)
        assert.equal(scopeOf([places.get(name)])[app], true, `${app}: ${name}`);
    }
  });

  it("has only rules that match something", () => {
    const { stdout } = spawnSync("git", ["ls-files", "-z"], {
      cwd: fileURLToPath(root),
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    const files = stdout.split("\0");
    for (const { path } of RULES)
      assert.ok(
        files.some((file) => path.test(file)),
        String(path),
      );
  });

  it("prints what the workflow reads", () => {
    const run = (input) =>
      spawnSync(
        process.execPath,
        [fileURLToPath(new URL("ci-scope.mjs", import.meta.url))],
        { input, encoding: "utf8" },
      );
    const { status, stdout } = run("docs/a b\n.md\0apps/mobile/é.ts\0");
    assert.equal(status, 0);
    assert.equal(stdout, "desktop=false\nmobile=true\n");
    assert.equal(run("").stdout, "desktop=true\nmobile=true\n");
  });
});

describe("the workflow that skips builds", () => {
  const skippable = Object.entries(jobs).filter(([, job]) =>
    String(job.if ?? "").includes("needs.scope"),
  );

  it("skips the app builds and nothing else", () => {
    assert.deepEqual(
      Object.fromEntries(
        skippable.map(([name, job]) => [
          name,
          /outputs\.(\w+)/.exec(job.if)?.[1],
        ]),
      ),
      {
        "mobile-android": "mobile",
        "mobile-ios": "mobile",
        "desktop-e2e": "desktop",
        "desktop-rust": "desktop",
        "release-package-validation": "desktop",
      },
    );
  });

  it("runs them when the answer is missing", () => {
    for (const [name, job] of skippable) {
      assert.equal(job.needs, "scope", name);
      assert.match(
        job.if,
        /^\$\{\{ !cancelled\(\) && needs\.scope\.outputs\.(desktop|mobile) != 'false' \}\}$/,
        name,
      );
    }
  });

  it("runs every part of the browser tests", () => {
    const { strategy, steps } = jobs["desktop-e2e"];
    const { part } = strategy.matrix;
    assert.deepEqual(
      part,
      part.map((_, index) => index + 1),
    );
    assert.equal(strategy["fail-fast"], false);
    assert.ok(
      steps.some(({ run }) =>
        run?.endsWith(`--shard=\${{ matrix.part }}/${part.length}`),
      ),
    );
  });

  it("stores compiled packages only on main, and never in a release", () => {
    const caches = Object.values(jobs)
      .flatMap(({ steps }) => steps)
      .filter(({ uses }) => uses?.startsWith("Swatinem/rust-cache@"));
    assert.equal(caches.length, 2);
    for (const cache of caches)
      assert.equal(
        cache.with["save-if"],
        "${{ github.ref == 'refs/heads/main' }}",
      );
    assert.doesNotMatch(read(".github/workflows/release.yml"), /rust-cache/);
  });
});
