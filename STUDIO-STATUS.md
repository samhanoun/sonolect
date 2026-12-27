# Sonolect for desktop: where it stands

Last updated: 2026-12-26. [docs/product.md](docs/product.md) describes each feature, [docs/desktop-dictation.md](docs/desktop-dictation.md) how a dictation works, and [docs/security.md](docs/security.md) what stays on the computer.

## Works on Windows

- Dictation into any app, with the bubble, the tray, shortcuts, writing rules, dictionary, snippets and an optional clean-up by a text model
- Recordings, calls with both sides, files, speaker detection, the library and its editor
- Speech models on the processor or the graphics card, or a speech service of your own
- Transforms, the assistant, notes, insights
- Reading documents aloud, with voices that run on the computer
- Six languages, dark and light

## Less, or not tried, on macOS and Linux

CI builds both, and runs all native tests on Linux. Nobody has used them day to day yet.

- The text at the cursor, password fields, transforms of a selection, updates and pausing music are for Windows only.
- Pasting goes to the window in front. Afterwards only copied text comes back, no pictures or files.
- A Mac has to allow Sonolect to paste (Privacy & Security, Accessibility). The first steps and the settings ask for it.
- The sound of the computer needs an extra program or driver there.
- The natural voices are not offered yet.

## Not there

- Installers signed by a known publisher: Windows and macOS warn when one is opened. Updates on Windows are signed with a key of our own.
- Note sync is built, but hidden until a server is set up ([docs/sync-setup.md](docs/sync-setup.md)).
- Teams, accounts and billing. The services for them in this repository are not used by the app.

## Known gaps

- The file of a note or of a recording that is damaged is left out of its list without a word. The saved lists (dictionary, snippets, transforms, settings) do say so.

## Before a release

Follow [docs/release.md](docs/release.md). Real microphones, keys and other apps cannot be tested by CI: go through its manual checks.
