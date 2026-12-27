# Sonolect Product Specification

Last updated: 2026-12-26

---

## Vision

Sonolect is a **privacy-first, offline-capable voice-to-text desktop tool** that gives professionals full control over their audio recordings and transcripts — without sending a single byte to the cloud unless they choose to.

---

## Target Users

| Persona                           | Need                                                               |
| --------------------------------- | ------------------------------------------------------------------ |
| **Journalists & researchers**     | Accurate, private transcription of interviews and field recordings |
| **Freelancers & consultants**     | Quick meeting notes with easy export to docs and project tools     |
| **Legal & medical professionals** | Strict data-residency and retention requirements                   |
| **Privacy-conscious individuals** | Local-only workflow with no third-party data sharing               |
| **Multilingual teams**            | Seamless language switching (interface in six languages)           |

---

## Core Features

### Voice Capture

- System and microphone audio capture with device selection. On desktop, Settings › Microphone picks the input and tests its level without recording.
- This computer's sound as the source of a recording on desktop (a meeting, a video): Settings › Microphone › Record from. On Windows it needs nothing else, since the app records the default playback device through WASAPI loopback. On Linux it needs PulseAudio or PipeWire with `pactl` and `parec`; on macOS it needs the BlackHole audio driver and `ffmpeg`. The choice is only offered where it can work. A dictation shortcut pressed while Sonolect is in front starts a Studio recording, which follows Record from. It stays in Sonolect on purpose, also when another app comes to the front before it ends: a recording that one makes while looking at something else must not be typed into it. Dictation into other apps and the bubble always use the microphone: what is pasted there is your own words.
- **Calls, on desktop:** Sonolect records a call or a meeting from both sides as one note: what you say (the microphone) and what the others say (the sound of this computer). "You" and "Others" come from the side the sound came from, not from a guess. The text appears while people speak, and there is a place for your own notes beside it. With loudspeakers, what the microphone only hears of the others is left out. What the user dictates into another app or asks the assistant during the call is not recorded in it. After the call, the voices of the others can be told apart with the speaker model.
- A call lasts up to four hours. It ends by itself at the limit in Settings (30 minutes to 4 hours, 2 hours at first; a change also holds for the call that goes on), and after a minute of silence on both sides Sonolect asks whether it is over. Both sides are written to disk while people speak, and the text every half a minute, also while the last words are written down: after a crash the call is in the Library and can be transcribed again. Until its last words are written down, a call is only on the Calls page: the Library, the AI tools, the sync and the summaries get it once it is complete.
- A call can take its title from the calendar of the user (Settings › Calls › Your calendar). There is no sign-in: Sonolect reads a calendar file (.ics), or the private address that Google, Outlook and Apple give out for reading. The recording starts first, then the calendar is read; a calendar that cannot be read is one quiet line on the page. The page shows the event with its time, and the user can take another one that fits, or none. Without an event that fits, the call has no title. An event in a time zone that neither the calendar nor Sonolect knows counts as none, since its time would be a guess. A title that the user gave stays. The library, the export and the summary use the title.
- The people invited to that event are suggested where a voice of the call gets its name, on the page of the call and in the editor, and a local Whisper model expects their names in this call (Parakeet cannot be told of names). Sonolect never decides which voice is whose. It does not remind of events, opens no meeting links and writes nothing into a calendar.
- Calls can be started from the Calls page, the tray, the command palette or a shortcut (none is set at first). On Windows, Sonolect can ask whether to record when another app begins a call (Settings › Calls, off at first). It never starts by itself. A dictation can be made and a file can be transcribed during a call. They share the speech engine, so the text of the call may come later then; nothing of its sound is lost.
- The side of the others needs what "This computer's sound" needs: nothing more on Windows, the BlackHole driver and `ffmpeg` on a Mac, the programs `pactl` and `parec` for PulseAudio or PipeWire on Linux. Without them only your side is recorded, and the page says so.
- Real-time waveform visualisation, driven by the microphone level. The recording bar shows the level too, and says when the microphone is muted, silent or gone. When it is gone, what was said until then is transcribed and kept. A recording of the computer's sound may be silent for as long as it likes.
- Recordings of up to four hours on desktop. The audio is written to disk while you speak, so nothing is lost if the app stops, and it is transcribed at each pause.
- A speech engine of its own on Windows: it runs in a separate process, so a graphics driver that crashes takes only that process along. The sentence is transcribed again on the processor, and the next recording tries the card again.
- Recordings are stored at 16 kHz mono, the format the speech engine works with, as WAV or as Ogg Opus at about a tenth of the size (Settings › Privacy & retention › Save recordings as). Compressed recordings play back from the Opus file itself, or as WAV where the system cannot play Opus, and can be transcribed again.
- High quality, the third choice there, keeps live recordings (microphone and computer sound) as 48 kHz Ogg Opus, in stereo when the source has it: 96 kbit/s in stereo, 64 kbit/s in mono, about 175 MB for four hours of stereo. The speech engine still gets 16 kHz mono, written beside it as a WAV that is deleted when the recording ends. Should the 48 kHz copy fail to be written (a full disk, say), the recording goes on and is kept in speech quality. Microphone voice processing stays on. Imported files stay in speech quality. Online speech models still receive only 16 kHz mono; the high-quality audio never leaves the device.
- Save audio, on each recording in the Library, downloads the file the recording is kept as (its Opus file, or its WAV), the way a transcript is exported. It is read from the device; nothing is uploaded. A note that came through sync has no audio here, so it has no Save audio.

