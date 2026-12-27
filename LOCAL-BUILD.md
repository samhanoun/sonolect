# Building Sonolect on your computer

[STUDIO-STATUS.md](STUDIO-STATUS.md) says what works. This page is about building the desktop app, and running it with a sync server of your own.

## Run

`./scripts/build-local.ps1` ([below](#rebuild)) writes `build/Sonolect Local/Sonolect.exe`. Keep its `models` folder beside it: it holds a Whisper model when `local-test/ggml-base.bin` was there during the build. Without one, the first steps offer a download.

Recordings, transcripts and notes are in the app's own data folder of the Windows user (`com.sonolect.local`), settings in the storage of its web view. They stay until they are deleted. Sonolect does not encrypt these files itself. An installed copy uses the same folder.

## Note sync against a local server

Sync between devices is built in but hidden: a build shows it only when it names a sync server, `SONOLECT_SYNC_URL` for the desktop app and `EXPO_PUBLIC_SONOLECT_SYNC_URL` for the phone, read when the app is built. Release builds accept only `https://`. Development builds may also use plain http to this machine (`127.0.0.1` or `localhost`) and, from the Android emulator, to `10.0.2.2`, so the whole loop runs locally. Without a URL nothing changes and the apps make no sync request.

1. Start the sync service from the repository root. With no store set it keeps vaults in memory and forgets them when it stops; a SQLite file (here in the ignored `local-test` folder) keeps them:

   ```bash
   pnpm --filter @sonolect/sync-service dev     # http://127.0.0.1:8080, in memory
   SONOLECT_SYNC_STORE="sqlite:$PWD/local-test/sync.db" pnpm --filter @sonolect/sync-service dev
   curl http://127.0.0.1:8080/health
   ```

   Set `PORT` for another port. The service listens on `127.0.0.1` only outside production, and never logs a note, a key or a token.

2. Run a desktop development build against it. Plain http works only in `tauri dev`: `tauri build` and `scripts/build-local.ps1` build the interface in production mode, which accepts only https. The browser preview (`pnpm --filter @sonolect/desktop dev`) never syncs.

   ```bash
   SONOLECT_SYNC_URL=http://127.0.0.1:8080 pnpm --filter @sonolect/desktop tauri dev
   ```

   ```powershell
   $env:SONOLECT_SYNC_URL = "http://127.0.0.1:8080"; pnpm --filter @sonolect/desktop tauri dev
   ```

   Settings then shows **Sync between devices**. On Linux the key lives in the Secret Service (GNOME Keyring or KWallet); without one running, the app says sync is unavailable.

3. Run a phone development build against it, from `apps/mobile` (`pnpm exec expo run:android` or `pnpm exec expo run:ios`), with `EXPO_PUBLIC_SONOLECT_SYNC_URL` set in that shell or in `apps/mobile/.env`:

   | Device                 | URL                                                                                     |
   | ---------------------- | --------------------------------------------------------------------------------------- |
   | iOS simulator          | `http://127.0.0.1:8080`                                                                 |
   | Android emulator       | `http://10.0.2.2:8080` (the emulator's address for this computer)                       |
   | Android phone over USB | `http://127.0.0.1:8080`, after `adb reverse tcp:8080 tcp:8080`                          |
   | iPhone                 | Only an https server, such as the hosted one ([docs/sync-setup.md](docs/sync-setup.md)) |

   Expo inlines `EXPO_PUBLIC_` variables when Metro bundles the app, so restart Metro after changing it (`pnpm exec expo start --clear` if the old value sticks). The web build never shows sync.

4. Pair the two: turn sync on in one app's Settings, then join from the other with the 56-character code (or, on a phone, with **Scan code** in Settings › Sync, which reads the QR code in the app). Notes made on one appear on the other within a minute or two; recordings stay where they were made. Joining shares every note with whoever holds the code, so use test notes.

`pnpm --filter @sonolect/sync-service test` runs the service's own tests, including two devices syncing through it over HTTP.

## Rebuild

From PowerShell, run `./scripts/build-local.ps1` (or add `-Release` for an optimized build). Prerequisites: Node 22.12 or later, Rust, LLVM/libclang, CMake, Microsoft C++ desktop tools, and installed workspace dependencies.

For a repeatable engine check, run:

```powershell
./build/'Sonolect Local'/Sonolect.exe --transcribe-file ./local-test/speech.wav ./local-test/ggml-base.bin en | Write-Output
```

A release build is a windowed app, so PowerShell waits for it, and sets `$LASTEXITCODE`, only when its output is piped as above. The command-line modes write to the terminal they were started from.

Source provenance is recorded in `PROVENANCE.md`. The original audited repositories remain unchanged.
