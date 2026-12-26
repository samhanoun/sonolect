// Makes the folder whisper.cpp again from the source that its makers publish,
// or checks that it is still the same.
//
//   node update.mjs <archive>           writes the folder
//   node update.mjs <archive> --check   changes nothing, fails on a difference
//
// The archive is not downloaded here. See README.md for where it comes from and
// for what to do for a newer version.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const COMMIT = "96ec4d9823e9d0211944172da35f9f29134af990";
const SHA256 =
  "4d46e659151f31535b3947e322a58b0c604d3cbe93dfb284294e989a19d25ad7";

// What Sonolect builds: Whisper and Parakeet on the processor (x86-64 and
// ARM), with Vulkan, Metal and Accelerate. A folder stands for all in it.
const KEPT = [
  "CMakeLists.txt",
  "LICENSE",
  "cmake/DefaultTargetOptions.cmake",
  "cmake/build-info.cmake",
  "cmake/parakeet-config.cmake.in",
  "cmake/parakeet.pc.in",
  "cmake/whisper-config.cmake.in",
  "cmake/whisper.pc.in",
  "ggml/CMakeLists.txt",
  "ggml/cmake/common.cmake",
  "ggml/cmake/ggml-config.cmake.in",
  "ggml/include",
  "ggml/src/ggml-blas",
  "ggml/src/ggml-cpu/amx",
  "ggml/src/ggml-cpu/arch/arm",
  "ggml/src/ggml-cpu/arch/x86",
  "ggml/src/ggml-cpu/cmake",
  "ggml/src/ggml-cpu/llamafile",
  "ggml/src/ggml-cpu/tiled",
  "ggml/src/ggml-metal",
  "ggml/src/ggml-vulkan",
  "include",
  "src/CMakeLists.txt",
  "src/aneforge",
  "src/parakeet-arch.h",
  "src/parakeet.cpp",
  "src/whisper-arch.h",
  "src/whisper-logging.h",
  "src/whisper.cpp",
];
// Of these folders, the files but no folder.
const KEPT_FILES = ["ggml/src", "ggml/src/ggml-cpu"];

const here = dirname(fileURLToPath(import.meta.url));
const target = join(here, "whisper.cpp");

function filesIn(folder, below = "") {
  return readdirSync(join(folder, below))
    .flatMap((name) => {
      const path = below ? `${below}/${name}` : name;
      return statSync(join(folder, path)).isDirectory()
        ? filesIn(folder, path)
        : [path];
    })
    .sort();
}

const [archive, mode] = process.argv.slice(2);
if (!archive || (mode && mode !== "--check")) {
  console.error("Usage: node update.mjs <archive> [--check]");
  process.exit(2);
}
const found = createHash("sha256").update(readFileSync(archive)).digest("hex");
if (found !== SHA256) {
  console.error(`This is not the archive of ${COMMIT}: ${found}`);
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), "whisper-cpp-"));
try {
  // By its name alone: some tar programs take "C:" for another computer.
  execFileSync("tar", ["-xzf", basename(archive), "-C", work], {
    cwd: dirname(resolve(archive)),
  });
  const source = join(work, `whisper.cpp-${COMMIT}`);
  const made = join(work, "whisper.cpp");
  for (const path of KEPT) {
    cpSync(join(source, path), join(made, path), { recursive: true });
  }
  for (const folder of KEPT_FILES) {
    for (const name of readdirSync(join(source, folder))) {
      const path = join(source, folder, name);
      if (statSync(path).isFile()) cpSync(path, join(made, folder, name));
    }
  }
  // Git for Windows would write other line ends into the file.
  const git = ["-c", "core.autocrlf=false", "apply"];
  execFileSync("git", [...git, join(here, "sonolect.patch")], { cwd: made });

  if (mode === "--check") {
    const names = new Set([...filesIn(made), ...filesIn(target)]);
    const different = [...names].filter((name) => {
      try {
        const files = [made, target].map((it) => readFileSync(join(it, name)));
        return !files[0].equals(files[1]);
      } catch {
        return true;
      }
    });
    if (different.length > 0) {
      console.error(`Not as published:\n${different.join("\n")}`);
      process.exitCode = 1;
    } else {
      console.log(`${names.size} files, as published and patched.`);
    }
  } else {
    rmSync(target, { recursive: true, force: true });
    cpSync(made, target, { recursive: true });
    console.log(`${filesIn(target).length} files written.`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
