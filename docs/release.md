# Sonolect release, packaging, and installer QA

This project keeps release validation CI-friendly and PR-safe: macOS and Windows jobs build unsigned native packages by default, while signing and updater credentials are optional secrets for protected release branches/tags.

Only the native installers ship. The browser preview of the desktop Studio (`pnpm --filter @sonolect/desktop dev`) is a developer tool. It is not packaged or hosted. Outside one developer setup with a Sonolect API, it cannot record or transcribe ([voice-capture-device-readiness.md](voice-capture-device-readiness.md#browser-preview)).

## Versioning

- Keep these versions identical for every release:
  - `package.json` `version`
  - `apps/desktop/package.json` `version`
  - `apps/desktop/src-tauri/tauri.conf.json` `version`
  - `apps/desktop/src-tauri/Cargo.toml` `version`
  - `apps/desktop/src-tauri/Cargo.lock`, the `version` of `sonolect_desktop`
- Validate alignment locally with:

```bash
npx --yes pnpm@9.15.0 test:release-readiness
```

## Package validation in CI

The `Release package validation` job in `.github/workflows/ci.yml` runs on:

- `macos-latest`: `pnpm --filter @sonolect/desktop tauri build --bundles dmg`
- `windows-latest`: `pnpm --filter @sonolect/desktop tauri build --bundles nsis,msi --features vulkan`

The jobs then perform installer sanity checks:

- macOS: verifies a non-empty `.dmg` exists, runs `hdiutil verify`, and attempts `codesign --verify` while accepting unsigned PR artifacts.
- Windows: verifies non-empty `.msi`/`.exe` installers exist and prints `Get-AuthenticodeSignature` output without failing unsigned PR artifacts.
- Both platforms upload short-retention artifacts for manual QA.

Linux `.deb` and `.AppImage` are already covered by the existing desktop Tauri build path.

A pull request that cannot affect the desktop app skips this job, the Rust checks and the browser tests, and one that cannot affect the mobile app skips the Android and iOS builds. `scripts/ci-scope.mjs` decides that from the names of the changed files, and a file it does not know counts for both apps. Every push to `main` builds everything.

These jobs reuse the packages of `Cargo.lock` that the last run on `main` compiled. The app and whisper.cpp are always compiled again. The release workflow uses no stored packages.

After its build, each job also runs the speaker detection tests (`speakers`, `fbank`, `model_download`), including the ones that need the speaker model, with `cargo test --release` and the same features as the build (`tauri/custom-protocol`, and `vulkan` on Windows, where the `graphics_card` tests run too). Its compiled dependencies are reused, so this is much cheaper than a separate test job: on Linux, the test build after a release build took 19 s, and the 28 tests 4 s. It matters because tract chooses its SIMD code per CPU, and only Ubuntu runs Rust tests otherwise.

### GitHub Releases (`.github/workflows/release.yml`)

To publish permanent downloadable installers (instead of the 7-day CI artifacts), either push a `v*` tag or trigger **Release (Desktop Installers)** manually (`workflow_dispatch`) with:

- `tag`: release tag (e.g. `v0.1.0-rc.1` or `v0.1.0`).
- `prerelease`: whether to mark the GitHub Release as a prerelease (defaults to `true` for manual runs; inferred from `-` suffix for tag pushes).
- `platforms`: `all`, `windows`, `macos`, or `linux`.

A manual run from a branch can only make a prerelease. For a full release push its tag, or choose the tag under **Use workflow from**, clear the box `prerelease` and build all platforms: only a `v*` tag may use the key for updates.

The workflow builds unsigned native installers (`.exe`/`.msi` on Windows, `.dmg` on macOS, `.deb` on Linux), verifies outputs, generates `SHA256SUMS.txt`, and creates or updates the GitHub Release. A release that is no prerelease stays a draft until it is published by hand ([For each release](#for-each-release)). A second run takes the place of a draft or of a prerelease, and never of a published release. It reads `vars.SONOLECT_SYNC_URL` if configured.

## The speech engine

Whisper and Parakeet run in one library, whisper.cpp 1.9.6. Its source is in the repository, in `apps/desktop/src-tauri/whisper-rs-sys`, and `[patch.crates-io]` in `apps/desktop/src-tauri/Cargo.toml` puts it in the place of the crate that `whisper-rs` comes with, which has an older version without Parakeet. A build downloads nothing of it. The [README](../apps/desktop/src-tauri/whisper-rs-sys/README.md) there says where it is from, how to check that, and how to take a newer version.

- `node update.mjs <archive> --check` in that folder compares it with what its makers published. Run it before a release that changed the folder.
- Prettier, CodeQL and Semgrep leave the folder `whisper.cpp` in it out: it is code of others. Look at the [security page of whisper.cpp](https://github.com/ggml-org/whisper.cpp/security) before a release, since no scan here does.
- Before a newer version is merged, measure the wrong words and the time with the test `dictation_lab` in `apps/desktop/src-tauri/src/streaming.rs`, on a graphics card and on the processor.

A file of a model says in its header which of the two it is for (`model_file.rs`): the names do not matter, and a file never goes to the other one.

## Speech engine speed on Windows

whisper.cpp is compiled by the `cmake` crate, which leaves `/O2` out when CMake uses a Visual Studio generator. The app then works, but transcribes 10 to 15 times too slowly. `.cargo/config.toml` points CMake at `apps/desktop/src-tauri/cmake/msvc.cmake`, which puts the flags back, and `scripts/check-speech-engine.ps1` fails the Windows builds (CI, the release workflow and `scripts/build-local.ps1`) when they are missing.

A `target` folder from before this change keeps its old whisper.cpp. Run `cargo clean --release -p whisper-rs-sys` in `apps/desktop/src-tauri` once.

## Speech on the graphics card (Windows)

The Windows installers are built with the `vulkan` feature, so the speech engine can run on a graphics card. The large model then takes 0.1 s for a 3 s phrase on an RTX 4070 laptop, instead of 7 s on its processor. Settings has the choice between the cards and the processor. Without one, a card with its own memory is used.

- To build with it, run `scripts/install-vulkan-sdk.ps1`, set `VULKAN_SDK` to the folder it prints, and add `--features vulkan`. `scripts/build-local.ps1` adds the feature by itself when `VULKAN_SDK` is set. Without the feature, nothing of this is needed.
- The app also starts on a computer without a Vulkan driver: `vulkan-1.dll` is loaded on first use, and `src/graphics_card.rs` answers in its place when it is missing.
- A driver that fails can end the program that uses it. The speech engine is therefore a process of its own: the same program, started with `--speech-worker` and spoken to over its standard input and output (`speech_worker.rs`, `speech_supervisor.rs`). When it dies or does not answer in time, the same piece is transcribed again on the processor, and the next recording tries the card again. After two crashes with no phrase that went well in between, or three in all, Sonolect leaves the cards alone and says so in Settings. The note is the file `graphics-card-unfinished` in the app's local data folder, next to the choice in `graphics-card`.
- Overlays (games, screen recorders) add themselves to every program that loads Vulkan. Sonolect keeps them out with `VK_LOADER_LAYERS_DISABLE=~implicit~`, unless the variable is already set.
- The engine runs apart on Windows only. On macOS and Linux it stays inside the app.
- To try it without the interface, set `SONOLECT_GRAPHICS_CARD=auto` and run `sonolect_desktop.exe --transcribe-file audio.wav model.bin en`.

## Note sync in release builds

Sync is compiled in but hidden unless the build sets `SONOLECT_SYNC_URL`, the `https://` URL of the hosted sync server ([sync-setup.md](sync-setup.md)). Both the webview build (`apps/desktop/vite.config.ts`) and the Rust build (`option_env!` in `apps/desktop/src-tauri/src/sync.rs`) read it at build time, so set it in the environment of the whole `tauri build`. A release build ignores a URL that is not https and then has no sync. The URL is public, so a repository variable is enough: to ship sync from CI, add `SONOLECT_SYNC_URL: ${{ vars.SONOLECT_SYNC_URL }}` to the `env` of the release job. Today's `Release package validation` job builds without it, so its packages have no sync.

The phone reads `EXPO_PUBLIC_SONOLECT_SYNC_URL` instead; see [mobile-release.md](mobile-release.md). All devices that should sync together need builds with the same server.

## Downloadable models

The installers ship no model. The app downloads them, each only when the user asks, and only into its local data folder (`models/`):

| Model                                                                                                | Size                         | Where the pin is                                               | Asked for                                  |
| ---------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------------------------------------- | ------------------------------------------ |
| Whisper Base Q8_0 (`ggml-base-q8_0.bin`, default)                                                    | 81,768,585 bytes             | `PRESETS` in `apps/desktop/src-tauri/src/local_engine.rs`      | Settings                                   |
| Whisper Small Q8_0 (`ggml-small-q8_0.bin`)                                                           | 264,464,607 bytes            | `PRESETS` in `apps/desktop/src-tauri/src/local_engine.rs`      | Settings                                   |
| Whisper Large v3 Turbo Q5_0 (`ggml-large-v3-turbo-q5_0.bin`)                                         | 574,041,195 bytes            | `PRESETS` in `apps/desktop/src-tauri/src/local_engine.rs`      | Settings                                   |
| Parakeet TDT 0.6B v3 Q4_K (`ggml-parakeet-tdt-0.6b-v3-q4_k.bin`)                                     | 415,611,879 bytes            | `PRESETS` in `apps/desktop/src-tauri/src/local_engine.rs`      | Settings, first steps                      |
| Whisper Base (`ggml-base.bin`, legacy compatibility)                                                 | 147,951,465 bytes            | Discovered in `installed_model` if already installed           | Existing installs                          |
| Speaker model, CAM++ from 3D-Speaker (`3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx`) | 28,281,165 bytes             | `SPEAKER_MODEL` in `apps/desktop/src-tauri/src/speakers.rs`    | Settings, or the first **Detect speakers** |
| Pocket TTS French, 6 layers (`languages/french/model.safetensors` and `tokenizer.json`)              | 219,275,599 bytes            | `model_files` in `apps/desktop/src-tauri/src/natural_voice.rs` | The voices of the reader                   |
| Pocket TTS English, 6 layers (`languages/english/model.safetensors` and `tokenizer.json`)            | 219,274,216 bytes            | `model_files` in `apps/desktop/src-tauri/src/natural_voice.rs` | The voices of the reader                   |
| A voice of the reader (`languages/<language>/embeddings/<voice>.safetensors`)                        | 3,639,088 to 7,571,256 bytes | `SPEAKERS` in `apps/desktop/src-tauri/src/natural_voice.rs`    | The voices of the reader                   |

Each pin of the first six is a `PinnedModel`: the URL, the size and the SHA-256. A download that does not match both is thrown away, and the speaker model is checked again before every load.

The files of the reader's natural voices are `PinnedFile`s of the Hugging Face repository `kyutai/pocket-tts-without-voice-cloning`, each at a fixed revision and pinned by its size and SHA-256 like the others. They go into `models/reader-voices/fr` and `models/reader-voices/en`; the voices of a language share its model. Two things differ from the other models:

- The download can be cancelled, and goes on where it stopped after a lost connection or a server that was too busy.
- The tokenizer and the voice are checked against their pins again before every load; the weights only by their size.

Parakeet is a model of NVIDIA under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app takes the file that ggml-org converted and made smaller, from `ggml-org/parakeet-GGUF` at a fixed revision. The licence asks to name the maker, the licence and the change: the list of models and the first steps do that (`studio.speechModels.parakeetCredit`), before the download. Keep that line when the texts change.

Licences: the code of Pocket TTS is MIT, its weights are CC BY 4.0 by Kyutai, with a list of prohibited uses on the model card that the app has to pass on. The voices offered are CC0, except Alba (CC BY 4.0, by Alba MacKenna). Do not add `cosette` or `jean`: they come from recordings that are for non-commercial use only.

The app offers the natural voices on Windows only: `NATURAL_VOICES_ARE_READY` in `apps/desktop/src-tauri/src/reader_voices.rs`. On macOS and Linux the list shows only those that are installed already, and a download is refused. `SONOLECT_NATURAL_VOICES=1` in the environment offers them in one run of the app, for the checks below. All of them come before another system is added, and again before a release that changes one of these files or the `ptts` crate:

1. Run the ignored test with the real files on the system in question, in `apps/desktop/src-tauri`. CI has no such files and skips it. The folder is a copy of `models/reader-voices`, with at least one voice of each language:

   ```bash
   SONOLECT_VOICES=<folder with fr and en> SONOLECT_VOICES_OUT=<folder> \
     cargo test --release --locked real_voices -- --ignored --nocapture
   ```

   For each voice it prints how long the first sentence takes, and how many times faster than speech it is. Below 1, the reader falls silent between sentences.

2. Listen to every sound it wrote: no word is missing or said twice, the numbers and dates are right, nothing clicks, and the voice stops at the end of each sentence.
3. In the app, with `SONOLECT_NATURAL_VOICES=1`: download a voice, cancel, start again, lose the connection, go on, then read and export a document of several pages.

The speaker model URL today is the sherpa-onnx release on GitHub: `https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx` (the upstream tag really is spelt `recongition`). To serve it from a mirror, such as an asset on a release of this repository:

1. Upload the exact same file. Check it first: `sha256sum` must print `53cab20ba8f2eb2f6e2d89ecc18e88ef3222169b61b4419cbc13666744a4574b`.
2. Change only `url` in `SPEAKER_MODEL`. Keep `sha256` and `size`: they pin the file, not the host.
3. CI reads the URL and the SHA-256 from that constant (the `Find the pinned speaker model` steps in `.github/workflows/ci.yml`), so its model tests then download from the mirror too.

A new model file is a different change: it needs a new `sha256` and `size`, new reference fixtures (`apps/desktop/src-tauri/fixtures/make-speaker-fixtures.py`) and a check of its licence.

Before the first release with speaker detection, confirm that the model's licence allows redistribution if it is mirrored. The 3D-Speaker code is Apache-2.0; the model card on modelscope.cn could not be checked when the feature was built.

## Updates of installed copies

On Windows, Sonolect finds a new version by itself once the user allows it (Settings, System, Updates). It reads `latest.json` from the newest release that is no prerelease, and fetches the installer named there. A notice above every page then offers it: one click on **Update now** closes Sonolect, installs the new version and opens it. With **Later**, it is installed when Sonolect is quit. An installer without the right signature is thrown away.

`apps/desktop/src-tauri/nsis/hooks.nsh` is what the installer does beside the one of Tauri. It moves the old program aside before it writes the new one, because an antivirus can keep a program open, and Tauri's installer gives up then. By hand it does so only when Sonolect is not running. If the update breaks off, the old program is put back and started again once the window of the installer is closed, and Sonolect says that the new version was not installed. The new one always opens its window, also when the old one was started hidden with Windows. At the end it tells Windows that icons have changed, because the taskbar would show the old one until the next restart. A copy from the `.msi` has none of this from its installer: it finds and installs updates too, but when one breaks off it stays closed until the user opens it.

The signature is made by the `sign` job of the release workflow, in the GitHub environment `release`. It is the only job that sees the private key. The build does not: it runs code of many packages. `scripts/update-manifest.mjs` then checks each signature as the app does, with the public key in `tauri.conf.json` and for exactly this `version`, and writes `latest.json` with the `version`, the `pub_date`, the notes, and the address and `signature` of each package. If one of them does not fit, nothing is published.

### Setting it up, once

1. Make a key pair, and keep the private file and a copy of it in a safe place. Whoever has it can sign updates for everyone, and without it installed copies can never be updated again:

   ```bash
   pnpm --filter @sonolect/desktop exec tauri signer generate -w ~/.tauri/sonolect.key
   ```

2. Put the content of `sonolect.key.pub` into `plugins.updater.pubkey` in `apps/desktop/src-tauri/tauri.conf.json`. Copies that are already installed only trust the key they were built with.
3. Create the environment `release` in the settings of the repository, allow only `v*` tags in it, and save two secrets there: `TAURI_SIGNING_PRIVATE_KEY` with the content of the private file, and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` if it has a password. Never in a pull request job, a log or the repository.

Without the key the workflow still makes the draft, with a warning and without `latest.json`. Publish such a draft only with `--latest=false`: as the latest release it would hide the one before it from installed copies.

### For each release

1. Raise the version in the files under [Versioning](#versioning). The tag must be `v` and that version, or `latest.json` is refused.
2. If there is something to tell the users, write it as plain text in `docs/release-notes/<tag>.md`. Sonolect shows it under **What is new**.
3. Push the tag. The workflow makes a draft, which nobody else sees and no installed copy finds. Download its files (`gh release download <tag>`), check them against `SHA256SUMS.txt`, and look at `latest.json`: the version, the notes and the addresses.
4. Go through the [installer checklist](#manual-installer-qa-checklist) with these files. A copy installed from them has the final version number already. If a fault is found and the draft is built again, it is not offered the new build: install that by hand.
5. Publish it: `gh release edit <tag> --draft=false --latest`.
6. Let an older installed copy look for updates, and click **Update now**: the new version opens by itself, and the recordings, settings and models are still there.

To take a release back, publish a higher version. Installed copies never go back to a lower one.

### Other signatures

The installers have no Authenticode signature, so Windows warns when one is opened by hand. Apple's signing and notarization need `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD` and `APPLE_TEAM_ID`; the workflow does not use them yet.

## Manual installer QA checklist

Before publishing a release:

1. Download CI artifacts for macOS and Windows.
2. Install on a clean VM/user account.
3. Launch Sonolect and verify that it opens with the first steps.
4. Exercise the command palette (`⌘K`/keyboard equivalent), settings navigation, and transcript editor.
5. Confirm the voice capture button requests microphone permission and handles denial gracefully.
6. Download a speech model, dictate into another app with the shortcut, and confirm that the text is pasted there and that what was copied before comes back.
7. If backend API is configured, confirm an audio job is created and the binary upload completes.
8. Sync: in a build with `SONOLECT_SYNC_URL`, Settings shows **Sync between devices**; turn sync on, pair a second device with the code and confirm that a note, an edit and a delete reach it ([sync-setup.md](sync-setup.md#10-pair-two-devices)). In a build without it, Settings shows no sync section.
9. Confirm app version shown by the installer/artifact matches the release tag.
10. For signed releases, verify platform signature/notarization status before publication.
11. Windows, the update before it is offered to anyone: install the version before this one, use it, and quit it. Then start the new setup as Sonolect does, with `/P /UPDATE /R`: the new version opens by itself, and the recordings, settings and models are still there.
12. Speaker detection, on Windows, macOS and Linux: open a saved recording of an hour or so with several voices, choose **Segments**, then **Detect speakers**. Confirm the download question gives the size, that the status line shows progress, that **Cancel** stops it and changes no names, even when pressed at 99%, and note the time taken and the app's peak memory. For comparison, `sonolect_desktop --detect-speakers` took about 41 s and 141 MB of memory for 59 minutes of audio on 4 Linux cores. Rename a speaker in the legend, save, and check that an export carries the names.
13. The Mac package: the first dictation makes macOS ask for the microphone, with the reason from `Info.plist`. The last of the first steps asks for the right to paste; the button opens Privacy & Security, Accessibility, and once Sonolect is switched on there, a dictation is pasted. A signed package also needs `Entitlements.plist` (`bundle.macOS.entitlements`) for the microphone and for the program that presses the keys: check it with `codesign -d --entitlements - Sonolect.app`.
