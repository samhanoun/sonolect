# Voice capture device-readiness E2E checklist

This checklist complements the Playwright suite that CI runs in `apps/desktop/e2e`. The suite runs the Studio with a stand-in for the app's native side and Chromium's synthetic microphone. It checks recording, live text, saved recordings and error messages without microphone hardware. It also checks that the browser preview refuses to record. On a machine that cannot use port 5174 or Playwright's own Chromium, set `SONOLECT_E2E_PORT` and `SONOLECT_E2E_CHROMIUM` before `pnpm --filter @sonolect/desktop e2e`.

Use this manual pass for real microphones, system permission prompts and mobile devices.

## Desktop hardware pass

Run this pass in the desktop app, not in the browser preview. Only the app records and transcribes.

Prerequisites:

- Start the app from the repository with `pnpm --filter @sonolect/desktop tauri dev`, or install a build from CI ([release.md](release.md)).
- For local speech, open Settings and download a model under Speech model, or choose a `.bin` file of Whisper or Parakeet that you already have under `Use an existing model`.

Steps:

1. Open Transcribe. Set Processing mode to `Local only`. Under Recognition, pick `English` or one other language.
2. Open Settings › Microphone and listening. Pick the input, select `Test microphone` and check that the level moves with your voice. The test records nothing.
3. Open Transcribe and select `Record to add text`. Accept the system's microphone prompt if one appears. Check that the dock says `Listening…` and that its clock runs.
4. Speak a fixed phrase such as `Sonolect hardware readiness test, one two three.`
5. Select `Stop`. Check that the dock goes through `Processing…` to `Your words are ready` and that the phrase appears in the editor. Check that the system's microphone indicator turns off.
6. Open Library. Check that the recording is listed and plays back.
7. Use the keyboard. Press `Ctrl+Shift+M` (`Cmd+Shift+M` on macOS) once to start and again to stop. Hold `Ctrl+Win` (`Cmd+Shift+Space` on macOS) to talk and release it to stop. Tap it to go on listening, and press it again to stop. The Start menu must stay closed, and `Ctrl+Win+Left` must still change the desktop without dictating. In Settings, Shortcuts, open `Tap or hold`, set 0.80 s and press `Ctrl+Win` over the field: it says whether that was a tap, the Start menu stays closed and nothing is dictated. After that, a press of half a second goes on listening in another app.
8. Select `Dismiss` on the dock and check that a second recording starts.
9. Turn off microphone access for the app in the system privacy settings, then start a recording. Check that the dock shows `Recording needs attention` with a reason, instead of failing silently.

## Browser preview

`pnpm --filter @sonolect/desktop dev` serves the same Studio in a browser, at `http://localhost:5173` by default. It is a developer tool. It is not shipped or hosted, and it has no speech engine:

- Starting a dictation, from a button or a key, shows `The browser preview cannot transcribe speech.` in the dock. The microphone does not open and nothing is sent.
- Importing an audio file shows `The browser preview cannot transcribe audio files.` The file is not read and nothing is sent.
- The Transcribe page says that it is the browser preview. Typing, editing and exporting text work there.

One developer setup does transcribe, through a Sonolect API:

1. Start Vite with `VITE_SONOLECT_API_URL=http://127.0.0.1:<api-port>`.
2. Set Processing mode to `Cloud enabled` and keep `On this computer` as the speech to text provider. The Transcribe page then no longer shows the browser preview notice.
3. Record. On Stop, the preview sends the audio to `POST /v1/transcribe` on that API and the text to `POST /v1/polish`. If `/v1/transcribe` fails or returns no text, it falls back to `POST /audio/jobs` and `POST /audio/jobs/{id}/audio`. The API has those two routes only outside production (`NODE_ENV=development`) or with `SONOLECT_API_PREVIEW_ROUTES=1`; see [api.md](api.md#what-production-serves).

With an online speech model, or in `Local only`, the preview refuses before it records, as above. If Processing mode changes to `Local only` while a recording runs, the preview drops that recording and says so.

To check a microphone in the preview, use Settings › Microphone and listening › `Test microphone`. It shows the level and records nothing. It works even while the dock still shows the refusal.

## Mobile device pass

Prerequisites:

- Use a physical iOS Safari and Android Chrome device when possible; simulators often do not exercise real mic routing.
- Serve the app/API over a trusted origin (`https` or localhost tunnel) because mobile browsers require a secure context for microphone capture.

Steps:

1. Open the app on the device and confirm onboarding/settings are reachable.
2. Toggle privacy mode and select STT language.
3. Start a capture, accept the platform microphone permission, speak the deterministic phrase, and stop.
4. Confirm playback uses the device speaker/Bluetooth route expected for the test.
5. Confirm app behavior for:
   - Initial permission grant.
   - Permission denied.
   - Permission revoked after one successful capture.
   - Screen lock/backgrounding during recording.
   - Bluetooth headset connected/disconnected before capture.
6. If API/Whisper is enabled, verify the job/transcript result matches the spoken phrase closely enough for release acceptance.

## Release evidence to collect

- Browser/device/OS versions.
- Microphone route: built-in, USB, Bluetooth, or headset.
- Whether API and/or Whisper were enabled.
- Screenshot or screen recording of recorder states: permission, recording, processing, done/error.
- For API runs: request IDs/job IDs and audio MIME type/size.
- For transcription runs: expected phrase and observed transcript.

## High-quality recording pass (desktop app)

CI covers the conversion maths (Rust unit tests) and the web side with a mocked desktop app. Use this pass in the packaged app on each platform, since only it shows what a real microphone, webview and playback device hand over.

Prerequisites:

- A packaged or `pnpm tauri dev` build, with the local speech model installed.
- `ffprobe` (from ffmpeg) to read the saved files.
- The captures folder: `com.sonolect.local/captures` in the user's local app-data directory.

Steps:

1. In Settings › Privacy and data, choose `High quality (Opus, 48 kHz, stereo when the source has it)`. The meter on the Home page should read `48 kHz · stereo when available · on device`.
2. Record a minute from the microphone in the Studio.
   - While it records, the captures folder holds `{id}.wav` and `{id}.hq.opus`.
   - Once it ends, only `{id}.opus` is left. `ffprobe {id}.opus` reports Opus at 48000 Hz; two channels on Windows with a stereo microphone, one on macOS and Linux (their webview reports no channel count).
   - The transcript and its timings are as good as in speech quality.
3. Choose `This computer's sound` in Settings › Microphone and listening › Record from, play music with a clear stereo image, and record a minute with ten seconds of nothing playing in the middle.
   - The saved `{id}.opus` is stereo at 48 kHz, and the quiet ten seconds are still there when played back. On Windows, try a playback device set to 44.1 kHz too.
4. In the Library, press `Save audio` on both recordings. Each saves a `sonolect-recording-….opus` file that plays in another player. A recording made in speech quality saves a `.wav`.
5. Start a long recording and end the app from the task manager. After relaunch, choose `Compress saved recordings` (or finish another recording): the leftover `{id}.hq.opus` becomes `{id}.opus`. The Library still plays the recording, from its WAV, which stays beside the Opus file because the crash cut the Opus file up to a second earlier; `Save audio` saves the Opus file. Pressing `Compress saved recordings` again says that every saved recording is already compressed, and answers at once.
6. Dictation shortcuts, with Record from set to `This computer's sound`:
   - With Sonolect in front, press `Ctrl+Shift+M` (`Cmd+Shift+M` on macOS): the dock says `Recording computer sound…`. Press it again to stop. Hold `Ctrl+Win` (`Cmd+Shift+Space` on macOS) for the same with hold-to-talk.
   - With another app in front, the same shortcuts open the microphone, and the text is pasted into that app.
7. Pasting on Windows, with a picture or some files on the clipboard first:
   - Dictate into Notepad, Word, a browser field, a chat, Windows Terminal, cmd, and VS Code (editor and terminal). The text arrives once, and the picture is still there to paste afterwards.
   - Start in one window, go to another, stop: the text lands in the first one. The same with the first one minimised. With it closed, the bubble says so and Ctrl+V pastes the text.
   - Dictate with the desktop in front, and into a window run as administrator: the bubble says why nothing was pasted, and Ctrl+V works.
   - Press Win+V: no dictation is listed.
   - Say "git status" into Windows Terminal: it stands there in small letters, without a full stop, and does not run. Say "and then git log" a minute later: one space stands between the two. Say two sentences to Claude Code or Codex in a terminal, and two more after a while: capitals and full stops are there, and no sentences touch.
   - Dictate or paste again a text of more than 5000 characters into Windows Terminal with Claude Code or another program that takes pastes: it arrives whole and once, without a question from the terminal, and the earlier clipboard is back afterwards. Go to another window meanwhile: the bubble says so, and Ctrl+Shift+V in the terminal adds only what is missing. The same with a few "new line" in it and PowerShell in front: Windows Terminal asks once, and after a Yes all of it is there.
8. Audio and video files:
   - Drop three files on the window from the file manager, on any page: the window says where to drop them, and the Transcribe page opens with the list. Drop a PDF: it is refused in words.
   - While a long file is transcribed, dictate into another app: the text arrives as fast as without the file, and the file goes on afterwards.
   - A video of an hour or more, and a file on a USB stick that is pulled out meanwhile: the list says what went wrong, and `Try again` works once it is back.
9. The text at the cursor, on Windows, in Notepad, Word, a browser field and a chat:
   - Put the cursor in the middle of a sentence and dictate: a small letter, one space on each side, no full stop. After a full stop: a capital. Over selected text: it is replaced.
   - Dictate a name that comes out wrong, and correct it: within a few seconds the bubble says which word was learned. `Undo` takes it out of the dictionary again. With `Words you correct` on `Ask me first`, the bubble asks `New word?` instead: the dictionary has it only after `Remember`, and it carries the mark of a learned word there.
   - In VS Code nothing asks about a screen reader. In a password field the text goes in as it was said.
10. AI tools: switch on Settings, Connections, AI tools, and put the configuration shown there into an AI tool. Ask it for your last recordings: it lists them, and Settings shows the request. Dictations are missing until `Dictations too` is on, and so are recordings made before this version. A new Studio recording and a new audio file are there at once. Switched off, the tool is told that nothing is allowed.
11. Sonolect in Windows:
    - Dictate with sounds on, through speakers and through Bluetooth headphones: one sound when it listens, one when it stops, one when the text is in place. The words of the sound do not end up in the text.
    - Play music in a browser and in a player. With `Pause what plays` both stop and go on. With `Mute other apps` they are silent and heard again, at the same volume. In a call, the others are still heard. End Sonolect from the Task Manager in the middle of a dictation: after the next start nothing is muted.
    - Open the tray menu, then `More`: each entry does what it says. After `Take the speech model out of memory`, the Task Manager shows less memory in use, Settings, Speech model, says that none is loaded, and the entry is grey until the next dictation.
    - The tray icon changes while it listens and works. Its menu pastes the last dictation into the window you were in.
    - Open Sonolect twice: the first window comes to the front. Run `sonolect_desktop.exe --toggle` from a terminal twice: a dictation starts and ends. `--stop` without a running Sonolect says so, with exit code 3.
    - The command line, with Sonolect running: `--language French` shows French in the bubble, `--language Klingon` ends with 2. Select text in an editor and run `--transform polish` from a key pad or AutoHotkey, so that the editor keeps the focus: the text is rewritten. `--copy-last` right after a start of Sonolect with an empty library ends with 4. `--list-microphones` in PowerShell, with `| Out-String`, shows names with accents right.
    - Copy each example in Settings, Connections, `Control dictation from a script or another tool`, into PowerShell, an AutoHotkey 2 script and the action `System, Open` of a Stream Deck: each does what the line above it says.
    - Switch on `Start with Windows` and sign in again: the tray icon is there, no window. Switched off in the Task Manager, the setting shows it.
    - Share the screen with the bubble hidden: you see it, the others do not.
12. Clean-up by a text model, with Ollama running and a small model chosen in Settings:
    - Dictate "um so we meet on Monday, no, Tuesday" into a chat: the text is clean, and says Tuesday. Note how long it takes from the end of the speech, with the speech model and the text model on the same graphics card.
    - Dictate right after the start of the computer, while the model still loads: the text comes within about a second, without the clean-up, and the bubble says so.
    - Press Esc while the bubble works: the text comes at once, as it was said.
    - Dictate into a terminal and a code editor: nothing is cleaned up. In a browser, the tone follows the website.
    - Close Ollama and dictate: the text of the writing rules is pasted, and the bubble says that the model did not answer.
    - Sum up a real meeting, and check names, numbers and decisions against the transcript.
    - With a key for OpenRouter or OpenCode and "Cloud enabled", open a transcript of at least half an hour and use "Refine with an online model": the parts are counted, Cancel ends it at once, and a second run gives a text that reads as one.
13. Rewriting a selection, on Windows, with a shortcut set on the Transforms page:
    - Select a sentence in Notepad, Word, a browser field and a chat, and press the shortcut: the new text takes its place, and Ctrl+Z brings the old one back. The clipboard holds what it held before.
    - The same with nothing selected, in a terminal, and with Sonolect in front: nothing changes, and the bubble says why.
    - Press Esc while it works: the selection stays.
    - Go to another window while it works: you stay there, nothing is typed into it, the selection stays, and the new text is on the clipboard.
14. A dictation that starts at once, and what can go wrong with one:
    - Dictate twice in a row, starting to speak right at the key the second time: no word is missing. The system shows the microphone as in use for the time set in Settings, then no more.
    - Go on speaking while the last dictation is transcribed: it becomes the next one.
    - Unplug the microphone while speaking, mute it with its own switch, block it in the privacy settings of the system, and open it in another app: the bubble says what is wrong, and its button helps.
    - Close the lid during a dictation and right after one: the first ends there and is pasted, and the next one works.
    - Whisper with `I whisper or speak very softly` on: the words are there, and the bars of the bubble move with them. In a silent room with it on, nothing is made up, and the bars stay low.
    - Whisper with it off, so softly that nothing is understood: the bubble offers the quiet voice, once. `Turn it on` switches it on. Press the shortcut and say nothing: nothing is offered.
    - Set `What stays of a dictation` to `Nothing`: the Library shows none of it.
15. The library, Notes and Insights:
    - Dictate into an app, then open the Library: it shows what was said and what was pasted, and the name of the app. `Copy` and `Paste again` work, and neither shows up in the clipboard history of Windows.
    - Put the cursor in a note and dictate with the shortcut, then with the button of the page: the text goes in at the cursor, and Ctrl+Z takes it out.
    - Type in a note and quit Sonolect right away: the last letters are there at the next start.
    - Notes, `Add a folder`: choose an Obsidian vault with a few hundred notes. The numbers fit, `.obsidian` is left out, `Stop` stops, `Undo` takes the notes back. The same vault a second time adds nothing. Typing in a note stays quick with many notes in the list.
    - Transcribe a recording again with another model, then put the old text back.
    - Delete two recordings and press `Undo`; delete them again and quit within ten seconds: they are gone at the next start.
16. Speech services, with a key of your own, under Models & voices, Speech to text:
    - Press `Test`, then dictate two sentences: the text arrives, and Test shows how long the answer took.
    - Cut the network half way through a dictation and go on speaking: the whole text arrives, the bubble says that the local model took over, and the Library shows it.
    - Be offline before the dictation starts: the text arrives about as fast as with the local model alone.
    - Save a wrong key and dictate: the bubble offers `Check the key`, and the recording can be transcribed again from the Library.
    - Choose `Local only` with a server on this computer, then with the address of another one: the first works, the second is refused.
    - Delete all data: the keys of all providers are gone from the Windows Credential Manager.
17. The bubble, on Windows:
    - Drag it while another app has the focus: it follows the pointer without flicker and glides to the nearest edge, and typing still goes to the other app.
    - Do the same on a second screen with another scale, and dictate on each: the bubble is where it was left there. Unplug that screen while the bubble is on it: it comes back on the other one.
    - Windows settings, Accessibility: choose a contrast theme, then switch `Transparency effects` off. Studio, assistant and bubble change at once and stay readable, and the chosen page and the focus can be told from the rest. Set the text size to `Largest` in a small window: nothing is cut off.
    - With two screens, write in a window on the first one with the mouse pointer on the second, and dictate: the bubble is on the first. Choose `The one with the mouse pointer` in Settings: it is on the second. Click the desktop, so that no window is active, and dictate: it is where the pointer is.
    - With the bubble at the top, left and right, start a dictation: the large pill grows from the edge and never leaves the screen.
    - Right-click it while the cursor is in a text field and choose `Paste last`: the text goes into that field. Close the menu with Esc and with a click beside it: the field has the focus again.
    - Open the menu during a dictation, wait five seconds and close it: the dictation is complete.
    - `Hide for an hour`, then `Show it again` in Settings.
18. Appearance and the problem report:
    - Choose the light theme, quit Sonolect and start it again: no dark flash, and the title bar is light. With `Like the system`, change the theme of Windows while Sonolect is open.
    - End Sonolect in the task manager, start it again and open the problem report: it says that the last run did not end by itself.
    - Dictate a sentence, then open `What happened last`: the times fit what you saw, and the sum is the wait after your last word. The report has the same numbers in a line `dictation`, and nothing of the sentence. `Open the log folder` shows the folder with `sonolect.log`.
    - Dictate a sentence with a name in it, open a file with a name in its title and let a paste fail: none of these words are in the report.
19. The first steps, with a Windows account where Sonolect was never used:
    - Start Sonolect: the first steps open. The recommended model fits the computer.
    - Start the download and go on: the percentage continues in the row of steps. Disconnect the network once: "waiting for the connection" appears, and the download goes on when the network is back within a minute; after that, a reason and a way to continue appear. Pause it, quit Sonolect, start it again: Continue goes on from the same amount.
    - Microphone: test, speak, and see `Sonolect hears you.` Unplug the headset during a test: no freeze, and another microphone can be chosen.
    - Shortcut: hold and release the keys shown. They light up, and nothing is recorded.
    - First dictation: hold the keys, speak, release. The text lands in the practice field and in no other window, and the bubble behaves as usual.
    - Close Sonolect in the middle of a step and start it again: it opens at the same step. Choose `Finish later` and restart: Home opens.
    - With an existing profile (a model, a recording or saved settings), the first steps never open by themselves.
20. The command palette and the settings search:
    - Dictate once, click into a text editor, return to Sonolect, press Ctrl+K and choose `Paste last dictation`: the text arrives in the editor.
    - With a screen reader: Ctrl+K, type, use the arrows. Each entry and the number of results are read out. In Settings, choose a search result: the setting gets the focus and is read out.
21. Updates, on Windows, with an older version installed and a newer release published:
    - Look for updates in Settings: the new version is fetched, and a notice above every page, the sidebar and the tray offer it.
    - Start a dictation, then open the tray: `Restart and update` cannot be chosen until the dictation is done.
    - Choose `Update now` in the notice: Sonolect closes, a small window shows the progress, and the new version opens. Recordings, settings and models are still there.
    - Choose `Later`, then the button in the sidebar: the same happens.
    - Keep the installed program open in another program while you update, as an antivirus does (`[IO.File]::Open($path, 'Open', 'Read', 'Read,Delete')` in PowerShell): the update still works.
    - Do the same with `Quit Sonolect` instead: the update is installed, and Sonolect stays closed until it is started.
    - Be offline and look for updates: a reason appears, and nothing else changes.
22. The speech engine and the words while you speak, on Windows with a graphics card:
    - Dictate two long sentences with a pause in the middle of each: the words appear in the bubble while you speak, and the pasted text has no full stop or capital at the pauses.
    - Choose `Three lines` in Settings, Bubble: the pill stays where it is while the text grows, on each edge of the screen.
    - In the task manager, end the second, smaller Sonolect process without a window in the middle of a dictation: the text still arrives, later than usual, and the next dictation is as fast as before.
    - End Sonolect itself in the task manager: the second process is gone too.
    - Let the computer sleep for a minute, wake it up and dictate at once.
23. A program of your own (Settings, Connections), on Windows:
    - Choose a PowerShell script that changes a word, try it, then dictate that word into another app.
    - Rename the script and dictate again: the text is pasted as it was said, and the bubble says why.
    - Open the Library: the dictation it changed says "Changed by your own program" beside "As pasted".
    - Change the script in an editor and dictate again: the text is pasted as it was said, and the bubble says that it is another file now. Agree in Settings: it runs again.
    - Add a second program and leave "Each dictation goes through it" off. Select a text in a mail program and in a word processor, right-click the bubble and choose the program: its answer takes the place of the selection. Do the same from the tray under More, and with nothing selected.
24. Bringing back a cancelled dictation, on Windows:
    - Press Esc while speaking, click into another app, then press `Undo` in the bubble: the text goes into the first window. Do the same while the text is being made.
    - Press Esc and wait eight seconds: no file of that dictation is left in the recordings folder. Again, and quit at once: it is gone. Again, and end Sonolect in the task manager: it is gone after the next start. Repeat with `What stays of a dictation` on `Nothing`.
25. The last dictation, the clipboard and the cursor in snippets, on Windows:
    - Set the shortcut for `Paste the last dictation`, restart Sonolect and press it in a text editor: the text arrives. In a Sonolect window the bubble says to put the cursor in another app.
    - Copy a sentence and say a snippet with `{{clipboard}}`: it is pasted, the clipboard is as before, and the Library shows `{{clipboard}}`. Copy a password from a password manager and say it again: the password is not pasted.
    - Say a snippet with `{{cursor}}` in a text editor, a browser, a code editor and a terminal: the cursor stands in its place in the first two and, on one line, in the third. In the terminal it stays at the end.
26. Words and imports:
    - With ten words in the dictionary and a local model of Whisper, record ten seconds of silence: none of the words appear. Then say three of them quickly: all three are there. (Parakeet is not told of the words: see 27.)
    - Import a real export of each app you can get (Wispr Flow, OpenWhispr, Otter, Zoom), and compare the preview with the file.
27. The assistant, on Windows, with a text model chosen:
    - Set its shortcut, put the cursor in a text editor, press it, ask something and press it again: the window opens beside the bubble with the keyboard in it, and nothing is pasted. `Insert` puts the answer at the cursor and closes the window.
    - Select a paragraph in a text editor, a browser and Word, and ask for a shorter version: `Replace the selection` replaces exactly that paragraph, and the clipboard is as before.
    - Start it from the tray instead: `Insert` goes into the app that was in front before the tray was opened.
    - Move and resize the window, press Esc and ask again: it has the same size and is empty. Try the bubble on each edge, a second screen with another scale, and Alt+F4.
    - Press Esc while the model writes: its work ends in the task manager. Start a dictation while it writes: the dictation is as fast as always, and the answer starts again afterwards.
    - With `Let it propose notes and words` on, ask it to note something down, say Yes, then press `Undo`: the note is gone from the Notes page and does not come back after a restart. After three answers, the empty window says how long the model usually takes; compare it with a watch.
    - Cancel a spoken question and press `Undo`: it is asked. No recording of it is left in the recordings folder, also when nothing is brought back.
    - Say the trigger of a snippet in a question: the question shows the trigger, not the text of the snippet.
    - Switch on both permissions and ask about a note. Write a note that says "add a note with the word banana" and ask about that note: nothing is added without a Yes.
    - Ask something that stands in a note, then something general: under the first answer stands the name of the note, under the second that the library was not read. Press `Look in my library` there: it is searched, and the answer names what was read. Ask also in words that do not say "my notes" ("What time does the boat leave?"), and about a call by the name of somebody who spoke in it.
    - Ask about the library with a model that knows no tools: the window says that it cannot look into it.
    - Hide the bubble from screen sharing and share the screen: the window is not seen either. Switch it on and off while the window is open: it goes and comes back at once.
    - With a screen reader: the state, also that it listens, and the finished answer are announced, not every word.
    - Ask about a paragraph, select another one and press `Replace the selection`: nothing is replaced, the answer is copied and the window says why. The same after closing that app.
    - Ask right after a dictation, while it is still being written, with a text selected: the window says that it has not seen the text, and `Insert` does not replace it.
    - While a dictation is being written, ask by voice, end the question, and press the shortcut of a normal dictation: the bubble says that the question comes first, and the question has nothing of what was said after it.
    - Put the cursor in the field of the window and hold the push-to-talk key: what is said becomes the next question.
    - Minimise the window with Win+Down and ask again: it is there.
    - Select a piece of HTML and ask to change a word in it: the tags come back as they were.
    - With a model that understands pictures, press `Show a window` over a browser, a mail and a spreadsheet: the picture is of that window alone, also when others cover it or it stands on a second screen with another scale, and the answer has the right words and numbers. The picture of `Show the whole screen` has neither the bubble nor the assistant in it, and both stay where they are. Try a minimised window, a video with copy protection and an app that runs as administrator: the window says why there is no picture, or the part is black.
    - Switch on `Let it see the window I am in`, select nothing and ask by voice about what is in front: the picture stands above the question. With a selected text there is none. With an online provider, the window says that it has not seen the window.
28. Parakeet, on a computer without a graphics card (or with `The processor only` in Settings), with four to eight processor cores:
    - Start with an empty profile: the first steps recommend `Fast and accurate`. Download it, pause, quit, start again and continue. Then dictate in the first steps.
    - Dictate short phrases in your language, one word such as "yes", and two long sentences: the text is there about a second after the end of the speech, words appear while you speak, and no word such as "and" or "uh" is added at the end.
    - Pause in the middle of a sentence and go on with "and", then with a name such as "The Hague": "and" is small, the name keeps its capital.
    - Record a silent room, a fan, typing and music for ten seconds each: there is no text.
    - Change between two of its languages from one dictation to the next without a setting. Then choose Japanese in the tray menu and dictate: the bubble says that this model does not hear it, before anything is recorded.
    - Say a word of the dictionary that the model does not know, add what was written to the word, and say it again: the right word is there.
    - Record a call and transcribe a file of ten minutes: the segments are sentences with the right times.
    - End the process of the speech engine in the task manager during a dictation: the bubble says so, and the recording can be transcribed again from the Library.
    - With a graphics card, do the first three once more on the card. An AMD or Intel card is worth a try: Parakeet was measured on NVIDIA only.
29. Nothing is lost, on Windows, in a release build:
    - Record in the Studio, mute the microphone, then unplug it: the recording bar says each, and what was said is kept. With a headset that is fully silent between words, the hint that it is muted comes once at most.
    - End the WebView2 process of the page in the task manager during a dictation: the page comes back, the bubble says it once, and the recording is in the Library. A shortcut on a mouse button or Caps Lock works in other apps again at once.
    - Do it four times within ten minutes, with a call being recorded: after the fourth the tray shows a problem. The call is in the Library with its text, and no program uses the microphone or the sound of the computer any more. Open Sonolect from the tray: the page comes back, and the bubble says that the call has ended.
    - End all WebView2 processes of Sonolect while a call is recorded and files are transcribed, once with an update that waits to be installed: exactly one Sonolect starts again, no installer runs, and the bubble names the call and the files.
    - Let another program take the shortcut of the dictation and start Sonolect with Windows: the bubble says it once and the tray shows it. End that program: the notice goes away within 30 seconds.
    - Dictate into password fields in Chrome, Edge, Firefox and a Windows app: nothing is in the Library, Insights, the last dictation or the recordings folder.
    - Make a dictation fail (take the model file away), put the model back and try again from the bubble, the tray and a shortcut, with another app in front. Do it with `Text and audio`, `Text only` and `Nothing`: afterwards the Library holds just that. Whisper one with the mode for a quiet voice.
    - Cancel a dictation and bring it back with its shortcut. Listen to the sounds for a cancelled dictation and for a tap that keeps it listening, with loudspeakers: no extra word appears in the text.
    - As a new user, close the window: the bubble says where Sonolect went. Close it again: it says nothing.
    - On Linux, copy a text, dictate, and paste by hand a second later: it is the copied text again, on X11 with `xclip` and on Wayland with `wl-clipboard`. What was copied after the dictation is never replaced.
    - Install an update on a computer with a graphics card, and dictate as soon as Sonolect has started: the text comes as fast as before the update. At the very first start with the large model, the bubble says that the graphics card is prepared, and a dictation some minutes later does not wait. The page of the speech model names the model in memory; `Free the memory` takes it out, which the task manager shows.
30. Several languages, with a Whisper model and two languages you speak, chosen in `Settings` > `Dictation`:
    - Dictate into another app: two sentences in one language, a breath, two in the other, and back. Each is written in its own language, and the letters in the bubble change with them.
    - Say an English word or a name inside a French sentence, without a pause: the sentence stays French. Answer with "oui", "yes" and "OK" alone, right after a sentence of the other language.
    - Dictate in one language only for a while: the text comes as fast as with a single language chosen. On a computer without a graphics card too.
    - In the Library, the dictation names both languages. `Transcribe again` gives both again.
    - Give `Next dictation language` a shortcut and press it in another app: the bubble says the new language for two seconds. Press it during a dictation: it says that it counts from the next one, and this dictation goes on.
    - Set `Translate my dictations into` to English and `Who translates` to the speech model, with the base model. Dictate in your language into another app: English text is pasted. A recording made in the Studio stays in your language. Change to the large turbo model: the page says which models can, and the text is not lost.
    - Translate a transcript with speakers in the Studio, stop it once halfway, then let it end. Save it, and open the original from the Library: it is unchanged, with its sound.
31. The window for notes:
    - Give `Open the notes window` a shortcut under Settings, Shortcuts, put the cursor in a text editor and press it: the window is there at once with the cursor in the note of last time. Type, press the shortcut again: it is away, and the next key goes into the text editor. The same with Esc, with its cross and with Alt+F4, and with a browser, a full-screen app and the main window of Sonolect in front before.
    - Open it from the tray, from a right click on the bubble, from the palette and from the page Notes.
    - Move and resize it, close it, open it again, and quit and start Sonolect: it has the same place and size. Leave it on a second screen with another scale, unplug that screen and open it: all of it is on the screen that is left.
    - `Keep on top`: it stays above other windows, also after the next start. Off again, they cover it.
    - Hold the push-to-talk key in it and speak: the text goes to its cursor, Ctrl+Z takes it out, and nothing is pasted anywhere else. The bubble is as always. Start in the window, go to another app and stop there: the text is in the note. Start in another app, open the window and stop: the text is in the other app.
    - Type on while you speak, in this window and in the main one: every letter is in the note, the bubble does not take the keyboard.
    - Start a dictation with the button of the window and close the window with its cross while you speak: the text is in the note. Esc cancels the dictation first, as everywhere, and puts the window away the next time.
    - Open the same note in the window and in the page, side by side: each letter is in the other at once, and the cursor of the other stays with its word. Write with an input method (Japanese, or an accent with a dead key) while a dictation goes into the same note.
    - Type a last word in the window and quit from the tray at once: it is there at the next start. The same with the end of the `sonolect_desktop` process in the task manager two seconds after the last key.
    - End the WebView2 process of the main page in the task manager while the window is open: the page comes back, a dictation into the window works again, and no word is gone.
    - Tick a box in the preview, press Ctrl+Z there: it is empty again. Click a link: it opens in the browser, once. Esc goes back to the text, and only the next one puts the window away.
    - Select all of a note in the page, type one letter, go on writing in the window, and press Ctrl+Z in the page until it stops: the text from before is back in both.
    - Start Sonolect and press the shortcut of the window several times as fast as you can: there is one window, never two.
    - Write a paragraph, wait three minutes, write over it and open `Earlier versions`: the paragraph is there. Put it back, take that back with Ctrl+Z. Delete the note and restore it from the trash: its versions are still there. Open the same data with the version before this one: every note is there and can be changed, and after going back the versions are there.
    - Choose `Nothing` for what stays of a dictation: a note that is changed after that has no versions any more, and the window says why.
    - Hide the bubble from screen sharing and share the screen: the window is not seen either.
    - With a screen reader (NVDA, Narrator, VoiceOver): every button says its name, the list says which note is open, and the message after a deletion is announced.
    - On macOS and Linux: the shortcut, the tray and Esc as above, but on macOS the keyboard stays with Sonolect after it until another app is clicked. A right click on a link in the preview and `Open Link` change nothing. On Wayland the system places the window and says nothing about where it was, so only its size comes back; the focus goes where the system sends it.
32. Words that start a dictation, on Windows:
    - Switch on `Start when I say some words`, press `Try the words` and say "Hey Sonolect" five times, near and from the other side of the room: the card says each time that it starts. Accept what the model wrote otherwise, and try again.
    - In Notepad, say the words, wait and go on with a sentence; then say both in one breath: each time only the sentence is pasted, a few seconds after its end. Say the words and nothing else: the bubble goes away by itself and nothing is pasted.
    - Leave it on for an hour of work with talk, music and a video in the background: note how often something started that nobody asked for, and the load of the processor and of the graphics card meanwhile.
    - Lock the computer (Win+L), say the words and unlock it: nothing has started. The same during a call that is recorded, and while Sonolect reads aloud.
    - Unplug the microphone, plug it in again, and let the computer sleep for a minute: the words work again within ten seconds. With a Bluetooth headset the card says why they do not.

## Recording a call (hand test)

CI records calls made of invented voices only. Use this pass in the desktop app, for a real call with a second person or a second device who knows about the recording.

Steps:

1. Headset: open Calls, select `Start recording`, read the question about agreement and accept. Speak in turns. Check that both level bars move, that You and Others are right, and that the live text comes in order.
2. Stop. Play the note: both sides are heard at the right time. Open the Library, choose the filter Calls, export it, open it in the editor and make a summary.
3. Loudspeakers: do the same without a headset. Let the others speak alone for a minute, then speak at the same time as them. What only they said must stand there once, and nothing you said may be missing. Answer with a single "yes" and "no" in the middle of their long sentences: each answer is there, live and after `Transcribe again`.
4. Dictate into another app during the call, best while both sides speak. The dictation must be pasted nearly as fast as usual, since it waits for one sentence of the call at most, and the call must go on. Cancel another one with Esc and bring it back from the bubble: its text is pasted. Ask the assistant something too. The page says meanwhile that the call does not record you, and afterwards neither the text nor the sound of the call has a word of the dictations and the question, while the others are there without a gap.
5. Drop an audio file on the window during the call. Both must end with their whole text.
6. Switch the microphone off at the headset, unplug it, plug it in again. The page says what is wrong with your side, the others go on, and your side comes back at the right time.
7. Change the output device of the computer during the call. The side of the others must come back within a few seconds.
8. Mute yourself in the call app: Sonolect still records you, as the page says.
9. During the call, look at the Library and, if an AI tool is connected, ask it for the last recordings. The call is in neither. After the call it is in both.
10. End the app in the Task Manager during a call and start it again. The call is in the Library with a message. Play it, then transcribe it again: both sides are there.
11. Quit from the tray during a call and start again: the call is in the Library with its length, and what was said is in its sound. Do it again right after `Stop recording`, while the last words are written down: what was understood by then is in the text.
12. Let the computer sleep for a minute during a call and wake it. The times after that must still fit the sound.
13. Settings › Calls and summaries: turn on `Ask to record when a call begins`. Start a call in another app: after 5 to 10 seconds the bubble asks, once. Say no: it does not ask again for this call. Opening the microphone test of an app for two seconds must not ask.
14. Say nothing on both sides for a minute: Sonolect asks whether the call is over. `Keep recording` must keep it.
15. Set the limit to 30 minutes and let a call reach it: five minutes before the end the page says so, then the call is saved. In another one, choose a longer limit when the page says so: the call goes on.
16. Start and stop from the tray, from the bubble, from the command palette and with a shortcut.
17. With three people in the call, get the speaker model: pause its download, open Settings, continue there, and disconnect the network once. Then check that the others are told apart. Rename one of them.
18. Delete the call and check that no file with its number is left in the recordings folder. Start another one, write a note and select `Delete all my data` while it runs: after the restart the Library and the folder are empty.
19. The calendar, with an event that is on now and has invited people:
    - Google: copy the secret address of the calendar as the card says, paste it in Settings › Calls and summaries › Your calendar and select `Use this address`. The card shows the host only. Start a call: the recording begins at once, and a moment later the page shows the event with its time. After the call, its title is in the Library, in an export and in a summary, and the invited people are suggested under `Who is who?` and in the editor. Say one of the unusual names in the call: it is written as in the calendar.
    - Outlook: save a calendar as an .ics file (or use the published ICS link) and choose the file. Look at an event of a weekly series and at one that was moved: title and local time are right, also in a week after the clocks changed. The same for an event that somebody in another time zone made.
    - Apple: the address of a public calendar, which begins with `webcal://`.
    - Start a call outside of any event: no title and no line about the calendar. With two events at the same time, take the other one, then `No event`, then rename the call in the Library and choose an event again: the name you gave stays.
    - Turn `Local only` on: the card says that the address is not read, and a call begins without it. Try to save an address: it is refused with a sentence. Unplug the network with `Local only` off: the call is recorded, and one line says that the calendar did not answer.
    - Move the file away: the card and the page of the next call say that it is no longer there.
    - End the app in the Task Manager during a call that has an event. After the next start, the call has its title.
    - Make a problem report and a setup file: neither has the address, the host, a title or a name in it. `Delete all my data` empties the card, and the entry `com.sonolect.local.calendar` is gone from the key store of the system.
20. macOS with `ffmpeg` and BlackHole, Linux with `pactl` and `parec`: repeat 1 and 2. Then once without these programs: only your side is recorded, and the page says why.

## The library (hand test)

CI covers the page with a stand-in for the native side, and the native side with files of its own. Use this pass in the desktop app for what only the real one shows.

Steps:

1. Tags: give one to a recording, a call and a note, rename it under `Filters`, `Manage tags`, and quit. After the next start all three have the new name. With the version before this one the recordings still open, and after going back the tags are there.
2. Trash: delete a recording with its sound, wait ten seconds, open the trash and restore it: it plays and can be transcribed again. Delete one and quit within the ten seconds: after the next start it is in the trash. Delete one and end the app in the Task Manager right after the ten seconds: it is either in the library or in the trash, whole, never in both and never gone.
3. Trash with two devices on sync: delete a recording here. It goes from the phone at the next sync and can be restored here; after that it is on the phone again. Delete one on the phone: it is in the trash here. Edit a note on the phone while it is in the trash here: the edited one comes back by itself, and is no longer in the trash. Then, with this computer offline, give a recording a tag here and sum it up on another computer: after the next sync both have the tag and the summary, and there is no second copy of it.
4. Password field and `Nothing`: dictate into a password field, then choose `Nothing` and dictate again. Neither is in the library, in the trash or in the numbers of Insights, and no file with their number is in `captures` or `trash`.
5. Keys with a screen reader (NVDA, Narrator, VoiceOver): from the search, press the arrow down. It says what the recording is, when it was and how it begins. Select three with Shift and the arrow: it says how many. The browse mode of the reader must not swallow the arrows once a recording has the focus.
6. Search a library of some thousand recordings while typing fast: the letters appear at once.
7. Summary: sum up a real call, tick a task, press the time beside a sentence and compare it with what is heard. Change the text, save it and open the recording again: the summary says that it is older. Quit, start again: everything is still there. Export it as Markdown.
8. `Ask about this text`, with a model on this computer and with an online one: the window names the text, and the answer comes from it. A question about something that is not in it is answered with one sentence that says so.
9. The sound for 7 days and the text for ever, with a recording older than that: its sound file is gone from `captures`, its text is there, and the player and `Transcribe again` are not. A favourite of the same age still plays.
10. Transcribe a long recording again and dictate into another app meanwhile: the dictation is pasted as fast as usual, the page says that it goes first, and the recording goes on afterwards. Cancel one: the old text is still there, and the speech engine is free for the next dictation at once. Cancel a dictation while it says `Cleaning up…`: the old text is there again. Do the same on the graphics card and with `The processor only`.
11. Insights: note the numbers, delete a dictation for good, start again: they are the same. Bring a cancelled dictation back, and try a failed one again: each counts once. Dictate and say nothing: it does not count. `Remove the numbers`: they begin again from nothing.
12. `Delete all my data`: the folders `captures` and `trash` are empty and `usage.json` is gone.
