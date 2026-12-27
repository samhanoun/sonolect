# Desktop dictation

What happens between the words you say and the text in the app in front. All of
it runs on the computer. A speech service, a text model for the clean-up and a
program of your own can take part, once you have chosen them.

1. The speech engine writes the words (`src-tauri/src/streaming.rs`,
   `local_engine.rs`).
2. `composeDictation` (`src/wisprWorkflow.ts`, `src/dictationText.ts`) removes
   fillers, carries out spoken commands, applies the dictionary, puts snippets
   in and finishes the sentences.
3. `insert_text_into_active_app` (`src-tauri/src/insertion.rs`) pastes the
   text, and presses Enter when the dictation asked for it. See
   [Pasting](#pasting).

A dictation is saved in the Library and does not touch the text open in the
Studio. Only one that could not be saved is added there, so that it is not
lost. One that is started while Sonolect is in front is a recording of the
Studio, and is never pasted into another app.

When a dictation fails, its sound stays in the Library. "Try again" in the
bubble, in the tray or with a shortcut transcribes it once more and pastes it
where "Paste last dictation" would. What stays of it then is what the user keeps
of any dictation (`streaming/again.rs`). When nothing is heard, or the user
gives up, it stays in the Library as it was.

It ends with a space, so that the next one does not touch it (Settings,
Dictation). Not after a line break, "press enter", a snippet said alone, or
Chinese and Japanese text.

## Spoken commands

They count only between two pauses, which the engine writes as punctuation:
"we need a new line of products" stays a sentence.

| Say                           | Also in French                            | Does                      |
| ----------------------------- | ----------------------------------------- | ------------------------- |
| "new line", "next line"       | "nouvelle ligne", "à la ligne"            | Goes to the next line     |
| "new paragraph"               | "nouveau paragraphe"                      | Leaves an empty line      |
| "scratch that", "delete that" | "efface ça", "supprime ça"                | Removes the last sentence |
| "press enter", "hit enter"    | "appuie sur entrée", "appuyez sur entrée" | At the very end: sends it |

Spanish and German have the main ones too (`COMMAND_PHRASES`).

"Press enter" is off until it is switched on in Snippets, because an Enter can
send a message or run a command. It is pressed only if the window that got the
text is still in front. In a terminal, a line break at the end is left out,
because it could run the command: that is what "press enter" is for.

## Pasting

On Windows (`src/pasteTarget.ts`, and `target.rs`, `insertion.rs`,
`clipboard_win.rs` in `src-tauri/src`):

- **Which window.** The one in front when the dictation started. It is brought
  back at the end, and checked to be in front right before the keys go out.
  Settings, Where your words go, can choose the window in front at the end.
- **How.** Ctrl+V, Ctrl+Shift+V, Shift+Insert, typing, or copy only, by the
  kind of app: `target.rs` knows the usual terminals, editors and remote
  desktops, and takes an unknown program with a telling name for a terminal.
  The user can choose for an app, and have Enter pressed after each dictation
  there.
- **Terminals.** Several lines become one, unless the terminal asks before it
  runs them (Windows Terminal, mintty). An automatic Enter never goes to a
  terminal; one that was said does.
- **The clipboard.** The dictation is offered, not written: Windows says when
  an app reads it. Only then does the earlier clipboard come back, with its
  pictures, files and formatting (up to 64 MB). The dictation stays out of
  Win+V and the cloud clipboard.
- **When it does not work.** The text stays on the clipboard, and the bubble
  says why: no text field, a window with administrator rights, a closed window,
  an app that did not take it.
- **Held keys.** The shortcut of the next phrase may be held already: its keys
  are lifted for the paste and put back.

macOS and Linux paste into the window in front. A second later, text that was
copied before comes back (`clipboard_unix.rs`), unless something else was copied
since then. Pictures, files and what a password manager marks as private do not
come back there, and with `xsel` nothing does: install `xclip` or
`wl-clipboard`.

On a Mac, the keys that paste need the accessibility right. The first steps and
Settings › Where your words go ask for it; until then a dictation is only
copied, and the bubble says so. `Info.plist` gives the reasons macOS shows when
it asks for the microphone, and `Entitlements.plist` holds what a signed app
needs to ask at all. None of this has been tried by hand on a Mac or on Linux
yet: CI builds both, and runs the tests on Linux.

### The text at the cursor

On Windows, UI Automation tells what stands in the field of another app
(`cursor_text.rs`, `src/appText.ts`):

- **Going on from it** (`src/cursorFit.ts`). In the middle of a sentence a
  dictation starts with a small letter and ends without a full stop; one space
  goes where words would touch. Names of the dictionary, "I" and words such as
  NASA keep their capital, and so do German nouns. A snippet said alone is left
  as it was written.
- **When it is asked.** At the start, for the window the dictation goes to, and
  again at the stop, while the speech engine works: nothing waits for it. An app
  that does not answer within 150 ms gets the dictation as it is.
- **Learning words** (`src/learnWords.ts`, `src/wordLearning.ts`). The field is
  read every second and a half for about half a minute after a paste, until the
  next dictation starts. A near spelling of a name or term goes in the
  dictionary, and the bubble offers to undo it. Everyday words, a sentence put
  another way and text the user typed around the dictation teach nothing.
- **Who is not asked.** Code editors, which take the question for a screen
  reader; terminals, remote desktops and Sonolect itself.
- **Password fields.** Such a field is only named as one: nothing in it is read.
  The dictation into it is kept in memory, and nothing of it stays
  (`src/secretField.ts`, `Keep::Secret` in `streaming.rs`).

Both can be switched off in Settings, Dictation.

## Writing style

Settings, Writing style: how a dictation is written down, before any AI
clean-up (`src/textRules.ts`, `src/spokenNumbers.ts`). The card shows the result
on a sentence that can be changed.

| Rule                 | What it does                                                                                                                                                   | At first |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Capitals             | Sentences start with one. Without: small letters, except names in the dictionary, "I", "NASA" and German nouns                                                 | on       |
| Fillers              | "um" and "euh", words said twice by accident ("the the", "je je"), and the user's own list. "Very very" stays                                                  | on       |
| Punctuation          | "comma", "question mark" and others, said between two pauses, in English, French, Spanish and German. "Open quote … close quote" and parentheses need no pause | on       |
| Lists                | "Number one …, number two …" in order, or "bullet point" twice or more                                                                                         | on       |
| Digits               | Numbers from 10 up, and any before "percent", in English and French                                                                                            | off      |
| Full stop at the end | Always, only after several sentences, or never                                                                                                                 | always   |

The four ready-made styles (Written, Chat, Small letters, As I said it) set all
of them at once. "Clean up locally" in the Studio follows the same rules.

## Dictionary

An entry is a word alone, or a word and what is heard in its place.

- The spellings are given to Whisper as the text that came before
  (`set_expected_words`), only for audio with a voice in it. Parakeet takes no
  words to expect: there, only what follows applies.
- A word that still comes back split or with a letter wrong is corrected:
  one letter from 8 letters up, two from 11 up. Shorter names must match.
- Everyday words that are also names or abbreviations ("us", "will") are left
  alone, unless the entry says what is heard.
- Whisper has room for about 600 characters of spellings: the starred words go
  first, then the newest.
- A dictation is corrected by itself. The text of a recording, a file or a call
  is corrected by "Clean up locally".

**Import** reads a CSV file (one column: a word; two: what is heard, what to
write), a plain list, "heard -> written" lines, and JSON from Sonolect, Wispr
Flow or OpenFlow (`src/vocabularyFile.ts`). It shows what is new, changed or not
understood before anything is taken in. **Export** writes the CSV that Wispr
Flow reads too. Cells that a spreadsheet would run as a formula get a quote mark
in front.

To compare with and without the dictionary:

```sh
SONOLECT_EXPECTED_WORDS="Sonolect,Proxmox" sonolect_desktop --transcribe-file audio.wav model.bin en
```

## Snippets

A snippet is called by any words. Its text goes in to the letter: nothing that
tidies a dictation changes it. A trigger that starts with a slash also answers
to "slash …".

`{{date}}`, `{{date:long}}`, `{{date:iso}}`, `{{time}}`, `{{weekday}}`,
`{{name}}`, `{{first_name}}` and `{{email}}` are filled in when the snippet is
pasted, dates in the language of the dictation. One without a value stays as
written. The name and email are kept on this device
(`src/snippetVariables.ts`).
