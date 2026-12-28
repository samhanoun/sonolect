# Integrated local desktop foundation

This working copy starts from `samhanoun/sonolect` commit `cbdccb3e7815b6848de901f452af8046cb2e8008`.

The embedded inference implementation in `apps/desktop/src-tauri/src/local_engine.rs` adapts the Whisper context/state/inference and segment extraction approach from `sonolect/sonolect` commit `021a50bbeaab54bb9fdb1bbd9a8f06ee717a339d`, specifically `apps/desktop/src-tauri/src/whisper.rs`. It removes production stubs, uses a selected model path, caches the CPU context, accepts validated PCM WAV, and does not enable language-detection-only mode.

New integration code: explicit local/cloud processing policy, PCM adapter, local model download verification, native saved recordings, model/settings UI, regression tests, and the Windows build helper.

Model: `ggerganov/whisper.cpp`, `ggml-base.bin`, multilingual Whisper Base.
Source: https://huggingface.co/ggerganov/whisper.cpp
Verified size: 147951465 bytes.
SHA-256: `60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe`.
The checksum was read from the official Hugging Face model file metadata on 9 September 2026 and verified against the downloaded artifact. The binary is excluded from Git.

The speech engine, whisper.cpp 1.9.6 (MIT), is in `apps/desktop/src-tauri/whisper-rs-sys/whisper.cpp`, taken from its tag. The README beside it gives the commit, the checksum and the two corrections.

The app offers one speech model that is not Whisper: Parakeet TDT 0.6B v3 by NVIDIA, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), converted and reduced in size by ggml-org.
Source: https://huggingface.co/ggml-org/parakeet-GGUF at revision `35156454d1a39de06863303dd209fd2bed6ee079`, made from https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3
Size of `ggml-parakeet-tdt-0.6b-v3-q4_k.bin`: 415611879 bytes.
SHA-256: `8b205b8b39c6535e153de6fb11c51db46125d45c4f16ba496fe41a0fe71b885e`.
The small file `apps/desktop/src-tauri/fixtures/for-tests-ggml-parakeet-tdt.bin` is from the tests of whisper.cpp. It has the shape of the model without its contents.

`sonolect/sonolect` belongs to the owner of this repository too. The code of both is here under the [Functional Source License](LICENSE.md).

What comes from others keeps its own licence: whisper.cpp, the models and voices named here and in [docs/release.md](docs/release.md#downloadable-models), the packages that are installed, and the two packages for Expo that `patches/` changes (MIT).
