# whisper-rs-sys, with whisper.cpp 1.9.6

The speech engine of Sonolect. `whisper-rs` calls whisper.cpp through a crate of this name. The one on crates.io (0.15.0, the newest on 26 December 2026) comes with whisper.cpp 1.8.3. Parakeet came to whisper.cpp later, and two copies of its library ggml in one program would clash. So `[patch.crates-io]` in `../Cargo.toml` puts this folder in the place of that crate, and both engines come from one version.

| What           | From                                                                                                                             | Licence                        |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `whisper.cpp/` | [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp), tag `v1.9.6`, commit `96ec4d9823e9d0211944172da35f9f29134af990` | MIT, see `whisper.cpp/LICENSE` |
| `build.rs`     | rewritten after the one of [whisper-rs-sys](https://codeberg.org/tazz4843/whisper-rs) 0.15.0                                     | Unlicense                      |

`whisper.cpp/` is what Sonolect builds of it, and nothing else: Whisper and Parakeet on the processor (x86-64 and ARM), with Vulkan, Metal and Accelerate. The folder is not edited by hand. `update.mjs` makes it from the archive of the commit, and applies `sonolect.patch`, which says why it is needed. A build downloads nothing.

To check that the folder is what its makers published:

```bash
curl -L -o whisper.cpp.tar.gz https://github.com/ggml-org/whisper.cpp/archive/96ec4d9823e9d0211944172da35f9f29134af990.tar.gz
node update.mjs whisper.cpp.tar.gz --check
```

The archive has 10,070,481 bytes and the SHA-256 `4d46e659151f31535b3947e322a58b0c604d3cbe93dfb284294e989a19d25ad7`, which the script checks first.

## A newer version

1. Change the commit and the checksum in `update.mjs`, the version in `Cargo.toml`, the commit in `CMakeLists.txt`, and this page. Then run `node update.mjs <archive>`. When the patch no longer applies, see whether it is still needed.
2. If the build misses a file, add it to the list in `update.mjs`. Compare `include/whisper.h` with the version before: `whisper-rs` is written for 1.8.3, and a function or a field that changed would be used wrongly without a word from the compiler.
3. Measure before and after, on a graphics card and on the processor: wrong words, sentences said twice, and time. The test `dictation_lab` in `../src/streaming.rs` does it with the engine of the app.

When whisper-rs-sys has a version with Parakeet, this folder can go.
