# Sonolect

**Speak. Refine. Act.**

Sonolect turns speech into text on your own computer. Hold a key, speak, and the text is written where the cursor is, in any app. It also records calls and transcribes files, keeps a library you can search, and reads documents aloud. No account is needed, and nothing leaves the computer unless you turn on a feature that says so.

[docs/product.md](docs/product.md) describes what it does, and [STUDIO-STATUS.md](STUDIO-STATUS.md) says how far each part is.

## Platforms

- **Desktop** (Tauri 2, React, TypeScript, Rust): Windows is the main one. The macOS and Linux apps are built by CI and do less.
- **Mobile** (React Native, Expo): Android with a voice keyboard, and iOS.
- **Services** (Cloud Run): optional. Only note sync uses one, and only in builds that name a server.

## Repository layout

```txt
apps/        Desktop and mobile apps
packages/    Shared types, validation, config, prompts, UI, and the sync engine
services/    Backend services
infra/       Terraform and Firebase rules
docs/        Product, architecture, security, release and API documents
scripts/     Local build and release checks
tooling/     Build and end-to-end helpers
```

## Local development

Node 22.12 or later.

```bash
corepack enable
pnpm install
pnpm lint
pnpm typecheck
pnpm test
```

### Desktop app

Rust, CMake and LLVM are needed too, and on Windows the C++ tools of Visual Studio. [LOCAL-BUILD.md](LOCAL-BUILD.md#rebuild) has the details.

```bash
pnpm --filter @sonolect/desktop tauri dev
pnpm --filter @sonolect/desktop tauri build
```

The installers are written to `apps/desktop/src-tauri/target/release/bundle/`.

The speech engine is built in. Its models are not: the app downloads the one you choose, or uses a model file (GGML, of Whisper or Parakeet) of your own. See [docs/release.md](docs/release.md#downloadable-models) to serve the speaker model from a mirror.

### Desktop browser preview

`pnpm --filter @sonolect/desktop dev` serves the desktop Studio in a browser. This preview is a developer tool, and the Playwright tests run against it. It is not shipped or hosted. It cannot record or transcribe: it says so before the microphone opens and sends nothing. Recording and local speech need the desktop app (`pnpm --filter @sonolect/desktop tauri dev` or an installed build). One developer setup is the exception: started with `VITE_SONOLECT_API_URL`, with Cloud enabled and Local Whisper as the speech model, the preview transcribes through that Sonolect API. See [docs/voice-capture-device-readiness.md](docs/voice-capture-device-readiness.md#browser-preview).

### Note sync

Notes sync between a user's devices end-to-end encrypted, with no account: a random key shared by QR code or a typed code (`packages/sync-core`, `services/sync-service`). Both apps hide sync unless their build sets the sync server: `SONOLECT_SYNC_URL` for desktop, `EXPO_PUBLIC_SONOLECT_SYNC_URL` for mobile. [LOCAL-BUILD.md](LOCAL-BUILD.md#note-sync-against-a-local-server) runs it locally, and [docs/sync-setup.md](docs/sync-setup.md) hosts it on Cloud Run with `infra/terraform/sync`.

## Security Baseline

Never log audio, full transcripts, selected text, private generated responses, tokens, API keys, payment data, signed URLs, or prompts containing sensitive user data.

## Licence

The source is public under the [Functional Source License](LICENSE.md) (FSL-1.1-ALv2). You may use, change and share it, also inside your company. You may not offer it to others as a commercial product or service that competes with Sonolect. Each version comes under the Apache License 2.0 two years after it was made available.

Code, models and voices of others keep their own licences, see [PROVENANCE.md](PROVENANCE.md).
