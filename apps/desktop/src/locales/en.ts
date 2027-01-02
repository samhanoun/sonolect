export const en = {
  // Navigation
  "nav.transforms": "Transforms",

  // Errors
  "error.micUnavailable":
    "Microphone capture is not available in this environment.",
  "error.mediaRecorderUnsupported":
    "MediaRecorder is not supported by this desktop runtime.",
  "error.recordingError": "Error during audio recording.",
  "error.sendFailed": "Unable to send the capture to the backend.",
  "error.micPermissionDenied": "Microphone permission denied or unavailable.",

  // Studio shell
  "studio.nav.insights": "Insights",
  "studio.nav.notes": "Notes",
  "studio.library.filter": "Show",
  "studio.library.filterAll": "All",
  "studio.library.filterDictations": "Dictations",
  "studio.library.filterRecordings": "Recordings",
  "studio.library.filterFiles": "Files",
  "studio.library.filterFavourites": "Favourites",
  "studio.library.filterFailed": "Failed",
  "studio.library.sort": "Sort by",
  "studio.library.sortBest": "Best match first",
  "studio.library.sortNewest": "Newest first",
  "studio.library.sortOldest": "Oldest first",
  "studio.library.sortLongest": "Longest first",
  "studio.library.kindDictation": "Dictation",
  "studio.library.kindRecording": "Recording",
  "studio.library.kindFile": "File",
  "studio.library.kindImported": "Imported transcript",
  "studio.library.kindComposed": "Text from the editor",
  "studio.library.hasSummary": "with a summary",
  "studio.library.keys":
    "Go through the recordings with the arrow keys: each one is shown, and Tab leads into it. Enter opens its text in the editor, Space selects it, Delete deletes it.",
  "studio.library.today": "Today",
  "studio.library.yesterday": "Yesterday",
  "studio.library.showMore": "Show more",
  "studio.library.showAll": "Show everything",
  "studio.library.emptyFilter": "Nothing here yet with this filter.",
  "studio.library.select": "Select the recording of {date}",
  "studio.library.selection": "Selected recordings",
  "studio.library.selected.one": "{count} selected",
  "studio.library.selected.other": "{count} selected",
  "studio.library.selectAll.one": "Select it",
  "studio.library.selectAll.other": "Select all {count}",
  "studio.library.selectNone": "Clear selection",
  "studio.library.deleteSelected": "Delete selected",
  "studio.library.deleted.one": "{count} recording moved to the trash.",
  "studio.library.deleted.other": "{count} recordings moved to the trash.",
  "studio.library.deletedEverywhere.one":
    "{count} recording moved to the trash here and deleted from your other devices.",
  "studio.library.deletedEverywhere.other":
    "{count} recordings moved to the trash here and deleted from your other devices.",
  "studio.library.notDeleted":
    "Some recordings could not be deleted. Please try again.",
  "studio.library.favourite": "Favourite",
  "studio.library.nameIt": "Add a title",
  "studio.library.rename": "Rename",
  "studio.library.titleLabel": "Title",
  "studio.library.titleSave": "Save title",
  "studio.library.export": "Export",
  "studio.library.exportAs": "Export as",
  "studio.library.transcribeAgain": "Transcribe again",
  "studio.library.retryModel": "Model",
  "studio.library.retryUsual": "{name}, the one you use",
  "studio.library.retryUsualModel": "The model you use",
  "studio.library.retryOnline": "Online: {name}",
  "studio.library.retryStart": "Transcribe",
  "studio.library.retryNote":
    "This happens on this computer. The text you have now is kept.",
  "studio.library.retryNoLanguage":
    "This model finds the language out by itself.",
  "studio.library.retryOnlineNote":
    "The recording is sent to your speech service. The text you have now is kept.",
  "studio.library.tookOver":
    "done on this computer, the speech service did not answer",
  "studio.library.inEnglish": "translated by the speech model",
  "studio.library.transcribed": "Recording transcribed.",
  "studio.library.transcribedAgain":
    "Transcribed again. The text from before is under “Before”.",
  "studio.library.transcribedSame": "Transcribed again. The text is the same.",
  "studio.tags.title": "Tags",
  "studio.tags.show": "Show everything with the tag “{tag}”",
  "studio.tags.remove": "Remove the tag “{tag}”",
  "studio.tags.new": "New tag",
  "studio.tags.type": "Such as a project or a person",
  "studio.tags.full": "No more tags fit here.",
  "studio.tags.add": "Add",
  "studio.tags.addFirst": "Add a tag",
  "studio.tags.change": "Change tags",
  "studio.tags.done": "Done",
  "studio.tags.suggested": "Tags you have",
  "studio.tags.notChanged":
    "Some recordings could not be changed. Please try again.",
  "studio.tags.notFit.one":
    "“{tag}” did not fit on {count} recording: it has {most} tags already.",
  "studio.tags.notFit.other":
    "“{tag}” did not fit on {count} recordings: they have {most} tags already.",
  "studio.tags.none": "No tags yet. Add one to a recording or a note.",
  "studio.tags.all.one": "All {count} tags",
  "studio.tags.all.other": "All {count} tags",
  "studio.tags.manage": "Manage tags",
  "studio.tags.manageHint":
    "A change applies everywhere at once, also to your notes.",
  "studio.tags.count.one": "{count} time",
  "studio.tags.count.other": "{count} times",
  "studio.tags.renameOne": "Rename “{tag}”",
  "studio.tags.newName": "New name for “{tag}”",
  "studio.tags.save": "Save",
  "studio.tags.join": "Join",
  "studio.tags.joinHint": "“{tag}” exists already. Both become one.",
  "studio.tags.removeOne": "Remove “{tag}” everywhere",
  "studio.tags.removeEverywhere": "Remove",
  "studio.tags.confirmRemove.one":
    "Remove the tag “{tag}” from {count} recording or note? The recording or note itself stays.",
  "studio.tags.confirmRemove.other":
    "Remove the tag “{tag}” from {count} recordings and notes? They stay themselves.",
  "studio.tags.renamed.one": "The tag is called “{tag}” now, in {count} place.",
  "studio.tags.renamed.other":
    "The tag is called “{tag}” now, in {count} places.",
  "studio.tags.removedAll.one": "The tag “{tag}” is removed in {count} place.",
  "studio.tags.removedAll.other":
    "The tag “{tag}” is removed in {count} places.",
  "studio.filters.title": "Filters",
  "studio.filters.active": "Active filters",
  "studio.filters.remove": "Remove the filter “{name}”",
  "studio.filters.clear": "Clear all",
  "studio.filters.app": "App",
  "studio.filters.anyApp": "Every app",
  "studio.filters.anyLanguage": "Every language",
  "studio.filters.time": "Time",
  "studio.filters.anyTime": "Any time",
  "studio.filters.today": "Today",
  "studio.filters.week": "Last 7 days",
  "studio.filters.month": "Last 30 days",
  "studio.filters.days": "Between two days",
  "studio.filters.firstDay": "First day",
  "studio.filters.lastDay": "Last day",
  "studio.filters.fromTo": "{from} to {to}",
  "studio.filters.from": "From {date}",
  "studio.filters.until": "Until {date}",
  "studio.trash.title": "Trash",
  "studio.trash.toLibrary": "Back to the library",
  "studio.trash.subtitle.one":
    "What you delete stays here for {count} day. After that it is gone for good.",
  "studio.trash.subtitle.other":
    "What you delete stays here for {count} days. After that it is gone for good.",
  "studio.trash.synced":
    "Your other devices delete it right away. If you restore it here, it comes back there too.",
  "studio.trash.empty": "Empty the trash",
  "studio.trash.nothing": "The trash is empty",
  "studio.trash.nothingHint": "What you delete can be brought back from here.",
  "studio.trash.note": "Note",
  "studio.trash.left.one": "goes in {count} day",
  "studio.trash.left.other": "goes in {count} days",
  "studio.trash.restore": "Restore",
  "studio.trash.restoreOne": "Restore: {name}",
  "studio.trash.delete": "Delete now",
  "studio.trash.deleteOne": "Delete now: {name}",
  "studio.trash.confirmDelete": "Delete this for good? This cannot be undone.",
  "studio.trash.confirmEmpty.one":
    "Delete {count} item for good? This cannot be undone.",
  "studio.trash.confirmEmpty.other":
    "Delete {count} items for good? This cannot be undone.",
  "studio.trash.back": "It is back in your library.",
  "studio.trash.noteBack": "It is back among your notes.",
  "studio.trash.gone": "Deleted for good.",
  "studio.trash.emptied": "The trash is empty now.",
  "studio.trash.failed": "Not everything could be changed. Please try again.",
  "studio.retry.ownLanguage": "Each in its own language",
  "studio.retry.waiting": "Waiting for its turn",
  "studio.retry.dictationFirst": "Your dictation goes first…",
  "studio.retry.cleaning": "Cleaning up…",
  "studio.retry.progress": "Progress of the transcription",
  "studio.retry.of": "Recording {number} of {all}",
  "studio.retry.stopAll": "Stop all",
  "studio.retry.doneAll.one": "{count} recording transcribed again.",
  "studio.retry.doneAll.other": "{count} recordings transcribed again.",
  "studio.retry.changed.one": "{count} text is different now.",
  "studio.retry.changed.other": "{count} texts are different now.",
  "studio.compare.title": "Old and new text",
  "studio.compare.isNew": "This text is new.",
  "studio.compare.open": "Compare",
  "studio.compare.old": "Old text",
  "studio.compare.new": "New text",
  "studio.compare.words.one": "{count} word is different.",
  "studio.compare.words.other": "{count} words are different.",
  "studio.compare.onlySigns": "Only spaces or signs are different.",
  "studio.compare.tooDifferent":
    "The two texts have too little in common to mark each change.",
  "studio.compare.keepNew": "Keep the new text",
  "studio.compare.keepOld": "Keep the old text",
  "studio.captureText.which": "Version of the text",
  "studio.captureText.pasted": "As pasted",
  "studio.captureText.copied": "As copied",
  "studio.captureText.refined": "Cleaned up",
  "studio.captureText.said": "As said",
  "studio.captureText.previous": "Before",
  "studio.captureText.cleanedUp": "Cleaned up by a language model",
  "studio.captureText.byProgram": "Changed by your own program",
  "studio.captureText.more": "Show all",
  "studio.captureText.less": "Show less",
  "studio.captureText.pasteAgain": "Paste again",
  "studio.captureText.pastedAgain": "Pasted into the app you were in before.",
  "studio.captureText.onlyCopied": "Copied. Paste it where you want it.",
  "studio.captureText.putBack": "Use this text again",
  "studio.captureText.putBackDone": "The text from before is back.",
  "studio.insights.subtitle":
    "Counted on this computer. Nothing is sent anywhere.",
  "studio.insights.emptyTitle": "No dictations yet.",
  "studio.insights.emptyBody":
    "Once you have dictated something, you will see your words, your speed and the time you saved here.",
  "studio.insights.period": "Period",
  "studio.insights.period7": "7 days",
  "studio.insights.period30": "30 days",
  "studio.insights.period90": "90 days",
  "studio.insights.period365": "Year",
  "studio.insights.periodAll": "Everything",
  "studio.insights.words": "Words",
  "studio.insights.inDictations.one": "in {count} dictation",
  "studio.insights.inDictations.other": "in {count} dictations",
  "studio.insights.speaking": "Speaking time",
  "studio.insights.perMinute": "{count} words a minute",
  "studio.insights.tooLittle": "Too short to tell your speed",
  "studio.insights.saved": "Time saved",
  "studio.insights.savedNote": "against typing {speed} words a minute",
  "studio.insights.streak": "Days in a row",
  "studio.insights.dayCount.one": "{count} day",
  "studio.insights.dayCount.other": "{count} days",
  "studio.insights.longestStreak.one": "longest: {count} day",
  "studio.insights.longestStreak.other": "longest: {count} days",
  "studio.insights.overTime": "Words over time",
  "studio.insights.when": "When",
  "studio.insights.weekOf": "Week of {date}",
  "studio.insights.most": "At most {count} words",
  "studio.insights.wordCount.one": "{count} word",
  "studio.insights.wordCount.other": "{count} words",
  "studio.insights.dictationCount.one": "{count} dictation",
  "studio.insights.dictationCount.other": "{count} dictations",
  "studio.insights.asTable": "Show as a table",
  "studio.insights.byApp": "By app",
  "studio.insights.byLanguage": "By language",
  "studio.insights.byWeekday": "By weekday",
  "studio.insights.byHour": "By hour of the day",
  "studio.insights.weekday": "Day",
  "studio.insights.hour": "Hour",
  "studio.insights.others": "Others",
  "studio.insights.noApps": "The apps you dictate into will be listed here.",
  "studio.insights.noLanguages": "No language is known for this period.",
  "studio.insights.languageUnknown.one":
    "For {count} more dictation, the language is not known.",
  "studio.insights.languageUnknown.other":
    "For {count} more dictations, the language is not known.",
  "studio.insights.languageUntold":
    "The speech model in use does not say which language it heard.",
  "studio.insights.appUnknown.one":
    "For {count} more dictation, the app is not known.",
  "studio.insights.appUnknown.other":
    "For {count} more dictations, the app is not known.",
  "studio.insights.lookBack": "Looking back",
  "studio.insights.topWords": "Words you say often",
  "studio.insights.times.one": "{count} time",
  "studio.insights.times.other": "{count} times",
  "studio.insights.busiestDay": "Your busiest day",
  "studio.insights.busiestHour": "Your busiest hour",
  "studio.insights.fromTo": "{from} to {to}",
  "studio.insights.longest": "Your longest dictation",
  "studio.insights.typing": "How fast you type",
  "studio.insights.typingSpeed": "{count} words a minute",
  "studio.insights.howCounted":
    "Every dictation that was kept in your library counts, also once it is deleted. Meetings, files and notes from other devices are left out.",
  "studio.insights.weekBefore": "{count} the week before",
  "studio.insights.before": "{count} in the {days} days before",
  "studio.insights.stay":
    "These numbers stay when you delete a recording. They hold no texts, no titles and no names of notes, and they never leave this computer.",
  "studio.insights.since": "Counted since {date}.",
  "studio.insights.forget": "Remove the numbers",
  "studio.insights.confirmForget":
    "Remove all these numbers? Your recordings stay. Counting begins again from nothing.",
  "studio.insights.emptySince":
    "The numbers were removed on {date}. They begin again with your next dictation.",
  "studio.notes.title": "Notes",
  "studio.notes.new": "New note",
  "studio.notes.search": "Search your notes",
  "studio.notes.searchHint": "Search your notes…",
  "studio.notes.noMatch": "No matching notes",
  "studio.notes.format": "Format of the text",
  "studio.notes.heading": "Heading",
  "studio.notes.bold": "Bold",
  "studio.notes.bullets": "List",
  "studio.notes.boxes": "Checklist",
  "studio.notes.preview": "Preview",
  "studio.notes.link": "Opens {address} in your browser",
  "studio.notes.versions": "Earlier versions",
  "studio.notes.versions.none":
    "There is no earlier version of this note yet. Sonolect keeps one when you pause, and before a bigger change.",
  "studio.notes.versions.off":
    "No earlier versions are kept while “What stays of a dictation” is set to “Nothing”.",
  "studio.notes.versions.text": "The note on {date}",
  "studio.notes.versions.back": "Put back",
  "studio.notes.versions.close": "Back to the note",
  "studio.notes.versions.done":
    "The note is as it was on {date} again. {keys} takes that back.",
  "studio.notes.notKept":
    "The note was not kept, because everything was deleted.",
  "studio.notes.openWindow": "Open small window",
  "studio.notes.pin": "Keep on top",
  "studio.notes.list": "Your notes",
  "studio.notes.editor": "Open note",
  "studio.notes.text": "Text of the note",
  "studio.notes.untitled": "Empty note",
  "studio.notes.placeholder": "Start writing, or press Dictate and speak…",
  "studio.notes.dictate": "Dictate",
  "studio.notes.stop": "Stop",
  "studio.notes.copied": "Note copied.",
  "studio.notes.saveFile": "Save as a file",
  "studio.notes.words.one": "{count} word",
  "studio.notes.words.other": "{count} words",
  "studio.notes.kept": "Saved as you type, on this computer only.",
  "studio.notes.deleted": "“{name}” is deleted.",
  "studio.notes.problem": "Your notes could not be saved or read: {detail}",
  "studio.notes.emptyTitle": "No notes yet.",
  "studio.notes.emptyBody": "A note is yours alone: it stays on this computer.",
  "studio.notes.folder": "Add a folder",
  "studio.notes.folder.effect":
    "Copies the Markdown files of a folder and its subfolders into your notes, as from Obsidian.",
  "studio.notes.folder.looking": "Looking through the folder…",
  "studio.notes.folder.card": "Notes from a folder",
  "studio.notes.folder.title": "Notes in “{name}”",
  "studio.notes.folder.found.one": "{count} note found",
  "studio.notes.folder.found.other": "{count} notes found",
  "studio.notes.folder.there.one": "{count} already here",
  "studio.notes.folder.there.other": "{count} already here",
  "studio.notes.folder.others.one": "{count} other file",
  "studio.notes.folder.others.other": "{count} other files",
  "studio.notes.folder.hint":
    "They are copied. The folder stays as it is, and later changes in it do not come here.",
  "studio.notes.folder.none": "There are no Markdown files in this folder.",
  "studio.notes.folder.all": "All of them are here already.",
  "studio.notes.folder.add.one": "Add {count} note",
  "studio.notes.folder.add.other": "Add {count} notes",
  "studio.notes.folder.adding": "{done} of {count}",
  "studio.notes.folder.added.one": "{count} note added",
  "studio.notes.folder.added.other": "{count} notes added",
  "studio.notes.folder.left.one": "{count} not looked at",
  "studio.notes.folder.left.other": "{count} not looked at",
  "studio.notes.folder.leftOut.one": "{count} left out",
  "studio.notes.folder.leftOut.other": "{count} left out",
  "studio.notes.folder.why.link": "is a link. Links are not followed.",
  "studio.notes.folder.why.hidden": "is a hidden folder.",
  "studio.notes.folder.why.long": "is too long for a note.",
  "studio.notes.folder.why.many":
    "is one too many. 5,000 notes come at a time.",
  "studio.notes.folder.why.failed": "could not be read or saved.",
  "studio.notes.folder.more": "and {count} more",
  "native.spokenTooShort":
    "These words are too short: others would start a dictation as well.",
  "native.spokenTooLong": "These words are too long.",
  "native.pictureGone": "The picture is no longer there. Take it again.",
  "native.pictureFailed": "The picture could not be taken.",
  "native.pictureMinimised":
    "This window is minimised, so there is nothing to see in it.",
  "native.pictureHangs": "This app does not answer at the moment.",
  "native.pictureHides":
    "This app does not let others take a picture of its window.",
  "native.pictureWindows": "Pictures of the screen work on Windows only.",
  "native.noEarlierText": "There is no earlier text for this recording.",
  "native.update.connection":
    "The update could not be fetched. Check the internet connection and try again.",
  "native.update.computer":
    "The newest version is not offered for this computer.",
  "native.update.signature":
    "The update is not signed with the key of Sonolect, so it was thrown away.",
  "native.update.other": "The update could not be prepared.",
  "native.update.looking": "Sonolect is looking for an update already.",
  "native.update.none": "There is no update to install.",
  "native.noteTooLong": "This note is too long to save.",
  "studio.nav.home": "Home",
  "studio.nav.transcribe": "Transcribe",
  "studio.nav.speech": "Read aloud",
  "studio.nav.library": "Library",
  "studio.nav.dictionary": "Dictionary",
  "studio.nav.snippets": "Snippets",
  "studio.nav.models": "Models & voices",
  "studio.nav.settings": "Settings",
  "studio.group.workspace": "Workspace",
  "studio.group.create": "Create",
  "studio.group.words": "The way you write",
  "studio.version": "Version",
  "studio.quickNav.label": "Quick navigation",
  "studio.quickNav.find": "Find a page, a setting, an action or a recording",
  "studio.quickNav.placeholder": "What would you like to do?",
  "studio.quickNav.close": "Close",
  "studio.quickNav.empty": "Nothing for “{query}”.",
  "studio.dock.listening": "Listening…",
  "studio.dock.starting": "Getting ready…",
  "studio.dock.processing": "Processing…",
  "studio.dock.error": "Recording needs attention",
  "studio.dock.ready": "Your words are ready",
  "studio.dock.added": "Added to the open text.",
  "studio.dock.newText": "Start a new text with it",
  "studio.dock.stop": "Stop",
  "studio.dock.cancel": "Cancel",
  "studio.dock.dismiss": "Dismiss",
  "studio.damaged.words": "Your dictionary could not be read",
  "studio.damaged.words.part": "Some of your words could not be read",
  "studio.damaged.snippets": "Your snippets could not be read",
  "studio.damaged.snippets.part": "Some of your snippets could not be read",
  "studio.damaged.settings": "Your settings could not be read",
  "studio.damaged.hint": "What was saved is damaged, so the list starts empty.",
  "studio.damaged.part.hint": "What is damaged was left out.",
  "studio.damaged.settings.hint":
    "What was saved is damaged, so transforms, rules for apps and other choices are as they were at the start.",
  "studio.damaged.shortcuts": "Your shortcuts could not be read",
  "studio.damaged.shortcuts.hint":
    "The shortcuts are as they were at the start.",
  "studio.damaged.noRoom":
    "There is no room for a copy. What you change here is not saved until you dismiss this, so save it as a file first.",
  "studio.damaged.kept": "A copy is kept until you dismiss this.",
  "studio.damaged.save": "Save the copy as a file",
  "studio.damaged.backup": "Bring in a backup",
  "studio.damaged.dismissed": "The damaged copy is deleted.",
  "studio.dictation.new": "New dictation",
  "studio.dictation.start": "Start dictating",
  "studio.dictation.stop": "Stop dictation",
  "studio.mode.label": "Processing mode",
  "studio.mode.local": "Local only",
  "studio.mode.cloud": "Cloud enabled",
  "studio.mode.localHint":
    "Your recordings stay on this device unless you choose online processing.",
  "studio.mode.cloudHint":
    "Online requests use your selected provider and API key.",
  "studio.common.copy": "Copy",
  "studio.common.delete": "Delete",
  "studio.common.refresh": "Refresh",
  "studio.common.undo": "Undo",
  "studio.common.redo": "Redo",
  "studio.common.language": "Language",
  "studio.common.working": "Working…",
  "studio.common.saving": "Saving…",

  // Studio overview
  "studio.signal.listening": "Listening",
  "studio.signal.ready": "Ready",
  "studio.signal.meta": "16 kHz · mono · on device",
  "studio.signal.metaHigh": "48 kHz · stereo when available · on device",
  "studio.signal.formatHigh": "48 kHz · stereo when available",
  "studio.overview.statRecordings": "Recordings",
  "studio.overview.statWords": "Words captured",
  "studio.overview.statRetry": "Ready for another pass",
  "studio.overview.recent": "Recent recordings",
  "studio.home.console": "Dictation",
  "studio.home.hold": "Hold {keys} and speak",
  "studio.home.press": "Press {keys} and speak",
  "studio.home.noKeys": "No shortcut works right now",
  "studio.home.keys": "Change the keys",
  "studio.home.file": "Transcribe a file",
  "studio.home.call": "Record a call",
  "studio.home.listen": "Listen to a text",
  "studio.home.note": "Write a note",
  "studio.home.ask": "Ask the assistant",
  "studio.home.all": "View all",
  "studio.home.week": "Last 7 days",
  "studio.home.weekWords": "words dictated",
  "studio.home.weekSaved": "saved over typing",
  "studio.home.insights": "All insights",
  "studio.home.retry": "Show what failed",
  "studio.path.mic": "Microphone",
  "studio.path.mic.default": "System default",
  "studio.path.mic.away": "{name} is not connected",
  "studio.path.mic.blocked": "Not allowed by the system",
  "studio.path.language": "Language",
  "studio.path.language.auto": "Detected",
  "studio.path.translated": "translation: {language}",
  "studio.path.translated.waits": "translation: cannot work yet",
  "studio.path.model.here": "Speech models on this computer",
  "studio.path.model.own": "Your own file",
  "studio.path.model.none": "None yet",
  "studio.path.model.unset": "No model chosen yet",
  "studio.path.model.service":
    "{service} hears your dictations, with the model {model}. You change both in “Models & voices”.",
  "studio.path.model.noService":
    "{service} has no model yet, so dictations cannot be transcribed. Choose one in “Models & voices”.",
  "studio.path.here": "On this computer",
  "studio.path.online": "Online",
  "studio.path.writing.own": "Your own rules",
  "studio.path.cleanup": "AI clean-up: {level}",
  "studio.path.cleanup.waits": "AI clean-up: cannot work yet",
  "studio.path.paste.auto": "Automatic",
  "studio.path.paste.copy": "Only copied",
  "studio.path.paste.start": "Where you started",
  "studio.path.paste.current": "Window in front",
  "studio.path.more": "More settings: {page}",
  "studio.overview.empty": "Your first recording will appear here.",

  // Studio transcribe
  "studio.transcribe.subtitle":
    "Record your voice, import audio, or work on your next draft.",
  "studio.transcribe.import": "Import audio",
  "studio.transcribe.yourTranscript": "Your transcript",
  "studio.transcribe.editorLabel": "Transcript editor",
  "studio.transcribe.placeholder":
    "Your words will appear here. You can also start typing…",
  "studio.transcribe.words.one": "{count} word",
  "studio.transcribe.words.other": "{count} words",
  "studio.transcribe.stopRecording": "Stop recording",
  "studio.transcribe.record": "Record to add text",
  "studio.transcribe.copied": "Transcript copied.",
  "studio.transcribe.copyBlocked":
    "Copy was blocked. Select the text to copy it manually.",
  "studio.transcribe.exportFormat": "Export format",
  "studio.transcribe.export": "Export transcript",
  "studio.transcribe.exportTitle": "Sonolect transcript",
  "studio.transcribe.previewNotice":
    "Browser preview. You can type, edit and export text here. Recording and transcription need the Sonolect desktop app.",
  "studio.transcribe.previewImport":
    "The browser preview cannot transcribe audio files. Open this file in the Sonolect desktop app. Nothing was sent.",
  "studio.export.txt": "Plain text (.txt)",
  "studio.export.md": "Markdown (.md)",
  "studio.export.srt": "Subtitles (.srt)",
  "studio.export.vtt": "Web subtitles (.vtt)",
  "studio.export.json": "JSON with timings (.json)",
  "studio.transcribe.fileTooLarge":
    "Choose an audio file under 25 MB and three minutes.",
  "studio.transcribe.notReady": "Transcription is not ready.",
  "studio.transcribe.saved": "Audio transcribed and saved.",
  "studio.transcribe.noSpeech": "No speech was detected.",
  "studio.transcribe.recognition": "Recognition",
  "studio.transcribe.polishTitle": "A little polish",
  "studio.transcribe.polishBody":
    "Apply your dictionary and conservative local formatting.",
  "studio.transcribe.cleanLocal": "Clean up locally",
  "studio.transcribe.refineOnline": "Refine with an online model",
  "studio.transcribe.instruction": "Editing instruction",
  "studio.transcribe.defaultInstruction":
    "Make this clear and concise without changing its meaning.",
  "studio.transcribe.previewEdit": "Preview online edit",
  "studio.transcribe.editParts":
    "This text is long: it is sent in {count} parts, one after the other, and each is rewritten by itself. An instruction about the whole text, such as a summary, does not work then.",
  "studio.transcribe.editOlder":
    "Your text has changed since, so this edit no longer fits it.",
  "studio.transcribe.chooseModel": "Choose editing model →",
  "studio.transcribe.reviewTitle": "Review the suggested edit",
  "studio.transcribe.apply": "Apply edit",
  "studio.transcribe.keep": "Keep original",

  // Studio text to speech
  "studio.speech.subtitle":
    "Open a book or a document, or paste a text, and follow along while a voice reads it.",
  "studio.speech.download": "Download {format}",
  // The reader: library
  "studio.reader.documents": "Your documents",
  "studio.reader.libraryLoading": "Loading your documents…",
  "studio.reader.emptyTitle": "Open a book or a document",
  "studio.reader.emptyBody":
    "Text, Word, PDF or EPUB, up to a whole book. Your place is kept for the next time.",
  "studio.reader.chooseFile": "Choose a file",
  "studio.reader.pasteText": "Paste text",
  "studio.reader.localNote":
    "With a local voice, your text stays on this computer.",
  "studio.reader.start": "Start",
  "studio.reader.continue": "Continue",
  "studio.reader.again": "Listen again",
  "studio.reader.opening": "Opening…",
  "studio.reader.readingNow": "Reading now",
  "studio.reader.percentRead": "{percent} read",
  "studio.reader.rename": "Rename {title}",
  "studio.reader.renameShort": "Rename",
  "studio.reader.newTitle": "New title",
  "studio.reader.save": "Save",
  "studio.reader.delete": "Delete {title}",
  "studio.reader.deleteShort": "Delete",
  "studio.reader.confirmDelete":
    'Remove "{title}" from your documents? Your original file is not touched.',
  "studio.reader.cancel": "Cancel",
  "studio.reader.close": "Close",
  "studio.reader.dismiss": "Dismiss this message",
  "studio.reader.tryAgain": "Try again",
  "studio.reader.format.paste": "Pasted",
  "studio.reader.format.text": "Text",
  "studio.reader.format.markdown": "Markdown",
  "studio.reader.format.docx": "Word",
  "studio.reader.format.pdf": "PDF",
  "studio.reader.format.epub": "EPUB",
  // The reader: import
  "studio.reader.import.reading": "Reading the document…",
  "studio.reader.import.cleaning": "Finding chapters and paragraphs…",
  "studio.reader.import.saving": "Adding it to your documents…",
  "studio.reader.pastedText": "Pasted text",
  "studio.reader.pasteTitle": "Paste text",
  "studio.reader.pasteLabel": "Text to read",
  "studio.reader.pastePlaceholder":
    "Paste an article, a letter or several chapters…",
  "studio.reader.pasteName": "Title (optional)",
  "studio.reader.characters.one": "{count} character",
  "studio.reader.characters.other": "{count} characters",
  "studio.reader.addText": "Open for reading",
  "studio.reader.adding": "Adding…",
  "studio.reader.passwordTitle": "This file has a password",
  "studio.reader.password": "Password",
  "studio.reader.openFile": "Open the file",
  "studio.reader.warning.pages.one":
    "{count} page has no text and is not read.",
  "studio.reader.warning.pages.other":
    "{count} pages have no text and are not read.",
  "studio.reader.warning.parts.one":
    "{count} part of this document could not be read.",
  "studio.reader.warning.parts.other":
    "{count} parts of this document could not be read.",
  // The reader: document
  "studio.reader.library": "Documents",
  "studio.reader.backToLibrary": "Back to your documents",
  "studio.reader.text": "Text of the document",
  "studio.reader.enterHint": "Press Enter to read from here.",
  "studio.reader.notRead": "This note is not read aloud.",
  "studio.reader.chapters": "Chapters",
  "studio.reader.untitledChapter": "Untitled",
  "studio.reader.chapterRead": "Read",
  "studio.reader.chapterOf": "Chapter {number} of {total}",
  "studio.reader.page": "Page {page}",
  "studio.reader.backToVoice": "Back to the voice",
  "studio.reader.readFromHere": "Read from here",
  "studio.reader.display": "Text and keyboard",
  "studio.reader.textSize": "Text size",
  "studio.reader.smallerText": "Smaller text",
  "studio.reader.largerText": "Larger text",
  "studio.reader.follow": "Scroll with the voice",
  "studio.reader.keys": "Keyboard",
  "studio.reader.key.space": "Space",
  "studio.reader.key.arrows": "← →",
  "studio.reader.key.shiftArrows": "Shift + ← →",
  "studio.reader.key.controlArrows": "Ctrl + ← →",
  "studio.reader.key.controlUpDown": "Ctrl + ↑ ↓",
  "studio.reader.key.enter": "Enter",
  "studio.reader.key.angles": "< >",
  "studio.reader.key.r": "R",
  "studio.reader.keyDoes.toggle": "Play or pause",
  "studio.reader.keyDoes.sentence": "Previous or next sentence",
  "studio.reader.keyDoes.paragraph": "Previous or next paragraph",
  "studio.reader.keyDoes.chapter": "Previous or next chapter",
  "studio.reader.keyDoes.move": "Go through the paragraphs",
  "studio.reader.keyDoes.readHere": "Read from this paragraph",
  "studio.reader.keyDoes.speed": "Slower or faster",
  "studio.reader.keyDoes.back": "Back to the voice",
  // The reader: player
  "studio.reader.player": "Reading",
  "studio.reader.play": "Play",
  "studio.reader.pause": "Pause",
  "studio.reader.previousSentence": "Previous sentence",
  "studio.reader.nextSentence": "Next sentence",
  "studio.reader.previousParagraph": "Previous paragraph",
  "studio.reader.nextParagraph": "Next paragraph",
  "studio.reader.progress": "Place in the document",
  "studio.reader.state.ready": "Ready",
  "studio.reader.state.preparing": "Preparing the voice…",
  "studio.reader.state.playing": "Playing",
  "studio.reader.state.paused": "Paused",
  "studio.reader.state.waiting":
    "Catching up… The voice will continue in a moment.",
  "studio.reader.state.ended": "Finished",
  "studio.reader.state.error": "Stopped",
  "studio.reader.endReached": "You reached the end.",
  "studio.reader.sentenceFailed":
    "This sentence could not be read. Your place is saved.",
  "studio.reader.skip": "Skip it",
  "studio.reader.timeLeft.hours": "{hours} h {minutes} min left",
  "studio.reader.timeLeft.minutes.one": "{count} min left",
  "studio.reader.timeLeft.minutes.other": "{count} min left",
  "studio.reader.timeLeft.soon": "Less than a minute left",
  "studio.reader.speed": "Speed",
  "studio.reader.speedButton": "Speed and volume, {speed}",
  "studio.reader.slower": "Slower",
  "studio.reader.faster": "Faster",
  "studio.reader.volume": "Volume",
  "studio.reader.sleep.title": "Sleep timer",
  "studio.reader.sleep.minutes": "In {minutes} min",
  "studio.reader.sleep.chapter": "At the end of the chapter",
  "studio.reader.sleep.off": "Turn the timer off",
  "studio.reader.sleep.in.one": "Stops in {count} min",
  "studio.reader.sleep.in.other": "Stops in {count} min",
  "studio.reader.openReader": "Open {title}",
  "studio.reader.closeReader": "Stop and close",
  "studio.reader.exportFormat": "audio",
  "studio.reader.exportHint":
    "Saves the whole document as an audio file in Downloads",
  "studio.reader.exporting": "Saving the audio: {percent}",
  "studio.reader.exported": "Audio saved in Downloads",
  "studio.reader.exportedWithout.one":
    "Audio saved in Downloads. The voice could not say {count} sentence: it is a silence.",
  "studio.reader.exportedWithout.other":
    "Audio saved in Downloads. The voice could not say {count} sentences: they are silences.",
  // The reader: voices
  "studio.reader.voices": "Voices",
  "studio.reader.voiceButton": "Voice: {name}",
  "studio.reader.noVoice": "No voice",
  "studio.reader.voicesLoading": "Looking for the voices of this computer…",
  "studio.reader.voicesNone": "This computer has no reading voice.",
  "studio.reader.engine.natural": "Natural",
  "studio.reader.engine.system": "System",
  "studio.reader.engine.online": "Online",
  "studio.reader.otherLanguage": "Other",
  "studio.reader.documentLanguage": "Language of this document",
  "studio.reader.languageUnknown": "Not known",
  "studio.reader.listen": "Listen",
  "studio.reader.stop": "Stop",
  "studio.reader.sample": "Listen to a sample of {name}",
  "studio.reader.stopSample": "Stop the sample of {name}",
  "studio.reader.use": "Use",
  "studio.reader.useVoice": "Use {name}",
  "studio.reader.inUse": "In use",
  "studio.reader.download": "Download",
  "studio.reader.toDownload": "{size} to download",
  "studio.reader.downloadVoice": "Download {name}, {size}",
  "studio.reader.downloadThisVoice": "Download voice",
  "studio.reader.downloading": "Downloading voice: {done} of {total}",
  "studio.reader.voiceNotInstalled":
    "No voice is ready for this document. Download one once ({size}), then listen offline.",
  "studio.reader.voiceMissing": "No voice is ready for this document.",
  "studio.reader.voiceLanguageNone":
    "No {language} voice is installed on this computer.",
  "studio.reader.voiceInstead": "Until then, the voice {name} reads it.",
  "studio.reader.addVoice": "Add one in the speech options of your system.",
  "studio.reader.addVoiceWindows":
    "To add one, open the Windows Settings, then Time & language > Speech > Manage voices > Add voices.",
  "studio.reader.otherVoice": "Choose another voice",
  "studio.reader.removeVoices": "Remove natural voices",
  "studio.reader.confirmRemoveVoices":
    "Remove every natural voice from this computer? The voices of your system stay.",
  "studio.reader.voiceCredit":
    "Natural voices: Kyutai Pocket TTS, CC BY 4.0 (creativecommons.org/licenses/by/4.0). The voice Alba is by Alba MacKenna, CC BY 4.0. They run on this computer.",
  // In our words, the uses the model card forbids (docs/release.md).
  "studio.reader.voiceRules":
    "Natural voices may not be used for anything unlawful, harmful or deceptive: to imitate or clone the voice of a person without their clear and lawful consent, to spread false information, fake news or scam calls, to pass generated sound off as a recording of real people or events, or to make content that is defamatory, abusive, harassing, discriminatory or hateful or that invades someone's privacy (huggingface.co/kyutai/pocket-tts).",
  "studio.reader.onlineVoices": "Online voices",
  "studio.reader.onlineWarning":
    "With an online voice, the text it reads leaves this device: it is sent to OpenRouter.",
  "studio.reader.onlineNote": "Online voice: the text leaves this device.",
  "studio.reader.chooseOnlineModel": "Choose an online model",
  "studio.reader.onlineVoiceName": "Name of the voice, as the model gives it",
  // The reader: what can go wrong
  "reader.problem.empty":
    "This document has no text to read. Choose another one.",
  "reader.problem.tooLarge":
    "This document is too large. Split it into smaller files, or paste the part you want to hear.",
  "reader.problem.unsupported":
    "This kind of file cannot be read. Choose a text, Word, PDF or EPUB file.",
  "reader.problem.legacyWord":
    "Old Word files (.doc) are not supported. Save the document as .docx and try again.",
  "reader.problem.damaged":
    "This file is damaged or incomplete. Get another copy of it, then try again.",
  "reader.problem.passwordNeeded":
    "This file is protected by a password. Enter it to open the file.",
  "reader.problem.passwordWrong": "This is not the right password. Try again.",
  "reader.problem.scannedPdf":
    "This PDF contains images, not text, so it cannot be read aloud yet. Choose a version with text.",
  "reader.problem.protected":
    "This file is protected and cannot be opened here. Choose a copy without protection.",
  "reader.problem.pdfUnavailable":
    "PDF files cannot be opened on this system. Paste the text instead.",
  "reader.problem.cancelled":
    "The import was cancelled. Choose the file again to start over.",
  "reader.problem.noVoice":
    "No voice on this computer speaks the language of this document. Choose another one, or add a voice to your system.",
  "reader.problem.badSpeech": "The voice sent a sound that cannot be read.",
  "reader.problem.sound": "The sound of this sentence could not be played.",
  "reader.problem.exportVoice":
    "An online voice cannot be exported. Choose a voice of this computer.",
  // What the reader's native side says (see nativeMessages.ts)
  "native.readerTooLong": "This document is longer than 20 million characters.",
  "native.readerTooManyBlocks":
    "This document has more than 500,000 paragraphs.",
  "native.readerLibraryFull":
    "Your library already has 500 documents: delete one before you add another.",
  "native.readerTitle": "Choose a title of 1 to 300 characters.",
  "native.readerNoText": "This document has no text to read.",
  "native.readerLanguage": "Choose a valid language.",
  "native.readerInvalid":
    "This document could not be saved because its content is not valid.",
  "native.readerPosition": "This position is not in the document.",
  "native.readerGone": "This document is no longer in your library.",
  "native.readerDamaged":
    "This document is damaged and cannot be opened: import it again.",
  "native.readerNotSaved": "This document could not be saved.",
  "native.readerNotOpened": "This document could not be opened.",
  "native.readerNotListed": "Your documents could not be listed.",
  "native.readerNotDeleted": "This document could not be deleted.",
  "native.readerNotPurged":
    "Some documents of your library could not be deleted.",
  "native.readerVoiceGone":
    "This system voice is no longer installed. Choose another voice.",
  "native.readerCancelled": "Reading was cancelled.",
  "native.readerDownloadCancelled": "The voice download was cancelled.",
  "native.readerExportCancelled": "The export was cancelled.",
  "native.readerDownloadRunning": "A voice download is already running.",
  "native.readerExportRunning": "An export is already running.",
  "native.readerVoiceUnknown":
    "This voice does not exist. Choose another voice.",
  "native.readerNotSaid":
    "This voice could not read a sentence. Try again or choose another voice.",
  "native.readerVoiceLanguage":
    "This voice cannot read this language. Choose another voice.",
  "native.readerVoicesNotOffered": "The natural voices are not available yet.",
  "native.readerVoiceStopped": "The voice stopped working. Try again.",
  "native.readerTextTooLong": "This text is too long to be read at once.",
  "native.readerNothing": "There is nothing to read in this text.",
  "native.readerVoicesNotRemoved":
    "The downloaded voices could not be deleted.",
  "native.readerAudioNotSaved":
    "The audio file could not be saved in the Downloads folder.",
  "native.readerVoiceNotInstalled":
    "This voice is not installed. Download it first.",
  "native.readerVoiceDamaged":
    "This voice could not be loaded. Remove the downloaded voices and download them again.",
  "native.readerDownloadOffline":
    "The download server cannot be reached. Check your internet connection and try again.",
  "native.readerDownloadInterrupted":
    "The download was interrupted. Try again: it goes on where it stopped.",
  "native.readerVoiceFolder": "Invalid model directory",
  "native.readerDiskFull":
    "There is not enough free space on the disk for this download.",
  "native.readerSystemVoiceStart":
    "Local speech failed to start ({label}): {detail}",
  "native.readerSystemVoiceTimeout": "Local speech timed out ({label}).",
  "native.readerSystemVoiceError": "Local speech failed ({label}): {detail}",
  "native.readerSystemVoiceFailed": "Local speech failed ({label}).",
  "native.readerSystemVoiceSound": "Failed to read TTS output: {detail}",

  // Studio library
  "studio.library.title": "Your voice library",
  "studio.library.searchLabel": "Search saved recordings",
  "studio.library.searchPlaceholder": "Search your recordings…",
  "studio.library.noMatch": "No matching recordings",
  "studio.library.emptyTitle": "A fresh start.",
  "studio.library.tryOther": "Try a different word.",
  "studio.library.emptyBody":
    "Your recordings will appear here after you dictate or import audio in the desktop app.",
  "studio.library.createFirst": "Create your first recording",
  "studio.transcripts.import": "Import transcripts",
  "studio.transcripts.import.effect":
    "Text, Markdown, subtitles (SRT, VTT) and JSON, from Sonolect and other apps",
  "studio.transcripts.preview": "Transcripts to add",
  "studio.transcripts.files.one": "{count} file",
  "studio.transcripts.files.other": "{count} files",
  "studio.transcripts.found.one": "{count} transcript",
  "studio.transcripts.found.other": "{count} transcripts",
  "studio.transcripts.add.one": "Add {count} transcript",
  "studio.transcripts.add.other": "Add {count} transcripts",
  "studio.transcripts.added.one": "{count} transcript added to your library.",
  "studio.transcripts.added.other":
    "{count} transcripts added to your library.",
  "studio.transcripts.dateOfFile": "{date} (date of the file)",
  "studio.transcripts.speakers.one": "{count} speaker",
  "studio.transcripts.speakers.other": "{count} speakers",
  "studio.transcripts.noTimes": "no times",
  "studio.transcripts.problem.empty": "is empty.",
  "studio.transcripts.problem.unknown":
    "holds no transcript that Sonolect can read.",
  "studio.transcripts.problem.long": "is too long for the library.",
  "studio.transcripts.problem.unreadable": "could not be read.",
  "studio.library.retryNeeded": "Retry needed",
  "studio.library.savedOnDevice": "Saved on device",
  "studio.library.noTranscript": "No transcript yet.",
  "studio.library.openEditor": "Open editor →",
  "studio.library.copyBlocked": "Copy was blocked.",
  "studio.library.transcribing": "Transcribing…",

  // Studio dictionary and snippets
  "studio.vocab.count.one": "{count} entry · stored locally",
  "studio.vocab.count.other": "{count} entries · stored locally",
  "studio.vocab.deleteLabel": "Delete {name}",
  "studio.vocab.empty": "No entries yet. Add the first one above.",
  "studio.vocab.save": "Save changes",
  "studio.vocab.cancelEdit": "Cancel editing",
  "studio.vocab.editLabel": "Edit {name}",
  "studio.vocab.search": "Search this list",
  "studio.vocab.noMatch": "Nothing matches your search.",
  "studio.dictionary.subtitle":
    "Names, places and terms the speech engine should listen for, and how to write them.",
  "studio.dictionary.only": "Names, places and terms, and how to write them.",
  "studio.dictionary.spokenLabel": "Often heard as (optional)",
  "studio.dictionary.spokenPlaceholder": "What appears instead",
  "studio.dictionary.replacementLabel": "Word or name",
  "studio.dictionary.replacementPlaceholder": "As it should be written",
  "studio.dictionary.hint":
    "The word alone is usually enough. If something else still appears in its place, edit the entry and add it.",
  "studio.dictionary.noListening":
    "The speech model in use cannot be told which words to expect. Add what appears instead of your word: Sonolect then replaces it in your dictations. In recordings and files, “{clean}” on the page “{page}” does it.",
  "studio.dictionary.heardAs": "also when it hears {forms}",
  "studio.dictionary.form": "“{form}”",
  "studio.dictionary.removeForm": "Remove “{form}”",
  "studio.dictionary.oneMoreForm": "Another one",
  "studio.dictionary.files":
    "Several forms are separated with a comma. Import also reads a plain list, a table, and the dictionaries of Wispr Flow, OpenFlow and OpenWhispr.",
  "studio.dictionary.column.word": "What to write",
  "studio.dictionary.column.heard": "What is heard instead",
  "studio.dictionary.add": "Add word",
  "studio.dictionary.listTitle": "Personal dictionary",
  "studio.snippets.subtitle":
    "Say a few words and get a whole text: an address, a link, an answer you often give.",
  "studio.snippets.triggerLabel": "When you say",
  "studio.snippets.triggerPlaceholder": "my email address",
  "studio.snippets.bodyLabel": "Text to insert",
  "studio.snippets.bodyPlaceholder": "Your reusable text",
  "studio.snippets.add": "Add snippet",
  "studio.snippets.listTitle": "Your snippets",
  "studio.snippets.files":
    "Import also reads the snippets of Wispr Flow, and a table with two columns.",
  "studio.snippets.column.trigger": "What you say",
  "studio.snippets.column.body": "What is written",
  "studio.snippets.hint":
    "Pick words you would not say otherwise: they are replaced wherever you say them. The text goes in exactly as written here.",
  "studio.spoken.title": "Say it while you dictate",
  "studio.spoken.subtitle":
    "These work in every dictation. Pause briefly before and after.",
  "studio.spoken.newLine": "“New line”",
  "studio.spoken.newLine.effect": "Goes to the next line",
  "studio.spoken.newParagraph": "“New paragraph”",
  "studio.spoken.newParagraph.effect": "Leaves an empty line",
  "studio.spoken.scratch": "“Scratch that”",
  "studio.spoken.scratch.effect": "Removes the last sentence",
  "studio.spoken.pressEnter": "“Press enter”",
  "studio.spoken.pressEnter.effect":
    "Presses Enter when you end a dictation with these words, to send a message for example. In a terminal, that runs the command.",

  // Studio settings and privacy
  "studio.settings.whisperTitle": "Speech model",
  "studio.settings.whisperMeta":
    "Whisper by OpenAI and Parakeet by NVIDIA, on this computer",
  "studio.settings.whisperPresetLabel": "Model preset",
  "studio.settings.whisperPresetBase": "Fast: Base Q8_0 (82 MB)",
  "studio.settings.whisperPresetSmall":
    "Balanced: Small Q8_0 · FR / EN / AR (264 MB)",
  "studio.settings.whisperPresetTurbo":
    "Accurate: Large v3 Turbo Q5_0 · FR / EN / AR (574 MB)",
  "studio.settings.parakeetPreset": "Fast and accurate: Parakeet v3 (416 MB)",
  "studio.settings.whisperUseInstalled": "Use this model",
  "studio.settings.whisperSwitched": "Local speech model updated.",
  "studio.settings.modelInUse": "Local model in use: {model}",
  "studio.settings.modelSlow":
    "On the processor, this model takes several seconds for each phrase. “{model}” answers in less than a second.",
  "studio.speechModels.parakeetLimits":
    "It finds the language out by itself: none can be set. It cannot be told which words to expect, and it often writes French numbers in words. Your dictionary and the setting “{digits}” correct that afterwards: in dictations by themselves, in recordings and files with “{clean}”.",
  "studio.speechModels.parakeetCredit":
    "Made by NVIDIA, licence CC BY 4.0 (creativecommons.org/licenses/by/4.0). Converted and reduced in size by ggml-org.",
  "studio.speechModels.unheard": "It does not hear: {languages}.",
  "studio.speechModels.unheardInUse":
    "The speech model in use does not hear: {languages}. Another model does.",
  "studio.speechModels.needsLarger":
    "The speech model in use makes many mistakes in: {languages}. A larger one makes far fewer.",
  "studio.speechModels.weak":
    "Even the largest speech models make many mistakes in: {languages}.",
  "studio.speechModels.findsLanguage":
    "The speech model in use finds the language out by itself. What you choose here only counts for what is done with the text afterwards.",
  "studio.settings.graphicsLabel": "Transcribe with",
  "studio.settings.graphicsProcessor": "The processor only",
  "studio.settings.graphicsPreparing":
    "Loading the model there. The first time, this can take 15 seconds.",
  "studio.settings.graphicsFailed":
    "This graphics card could not run the model, so Sonolect uses the processor until it starts again.",
  "studio.settings.graphicsNoRoom":
    "This graphics card has too little free memory for the model, so Sonolect uses the processor. It tries again before each recording.",
  "studio.settings.graphicsStopped":
    "The graphics card stopped the speech engine twice, so Sonolect now uses the processor.",
  "studio.settings.graphicsRetry": "Try the graphics card again",
  "studio.settings.graphicsRestart":
    "To try the graphics card again, quit Sonolect from its icon near the clock, then open it.",
  "studio.settings.modelMissing":
    "Install a model once, then dictate without an internet connection.",
  "studio.modelNow.title": "In memory now",
  "studio.modelNow.none": "No speech model. The next dictation loads it.",
  "studio.modelNow.loading": "{model} is being loaded.",
  "studio.modelNow.preparing":
    "The graphics card is being prepared for {model}. This can take half a minute, and is needed only once.",
  "studio.modelNow.onCard": "{model}, on the graphics card",
  "studio.modelNow.onProcessor": "{model}, on the processor",
  "studio.modelNow.free": "Free the memory",
  "studio.settings.downloading": "Downloading {progress}%",
  "studio.settings.install": "Install local model",
  "studio.settings.modelDownloaded":
    "Model downloaded and checksum verified. You can use it offline.",
  "studio.settings.existingModel": "Use an existing model",
  "studio.modelDownload.label": "Download of the model “{model}”",
  "studio.modelDownload.amount": "{done} of {total}",
  "studio.modelDownload.paused": "Paused: {amount}",
  "studio.modelDownload.waiting": "waiting for the connection…",
  "studio.modelDownload.soon": "less than a minute left",
  "studio.modelDownload.minutes.one": "about {count} min left",
  "studio.modelDownload.minutes.other": "about {count} min left",
  "studio.modelDownload.pause": "Pause",
  "studio.modelDownload.continue": "Continue",
  "studio.modelDownload.cancel": "Cancel",
  "studio.modelDownload.remove": "Remove the model “{model}”",
  "studio.modelDownload.confirmRemove":
    "Remove the model “{model}” from this computer? This frees {size}. You can download it again at any time.",
  "studio.modelDownload.removed": "The model “{model}” was removed.",
  "studio.modelDownload.ownKind": "Speech model",
  "studio.modelDownload.ownHint":
    "A model file of Whisper or Parakeet for whisper.cpp (.bin) that is on this computer already.",
  "studio.settings.interfaceLanguage": "Interface language",
  "studio.settings.dictationLanguage": "Dictation language",
  "studio.settings.languageAuto": "Auto-detect",
  "studio.languages.well": "Recognized well",
  "studio.languages.poorly": "With many mistakes",
  "studio.languages.barely": "Hardly recognized",
  "studio.languages.unmeasured": "Not measured",
  "studio.languages.find": "Find a language",
  "studio.languages.found.one": "{count} language found",
  "studio.languages.found.other": "{count} languages found",
  "studio.languages.notFound": "No language has that name.",
  "studio.settings.modeHint":
    "Local only blocks online audio and text processing. Model catalog lookups and downloads are separate actions.",
  "studio.settings.shortcutsTitle": "Dictation shortcuts",
  "studio.shortcuts.more": "More shortcuts",
  "studio.settings.shortcutToggle": "Toggle recording",
  "studio.settings.shortcutHold": "Hold to talk",
  "studio.settings.shortcutNav": "Quick navigation",
  "studio.settings.shortcutCancel": "Cancel dictation",
  "studio.settings.shortcutChange": "Change",
  "studio.settings.shortcutCancelEdit": "Cancel",
  "studio.settings.shortcutPressKeys": "Press keys…",
  "studio.settings.shortcutReset": "Reset defaults",
  "studio.settings.shortcutNeedModifier":
    "Include Ctrl/Cmd, Alt, or Shift (or use a function key F1–F24).",
  "studio.settings.shortcutConflict":
    "That shortcut is already used for {action}. Choose a different key combination.",
  "studio.settings.shortcutSaved": "Shortcut updated.",
  "studio.settings.shortcutResetDone": "Shortcuts reset to defaults.",
  "studio.settings.bubbleTitle": "Dictation bubble",
  "studio.settings.bubbleHint":
    "Press {toggle} (or hold {hold}) in any app. A floating bubble shows Sonolect is listening, then your words are pasted where your cursor is. Click the bubble to start or stop, {cancel} to cancel, right-click it for its menu.",
  "studio.settings.bubbleShow": "Show the bubble",
  "studio.settings.bubbleAlways": "Always (small pill when idle)",
  "studio.settings.bubbleDictating": "Only while dictating",
  "studio.settings.bubbleOff": "Off",
  "studio.settings.bubbleText": "Words while you speak",
  "studio.settings.bubbleTextOff": "Not shown",
  "studio.settings.bubbleTextLine": "One line",
  "studio.settings.bubbleTextPanel": "Three lines",
  "studio.settings.bubbleTextHint":
    "With a graphics card, or with the model “{model}”, words appear about a second after you say them. Otherwise, they appear at each pause.",
  "studio.settings.storageHint":
    "Recordings can run up to four hours and are saved on this device for as long as you choose above. API keys use Windows Credential Manager.",
  "studio.settings.previewNotice":
    "This is the browser preview. Model installation and local speech run in the Sonolect desktop app.",
  "studio.privacy.title": "Saved recordings",
  "studio.privacy.everything": "Delete everything",
  "studio.privacy.subtitle":
    "Recordings and transcripts never leave this device in Local only.",
  "studio.privacy.keep": "Keep recordings",
  "studio.privacy.deleteAll": "Delete all my data",
  "studio.privacy.deleting": "Deleting…",
  "studio.privacy.deleteAllHint":
    "Deletes recordings, transcripts, what is in the trash, the numbers of Insights, your dictionary and snippets, the documents you listen to, saved API keys and settings. Downloaded speech models and reading voices are kept.",
  "studio.privacy.confirmDeleteAll":
    "Delete all your recordings, transcripts, what is in the trash, the numbers of Insights, dictionary, snippets, documents to listen to, saved API keys and settings from this device? This cannot be undone.",
  "studio.privacy.partialFailure": "Some data could not be deleted: {problems}",
  "studio.privacy.keptForever": "Recordings are kept until you delete them.",
  "studio.privacy.savedPreview": "Saved. It applies in the desktop app.",
  "studio.privacy.savedDeleted.one":
    "Saved. Deleted {count} recording older than {period}.",
  "studio.privacy.savedDeleted.other":
    "Saved. Deleted {count} recordings older than {period}.",
  "studio.privacy.savedAuto":
    "Saved. Recordings older than {period} are deleted automatically.",
  "studio.privacy.sound": "Keep the audio",
  "studio.privacy.soundAsText": "As long as the text",
  "studio.privacy.soundStays": "The audio stays as long as the text.",
  "studio.privacy.soundSaved":
    "Saved. Recordings older than {period} keep only their text.",
  "studio.privacy.confirmSound.one":
    "Keep the audio for {period}? {count} older recording loses its audio now and keeps its text. This cannot be undone.",
  "studio.privacy.confirmSound.other":
    "Keep the audio for {period}? {count} older recordings lose their audio now and keep their text. This cannot be undone.",
  "studio.privacy.confirmSoundUnknown":
    "Keep the audio for {period}? Older recordings lose their audio now and keep their text. This cannot be undone.",
  "studio.privacy.confirmRetention.one":
    "Keep recordings for {period}? This deletes {count} recording older than that from this device now. This cannot be undone.",
  "studio.privacy.confirmRetention.other":
    "Keep recordings for {period}? This deletes {count} recordings older than that from this device now. This cannot be undone.",
  "studio.privacy.confirmRetentionUnknown":
    "Keep recordings for {period}? Recordings older than that are deleted from this device now. This cannot be undone.",
  "studio.retention.forever": "Until I delete them",
  "studio.retention.days.one": "{count} day",
  "studio.retention.days.other": "{count} days",

  // Note sync between devices
  "studio.sync.title": "Sync between devices",
  "studio.sync.subtitle":
    "Your notes on all your devices, encrypted end to end: the sync server keeps them but cannot read them.",
  "studio.sync.server": "Sync server: {server}",
  "studio.sync.audioStays":
    "Recordings stay on the device that made them. Only the notes sync.",
  "studio.sync.offState": "Sync is off.",
  "studio.sync.onState": "Sync is on.",
  "studio.sync.turnOn": "Turn on sync",
  "studio.sync.turningOn": "Turning on…",
  "studio.sync.join": "Join with a code",
  "studio.sync.joinLabel": "Sync code from your other device",
  "studio.sync.joinSubmit": "Join",
  "studio.sync.joining": "Joining…",
  "studio.sync.cancel": "Cancel",
  "studio.sync.warning":
    "Joining shares every note with whoever holds this code.",
  "studio.sync.lastSync": "Last synced: {time}.",
  "studio.sync.neverSynced": "Not synced yet.",
  "studio.sync.syncing": "Syncing…",
  "studio.sync.syncNow": "Sync now",
  "studio.sync.showCode": "Show code",
  "studio.sync.hideCode": "Hide code",
  "studio.sync.codeHint":
    "On your phone, scan this QR code with Sonolect (Settings, Sync, Scan code), not with the camera app. On another computer, choose Join with a code and type the code.",
  "studio.sync.codeLabel": "Sync code",
  "studio.sync.qrLabel": "QR code to join this sync",
  "studio.sync.turnOff": "Turn off sync",
  "studio.sync.turnOffQuestion": "Turn off sync on this device?",
  "studio.sync.keepServer": "Keep the server copy",
  "studio.sync.keepServerHint":
    "Your other devices keep syncing. This one can join again with the code.",
  "studio.sync.deleteServer": "Delete the server copy",
  "studio.sync.deleteServerHint":
    "Your other devices see “This sync was deleted” and turn sync off. Every device keeps its notes.",
  "studio.sync.turningOff": "Turning off…",
  "studio.sync.notesKept": "Your notes stay on this device.",
  "studio.sync.error.unauthorized":
    "This sync key is not accepted by the server.",
  "studio.sync.error.deleted": "This sync was deleted.",
  "studio.sync.error.tooLarge": "A note is too large to sync.",
  "studio.sync.error.server": "Sync is unavailable right now.",
  "studio.sync.error.offline":
    "Offline. Notes will sync when you're back online.",
  "studio.sync.notice.quota":
    "Sync storage is full. Delete notes to sync new ones.",
  "studio.sync.notice.newerSchema": "Update Sonolect to sync every note.",
  "studio.sync.pairing.invalid": "This is not a Sonolect sync code.",
  "studio.sync.pairing.version": "Update Sonolect to use this code.",
  "studio.sync.pairing.length": "Check the code: it has 56 characters.",
  "studio.sync.pairing.typo": "A character is wrong.",
  "studio.sync.preview": "Sync works in the installed app.",
  "studio.sync.deleteAllHint": "Sync is turned off on this device too.",
  "studio.sync.deleteAllServer":
    "Sync is on. Delete the server copy of your notes too? OK deletes it: your other devices turn sync off and keep their notes. Cancel keeps it for them.",

  // Studio models and providers
  "studio.task.stt": "Speech to text",
  "studio.task.tts": "Text to speech",
  "studio.task.text": "Text editing",
  "studio.models.tabProviders": "Online services",
  "studio.models.where": "Who hears your dictations",
  "studio.models.onlineEdit": "Editing online, on the Transcribe page",
  "studio.models.provider": "Provider",
  "studio.models.providerFor": "{task} provider",
  "studio.models.model": "Model",
  "studio.models.modelFor": "{task} model",
  "studio.models.localHint":
    "Your installed speech model runs on this computer.",
  "studio.models.localTtsHint":
    "Your operating system's built-in voice synthesizer runs offline on this computer.",
  "studio.models.choose": "Choose a compatible model",
  "studio.models.savedSelection": "{model} · saved selection",
  "studio.models.loading": "Loading models…",
  "studio.models.loadCatalog": "Load live catalog",
  "studio.models.catalogHint.stt":
    "Load the live catalog to see models that support speech to text. No audio or text is sent when loading models.",
  "studio.models.catalogHint.tts":
    "Load the live catalog to see models that support text to speech. No audio or text is sent when loading models.",
  "studio.models.catalogHint.text":
    "Load the live catalog to see models that support text editing. No audio or text is sent when loading models.",
  "studio.models.routerTagline": "One key, many speech models",
  "studio.models.zenTagline": "Models for thoughtful text editing",
  "studio.models.keySaved": "Key saved",
  "studio.models.noKey": "No key saved",
  "studio.models.noSpeech": "Dedicated speech not available",
  "studio.models.apiKey": "API key",
  "studio.models.replaceKey": "Paste a new key to replace the saved key",
  "studio.models.pasteKey": "Paste your {provider} key",
  "studio.models.saveKey": "Save key",
  "studio.models.keyNote":
    "Stored in Windows Credential Manager. Never in browser preferences.",
  "studio.models.browse": "Browse models",
  "studio.models.removeKey": "Remove saved key",
  "studio.models.previewNotice":
    "Browser preview. Local speech runs in the Sonolect desktop app. Saving API keys for online models works only in the Windows app for now.",
  "studio.models.localTitle": "Prefer to keep it local?",
  "studio.models.localBody":
    "The speech model runs on your computer. No API key. No account. No audio uploads.",
  "studio.models.manageLocal": "Manage local model",
  "studio.models.controlTitle": "Always in your control",
  "studio.models.controlBody":
    "Adding a key doesn’t change your processing mode. Audio and text only go online when you choose cloud processing.",
  "studio.models.workflowBody": "Each task can use a different model.",
  "studio.models.privateDefault": "Private by default",
  "studio.models.filtered":
    "Models are filtered by the provider’s published capabilities.",
  "studio.models.zenNotice":
    "OpenCode Zen is available for text editing. Its public API does not currently advertise dedicated speech models.",
  "studio.speechModel.hint":
    "This turns what you say into text. On this computer, nothing leaves it. A speech service takes a key of your own.",
  "studio.speechModel.another": "Another model…",
  "studio.speechModel.name": "Name of the model",
  "studio.speechModel.address.hint":
    "Any server that takes recordings the way OpenAI does. Speaches usually is at http://127.0.0.1:8000. With Local only on, just this computer is allowed.",
  "studio.speechModel.serverKey": "API key, if your server asks for one",
  "studio.speechModel.looking": "Looking for your server…",
  "studio.speechModel.running": "Running at {address}.",
  "studio.speechModel.namesNoModels":
    "Running at {address}. It does not list its models: type the name of one.",
  "studio.speechModel.staysHere":
    "This server runs on this computer: what you say does not leave it.",
  "studio.speechModel.sent":
    "Your recordings are sent to {provider}, with the words of your dictionary so that names are spelled right.",
  "studio.speechModel.sentToServer":
    "Your recordings are sent to this server, with the words of your dictionary so that names are spelled right.",
  "studio.speechModel.noTraining":
    "Deepgram is asked not to train its models with them.",
  "studio.speechModel.blocked":
    "Local only is on, so nothing is sent and this service is not used. Your local model does the work.",
  "studio.speechModel.unencrypted":
    "The connection to this server is not encrypted: others in your network could listen to your recordings, and read its key if it has one.",
  "studio.speechModel.takesOver":
    "If it does not answer, your local model takes over and Sonolect tells you.",
  "studio.speechModel.cannotTakeOver":
    "If it does not answer, your local model cannot take over, as it does not hear: {languages}.",
  "studio.speechModel.nobodyTakesOver":
    "There is no local model yet. With one, dictation goes on when this service does not answer.",
  "studio.speechModel.test": "Test",
  "studio.speechModel.test.hint":
    "Sends one second of a computer voice that comes with Sonolect.",
  "studio.speechModel.testing": "Waiting for the answer…",
  "studio.speechModel.works": "It works. The answer took {time}.",
  "studio.speechModel.services": "For speech to text only",
  "studio.speechModel.services.hint":
    "Save a key here, then choose the service under Speech to text.",
  "provider.name.local": "On this computer",
  "provider.name.localTts": "Local system voice",
  "provider.name.server": "Your own server",
  "provider.previewOnly":
    "This window is a browser preview. Local speech runs in the Sonolect desktop app. Saved API keys work only in the Windows app for now.",
  "provider.cloudRequired":
    "Choose cloud processing before sending audio or text online.",
  "provider.cloudCancelled": "Cloud processing was cancelled.",
  "provider.selectStt": "Choose a speech model in Models & voices.",
  "provider.selectTts": "Select an OpenRouter text-to-speech model first.",
  "provider.selectText": "Select a text editing model in Models & voices.",
  "provider.modelsLoaded.one":
    "{count} compatible model loaded from {provider}.",
  "provider.modelsLoaded.other":
    "{count} compatible models loaded from {provider}.",
  "provider.taskModelsLoaded.one":
    "{count} {task} model loaded from {provider}.",
  "provider.taskModelsLoaded.other":
    "{count} {task} models loaded from {provider}.",
  "provider.keySaved":
    "{provider} key saved in Windows Credential Manager. It has not been billed or used for a test request.",
  "provider.keyRemoved": "Saved key removed.",

  // Capture and transcription status
  "voice.localOnly": "Local only: cloud processing is disabled.",
  "voice.localWhisper": "Transcribed on this device.",
  "voice.onlineModel": "Transcribed with your selected online model.",
  "voice.sentForTranscription": "Recording sent to Sonolect for transcription.",
  "voice.cloudPolish": "Cloud STT + Gemini polish.",
  "voice.jobFailed": "Backend audio job failed ({status})",
  "voice.transcribeFailed": "Cloud transcribe failed ({status})",
  "voice.polishFailed": "Cloud polish failed ({status})",
  "voice.uploadFailed": "Backend audio upload failed ({status})",
  "audio.invalidFormat": "Invalid audio format.",
  "audio.tooLong": "Recordings are limited to three minutes.",
  "audio.invalidSamples": "Audio contains invalid samples.",
  "voice.localUnavailableApp":
    "Local transcription unavailable. Check your installed model in Settings. No audio was uploaded.",
  "voice.localUnavailablePreview":
    "The browser preview cannot transcribe speech. Use the Sonolect desktop app. This recording was not saved or sent.",
  "voice.previewCannotTranscribe":
    "The browser preview cannot transcribe speech. Use the Sonolect desktop app to record and transcribe. Nothing was recorded or sent.",
  "voice.notConfigured":
    "Online transcription is not configured. Your recording stayed on this device.",
  "voice.unreachable":
    "Sonolect could not be reached, so your recording stayed on this device.",
  "voice.unreachableBecause":
    "Sonolect could not be reached, so your recording stayed on this device ({reason}).",
  "studio.keys.shift": "Shift",
  "studio.keys.esc": "Esc",
  // Dictation bubble (the floating pill, in its own window)
  "bubble.start": "Start dictation ({hotkey})",
  "bubble.idleTitle":
    "Click or press {hotkey} to dictate. Right-click for the menu.",
  "bubble.dictate": "Dictate",
  "bubble.cancel": "Cancel dictation",
  "bubble.dismiss": "Dismiss",
  "bubble.cancelTitle": "Cancel ({key})",
  "bubble.stop": "Stop and insert",
  "bubble.phase.idle": "Ready",
  "bubble.phase.listening": "Listening",
  "bubble.phase.transcribing": "Transcribing",
  "bubble.phase.inserted": "Inserted",
  "bubble.phase.copied": "Copied",
  "bubble.phase.error": "Couldn't dictate",
  "bubble.queued": "Go on: the next dictation follows this one.",
  "bubble.ask": "Ask your question.",
  "bubble.secret": "Password field: nothing is kept.",
  "bubble.secret.done": "Nothing of it was kept.",
  "bubble.secret.partly": "A part is missing. Nothing was kept.",
  "bubble.secret.translated":
    "Password field: this was translated, so it was not pasted. Say it again there.",
  "bubble.askedNext": "Your question comes right after this dictation.",
  "bubble.copiedDetail": "Copied. Press {key} to paste.",
  "bubble.pasteFailed": "Couldn't paste. Your words are saved in Sonolect.",
  "bubble.error.generic": "Something went wrong.",
  "bubble.error.micUnavailable": "No microphone found.",
  "bubble.error.micPermissionDenied": "Microphone access was denied.",
  "bubble.error.mediaRecorderUnsupported": "Recording is not supported here.",
  "bubble.error.recordingError": "Recording stopped unexpectedly.",
  "bubble.error.sendFailed": "Transcription failed.",
  "studio.privacy.problemRecordings": "Recordings: {reason}",
  "studio.privacy.problemSettings": "Settings: {reason}",
  "studio.privacy.problemSync": "Sync: {reason}",
  "studio.privacy.problemKey": "API key ({provider}): {reason}",
  "notice.noModel": "There is no speech model yet. Download one, then dictate.",
  "notice.noOnlineModel":
    "No online speech model is chosen. Choose one, or dictate on this computer.",
  "notice.otherLanguage":
    "The speech model in use does not hear the language you chose. Choose another model, or another language.",
  "notice.micBlocked":
    "Sonolect may not use the microphone. Allow it in the privacy settings of the system.",
  "notice.micMissing":
    "No microphone was found. Plug one in, or choose another.",
  "notice.micBusy":
    "The microphone does not open. Another app may be using it.",
  "notice.micAsks": "Allow the microphone in the Sonolect window, then speak.",
  "notice.micOther":
    "Your usual microphone is not connected. Recording with “{name}”.",
  "notice.muted": "The microphone gives no sound at all. Is it muted?",
  "notice.silent": "No voice is heard. Speak closer, or check the microphone.",
  "notice.unplugged": "The microphone stopped. What you said before is kept.",
  "notice.slept": "The computer went to sleep, so the dictation ended there.",
  "notice.sleptRecording":
    "The computer went to sleep, so the recording ended there.",
  "notice.endsSoon": "This dictation ends in one minute.",
  "notice.stoppedSilence": "Stopped: nobody had spoken for a while.",
  "notice.stoppedLength": "Stopped: the dictation reached its time limit.",
  "notice.partMissing":
    "One part could not be transcribed. The recording is in the Library: try again there.",
  "notice.tookOver":
    "The speech service did not answer. Your local model took over.",
  "notice.keyRefused":
    "The speech service refused your key. The recording is in the Library.",
  "notice.questionFirst": "Your question comes first. Dictate again after it.",
  "notice.action.checkKey": "Check the key",
  "notice.action.getModel": "Get a model",
  "notice.action.chooseOnlineModel": "Choose a model",
  "notice.action.openMicSettings": "Open the system settings",
  "notice.action.chooseMicrophone": "Choose a microphone",
  "notice.action.goOn": "Keep going",
  "notice.action.openLibrary": "Open the Library",
  "studio.nav.calls": "Calls",
  "studio.call.title": "Record a call",
  "studio.call.subtitle":
    "What you say and what the others say, in one note, with who said what.",
  "studio.call.you": "You",
  "studio.call.others": "Others",
  "studio.call.start": "Start recording",
  "studio.call.starting": "Starting…",
  "studio.call.howTo":
    "Join your call in any app, then start here. The call has to play on this computer, through a headset or loudspeakers. A headset keeps the two sides apart best.",
  "studio.call.fromMicrophone": "Your microphone",
  "studio.call.fromComputer": "The sound of this computer",
  "studio.call.limit": "The recording ends by itself after {time}.",
  "studio.call.stays":
    "The call is recorded and written down on this computer.",
  "studio.call.goesOnline": "Both sides are sent to {name} to be written down.",
  "studio.call.settings": "Settings for calls",
  "studio.call.preview":
    "Calls are recorded in the Sonolect app, not in this preview.",
  "studio.call.onMac":
    "On a Mac, the sound of the computer needs ffmpeg and the free BlackHole driver. Without them, only your side is recorded.",
  "studio.call.onLinux":
    "On Linux, the sound of the computer needs the programs pactl and parec, for PulseAudio or PipeWire. Without them, only your side is recorded.",
  "studio.call.noComputerSound":
    "The sound of this computer cannot be recorded right now. Only your side is recorded.",
  "studio.call.agreeTitle": "Do the others know?",
  "studio.call.agreeBody":
    "In many places, everybody in a call has to agree before it is recorded. Tell the others first. Sonolect says this only once.",
  "studio.call.agreeStart": "They know, start",
  "studio.call.ready": "Ready",
  "studio.call.recording": "Recording",
  "studio.call.stop": "Stop recording",
  "studio.call.discard": "Throw away",
  "studio.call.discardAsk":
    "Throw this call away? Its sound, text and notes are deleted for good.",
  "studio.call.discardNot": "Keep it",
  "studio.call.level": "How loud: {name}",
  "studio.call.muteHint":
    "Muting yourself in the call does not mute this recording.",
  "studio.call.asideHint":
    "What you dictate into another app or ask the assistant meanwhile is not recorded in the call.",
  "studio.call.aside":
    "You are speaking to Sonolect. The call does not record you until you are done.",
  "studio.call.textTitle": "What is said",
  "studio.call.textAfter": "What was said",
  "studio.call.textEmpty":
    "The text appears here a few seconds after somebody speaks.",
  "studio.call.newest": "Go to the newest",
  "studio.call.notes": "My notes",
  "studio.call.notesHint": "Saved with the call as you write.",
  "studio.call.notesPlaceholder": "Decisions, names, what to do next…",
  "studio.call.quiet": "Nobody has spoken for a minute. Is the call over?",
  "studio.call.goesOn": "Keep recording",
  "studio.call.endsSoon.one":
    "The recording ends in one minute, at the limit you set.",
  "studio.call.endsSoon.other":
    "The recording ends in {count} minutes, at the limit you set.",
  "studio.call.tryAgain": "Try again",
  "studio.call.mic.blocked":
    "Sonolect may not use the microphone. Allow it in the system settings, then try again.",
  "studio.call.mic.missing":
    "No microphone is connected. Plug one in, and it is used at once.",
  "studio.call.mic.busy":
    "Another app keeps the microphone to itself. Sonolect keeps trying.",
  "studio.call.mic.gone":
    "The microphone was unplugged. Sonolect looks for another one.",
  "studio.call.mic.muted":
    "The microphone is switched off. Check the switch of your headset, or the system settings.",
  "studio.call.mic.failed":
    "The microphone gives nothing. Sonolect keeps trying.",
  "studio.call.mic.othersGoOn": "The others are recorded.",
  "studio.call.mic.never":
    "Nothing has come from your microphone yet. Is it muted?",
  "studio.call.mic.stopped":
    "Nothing has come from your microphone for a while. If you spoke, check that it is not muted.",
  "studio.call.computer.never":
    "No sound has played on this computer yet. Check that the call plays here, and not on a phone.",
  "studio.call.computer.stopped":
    "Nothing has been heard from the others for a while. If they speak, check where the call plays.",
  "studio.call.computer.problem":
    "The others are not recorded right now. {reason}",
  "studio.call.finishing": "Writing down the last words…",
  "studio.call.doNotWait": "Do not wait",
  "studio.call.doNotWaitHint":
    "The call is kept either way. The library can write down the rest later.",
  "studio.call.saved": "The call is saved",
  "studio.call.full": "The recording reached the limit you set.",
  "studio.call.nobody":
    "Nobody was heard in this call. Its sound is in the library.",
  "studio.call.notWritten":
    "The text of this call is not there yet. Its sound is saved: open the Library and choose “{action}”.",
  "studio.call.again": "New call",
  "studio.call.openLibrary": "Open the Library",
  "studio.call.voicesOffer":
    "Sonolect can tell the voices of the others apart. It needs a model of {size} once, and works on this computer.",
  "studio.call.voicesGet": "Download it",
  "studio.call.voicesDownloading": "Downloading the model… {percent}%",
  "studio.call.voicesListening":
    "Telling the voices of the others apart… {percent}%",
  "studio.call.voicesFound.one":
    "One voice was heard on the side of the others.",
  "studio.call.voicesFound.other":
    "{count} voices were heard on the side of the others.",
  "studio.call.voicesNone":
    "No voice could be told apart on the side of the others.",
  "studio.call.summaryNotes": "Include my notes",
  "studio.call.summaryNotes.effect": "The text model then reads them too.",
  "studio.call.summaryNotes.away":
    "The text model you chose is not on this computer. Your notes are then sent to it with the transcript.",
  "studio.call.voicesInEditor":
    "The voices of the others got names in the note that is open in the editor. Save it there to keep them.",
  "studio.call.event": "From your calendar: {title}, {from} to {to}",
  "studio.call.event.label": "From your calendar",
  "studio.call.event.choice": "{title}, {from} to {to}",
  "studio.call.event.none": "No event",
  "studio.call.event.unused":
    "In your calendar at this time: {title}, {from} to {to}",
  "studio.call.event.use": "Use it",
  "studio.call.event.remove": "Do not use it",
  "studio.call.names": "Who is who?",
  "studio.call.names.invited":
    "The people in your calendar event are suggested. Only you know which voice is whose.",
  "studio.call.recent": "Your last calls",
  "studio.call.untitled": "Call",
  "studio.callSettings.title": "Calls",
  "studio.callSettings.longest": "End a call after",
  "studio.callSettings.longest.effect":
    "A recording that was forgotten then ends by itself. The call is kept.",
  "studio.callSettings.reminder": "Ask to record when a call begins",
  "studio.callSettings.reminder.effect":
    "When another app uses the microphone for a few seconds, the bubble asks. Nothing is recorded before you say so.",
  "studio.words.calls":
    "meeting, conference, Teams, Zoom, Meet, both sides, participants",
  "studio.calendar.title": "Your calendar",
  "studio.calendar.hint":
    "When a call begins, Sonolect looks for its event in your calendar. The call gets its title, and the people who are invited are suggested as names for the voices. Nothing is changed in the calendar.",
  "studio.calendar.kind": "Calendars",
  "studio.calendar.choose": "Choose a calendar file",
  "studio.calendar.file.used":
    "Read when a call begins. A calendar that you exported stays as it was then.",
  "studio.calendar.file.gone": "This file is no longer there. Choose it again.",
  "studio.calendar.address": "Or the private address of your calendar",
  "studio.calendar.address.placeholder": "https://…",
  "studio.calendar.address.use": "Use this address",
  "studio.calendar.address.asking": "Reading it…",
  "studio.calendar.address.used": "Read online when a call begins.",
  "studio.calendar.address.waits":
    "Local only is on, so this address is not read. A calendar file would be.",
  "studio.calendar.address.secret":
    "Whoever has this address can read your calendar. It is kept in the key store of your system.",
  "studio.calendar.remove": "Use it no longer",
  "studio.calendar.where": "Where to find the address",
  "studio.calendar.where.google":
    "Google Calendar: in the settings, choose your calendar, then “Integrate calendar” and “Secret address in iCal format”.",
  "studio.calendar.where.outlook":
    "Outlook on the web: in the settings, choose “Calendar”, “Shared calendars” and “Publish a calendar”, then copy the ICS link. Some companies do not allow this.",
  "studio.calendar.where.apple":
    "Apple, at iCloud.com: open the information about your calendar, turn on “Public Calendar” and copy the address.",
  "studio.words.calendar":
    "ics, iCal, Google Calendar, Outlook, Apple, iCloud, appointments, events, title, names, invited",
  "studio.tray.recordCall": "Record a call",
  "studio.tray.stopCall": "Stop recording the call",
  "studio.tray.inCall": "Sonolect: recording a call",
  "studio.shortcuts.recordCall.what":
    "Starts the recording of a call, and ends it.",
  "studio.shortcuts.nextLanguage": "Next dictation language",
  "studio.shortcuts.notesWindow.what":
    "Opens your notes in a small window, or closes it again.",
  "studio.shortcuts.nextLanguage.what":
    "Goes through your languages and shows the new one. It counts from the next dictation on.",
  "bubble.phase.language": "Dictation language",
  "bubble.language.now": "Dictation language: {language}",
  "bubble.language.next": "From the next dictation on: {language}",
  "bubble.language.none": "Choose your languages in the settings first.",
  "bubble.phase.call": "Call",
  "bubble.phase.callEnding": "Writing down the call",
  "bubble.phase.callNoticed": "Record this call?",
  "bubble.phase.message": "Sonolect",
  "bubble.message.staysInTray":
    "Sonolect keeps running by the clock. To quit it, right-click its icon there.",
  "bubble.message.shortcutTaken":
    "Another app uses {keys}, so it does nothing in Sonolect.",
  "bubble.message.changeShortcut": "Change shortcut",
  "bubble.message.pageLoaded":
    "Sonolect stopped responding and started again. It works now.",
  "bubble.message.pageLoadedRecording":
    "Sonolect stopped responding and started again. Your recording is in the library.",
  "bubble.message.pageLoadedCall":
    "Sonolect started again, and your call is no longer being recorded. What came before is in the library.",
  "bubble.message.pageLoadedFiles":
    "Sonolect started again before all your files were transcribed. Add the unfinished ones again.",
  "bubble.message.quietVoice":
    "Nothing was understood: that was very soft. Quiet voice hears a whisper too.",
  "bubble.message.useQuietVoice": "Turn it on",
  "bubble.callNoticed": "{app} uses the microphone.",
  "bubble.callRecord": "Record it",
  "bubble.callSideSilent": "{name}: nothing is heard",
  "studio.library.filterCalls": "Calls",
  "studio.library.kindCall": "Call",
  "studio.library.addNotes": "Add notes",
  "studio.library.editNotes": "Edit the notes",
  "studio.library.saveNotes": "Save the notes",
  "native.callFull": "The call reached its longest length.",
  "native.callOneAtATime": "A call is already being recorded.",
  "studio.capture.title": "Start and end of a dictation",
  "studio.capture.never": "Never",
  "studio.capture.seconds": "{count} seconds",
  "studio.capture.oneMinute": "1 minute",
  "studio.capture.minutes": "{count} minutes",
  "studio.capture.ready": "Keep the microphone ready after a dictation",
  "studio.capture.ready.off": "No, close it at once",
  "studio.capture.ready.effect":
    "The next dictation then starts at once, without losing the first word. The system shows the microphone as in use. Until you dictate, only the last quarter of a second stays in memory, and nothing is saved.",
  "studio.capture.tail": "Wait for your last syllable",
  "studio.capture.tail.off": "No, stop at once",
  "studio.capture.tail.upTo": "Up to {seconds} seconds",
  "studio.capture.tail.effect":
    "For when you let the key go while still speaking. If you are already silent, nothing waits.",
  "studio.capture.silence": "Stop when nobody speaks for",
  "studio.capture.silence.effect":
    "For a dictation you forgot. What you said is still pasted.",
  "studio.capture.longest": "Longest dictation",
  "studio.capture.longest.effect":
    "You are told one minute before. Recordings made in the Studio have no such limit.",
  "studio.capture.quiet": "I whisper or speak very softly",
  "studio.capture.quiet.effect":
    "Quiet words are made louder and no longer taken for noise. In a loud room, leave this off.",
  "studio.voiceStart.title": "Start by speaking",
  "studio.voiceStart.on": "Start when I say some words",
  "studio.voiceStart.on.effect":
    "Without a key. Sonolect keeps your microphone open, and your speech model looks at the first words after each silence. What it hears is not kept and never leaves this computer. Windows shows its microphone sign all the time.",
  "studio.voiceStart.words": "The words",
  "studio.voiceStart.words.effect":
    "At least six letters, and nothing that you say anyway. “Hey” and a name works well.",
  "studio.voiceStart.opens": "What they start",
  "studio.voiceStart.opens.effect":
    "A dictation goes where your cursor is, as with the shortcut.",
  "studio.voiceStart.opens.dictation": "A dictation",
  "studio.voiceStart.opens.question": "A question to the assistant",
  "studio.voiceStart.opens.question.effect":
    "For a question, Sonolect also reads what is selected in the app in front, as with the shortcut.",
  "studio.voiceStart.pause": "End after a pause of",
  "studio.voiceStart.pause.effect":
    "The shortcut ends it too, and Esc throws it away.",
  "studio.voiceStart.state.opens": "Opening the microphone…",
  "studio.voiceStart.state.listening": "Listening for “{words}”.",
  "studio.voiceStart.state.inCall": "Not while a call is recorded.",
  "studio.voiceStart.state.noModel":
    "This needs a speech model on this computer.",
  "studio.voiceStart.state.bluetooth":
    "Not with a Bluetooth microphone: everything you listen to would sound like a phone call. Choose another microphone.",
  "studio.voiceStart.state.noMicrophone":
    "No microphone gives a sound. Sonolect tries again by itself, at least once a minute.",
  "studio.voiceStart.slow":
    "This computer needs more than two seconds for the words. A smaller speech model is faster.",
  "studio.voiceStart.problem":
    "The speech model could not look at what was said: {problem}",
  "studio.voiceStart.try": "Try the words",
  "studio.voiceStart.try.stop": "Stop trying",
  "studio.voiceStart.try.say":
    "Say “{words}” now. Nothing is started while you try.",
  "studio.voiceStart.heard.starts": "Heard: “{text}” That starts it.",
  "studio.voiceStart.heard.nothing": "Heard: “{text}” That starts nothing.",
  "studio.voiceStart.accept": "Accept this too",
  "studio.voiceStart.learned": "Also accepted:",
  "studio.voiceStart.learned.remove": "Remove “{text}”",
  "studio.capture.languages": "The languages I speak",
  "studio.capture.languages.effect":
    "When the language is on Auto, Sonolect only chooses among these. The menu of the tray icon shows only these.",
  "studio.capture.languages.noHints":
    "The speech model in use finds the language out by itself. This list decides what the menu of the tray icon shows and which speech models suit you. When the language is on Auto, no dictation starts with a model that hears none of these.",
  "studio.capture.languages.any": "None chosen: any language is recognized.",
  "studio.capture.languages.single":
    "With a single language, dictation is faster: there is nothing to find out.",
  "studio.capture.languages.several":
    "You can change from one to another while you dictate: Sonolect hears it after a short pause.",
  "studio.capture.languages.fixed":
    "The dictation language is set to {language}: everything you say is written in it.",
  "studio.capture.languages.fixed.change":
    "To change from one to another while you dictate, let Sonolect detect the language.",
  "studio.capture.languages.detect": "Detect the language",
  "studio.capture.languages.full": "{count} languages at most.",
  "studio.capture.keep": "What stays of a dictation",
  "studio.capture.memory": "Memory",
  "studio.capture.keep.effect":
    "For dictations into other apps. Recordings made in the Studio are always kept.",
  "studio.capture.keep.all": "Text and audio",
  "studio.capture.keep.all.effect":
    "You can listen again and transcribe again in the Library.",
  "studio.capture.keep.text": "Text only",
  "studio.capture.keep.text.effect":
    "The audio is deleted once it is transcribed. After a failure it stays for a day, so you can try again.",
  "studio.capture.keep.nothing": "Nothing",
  "studio.capture.keep.nothing.effect":
    "The text is pasted and leaves no trace in Sonolect, not even in the numbers of Insights. After a failure the audio stays for an hour, so you can try again.",
  "studio.capture.free": "Free the speech model’s memory after",
  "studio.capture.free.effect":
    "Time without a dictation. The next one loads the model again while you speak, so its text comes a little later.",
  "studio.capture.free.now": "Free it now",
  "studio.capture.free.done":
    "The memory is free. The next dictation loads the model again.",
  "studio.mic.order": "If this microphone is not connected",
  "studio.mic.order.effect":
    "The first microphone of this list that is connected records.",
  "studio.mic.away": "Not connected",
  "studio.mic.moveUp": "Move {name} up",
  "studio.mic.moveDown": "Move {name} down",
  "studio.mic.forget": "Remove {name} from the list",
  "studio.mic.add": "Add a microphone",
  "studio.mic.add.choose": "Choose…",
  "studio.mic.virtual": "Virtual devices",
  "studio.mic.bluetoothHint":
    "With a Bluetooth headset, recording lowers the sound quality of what you hear. The microphone of the computer avoids that.",
  "native.modelInUse":
    "The speech model is in use. Try again after this recording.",
  "native.micSettingsNotOpened":
    "The microphone settings of the system could not be opened.",
  "native.downloadRunning": "A model download is already running.",
  "native.cannotLoadModel": "Cannot load speech model: {reason}",
  "native.cannotSaveRecording": "Cannot save recording: {reason}",
  "native.chooseFormat": "Choose MP3, WAV, or PCM output.",
  "native.localTtsLinux": "Local system speech on Linux requires espeak-ng.",
  "native.localTtsRate": "Choose a speaking rate between 0.5x and 2x.",
  "native.localTtsEmpty": "Local speech produced empty audio.",
  "native.localTtsVoicesRead": "Could not read installed system voices.",
  "native.localTtsUnavailable":
    "Local system speech is unavailable on this platform.",
  "native.chooseModel": "Choose a valid model from the catalog.",
  "native.keyDeleteFailed": "Could not delete the saved key.",
  "native.deleteFailed": "Could not delete {name}: {reason}",
  "native.providerInit": "Could not initialize the provider connection.",
  "native.modelsLoadFailed":
    "Could not load models. Check your internet connection.",
  "native.credentialRead": "Could not read OS credential storage.",
  "native.credentialSave": "Could not save the key to OS credential storage.",
  "native.credentialUnavailable": "OS credential storage is unavailable.",
  "native.invalidKey": "Enter a valid API key without spaces or line breaks.",
  "native.ttsLength": "Enter between 1 and 12,000 characters to synthesize.",
  "native.ttsLengthVoice":
    "Enter between 1 and 12,000 characters and a valid voice.",
  "native.installModel": "Install the local speech model in Settings first.",
  "native.invalidPcm": "Invalid 16-bit mono PCM audio or sample rate.",
  "native.invalidWav": "Invalid WAV audio: {reason}",
  "native.invalidCatalog": "Invalid model catalog JSON.",
  "native.invalidModelPath": "Invalid model path",
  "native.invalidRecordingId": "Invalid recording ID.",
  "native.invalidRecordingSize": "Invalid recording size.",
  "native.invalidTextResponse": "Invalid text response.",
  "native.invalidTranscription": "Invalid transcription response.",
  "native.localPcm": "Local speech requires mono 16 kHz PCM audio.",
  "native.checksum": "Model checksum failed. Please retry the download.",
  "native.diskNeeds":
    "This download needs {size} MB more free space on the disk.",
  "native.downloadStopped": "The download was stopped.",
  "native.recordingFirst": "Finish your recording first.",
  "native.modelNotDeleted": "The model could not be deleted.",
  "native.notWhisper":
    "This file is not a model of Whisper or Parakeet for whisper.cpp (.bin).",
  "native.modelIncomplete": "This file is damaged or not complete.",
  "native.modelDamaged":
    "This speech model is damaged. Delete it and download it again.",
  "native.otherLanguage":
    "This speech model does not hear the chosen language. Choose another model in Settings.",
  "native.discoveryInterrupted": "Model discovery was interrupted.",
  "native.downloadFailed": "Model download failed: {reason}",
  "native.modelTooLarge": "Model exceeded its expected size.",
  "native.noAudio": "No audio was recorded.",
  "native.transcriptionInterrupted": "Online transcription was interrupted.",
  "native.zenNoSpeech":
    "OpenCode Zen does not advertise a dedicated speech API. Use OpenRouter for online speech, or local Whisper for transcription.",
  "native.processingInterrupted":
    "Processing was interrupted. Retry this recording.",
  "native.tooLong": "Recording exceeds the three-minute limit.",
  "native.speechServerAddress":
    "Enter the address of your speech server in Models & voices first.",
  "native.speechServerElsewhere":
    "Local only is on. This speech server runs on another computer, so nothing was sent.",
  "native.speechModelMissing":
    "Choose a speech model in Models & voices first.",
  "native.saveKeyFirst":
    "Save this provider's API key in Models & voices first.",
  "native.speechInterrupted": "Speech generation was interrupted.",
  "native.noEditableText": "The model returned no editable text.",
  "native.connectionFailed": "The provider connection failed or timed out.",
  "native.responseTooLarge": "The provider response exceeded the size limit.",
  "native.responseInterrupted": "The provider response was interrupted.",
  "native.providerCatalog": "The provider returned an invalid model catalog.",
  "native.unexpectedAudio":
    "The provider returned an unexpected audio format. Check the model's format settings.",
  "native.emptyAudio": "The provider returned empty audio.",
  "native.noTranscriptField": "The provider returned no transcript field.",
  "native.notWhisperModel":
    "The selected file is not a speech model that Sonolect knows.",
  "native.unknownProvider": "Unknown model provider.",
  "native.unsupportedRate": "Unsupported PCM sample rate.",
  "native.engineUnavailable": "Speech engine unavailable",
  "native.engineNotRunning": "The speech engine is not running.",
  "native.engineStopped": "The speech engine stopped: {reason}.",
  "native.modelPathRequired": "Provide the path of a speech model",
  "native.keyRejected":
    "The provider rejected this API key or model permission.",
  "native.needsCredits": "The provider account needs credits.",
  "native.rateLimited":
    "The provider is rate-limiting requests. Try again later.",
  "native.modelUnavailable":
    "The model or voice is unavailable, or does not support these options. Refresh the catalog and check the selection.",
  "native.requestFailed":
    "The provider request failed. Check the connection and try again.",
  "studio.segments.viewLabel": "Editor view",
  "studio.segments.viewText": "Text",
  "studio.segments.viewSegments": "Segments",
  "studio.segments.listLabel": "Transcript segments",
  "studio.segments.empty": "Record or type something to see it as segments.",
  "studio.segments.hint": "Tick segments to merge, split or label them.",
  "studio.segments.hintPlay":
    "Tick segments to merge, split or label them. Click a time to listen from there.",
  "studio.segments.merge": "Merge",
  "studio.segments.split": "Split",
  "studio.segments.splitTitle":
    "Splits where the cursor is, or in the middle. Ctrl + Enter also splits while you type.",
  "studio.segments.selected.one": "{count} segment selected",
  "studio.segments.selected.other": "{count} segments selected",
  "studio.segments.clearSelection": "Clear selection",
  "studio.segments.speakerForSelection": "Speaker for the selection",
  "studio.segments.applySpeaker": "Apply",
  "studio.segments.speakerPlaceholder": "Speaker",
  "studio.segments.select": "Select segment {number}",
  "studio.segments.speakerOf": "Speaker of segment {number}",
  "studio.segments.textOf": "Text of segment {number}",
  "studio.segments.moveUp": "Move segment {number} up",
  "studio.segments.moveDown": "Move segment {number} down",
  "studio.segments.playFrom": "Play from {time}",
  "studio.segments.pauseAt": "Pause at {time}",
  "studio.segments.approx": "Estimated time",
  "studio.segments.saveToLibrary": "Save to library",
  "studio.segments.saved": "Saved to your library.",
  "studio.segments.savedAsText":
    "Saved to your library as a text of its own. The recordings stay as they are.",
  "studio.segments.savedRefined":
    "Saved to your library. The cleaned-up text is kept there under “Before”.",
  "studio.segments.learned.one": "{words} is in your dictionary now.",
  "studio.segments.learned.other": "In your dictionary now: {words}.",
  "studio.segments.remember": "Put {words} in your dictionary?",
  "studio.segments.savedWithCopy":
    "Saved. This recording had changed on another device meanwhile: that version is kept as a conflict copy in your library.",
  "studio.library.listen": "Listen",
  "studio.library.pause": "Pause",
  "studio.library.synced": "Synced",
  "studio.library.noAudio": "The recording stays on the device that made it.",
  "studio.library.conflictOf": "Conflict copy of the note from {date}",
  "studio.library.conflictCopy": "Conflict copy",
  "studio.library.saveAudio": "Save audio",
  "native.audioGone":
    "The audio of this recording is no longer on this device.",
  "native.recordingGone": "This recording is no longer in your library.",
  "native.editTooLarge": "The edited transcript is too large to save.",
  "native.segmentOrder": "A segment ends before it starts.",
  "native.speakerTooLong": "Speaker names can have up to 80 characters.",
  "capture.recorderBehind":
    "The recorder is not keeping up with the microphone. The recording was stopped and saved.",
  "native.fourHourLimit": "The recording reached the four-hour limit.",
  "native.notInProgress": "This recording is no longer in progress.",
  "native.cannotReadRecording": "Cannot read recording: {reason}",
  "studio.transcribe.progress": "Transcribing… {done} of {total}",
  "studio.mic.title": "Microphone",
  "studio.mic.meta": "Which input records your voice",
  "studio.mic.choose": "Record with",
  "studio.mic.systemDefault": "System default",
  "studio.mic.numbered": "Microphone {position}",
  "studio.mic.notConnected": "Chosen microphone (not connected)",
  "studio.mic.notConnectedHint":
    "The microphone you chose is not connected. Until it is back, recordings use the system default.",
  "studio.mic.namesHint":
    "Microphone names appear once access is allowed. Run a test to allow it.",
  "studio.mic.test": "Test microphone",
  "studio.mic.stopTest": "Stop test",
  "studio.mic.testHint":
    "Speak normally: the bar should move with your voice. Nothing is recorded.",
  "studio.mic.level": "Microphone level",
  "studio.mic.fellBack":
    "The chosen microphone is not connected, so the system default is used.",
  "toast.micFellBack":
    "Chosen microphone not found. Recording with the system default.",
  "studio.storage.format": "Save recordings as",
  "studio.storage.wav": "Speech quality (WAV, 16 kHz mono)",
  "studio.storage.opus": "Speech quality, compressed (Opus, 10× smaller)",
  "studio.storage.hq":
    "High quality (Opus, 48 kHz, stereo when the source has it)",
  "studio.storage.compressNow": "Compress saved recordings",
  "studio.storage.compressing": "Compressing…",
  "studio.storage.compressed.one":
    "{count} recording compressed, {size} freed.",
  "studio.storage.compressed.other":
    "{count} recordings compressed, {size} freed.",
  "studio.storage.nothingToCompress":
    "Every saved recording is already compressed.",
  "studio.storage.failed.one":
    "{count} recording could not be compressed and stays as it is.",
  "studio.storage.failed.other":
    "{count} recordings could not be compressed and stay as they are.",
  "studio.storage.savedOpus":
    "New recordings are compressed once they are transcribed. You can still play them and transcribe them again.",
  "studio.storage.savedWav":
    "New recordings are kept as WAV, in speech quality. Recordings already compressed stay compressed.",
  "studio.storage.savedHq":
    "New recordings are kept at 48 kHz, in stereo when the source has it. Imported files and older recordings are compressed in speech quality.",
  "studio.transcribe.liveLabel": "Heard so far",
  "capture.keptForRetry":
    "{error} The recording is in your Library, where you can transcribe it again.",
  "native.invalidCompressed": "Invalid compressed audio.",
  "native.cannotCompress": "Cannot write compressed audio: {reason}",
  "native.opusError": "Opus error: {reason}",
  "studio.source.label": "Record from",
  "studio.source.microphone": "The microphone",
  "studio.source.system": "This computer's sound",
  "studio.source.systemHint":
    "The record button records what is playing on this computer, such as a meeting or a video. So does a dictation shortcut pressed while Sonolect is in front. Dictation into other apps and the bubble always use the microphone.",
  "studio.dock.recordingSystem": "Recording computer sound…",
  "native.noPlaybackDevice": "There is no playback device to record.",
  "native.playbackFormat": "Cannot read the playback format: {reason}",
  "native.playbackNoFormat": "The playback device reports no audio format.",
  "native.playbackUnsupported": "Unsupported playback format: {format}.",
  "native.systemAudioCannotStart":
    "Cannot start recording system audio: {reason}",
  "native.systemAudioCannotRecord": "Cannot record system audio: {reason}",
  "native.systemAudioStoppedReason": "System audio stopped: {reason}",
  "native.systemAudioStopped": "System audio stopped.",
  "native.systemAudioStoppedUnexpectedly": "System audio stopped unexpectedly.",
  "native.systemAudioDidNotStart": "System audio did not start.",
  "native.systemAudioUnavailable":
    "System audio capture is not available on this platform.",
  "native.systemRecorderCannotStart":
    "Cannot start the system audio recorder: {reason}",
  "native.systemRecorderCannotRead": "Cannot read the system audio recorder.",
  "native.noMonitorSource": "No PulseAudio monitor source found.",
  "native.pactlFailed": "pactl failed: {reason}",
  "native.systemAudioBusy": "System audio is unavailable.",
  "native.ffmpegNeeded": "ffmpeg is needed to record system audio.",
  "native.invalidPcmFormat": "Invalid audio rate or channel count.",
  "native.invalidPcmFrames": "Invalid 16-bit PCM audio or frame size.",
  "native.pcmFormatChanged": "The audio format changed during the recording.",
  "native.invalidQuality": "Invalid recording quality.",
  "native.cannotConvert": "Cannot convert the audio: {reason}",
  "native.syncNotAvailable":
    "Sync is not available in this version of Sonolect.",
  "native.syncKeychainLinux":
    "Sync is unavailable on this system: it keeps its key in a keychain (Secret Service, such as GNOME Keyring or KWallet), and none is running.",
  "native.syncKeychainUnavailable":
    "Sync is unavailable on this system: the keychain could not be opened.",
  "native.syncKeychainFailed":
    "The sync key could not be read or saved in the keychain.",
  "native.syncInvalidKey": "This is not a valid sync key.",
  "native.syncKeyExists":
    "Sync is already on with another key. Turn it off first.",
  "native.syncStateFailed": "The sync state could not be saved.",
  "native.syncInterrupted": "Sync was interrupted.",
  "native.syncInvalidNote": "Invalid synced note.",
  // Speaker detection
  "studio.speakers.detect": "Detect speakers",
  "studio.speakers.oneRecording":
    "Speakers can only be detected in a text from one recording.",
  "studio.speakers.count": "Speakers",
  "studio.speakers.auto": "Auto",
  "studio.speakers.label": "Speaker {number}",
  "studio.speakers.consent":
    "Download the {size} speaker model? Your audio stays on this device.",
  "studio.speakers.download": "Download",
  "studio.speakers.notNow": "Not now",
  "studio.speakers.downloading": "Downloading the speaker model… {progress}%",
  "studio.speakers.keepOrReplace":
    "Some segments already have names. Keep them or replace them?",
  "studio.speakers.keep": "Keep names",
  "studio.speakers.replace": "Replace names",
  "studio.speakers.cancel": "Cancel",
  "studio.speakers.detecting": "Detecting speakers… {progress}%",
  "studio.speakers.found.one": "{count} speaker found.",
  "studio.speakers.found.other": "{count} speakers found.",
  "studio.speakers.noSpeech": "No speech was found in this recording.",
  "studio.speakers.stale":
    "Another transcript was opened, so no names were changed.",
  "studio.speakers.legend": "Speakers in this transcript",
  "studio.speakers.rename": "Rename {name} everywhere",
  "studio.speakers.segments.one": "{count} segment",
  "studio.speakers.segments.other": "{count} segments",
  "studio.settings.speakerModelTitle": "Speaker model",
  "studio.settings.speakerModelMeta": "Speaker detection · CPU",
  "studio.settings.speakerModelReady": "The speaker model is on this computer.",
  "studio.settings.speakerModelMissing":
    "Download it once to detect who speaks in a recording. Your audio stays on this device.",
  "studio.settings.speakerModelInstall": "Download speaker model",
  "studio.settings.speakerModelReinstall": "Reinstall speaker model",
  "studio.settings.speakerModelDownloaded":
    "Speaker model downloaded and checksum verified.",
  "native.speakersCancelled": "Speaker detection was cancelled.",
  "native.speakersBusy": "Speaker detection is already running.",
  "native.speakerCount": "Choose between 2 and 8 speakers.",
  "native.speakerModelMissing": "Download the speaker model first.",
  "native.speakerModelDamaged":
    "The speaker model was damaged and has been removed. Download it again.",
  "native.speakersStillRecording":
    "Finish the recording before detecting speakers.",
  "native.speakerModelUnreadable": "Cannot read the speaker model: {reason}",
  "native.speakerModelLoad": "Cannot load the speaker model: {reason}",
  "native.speakerModelFailed": "The speaker model failed: {reason}",
  "studio.transcribe.new": "New",
  "studio.transcribe.newHint":
    "Start an empty transcript. Undo brings this one back.",
  "studio.dictationSettings.title": "Around the cursor",
  "studio.dictationSettings.learning": "Learning from you",
  "studio.dictationSettings.spaceAfter": "Add a space after each dictation",
  "studio.dictationSettings.spaceAfter.effect":
    "So that the next one does not touch it. Not after a snippet said alone, such as an email address.",
  "toast.notSaved":
    "This change could not be saved: the space for settings is full. Clear some text from the Studio, then try again.",
  "studio.common.cancel": "Cancel",
  "studio.vocab.import": "Import",
  "studio.vocab.export": "Export",
  "studio.vocab.select": "Select",
  "studio.vocab.selectAll.one": "Select {count} entry",
  "studio.vocab.selectAll.other": "Select all {count}",
  "studio.vocab.deleteSelected.one": "Delete {count}",
  "studio.vocab.deleteSelected.other": "Delete {count}",
  "studio.vocab.star": "Put {name} first",
  "studio.vocab.star.effect":
    "The speech engine is told of starred words first.",
  "studio.vocab.star.order": "Starred words are at the top of the list.",
  "studio.vocab.learned": "Learned from a correction",
  "studio.vocab.onlyLearned": "Learned: {count}",
  "studio.vocab.more": "Show more ({count} left)",
  "studio.vocab.deleted.one": "{count} entry deleted.",
  "studio.vocab.deleted.other": "{count} entries deleted.",
  "studio.vocab.imported.one": "{count} entry imported.",
  "studio.vocab.imported.other": "{count} entries imported.",
  "studio.vocab.file.tooLarge":
    "This file is larger than 10 MB. Split it into smaller ones.",
  "studio.vocab.file.nothing":
    "No entries found in {name}. Use one word a line, or two columns: what is said, then what to write.",
  "studio.vocab.file.unreadable": "{name} could not be read.",
  "studio.vocab.file.new.one": "{count} new",
  "studio.vocab.file.new.other": "{count} new",
  "studio.vocab.file.changed.one": "{count} changed",
  "studio.vocab.file.changed.other": "{count} changed",
  "studio.vocab.file.same.one": "{count} already there",
  "studio.vocab.file.same.other": "{count} already there",
  "studio.vocab.file.skipped.one": "{count} line not understood",
  "studio.vocab.file.skipped.other": "{count} lines not understood",
  "studio.vocab.file.left.one": "{count} left out, the list is full",
  "studio.vocab.file.left.other": "{count} left out, the list is full",
  "studio.vocab.file.take.one": "Add {count} entry",
  "studio.vocab.file.take.other": "Add {count} entries",
  "studio.vocab.file.state.new": "New",
  "studio.vocab.file.state.changed": "Changes yours",
  "studio.vocab.file.state.same": "Already there",
  "studio.vocab.file.state.left": "List is full",
  "studio.vocab.file.tickAll.one": "Take {count}",
  "studio.vocab.file.tickAll.other": "Take all {count}",
  "studio.vocab.file.search": "Search this file",
  "studio.vocab.file.empty": "Nothing found in these columns.",
  "studio.vocab.file.plain": "Turn web formatting into plain text",
  "studio.vocab.file.columnNamed": "Column {number}: {text}",
  "studio.vocab.file.columnOf": "Column {number}, starts with “{text}”",
  "studio.vocab.file.noColumn": "Not in this file",
  "studio.vocab.file.heading": "The first line names the columns",
  "studio.snippets.variables": "Fills itself in:",
  "studio.snippets.preview": "Pasted now, it reads: {text}",
  "studio.snippets.unknown":
    "Pasted as written, since it stands for nothing: {names}",
  "studio.snippets.variable.date": "Date",
  "studio.snippets.variable.dateLong": "Long date",
  "studio.snippets.variable.dateIso": "2026-12-31",
  "studio.snippets.variable.time": "Time",
  "studio.snippets.variable.weekday": "Day of the week",
  "studio.snippets.variable.name": "My name",
  "studio.snippets.variable.firstName": "My first name",
  "studio.snippets.variable.email": "My email",
  "studio.snippets.variable.clipboard": "What I copied last",
  "studio.snippets.variable.cursor": "Cursor goes here",
  "studio.snippets.clipboardHint":
    "What you copied is read only when you say the snippet, and never when a password manager put it there. It is pasted, but not kept: your library shows only where it stood.",
  "studio.snippets.cursorHint":
    "The cursor goes to its place in most apps. In a terminal it stays at the end.",
  "studio.snippets.warnClipboard.one":
    "The snippet “{name}” pastes whatever you copied last. Read it before you add it: it could put something private in a message.",
  "studio.snippets.warnClipboard.other":
    "{count} snippets paste whatever you copied last. Read them before you add them: they could put something private in a message.",
  "studio.snippets.you": "About you",
  "studio.snippets.you.hint":
    "For snippets that hold your name or email. Kept on this device.",
  "studio.snippets.you.name": "Your name",
  "studio.snippets.you.email": "Your email",
  "studio.rules.title": "Writing style",
  "studio.rules.hint":
    "How your words are written down. This happens on your computer, before any AI clean-up.",
  "studio.rules.written": "Written",
  "studio.rules.written.effect": "Capitals, full stops, no “um”.",
  "studio.rules.chat": "Chat",
  "studio.rules.chat.effect": "No full stop after a single sentence.",
  "studio.rules.small": "Small letters",
  "studio.rules.small.effect": "Relaxed: no capitals, no last full stop.",
  "studio.rules.asSaid": "As I said it",
  "studio.rules.asSaid.effect": "Every word stays, “um” too.",
  "studio.rules.example":
    "Um, the the report is ready. Comma, call me at twenty five past ten.",
  "studio.rules.said": "What you say",
  "studio.rules.result": "What is written",
  "studio.rules.more": "Set each rule yourself",
  "studio.rules.capitals": "Start sentences with a capital",
  "studio.rules.capitals.effect":
    "Names in your dictionary always keep theirs.",
  "studio.rules.fillers": "Leave out “um” and words said twice",
  "studio.rules.fillers.effect":
    "“The the report” becomes “the report”. “Very very” stays.",
  "studio.rules.punctuation": "Write punctuation said by name",
  "studio.rules.punctuation.effect":
    "Pause, say “question mark” or “comma”, and go on. “Open quote … close quote” works without a pause.",
  "studio.rules.lists": "Write lists",
  "studio.rules.lists.effect":
    "Say “number one …, number two …”, or “bullet point” before each item.",
  "studio.rules.digits": "Write numbers as digits",
  "studio.rules.digits.effect":
    "From 10 up, in English and French: “twenty-five percent” becomes “25%”.",
  "studio.rules.finalStop": "Full stop at the end",
  "studio.rules.finalStop.always": "Always",
  "studio.rules.finalStop.several": "Only after several sentences",
  "studio.rules.finalStop.never": "Never",
  "studio.rules.moreFillers": "Also leave out",
  "studio.rules.moreFillers.placeholder": "basically, you know",
  "studio.keys.space": "Space",
  "studio.keys.enter": "Enter",
  "studio.keys.backspace": "Backspace",
  "studio.keys.delete": "Delete",
  "studio.keys.insert": "Insert",
  "studio.keys.home": "Home",
  "studio.keys.end": "End",
  "studio.keys.pageUp": "Page Up",
  "studio.keys.pageDown": "Page Down",
  "studio.keys.up": "Up arrow",
  "studio.keys.down": "Down arrow",
  "studio.keys.left": "Left arrow",
  "studio.keys.right": "Right arrow",
  "studio.keys.leftCtrl": "Left Ctrl",
  "studio.keys.rightCtrl": "Right Ctrl",
  "studio.keys.leftAlt": "Left Alt",
  "studio.keys.rightAlt": "Right Alt (AltGr)",
  "studio.keys.capsLock": "Caps Lock",
  "studio.keys.middleMouse": "Middle mouse button",
  "studio.keys.mouse": "Mouse button {button}",
  "studio.keys.numpad": "Number pad {digit}",
  "studio.keys.ctrl": "Ctrl",
  "studio.shortcuts.holdOrTap": "Hold to talk, or tap to keep listening",
  "studio.shortcuts.works": "Works",
  "studio.shortcuts.taken": "Taken by another app",
  "studio.shortcuts.impossible": "Not possible here",
  "studio.shortcuts.cancelWhen":
    "Taken from other apps only while you dictate.",
  "studio.shortcuts.navWhen": "Works while Sonolect is in front.",
  "studio.shortcuts.changeKeys": "Change {keys} ({action})",
  "studio.shortcuts.remove": "Remove",
  "studio.shortcuts.removeKeys": "Remove {keys} ({action})",
  "studio.shortcuts.add": "Add another",
  "studio.shortcuts.addTo": "Add another shortcut ({action})",
  "studio.shortcuts.pressHint":
    "Press a combination or a function key. Esc goes back.",
  "studio.shortcuts.pressHintAlone":
    "Press a combination, a single key such as Right Ctrl, or a side button of the mouse. Esc goes back.",
  "studio.shortcuts.trying": "Checking {keys}…",
  "studio.shortcuts.keptTaken":
    "Another app already uses {keys}. Your shortcut has not changed.",
  "studio.shortcuts.keptImpossible":
    "{keys} cannot be used on this computer. Your shortcut has not changed.",
  "studio.shortcuts.useInstead": "Use {keys} instead",
  "studio.shortcuts.use": "Use {keys}",
  "studio.shortcuts.useFor": "Use {keys} ({action})",
  "studio.shortcuts.pasteLast.what":
    "Again, in the app in front. After a restart too.",
  "studio.shortcuts.copyLast.what": "To paste it yourself, where you want.",
  "studio.shortcuts.retryFailed.what":
    "Transcribes the last one that failed, and pastes it into the app in front.",
  "studio.shortcuts.undoCancel.what":
    "For a few seconds after you cancelled it. It is pasted as usual.",
  "studio.shortcuts.assistant.what":
    "Say a question or a small task. The answer appears in a small window.",
  "studio.shortcuts.refuseKey":
    "This key cannot be a shortcut here. Try another one.",
  "studio.shortcuts.refuseReserved":
    "Windows keeps this combination for itself. Try another one.",
  "studio.shortcuts.warnApps":
    "Other apps use this combination too. They no longer get it while Sonolect is open.",
  "studio.shortcuts.warnMouse":
    "This button no longer does its usual work, such as going back a page, while Sonolect is open.",
  "studio.shortcuts.warnAlone":
    "You also need this key for other shortcuts. When another key follows within a second, nothing is dictated.",
  "studio.shortcuts.warnLanguage":
    "Windows may also change the keyboard language with these keys.",
  "studio.shortcuts.warnAltGr":
    "On many keyboards these keys type a character, such as @ or €. They no longer do while Sonolect is open.",
  "studio.shortcuts.tap": "When you only tap the hold key",
  "studio.shortcuts.tap.tap": "Keep listening until the next press",
  "studio.shortcuts.tap.doubleTap": "Keep listening after two taps",
  "studio.shortcuts.tap.off": "Do nothing more",
  "studio.shortcuts.holdTime": "Tap or hold",
  "studio.shortcuts.holdTime.from":
    "A press of {seconds} s or more counts as holding",
  "studio.shortcuts.holdTime.effect":
    "Longer if your taps end the dictation, shorter if short words keep it going.",
  "studio.shortcuts.holdTime.try": "Try it: press here, or use your keys",
  "studio.shortcuts.holdTime.tap": "{seconds} s: a tap.",
  "studio.shortcuts.holdTime.hold":
    "{seconds} s: held. Letting go ends the dictation.",
  "studio.shortcuts.seeAll": "See all shortcuts",
  "studio.shortcuts.sheetTitle": "Keyboard shortcuts",
  "studio.shortcuts.sheetClose": "Close",
  "studio.shortcuts.sheetEverywhere": "Dictation, in every app",
  "studio.shortcuts.sheetPreview": "Dictation, on this page only",
  "studio.shortcuts.sheetSonolect": "In Sonolect",
  "studio.shortcuts.sheetTranscript": "In the transcript",
  "studio.shortcuts.sheetLibrary": "In the library",
  "studio.shortcuts.listMove": "Next or previous recording",
  "studio.shortcuts.listOpen": "Open it",
  "studio.shortcuts.listCopy": "Copy its text",
  "studio.shortcuts.listDelete": "Delete it",
  "studio.shortcuts.listUndo": "Undo the last deletion",
  "studio.shortcuts.listSelect": "Select it",
  "studio.shortcuts.listSelectAll": "Select all",
  "studio.palette.trash": "Open the trash",
  "studio.palette.trash.words": "deleted, restore, recover, bin",
  "studio.palette.tags.words": "label, folder, organise, category, rename",
  "studio.shortcuts.sheetShow": "Show this list",
  "studio.shortcuts.undo": "Undo",
  "studio.shortcuts.redo": "Redo",
  "studio.shortcuts.sheetChange": "Change them in the settings",
  "toast.shortcutTaken":
    "Another app already uses {keys}. Choose another shortcut in the settings.",
  "toast.shortcutFails":
    "{keys} does not work on this computer. Choose another shortcut in the settings.",
  "bubble.paste.elevated":
    "Copied. This window runs as administrator: press {key} yourself.",
  "bubble.paste.noField":
    "Copied. No text field was open: click where the text goes, then press {key}.",
  "bubble.paste.notTaken":
    "Copied. The app did not take the text: click where it goes, then press {key}.",
  "bubble.paste.targetGone":
    "Copied. The window you dictated into is closed. Press {key} where you want the text.",
  "bubble.paste.targetRefused":
    "Copied. The window you dictated into stayed behind. Go back to it and press {key}.",
  "bubble.paste.switched":
    "Copied. Another window came to the front. Press {key} where you want the text.",
  "bubble.paste.replaced":
    "Something else was copied meanwhile. Your dictation is on the clipboard now: press {key}.",
  "bubble.paste.notAllowed":
    "Copied. macOS does not let Sonolect paste yet: see “Pasting” in Settings. Until then, press {key}.",
  "bubble.paste.lineBreak":
    "Not pasted: a line break alone could run a command here.",
  "bubble.paste.enterMissed": "Pasted. Press Enter yourself.",
  "bubble.paste.enterHeldBack": "Pasted. In a terminal, you press Enter.",
  "bubble.paste.linesJoined": "Pasted on one line, so nothing runs by itself.",
  "bubble.paste.enterFailed": "Enter could not be pressed.",
  "studio.paste.title": "Where your words go",
  "studio.paste.hint":
    "Sonolect pastes a dictation into the app you are writing in.",
  "studio.paste.auto": "Paste automatically",
  "studio.paste.auto.effect":
    "Off: your words are only copied, and you paste them where you like.",
  "studio.paste.where": "Which window",
  "studio.paste.where.start": "The window I started in",
  "studio.paste.where.start.effect":
    "You can look at something else while you talk.",
  "studio.paste.where.current": "The window in front at the end",
  "studio.paste.where.current.effect":
    "Go where the text belongs before you stop.",
  "studio.paste.keep": "Leave the dictation on the clipboard",
  "studio.paste.keep.effect":
    "Off: what you had copied before comes back. A dictation never shows up in Win+V.",
  "studio.paste.keep.effect.text":
    "Off: the text you had copied before comes back.",
  "studio.macAccess.title": "Let Sonolect paste",
  "studio.macAccess.hint":
    "To paste, Sonolect presses ⌘V for you. macOS allows that once you switch Sonolect on under Privacy & Security, Accessibility. Until then, your words are only copied.",
  "studio.macAccess.open": "Open the Mac’s settings",
  "studio.macAccess.done": "Sonolect can paste now.",
  "studio.paste.rules.title": "Apps that need something else",
  "studio.paste.rules.hint":
    "Sonolect knows most terminals and editors. Add an app if pasting fails there, or to press Enter after each dictation. In a terminal, Enter is never automatic.",
  "studio.paste.rules.method": "Paste with",
  "studio.paste.rules.enter": "Then press",
  "studio.paste.rules.add": "Add the app I used last",
  "studio.paste.rules.added": "{app} is in the list.",
  "studio.paste.rules.already": "{app} is in the list already.",
  "studio.paste.rules.removed": "{app} is pasted into the usual way again.",
  "studio.paste.rules.noApp":
    "No other app yet. Open the one you mean, come back and try again.",
  "studio.paste.rules.remove": "Remove {app}",
  "studio.paste.method.auto": "What suits the app",
  "studio.paste.method.ctrlV": "Ctrl+V",
  "studio.paste.method.ctrlShiftV": "Ctrl+Shift+V",
  "studio.paste.method.shiftInsert": "Shift+Insert",
  "studio.paste.method.type": "Typing, letter by letter",
  "studio.paste.method.copy": "Nothing: only copy",
  "studio.paste.enter.none": "Nothing",
  "studio.paste.enter.enter": "Enter",
  "studio.paste.enter.ctrlEnter": "Ctrl+Enter",
  "native.selectionUnreadable": "The selection could not be read.",
  "native.selectionWindowsOnly": "Reading the selection works on Windows only.",
  "native.selectionNoApp": "No app is in front.",
  "native.selectionTerminal": "A selection in a terminal cannot be changed.",
  "native.selectionElevated":
    "This window has administrator rights, so Sonolect cannot read the selection.",
  "native.selectionSwitched": "Another window came to the front.",
  "native.clipboardBusy": "Another program keeps the clipboard busy.",
  "studio.files.title": "Files to transcribe",
  "studio.files.drop": "Drop audio or video files here",
  "studio.files.dropNow": "Drop to transcribe",
  "studio.files.hint":
    "MP3, M4A, WAV, FLAC, OGG, MP4, MOV, MKV and WebM, up to four hours each. They stay where they are.",
  "studio.files.pick": "Choose files",
  "studio.files.kind": "Audio and video",
  "studio.files.count": "{done} of {total} finished",
  "studio.files.clear": "Clear finished",
  "studio.files.waiting": "waiting",
  "studio.files.working": "Transcribing…",
  "studio.files.saved": "saved in the library",
  "studio.files.cut": "only the first four hours, saved in the library",
  "studio.files.open": "Open",
  "studio.files.openNamed": "Open the text of {name}",
  "studio.files.progress": "Progress of {name}",
  "studio.files.retry": "Try {name} again",
  "studio.files.cancel": "Stop transcribing {name}",
  "studio.files.remove": "Take {name} off the list",
  "toast.filesNotMedia": "Only audio and video files can be transcribed.",
  "native.fileUnreadable": "This file cannot be read.",
  "native.fileNoSound": "There is no sound in this file.",
  "native.fileGone": "This file is no longer in the list. Add it again.",
  "native.fileCancelled": "The transcription was cancelled.",
  "native.fileTwice": "This file is being transcribed already.",
  "bubble.phase.learned": "Word learned",
  "bubble.phase.newWord": "New word?",
  "bubble.remember": "Remember",
  "studio.dictationSettings.fitCursor": "Go on from the text at the cursor",
  "studio.dictationSettings.fitCursor.effect":
    "In the middle of a sentence, a dictation starts with a small letter and sets one space. The text around the cursor is read on this device and never saved. Code editors and terminals are not asked.",
  "studio.dictationSettings.learnWords": "Words you correct",
  "studio.dictationSettings.learnWords.learn": "Learn them",
  "studio.dictationSettings.learnWords.ask": "Ask me first",
  "studio.dictationSettings.learnWords.off": "Do nothing",
  "studio.dictationSettings.learnWords.effect":
    "When you correct a name within half a minute of a dictation, or in a transcript that you save to your library, it can go in your dictionary. Only the word is saved, and you can always take it out again.",
  "studio.dictationSettings.learnWords.transcripts":
    "When you correct a name in a transcript and save it to your library, it can go in your dictionary. Only the word is saved, and you can always take it out again.",
  "studio.commands.title": "Terminals and code editors",
  "studio.commands.terminals": "Write commands in terminals",
  "studio.commands.terminals.effect":
    "One sentence gets no capital, no full stop and no space after it: “git status”. Several sentences stay as they are, so that a message to Claude Code or Codex is easy to read.",
  "studio.commands.editors": "Do the same in code editors",
  "studio.commands.editors.effect":
    "For the terminal inside VS Code or Cursor. Comments and documents are then written that way too.",
  "studio.ownProgram.title": "Your own programs",
  "studio.ownProgram.hint":
    "For people who write scripts: each dictation goes through a program of yours before it is pasted. It runs on this computer with your rights, so choose only one you trust.",
  "studio.ownProgram.hint.windows":
    "For people who write scripts: a program of yours can change each dictation before it is pasted. From the menu of the bubble, it can also change a text you have selected. It runs on this computer with your rights, so choose only one you trust.",
  "studio.ownProgram.gone":
    "This program is no longer there, so it changes nothing.",
  "studio.ownProgram.changed":
    "This file is no longer the one you chose, so it does not run.",
  "studio.ownProgram.accept": "Run it as it is now",
  "studio.ownProgram.each": "Each dictation goes through it",
  "studio.ownProgram.kind": "Programs and scripts",
  "studio.ownProgram.choose": "Choose a program",
  "studio.ownProgram.another": "Add another one",
  "studio.ownProgram.remove": "Use it no longer",
  "studio.ownProgram.try": "Try it with this text",
  "studio.ownProgram.which": "Program",
  "studio.ownProgram.sample": "Please send me the report ASAP.",
  "studio.ownProgram.run": "Try",
  "studio.ownProgram.answer": "The answer:",
  "studio.ownProgram.how": "How to write one",
  "studio.ownProgram.how.windows":
    "A PowerShell script (.ps1) or a program (.exe). It gets the text as its input, and what it writes takes its place. This script replaces a word:",
  "studio.ownProgram.how.others":
    "A script or program that may be run. It gets the text as its input, and what it writes is pasted. This script replaces a word:",
  "studio.ownProgram.how.more":
    "SONOLECT_LANGUAGE holds the language that was spoken, SONOLECT_APP the app you dictate into. It has 5 seconds. If it takes longer, fails or writes nothing, the text is pasted as it was. What it starts ends with it. A program does not come along in a setup file.",
  "bubble.ownProgram.notStarted":
    "Not changed: your program could not be started.",
  "bubble.ownProgram.failed": "Not changed: your program reported an error.",
  "bubble.ownProgram.slow":
    "Not changed: your program took longer than 5 seconds.",
  "bubble.ownProgram.unusable": "Not changed: your program wrote no text.",
  "bubble.ownProgram.changed":
    "Not changed: your program is no longer the file you chose. Look at it in the settings.",
  "bubble.ownProgram.nothing":
    "Select a text first, then choose the program again.",
  "studio.words.ownProgram":
    "script, PowerShell, hook, automate, command, replace",
  "native.ownProgramKind":
    "Choose a program (.exe) or a PowerShell script (.ps1).",
  "native.ownProgramMost": "Remove one of your programs first.",
  "studio.aiTools.title": "AI tools",
  "studio.aiTools.hint":
    "An AI tool on this computer, such as a coding assistant, can look things up in your Sonolect library. It starts Sonolect’s reader itself: no port is opened, and it can only read.",
  "studio.aiTools.enabled": "Let AI tools read my library",
  "studio.aiTools.enabled.effect":
    "The tool may send what it reads to its own online service, also when Sonolect works on this computer only.",
  "studio.aiTools.dictations": "Dictations too",
  "studio.aiTools.dictations.effect":
    "What you dictated into other apps: messages, emails, documents. Older recordings, imported transcripts and voice notes from the phone belong here too, because they do not say what they are.",
  "studio.aiTools.configure": "Put this in the configuration of your AI tool:",
  "studio.aiTools.copied": "Configuration copied.",
  "studio.aiTools.used": "Last requests",
  "studio.aiTools.neverUsed": "No tool has asked for anything yet.",
  "studio.aiTools.unnamed": "Unnamed tool",
  "studio.assistant.title": "Assistant",
  "studio.assistant.hint":
    "Ask a question or give a small task by voice, and read the answer in a small window. Your text model answers. Nothing is kept unless you save it.",
  "studio.assistant.noModel": "The assistant needs a text model.",
  "studio.assistant.usual":
    "{model} usually takes about {time} for an answer, as measured on this computer.",
  "studio.assistant.shortcut": "Shortcut to ask",
  "studio.assistant.reads": "Let it read my library",
  "studio.assistant.reads.effect":
    "It looks into your notes, dictations and recordings when a question may be about them. Only with a text model on this computer.",
  "studio.assistant.adds": "Let it propose notes and words",
  "studio.assistant.adds.effect":
    "A new note, or a word for the dictionary. You see each one before it is added, and say yes or no.",
  "studio.assistant.sees": "Let it see the window I am in",
  "studio.assistant.sees.effect":
    "When you ask by voice and nothing is selected, a picture of that window goes with your question. Only with a text model on this computer that can see pictures. It is never saved, and it is gone when you close the assistant.",
  "studio.assistant.type": "Type a question",
  "assistant.title": "Assistant",
  "assistant.close": "Close",
  "assistant.empty": "Ask a question or give a small task.",
  "assistant.empty.kept": "When you close this window, what is in it is gone.",
  "assistant.usual":
    "The chosen model usually takes about {time} for an answer.",
  "assistant.usual.short": "Usually about {time}",
  "assistant.ask.label": "Your question",
  "assistant.ask.first": "Ask something",
  "assistant.ask.further": "Ask further",
  "assistant.ask.send": "Ask",
  "assistant.speak": "Ask by voice",
  "assistant.speak.taken":
    "Sonolect is busy with another recording. You can type your question.",
  "assistant.hearing.starting": "One moment…",
  "assistant.hearing.listening": "Listening. Ask your question.",
  "assistant.hearing.transcribing": "Writing down your question…",
  "assistant.hearing.done": "Done",
  "assistant.phase.waiting": "Waits for your dictation to end",
  "assistant.phase.loading": "Loads the text model",
  "assistant.phase.reading": "Reads your question",
  "assistant.phase.thinking": "Thinks",
  "assistant.phase.writing": "Writes",
  "assistant.phase.searching": "Looks into your library",
  "assistant.phase.online": "Waits for {name}",
  "assistant.slow":
    "This computer needs a while for this. A smaller text model answers sooner.",
  "assistant.stop": "Stop",
  "assistant.stopped": "You stopped this answer.",
  "assistant.again": "Try again",
  "assistant.edit": "Change the question",
  "assistant.askAgain": "Ask again",
  "assistant.settings": "Open the settings",
  "assistant.noModel.title": "There is no text model yet",
  "assistant.noModel.what":
    "The assistant answers with the text model that also cleans up your dictations. Choose one, on this computer or online.",
  "assistant.noModel.lead": "Choose a text model",
  "assistant.onlyLocal.title": "Local only is on",
  "assistant.onlyLocal.what":
    "Your text model is online, and in this mode no text leaves the computer. Choose a model on this computer, or change the mode.",
  "assistant.fault.tooLong":
    "This question is too long. Shorten it, or select a long text in its app and ask about it.",
  "assistant.fault.tooLong.short": "This question is too long. Shorten it.",
  "assistant.fault.empty":
    "The model gave no answer. Try again, or choose another text model.",
  "assistant.cut": "The answer got too long, so its end is missing.",
  "assistant.partly": "A part of your question was not understood.",
  "assistant.withoutTools":
    "This text model cannot look into your library by itself, or propose notes and words.",
  "assistant.selection": "Selected text",
  "assistant.selection.in": "Selected in {app}",
  "assistant.selection.cut":
    "Only its beginning was read: it is too long for the assistant.",
  "assistant.selection.notRead":
    "If a text is selected there, the assistant has not seen it.",
  "assistant.insert": "Insert",
  "assistant.replace": "Replace the selection",
  "assistant.insert.blocked":
    "This answer covers only a part of the text, so it cannot replace the selection. You can copy it.",
  "assistant.insert.changed":
    "Copied, not pasted: something else is selected there now. Press {key} where you want the text.",
  "assistant.insert.selected":
    "Copied, not pasted: a text is selected there, and it would be replaced. Press {key} where you want the text.",
  "assistant.insert.unchecked":
    "Copied, not pasted: Sonolect could not see what is selected there. Press {key} where you want the text.",
  "assistant.insert.failed":
    "This could not be pasted or copied. Save it as a note.",
  "assistant.copied": "Copied",
  "assistant.save": "Save as a note",
  "assistant.saved": "Saved",
  "assistant.from.here": "Answered on this computer.",
  "assistant.from.server": "Answered by the server {name}.",
  "assistant.from.online": "Answered online by {name}.",
  "assistant.from.read": "Read for this: {names}.",
  "assistant.from.unread": "Your library was not read for this.",
  "assistant.look": "Look in my library",
  "assistant.add.note": "Add this note?",
  "assistant.add.word": "Add this word to the dictionary?",
  "assistant.add.heardAs": "instead of “{words}”",
  "assistant.add.instead":
    "“{heard}” is written “{entry}” now. If you add this, it will be written “{word}”.",
  "assistant.add.warning":
    "The assistant has read texts that others may have written. Add this only if you wanted it.",
  "assistant.add.failed": "This could not be added.",
  "assistant.add.yes": "Yes, add",
  "assistant.add.no": "No",
  "assistant.add.declined": "Not added.",
  "assistant.added.note": "Note added.",
  "assistant.added.word": "Added to the dictionary.",
  "assistant.undo": "Undo",
  "assistant.undo.done": "Taken back.",
  "assistant.undo.kept":
    "It was changed or deleted since then, so nothing was taken back.",
  "assistant.undo.failed": "This could not be taken back.",
  "assistant.picture.take": "Show a window",
  "assistant.picture.take.hint":
    "Show the window behind this one. You see the picture before it is sent.",
  "assistant.picture.app": "Picture of {app}",
  "assistant.picture.window": "Picture of a window",
  "assistant.picture.screen": "Picture of the whole screen",
  "assistant.picture.stays":
    "Goes with your question and stays on this computer.",
  "assistant.picture.goesTo": "Is sent to {name} with your question.",
  "assistant.picture.blind":
    "This text model cannot see pictures. Choose one that can, such as Qwen3.5 or Gemma.",
  "assistant.picture.toScreen": "Show the whole screen",
  "assistant.picture.toWindow": "Show only the window",
  "assistant.picture.remove": "Remove the picture",
  "assistant.picture.ready": "The picture is there. Ask your question.",
  "assistant.ask.picture": "Ask something about the picture",
  "assistant.unseen.elsewhere":
    "The assistant has not seen your screen: this text model does not run on this computer.",
  "assistant.unseen.blind":
    "The assistant has not seen your screen: this text model cannot see pictures.",
  "assistant.unseen.tooLong":
    "The assistant has not seen your screen: beside a question this long, there is no room for a picture.",
  "assistant.unseen.failed":
    "The assistant has not seen your screen: no picture of it could be taken.",
  "assistant.ready": "The answer is there.",
  "assistant.ready.asks": "The assistant wants to add something.",
  "studio.tray.listening": "Sonolect: listening",
  "studio.tray.recording": "Sonolect: recording",
  "studio.tray.working": "Sonolect: transcribing",
  "studio.tray.problem": "Sonolect: {detail}",
  "studio.tray.stopped": "Sonolect: stopped responding. Click to try again.",
  "studio.tray.shortcutTaken": "Sonolect: another app uses {keys}",
  "studio.tray.changeShortcut": "Change {keys} (used by another app)",
  "studio.tray.start": "Start dictation",
  "studio.tray.stop": "Stop dictation",
  "studio.tray.stopRecording": "Stop recording",
  "studio.tray.cancel": "Cancel dictation",
  "studio.tray.undoCancel": "Bring back the cancelled dictation",
  "studio.tray.retryFailed": "Try the failed dictation again",
  "studio.tray.notes": "Open the notes window",
  "studio.tray.ask": "Ask the assistant",
  "studio.tray.pasteLast": "Paste last dictation",
  "studio.tray.copyLast": "Copy last dictation",
  "studio.tray.ownProgram": "Run {name} on the selection",
  "studio.tray.ownPrograms": "Run on the selection",
  "studio.tray.copied": "The last dictation was copied, not pasted.",
  "studio.tray.notCopied": "The last dictation could not be copied.",
  "studio.tray.microphone": "Microphone",
  "studio.tray.language": "Spoken language",
  "studio.tray.cleanup": "Clean-up",
  "studio.tray.quiet": "Quiet voice",
  "studio.tray.spokenStart": "Start when I say “{words}”",
  "studio.tray.waits": "Sonolect: waiting for “{words}”",
  "studio.tray.more": "More",
  "studio.tray.freeModel": "Take the speech model out of memory",
  "studio.tray.hideBubble": "Hide the bubble for an hour",
  "studio.tray.open": "Open Sonolect",
  "studio.tray.settings": "Settings",
  "studio.tray.update": "Restart and update to {version}",
  "studio.tray.quit": "Quit Sonolect",
  "studio.sounds.title": "Sounds and music",
  "studio.sounds.on": "Play sounds while dictating",
  "studio.sounds.on.effect":
    "When the microphone listens, when a tap keeps it listening, when it stops, when you cancel, when the text is in place, and when something went wrong. Recordings made in Sonolect stay silent.",
  "studio.sounds.volume": "Volume",
  "studio.sounds.try": "Listen",
  "studio.sounds.media": "Music and other apps while you dictate",
  "studio.sounds.media.off": "Leave them",
  "studio.sounds.media.off.effect": "Everything keeps playing.",
  "studio.sounds.media.pause": "Pause what plays",
  "studio.sounds.media.pause.effect":
    "Music and videos go on afterwards. Works with the players that Windows knows.",
  "studio.sounds.media.mute": "Mute other apps",
  "studio.sounds.media.mute.effect":
    "They keep playing without sound. Calls are left alone.",
  "studio.look.title": "Appearance",
  "studio.look.hint":
    "For this window. The bubble over your other apps keeps its dark glass.",
  "studio.look.theme": "Theme",
  "studio.look.dark": "Dark",
  "studio.look.light": "Light",
  "studio.look.system": "Like the system",
  "studio.look.size": "Size of the texts",
  "studio.look.size.100": "Normal",
  "studio.look.size.110": "Large",
  "studio.look.size.125": "Larger",
  "studio.look.size.150": "Largest",
  "studio.bubble.place": "Where the bubble sits",
  "studio.bubble.place.bottom": "At the bottom of the screen",
  "studio.bubble.place.top": "At the top of the screen",
  "studio.bubble.place.left": "On the left side",
  "studio.bubble.place.right": "On the right side",
  "studio.bubble.place.own": "Where you dragged it",
  "studio.bubble.place.hint":
    "You can also drag the bubble. It goes to the nearest edge and keeps its place on that screen.",
  "studio.bubble.screen": "On which screen",
  "studio.bubble.screen.window": "The one with the active window",
  "studio.bubble.screen.mouse": "The one with the mouse pointer",
  "studio.bubble.hidden": "The bubble is hidden until {time}.",
  "studio.bubble.showAgain": "Show it again",
  "native.bubblePlaceNotSaved": "Cannot save the place of the bubble: {reason}",
  "studio.updates.title": "Updates",
  "studio.updates.this": "This is Sonolect {version}.",
  "studio.updates.answered": "Last looked: {when}.",
  "studio.updates.daily": "Look for updates every day",
  "studio.updates.daily.effect":
    "Once a day, Sonolect asks GitHub for the newest version and fetches it. It is installed when you quit Sonolect, never while you work. Nothing about you or your recordings is sent.",
  "studio.updates.look": "Look for updates now",
  "studio.updates.looking": "Looking for a newer version…",
  "studio.updates.fetching": "Fetching the new version…",
  "studio.updates.newest": "You have the newest version.",
  "studio.updates.unknown":
    "GitHub names no newest version at the moment. Try again later.",
  "studio.updates.ready": "Sonolect {version} is ready",
  "studio.updates.ready.hint":
    "It is installed when you quit Sonolect, or now with a short restart.",
  "studio.updates.ready.busy":
    "Sonolect can restart once what it is working on is done: a recording, a transcription, a summary or an audiobook.",
  "studio.updates.notes": "What is new",
  "studio.updates.restart": "Restart and update",
  "studio.updates.waits": "Update to {version}",
  "studio.updates.now": "Update now",
  "studio.updates.now.hint":
    "Sonolect closes, updates and opens again by itself.",
  "studio.updates.later": "Later",
  "studio.updates.restarting":
    "Updating. Sonolect closes and opens again by itself.",
  "studio.updates.failed": "Sonolect {version} was not installed",
  "studio.updates.failed.hint":
    "The last try did not work, and nothing was lost. Try again, or download it from github.com/samhanoun/sonolect/releases.",
  "studio.updates.failed.again": "Try again",
  "studio.updates.ask": "May Sonolect look for updates every day?",
  "studio.updates.ask.yes": "Yes, every day",
  "studio.updates.ask.no": "No, I look myself",
  "studio.report.title": "Problem report",
  "studio.report.hint":
    "When something goes wrong, this report helps to find out why. It says when Sonolect started, which models it loaded, how long dictations took and which errors came up.",
  "studio.report.private":
    "It never holds what you dictate, names of files, titles of windows or API keys. Nothing is sent: read it first, then give it to whoever helps you.",
  "studio.report.show": "Show the report",
  "studio.report.hide": "Hide the report",
  "studio.report.label": "Report",
  "studio.report.copy": "Copy",
  "studio.report.copied": "The report is copied.",
  "studio.report.notCopied": "The report could not be copied.",
  "studio.report.save": "Save as a file",
  "studio.report.delete": "Delete the log",
  "studio.report.deleted": "The log is deleted.",
  "studio.report.folder": "Open the log folder",
  "studio.happened.title": "What happened last",
  "studio.happened.dictation": "Your last dictation, {time}",
  "studio.happened.none": "Nothing was dictated since Sonolect started.",
  "studio.happened.seconds": "{seconds} s",
  "studio.happened.waited": "You waited, from your last word to the end",
  "studio.happened.step.microphone": "The microphone opened",
  "studio.happened.step.speaking": "You spoke",
  "studio.happened.step.lastWord": "Sonolect waited for your last word",
  "studio.happened.step.speechModel": "The speech model wrote the rest",
  "studio.happened.step.rules": "Your rules and your dictionary were applied",
  "studio.happened.step.textModel": "The text model worked on it",
  "studio.happened.step.program": "Your own program worked on it",
  "studio.happened.step.paste": "The text was put in its place",
  "studio.happened.notices": "What the bubble said last",
  "studio.happened.notices.none": "Nothing that you should know.",
  "studio.happened.kept":
    "Sonolect forgets this when it closes. The report has the times and the kind of each notice.",
  "studio.privacy.problemLog": "Problem report: {reason}",
  "native.noLog": "There is no log on this computer.",
  "native.logFolder": "The folder of the log could not be opened.",
  "native.logNotDeleted": "The log could not be deleted: {reason}",
  "studio.startup.title": "Sonolect in Windows",
  "studio.startup.withWindows": "Start with Windows",
  "studio.startup.withWindows.effect":
    "Sonolect then waits in the notification area, without its window.",
  "studio.startup.hideBubble": "Hide the bubble from screen sharing",
  "studio.startup.hideBubble.effect":
    "You still see it, and the small window for notes. Meetings, recordings and screenshots see neither. On an older Windows 10 they show a black box in their place.",
  "studio.startup.words": "Control dictation from a script or another tool",
  "studio.startup.words.all": "The words, with examples",
  "studio.startup.words.hint":
    "Start Sonolect again with one of these words. The copy that is running does the rest.",
  "studio.startup.word.toggle": "starts or stops a dictation",
  "studio.startup.word.start": "starts a dictation",
  "studio.startup.word.stop": "stops it and writes the text",
  "studio.startup.word.cancel": "throws it away",
  "studio.startup.word.pasteLast": "pastes the last dictation again",
  "studio.startup.word.copyLast": "copies the last dictation",
  "studio.startup.word.transform":
    "rewrites the selected text; the name of a transform of yours works too",
  "studio.startup.word.language":
    "the language of the next dictations; “next” takes the one after it",
  "studio.startup.word.microphone":
    "the microphone, by its name or a part of it",
  "studio.startup.word.notes": "opens the notes window",
  "studio.startup.word.show": "shows this window",
  "studio.startup.word.listModels": "lists the speech models on this computer",
  "studio.startup.word.listMicrophones": "lists the microphones",
  "studio.startup.codes":
    "It ends with 0 when it is done, 1 when it did not work, 2 for a word or name it does not know, 3 when Sonolect is not running or does not answer, 4 when there is no dictation or nothing to list.",
  "studio.startup.example.powerShell":
    "Only with | Out-Null does PowerShell wait and know the number.",
  "studio.startup.example.autoHotkey":
    "Ctrl+Alt+D starts or stops a dictation, Ctrl+Alt+F listens to French.",
  "studio.startup.example.streamDeck":
    "Choose the action System, Open and paste this line into App / File.",
  "studio.startup.example.copy": "Copy the example for {name}",
  "studio.startup.example.copied": "The example for {name} is copied.",
  "native.startupNotChanged":
    "Windows did not let Sonolect change what starts with it.",
  "native.startupOnlyWindows":
    "Starting with the computer only works on Windows so far.",
  "native.bubbleSharingNotChanged":
    "Windows did not let Sonolect change who sees the bubble.",
  "bubble.cleanup.changed": "Not cleaned up: the model changed the meaning.",
  "bubble.cleanup.failed": "Not cleaned up: the text model did not answer.",
  "bubble.cleanup.loading":
    "Not cleaned up yet: the text model is still loading.",
  "bubble.cleanup.notTranslated": "Not translated: this is what you said.",
  "bubble.cleanup.slow": "Not cleaned up: the model took too long.",
  "studio.cleanup.title": "Clean-up of dictations",
  "studio.cleanup.hint":
    "A text model removes hesitations and repetitions and fixes the punctuation, before the text is pasted. It never answers what you say.",
  "studio.cleanup.said": "You say:",
  "studio.cleanup.example":
    "so um I think we we should meet on Monday, no, Tuesday, and and bring the drawings",
  "studio.cleanup.off": "Off",
  "studio.cleanup.off.effect": "Only the fixed writing rules.",
  "studio.cleanup.off.example":
    "So I think we should meet on Monday, no, Tuesday, and bring the drawings.",
  "studio.cleanup.light": "Light",
  "studio.cleanup.light.effect": "Your words, without the slips.",
  "studio.cleanup.light.example":
    "I think we should meet on Tuesday, and bring the drawings.",
  "studio.cleanup.medium": "Medium",
  "studio.cleanup.medium.effect": "Clumsy sentences read well too.",
  "studio.cleanup.medium.example":
    "I think we should meet on Tuesday and bring the drawings.",
  "studio.cleanup.strong": "Strong",
  "studio.cleanup.strong.effect": "Rewritten, short and clear.",
  "studio.cleanup.strong.example":
    "We should meet on Tuesday with the drawings.",
  "studio.cleanup.needsModel":
    "This needs a text model, and none is chosen yet. Until then, your dictations follow the writing rules only.",
  "studio.cleanup.try": "Try it",
  "studio.cleanup.try.said": "What you say",
  "studio.cleanup.try.result": "What is pasted",
  "studio.cleanup.try.took": "Done by the model in {time}.",
  "studio.cleanup.why.skipped":
    "Nothing to clean up: this text only needs the writing rules.",
  "studio.cleanup.why.loading":
    "The model is still loading. This is the text of the writing rules.",
  "studio.cleanup.why.slow":
    "The model took too long. This is the text of the writing rules.",
  "studio.cleanup.why.cancelled":
    "Cancelled. This is the text of the writing rules.",
  "studio.cleanup.why.failed":
    "The model did not answer. This is the text of the writing rules.",
  "studio.cleanup.why.changed":
    "The model changed what you said, so its text was not used. This is the text of the writing rules.",
  "studio.cleanup.limits": "Time and languages",
  "studio.cleanup.translation": "Translation",
  "studio.cleanup.seconds": "Longest wait for a short dictation",
  "studio.cleanup.seconds.hint":
    "When the time is up, the text is pasted without the clean-up. Long dictations get a little more time, and very short ones do not wait at all.",
  "studio.cleanup.translate": "Translate my dictations into",
  "studio.cleanup.translate.no": "Do not translate",
  "studio.cleanup.translate.needsModel":
    "Without a text model, nothing is translated.",
  "studio.cleanup.translateWith": "Who translates",
  "studio.cleanup.translateWith.text": "The text model",
  "studio.cleanup.translateWith.speech": "The speech model",
  "studio.cleanup.translateWith.speech.effect":
    "It writes in English what you say, without a text model. It makes more mistakes than one. “Transcribe again” in the library gives you your own words.",
  "studio.cleanup.translateWith.speech.notKept":
    "It writes in English what you say, without a text model. It makes more mistakes than one. Your own words are not kept, because the audio of a dictation is not.",
  "studio.cleanup.translateWith.unable":
    "The speech model in use cannot translate. These can: {models}.",
  "studio.cleanup.translateWith.untilThen":
    "Until then, the text model translates.",
  "studio.cleanup.translateWith.nobody": "Until then, nothing is translated.",
  "studio.cleanup.translateWith.service.text":
    "The speech service in use does not translate. The text model does it.",
  "studio.cleanup.translateWith.service.nobody":
    "The speech service in use does not translate. It takes a text model, or a speech model on this computer.",
  "studio.cleanup.languages.all": "Languages: all of them",
  "studio.cleanup.languages.some": "Languages: {languages}",
  "studio.cleanup.languages.hint":
    "Clean up only these languages. With none ticked, all of them.",
  "studio.textModel.title": "Text model",
  "studio.textModel.hint":
    "It does the clean-up, the transforms and the summaries. With Ollama, your text stays on this computer, unless the model is marked “runs online”.",
  "studio.textModel.source": "Where it runs",
  "studio.textModel.source.ollama": "This computer, with Ollama",
  "studio.textModel.source.server":
    "Another local server (LM Studio, llama.cpp)",
  "studio.textModel.source.openrouter": "Online, with OpenRouter",
  "studio.textModel.source.opencode": "Online, with OpenCode Zen",
  "studio.textModel.model": "Model",
  "studio.textModel.choose": "Choose a model",
  "studio.textModel.runsOnline": "runs online",
  "studio.textModel.none": "Choose a text model in the settings first.",
  "studio.textModel.looking": "Looking for the text model…",
  "studio.textModel.loading":
    "Loading the model. The first time can take a minute or two.",
  "studio.textModel.running":
    "Running at {address}. The model loads when it is needed.",
  "studio.textModel.ready": "Ready: the model is in memory.",
  "studio.textModel.partlyOnCard":
    "The model is in memory, but only {percent}% of it fits on the graphics card. A smaller one is faster.",
  "studio.textModel.stopped": "Ollama is installed, but it is not running.",
  "studio.textModel.notInstalled":
    "Ollama is not on this computer. It is free: install it from ollama.com, then look again.",
  "studio.textModel.noServer": "No server answers at this address.",
  "studio.textModel.noAddress": "Enter the address of the server.",
  "studio.textModel.noModels": "There is no text model yet. Add one below.",
  "studio.textModel.gone":
    "The model you chose is not there any more. Choose another one.",
  "studio.textModel.start": "Start Ollama",
  "studio.textModel.look": "Look again",
  "studio.textModel.unload": "Free the memory",
  "studio.textModel.keep": "Keep the model in memory after use for",
  "studio.textModel.address": "Address",
  "studio.textModel.address.hint":
    "LM Studio usually is at http://127.0.0.1:1234, and llama.cpp at http://127.0.0.1:8080. With Local only on, just this computer is allowed.",
  "studio.textModel.connect": "Connect",
  "studio.textModel.online.sends":
    "The text of your dictations is sent to this service.",
  "studio.textModel.online.blocked":
    "Local only is on, so nothing is sent and this model is not used.",
  "studio.textModel.unencrypted":
    "The connection to this server is not encrypted: others in your network could read the text.",
  "studio.textModel.loadList": "Load the list",
  "studio.textModel.noKey":
    "Save a key for {provider} first, in “Models & voices”, under “Online services”.",
  "studio.textModel.more": "Add a small model",
  "studio.textModel.more.hint":
    "These are free to use, also at work, and speak many languages. The smaller ones answer faster and take less memory.",
  "studio.textModel.download": "Download",
  "studio.textModel.download.name": "Download {model}",
  "studio.textModel.downloading": "Downloading {model}",
  "studio.styles.title": "Styles by app",
  "studio.styles.hint":
    "A chat is not written like an email. Choose where dictations are cleaned up, and in which tone.",
  "studio.styles.chat": "Chats",
  "studio.styles.chat.examples": "Slack, WhatsApp, Discord, Teams",
  "studio.styles.email": "Email",
  "studio.styles.email.examples": "Outlook, Gmail, Thunderbird",
  "studio.styles.documents": "Documents",
  "studio.styles.documents.examples": "Word, Notion, Obsidian, Google Docs",
  "studio.styles.code": "Code and terminals",
  "studio.styles.code.examples": "VS Code, Cursor, Windows Terminal",
  "studio.styles.rest": "Everything else",
  "studio.styles.rest.examples": "Apps that are not known",
  "studio.styles.tone": "Tone",
  "studio.styles.tone.asSpoken": "As you speak",
  "studio.styles.tone.casual": "Relaxed",
  "studio.styles.tone.neutral": "Neutral",
  "studio.styles.tone.formal": "Formal",
  "studio.styles.note": "Also ask for",
  "studio.styles.note.placeholder": "Use British spelling",
  "studio.styles.apps": "Other apps and websites",
  "studio.styles.apps.hint": "Put an app in one of the groups above.",
  "studio.styles.apps.kind": "Group of {app}",
  "studio.styles.apps.match": "Program, or words from the title of its window",
  "studio.styles.apps.placeholder": "app.exe or Intranet",
  "studio.styles.apps.add": "Add",
  "studio.styles.apps.last": "Add the app I just used",
  "studio.styles.apps.none": "No other app was used yet.",
  "studio.styles.apps.added": "{app} is added. Choose its group.",
  "studio.styles.apps.already": "{app} is in the list already.",
  "studio.styles.apps.remove": "Remove {app}",
  "studio.styles.apps.removed": "{app} is removed.",
  "studio.transforms.hint":
    "Have a text rewritten: clearer, shorter, in another tone or another language.",
  "studio.transforms.try": "Rewrite a text",
  "studio.transforms.which": "What to do with the text",
  "studio.transforms.language": "Translate into",
  "studio.transforms.text": "Your text",
  "studio.transforms.text.placeholder": "Type or paste a text",
  "studio.transforms.result": "New text",
  "studio.transforms.run": "Rewrite",
  "studio.transforms.again": "Continue with this text",
  "studio.transforms.copied": "The new text is copied.",
  "studio.transforms.part": "Part {part} of {all}…",
  "studio.transforms.shortcuts": "Shortcuts",
  "studio.transforms.shortcuts.hint":
    "Select a text in any app and press the shortcut: the new text takes its place. A reply is copied instead.",
  "studio.transforms.polish": "Polish",
  "studio.transforms.polish.effect": "Clear and correct, in your tone.",
  "studio.transforms.shorter": "Shorter",
  "studio.transforms.shorter.effect": "About half as long.",
  "studio.transforms.longer": "Longer",
  "studio.transforms.longer.effect": "Notes become full sentences.",
  "studio.transforms.formal": "Formal",
  "studio.transforms.formal.effect": "Polite, for work.",
  "studio.transforms.friendly": "Friendly",
  "studio.transforms.friendly.effect": "Warm and relaxed.",
  "studio.transforms.spelling": "Spelling only",
  "studio.transforms.spelling.effect": "Fixes mistakes, keeps your words.",
  "studio.transforms.list": "Bullet list",
  "studio.transforms.list.effect": "One short point per line.",
  "studio.transforms.translate": "Translate",
  "studio.transforms.translate.effect": "Into the language you choose.",
  "studio.transforms.reply": "Reply",
  "studio.transforms.reply.effect": "Drafts an answer to a message.",
  "studio.transforms.own": "Your own transforms",
  "studio.transforms.own.hint":
    "Say in your own words what should happen with a text.",
  "studio.transforms.own.add": "New transform",
  "studio.transforms.own.name": "Name",
  "studio.transforms.own.prompt": "What to do with the text",
  "studio.transforms.own.prompt.placeholder":
    "Turn it into a message for a customer who knows nothing about software.",
  "studio.transforms.own.save": "Save",
  "studio.transforms.own.saved": "{name} is saved.",
  "studio.transforms.own.edit": "Edit {name}",
  "studio.transforms.own.delete": "Delete {name}",
  "studio.transforms.own.deleted": "{name} is deleted.",
  "studio.transforms.fault.empty": "There is no text to rewrite.",
  "studio.transforms.fault.terminal":
    "Texts in a terminal are not rewritten: what is pasted there could run.",
  "studio.transforms.fault.tooLong": "This text is too long. Try a part of it.",
  "studio.transforms.fault.unknown": "This transform does not exist any more.",
  "studio.transforms.fault.noAnswer": "The model gave no text. Try again.",
  "studio.transforms.fault.cut":
    "The model did not finish its text. Try a shorter one.",
  "studio.transforms.fault.changed":
    "The model wrote something else, so your text stays as it is.",
  "studio.summary.title": "Summary",
  "studio.summary.hint":
    "The text model reads the transcript and notes what matters.",
  "studio.summary.template": "Kind of recording",
  "studio.summary.template.general": "General",
  "studio.summary.template.meeting": "Meeting",
  "studio.summary.template.lecture": "Lecture",
  "studio.summary.template.interview": "Interview",
  "studio.summary.template.tasks": "Tasks only",
  "studio.summary.sameLanguage": "Same as the transcript",
  "studio.summary.create": "Sum up",
  "studio.summary.again": "Sum up again",
  "studio.summary.part": "Part {part} of {all}…",
  "studio.translation.title": "Translate the transcript",
  "studio.translation.hint":
    "The text model translates it part by part. Times and speakers stay.",
  "studio.translation.done": "Translated into {language}.",
  "studio.translation.failed.one":
    "{count} part stays as it was: the model failed at it.",
  "studio.translation.failed.other":
    "{count} parts stay as they were: the model failed at them.",
  "studio.translation.already":
    "This transcript is in that language already: {language}.",
  "studio.translation.stopped": "Stopped. The transcript is as it was.",
  "studio.translation.edited":
    "The transcript has changed meanwhile, so the translation was not put in. Start it again.",
  "studio.translation.original": "Back to the original",
  "studio.translation.save": "Save beside the original",
  "studio.translation.saved":
    "The translation is in your library, beside the original.",
  "studio.translation.savedTitle": "{title} ({language})",
  "studio.summary.nothing": "There is nothing to sum up in this transcript.",
  "studio.summary.check":
    "Written by a text model. Check names, numbers and decisions against the transcript.",
  "studio.summary.tooLong":
    "Only the first part of this very long transcript was read.",
  "studio.summary.insert": "Add to the transcript",
  "studio.summary.inserted": "The summary is in the transcript.",
  "studio.summary.copied": "The summary is copied.",
  "studio.summary.section.summary": "Summary",
  "studio.summary.section.points": "Main points",
  "studio.summary.section.decisions": "Decisions",
  "studio.summary.section.tasks": "Tasks",
  "studio.summary.section.questions": "Open questions",
  "studio.summary.older":
    "The text has changed since. Sum it up again to bring this up to date.",
  "studio.summary.notKept":
    "Save the text to your library to keep its summary.",
  "studio.summary.remove": "Remove",
  "studio.summary.confirmRemove":
    "Remove this summary? The text stays, and you can sum it up again.",
  "studio.summary.removed": "The summary is removed.",
  "studio.summary.listen": "Listen from {time}",
  "studio.summary.ask": "Ask about this text",
  "studio.summary.own": "Your own templates",
  "studio.summary.templates": "Your own summary templates",
  "studio.summary.templates.hint":
    "Say which headings a summary has and what matters to you. You choose the template when you sum something up.",
  "studio.summary.templates.add": "New template",
  "studio.summary.templates.headings": "Headings, one per line",
  "studio.summary.templates.headings.example": "Decisions\nRisks\nNext steps",
  "studio.summary.templates.ready": "Headings to add",
  "studio.summary.templates.headings.hint":
    "Up to {most}. What stands under “Tasks” can be ticked later.",
  "studio.summary.templates.wish": "What matters to you",
  "studio.summary.templates.wish.example":
    "Such as: name the customer first, and keep it short.",
  "studio.words.summaries": "minutes, meeting notes, report, headings, AI",
  "studio.words.sound": "audio, disk space, delete, retention, text only",
  "assistant.about": "About “{title}”",
  "assistant.about.untitled": "About this text",
  "assistant.about.cut":
    "This text is long. The parts that fit your question best are read.",
  "assistant.ask.about": "Ask something about this text",
  "native.attemptStopped": "This was stopped. The text stays as it was.",
  "native.attemptRunning": "This recording is being transcribed already.",
  "native.notInTrash": "This is no longer in the trash.",
  "native.tagNeedsName": "Give this tag a name.",
  "native.summaryTooLong": "This summary is too long to save.",
  "native.textCancelled": "Cancelled.",
  "native.textTooSlow": "The text model took too long.",
  "native.textNoAnswer":
    "The text model server does not answer. Check that it is running.",
  "native.textBadAnswer":
    "The text model server gave an answer that cannot be read.",
  "native.textLocalOnly":
    "Local only is on. This text model runs on another computer, so nothing was sent.",
  "native.textAddress":
    "Enter the address of the server, such as http://127.0.0.1:1234.",
  "native.textEncrypted":
    "Use an https address: over the internet, others could read what you send.",
  "native.textChooseModel": "Choose a text model first.",
  "native.textConnection":
    "Could not prepare the connection to the text model.",
  "native.textRefusedWhy": "The text model server refused: {reason}",
  "native.textRefused": "The text model server refused the request.",
  "native.textStopped": "The text model stopped in the middle of its answer.",
  "native.textStays":
    "This text model runs on another computer, so nothing from your library was sent.",
  "native.notesWindow": "The window for notes could not be opened.",
  "native.link": "The link could not be opened.",
  "native.assistantWindow": "The window of the assistant could not be opened.",
  "native.textModelGone":
    "This text model is no longer installed. Choose another one.",
  "native.textTooLong": "This text is too long for the text model.",
  "native.textOllamaOnly":
    "Models can only be added to the Ollama on this computer.",
  "native.textNoOllama": "Ollama is not installed on this computer.",
  "native.textOllamaStart":
    "Ollama could not be started. Open it yourself, then look again.",
  // What the native side says only when something is wrong inside
  "native.localOnly":
    "Local only is enabled. Choose cloud processing before sending audio or text online.",
  "native.invalidRequest": "Invalid provider request.",
  "native.settingsOnly": "This is changed in Settings.",
  "native.calendarNotRead": "The calendar could not be read.",
  "native.calendarGone":
    "The calendar file is no longer there. Choose it again.",
  "native.calendarFormat": "This is not a calendar in the .ics format.",
  "native.calendarTooLarge": "The calendar is too large.",
  "native.calendarNoAnswer": "The calendar did not answer.",
  "native.calendarRefused": "The calendar refused the address (HTTP {status}).",
  "native.calendarAddress":
    "Enter an address that begins with https:// or webcal://.",
  "native.calendarLocalOnly":
    "A calendar address is read online, and Local only is on. Choose a file instead, or turn Local only off.",
  "native.notStarted": "The app has not started yet.",
  "native.mainWindowMissing": "The main window is missing",
  "native.bubbleMissing": "The dictation bubble window is missing",
  "native.bubbleNotMoved": "Windows did not move the bubble.",
  "native.bubbleNoScreen": "There is no screen for the bubble.",
  "native.bubbleNotFound": "The bubble cannot be found.",
  "native.themeNotSaved": "Cannot save the theme: {reason}",
  "native.logInUse": "The log could not be deleted: it is in use",
  "native.audioNotBytes": "The recording was not sent as audio bytes.",
  "native.audioNotBinary": "Send the recording as binary audio.",
  "native.audioFormat": "Invalid audio format.",
  "native.recordingNotUpdated": "Cannot update recording: {reason}",
  "native.compressedShorter":
    "The compressed audio is shorter than the recording.",
  "native.speechLock": "Speech engine lock failed",
  "native.speechSegment": "Missing speech segment",
  "native.dictationOutcome": "Unknown outcome of a dictation.",
  "native.invalidNoteId": "Invalid note ID.",
  "studio.transforms.shortcuts.set": "Set a shortcut",
  "studio.transforms.shortcuts.setFor": "Set a shortcut ({name})",
  "studio.shortcuts.sheetRewrite": "Rewrite the selected text, in every app",
  "bubble.phase.rewriting": "Rewriting",
  "bubble.phase.notRewritten": "Couldn't rewrite",
  "bubble.rewrite.nothing": "Select a text first, then press the shortcut.",
  "bubble.rewrite.here":
    "The shortcut works in other apps. In Sonolect, use the Transforms page.",
  "bubble.phase.cancelled": "Cancelled",
  "bubble.bringBack": "Undo",
  "bubble.last.none": "There is no dictation to paste yet.",
  "bubble.preparingCard": "Preparing the graphics card, only once",
  "bubble.last.here":
    "Put the cursor in the app where the text belongs, then press the shortcut again.",
  "bubble.tryAgain": "Try again",
  "bubble.failed.none": "No dictation has failed.",
  "bubble.cancelled.none": "There is no cancelled dictation to bring back.",
  "bubble.snippet.nothingCopied": "Nothing copied that the snippet could use.",
  "studio.setup.title": "Your setup",
  "studio.setup.hint":
    "Save your words, snippets, writing rules, transforms, shortcuts, settings and the look of Sonolect in one file, and load it on another computer. Recordings, API keys, your name and the address of your text model are not in it.",
  "studio.setup.save": "Save my setup",
  "studio.setup.load": "Load a setup",
  "studio.setup.changes": "What {name} changes here",
  "studio.setup.words": "Dictionary",
  "studio.setup.snippets": "Snippets",
  "studio.setup.writing": "Writing rules and styles",
  "studio.setup.writing.effect":
    "Punctuation, numbers, clean-up and the tone for each kind of app.",
  "studio.setup.transforms": "Transforms",
  "studio.setup.transforms.effect":
    "Your own ones are added to those that are here.",
  "studio.setup.shortcuts": "Shortcuts",
  "studio.setup.shortcuts.effect":
    "Takes the place of the shortcuts on this computer.",
  "studio.setup.switches": "Dictation, pasting and sounds",
  "studio.setup.look.theme": "Theme: {name}",
  "studio.setup.look.size": "Size of the texts: {name}",
  "studio.setup.switches.effect":
    "How a dictation starts, where it goes, app rules, sounds and languages.",
  "studio.setup.warnEnter":
    "This file makes Sonolect press Enter after some dictations. That can send a message or run a command.",
  "studio.setup.prompts.one":
    "{count} instruction to the text model: read it first",
  "studio.setup.prompts.other":
    "{count} instructions to the text model: read them first",
  "studio.setup.take": "Load these",
  "studio.setup.loaded": "Your setup is loaded.",
  "studio.setup.undo": "Undo",
  "studio.setup.undone": "Everything is as it was before.",
  "studio.setup.nothing": "Everything in this file is already here.",
  "studio.setup.unknown": "{name} is not a Sonolect setup.",
  "studio.setup.newer":
    "A newer version of Sonolect saved this file. Update Sonolect here first.",
  "studio.setup.tooLarge": "This file is too large to be a setup.",
  "studio.setup.see": "See what is in it",
  "studio.setup.was": "Before: {text}",
  "studio.setup.warnMethod":
    "This file chooses how text gets into some apps. In an editor with a terminal, several lines can then run as commands.",
  "studio.setup.rule": "Paste with: {method}\nThen press: {enter}",
  "studio.rules.codeNames": "Write names for code",
  "studio.rules.codeNames.effect":
    "“Camel case user name” becomes userName, and “main dot tsx” main.tsx. Also snake, pascal, kebab and constant case. In a code editor, “tag main dot tsx” becomes @main.tsx.",
  "studio.group.microphone.hint":
    "Which microphone listens, when it starts and stops, and what you hear meanwhile.",
  "studio.group.languages": "Languages",
  "studio.group.languages.hint":
    "The languages you speak, and the one your text is written in.",
  "studio.group.shortcuts.hint": "The keys that work in every app.",
  "studio.group.model": "Speech model",
  "studio.group.model.hint": "What turns your voice into text.",
  "studio.group.writing": "Writing",
  "studio.group.writing.hint":
    "Capitals, punctuation, lists and numbers: fixed rules, without a text model.",
  "studio.group.cleanup": "AI clean-up",
  "studio.group.cleanup.hint":
    "A text model goes over your dictation before it is pasted, if you want that.",
  "studio.group.paste": "Pasting",
  "studio.group.paste.hint":
    "How your words get into the app you are writing in.",
  "studio.group.bubble": "Bubble",
  "studio.group.bubble.hint": "What you see on the screen while you speak.",
  "studio.group.calls": "Calls and summaries",
  "studio.group.calls.hint":
    "How long a call is recorded, the calendar that names it, and what its summary looks like.",
  "studio.group.assistant.hint":
    "What you can ask by voice, and what it may read for that.",
  "studio.group.connect": "Connections",
  "studio.group.connect.hint":
    "Other programs that read your notes, change your texts or start a dictation.",
  "studio.group.look.hint":
    "Light or dark, the size of the texts, and the language of Sonolect.",
  "studio.group.system": "System",
  "studio.group.system.hint":
    "How Sonolect starts, stays up to date and comes along to another device.",
  "studio.group.help": "Help",
  "studio.group.help.hint":
    "The first steps once more, and a report for when something goes wrong.",
  "studio.group.privacy": "Privacy and data",
  "studio.group.privacy.hint":
    "What stays on this computer, and what may go online.",
  "studio.group.sonolect": "Sonolect",
  "studio.sidebar.dictate": "Dictate",
  "studio.sidebar.search": "Search",
  "studio.sidebar.hideNames": "Show icons only",
  "studio.sidebar.showNames": "Show names",
  "studio.words.home": "overview, start, beginning",
  "studio.words.speech": "text to speech, voice, listen, book, document, PDF",
  "studio.settings.groups": "Parts of the settings",
  "studio.settings.path": "Dictation, step by step",
  "studio.settings.tools": "Other tools",
  "studio.group.microphone": "Microphone and listening",
  "studio.settings.search": "Search the settings",
  "studio.settings.search.placeholder": "Search…",
  "studio.settings.search.clear": "Clear the search",
  "studio.settings.search.none": "No setting for “{query}”.",
  "studio.settings.search.found.one": "{count} setting",
  "studio.settings.search.found.other": "{count} settings",
  "studio.settings.onlineTitle": "On this computer or online",
  "studio.settings.ownLanguage": "Language of Sonolect",
  "studio.words.languages": "multilingual, French, English, speak, auto",
  "studio.words.translate":
    "translation, foreign language, into English, speech model",
  "studio.words.silence": "automatic stop, pause, timeout",
  "studio.words.script":
    "command line, terminal, PowerShell, AutoHotkey, Stream Deck, exit code",
  "studio.words.paste": "insert, type, clipboard, copy, text field",
  "studio.words.appRules": "exceptions, terminal, editor, per app",
  "studio.words.bubble": "overlay, floating window, pill, indicator",
  "studio.words.sounds": "beep, noise, volume, mute, tone",
  "studio.words.microphone": "mic, input, headset, recording device, level",
  "studio.words.quiet": "whisper, soft, low voice, quietly",
  "studio.words.spokenStart":
    "wake word, voice activation, hands-free, hot word, hey, without a key",
  "studio.words.memory": "RAM, VRAM, unload, free the memory, graphics memory",
  "studio.words.notesWindow": "notes, scratchpad, small window, memo, jot down",
  "studio.words.shortcuts":
    "hotkey, keys, keyboard, mouse button, push to talk",
  "studio.words.holdTime":
    "delay, duration, milliseconds, sensitivity, long press",
  "studio.words.model":
    "speech recognition, transcription, accuracy, speed, download, Whisper, Parakeet, NVIDIA",
  "studio.words.graphics": "graphics card, GPU, processor, CPU, speed",
  "studio.words.cleanup":
    "AI, rewrite, correct, grammar, hesitations, filler words, writing and clean-up",
  "studio.words.textModel": "AI, LLM, Ollama, LM Studio, OpenRouter",
  "studio.words.aiTools":
    "MCP, assistant, Claude, Cursor, access, AI tools and devices",
  "studio.words.assistant": "ask, question, answer, AI, chat, agent",
  "studio.words.online": "cloud, internet, offline, local, privacy",
  "studio.words.recordings": "retention, history, storage, disk space, delete",
  "studio.words.setup": "backup, export, import, transfer, other computer",
  "studio.words.look": "appearance, dark, light, night, day, font, zoom, size",
  "studio.words.updates": "version, new, upgrade, release",
  "studio.words.report":
    "log, error, crash, bug, support, diagnostics, slow, notices",
  "studio.words.interface": "translation, French, English, display language",
  "studio.firstRun.card": "First steps",
  "studio.firstRun.card.hint":
    "Language, speech model, microphone and shortcut, one after the other, and a first dictation to try them.",
  "studio.firstRun.waits": "The first steps are not finished yet.",
  "studio.palette.last": "Used last",
  "studio.palette.actions": "Actions",
  "studio.palette.pages": "Pages",
  "studio.palette.best": "Best matches",
  "studio.palette.words": "Words and snippets",
  "studio.palette.recordings": "Recordings",
  "studio.palette.choice": "{name}: {value}",
  "studio.palette.changed": "{name}: {value}",
  "studio.palette.now": "In use",
  "studio.palette.quiet.on": "On",
  "studio.palette.quiet.off": "Off",
  "studio.palette.moreModels": "More models",
  "studio.palette.export": "Export the open text",
  "studio.palette.export.words": "save as a file, download, transcript",
  "studio.palette.back": "Back",
  "studio.palette.move": "choose",
  "studio.palette.run": "open",
  "studio.palette.esc": "Esc",
  "studio.palette.found.one": "{count} result",
  "studio.palette.found.other": "{count} results",
  "studio.palette.foundMore": "The best {count} results",
  "studio.palette.copied": "The last dictation is copied.",
  "studio.palette.dictate.words": "record, recording, start, stop, voice",
  "studio.palette.ask.words": "question, answer, voice, AI, chat",
  "studio.palette.askTyping": "Type a question to the assistant",
  "studio.palette.paste.words": "again, insert, clipboard",
  "studio.palette.paste.where": "in the app you used before",
  "studio.palette.undoCancel.words": "undo, restore, escape",
  "studio.palette.retryFailed.words": "again, retry, failed, error",
  "studio.palette.import.words": "Import words",
  "studio.palette.import.snippets": "Import snippets",
  "studio.palette.import.transcripts": "Import transcripts",
  "studio.palette.import.notes": "Add a folder of notes",
  "studio.palette.import.words.also":
    "file open csv json srt vtt txt list Wispr Flow OpenWhispr OpenFlow Otter Obsidian Markdown md",
  "studio.palette.cleanupNeedsModel":
    "The clean-up needs a text model. You can choose one here.",
  "studio.palette.setting": "Setting",
  "studio.firstRun.later": "Finish later",
  "studio.firstRun.later.toast":
    "You can go on at any time in the settings, under “Help”.",
  "studio.firstRun.done": "done",
  "studio.firstRun.percent": "{progress}%",
  "studio.firstRun.next": "Continue",
  "studio.firstRun.skip": "Skip for now",
  "studio.firstRun.finish": "Start using Sonolect",
  "studio.firstRun.open": "Go through the first steps",
  "studio.firstRun.again": "Go through them again",
  "studio.firstRun.resume": "Go on ({done} of {all} done)",
  "studio.firstRun.language.name": "Languages",
  "studio.firstRun.language.title": "Which languages do you use?",
  "studio.firstRun.language.text": "You can change both at any time.",
  "studio.firstRun.language.interface": "Sonolect is shown in",
  "studio.firstRun.language.spoken": "I dictate in",
  "studio.firstRun.language.single":
    "Sonolect only listens for {language}. That is the fastest and the most reliable.",
  "studio.firstRun.language.several":
    "Sonolect finds out by itself which of these you are speaking, also when you change after a short pause.",
  "studio.firstRun.language.none":
    "None chosen: Sonolect recognizes any language. It makes fewer mistakes when it knows yours.",
  "studio.firstRun.language.next":
    "In the next step, Sonolect suggests a speech model that hears the languages you speak.",
  "studio.firstRun.model.name": "Speech model",
  "studio.firstRun.model.title": "Choose a speech model",
  "studio.firstRun.model.text":
    "It turns your voice into text on this computer. It is downloaded once, then dictation works without internet.",
  "studio.firstRun.model.base": "Fast",
  "studio.firstRun.model.baseHint":
    "Answers soon on any computer. Makes the most mistakes.",
  "studio.firstRun.model.small": "Balanced",
  "studio.firstRun.model.smallHint":
    "More accurate, and still fine without a graphics card.",
  "studio.firstRun.model.parakeet": "Fast and accurate",
  "studio.firstRun.model.parakeetHint":
    "The best choice without a graphics card. Hears 25 European languages.",
  "studio.firstRun.model.large": "Accurate",
  "studio.firstRun.model.largeHint":
    "The best text. Quick with a graphics card, slow without one.",
  "studio.firstRun.model.best": "Recommended",
  "studio.firstRun.model.looking": "Looking at what this computer can do…",
  "studio.firstRun.model.whyMac": "A Mac runs the most accurate model quickly.",
  "studio.firstRun.model.whyCard":
    "Your graphics card ({card}) runs the most accurate model quickly.",
  "studio.firstRun.model.whyParakeet":
    "Speech is recognized on the processor here. The model “{model}” is made for that.",
  "studio.firstRun.model.whySmall":
    "Sonolect found no graphics card it can use. The balanced model suits your processor.",
  "studio.firstRun.model.whyBase":
    "Sonolect found no graphics card it can use. The fast model suits your processor best.",
  "studio.firstRun.model.download": "Download ({size})",
  "studio.firstRun.model.meanwhile": "You can go on meanwhile.",
  "studio.firstRun.model.ready": "The speech model is ready.",
  "studio.firstRun.model.failed": "The download did not work.",
  "studio.firstRun.microphone.title": "Can Sonolect hear you?",
  "studio.firstRun.microphone.text":
    "Choose your microphone, start the test and say a few words. Nothing is recorded.",
  "studio.firstRun.microphone.speak":
    "Say something: the bar should move with your voice.",
  "studio.firstRun.microphone.silent":
    "Nothing is heard yet. Is the microphone muted? If not, choose another one.",
  "studio.firstRun.microphone.works": "Sonolect hears you.",
  "studio.firstRun.shortcut.name": "Shortcut",
  "studio.firstRun.shortcut.title": "Try your shortcut",
  "studio.firstRun.shortcut.text":
    "Hold these keys while you speak, and let go when you are done. They work in every app.",
  "studio.firstRun.shortcut.press": "Press them now. Nothing is recorded here.",
  "studio.firstRun.shortcut.works": "The shortcut works.",
  "studio.firstRun.shortcut.taken": "Another app already uses these keys.",
  "studio.firstRun.shortcut.impossible":
    "These keys cannot be used on this computer.",
  "studio.firstRun.shortcut.change": "Use other keys",
  "studio.firstRun.shortcut.tap":
    "If you only tap them, Sonolect keeps listening until you press them again.",
  "studio.firstRun.shortcut.doubleTap":
    "If you tap them twice, Sonolect keeps listening until you press them again.",
  "studio.firstRun.practice.name": "First dictation",
  "studio.firstRun.practice.title": "Your first dictation",
  "studio.firstRun.practice.text":
    "Hold the keys, say the sentence below or anything else, and let go.",
  "studio.firstRun.practice.sentence":
    "“Hello, this is my first dictation with Sonolect.”",
  "studio.firstRun.practice.withoutKeys": "Start without the keys",
  "studio.firstRun.practice.field": "What you said",
  "studio.firstRun.practice.here": "Your words appear here.",
  "studio.firstRun.practice.listening":
    "Sonolect is listening. When you are done, let go of the keys or stop the dictation.",
  "studio.firstRun.practice.works": "It works.",
  "studio.firstRun.practice.took":
    "It works. The text was there {seconds} s after you stopped.",
  "studio.firstRun.practice.next":
    "In every other app, the text appears where your cursor is.",
  "studio.firstRun.practice.kept":
    "This dictation is in your library, like all others.",
  "studio.firstRun.options.name": "Preferences",
  "studio.firstRun.options.title": "The way you like it",
  "studio.firstRun.options.text":
    "Nothing has to be changed here. All of it is in the settings too.",
  "studio.firstRun.practice.nothing":
    "Nothing was heard. Try again, a little louder.",
  "studio.firstRun.practice.wait":
    "The speech model is still being downloaded. You can try as soon as it is there.",
  "studio.firstRun.practice.noModel":
    "A speech model is needed before you can dictate.",
  "studio.firstRun.practice.toModel": "Choose a speech model",
} as const;

export type LocaleKeys = keyof typeof en;
