#!/usr/bin/env node
// Which of the slow app builds a pull request needs, from the names of the
// files it changes. ci.yml runs this once and skips the builds that the change
// cannot affect. Pushes to main always build everything.
//
//   git diff -z --name-only --no-renames <base> <head> | node scripts/ci-scope.mjs
//
// Prints "desktop=true|false" and "mobile=true|false" for $GITHUB_OUTPUT.

import { pathToFileURL } from "node:url";

/**
 * What a change in each place can affect. A file that no line names affects
 * everything: the lockfile, the workflows, shared packages, new folders. So a
 * missing line costs time and never a check. The first match counts.
 */
export const RULES = [
  { path: /^apps\/desktop\//, affects: ["desktop"] },
  { path: /^apps\/mobile\//, affects: ["mobile"] },
  // Neither app contains these. ci-scope.test.mjs fails when one starts to
  // use such a package.
  { path: /^(services|infra)\//, affects: [] },
  {
    path: /^packages\/(prompts|sdk|service-kit|ui|validation)\//,
    affects: [],
  },
  { path: /^docs\//, affects: [] },
  { path: /^[^/]+\.md$/, affects: [] },
];

const APPS = ["desktop", "mobile"];

/** @param {string[]} files */
export function scopeOf(files) {
  // No files means that the list could not be read, not that nothing changed.
  const affected =
    files.length === 0
      ? APPS
      : files.flatMap(
          (file) => RULES.find(({ path }) => path.test(file))?.affects ?? APPS,
        );
  return Object.fromEntries(APPS.map((app) => [app, affected.includes(app)]));
}

async function main() {
  let input = "";
  for await (const chunk of process.stdin.setEncoding("utf8")) input += chunk;
  const files = input.split("\0").filter(Boolean);
  for (const [app, needed] of Object.entries(scopeOf(files)))
    console.log(`${app}=${needed}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