### Dictate Anywhere

- **Desktop:** a floating dictation bubble, a small always-on-top glass pill that never takes focus. The global hotkeys dictate into whatever app is in front, and the polished text is pasted there when it's done: Ctrl+Shift+M (Cmd on macOS) starts and stops, and a second shortcut is held to talk, Ctrl+Win on Windows and Ctrl+Shift+Space elsewhere. Someone who used Sonolect before keeps Ctrl+Shift+V. A tap shorter than 0.3 seconds on the hold shortcut goes on listening until the next press; a setting asks for two taps instead, or switches that off. On Windows a shortcut can also be modifiers alone (Ctrl+Win, Right Ctrl), Caps Lock or a mouse button: Windows has no hotkey for those, so a keyboard listener (`input_hook.rs`) runs while one of them is set. Each action takes up to three combinations, each says whether it works or is taken by another app, and `?` lists them all. Esc cancels a dictation, and for seven seconds the bubble offers to bring it back: its text is then made and pasted into the window it was started for. A recording started in the Studio shows on the pill too, where it can be stopped but never discarded, and Esc stays with the app you are in. Settings › Dictation bubble shows it always, only while dictating, or never.
- **Around a dictation, on desktop:** short sounds say when the microphone listens, when a tap keeps it listening without the key, when it stops, when the dictation was cancelled, when the text is in place and when something went wrong (volume and off switch in Settings). On Windows, music and videos can be paused, or other apps muted, while you speak; only what Sonolect paused or muted is given back, and calls are left alone. The tray icon shows by shape and colour whether it listens, works or has a problem, and its menu starts, stops and cancels, pastes or copies the last dictation, and changes the microphone and the spoken language. Sonolect can start with Windows, waiting in the tray, and runs once: opening it again shows its window. A script or a key pad can start it with `--toggle`, `--start`, `--stop`, `--cancel`, `--paste-last` or `--show`. The bubble can be kept out of screen sharing and screenshots.
- **Library, insights and notes, on desktop:** the library searches texts, titles and app names without minding accents or capitals, with filters, an order, favourites and titles. What is searched for comes with the best match first: rare words count more than frequent ones, a title or a tag more than a text, and words near each other more. A word with # before it is looked for in the tags alone. The newest first stays the order without a search, and both can be changed. The assistant uses the same ranking (`ranking.ts`). A dictation keeps both what was said and what was pasted, with the app it went to, and can be copied or pasted again. A recording can be transcribed again with another model or language: the language of the recording is chosen at first, a dictation can be cleaned up at any level, there is progress and Cancel, and several are done one after the other while a dictation always goes first. Whenever it is cancelled, also during the clean-up, the old text is there as before. Afterwards the old and the new text stand side by side with the changed words marked, and either one is kept with one click. A refined text whose transcript is changed or made again is set aside with that old text and comes back with it, also when the transcript changes again before that. A deletion can be undone for ten seconds, and restored from the trash for seven days. Insights counts words, time saved, days in a row, apps and languages, on this computer only, beside the week or the period before. The numbers begin with what is in the library and stay when recordings are deleted; a button removes them. A dictation in which nothing was said does not count. Parakeet does not say which language it heard, so its dictations have none there, and the card says so. Notes is a place to write or dictate without another app; it is saved while typing.
- **Speech models, on desktop:** three models of Whisper from fast to accurate, and Parakeet of NVIDIA, with their size, what each is good for and what it cannot do. With a graphics card or on a Mac, the large Whisper is recommended. Without a card it takes about ten seconds for a phrase, and Parakeet is recommended instead: about a third of a second, with less than half the wrong words of the fast Whisper model. Parakeet hears 25 European languages and finds out by itself which one is spoken, so none can be set. It takes no words to expect, does not translate, and often writes French numbers in words. The dictionary and the setting for digits correct that afterwards: in dictations by themselves, in recordings and files with **Clean up locally**. With another language chosen, such as Japanese, it is not offered. An update changes nobody's model. A download shows how much has come, how fast and how long it still takes; it can be paused, given up, and continued later from where it was, also after a restart. A connection that is lost on the way is tried again by itself. Sonolect looks for enough space on the disk first. Models that are no longer needed can be removed, and a model file of the user's own, of Whisper or Parakeet, can be chosen instead.
- **Tags, on desktop:** a recording, a file, a call and a note can have words of the user's own, up to 20 each; one that does not fit any more on a recording is told. Those that exist are suggested, and one is renamed, joined with another or removed everywhere in one step, in the trash too. The library filters by tag, app, language and time, all of them together with the kind and the search; each choice is a chip that can be taken away. There are no folders: a recording is about more than one thing, and tags say so without a place it has to be moved to. Tags sync with a recording, and those of two devices are joined.
- **Trash, on desktop:** what is deleted by hand, recordings and notes, waits there for seven days, to be restored, deleted now or emptied. Whoever opens it finds there what was deleted a moment ago as well. Some things never get there: a dictation of which nothing is to stay, one into a password field, and what the time limits of the user remove. With sync on, the other devices are told of the deletion at once, since they would go on showing the note otherwise; one that is restored here comes back there too, as a later change. What another device deletes can be restored here as well.
- **Keys in the library, on desktop:** the arrow keys go from the search into the list and through it. Enter opens a recording, Space selects it, Shift with an arrow selects several, Ctrl+A all of them, Ctrl+C copies the text, Delete deletes and Ctrl+Z brings back. They only work while a recording has the focus, never in a field. The list is a grid for screen readers, which say what a recording is, when it was, how it begins and how many are selected.
- **Reliable dictation, on desktop:** the microphone can stay ready for a moment, so that the first word is not lost, and what is said while the last dictation is transcribed belongs to the next one. The bubble says at once when no model is there, or when the microphone is blocked, missing, muted or unplugged, with a button for the step that helps. A forgotten dictation ends by itself, and a piece that fails is tried again without losing the rest. A dictation that failed can be tried again from the bubble, the tray, the command palette and a shortcut (none at first), until Sonolect is quit; later the Library has the same button. A cancelled one can be brought back with a shortcut too (none at first). Settings › Microphone also has an order of microphones, the languages the user speaks, a mode for whispering, what stays of a dictation, and when the speech model leaves the memory.
- **What a hidden window would not show, on Windows:** a shortcut that another program has taken is said once by the bubble, and by the tray until it works again. The first time a new user closes the window, the bubble says that Sonolect goes on by the clock and how to quit it. If the page behind the window crashes or no longer answers, it is loaded again, at most three times in ten minutes; what was recorded is in the Library, and the bubble says so once. After that the tray shows a problem until Sonolect is opened, and the recording of a call ends. If nothing of it answers any more, Sonolect itself starts again. The recording of a call then ends there, and files are not transcribed any further: the bubble says that too.
- **Password fields, on Windows:** a dictation into a field that the app in front calls a password field leaves nothing behind: no sound file, nothing in the Library, the insights, the last dictation or the problem report. No text model and no program of the user's own sees it, and the bubble says that nothing is kept. One that begins in such a field is written down as it was said, also when dictations are translated. If the user goes into one while they speak and the speech model has translated already, nothing is pasted, and the bubble asks to say it again there. It is still transcribed by the speech service, if the user has chosen one instead of this computer. An app that does not name its password fields gets an ordinary dictation.
- **Lists that cannot be read, on desktop:** when a saved list is damaged (dictionary, snippets, transforms, settings), its page says so and offers to save the damaged copy as a file, to load a backup, or to go on without it. Nothing overwrites that copy before.
- **Names for code, on desktop:** "camel case user name" is written userName, and "main dot tsx" main.tsx; snake, pascal, kebab and constant case work too, in English and French. A name ends at a pause or at a word such as "and" or "is". In a code editor or a terminal, "tag main dot tsx" becomes @main.tsx for the AI tools that read files that way. Neither the writing rules nor the text model change a name. It can be switched off with the writing rules.
- **Speech services of your own, on desktop:** speech to text runs on this computer by default. With their own key, users can choose OpenRouter, OpenAI, Groq or Deepgram, or their own server that takes recordings the way OpenAI does (`/v1/audio/transcriptions`). When a service does not answer and a local model is installed that hears the chosen language, the local model writes down this piece and the rest of the recording, and the bubble and the Library say so. A refused key or used-up credit is shown, not covered up. A **Test** button sends one second of a built-in computer voice, only when pressed.
- **Appearance, on desktop:** dark, light or as the system, and three text sizes (100, 110 and 125 percent). Texts and controls meet WCAG AA in both themes; `e2e/readable.spec.ts` measures it on every page. The bubble, the signal meter and the recording dock keep their dark glass.
- **Six languages, on desktop:** the interface is offered in English, German, Spanish, French, Italian and Brazilian Portuguese, with the bubble, the tray and the messages of the native side. It starts in the language of the computer. Spoken commands, signs, lists and names for code, and leaving out fillers, work in each of them. `pnpm locales` in `apps/desktop` lists what a text lacks, and a test fails for it.
- **Several languages, on desktop:** users choose the languages they dictate in among all that Whisper knows, with a search by any name; those of which even the best model gets more than one word in four wrong are named, and so are those that need a larger model than the one in use. With two or more, a dictation can go from one to another: after a pause, Sonolect hears which of them is spoken now. Within a sentence nothing changes, and with one language everything is as it was, also the waiting time. The library names all languages of a recording, and transcribes it again in all of them. A shortcut, none by default, goes to the next language, and the bubble shows two letters for the one that is heard. Parakeet finds the language of each piece by itself.
- **The bubble has a place and a menu, on desktop:** it can be dragged, glides to the nearest edge and keeps its place on each screen, or it sits at an edge chosen in Settings. A right click opens its menu: paste or copy the last text, language, microphone, clean-up, hide for an hour, settings, open Sonolect.
- **Problem report, on desktop:** Settings shows what Sonolect noted about its own work on this computer: start, model and graphics card, how long a dictation took, errors. The user reads it first, then copies it, saves it or deletes the log. Sonolect never sends it.
- **Clean-up by a text model, on desktop:** before a dictation is pasted, a text model can remove hesitations and repetitions, settle a self-correction ("Monday, no, Tuesday") and fix the punctuation. Three levels say how much it may change; it is off, and no model is chosen, until the user decides. The model runs on this computer with [Ollama](https://ollama.com), on another server that speaks the OpenAI format, or online with OpenRouter or OpenCode. It loads while the user speaks. Its answer is checked against what was said: when numbers, names, links, a negation or the meaning changed, or when it takes too long (2.5 seconds for a short dictation, adjustable), the text of the writing rules is pasted instead and the bubble says why. Esc pastes it at once. Each kind of app has its tone and its own switch (chats, email, documents, code and terminals, where it is off), and a website is told apart by the title of its window. Dictations can also be translated, into another language by the text model, or into English by the speech model itself, without a text model. All Whisper models can do that except the large turbo one; the settings say which.
- **The last dictation, on desktop:** it can be pasted or copied again with a shortcut (none by default), from the tray, the bubble or the command palette, also after a restart.
- **Snippets that ask for something, on desktop:** a snippet can hold what was copied last (`{{clipboard}}`, Windows) and say where the cursor goes (`{{cursor}}`). What was copied is pasted but not kept: the Library shows `{{clipboard}}` in its place. The cursor stays at the end in terminals and remote desktops, and when a text model or a program of the user's own has changed the text around it.
- **Several forms of a word, on desktop:** a word of the dictionary can have several forms it is heard as. Words corrected in a saved transcript are learned too, with Undo.
- **Import, on desktop:** words and snippets from Wispr Flow, OpenFlow, OpenWhispr, a plain list or any table with a choice of columns; transcripts from TXT, Markdown, SRT, VTT and JSON, several files at once, as Library entries without sound. A preview shows what would come in, and Undo takes it back.
- **A program of your own, on desktop:** each dictation can go through a script or program the user has chosen (Settings › Writing and clean-up) before it is pasted. It gets the text on its standard input and answers on its standard output, with the spoken language in `SONOLECT_LANGUAGE` and the app in `SONOLECT_APP`. It has 5 seconds; when it is slower, fails or writes nothing, the text is pasted as it was and the bubble says why. It can be tried in Settings. Recordings of the Studio and the practice of the first steps do not go through it.
- **Transforms, on desktop:** the same model rewrites a text on the Transforms page: clearer, shorter, longer, formal, friendly, spelling only, a list, translated, or a reply, and in ways the user describes in their own words. On Windows each can have a shortcut, none by default: it rewrites what is selected in any app and puts the new text in its place, while a reply is only copied. The bubble shows that it works, and Esc leaves the selection as it is.
- **Translation of a transcript, on desktop:** in the Studio, the text model translates a finished text part by part, so that times and speakers stay. It can be stopped, which changes nothing, and taken back. The translation is saved beside the original, never over it.
- **Assistant, on desktop:** a question or a small task, asked by voice (shortcut, tray or command palette) or typed, is answered in a small window by the text model chosen for the clean-up. On Windows, a text that is selected in the app in front goes along, and the answer can take its place as long as the same text is selected, or be inserted at the cursor. Everywhere, an answer can be copied, saved as a note, or asked further about. A dictation made while the cursor is in that window is a further question. With two switches that are off at first, it can look into notes, dictations and recordings (only with a model on this computer), and propose a note or a word for the dictionary, which is added after a Yes (not with an online provider). When a word would take a form from another entry, the window says which. The window names the notes and recordings that were read for an answer, and says so when a new question was answered without looking into an open library: a button then searches there for it. Closing the window forgets the conversation.
- **Android:** the Sonolect voice keyboard, an input method with one big mic that types into any app. It recognizes speech on the phone, and uses the system speech service only where the app's privacy settings allow it without asking.
- **iOS:** Quick dictation (`sonolect://dictate`) opens straight into listening and copies the polished text for pasting. iOS keyboards can't use the microphone, so this is the closest equivalent. It can be bound to the Action button or Back Tap through Shortcuts.

### Local Speech-to-Text

- Embedded STT engine (Whisper and Parakeet, through whisper.cpp) — runs entirely on-device
- Automatic language detection with manual override, for each piece between two pauses when the user speaks several languages (see [desktop-dictation.md](desktop-dictation.md#languages))
- Streaming partial results during recording: on desktop the text heard so far appears while you are still speaking. On a graphics card, or with Parakeet, the words of the sentence being spoken appear too, about once a second and dimmed, since they can still change. The bubble shows them in one line, in three lines or not at all (Settings › Dictation › The bubble)
- A pause in the middle of a sentence no longer ends it: Whisper is asked whether a piece goes on with the one before, and if so, the full stop and the capital between them go. Parakeet cannot be asked: there, a piece goes on when no full stop was heard before it and it begins with a small word of the language, such as "and" or "with"
- Audio and video files on desktop: several at once, dropped anywhere on the window or picked on the Transcribe page, up to four hours each (MP3, M4A, WAV, FLAC, OGG, Opus, MP4, MOV, MKV, WebM and others). They are transcribed one after the other, each with its progress, and saved to the library under their names. A dictation goes first: the file waits while somebody speaks. The file is read where it is (`src-tauri/src/file_import.rs`, `audio_file.rs`), and nothing is written next to it

### Transcript Editing

- Inline text corrections with undo/redo
- Segment merge, split, and reorder
- A second recording is added to the open text, and the bar says so and offers to start a new text with it. A text of several recordings can be saved to the Library as one of its own.
- Speaker label assignment and colour coding, with a legend that renames a speaker on every segment at once
- On-device speaker detection on desktop: **Detect speakers** labels the segments of a saved recording Speaker 1, Speaker 2 and so on, in one undo step. The number of speakers is found automatically or chosen (2 to 8), and names you typed are kept unless you choose to replace them. Its 28 MB model is downloaded once, only after you agree, and the audio never leaves the device. A note that came through sync has no audio here, so it is not offered there.
- Timestamp-linked playback (click a segment to jump to audio)
- Summary on desktop, by the text model: what was said, decisions, tasks and open questions, for a meeting, an interview, a lecture or a note. Long transcripts are read in parts, and a line whose content is not in the transcript is dropped. It is saved with its recording, with the template, the model and the time, and shown again when the recording is opened: to be made again, removed, copied, added to the transcript or exported with the text. Tasks can be ticked, and stay ticked when it is made again. A summary of a text that is not in the library yet is saved together with it. A sentence leads to its moment in the recording where one segment says it for sure, otherwise there is no link. When the transcript changes, the summary stays and says that it is older; adding the summary to it is no such change. Users can write templates of their own: a name, up to eight headings and what matters to them. `Ask about this text` opens the assistant with this one text as its material.

### Internationalization (i18n)

- Full UI localisation in six languages on desktop
- Pluggable locale files — community contributions welcome
- Date, time, and number formatting respects active locale

### Finding Your Way (desktop)

- **Settings in eight groups** with a list beside them. A search finds a setting by its name, its explanation or other words for it, in each language, and leads to it.
- **Command palette (Ctrl+K, Cmd+K on macOS):** pages, actions, settings, recordings by title and text, dictionary words and snippets. It works with the keyboard alone and shows what was used last first.
- **First steps:** on a computer where Sonolect was never used, it opens with six steps: languages, speech model, microphone, shortcut, a first dictation in a practice field, and a few choices with their present values (start with Windows, sounds, music, how long recordings stay). They can be left at any step and continued from Settings, or from a line on the first page that can be dismissed. They never open by themselves when there are recordings, a speech model or saved settings.
- **Updates (Windows):** after five recordings, Sonolect asks once whether it may look for a new version every day. A new version is fetched in the background and installed when Sonolect is quit, or right away with **Restart and update**. It never interrupts a recording, a call or a file that is being transcribed.

### Privacy Controls

- **No telemetry by default** — opt-in analytics only. One exception on Android: the library behind the sync QR code scanner, Google ML Kit, sends Google usage and diagnostic data (such as the device model, the app version and how long a scan took), never the camera images or the code it reads
- Configurable retention (auto-delete after N days or manual purge). Choosing a shorter period asks first when it would delete recordings right away. On desktop, the sound can go sooner than the text, for example after 7 days while the text stays for ever; a favourite keeps both. A recording without its sound says so and offers no player and no `Transcribe again`.
- One-click "Delete all my data" action
- All processing local unless the user turns on a cloud feature: note sync, which sends only end-to-end encrypted notes, or online editing with their own provider key, which asks before each note is sent unless the user turns on Send without asking (never in Ephemeral)

### Sync Between Your Devices

- Notes sync between the user's own computers and phones, **end-to-end encrypted**: the server stores them but cannot read them. There is no account: a random key is created on the first device and given to the others by QR code or a 56-character code. Whoever holds the code can read every note, so every screen that shows or accepts it says so.
- Notes only. Recordings stay on the device that made them, so a synced note may have no audio.
- Off until the user turns it on. Turning it off keeps the notes and either keeps the server copy for the other devices or deletes it. **Delete all my data** also forgets the sync key, and offers to delete the server copy first.
- Local retention (auto-delete after N days) stays local: it never deletes a note on the other devices, and a device does not bring in notes older than its own retention window. Deleting a note by hand deletes it everywhere at once; on the desktop where that was done, and on every other one with sync, it can be restored from the trash for seven days, and is then back everywhere.
- **Status: built, hidden until hosted.** Both apps contain sync, but show none of it, and make no sync request, unless the build names a sync server. The server runs on Google Cloud (Cloud Run and Firestore); [sync-setup.md](sync-setup.md) is the owner's runbook, and [security.md](security.md#note-sync) the threat model.

### Export

- Plain text, Markdown, JSON
- Subtitle formats: SRT, VTT
- A recording's audio, as the Opus or WAV file it is kept as (desktop Library › Save audio)
- AI tools on the same computer (coding assistants and other clients of the Model Context Protocol) can search and read the library, once the user allows it in Settings. Read only, and dictations into other apps only with a second switch
- Clipboard copy with formatting preserved
- The setup as one file (desktop Settings › Your setup): dictionary, snippets, writing rules and styles, transforms, shortcuts and switches, to load on another computer. Loading shows what would change, part by part, adds to the lists instead of emptying them, and can be undone. API keys, recordings, the user's name and email, and the address and name of the text model stay out of it.
- Future: PDF, DOCX, direct integrations

---

## Non-Functional Requirements

### Offline-First

- 100 % of capture, transcription, editing, and export works without a network
- Cloud features (sync, enhanced STT, agents) are additive, never required

### Performance

- UI interactions respond in **< 100 ms** (measured at P95)
- Transcript rendering handles sessions up to 4 hours without jank
- App cold-start target: **< 3 seconds** on mid-range hardware

### Privacy by Default

- Zero network calls on first launch. Looking for updates needs a yes first, and sends nothing about the user. The speech and speaker models are downloaded only when you ask for them, and each download must match the size and SHA-256 pinned in the app.
- Audio and transcript data stored in user-local directories with OS-level permissions
- Note sync is end-to-end encrypted: the server cannot read content, and sees only ciphertext, sizes, times, IP addresses and opaque ids

### Reliability

- Crash-recovery: unsaved sessions auto-persist every 5 seconds
- Graceful degradation when model files are missing or corrupt: a speaker model that no longer matches its checksum is removed, and its download is offered again

---

## Tech Stack Summary

- **Monorepo**: pnpm workspaces + Turborepo
- **Desktop**: Tauri 2, Rust, Vite, React 19, Zustand, TailwindCSS
- **Mobile**: React Native, Expo
- **Backend services** (Phase 3+): Fastify on Cloud Run
- **Infrastructure**: Terraform → GCP (Firestore, Cloud SQL when enabled, Cloud Storage, Pub/Sub)
- **Shared packages**: `@sonolect/types`, `@sonolect/validation`, `@sonolect/config`, `@sonolect/sdk`, `@sonolect/sync-core`, `@sonolect/ui`

---

## Competitive Positioning

| Dimension              | **Sonolect**                                          | Otter.ai           | Whispr Flow    | macOS Dictation                      |
| ---------------------- | ----------------------------------------------------- | ------------------ | -------------- | ------------------------------------ |
| **Privacy**            | Local-first, zero cloud by default                    | Cloud-only         | Cloud-required | On-device but Apple ecosystem locked |
| **Offline mode**       | Full functionality                                    | None               | None           | Partial (short dictation)            |
| **Transcript editing** | Rich inline editor                                    | Basic corrections  | Minimal        | None                                 |
| **Export formats**     | MD, TXT, JSON, SRT, VTT                               | TXT, PDF           | TXT            | Clipboard only                       |
| **i18n UI**            | English, German, Spanish, French, Italian, Portuguese | English-centric UI | English only   | System language                      |
| **Open architecture**  | Monorepo, pluggable STT engines                       | Proprietary        | Proprietary    | Proprietary                          |
| **Price**              | Free local tier; paid cloud add-on                    | Subscription       | Subscription   | Free (Apple only)                    |

**Key differentiator:** Sonolect is the only tool that combines **production-grade transcription editing** with **complete offline operation** and **zero-trust privacy defaults**. No account is required, and no data leaves the device unless the user turns on a cloud feature, such as end-to-end encrypted sync or online editing with their own provider key.

---

## Success Metrics

- **Adoption**: 1 000 active local users within 6 months of public beta
- **Quality**: STT word-error rate < 10 % on English conversational audio (Whisper large-v3)
- **Performance**: P95 UI latency < 100 ms across all core workflows
- **Retention**: 40 % weekly-active / monthly-active ratio
