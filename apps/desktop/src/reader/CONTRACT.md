# Reader: who builds what (working note, removed before the merge)

Folder `apps/desktop/src/reader/` (tests beside the code: `src/reader/*.test.ts`, run with
`pnpm --filter @sonolect/desktop exec tsx --test src/reader/<file>.test.ts`). Shared types: `types.ts` (do not edit; ask).

## Import (`import/`)
- `import/index.ts`: `importFile(file: File, options: ImportOptions): Promise<ImportedDocument>` and
  `importPastedText(text: string, title: string): ImportedDocument` (title: the first line, cut at a word, max 60 characters, when `title` is empty).
  `ImportOptions = { signal: AbortSignal; password?: string; onProgress?: (progress: { stage: "reading" | "cleaning"; done: number; total: number }) => void }`.
- Failures are `ImportError` (`import/errors.ts`): `class ImportError extends Error { code: ImportErrorCode }`,
  `ImportErrorCode = "empty" | "tooLarge" | "unsupported" | "legacyWord" | "damaged" | "passwordNeeded" | "passwordWrong" | "scannedPdf" | "protected" | "pdfUnavailable" | "cancelled"`.
- `ACCEPTED_FILES: string` for `<input accept>`; `MAX_FILE_BYTES` = 200 MiB; text over 20,000,000 characters is `tooLarge`.
- `import/language.ts`: `detectLanguage(text: string): string | undefined` ("en", "fr", "de", "es", "it", "pt", "nl", "ar"), from common words, on a sample from several places.

## Sentences and playback
- `sentences.ts`: `splitSentences(text: string, language?: string): Span[]` (every non-space character is in one span),
  `piecesFrom(blocks: readonly Block[], position: Position, language: string | undefined, options?: { firstPieceShort?: boolean }): Generator<SpeechPiece>` (skips notes and blocks with nothing to say; a position inside a sentence starts at that sentence),
  `sentenceAt`, `nextSentence`, `previousSentence`, `nextParagraph`, `previousParagraph` on `(blocks, position, language) => Position | null`,
  `spokenCharacters(blocks, position?)`: characters read aloud, in all or before a position.
- `player.ts`: `createReaderPlayer(deps): ReaderPlayer`, no React, no Tauri, no DOM globals (everything injected), see the brief.
- `readerNative.ts`: the Tauri calls below, errors through `nativeProviderCall`.
- `readerStore.ts`: zustand store `useReaderStore`, wires the player, the library, the voices and the preferences (`sonolect.reader.v1` in localStorage).

## Native commands (Rust)
All reject with an English sentence that has a `native.*` locale key.
- `reader_voices() -> { id, name, language, engine: "natural"|"system", installed, downloadBytes }[]`
- `reader_download_voice({ voice }) -> null`; event `reader-voice-progress` `{ voice, doneBytes, totalBytes }`; `reader_cancel_voice_download() -> null` (the download then rejects with "The voice download was cancelled.")
- `reader_remove_voices() -> null`: deletes every downloaded natural voice.
- `reader_speak({ voice, sentences: string[], generation: number }) -> ArrayBuffer`: 4 bytes little endian length N, N bytes UTF-8 JSON `{ durationMs, sentences: { startMs, endMs }[] }`, then a WAV. One at a time in the order asked. Rejects with "Reading was cancelled." when `reader_cancel_speech({ generation })` was called with this generation or a later one.
- `reader_cancel_speech({ generation }) -> null`: drops the jobs of that generation and of earlier ones.
- `reader_save_book({ book: { title, author, language, format, blocks, chapterList, warnings, characters } }) -> BookSummary`
- `reader_list_books() -> BookSummary[]` (last opened first), `reader_open_book({ id }) -> Book` (sets openedAtMs),
  `reader_save_position({ id, position, charactersRead }) -> null`, `reader_rename_book({ id, title }) -> null`, `reader_set_language({ id, language }) -> null`, `reader_delete_book({ id }) -> null`, `reader_purge_books() -> null`
- `reader_export({ title, voice, pieces: string[][] }) -> string` (the path of the Ogg Opus file written in the Downloads folder); event `reader-export-progress` `{ done, total }` in pieces; `reader_cancel_export() -> null` (rejects with "The export was cancelled.")

## Files by owner
- import: `src/reader/import/**`, `package.json` + lockfile (pdfjs-dist)
- playback: `src/reader/sentences.ts`, `player.ts`, `readerNative.ts`, `readerStore.ts` + tests
- interface: `src/components/StudioSpeech.tsx`, `src/components/reader/**`, `src/reader.css`, `src/locales/en.ts` + `fr.ts` (one block), `StudioShell.tsx` (few lines), `e2e/reader.spec.ts`, `e2e/support/mockTauri.ts` (one block), the speech parts of `e2e/studio.spec.ts` and `french.spec.ts`
- books: `src-tauri/src/reader_books.rs`, `src/privacyControls.ts` + its test
- voices: `src-tauri/src/reader_voices.rs`, `natural_voice.rs`, `spoken_text.rs`, `system_voice.rs`, `Cargo.toml`, `main.rs`

## Agreed with the dictation thread
- `recordingState` in `appStore` keeps its place and its values: the reader may read it to pause when a dictation starts.
- `model_download.rs` belongs to this work. Resume and cancel are written for any pinned model (a cancel flag and an event name passed in, nothing about voices in the helper), so that the speech models can use them later. The present callers keep their behaviour and their signature, or get a one-line change.
- Their open PR 217 touches `main.rs` (command list), `en.ts` and `fr.ts` (dictionary, snippets, spoken), `mockTauri.ts` (one case), `studio.css`, `appStore.ts` and `local_engine.rs`. Keep our lines apart from theirs: our own block, never a reformat of the lines around it.
