import type { LocaleKeys } from "./en";

export const de: Partial<Record<LocaleKeys, string>> = {
  // Navigation
  "nav.transforms": "Umwandlungen",

  // Errors
  "error.micUnavailable": "Hier ist keine Mikrofonaufnahme möglich.",
  "error.mediaRecorderUnsupported":
    "MediaRecorder wird hier nicht unterstützt.",
  "error.recordingError": "Bei der Audioaufnahme ist ein Fehler aufgetreten.",
  "error.sendFailed":
    "Die Aufnahme konnte nicht an den Server gesendet werden.",
  "error.micPermissionDenied":
    "Der Zugriff auf das Mikrofon wurde verweigert, oder es ist nicht verfügbar.",

  // Studio shell
  "studio.nav.insights": "Statistik",
  "studio.nav.notes": "Notizen",
  "studio.library.filter": "Anzeigen",
  "studio.library.filterAll": "Alle",
  "studio.library.filterDictations": "Diktate",
  "studio.library.filterRecordings": "Aufnahmen",
  "studio.library.filterFiles": "Dateien",
  "studio.library.filterFavourites": "Favoriten",
  "studio.library.filterFailed": "Fehlgeschlagen",
  "studio.library.sort": "Sortieren nach",
  "studio.library.sortBest": "Beste Treffer zuerst",
  "studio.library.sortNewest": "Neueste zuerst",
  "studio.library.sortOldest": "Älteste zuerst",
  "studio.library.sortLongest": "Längste zuerst",
  "studio.library.kindDictation": "Diktat",
  "studio.library.kindRecording": "Aufnahme",
  "studio.library.kindFile": "Datei",
  "studio.library.kindImported": "Importiertes Transkript",
  "studio.library.kindComposed": "Text aus dem Editor",
  "studio.library.hasSummary": "mit Zusammenfassung",
  "studio.library.keys":
    "Mit den Pfeiltasten gehen Sie durch die Aufnahmen: Jede wird angezeigt, und Tab führt in sie hinein. Die Eingabetaste öffnet ihren Text im Editor, die Leertaste wählt sie aus, Entf löscht sie.",
  "studio.library.today": "Heute",
  "studio.library.yesterday": "Gestern",
  "studio.library.showMore": "Mehr anzeigen",
  "studio.library.showAll": "Alles anzeigen",
  "studio.library.emptyFilter": "Mit diesem Filter gibt es hier noch nichts.",
  "studio.library.select": "Aufnahme vom {date} auswählen",
  "studio.library.selection": "Ausgewählte Aufnahmen",
  "studio.library.selected.one": "{count} ausgewählt",
  "studio.library.selected.other": "{count} ausgewählt",
  "studio.library.selectAll.one": "Auswählen",
  "studio.library.selectAll.other": "Alle {count} auswählen",
  "studio.library.selectNone": "Auswahl aufheben",
  "studio.library.deleteSelected": "Auswahl löschen",
  "studio.library.deleted.one": "{count} Aufnahme in den Papierkorb gelegt.",
  "studio.library.deleted.other": "{count} Aufnahmen in den Papierkorb gelegt.",
  "studio.library.deletedEverywhere.one":
    "{count} Aufnahme hier in den Papierkorb gelegt und von Ihren anderen Geräten gelöscht.",
  "studio.library.deletedEverywhere.other":
    "{count} Aufnahmen hier in den Papierkorb gelegt und von Ihren anderen Geräten gelöscht.",
  "studio.library.notDeleted":
    "Einige Aufnahmen konnten nicht gelöscht werden. Bitte versuchen Sie es noch einmal.",
  "studio.library.favourite": "Favorit",
  "studio.library.nameIt": "Titel hinzufügen",
  "studio.library.rename": "Umbenennen",
  "studio.library.titleLabel": "Titel",
  "studio.library.titleSave": "Titel speichern",
  "studio.library.export": "Exportieren",
  "studio.library.exportAs": "Exportieren als",
  "studio.library.transcribeAgain": "Erneut transkribieren",
  "studio.library.retryModel": "Modell",
  "studio.library.retryUsual": "{name}, Ihr übliches Modell",
  "studio.library.retryUsualModel": "Ihr übliches Modell",
  "studio.library.retryOnline": "Online: {name}",
  "studio.library.retryStart": "Transkribieren",
  "studio.library.retryNote":
    "Das geschieht auf diesem Computer. Der jetzige Text bleibt erhalten.",
  "studio.library.retryNoLanguage":
    "Dieses Modell findet die Sprache selbst heraus.",
  "studio.library.retryOnlineNote":
    "Die Aufnahme wird an Ihren Erkennungsdienst gesendet. Der jetzige Text bleibt erhalten.",
  "studio.library.tookOver":
    "auf diesem Computer erledigt, der Erkennungsdienst hat nicht geantwortet",
  "studio.library.inEnglish": "vom Erkennungsmodell übersetzt",
  "studio.library.transcribed": "Aufnahme transkribiert.",
  "studio.library.transcribedAgain":
    "Erneut transkribiert. Der frühere Text steht unter „Vorher“.",
  "studio.library.transcribedSame":
    "Erneut transkribiert. Der Text ist derselbe.",
  "studio.tags.title": "Schlagwörter",
  "studio.tags.show": "Alles mit dem Schlagwort „{tag}“ zeigen",
  "studio.tags.remove": "Schlagwort „{tag}“ entfernen",
  "studio.tags.new": "Neues Schlagwort",
  "studio.tags.type": "Etwa ein Projekt oder eine Person",
  "studio.tags.full": "Mehr Schlagwörter passen hier nicht.",
  "studio.tags.add": "Hinzufügen",
  "studio.tags.addFirst": "Schlagwort hinzufügen",
  "studio.tags.change": "Schlagwörter ändern",
  "studio.tags.done": "Fertig",
  "studio.tags.suggested": "Vorhandene Schlagwörter",
  "studio.tags.notChanged":
    "Einige Aufnahmen konnten nicht geändert werden. Versuchen Sie es noch einmal.",
  "studio.tags.notFit.one":
    "„{tag}“ passte bei {count} Aufnahme nicht mehr: Sie hat schon {most} Schlagwörter.",
  "studio.tags.notFit.other":
    "„{tag}“ passte bei {count} Aufnahmen nicht mehr: Sie haben schon {most} Schlagwörter.",
  "studio.tags.none":
    "Noch keine Schlagwörter. Fügen Sie einer Aufnahme oder Notiz eines hinzu.",
  "studio.tags.all.one": "Alle {count} Schlagwörter",
  "studio.tags.all.other": "Alle {count} Schlagwörter",
  "studio.tags.manage": "Schlagwörter verwalten",
  "studio.tags.manageHint":
    "Eine Änderung gilt sofort überall, auch in Ihren Notizen.",
  "studio.tags.count.one": "{count}-mal",
  "studio.tags.count.other": "{count}-mal",
  "studio.tags.renameOne": "„{tag}“ umbenennen",
  "studio.tags.newName": "Neuer Name für „{tag}“",
  "studio.tags.save": "Speichern",
  "studio.tags.join": "Zusammenführen",
  "studio.tags.joinHint": "„{tag}“ gibt es schon. Aus beiden wird eines.",
  "studio.tags.removeOne": "„{tag}“ überall entfernen",
  "studio.tags.removeEverywhere": "Entfernen",
  "studio.tags.confirmRemove.one":
    "Schlagwort „{tag}“ von {count} Aufnahme oder Notiz entfernen? Die Aufnahme oder Notiz selbst bleibt.",
  "studio.tags.confirmRemove.other":
    "Schlagwort „{tag}“ von {count} Aufnahmen und Notizen entfernen? Sie selbst bleiben.",
  "studio.tags.renamed.one":
    "Das Schlagwort heißt jetzt „{tag}“, an {count} Stelle.",
  "studio.tags.renamed.other":
    "Das Schlagwort heißt jetzt „{tag}“, an {count} Stellen.",
  "studio.tags.removedAll.one":
    "Das Schlagwort „{tag}“ ist an {count} Stelle entfernt.",
  "studio.tags.removedAll.other":
    "Das Schlagwort „{tag}“ ist an {count} Stellen entfernt.",
  "studio.filters.title": "Filter",
  "studio.filters.active": "Aktive Filter",
  "studio.filters.remove": "Filter „{name}“ entfernen",
  "studio.filters.clear": "Alle entfernen",
  "studio.filters.app": "App",
  "studio.filters.anyApp": "Alle Apps",
  "studio.filters.anyLanguage": "Alle Sprachen",
  "studio.filters.time": "Zeit",
  "studio.filters.anyTime": "Jederzeit",
  "studio.filters.today": "Heute",
  "studio.filters.week": "Letzte 7 Tage",
  "studio.filters.month": "Letzte 30 Tage",
  "studio.filters.days": "Zwischen zwei Tagen",
  "studio.filters.firstDay": "Erster Tag",
  "studio.filters.lastDay": "Letzter Tag",
  "studio.filters.fromTo": "{from} bis {to}",
  "studio.filters.from": "Ab {date}",
  "studio.filters.until": "Bis {date}",
  "studio.trash.title": "Papierkorb",
  "studio.trash.toLibrary": "Zurück zur Bibliothek",
  "studio.trash.subtitle.one":
    "Was Sie löschen, bleibt {count} Tag hier. Danach ist es endgültig weg.",
  "studio.trash.subtitle.other":
    "Was Sie löschen, bleibt {count} Tage hier. Danach ist es endgültig weg.",
  "studio.trash.synced":
    "Ihre anderen Geräte löschen es sofort. Stellen Sie es hier wieder her, kommt es auch dort zurück.",
  "studio.trash.empty": "Papierkorb leeren",
  "studio.trash.nothing": "Der Papierkorb ist leer",
  "studio.trash.nothingHint": "Was Sie löschen, können Sie hier zurückholen.",
  "studio.trash.note": "Notiz",
  "studio.trash.left.one": "noch {count} Tag",
  "studio.trash.left.other": "noch {count} Tage",
  "studio.trash.restore": "Wiederherstellen",
  "studio.trash.restoreOne": "Wiederherstellen: {name}",
  "studio.trash.delete": "Jetzt löschen",
  "studio.trash.deleteOne": "Jetzt löschen: {name}",
  "studio.trash.confirmDelete":
    "Endgültig löschen? Das lässt sich nicht rückgängig machen.",
  "studio.trash.confirmEmpty.one":
    "{count} Eintrag endgültig löschen? Das lässt sich nicht rückgängig machen.",
  "studio.trash.confirmEmpty.other":
    "{count} Einträge endgültig löschen? Das lässt sich nicht rückgängig machen.",
  "studio.trash.back": "Es ist wieder in Ihrer Bibliothek.",
  "studio.trash.noteBack": "Es ist wieder bei Ihren Notizen.",
  "studio.trash.gone": "Endgültig gelöscht.",
  "studio.trash.emptied": "Der Papierkorb ist jetzt leer.",
  "studio.trash.failed":
    "Nicht alles konnte geändert werden. Versuchen Sie es noch einmal.",
  "studio.retry.ownLanguage": "Jede in ihrer Sprache",
  "studio.retry.waiting": "Wartet, bis sie an der Reihe ist",
  "studio.retry.dictationFirst": "Ihr Diktat hat Vorrang…",
  "studio.retry.cleaning": "Wird bereinigt…",
  "studio.retry.progress": "Fortschritt der Transkription",
  "studio.retry.of": "Aufnahme {number} von {all}",
  "studio.retry.stopAll": "Alle anhalten",
  "studio.retry.doneAll.one": "{count} Aufnahme neu transkribiert.",
  "studio.retry.doneAll.other": "{count} Aufnahmen neu transkribiert.",
  "studio.retry.changed.one": "{count} Text ist jetzt anders.",
  "studio.retry.changed.other": "{count} Texte sind jetzt anders.",
  "studio.compare.title": "Alter und neuer Text",
  "studio.compare.isNew": "Dieser Text ist neu.",
  "studio.compare.open": "Vergleichen",
  "studio.compare.old": "Alter Text",
  "studio.compare.new": "Neuer Text",
  "studio.compare.words.one": "{count} Wort ist anders.",
  "studio.compare.words.other": "{count} Wörter sind anders.",
  "studio.compare.onlySigns": "Nur Leerzeichen oder Satzzeichen sind anders.",
  "studio.compare.tooDifferent":
    "Die Texte haben zu wenig gemeinsam, um jede Änderung zu markieren.",
  "studio.compare.keepNew": "Neuen Text behalten",
  "studio.compare.keepOld": "Alten Text behalten",
  "studio.captureText.which": "Fassung des Textes",
  "studio.captureText.pasted": "Wie eingefügt",
  "studio.captureText.copied": "Wie kopiert",
  "studio.captureText.refined": "Bereinigt",
  "studio.captureText.said": "Wie gesprochen",
  "studio.captureText.previous": "Vorher",
  "studio.captureText.cleanedUp": "Von einem Textmodell bereinigt",
  "studio.captureText.byProgram": "Von Ihrem eigenen Programm geändert",
  "studio.captureText.more": "Alles anzeigen",
  "studio.captureText.less": "Weniger anzeigen",
  "studio.captureText.pasteAgain": "Noch einmal einfügen",
  "studio.captureText.pastedAgain":
    "In die App eingefügt, in der Sie zuvor waren.",
  "studio.captureText.onlyCopied":
    "Kopiert. Fügen Sie den Text dort ein, wo Sie ihn brauchen.",
  "studio.captureText.putBack": "Diesen Text wieder verwenden",
  "studio.captureText.putBackDone": "Der frühere Text ist wieder da.",
  "studio.insights.subtitle":
    "Auf diesem Computer gezählt. Es wird nichts gesendet.",
  "studio.insights.emptyTitle": "Noch keine Diktate.",
  "studio.insights.emptyBody":
    "Sobald Sie etwas diktiert haben, sehen Sie hier Ihre Wörter, Ihr Tempo und die gesparte Zeit.",
  "studio.insights.period": "Zeitraum",
  "studio.insights.period7": "7 Tage",
  "studio.insights.period30": "30 Tage",
  "studio.insights.period90": "90 Tage",
  "studio.insights.period365": "Jahr",
  "studio.insights.periodAll": "Alles",
  "studio.insights.words": "Wörter",
  "studio.insights.inDictations.one": "in {count} Diktat",
  "studio.insights.inDictations.other": "in {count} Diktaten",
  "studio.insights.speaking": "Sprechzeit",
  "studio.insights.perMinute": "{count} Wörter pro Minute",
  "studio.insights.tooLittle": "Zu kurz, um Ihr Tempo zu bestimmen",
  "studio.insights.saved": "Gesparte Zeit",
  "studio.insights.savedNote":
    "gegenüber dem Tippen mit {speed} Wörtern pro Minute",
  "studio.insights.streak": "Tage in Folge",
  "studio.insights.dayCount.one": "{count} Tag",
  "studio.insights.dayCount.other": "{count} Tage",
  "studio.insights.longestStreak.one": "längste Folge: {count} Tag",
  "studio.insights.longestStreak.other": "längste Folge: {count} Tage",
  "studio.insights.overTime": "Wörter im Zeitverlauf",
  "studio.insights.when": "Wann",
  "studio.insights.weekOf": "Woche vom {date}",
  "studio.insights.most": "Höchstens {count} Wörter",
  "studio.insights.wordCount.one": "{count} Wort",
  "studio.insights.wordCount.other": "{count} Wörter",
  "studio.insights.dictationCount.one": "{count} Diktat",
  "studio.insights.dictationCount.other": "{count} Diktate",
  "studio.insights.asTable": "Als Tabelle anzeigen",
  "studio.insights.byApp": "Nach App",
  "studio.insights.byLanguage": "Nach Sprache",
  "studio.insights.byWeekday": "Nach Wochentag",
  "studio.insights.byHour": "Nach Uhrzeit",
  "studio.insights.weekday": "Tag",
  "studio.insights.hour": "Stunde",
  "studio.insights.others": "Andere",
  "studio.insights.noApps": "Hier erscheinen die Apps, in die Sie diktieren.",
  "studio.insights.noLanguages":
    "Für diesen Zeitraum ist keine Sprache bekannt.",
  "studio.insights.languageUnknown.one":
    "Bei {count} weiteren Diktat ist die Sprache nicht bekannt.",
  "studio.insights.languageUnknown.other":
    "Bei {count} weiteren Diktaten ist die Sprache nicht bekannt.",
  "studio.insights.languageUntold":
    "Das verwendete Erkennungsmodell sagt nicht, welche Sprache es erkannt hat.",
  "studio.insights.appUnknown.one":
    "Bei {count} weiteren Diktat ist die App nicht bekannt.",
  "studio.insights.appUnknown.other":
    "Bei {count} weiteren Diktaten ist die App nicht bekannt.",
  "studio.insights.lookBack": "Rückblick",
  "studio.insights.topWords": "Wörter, die Sie oft sagen",
  "studio.insights.times.one": "{count} Mal",
  "studio.insights.times.other": "{count} Mal",
  "studio.insights.busiestDay": "Ihr aktivster Tag",
  "studio.insights.busiestHour": "Ihre aktivste Stunde",
  "studio.insights.fromTo": "{from} bis {to}",
  "studio.insights.longest": "Ihr längstes Diktat",
  "studio.insights.typing": "So schnell tippen Sie",
  "studio.insights.typingSpeed": "{count} Wörter pro Minute",
  "studio.insights.howCounted":
    "Gezählt wird jedes Diktat, das in Ihrer Bibliothek war, auch wenn es gelöscht ist. Meetings, Dateien und Notizen von anderen Geräten zählen nicht mit.",
  "studio.insights.weekBefore": "{count} in der Woche davor",
  "studio.insights.before": "{count} in den {days} Tagen davor",
  "studio.insights.stay":
    "Diese Zahlen bleiben, wenn Sie eine Aufnahme löschen. Sie enthalten keine Texte, keine Titel und keine Namen von Notizen, und sie verlassen diesen Computer nie.",
  "studio.insights.since": "Gezählt seit {date}.",
  "studio.insights.forget": "Zahlen entfernen",
  "studio.insights.confirmForget":
    "Alle diese Zahlen entfernen? Ihre Aufnahmen bleiben. Die Zählung beginnt von vorn.",
  "studio.insights.emptySince":
    "Die Zahlen wurden am {date} entfernt. Mit Ihrem nächsten Diktat beginnen sie von vorn.",
  "studio.notes.title": "Notizen",
  "studio.notes.new": "Neue Notiz",
  "studio.notes.search": "Ihre Notizen durchsuchen",
  "studio.notes.searchHint": "Ihre Notizen durchsuchen…",
  "studio.notes.noMatch": "Keine passenden Notizen",
  "studio.notes.format": "Format des Textes",
  "studio.notes.heading": "Überschrift",
  "studio.notes.bold": "Fett",
  "studio.notes.bullets": "Liste",
  "studio.notes.boxes": "Checkliste",
  "studio.notes.preview": "Vorschau",
  "studio.notes.link": "Öffnet {address} in Ihrem Browser",
  "studio.notes.versions": "Frühere Fassungen",
  "studio.notes.versions.none":
    "Von dieser Notiz gibt es noch keine frühere Fassung. Sonolect behält eine, wenn Sie eine Pause machen, und vor einer größeren Änderung.",
  "studio.notes.versions.off":
    "Frühere Fassungen werden nicht behalten, solange „Was von einem Diktat bleibt“ auf „Nichts“ steht.",
  "studio.notes.versions.text": "Die Notiz am {date}",
  "studio.notes.versions.back": "Zurückholen",
  "studio.notes.versions.close": "Zurück zur Notiz",
  "studio.notes.versions.done":
    "Die Notiz ist wieder wie am {date}. {keys} nimmt das zurück.",
  "studio.notes.notKept":
    "Die Notiz wurde nicht behalten, weil alles gelöscht wurde.",
  "studio.notes.openWindow": "Kleines Fenster öffnen",
  "studio.notes.pin": "Im Vordergrund halten",
  "studio.notes.list": "Ihre Notizen",
  "studio.notes.editor": "Geöffnete Notiz",
  "studio.notes.text": "Text der Notiz",
  "studio.notes.untitled": "Leere Notiz",
  "studio.notes.placeholder":
    "Schreiben Sie los, oder klicken Sie auf „Diktieren“, und sprechen Sie…",
  "studio.notes.dictate": "Diktieren",
  "studio.notes.stop": "Stopp",
  "studio.notes.copied": "Notiz kopiert.",
  "studio.notes.saveFile": "Als Datei speichern",
  "studio.notes.words.one": "{count} Wort",
  "studio.notes.words.other": "{count} Wörter",
  "studio.notes.kept":
    "Wird beim Schreiben gespeichert, nur auf diesem Computer.",
  "studio.notes.deleted": "„{name}“ wurde gelöscht.",
  "studio.notes.problem":
    "Ihre Notizen konnten nicht gespeichert oder gelesen werden: {detail}",
  "studio.notes.emptyTitle": "Noch keine Notizen.",
  "studio.notes.emptyBody":
    "Eine Notiz gehört nur Ihnen: Sie bleibt auf diesem Computer.",
  "studio.notes.folder": "Ordner hinzufügen",
  "studio.notes.folder.effect":
    "Kopiert die Markdown-Dateien eines Ordners und seiner Unterordner in Ihre Notizen, zum Beispiel aus Obsidian.",
  "studio.notes.folder.looking": "Der Ordner wird durchgesehen…",
  "studio.notes.folder.card": "Notizen aus einem Ordner",
  "studio.notes.folder.title": "Notizen in „{name}“",
  "studio.notes.folder.found.one": "{count} Notiz gefunden",
  "studio.notes.folder.found.other": "{count} Notizen gefunden",
  "studio.notes.folder.there.one": "{count} schon hier",
  "studio.notes.folder.there.other": "{count} schon hier",
  "studio.notes.folder.others.one": "{count} andere Datei",
  "studio.notes.folder.others.other": "{count} andere Dateien",
  "studio.notes.folder.hint":
    "Sie werden kopiert. Der Ordner bleibt, wie er ist, und spätere Änderungen darin kommen nicht hierher.",
  "studio.notes.folder.none": "In diesem Ordner sind keine Markdown-Dateien.",
  "studio.notes.folder.all": "Sie sind alle schon hier.",
  "studio.notes.folder.add.one": "{count} Notiz hinzufügen",
  "studio.notes.folder.add.other": "{count} Notizen hinzufügen",
  "studio.notes.folder.adding": "{done} von {count}",
  "studio.notes.folder.added.one": "{count} Notiz hinzugefügt",
  "studio.notes.folder.added.other": "{count} Notizen hinzugefügt",
  "studio.notes.folder.left.one": "{count} nicht angesehen",
  "studio.notes.folder.left.other": "{count} nicht angesehen",
  "studio.notes.folder.leftOut.one": "{count} ausgelassen",
  "studio.notes.folder.leftOut.other": "{count} ausgelassen",
  "studio.notes.folder.why.link":
    "ist eine Verknüpfung. Verknüpfungen wird nicht gefolgt.",
  "studio.notes.folder.why.hidden": "ist ein versteckter Ordner.",
  "studio.notes.folder.why.long": "ist zu lang für eine Notiz.",
  "studio.notes.folder.why.many":
    "ist eine zu viel. Es kommen 5.000 Notizen auf einmal.",
  "studio.notes.folder.why.failed":
    "konnte nicht gelesen oder gespeichert werden.",
  "studio.notes.folder.more": "und {count} weitere",
  "native.spokenTooShort":
    "Diese Worte sind zu kurz: Auch andere würden ein Diktat starten.",
  "native.spokenTooLong": "Diese Worte sind zu lang.",
  "native.pictureGone":
    "Das Bild ist nicht mehr da. Machen Sie es noch einmal.",
  "native.pictureFailed": "Das Bild konnte nicht gemacht werden.",
  "native.pictureMinimised":
    "Dieses Fenster ist minimiert, darin ist also nichts zu sehen.",
  "native.pictureHangs": "Diese App antwortet gerade nicht.",
  "native.pictureHides": "Diese App lässt kein Bild ihres Fensters zu.",
  "native.pictureWindows": "Bilder vom Bildschirm gibt es nur unter Windows.",
  "native.noEarlierText": "Zu dieser Aufnahme gibt es keinen früheren Text.",
  "native.update.connection":
    "Das Update konnte nicht geladen werden. Prüfen Sie die Internetverbindung, und versuchen Sie es noch einmal.",
  "native.update.computer":
    "Die neueste Version wird für diesen Computer nicht angeboten.",
  "native.update.signature":
    "Das Update ist nicht mit dem Schlüssel von Sonolect signiert und wurde deshalb verworfen.",
  "native.update.other": "Das Update konnte nicht vorbereitet werden.",
  "native.update.looking": "Sonolect sucht bereits nach einem Update.",
  "native.update.none": "Es gibt kein Update zu installieren.",
  "native.noteTooLong": "Diese Notiz ist zu lang zum Speichern.",
  "studio.nav.home": "Start",
  "studio.nav.transcribe": "Transkribieren",
  "studio.nav.speech": "Vorlesen",
  "studio.nav.library": "Bibliothek",
  "studio.nav.dictionary": "Wörterbuch",
  "studio.nav.snippets": "Textbausteine",
  "studio.nav.models": "Modelle & Stimmen",
  "studio.nav.settings": "Einstellungen",
  "studio.group.workspace": "Arbeitsbereich",
  "studio.group.create": "Erstellen",
  "studio.group.words": "So schreiben Sie",
  "studio.version": "Version",
  "studio.quickNav.label": "Schnellsuche",
  "studio.quickNav.find": "Seite, Einstellung, Aktion oder Aufnahme finden",
  "studio.quickNav.placeholder": "Was möchten Sie tun?",
  "studio.quickNav.close": "Schließen",
  "studio.quickNav.empty": "Nichts gefunden zu „{query}“.",
  "studio.dock.listening": "Hört zu…",
  "studio.dock.starting": "Gleich geht es los…",
  "studio.dock.processing": "Wird verarbeitet…",
  "studio.dock.error": "Bei der Aufnahme gab es ein Problem",
  "studio.dock.ready": "Ihr Text ist fertig",
  "studio.dock.added": "Zum offenen Text hinzugefügt.",
  "studio.dock.newText": "Neuen Text damit beginnen",
  "studio.dock.stop": "Stopp",
  "studio.dock.cancel": "Abbrechen",
  "studio.dock.dismiss": "Schließen",
  "studio.damaged.words": "Ihr Wörterbuch konnte nicht gelesen werden",
  "studio.damaged.words.part":
    "Einige Ihrer Wörter konnten nicht gelesen werden",
  "studio.damaged.snippets": "Ihre Textbausteine konnten nicht gelesen werden",
  "studio.damaged.snippets.part":
    "Einige Ihrer Textbausteine konnten nicht gelesen werden",
  "studio.damaged.settings": "Ihre Einstellungen konnten nicht gelesen werden",
  "studio.damaged.hint":
    "Was gespeichert war, ist beschädigt. Darum beginnt die Liste leer.",
  "studio.damaged.part.hint": "Was beschädigt ist, wurde ausgelassen.",
  "studio.damaged.settings.hint":
    "Was gespeichert war, ist beschädigt. Umwandlungen, Regeln für Apps und andere Einstellungen sind darum wie am Anfang.",
  "studio.damaged.shortcuts": "Ihre Tastenkürzel konnten nicht gelesen werden",
  "studio.damaged.shortcuts.hint": "Die Tastenkürzel sind wie am Anfang.",
  "studio.damaged.noRoom":
    "Für eine Kopie ist kein Platz. Was Sie hier ändern, wird erst gespeichert, wenn Sie diesen Hinweis schließen. Speichern Sie darum zuerst eine Datei.",
  "studio.damaged.kept":
    "Eine Kopie bleibt erhalten, bis Sie diesen Hinweis schließen.",
  "studio.damaged.save": "Kopie als Datei speichern",
  "studio.damaged.backup": "Sicherung einlesen",
  "studio.damaged.dismissed": "Die beschädigte Kopie ist gelöscht.",
  "studio.dictation.new": "Neues Diktat",
  "studio.dictation.start": "Diktat starten",
  "studio.dictation.stop": "Diktat beenden",
  "studio.mode.label": "Art der Verarbeitung",
  "studio.mode.local": "Nur lokal",
  "studio.mode.cloud": "Cloud aktiviert",
  "studio.mode.localHint":
    "Ihre Aufnahmen bleiben auf diesem Gerät, solange Sie keine Online-Verarbeitung wählen.",
  "studio.mode.cloudHint":
    "Online-Anfragen laufen über den Anbieter und den API-Schlüssel, die Sie gewählt haben.",
  "studio.common.copy": "Kopieren",
  "studio.common.delete": "Löschen",
  "studio.common.refresh": "Aktualisieren",
  "studio.common.undo": "Rückgängig",
  "studio.common.redo": "Wiederholen",
  "studio.common.language": "Sprache",
  "studio.common.working": "Moment…",
  "studio.common.saving": "Wird gespeichert…",

  // Studio overview
  "studio.signal.listening": "Hört zu",
  "studio.signal.ready": "Bereit",
  "studio.signal.meta": "16 kHz · mono · auf dem Gerät",
  "studio.signal.metaHigh": "48 kHz · Stereo, wenn verfügbar · auf dem Gerät",
  "studio.signal.formatHigh": "48 kHz · Stereo, wenn verfügbar",
  "studio.overview.statRecordings": "Aufnahmen",
  "studio.overview.statWords": "Erfasste Wörter",
  "studio.overview.statRetry": "Bereit für einen neuen Versuch",
  "studio.overview.recent": "Letzte Aufnahmen",
  "studio.home.console": "Diktat",
  "studio.home.hold": "{keys} gedrückt halten und sprechen",
  "studio.home.press": "{keys} drücken und sprechen",
  "studio.home.noKeys": "Zurzeit funktioniert kein Kurzbefehl",
  "studio.home.keys": "Tasten ändern",
  "studio.home.file": "Datei transkribieren",
  "studio.home.call": "Anruf aufnehmen",
  "studio.home.listen": "Text anhören",
  "studio.home.note": "Notiz schreiben",
  "studio.home.ask": "Assistenten fragen",
  "studio.home.all": "Alle ansehen",
  "studio.home.week": "Letzte 7 Tage",
  "studio.home.weekWords": "diktierte Wörter",
  "studio.home.weekSaved": "gegenüber dem Tippen gespart",
  "studio.home.insights": "Alle Statistiken",
  "studio.home.retry": "Fehlgeschlagene zeigen",
  "studio.path.mic": "Mikrofon",
  "studio.path.mic.default": "Standard des Systems",
  "studio.path.mic.away": "{name} ist nicht angeschlossen",
  "studio.path.mic.blocked": "Vom System nicht erlaubt",
  "studio.path.language": "Sprache",
  "studio.path.language.auto": "Automatisch",
  "studio.path.translated": "Übersetzung: {language}",
  "studio.path.translated.waits": "Übersetzung: noch nicht möglich",
  "studio.path.model.here": "Erkennungsmodelle auf diesem Computer",
  "studio.path.model.own": "Eigene Datei",
  "studio.path.model.none": "Noch keines",
  "studio.path.model.unset": "Noch kein Modell gewählt",
  "studio.path.model.service":
    "{service} hört Ihre Diktate, mit dem Modell {model}. Beides ändern Sie unter „Modelle & Stimmen“.",
  "studio.path.model.noService":
    "Für {service} ist noch kein Modell gewählt, daher kann kein Diktat erkannt werden. Wählen Sie eines unter „Modelle & Stimmen“.",
  "studio.path.here": "Auf diesem Computer",
  "studio.path.online": "Im Internet",
  "studio.path.writing.own": "Eigene Regeln",
  "studio.path.cleanup": "KI-Bereinigung: {level}",
  "studio.path.cleanup.waits": "KI-Bereinigung: noch nicht möglich",
  "studio.path.paste.auto": "Von selbst",
  "studio.path.paste.copy": "Nur kopiert",
  "studio.path.paste.start": "Fenster vom Anfang",
  "studio.path.paste.current": "Fenster im Vordergrund",
  "studio.path.more": "Mehr Einstellungen: {page}",
  "studio.overview.empty": "Hier erscheint Ihre erste Aufnahme.",

  // Studio transcribe
  "studio.transcribe.subtitle":
    "Nehmen Sie Ihre Stimme auf, importieren Sie Audio, oder arbeiten Sie an Ihrem nächsten Entwurf.",
  "studio.transcribe.import": "Audio importieren",
  "studio.transcribe.yourTranscript": "Ihr Transkript",
  "studio.transcribe.editorLabel": "Transkript bearbeiten",
  "studio.transcribe.placeholder":
    "Hier erscheinen Ihre Worte. Sie können auch einfach tippen…",
  "studio.transcribe.words.one": "{count} Wort",
  "studio.transcribe.words.other": "{count} Wörter",
  "studio.transcribe.stopRecording": "Aufnahme beenden",
  "studio.transcribe.record": "Text durch Aufnehmen ergänzen",
  "studio.transcribe.copied": "Transkript kopiert.",
  "studio.transcribe.copyBlocked":
    "Das Kopieren wurde verhindert. Markieren Sie den Text, um ihn selbst zu kopieren.",
  "studio.transcribe.exportFormat": "Exportformat",
  "studio.transcribe.export": "Transkript exportieren",
  "studio.transcribe.exportTitle": "Sonolect-Transkript",
  "studio.transcribe.previewNotice":
    "Browser-Vorschau. Sie können hier Text schreiben, bearbeiten und exportieren. Zum Aufnehmen und Transkribieren brauchen Sie die Desktop-App von Sonolect.",
  "studio.transcribe.previewImport":
    "Die Browser-Vorschau kann keine Audiodateien transkribieren. Öffnen Sie diese Datei in der Desktop-App von Sonolect. Es wurde nichts gesendet.",
  "studio.export.txt": "Nur Text (.txt)",
  "studio.export.md": "Markdown (.md)",
  "studio.export.srt": "Untertitel (.srt)",
  "studio.export.vtt": "Web-Untertitel (.vtt)",
  "studio.export.json": "JSON mit Zeitangaben (.json)",
  "studio.transcribe.fileTooLarge":
    "Wählen Sie eine Audiodatei mit weniger als 25 MB und höchstens drei Minuten.",
  "studio.transcribe.notReady": "Die Transkription ist noch nicht bereit.",
  "studio.transcribe.saved": "Audio transkribiert und gespeichert.",
  "studio.transcribe.noSpeech": "Es wurde keine Sprache erkannt.",
  "studio.transcribe.recognition": "Erkennung",
  "studio.transcribe.polishTitle": "Ein wenig Feinschliff",
  "studio.transcribe.polishBody":
    "Wendet Ihr Wörterbuch und eine zurückhaltende lokale Formatierung an.",
  "studio.transcribe.cleanLocal": "Lokal bereinigen",
  "studio.transcribe.refineOnline": "Mit einem Online-Modell verfeinern",
  "studio.transcribe.instruction": "Anweisung für die Bearbeitung",
  "studio.transcribe.defaultInstruction":
    "Formuliere das klar und knapp, ohne den Sinn zu verändern.",
  "studio.transcribe.previewEdit": "Vorschau der Online-Bearbeitung",
  "studio.transcribe.editParts":
    "Dieser Text ist lang: Er wird nacheinander in {count} Teilen gesendet, und jeder Teil wird für sich umgeschrieben. Eine Anweisung für den ganzen Text, etwa eine Zusammenfassung, funktioniert dann nicht.",
  "studio.transcribe.editOlder":
    "Ihr Text hat sich seitdem geändert. Dieser Vorschlag passt nicht mehr dazu.",
  "studio.transcribe.chooseModel": "Modell zum Bearbeiten wählen →",
  "studio.transcribe.reviewTitle": "Vorgeschlagene Änderung prüfen",
  "studio.transcribe.apply": "Änderung übernehmen",
  "studio.transcribe.keep": "Original behalten",

  // Studio text to speech
  "studio.speech.subtitle":
    "Öffnen Sie ein Buch oder ein Dokument, oder fügen Sie einen Text ein, und lesen Sie mit, während eine Stimme vorliest.",
  "studio.speech.download": "{format} herunterladen",
  "studio.reader.documents": "Ihre Dokumente",
  "studio.reader.libraryLoading": "Ihre Dokumente werden geladen…",
  "studio.reader.emptyTitle": "Buch oder Dokument öffnen",
  "studio.reader.emptyBody":
    "Text, Word, PDF oder EPUB, bis zum ganzen Buch. Sonolect merkt sich, wo Sie aufgehört haben.",
  "studio.reader.chooseFile": "Datei auswählen",
  "studio.reader.pasteText": "Text einfügen",
  "studio.reader.localNote":
    "Mit einer lokalen Stimme bleibt Ihr Text auf diesem Computer.",
  "studio.reader.start": "Starten",
  "studio.reader.continue": "Fortsetzen",
  "studio.reader.again": "Erneut anhören",
  "studio.reader.opening": "Wird geöffnet…",
  "studio.reader.readingNow": "Läuft gerade",
  "studio.reader.percentRead": "{percent} gelesen",
  "studio.reader.rename": "{title} umbenennen",
  "studio.reader.renameShort": "Umbenennen",
  "studio.reader.newTitle": "Neuer Titel",
  "studio.reader.save": "Speichern",
  "studio.reader.delete": "{title} löschen",
  "studio.reader.deleteShort": "Löschen",
  "studio.reader.confirmDelete":
    "„{title}“ aus Ihren Dokumenten entfernen? Ihre Originaldatei bleibt unverändert.",
  "studio.reader.cancel": "Abbrechen",
  "studio.reader.close": "Schließen",
  "studio.reader.dismiss": "Meldung schließen",
  "studio.reader.tryAgain": "Noch einmal",
  "studio.reader.format.paste": "Eingefügt",
  "studio.reader.format.text": "Text",
  "studio.reader.format.markdown": "Markdown",
  "studio.reader.format.docx": "Word",
  "studio.reader.format.pdf": "PDF",
  "studio.reader.format.epub": "EPUB",
  "studio.reader.import.reading": "Dokument wird gelesen…",
  "studio.reader.import.cleaning": "Kapitel und Absätze werden gesucht…",
  "studio.reader.import.saving": "Wird zu Ihren Dokumenten hinzugefügt…",
  "studio.reader.pastedText": "Eingefügter Text",
  "studio.reader.pasteTitle": "Text einfügen",
  "studio.reader.pasteLabel": "Text zum Vorlesen",
  "studio.reader.pastePlaceholder":
    "Fügen Sie einen Artikel, einen Brief oder mehrere Kapitel ein…",
  "studio.reader.pasteName": "Titel (optional)",
  "studio.reader.characters.one": "{count} Zeichen",
  "studio.reader.characters.other": "{count} Zeichen",
  "studio.reader.addText": "Zum Vorlesen öffnen",
  "studio.reader.adding": "Wird hinzugefügt…",
  "studio.reader.passwordTitle": "Diese Datei hat ein Passwort",
  "studio.reader.password": "Passwort",
  "studio.reader.openFile": "Datei öffnen",
  "studio.reader.warning.pages.one":
    "{count} Seite enthält keinen Text und wird nicht vorgelesen.",
  "studio.reader.warning.pages.other":
    "{count} Seiten enthalten keinen Text und werden nicht vorgelesen.",
  "studio.reader.warning.parts.one":
    "{count} Teil dieses Dokuments konnte nicht gelesen werden.",
  "studio.reader.warning.parts.other":
    "{count} Teile dieses Dokuments konnten nicht gelesen werden.",
  "studio.reader.library": "Dokumente",
  "studio.reader.backToLibrary": "Zurück zu Ihren Dokumenten",
  "studio.reader.text": "Text des Dokuments",
  "studio.reader.enterHint": "Mit der Eingabetaste wird ab hier vorgelesen.",
  "studio.reader.notRead": "Diese Anmerkung wird nicht vorgelesen.",
  "studio.reader.chapters": "Kapitel",
  "studio.reader.untitledChapter": "Ohne Titel",
  "studio.reader.chapterRead": "Gelesen",
  "studio.reader.chapterOf": "Kapitel {number} von {total}",
  "studio.reader.page": "Seite {page}",
  "studio.reader.backToVoice": "Zurück zur Stimme",
  "studio.reader.readFromHere": "Ab hier vorlesen",
  "studio.reader.display": "Text und Tastatur",
  "studio.reader.textSize": "Textgröße",
  "studio.reader.smallerText": "Kleinerer Text",
  "studio.reader.largerText": "Größerer Text",
  "studio.reader.follow": "Mit der Stimme scrollen",
  "studio.reader.keys": "Tastatur",
  "studio.reader.key.space": "Leertaste",
  "studio.reader.key.arrows": "← →",
  "studio.reader.key.shiftArrows": "Umschalt + ← →",
  "studio.reader.key.controlArrows": "Strg + ← →",
  "studio.reader.key.controlUpDown": "Strg + ↑ ↓",
  "studio.reader.key.enter": "Eingabe",
  "studio.reader.key.angles": "< >",
  "studio.reader.key.r": "R",
  "studio.reader.keyDoes.toggle": "Start oder Pause",
  "studio.reader.keyDoes.sentence": "Vorheriger oder nächster Satz",
  "studio.reader.keyDoes.paragraph": "Vorheriger oder nächster Absatz",
  "studio.reader.keyDoes.chapter": "Vorheriges oder nächstes Kapitel",
  "studio.reader.keyDoes.move": "Durch die Absätze gehen",
  "studio.reader.keyDoes.readHere": "Ab diesem Absatz vorlesen",
  "studio.reader.keyDoes.speed": "Langsamer oder schneller",
  "studio.reader.keyDoes.back": "Zurück zur Stimme",
  "studio.reader.player": "Wiedergabe",
  "studio.reader.play": "Abspielen",
  "studio.reader.pause": "Pause",
  "studio.reader.previousSentence": "Vorheriger Satz",
  "studio.reader.nextSentence": "Nächster Satz",
  "studio.reader.previousParagraph": "Vorheriger Absatz",
  "studio.reader.nextParagraph": "Nächster Absatz",
  "studio.reader.progress": "Stelle im Dokument",
  "studio.reader.state.ready": "Bereit",
  "studio.reader.state.preparing": "Stimme wird vorbereitet…",
  "studio.reader.state.playing": "Läuft",
  "studio.reader.state.paused": "Pausiert",
  "studio.reader.state.waiting":
    "Einen Moment… Die Stimme spricht gleich weiter.",
  "studio.reader.state.ended": "Fertig",
  "studio.reader.state.error": "Gestoppt",
  "studio.reader.endReached": "Sie haben das Ende erreicht.",
  "studio.reader.sentenceFailed":
    "Dieser Satz konnte nicht vorgelesen werden. Ihre Stelle im Text ist gespeichert.",
  "studio.reader.skip": "Überspringen",
  "studio.reader.timeLeft.hours": "Noch {hours} h {minutes} min",
  "studio.reader.timeLeft.minutes.one": "Noch {count} min",
  "studio.reader.timeLeft.minutes.other": "Noch {count} min",
  "studio.reader.timeLeft.soon": "Weniger als eine Minute übrig",
  "studio.reader.speed": "Tempo",
  "studio.reader.speedButton": "Tempo und Lautstärke, {speed}",
  "studio.reader.slower": "Langsamer",
  "studio.reader.faster": "Schneller",
  "studio.reader.volume": "Lautstärke",
  "studio.reader.sleep.title": "Einschlaftimer",
  "studio.reader.sleep.minutes": "In {minutes} min",
  "studio.reader.sleep.chapter": "Am Ende des Kapitels",
  "studio.reader.sleep.off": "Timer ausschalten",
  "studio.reader.sleep.in.one": "Stoppt in {count} min",
  "studio.reader.sleep.in.other": "Stoppt in {count} min",
  "studio.reader.openReader": "{title} öffnen",
  "studio.reader.closeReader": "Beenden und schließen",
  "studio.reader.exportFormat": "Audio",
  "studio.reader.exportHint":
    "Speichert das ganze Dokument als Audiodatei im Ordner „Downloads“",
  "studio.reader.exporting": "Audio wird gespeichert: {percent}",
  "studio.reader.exported": "Audio in „Downloads“ gespeichert",
  "studio.reader.exportedWithout.one":
    "Audio in „Downloads“ gespeichert. Die Stimme konnte {count} Satz nicht sprechen: An seiner Stelle ist Stille.",
  "studio.reader.exportedWithout.other":
    "Audio in „Downloads“ gespeichert. Die Stimme konnte {count} Sätze nicht sprechen: An ihrer Stelle ist Stille.",
  "studio.reader.voices": "Stimmen",
  "studio.reader.voiceButton": "Stimme: {name}",
  "studio.reader.noVoice": "Keine Stimme",
  "studio.reader.voicesLoading": "Die Stimmen dieses Computers werden gesucht…",
  "studio.reader.voicesNone": "Dieser Computer hat keine Stimme zum Vorlesen.",
  "studio.reader.engine.natural": "Natürlich",
  "studio.reader.engine.system": "System",
  "studio.reader.engine.online": "Online",
  "studio.reader.otherLanguage": "Andere",
  "studio.reader.documentLanguage": "Sprache dieses Dokuments",
  "studio.reader.languageUnknown": "Unbekannt",
  "studio.reader.listen": "Anhören",
  "studio.reader.stop": "Stopp",
  "studio.reader.sample": "Hörprobe von {name} anhören",
  "studio.reader.stopSample": "Hörprobe von {name} beenden",
  "studio.reader.use": "Verwenden",
  "studio.reader.useVoice": "{name} verwenden",
  "studio.reader.inUse": "In Gebrauch",
  "studio.reader.download": "Herunterladen",
  "studio.reader.toDownload": "{size} zum Herunterladen",
  "studio.reader.downloadVoice": "{name} herunterladen, {size}",
  "studio.reader.downloadThisVoice": "Stimme herunterladen",
  "studio.reader.downloading":
    "Stimme wird heruntergeladen: {done} von {total}",
  "studio.reader.voiceNotInstalled":
    "Für dieses Dokument ist keine Stimme bereit. Laden Sie einmalig eine herunter ({size}), und hören Sie dann offline zu.",
  "studio.reader.voiceMissing": "Für dieses Dokument ist keine Stimme bereit.",
  "studio.reader.voiceLanguageNone":
    "Auf diesem Computer ist keine Stimme für {language} installiert.",
  "studio.reader.voiceInstead": "Bis dahin liest die Stimme {name} vor.",
  "studio.reader.addVoice":
    "Fügen Sie in den Einstellungen zur Sprachausgabe Ihres Systems eine hinzu.",
  "studio.reader.addVoiceWindows":
    "Um eine hinzuzufügen, öffnen Sie die Windows-Einstellungen und dort „Zeit und Sprache > Spracherkennung > Stimmen verwalten > Stimmen hinzufügen“.",
  "studio.reader.otherVoice": "Andere Stimme wählen",
  "studio.reader.removeVoices": "Natürliche Stimmen entfernen",
  "studio.reader.confirmRemoveVoices":
    "Alle natürlichen Stimmen von diesem Computer entfernen? Die Stimmen Ihres Systems bleiben erhalten.",
  "studio.reader.voiceCredit":
    "Natürliche Stimmen: Kyutai Pocket TTS, CC BY 4.0 (creativecommons.org/licenses/by/4.0). Die Stimme Alba ist von Alba MacKenna, CC BY 4.0. Die natürlichen Stimmen laufen auf diesem Computer.",
  "studio.reader.voiceRules":
    "Es ist verboten, die natürlichen Stimmen zu rechtswidrigen, schädlichen oder täuschenden Zwecken zu verwenden: die Stimme einer Person ohne deren eindeutige und rechtmäßige Einwilligung nachzuahmen oder zu klonen, falsche Informationen oder Fake News zu verbreiten oder betrügerische Anrufe zu tätigen, erzeugten Ton als Aufnahme echter Personen oder Ereignisse auszugeben oder Inhalte zu erstellen, die diffamierend, beleidigend, belästigend, diskriminierend oder hasserfüllt sind oder die Privatsphäre einer Person verletzen (huggingface.co/kyutai/pocket-tts).",
  "studio.reader.onlineVoices": "Online-Stimmen",
  "studio.reader.onlineWarning":
    "Bei einer Online-Stimme verlässt der vorgelesene Text dieses Gerät: Er wird an OpenRouter gesendet.",
  "studio.reader.onlineNote": "Online-Stimme: Der Text verlässt dieses Gerät.",
  "studio.reader.chooseOnlineModel": "Online-Modell wählen",
  "studio.reader.onlineVoiceName": "Name der Stimme, wie ihn das Modell angibt",
  "reader.problem.empty":
    "Dieses Dokument enthält keinen Text zum Vorlesen. Wählen Sie ein anderes.",
  "reader.problem.tooLarge":
    "Dieses Dokument ist zu groß. Teilen Sie es in kleinere Dateien auf, oder fügen Sie den Teil ein, den Sie hören möchten.",
  "reader.problem.unsupported":
    "Diese Art von Datei kann nicht gelesen werden. Wählen Sie eine Text-, Word-, PDF- oder EPUB-Datei.",
  "reader.problem.legacyWord":
    "Alte Word-Dateien (.doc) werden nicht unterstützt. Speichern Sie das Dokument als .docx, und versuchen Sie es noch einmal.",
  "reader.problem.damaged":
    "Diese Datei ist beschädigt oder unvollständig. Besorgen Sie sich eine andere Kopie, und versuchen Sie es noch einmal.",
  "reader.problem.passwordNeeded":
    "Diese Datei ist durch ein Passwort geschützt. Geben Sie es ein, um die Datei zu öffnen.",
  "reader.problem.passwordWrong":
    "Das ist nicht das richtige Passwort. Versuchen Sie es noch einmal.",
  "reader.problem.scannedPdf":
    "Dieses PDF enthält Bilder und keinen Text. Deshalb kann es noch nicht vorgelesen werden. Wählen Sie eine Fassung mit Text.",
  "reader.problem.protected":
    "Diese Datei ist geschützt und kann hier nicht geöffnet werden. Wählen Sie eine Kopie ohne Schutz.",
  "reader.problem.pdfUnavailable":
    "PDF-Dateien können auf diesem System nicht geöffnet werden. Fügen Sie stattdessen den Text ein.",
  "reader.problem.cancelled":
    "Der Import wurde abgebrochen. Wählen Sie die Datei noch einmal aus, um von vorn zu beginnen.",
  "reader.problem.noVoice":
    "Keine Stimme auf diesem Computer spricht die Sprache dieses Dokuments. Wählen Sie eine andere Stimme, oder fügen Sie Ihrem System eine hinzu.",
  "reader.problem.badSpeech":
    "Der Ton, den die Stimme geliefert hat, ist nicht lesbar.",
  "reader.problem.sound":
    "Der Ton zu diesem Satz konnte nicht abgespielt werden.",
  "reader.problem.exportVoice":
    "Mit einer Online-Stimme ist kein Export möglich. Wählen Sie eine Stimme dieses Computers.",
  "native.readerTooLong":
    "Dieses Dokument ist länger als 20 Millionen Zeichen.",
  "native.readerTooManyBlocks": "Dieses Dokument hat mehr als 500.000 Absätze.",
  "native.readerLibraryFull":
    "In Ihrer Bibliothek sind bereits 500 Dokumente: Löschen Sie eines, bevor Sie ein weiteres hinzufügen.",
  "native.readerTitle": "Wählen Sie einen Titel mit 1 bis 300 Zeichen.",
  "native.readerNoText": "Dieses Dokument enthält keinen Text zum Vorlesen.",
  "native.readerLanguage": "Wählen Sie eine gültige Sprache.",
  "native.readerInvalid":
    "Dieses Dokument konnte nicht gespeichert werden, weil sein Inhalt ungültig ist.",
  "native.readerPosition": "Diese Stelle gibt es im Dokument nicht.",
  "native.readerGone": "Dieses Dokument ist nicht mehr in Ihrer Bibliothek.",
  "native.readerDamaged":
    "Dieses Dokument ist beschädigt und kann nicht geöffnet werden: Importieren Sie es noch einmal.",
  "native.readerNotSaved": "Dieses Dokument konnte nicht gespeichert werden.",
  "native.readerNotOpened": "Dieses Dokument konnte nicht geöffnet werden.",
  "native.readerNotListed": "Ihre Dokumente konnten nicht aufgelistet werden.",
  "native.readerNotDeleted": "Dieses Dokument konnte nicht gelöscht werden.",
  "native.readerNotPurged":
    "Einige Dokumente Ihrer Bibliothek konnten nicht gelöscht werden.",
  "native.readerVoiceGone":
    "Diese Stimme des Systems ist nicht mehr installiert. Wählen Sie eine andere Stimme.",
  "native.readerCancelled": "Das Vorlesen wurde abgebrochen.",
  "native.readerDownloadCancelled":
    "Das Herunterladen der Stimme wurde abgebrochen.",
  "native.readerExportCancelled": "Der Export wurde abgebrochen.",
  "native.readerDownloadRunning":
    "Es wird bereits eine Stimme heruntergeladen.",
  "native.readerExportRunning": "Es läuft bereits ein Export.",
  "native.readerVoiceUnknown":
    "Diese Stimme gibt es nicht. Wählen Sie eine andere Stimme.",
  "native.readerNotSaid":
    "Diese Stimme konnte einen Satz nicht vorlesen. Versuchen Sie es noch einmal, oder wählen Sie eine andere Stimme.",
  "native.readerVoiceLanguage":
    "Diese Stimme kann Texte in dieser Sprache nicht vorlesen. Wählen Sie eine andere Stimme.",
  "native.readerVoicesNotOffered":
    "Die natürlichen Stimmen sind noch nicht verfügbar.",
  "native.readerVoiceStopped":
    "Die Stimme ist ausgefallen. Versuchen Sie es noch einmal.",
  "native.readerTextTooLong":
    "Dieser Text ist zu lang, um auf einmal vorgelesen zu werden.",
  "native.readerNothing": "In diesem Text gibt es nichts vorzulesen.",
  "native.readerVoicesNotRemoved":
    "Die heruntergeladenen Stimmen konnten nicht gelöscht werden.",
  "native.readerAudioNotSaved":
    "Die Audiodatei konnte nicht im Ordner „Downloads“ gespeichert werden.",
  "native.readerVoiceNotInstalled":
    "Diese Stimme ist nicht installiert. Laden Sie sie zuerst herunter.",
  "native.readerVoiceDamaged":
    "Diese Stimme konnte nicht geladen werden. Entfernen Sie die heruntergeladenen Stimmen, und laden Sie sie noch einmal herunter.",
  "native.readerDownloadOffline":
    "Der Download-Server ist nicht erreichbar. Prüfen Sie Ihre Internetverbindung, und versuchen Sie es noch einmal.",
  "native.readerDownloadInterrupted":
    "Das Herunterladen wurde unterbrochen. Versuchen Sie es noch einmal: Es geht dort weiter, wo es aufgehört hat.",
  "native.readerVoiceFolder": "Ungültiger Modellordner",
  "native.readerDiskFull":
    "Auf dem Laufwerk ist nicht genug Speicherplatz für diesen Download frei.",
  "native.readerSystemVoiceStart":
    "Lokales Vorlesen konnte nicht gestartet werden ({label}): {detail}",
  "native.readerSystemVoiceTimeout":
    "Lokales Vorlesen hat zu lange gedauert ({label}).",
  "native.readerSystemVoiceError":
    "Lokales Vorlesen ist fehlgeschlagen ({label}): {detail}",
  "native.readerSystemVoiceFailed":
    "Lokales Vorlesen ist fehlgeschlagen ({label}).",
  "native.readerSystemVoiceSound":
    "Der Ton der Stimme konnte nicht gelesen werden: {detail}",
  "studio.library.title": "Ihre Aufnahmen",
  "studio.library.searchLabel": "Gespeicherte Aufnahmen durchsuchen",
  "studio.library.searchPlaceholder": "Aufnahmen durchsuchen…",
  "studio.library.noMatch": "Keine passenden Aufnahmen",
  "studio.library.emptyTitle": "Ein neuer Anfang.",
  "studio.library.tryOther": "Versuchen Sie es mit einem anderen Wort.",
  "studio.library.emptyBody":
    "Ihre Aufnahmen erscheinen hier, sobald Sie in der Desktop-App diktieren oder Audio importieren.",
  "studio.library.createFirst": "Erste Aufnahme erstellen",
  "studio.transcripts.import": "Transkripte importieren",
  "studio.transcripts.import.effect":
    "Text, Markdown, Untertitel (SRT, VTT) und JSON, aus Sonolect und anderen Apps",
  "studio.transcripts.preview": "Hinzuzufügende Transkripte",
  "studio.transcripts.files.one": "{count} Datei",
  "studio.transcripts.files.other": "{count} Dateien",
  "studio.transcripts.found.one": "{count} Transkript",
  "studio.transcripts.found.other": "{count} Transkripte",
  "studio.transcripts.add.one": "{count} Transkript hinzufügen",
  "studio.transcripts.add.other": "{count} Transkripte hinzufügen",
  "studio.transcripts.added.one":
    "{count} Transkript wurde zu Ihrer Bibliothek hinzugefügt.",
  "studio.transcripts.added.other":
    "{count} Transkripte wurden zu Ihrer Bibliothek hinzugefügt.",
  "studio.transcripts.dateOfFile": "{date} (Datum der Datei)",
  "studio.transcripts.speakers.one": "{count} Sprecher",
  "studio.transcripts.speakers.other": "{count} Sprecher",
  "studio.transcripts.noTimes": "ohne Zeitangaben",
  "studio.transcripts.problem.empty": "ist leer.",
  "studio.transcripts.problem.unknown":
    "enthält kein Transkript, das Sonolect lesen kann.",
  "studio.transcripts.problem.long": "ist zu lang für die Bibliothek.",
  "studio.transcripts.problem.unreadable": "konnte nicht gelesen werden.",
  "studio.library.retryNeeded": "Neuer Versuch nötig",
  "studio.library.savedOnDevice": "Auf dem Gerät gespeichert",
  "studio.library.noTranscript": "Noch kein Transkript.",
  "studio.library.openEditor": "Zum Bearbeiten öffnen →",
  "studio.library.copyBlocked": "Das Kopieren wurde verhindert.",
  "studio.library.transcribing": "Wird transkribiert…",

  // Studio dictionary and snippets
  "studio.vocab.count.one": "{count} Eintrag · lokal gespeichert",
  "studio.vocab.count.other": "{count} Einträge · lokal gespeichert",
  "studio.vocab.deleteLabel": "{name} löschen",
  "studio.vocab.empty": "Noch keine Einträge. Fügen Sie oben den ersten hinzu.",
  "studio.vocab.save": "Änderungen speichern",
  "studio.vocab.cancelEdit": "Bearbeitung abbrechen",
  "studio.vocab.editLabel": "{name} bearbeiten",
  "studio.vocab.search": "Diese Liste durchsuchen",
  "studio.vocab.noMatch": "Ihre Suche ergab keine Treffer.",
  "studio.dictionary.subtitle":
    "Namen, Orte und Begriffe, auf die die Spracherkennung achten soll, und wie sie geschrieben werden.",
  "studio.dictionary.only":
    "Namen, Orte und Begriffe, und wie sie geschrieben werden.",
  "studio.dictionary.spokenLabel": "Oft verstanden als (optional)",
  "studio.dictionary.spokenPlaceholder": "Was stattdessen erscheint",
  "studio.dictionary.replacementLabel": "Wort oder Name",
  "studio.dictionary.replacementPlaceholder": "So soll es geschrieben werden",
  "studio.dictionary.hint":
    "Meist genügt das Wort allein. Erscheint trotzdem etwas anderes, bearbeiten Sie den Eintrag, und tragen Sie es nach.",
  "studio.dictionary.noListening":
    "Dem verwendeten Erkennungsmodell lässt sich nicht sagen, welche Wörter es erwarten soll. Fügen Sie hinzu, was statt Ihres Wortes erscheint: Sonolect ersetzt es dann in Ihren Diktaten. In Aufnahmen und Dateien geschieht das mit „{clean}“ auf der Seite „{page}“.",
  "studio.dictionary.heardAs": "auch bei {forms}",
  "studio.dictionary.form": "„{form}“",
  "studio.dictionary.removeForm": "„{form}“ entfernen",
  "studio.dictionary.oneMoreForm": "Noch eine",
  "studio.dictionary.files":
    "Mehrere Formen werden mit einem Komma getrennt. „Importieren“ liest auch eine einfache Liste, eine Tabelle und die Wörterbücher von Wispr Flow, OpenFlow und OpenWhispr.",
  "studio.dictionary.column.word": "Was geschrieben werden soll",
  "studio.dictionary.column.heard": "Was stattdessen verstanden wird",
  "studio.dictionary.add": "Wort hinzufügen",
  "studio.dictionary.listTitle": "Persönliches Wörterbuch",
  "studio.snippets.subtitle":
    "Sagen Sie ein paar Worte, und Sie erhalten einen ganzen Text: eine Adresse, einen Link, eine Antwort, die Sie oft geben.",
  "studio.snippets.triggerLabel": "Wenn Sie sagen",
  "studio.snippets.triggerPlaceholder": "meine E-Mail-Adresse",
  "studio.snippets.bodyLabel": "Einzufügender Text",
  "studio.snippets.bodyPlaceholder": "Ihr Text zum Wiederverwenden",
  "studio.snippets.add": "Textbaustein hinzufügen",
  "studio.snippets.listTitle": "Ihre Textbausteine",
  "studio.snippets.files":
    "„Importieren“ liest auch die Textbausteine von Wispr Flow und eine Tabelle mit zwei Spalten.",
  "studio.snippets.column.trigger": "Was Sie sagen",
  "studio.snippets.column.body": "Was geschrieben wird",
  "studio.snippets.hint":
    "Wählen Sie Worte, die Sie sonst nicht sagen: Sonolect ersetzt sie überall, wo Sie sie sagen. Der Text wird genau so eingefügt, wie er hier steht.",
  "studio.spoken.title": "Beim Diktieren sagen",
  "studio.spoken.subtitle":
    "Das funktioniert in jedem Diktat. Machen Sie davor und danach eine kurze Pause.",
  "studio.spoken.newLine": "„Neue Zeile“",
  "studio.spoken.newLine.effect": "Springt in die nächste Zeile",
  "studio.spoken.newParagraph": "„Neuer Absatz“",
  "studio.spoken.newParagraph.effect": "Lässt eine Leerzeile",
  "studio.spoken.scratch": "„Streich das“",
  "studio.spoken.scratch.effect": "Entfernt den letzten Satz",
  "studio.spoken.pressEnter": "„Drücke Enter“",
  "studio.spoken.pressEnter.effect":
    "Drückt die Eingabetaste, wenn Sie ein Diktat mit diesen Worten beenden, zum Beispiel um eine Nachricht zu senden. In einem Terminal wird damit der Befehl ausgeführt.",

  // Studio settings and privacy
  "studio.settings.whisperTitle": "Erkennungsmodell",
  "studio.settings.whisperMeta":
    "Whisper von OpenAI und Parakeet von NVIDIA, auf diesem Computer",
  "studio.settings.whisperPresetLabel": "Modellauswahl",
  "studio.settings.whisperPresetBase": "Schnell: Base Q8_0 (82 MB)",
  "studio.settings.whisperPresetSmall":
    "Ausgewogen: Small Q8_0 · FR / EN / AR (264 MB)",
  "studio.settings.whisperPresetTurbo":
    "Genau: Large v3 Turbo Q5_0 · FR / EN / AR (574 MB)",
  "studio.settings.parakeetPreset": "Schnell und genau: Parakeet v3 (416 MB)",
  "studio.settings.whisperUseInstalled": "Dieses Modell verwenden",
  "studio.settings.whisperSwitched": "Lokales Erkennungsmodell geändert.",
  "studio.settings.modelInUse": "Lokales Modell in Gebrauch: {model}",
  "studio.settings.modelSlow":
    "Auf dem Prozessor braucht dieses Modell für jeden Satz mehrere Sekunden. „{model}“ antwortet in weniger als einer Sekunde.",
  "studio.speechModels.parakeetLimits":
    "Es findet die Sprache selbst heraus: Sie lässt sich nicht vorgeben. Welche Wörter es erwarten soll, lässt sich ihm nicht sagen, und französische Zahlen schreibt es oft in Worten. Ihr Wörterbuch und die Einstellung „{digits}“ berichtigen das danach: in Diktaten von selbst, in Aufnahmen und Dateien mit „{clean}“.",
  "studio.speechModels.parakeetCredit":
    "Von NVIDIA, Lizenz CC BY 4.0 (creativecommons.org/licenses/by/4.0). Umgewandelt und verkleinert von ggml-org.",
  "studio.speechModels.unheard": "Es erkennt nicht: {languages}.",
  "studio.speechModels.unheardInUse":
    "Das verwendete Erkennungsmodell erkennt nicht: {languages}. Ein anderes Modell kann es.",
  "studio.speechModels.needsLarger":
    "Das verwendete Erkennungsmodell macht viele Fehler in: {languages}. Ein größeres macht deutlich weniger.",
  "studio.speechModels.weak":
    "Selbst die größten Erkennungsmodelle machen viele Fehler in: {languages}.",
  "studio.speechModels.findsLanguage":
    "Das verwendete Erkennungsmodell findet die Sprache selbst heraus. Ihre Wahl gilt hier nur für das, was danach mit dem Text geschieht.",
  "studio.settings.graphicsLabel": "Transkribieren mit",
  "studio.settings.graphicsProcessor": "Nur Prozessor",
  "studio.settings.graphicsPreparing":
    "Das Modell wird dort geladen. Beim ersten Mal kann das 15 Sekunden dauern.",
  "studio.settings.graphicsFailed":
    "Diese Grafikkarte konnte das Modell nicht ausführen. Sonolect nutzt deshalb bis zum nächsten Start den Prozessor.",
  "studio.settings.graphicsNoRoom":
    "Diese Grafikkarte hat zu wenig freien Speicher für das Modell. Sonolect nutzt deshalb den Prozessor und versucht es vor jeder Aufnahme erneut.",
  "studio.settings.graphicsStopped":
    "Die Grafikkarte hat die Spracherkennung zweimal zum Absturz gebracht. Deshalb nutzt Sonolect jetzt den Prozessor.",
  "studio.settings.graphicsRetry": "Noch einmal mit der Grafikkarte versuchen",
  "studio.settings.graphicsRestart":
    "Um es noch einmal mit der Grafikkarte zu versuchen, beenden Sie Sonolect über das Symbol neben der Uhr, und öffnen Sie es wieder.",
  "studio.settings.modelMissing":
    "Installieren Sie einmal ein Modell, und diktieren Sie dann ohne Internetverbindung.",
  "studio.modelNow.title": "Jetzt im Speicher",
  "studio.modelNow.none": "Kein Erkennungsmodell. Das nächste Diktat lädt es.",
  "studio.modelNow.loading": "{model} wird gerade geladen.",
  "studio.modelNow.preparing":
    "Die Grafikkarte wird für {model} vorbereitet. Das kann eine halbe Minute dauern und ist nur einmal nötig.",
  "studio.modelNow.onCard": "{model}, auf der Grafikkarte",
  "studio.modelNow.onProcessor": "{model}, auf dem Prozessor",
  "studio.modelNow.free": "Speicher freigeben",
  "studio.settings.downloading": "{progress}\u00a0% heruntergeladen",
  "studio.settings.install": "Lokales Modell installieren",
  "studio.settings.modelDownloaded":
    "Modell heruntergeladen und Prüfsumme bestätigt. Sie können es offline verwenden.",
  "studio.settings.existingModel": "Vorhandenes Modell verwenden",
  "studio.modelDownload.label": "Download des Modells „{model}“",
  "studio.modelDownload.amount": "{done} von {total}",
  "studio.modelDownload.paused": "Angehalten: {amount}",
  "studio.modelDownload.waiting": "wartet auf die Verbindung…",
  "studio.modelDownload.soon": "noch unter einer Minute",
  "studio.modelDownload.minutes.one": "noch etwa {count} min",
  "studio.modelDownload.minutes.other": "noch etwa {count} min",
  "studio.modelDownload.pause": "Pause",
  "studio.modelDownload.continue": "Fortsetzen",
  "studio.modelDownload.cancel": "Abbrechen",
  "studio.modelDownload.remove": "Modell „{model}“ entfernen",
  "studio.modelDownload.confirmRemove":
    "Das Modell „{model}“ von diesem Computer entfernen? Das gibt {size} frei. Sie können es jederzeit wieder herunterladen.",
  "studio.modelDownload.removed": "Das Modell „{model}“ wurde entfernt.",
  "studio.modelDownload.ownKind": "Erkennungsmodell",
  "studio.modelDownload.ownHint":
    "Eine Modelldatei von Whisper oder Parakeet für whisper.cpp (.bin), die schon auf diesem Computer liegt.",
  "studio.settings.interfaceLanguage": "Sprache der Oberfläche",
  "studio.settings.dictationLanguage": "Diktatsprache",
  "studio.settings.languageAuto": "Automatisch erkennen",
  "studio.languages.well": "Gut erkannt",
  "studio.languages.poorly": "Mit vielen Fehlern",
  "studio.languages.barely": "Kaum erkannt",
  "studio.languages.unmeasured": "Nicht gemessen",
  "studio.languages.find": "Sprache suchen",
  "studio.languages.found.one": "{count} Sprache gefunden",
  "studio.languages.found.other": "{count} Sprachen gefunden",
  "studio.languages.notFound": "Keine Sprache heißt so.",
  "studio.settings.modeHint":
    "„Nur lokal“ verhindert, dass Audio und Text online verarbeitet werden. Modelllisten abrufen und Modelle herunterladen sind getrennte Aktionen.",
  "studio.settings.shortcutsTitle": "Tastenkürzel zum Diktieren",
  "studio.shortcuts.more": "Weitere Tastenkürzel",
  "studio.settings.shortcutToggle": "Aufnahme ein/aus",
  "studio.settings.shortcutHold": "Zum Sprechen gedrückt halten",
  "studio.settings.shortcutNav": "Schnellsuche",
  "studio.settings.shortcutCancel": "Diktat abbrechen",
  "studio.settings.shortcutChange": "Ändern",
  "studio.settings.shortcutCancelEdit": "Abbrechen",
  "studio.settings.shortcutPressKeys": "Tasten drücken…",
  "studio.settings.shortcutReset": "Standard wiederherstellen",
  "studio.settings.shortcutNeedModifier":
    "Nehmen Sie Strg/Cmd, Alt oder Umschalt dazu (oder eine Funktionstaste F1–F24).",
  "studio.settings.shortcutConflict":
    "Dieses Tastenkürzel wird schon für „{action}“ verwendet. Wählen Sie eine andere Kombination.",
  "studio.settings.shortcutSaved": "Tastenkürzel geändert.",
  "studio.settings.shortcutResetDone":
    "Tastenkürzel auf den Standard zurückgesetzt.",
  "studio.settings.bubbleTitle": "Sprechblase",
  "studio.settings.bubbleHint":
    "Drücken Sie {toggle} (oder halten Sie {hold} gedrückt) in einer beliebigen App. Eine schwebende Sprechblase zeigt, dass Sonolect zuhört. Danach wird Ihr Text an der Schreibmarke eingefügt. Ein Klick auf die Sprechblase startet oder beendet das Diktat, {cancel} bricht es ab, ein Rechtsklick öffnet ihr Menü.",
  "studio.settings.bubbleShow": "Sprechblase anzeigen",
  "studio.settings.bubbleAlways": "Immer (klein, wenn nichts läuft)",
  "studio.settings.bubbleDictating": "Nur beim Diktieren",
  "studio.settings.bubbleOff": "Aus",
  "studio.settings.bubbleText": "Wörter, während Sie sprechen",
  "studio.settings.bubbleTextOff": "Nicht anzeigen",
  "studio.settings.bubbleTextLine": "Eine Zeile",
  "studio.settings.bubbleTextPanel": "Drei Zeilen",
  "studio.settings.bubbleTextHint":
    "Mit einer Grafikkarte oder mit dem Modell „{model}“ erscheinen die Wörter etwa eine Sekunde, nachdem Sie sie gesagt haben. Sonst erscheinen sie bei jeder Pause.",
  "studio.settings.storageHint":
    "Aufnahmen können bis zu vier Stunden dauern und bleiben so lange auf diesem Gerät, wie Sie oben festlegen. API-Schlüssel liegen in der Anmeldeinformationsverwaltung von Windows.",
  "studio.settings.previewNotice":
    "Das ist die Browser-Vorschau. Modelle installieren und Sprache lokal erkennen kann nur die Desktop-App von Sonolect.",
  "studio.privacy.title": "Gespeicherte Aufnahmen",
  "studio.privacy.everything": "Alles löschen",
  "studio.privacy.subtitle":
    "Bei „Nur lokal“ verlassen Aufnahmen und Transkripte dieses Gerät nie.",
  "studio.privacy.keep": "Aufnahmen behalten",
  "studio.privacy.deleteAll": "Alle meine Daten löschen",
  "studio.privacy.deleting": "Wird gelöscht…",
  "studio.privacy.deleteAllHint":
    "Löscht Aufnahmen, Transkripte, den Inhalt des Papierkorbs, die Zahlen der Statistik, Ihr Wörterbuch und Ihre Textbausteine, Ihre Dokumente zum Vorlesen, gespeicherte API-Schlüssel und Einstellungen. Heruntergeladene Erkennungsmodelle und Vorlesestimmen bleiben erhalten.",
  "studio.privacy.confirmDeleteAll":
    "Alle Ihre Aufnahmen, Transkripte, den Inhalt des Papierkorbs, die Zahlen der Statistik, das Wörterbuch, Textbausteine, Dokumente zum Vorlesen, gespeicherte API-Schlüssel und Einstellungen von diesem Gerät löschen? Das lässt sich nicht rückgängig machen.",
  "studio.privacy.partialFailure":
    "Einige Daten konnten nicht gelöscht werden: {problems}",
  "studio.privacy.keptForever":
    "Aufnahmen bleiben erhalten, bis Sie sie löschen.",
  "studio.privacy.savedPreview": "Gespeichert. Das gilt in der Desktop-App.",
  "studio.privacy.savedDeleted.one":
    "Gespeichert. {count} Aufnahme gelöscht, die älter war als {period}.",
  "studio.privacy.savedDeleted.other":
    "Gespeichert. {count} Aufnahmen gelöscht, die älter waren als {period}.",
  "studio.privacy.savedAuto":
    "Gespeichert. Aufnahmen, die älter sind als {period}, werden automatisch gelöscht.",
  "studio.privacy.sound": "Audio behalten",
  "studio.privacy.soundAsText": "So lange wie den Text",
  "studio.privacy.soundStays": "Das Audio bleibt so lange wie der Text.",
  "studio.privacy.soundSaved":
    "Gespeichert. Von Aufnahmen, die älter als {period} sind, bleibt nur der Text.",
  "studio.privacy.confirmSound.one":
    "Audio {period} lang behalten? {count} ältere Aufnahme verliert jetzt ihr Audio und behält ihren Text. Das lässt sich nicht rückgängig machen.",
  "studio.privacy.confirmSound.other":
    "Audio {period} lang behalten? {count} ältere Aufnahmen verlieren jetzt ihr Audio und behalten ihren Text. Das lässt sich nicht rückgängig machen.",
  "studio.privacy.confirmSoundUnknown":
    "Audio {period} lang behalten? Ältere Aufnahmen verlieren jetzt ihr Audio und behalten ihren Text. Das lässt sich nicht rückgängig machen.",
  "studio.privacy.confirmRetention.one":
    "Aufnahmen {period} lang behalten? Damit wird jetzt {count} ältere Aufnahme von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen.",
  "studio.privacy.confirmRetention.other":
    "Aufnahmen {period} lang behalten? Damit werden jetzt {count} ältere Aufnahmen von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen.",
  "studio.privacy.confirmRetentionUnknown":
    "Aufnahmen {period} lang behalten? Ältere Aufnahmen werden jetzt von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen.",
  "studio.retention.forever": "Bis ich sie lösche",
  "studio.retention.days.one": "{count} Tag",
  "studio.retention.days.other": "{count} Tage",

  // Note sync between devices
  "studio.sync.title": "Synchronisierung zwischen Geräten",
  "studio.sync.subtitle":
    "Ihre Notizen auf all Ihren Geräten, Ende-zu-Ende-verschlüsselt: Der Synchronisierungsserver speichert sie, kann sie aber nicht lesen.",
  "studio.sync.server": "Synchronisierungsserver: {server}",
  "studio.sync.audioStays":
    "Aufnahmen bleiben auf dem Gerät, das sie gemacht hat. Nur die Notizen werden synchronisiert.",
  "studio.sync.offState": "Die Synchronisierung ist aus.",
  "studio.sync.onState": "Die Synchronisierung ist an.",
  "studio.sync.turnOn": "Synchronisierung einschalten",
  "studio.sync.turningOn": "Wird eingeschaltet…",
  "studio.sync.join": "Mit einem Code beitreten",
  "studio.sync.joinLabel": "Synchronisierungscode von Ihrem anderen Gerät",
  "studio.sync.joinSubmit": "Beitreten",
  "studio.sync.joining": "Beitritt läuft…",
  "studio.sync.cancel": "Abbrechen",
  "studio.sync.warning":
    "Wer beitritt, teilt jede Notiz mit allen, die diesen Code haben.",
  "studio.sync.lastSync": "Zuletzt synchronisiert: {time}.",
  "studio.sync.neverSynced": "Noch nicht synchronisiert.",
  "studio.sync.syncing": "Wird synchronisiert…",
  "studio.sync.syncNow": "Jetzt synchronisieren",
  "studio.sync.showCode": "Code anzeigen",
  "studio.sync.hideCode": "Code ausblenden",
  "studio.sync.codeHint":
    "Scannen Sie diesen QR-Code auf Ihrem Telefon mit Sonolect (Settings, Sync, Scan code), nicht mit der Kamera-App. Wählen Sie auf einem anderen Computer „Mit einem Code beitreten“, und geben Sie den Code ein.",
  "studio.sync.codeLabel": "Synchronisierungscode",
  "studio.sync.qrLabel": "QR-Code zum Beitreten",
  "studio.sync.turnOff": "Synchronisierung ausschalten",
  "studio.sync.turnOffQuestion":
    "Synchronisierung auf diesem Gerät ausschalten?",
  "studio.sync.keepServer": "Kopie auf dem Server behalten",
  "studio.sync.keepServerHint":
    "Ihre anderen Geräte synchronisieren weiter. Dieses Gerät kann mit dem Code wieder beitreten.",
  "studio.sync.deleteServer": "Kopie auf dem Server löschen",
  "studio.sync.deleteServerHint":
    "Ihre anderen Geräte sehen „Diese Synchronisierung wurde gelöscht“ und schalten die Synchronisierung aus. Jedes Gerät behält seine Notizen.",
  "studio.sync.turningOff": "Wird ausgeschaltet…",
  "studio.sync.notesKept": "Ihre Notizen bleiben auf diesem Gerät.",
  "studio.sync.error.unauthorized":
    "Der Server akzeptiert diesen Synchronisierungsschlüssel nicht.",
  "studio.sync.error.deleted": "Diese Synchronisierung wurde gelöscht.",
  "studio.sync.error.tooLarge": "Eine Notiz ist zu groß zum Synchronisieren.",
  "studio.sync.error.server":
    "Die Synchronisierung ist gerade nicht verfügbar.",
  "studio.sync.error.offline":
    "Offline. Notizen werden synchronisiert, sobald Sie wieder online sind.",
  "studio.sync.notice.quota":
    "Der Speicher für die Synchronisierung ist voll. Löschen Sie Notizen, um neue zu synchronisieren.",
  "studio.sync.notice.newerSchema":
    "Aktualisieren Sie Sonolect, um alle Notizen zu synchronisieren.",
  "studio.sync.pairing.invalid":
    "Das ist kein Synchronisierungscode von Sonolect.",
  "studio.sync.pairing.version":
    "Aktualisieren Sie Sonolect, um diesen Code zu verwenden.",
  "studio.sync.pairing.length": "Prüfen Sie den Code: Er hat 56 Zeichen.",
  "studio.sync.pairing.typo": "Ein Zeichen ist falsch.",
  "studio.sync.preview":
    "Die Synchronisierung funktioniert in der installierten App.",
  "studio.sync.deleteAllHint":
    "Die Synchronisierung wird auf diesem Gerät ebenfalls ausgeschaltet.",
  "studio.sync.deleteAllServer":
    "Die Synchronisierung ist an. Auch die Kopie Ihrer Notizen auf dem Server löschen? „OK“ löscht sie: Ihre anderen Geräte schalten die Synchronisierung aus und behalten ihre Notizen. „Abbrechen“ behält sie für diese Geräte.",

  // Studio models and providers
  "studio.task.stt": "Sprache in Text",
  "studio.task.tts": "Text in Sprache",
  "studio.task.text": "Textbearbeitung",
  "studio.models.tabProviders": "Dienste im Internet",
  "studio.models.where": "Wer Ihre Diktate hört",
  "studio.models.onlineEdit":
    "Online bearbeiten, auf der Seite „Transkribieren“",
  "studio.models.provider": "Anbieter",
  "studio.models.providerFor": "Anbieter für {task}",
  "studio.models.model": "Modell",
  "studio.models.modelFor": "Modell für {task}",
  "studio.models.localHint":
    "Ihr installiertes Erkennungsmodell läuft auf diesem Computer.",
  "studio.models.localTtsHint":
    "Die Sprachausgabe Ihres Betriebssystems läuft offline auf diesem Computer.",
  "studio.models.choose": "Passendes Modell wählen",
  "studio.models.savedSelection": "{model} · gespeicherte Auswahl",
  "studio.models.loading": "Modelle werden geladen…",
  "studio.models.loadCatalog": "Aktuelle Modellliste laden",
  "studio.models.catalogHint.stt":
    "Laden Sie die aktuelle Liste, um Modelle zu sehen, die Sprache in Text umwandeln. Beim Laden werden weder Audio noch Text gesendet.",
  "studio.models.catalogHint.tts":
    "Laden Sie die aktuelle Liste, um Modelle zu sehen, die Text vorlesen. Beim Laden werden weder Audio noch Text gesendet.",
  "studio.models.catalogHint.text":
    "Laden Sie die aktuelle Liste, um Modelle zu sehen, die Text bearbeiten. Beim Laden werden weder Audio noch Text gesendet.",
  "studio.models.routerTagline": "Ein Schlüssel, viele Modelle",
  "studio.models.zenTagline": "Modelle für durchdachte Textbearbeitung",
  "studio.models.keySaved": "Schlüssel gespeichert",
  "studio.models.noKey": "Kein Schlüssel gespeichert",
  "studio.models.noSpeech": "Keine eigenen Sprachfunktionen",
  "studio.models.apiKey": "API-Schlüssel",
  "studio.models.replaceKey":
    "Neuen Schlüssel einfügen, um den gespeicherten zu ersetzen",
  "studio.models.pasteKey": "Ihren Schlüssel für {provider} einfügen",
  "studio.models.saveKey": "Schlüssel speichern",
  "studio.models.keyNote":
    "Liegt in der Anmeldeinformationsverwaltung von Windows. Nie in den Einstellungen des Browsers.",
  "studio.models.browse": "Modelle ansehen",
  "studio.models.removeKey": "Gespeicherten Schlüssel entfernen",
  "studio.models.previewNotice":
    "Browser-Vorschau. Die lokale Erkennung läuft in der Desktop-App von Sonolect. API-Schlüssel für Online-Modelle lassen sich vorerst nur in der Windows-App speichern.",
  "studio.models.localTitle": "Lieber lokal?",
  "studio.models.localBody":
    "Das Erkennungsmodell läuft auf Ihrem Computer. Kein API-Schlüssel. Kein Konto. Kein Hochladen von Audio.",
  "studio.models.manageLocal": "Lokales Modell verwalten",
  "studio.models.controlTitle": "Sie behalten die Kontrolle",
  "studio.models.controlBody":
    "Ein neuer Schlüssel ändert nichts an der Art der Verarbeitung. Audio und Text gehen nur online, wenn Sie die Cloud-Verarbeitung wählen.",
  "studio.models.workflowBody":
    "Jede Aufgabe kann ein anderes Modell verwenden.",
  "studio.models.privateDefault": "Von Anfang an privat",
  "studio.models.filtered":
    "Die Modelle sind nach den Angaben des Anbieters gefiltert.",
  "studio.models.zenNotice":
    "OpenCode Zen steht für die Textbearbeitung bereit. Eigene Modelle zum Erkennen oder Vorlesen bietet es derzeit nicht an.",
  "studio.speechModel.hint":
    "Hier wird aus Ihrer Stimme Text. Läuft das auf diesem Computer, verlässt ihn nichts. Für einen Erkennungsdienst brauchen Sie einen eigenen Schlüssel.",
  "studio.speechModel.another": "Anderes Modell…",
  "studio.speechModel.name": "Name des Modells",
  "studio.speechModel.address.hint":
    "Jeder Server, der Aufnahmen so annimmt wie OpenAI. Speaches läuft meist unter http://127.0.0.1:8000. Bei „Nur lokal“ ist nur dieser Computer erlaubt.",
  "studio.speechModel.serverKey":
    "API-Schlüssel, falls Ihr Server einen verlangt",
  "studio.speechModel.looking": "Ihr Server wird gesucht…",
  "studio.speechModel.running": "Läuft unter {address}.",
  "studio.speechModel.namesNoModels":
    "Läuft unter {address}. Er nennt seine Modelle nicht: Geben Sie den Namen eines Modells ein.",
  "studio.speechModel.staysHere":
    "Dieser Server läuft auf diesem Computer: Was Sie sagen, verlässt ihn nicht.",
  "studio.speechModel.sent":
    "Ihre Aufnahmen werden an {provider} gesendet, zusammen mit den Wörtern Ihres Wörterbuchs, damit Namen richtig geschrieben werden.",
  "studio.speechModel.sentToServer":
    "Ihre Aufnahmen werden an diesen Server gesendet, zusammen mit den Wörtern Ihres Wörterbuchs, damit Namen richtig geschrieben werden.",
  "studio.speechModel.noTraining":
    "Deepgram wird gebeten, seine Modelle nicht damit zu trainieren.",
  "studio.speechModel.blocked":
    "„Nur lokal“ ist an. Es wird also nichts gesendet, und dieser Dienst wird nicht genutzt. Ihr lokales Modell übernimmt die Arbeit.",
  "studio.speechModel.unencrypted":
    "Die Verbindung zu diesem Server ist nicht verschlüsselt: Andere in Ihrem Netzwerk könnten Ihre Aufnahmen mithören und den Schlüssel lesen, falls es einen gibt.",
  "studio.speechModel.takesOver":
    "Wenn er nicht antwortet, übernimmt Ihr lokales Modell, und Sonolect sagt es Ihnen.",
  "studio.speechModel.cannotTakeOver":
    "Wenn er nicht antwortet, kann Ihr lokales Modell nicht übernehmen, denn es erkennt nicht: {languages}.",
  "studio.speechModel.nobodyTakesOver":
    "Es gibt noch kein lokales Modell. Mit einem geht das Diktieren weiter, wenn dieser Dienst nicht antwortet.",
  "studio.speechModel.test": "Testen",
  "studio.speechModel.test.hint":
    "Sendet eine Sekunde einer Computerstimme, die Sonolect mitbringt.",
  "studio.speechModel.testing": "Warten auf die Antwort…",
  "studio.speechModel.works": "Es funktioniert. Die Antwort dauerte {time}.",
  "studio.speechModel.services": "Nur für Sprache in Text",
  "studio.speechModel.services.hint":
    "Speichern Sie hier einen Schlüssel, und wählen Sie den Dienst dann unter „Sprache in Text“.",
  "provider.name.local": "Auf diesem Computer",
  "provider.name.localTts": "Lokale Systemstimme",
  "provider.name.server": "Ihr eigener Server",
  "provider.previewOnly":
    "Dieses Fenster ist eine Browser-Vorschau. Die lokale Erkennung läuft in der Desktop-App von Sonolect. Gespeicherte API-Schlüssel funktionieren vorerst nur in der Windows-App.",
  "provider.cloudRequired":
    "Wählen Sie die Cloud-Verarbeitung, bevor Sie Audio oder Text online senden.",
  "provider.cloudCancelled": "Die Cloud-Verarbeitung wurde abgebrochen.",
  "provider.selectStt":
    "Wählen Sie unter „Modelle & Stimmen“ ein Erkennungsmodell.",
  "provider.selectTts": "Wählen Sie zuerst ein Stimmmodell von OpenRouter.",
  "provider.selectText":
    "Wählen Sie unter „Modelle & Stimmen“ ein Modell zur Textbearbeitung.",
  "provider.modelsLoaded.one":
    "{count} passendes Modell von {provider} geladen.",
  "provider.modelsLoaded.other":
    "{count} passende Modelle von {provider} geladen.",
  "provider.taskModelsLoaded.one":
    "{count} Modell für {task} von {provider} geladen.",
  "provider.taskModelsLoaded.other":
    "{count} Modelle für {task} von {provider} geladen.",
  "provider.keySaved":
    "Der Schlüssel für {provider} ist in der Anmeldeinformationsverwaltung von Windows gespeichert. Es wurde nichts berechnet und keine Testanfrage gesendet.",
  "provider.keyRemoved": "Gespeicherter Schlüssel entfernt.",

  // Capture and transcription status
  "voice.localOnly": "Nur lokal: Die Cloud-Verarbeitung ist aus.",
  "voice.localWhisper": "Auf diesem Gerät transkribiert.",
  "voice.onlineModel": "Mit dem gewählten Online-Modell transkribiert.",
  "voice.sentForTranscription":
    "Aufnahme zum Transkribieren an Sonolect gesendet.",
  "voice.cloudPolish": "Cloud-Erkennung + Feinschliff mit Gemini.",
  "voice.jobFailed":
    "Der Server konnte die Aufnahme nicht verarbeiten ({status})",
  "voice.transcribeFailed":
    "Das Transkribieren in der Cloud ist fehlgeschlagen ({status})",
  "voice.polishFailed":
    "Der Feinschliff in der Cloud ist fehlgeschlagen ({status})",
  "voice.uploadFailed":
    "Das Hochladen der Aufnahme ist fehlgeschlagen ({status})",
  "audio.invalidFormat": "Ungültiges Audioformat.",
  "audio.tooLong": "Aufnahmen dürfen höchstens drei Minuten dauern.",
  "audio.invalidSamples": "Das Audio enthält ungültige Werte.",
  "voice.localUnavailableApp":
    "Die lokale Erkennung ist nicht verfügbar. Prüfen Sie das installierte Modell in den Einstellungen. Es wurde kein Audio hochgeladen.",
  "voice.localUnavailablePreview":
    "Die Browser-Vorschau kann keine Sprache transkribieren. Verwenden Sie die Desktop-App von Sonolect. Diese Aufnahme wurde weder gespeichert noch gesendet.",
  "voice.previewCannotTranscribe":
    "Die Browser-Vorschau kann keine Sprache transkribieren. Zum Aufnehmen und Transkribieren brauchen Sie die Desktop-App von Sonolect. Es wurde nichts aufgenommen oder gesendet.",
  "voice.notConfigured":
    "Die Online-Transkription ist nicht eingerichtet. Ihre Aufnahme blieb auf diesem Gerät.",
  "voice.unreachable":
    "Sonolect war nicht erreichbar. Ihre Aufnahme blieb deshalb auf diesem Gerät.",
  "voice.unreachableBecause":
    "Sonolect war nicht erreichbar. Ihre Aufnahme blieb deshalb auf diesem Gerät ({reason}).",
  "studio.keys.shift": "Umschalt",
  "studio.keys.esc": "Esc",
  // Dictation bubble (the floating pill, in its own window)
  "bubble.start": "Diktat starten ({hotkey})",
  "bubble.idleTitle":
    "Klicken oder {hotkey} drücken, um zu diktieren. Rechtsklick für das Menü.",
  "bubble.dictate": "Diktieren",
  "bubble.cancel": "Diktat abbrechen",
  "bubble.dismiss": "Schließen",
  "bubble.cancelTitle": "Abbrechen ({key})",
  "bubble.stop": "Beenden und einfügen",
  "bubble.phase.idle": "Bereit",
  "bubble.phase.listening": "Hört zu",
  "bubble.phase.transcribing": "Wird transkribiert",
  "bubble.phase.inserted": "Eingefügt",
  "bubble.phase.copied": "Kopiert",
  "bubble.phase.error": "Diktat nicht möglich",
  "bubble.queued": "Sprechen Sie weiter: Das nächste Diktat folgt auf dieses.",
  "bubble.ask": "Stellen Sie Ihre Frage.",
  "bubble.secret": "Passwortfeld: Es wird nichts aufbewahrt.",
  "bubble.secret.done": "Davon wurde nichts aufbewahrt.",
  "bubble.secret.partly": "Ein Teil fehlt. Es wurde nichts aufbewahrt.",
  "bubble.secret.translated":
    "Passwortfeld: Der Text war übersetzt und wurde nicht eingefügt. Sagen Sie es dort noch einmal.",
  "bubble.askedNext": "Ihre Frage folgt gleich auf dieses Diktat.",
  "bubble.copiedDetail": "Kopiert. Mit {key} einfügen.",
  "bubble.pasteFailed":
    "Einfügen nicht möglich. Ihr Text ist in Sonolect gespeichert.",
  "bubble.error.generic": "Etwas ist schiefgegangen.",
  "bubble.error.micUnavailable": "Kein Mikrofon gefunden.",
  "bubble.error.micPermissionDenied":
    "Der Zugriff auf das Mikrofon wurde verweigert.",
  "bubble.error.mediaRecorderUnsupported":
    "Aufnehmen wird hier nicht unterstützt.",
  "bubble.error.recordingError": "Die Aufnahme wurde unerwartet beendet.",
  "bubble.error.sendFailed": "Das Transkribieren ist fehlgeschlagen.",
  "studio.privacy.problemRecordings": "Aufnahmen: {reason}",
  "studio.privacy.problemSettings": "Einstellungen: {reason}",
  "studio.privacy.problemSync": "Synchronisierung: {reason}",
  "studio.privacy.problemKey": "API-Schlüssel ({provider}): {reason}",
  "notice.noModel":
    "Es gibt noch kein Erkennungsmodell. Laden Sie eines herunter, und diktieren Sie dann.",
  "notice.noOnlineModel":
    "Es ist kein Online-Modell zum Erkennen gewählt. Wählen Sie eines, oder diktieren Sie auf diesem Computer.",
  "notice.otherLanguage":
    "Das verwendete Erkennungsmodell erkennt die gewählte Sprache nicht. Wählen Sie ein anderes Modell oder eine andere Sprache.",
  "notice.micBlocked":
    "Sonolect darf das Mikrofon nicht nutzen. Erlauben Sie es in den Datenschutzeinstellungen des Systems.",
  "notice.micMissing":
    "Es wurde kein Mikrofon gefunden. Schließen Sie eines an, oder wählen Sie ein anderes.",
  "notice.micBusy":
    "Das Mikrofon lässt sich nicht öffnen. Vielleicht nutzt es gerade eine andere App.",
  "notice.micAsks":
    "Erlauben Sie das Mikrofon im Fenster von Sonolect, und sprechen Sie dann.",
  "notice.micOther":
    "Ihr übliches Mikrofon ist nicht angeschlossen. Aufgenommen wird mit „{name}“.",
  "notice.muted": "Vom Mikrofon kommt gar kein Ton. Ist es stummgeschaltet?",
  "notice.silent":
    "Es ist keine Stimme zu hören. Sprechen Sie näher am Mikrofon, oder prüfen Sie es.",
  "notice.unplugged":
    "Das Mikrofon hat aufgehört. Was Sie vorher gesagt haben, bleibt erhalten.",
  "notice.slept":
    "Der Computer ging in den Ruhezustand. Das Diktat endete deshalb dort.",
  "notice.sleptRecording":
    "Der Computer ging in den Ruhezustand. Die Aufnahme endete deshalb dort.",
  "notice.endsSoon": "Dieses Diktat endet in einer Minute.",
  "notice.stoppedSilence": "Beendet: Eine Weile hat niemand gesprochen.",
  "notice.stoppedLength": "Beendet: Das Diktat hat seine Höchstdauer erreicht.",
  "notice.partMissing":
    "Ein Teil konnte nicht transkribiert werden. Die Aufnahme ist in der Bibliothek: Versuchen Sie es dort noch einmal.",
  "notice.tookOver":
    "Der Erkennungsdienst hat nicht geantwortet. Ihr lokales Modell hat übernommen.",
  "notice.keyRefused":
    "Der Erkennungsdienst hat Ihren Schlüssel abgelehnt. Die Aufnahme ist in der Bibliothek.",
  "notice.questionFirst":
    "Zuerst kommt Ihre Frage. Diktieren Sie danach noch einmal.",
  "notice.action.checkKey": "Schlüssel prüfen",
  "notice.action.getModel": "Modell herunterladen",
  "notice.action.chooseOnlineModel": "Modell wählen",
  "notice.action.openMicSettings": "Systemeinstellungen öffnen",
  "notice.action.chooseMicrophone": "Mikrofon wählen",
  "notice.action.goOn": "Weitermachen",
  "notice.action.openLibrary": "Bibliothek öffnen",
  "studio.nav.calls": "Anrufe",
  "studio.call.title": "Anruf aufnehmen",
  "studio.call.subtitle":
    "Was Sie sagen und was die anderen sagen: in einer Notiz, in der steht, wer was gesagt hat.",
  "studio.call.you": "Sie",
  "studio.call.others": "Die anderen",
  "studio.call.start": "Aufnahme starten",
  "studio.call.starting": "Gleich geht es los…",
  "studio.call.howTo":
    "Nehmen Sie in einer beliebigen App an Ihrem Anruf teil, und starten Sie dann hier. Der Anruf muss über diesen Computer laufen, mit Headset oder Lautsprechern. Ein Headset trennt die beiden Seiten am besten.",
  "studio.call.fromMicrophone": "Ihr Mikrofon",
  "studio.call.fromComputer": "Der Ton dieses Computers",
  "studio.call.limit": "Die Aufnahme endet nach {time} von selbst.",
  "studio.call.stays":
    "Der Anruf wird auf diesem Computer aufgenommen und transkribiert.",
  "studio.call.goesOnline":
    "Beide Seiten werden zum Transkribieren an {name} gesendet.",
  "studio.call.settings": "Einstellungen für Anrufe",
  "studio.call.preview":
    "Anrufe werden in der App Sonolect aufgenommen, nicht in dieser Vorschau.",
  "studio.call.onMac":
    "Auf einem Mac sind für den Ton des Computers ffmpeg und der kostenlose Treiber BlackHole nötig. Ohne sie wird nur Ihre Seite aufgenommen.",
  "studio.call.onLinux":
    "Unter Linux sind für den Ton des Computers die Programme pactl und parec nötig, für PulseAudio oder PipeWire. Ohne sie wird nur Ihre Seite aufgenommen.",
  "studio.call.noComputerSound":
    "Der Ton dieses Computers lässt sich gerade nicht aufnehmen. Nur Ihre Seite wird aufgenommen.",
  "studio.call.agreeTitle": "Wissen die anderen Bescheid?",
  "studio.call.agreeBody":
    "Vielerorts müssen alle zustimmen, bevor ein Anruf aufgenommen wird. Sagen Sie es den anderen zuerst. Sonolect sagt das nur dieses eine Mal.",
  "studio.call.agreeStart": "Alle wissen Bescheid, starten",
  "studio.call.ready": "Bereit",
  "studio.call.recording": "Aufnahme läuft",
  "studio.call.stop": "Aufnahme beenden",
  "studio.call.discard": "Verwerfen",
  "studio.call.discardAsk":
    "Diesen Anruf verwerfen? Ton, Text und Notizen werden endgültig gelöscht.",
  "studio.call.discardNot": "Behalten",
  "studio.call.level": "Lautstärke: {name}",
  "studio.call.muteHint":
    "Auch wenn Sie sich im Anruf stummschalten, nimmt Sonolect Ihr Mikrofon weiter auf.",
  "studio.call.asideHint":
    "Was Sie währenddessen in eine andere App diktieren oder den Assistenten fragen, wird nicht im Anruf aufgenommen.",
  "studio.call.aside":
    "Sie sprechen mit Sonolect. Bis Sie fertig sind, nimmt der Anruf Sie nicht auf.",
  "studio.call.textTitle": "Was gesagt wird",
  "studio.call.textAfter": "Was gesagt wurde",
  "studio.call.textEmpty":
    "Der Text erscheint hier ein paar Sekunden, nachdem jemand gesprochen hat.",
  "studio.call.newest": "Zum Neuesten",
  "studio.call.notes": "Meine Notizen",
  "studio.call.notesHint": "Werden beim Schreiben mit dem Anruf gespeichert.",
  "studio.call.notesPlaceholder": "Beschlüsse, Namen, nächste Schritte…",
  "studio.call.quiet":
    "Seit einer Minute hat niemand gesprochen. Ist der Anruf vorbei?",
  "studio.call.goesOn": "Weiter aufnehmen",
  "studio.call.endsSoon.one":
    "Die Aufnahme endet in einer Minute, an der Grenze, die Sie gewählt haben.",
  "studio.call.endsSoon.other":
    "Die Aufnahme endet in {count} Minuten, an der Grenze, die Sie gewählt haben.",
  "studio.call.tryAgain": "Noch einmal versuchen",
  "studio.call.mic.blocked":
    "Sonolect darf das Mikrofon nicht nutzen. Erlauben Sie es in den Systemeinstellungen, und versuchen Sie es dann noch einmal.",
  "studio.call.mic.missing":
    "Es ist kein Mikrofon angeschlossen. Schließen Sie eines an: Es wird sofort genutzt.",
  "studio.call.mic.busy":
    "Eine andere App belegt das Mikrofon. Sonolect versucht es weiter.",
  "studio.call.mic.gone":
    "Das Mikrofon wurde getrennt. Sonolect sucht ein anderes.",
  "studio.call.mic.muted":
    "Das Mikrofon ist ausgeschaltet. Prüfen Sie den Schalter am Headset oder die Systemeinstellungen.",
  "studio.call.mic.failed":
    "Vom Mikrofon kommt nichts. Sonolect versucht es weiter.",
  "studio.call.mic.othersGoOn": "Die anderen werden aufgenommen.",
  "studio.call.mic.never":
    "Von Ihrem Mikrofon ist noch nichts gekommen. Ist es stummgeschaltet?",
  "studio.call.mic.stopped":
    "Von Ihrem Mikrofon kommt seit einer Weile nichts. Falls Sie gesprochen haben, prüfen Sie, ob es stummgeschaltet ist.",
  "studio.call.computer.never":
    "Auf diesem Computer war noch kein Ton zu hören. Prüfen Sie, ob der Anruf hier läuft und nicht auf einem Telefon.",
  "studio.call.computer.stopped":
    "Von den anderen ist seit einer Weile nichts zu hören. Falls sie sprechen, prüfen Sie, wo der Anruf läuft.",
  "studio.call.computer.problem":
    "Die anderen werden gerade nicht aufgenommen. {reason}",
  "studio.call.finishing": "Die letzten Worte werden transkribiert…",
  "studio.call.doNotWait": "Nicht warten",
  "studio.call.doNotWaitHint":
    "Der Anruf bleibt in jedem Fall erhalten. Den Rest kann die Bibliothek später transkribieren.",
  "studio.call.saved": "Der Anruf ist gespeichert",
  "studio.call.full":
    "Die Aufnahme hat die Grenze erreicht, die Sie gewählt haben.",
  "studio.call.nobody":
    "In diesem Anruf war niemand zu hören. Der Ton ist in der Bibliothek.",
  "studio.call.notWritten":
    "Der Text dieses Anrufs ist noch nicht da. Der Ton ist gespeichert: Öffnen Sie die Bibliothek, und wählen Sie „{action}“.",
  "studio.call.again": "Neuer Anruf",
  "studio.call.openLibrary": "Bibliothek öffnen",
  "studio.call.voicesOffer":
    "Sonolect kann die Stimmen der anderen unterscheiden. Dafür ist einmal ein Modell von {size} nötig, und alles geschieht auf diesem Computer.",
  "studio.call.voicesGet": "Modell herunterladen",
  "studio.call.voicesDownloading":
    "Modell wird heruntergeladen… {percent}\u00a0%",
  "studio.call.voicesListening":
    "Stimmen der anderen werden unterschieden… {percent}\u00a0%",
  "studio.call.voicesFound.one":
    "Auf der Seite der anderen war eine einzige Stimme zu hören.",
  "studio.call.voicesFound.other":
    "Auf der Seite der anderen waren {count} Stimmen zu hören.",
  "studio.call.voicesNone":
    "Auf der Seite der anderen ließ sich keine Stimme unterscheiden.",
  "studio.call.summaryNotes": "Meine Notizen einbeziehen",
  "studio.call.summaryNotes.effect": "Das Textmodell liest sie dann ebenfalls.",
  "studio.call.summaryNotes.away":
    "Das gewählte Textmodell ist nicht auf diesem Computer. Ihre Notizen werden dann mit dem Transkript dorthin gesendet.",
  "studio.call.voicesInEditor":
    "Die Stimmen der anderen haben in der Notiz, die im Editor offen ist, Namen bekommen. Speichern Sie sie dort, um die Namen zu behalten.",
  "studio.call.event": "Aus Ihrem Kalender: {title}, {from} bis {to}",
  "studio.call.event.label": "Aus Ihrem Kalender",
  "studio.call.event.choice": "{title}, {from} bis {to}",
  "studio.call.event.none": "Kein Termin",
  "studio.call.event.unused":
    "Zu dieser Zeit in Ihrem Kalender: {title}, {from} bis {to}",
  "studio.call.event.use": "Verwenden",
  "studio.call.event.remove": "Nicht verwenden",
  "studio.call.names": "Wer ist wer?",
  "studio.call.names.invited":
    "Vorgeschlagen werden die Personen aus dem Termin in Ihrem Kalender. Welche Stimme wem gehört, wissen nur Sie.",
  "studio.call.recent": "Ihre letzten Anrufe",
  "studio.call.untitled": "Anruf",
  "studio.callSettings.title": "Anrufe",
  "studio.callSettings.longest": "Einen Anruf beenden nach",
  "studio.callSettings.longest.effect":
    "Eine vergessene Aufnahme endet dann von selbst. Der Anruf bleibt erhalten.",
  "studio.callSettings.reminder":
    "Fragen, ob ein Anruf aufgenommen werden soll",
  "studio.callSettings.reminder.effect":
    "Wenn eine andere App das Mikrofon ein paar Sekunden lang nutzt, fragt die Sprechblase nach. Ohne Ihr Ja wird nichts aufgenommen.",
  "studio.words.calls":
    "Besprechung, Meeting, Konferenz, Telefonat, Videoanruf, Teams, Zoom, Meet, beide Seiten, Teilnehmer",
  "studio.calendar.title": "Ihr Kalender",
  "studio.calendar.hint":
    "Wenn ein Anruf beginnt, sucht Sonolect seinen Termin in Ihrem Kalender. Der Anruf bekommt dessen Titel, und die eingeladenen Personen werden als Namen für die Stimmen vorgeschlagen. Im Kalender wird nichts geändert.",
  "studio.calendar.kind": "Kalender",
  "studio.calendar.choose": "Kalenderdatei wählen",
  "studio.calendar.file.used":
    "Wird gelesen, wenn ein Anruf beginnt. Ein exportierter Kalender bleibt auf dem Stand von damals.",
  "studio.calendar.file.gone":
    "Diese Datei ist nicht mehr da. Wählen Sie sie noch einmal aus.",
  "studio.calendar.address": "Oder die private Adresse Ihres Kalenders",
  "studio.calendar.address.placeholder": "https://…",
  "studio.calendar.address.use": "Adresse verwenden",
  "studio.calendar.address.asking": "Wird gelesen…",
  "studio.calendar.address.used":
    "Wird online gelesen, wenn ein Anruf beginnt.",
  "studio.calendar.address.waits":
    "„Nur lokal“ ist eingeschaltet, deshalb wird diese Adresse nicht gelesen. Eine Kalenderdatei würde gelesen.",
  "studio.calendar.address.secret":
    "Wer diese Adresse hat, kann Ihren Kalender lesen. Sie liegt im Schlüsselspeicher Ihres Systems.",
  "studio.calendar.remove": "Nicht mehr verwenden",
  "studio.calendar.where": "Wo Sie die Adresse finden",
  "studio.calendar.where.google":
    "Google Kalender: Wählen Sie in den Einstellungen Ihren Kalender, dann „Kalender integrieren“ und „Privatadresse im iCal-Format“.",
  "studio.calendar.where.outlook":
    "Outlook im Web: Wählen Sie in den Einstellungen „Kalender“, „Freigegebene Kalender“ und „Kalender veröffentlichen“, und kopieren Sie den ICS-Link. Manche Firmen erlauben das nicht.",
  "studio.calendar.where.apple":
    "Apple, auf iCloud.com: Öffnen Sie die Informationen zu Ihrem Kalender, schalten Sie „Öffentlicher Kalender“ ein, und kopieren Sie die Adresse.",
  "studio.words.calendar":
    "ics, iCal, Google Kalender, Outlook, Apple, iCloud, Termine, Titel, Namen, eingeladen",
  "studio.tray.recordCall": "Anruf aufnehmen",
  "studio.tray.stopCall": "Aufnahme des Anrufs beenden",
  "studio.tray.inCall": "Sonolect: nimmt einen Anruf auf",
  "studio.shortcuts.recordCall.what":
    "Startet die Aufnahme eines Anrufs und beendet sie.",
  "studio.shortcuts.nextLanguage": "Nächste Diktatsprache",
  "studio.shortcuts.notesWindow.what":
    "Öffnet Ihre Notizen in einem kleinen Fenster oder schließt es wieder.",
  "studio.shortcuts.nextLanguage.what":
    "Geht Ihre Sprachen durch und zeigt die neue. Sie gilt ab dem nächsten Diktat.",
  "bubble.phase.language": "Diktatsprache",
  "bubble.language.now": "Diktatsprache: {language}",
  "bubble.language.next": "Ab dem nächsten Diktat: {language}",
  "bubble.language.none":
    "Wählen Sie zuerst in den Einstellungen Ihre Sprachen.",
  "bubble.phase.call": "Anruf",
  "bubble.phase.callEnding": "Anruf wird transkribiert",
  "bubble.phase.callNoticed": "Anruf aufnehmen?",
  "bubble.phase.message": "Sonolect",
  "bubble.message.staysInTray":
    "Sonolect läuft neben der Uhr weiter. Zum Beenden klicken Sie dort mit der rechten Maustaste auf das Symbol.",
  "bubble.message.shortcutTaken":
    "Eine andere App verwendet {keys}. In Sonolect wirkt das Tastenkürzel deshalb nicht.",
  "bubble.message.changeShortcut": "Tastenkürzel ändern",
  "bubble.message.pageLoaded":
    "Sonolect reagierte nicht mehr und hat neu gestartet. Jetzt funktioniert es wieder.",
  "bubble.message.pageLoadedRecording":
    "Sonolect reagierte nicht mehr und hat neu gestartet. Ihre Aufnahme ist in der Bibliothek.",
  "bubble.message.pageLoadedCall":
    "Sonolect hat neu gestartet und nimmt Ihren Anruf nicht mehr auf. Was davor gesagt wurde, ist in der Bibliothek.",
  "bubble.message.pageLoadedFiles":
    "Sonolect hat neu gestartet, bevor alle Ihre Dateien transkribiert waren. Fügen Sie die unfertigen noch einmal hinzu.",
  "bubble.message.quietVoice":
    "Nichts verstanden: Das war sehr leise. Mit „Leise Stimme“ wird auch ein Flüstern gehört.",
  "bubble.message.useQuietVoice": "Einschalten",
  "bubble.callNoticed": "{app} nutzt das Mikrofon.",
  "bubble.callRecord": "Aufnehmen",
  "bubble.callSideSilent": "{name}: nichts zu hören",
  "studio.library.filterCalls": "Anrufe",
  "studio.library.kindCall": "Anruf",
  "studio.library.addNotes": "Notizen hinzufügen",
  "studio.library.editNotes": "Notizen bearbeiten",
  "studio.library.saveNotes": "Notizen speichern",
  "native.callFull": "Der Anruf hat seine Höchstdauer erreicht.",
  "native.callOneAtATime": "Es wird bereits ein Anruf aufgenommen.",
  "studio.capture.title": "Anfang und Ende eines Diktats",
  "studio.capture.never": "Nie",
  "studio.capture.seconds": "{count} Sekunden",
  "studio.capture.oneMinute": "1 Minute",
  "studio.capture.minutes": "{count} Minuten",
  "studio.capture.ready": "Mikrofon nach einem Diktat bereithalten",
  "studio.capture.ready.off": "Nein, sofort schließen",
  "studio.capture.ready.effect":
    "Das nächste Diktat beginnt dann sofort, ohne dass das erste Wort verloren geht. Das System zeigt das Mikrofon als benutzt an. Bis Sie diktieren, bleibt nur die letzte Viertelsekunde im Speicher, und nichts wird gespeichert.",
  "studio.capture.tail": "Auf Ihre letzte Silbe warten",
  "studio.capture.tail.off": "Nein, sofort aufhören",
  "studio.capture.tail.upTo": "Bis zu {seconds} Sekunden",
  "studio.capture.tail.effect":
    "Für den Fall, dass Sie die Taste loslassen, während Sie noch sprechen. Sind Sie schon still, wird nicht gewartet.",
  "studio.capture.silence": "Beenden nach einer Sprechpause von",
  "studio.capture.silence.effect":
    "Für ein Diktat, das Sie vergessen haben. Was Sie gesagt haben, wird trotzdem eingefügt.",
  "studio.capture.longest": "Längstes Diktat",
  "studio.capture.longest.effect":
    "Sie werden eine Minute vorher gewarnt. Für Aufnahmen im Studio gilt diese Grenze nicht.",
  "studio.capture.quiet": "Ich flüstere oder spreche sehr leise",
  "studio.capture.quiet.effect":
    "Leise Worte werden verstärkt und nicht mehr für Geräusche gehalten. In einem lauten Raum besser ausschalten.",
  "studio.voiceStart.title": "Mit der Stimme starten",
  "studio.voiceStart.on": "Starten, wenn ich bestimmte Worte sage",
  "studio.voiceStart.on.effect":
    "Ohne Taste. Sonolect hält Ihr Mikrofon offen, und Ihr Sprachmodell sieht sich nach jeder Stille die ersten Worte an. Was es hört, wird nicht aufbewahrt und verlässt diesen Computer nie. Windows zeigt die ganze Zeit sein Mikrofonzeichen.",
  "studio.voiceStart.words": "Die Worte",
  "studio.voiceStart.words.effect":
    "Mindestens sechs Buchstaben, und nichts, was Sie ohnehin sagen. „Hey“ und ein Name eignen sich gut.",
  "studio.voiceStart.opens": "Was sie starten",
  "studio.voiceStart.opens.effect":
    "Ein Diktat geht dorthin, wo Ihr Cursor steht, wie mit dem Tastenkürzel.",
  "studio.voiceStart.opens.dictation": "Ein Diktat",
  "studio.voiceStart.opens.question": "Eine Frage an den Assistenten",
  "studio.voiceStart.opens.question.effect":
    "Bei einer Frage liest Sonolect auch, was in der App im Vordergrund markiert ist, wie mit dem Tastenkürzel.",
  "studio.voiceStart.pause": "Beenden nach einer Pause von",
  "studio.voiceStart.pause.effect":
    "Auch das Tastenkürzel beendet es, und Esc verwirft es.",
  "studio.voiceStart.state.opens": "Das Mikrofon wird geöffnet …",
  "studio.voiceStart.state.listening": "Wartet auf „{words}“.",
  "studio.voiceStart.state.inCall":
    "Nicht, während ein Anruf aufgenommen wird.",
  "studio.voiceStart.state.noModel":
    "Dafür braucht es ein Sprachmodell auf diesem Computer.",
  "studio.voiceStart.state.bluetooth":
    "Nicht mit einem Bluetooth-Mikrofon: Alles, was Sie hören, würde wie am Telefon klingen. Wählen Sie ein anderes Mikrofon.",
  "studio.voiceStart.state.noMicrophone":
    "Kein Mikrofon gibt einen Ton. Sonolect versucht es von selbst erneut, mindestens einmal pro Minute.",
  "studio.voiceStart.slow":
    "Dieser Computer braucht mehr als zwei Sekunden für die Worte. Ein kleineres Sprachmodell ist schneller.",
  "studio.voiceStart.problem":
    "Das Sprachmodell konnte sich das Gesagte nicht ansehen: {problem}",
  "studio.voiceStart.try": "Die Worte ausprobieren",
  "studio.voiceStart.try.stop": "Ausprobieren beenden",
  "studio.voiceStart.try.say":
    "Sagen Sie jetzt „{words}“. Beim Ausprobieren wird nichts gestartet.",
  "studio.voiceStart.heard.starts": "Gehört: „{text}“ Das startet es.",
  "studio.voiceStart.heard.nothing": "Gehört: „{text}“ Das startet nichts.",
  "studio.voiceStart.accept": "Auch das annehmen",
  "studio.voiceStart.learned": "Auch angenommen:",
  "studio.voiceStart.learned.remove": "„{text}“ entfernen",
  "studio.capture.languages": "Die Sprachen, die ich spreche",
  "studio.capture.languages.effect":
    "Steht die Sprache auf „Automatisch erkennen“, wählt Sonolect nur unter diesen. Auch das Menü des Symbols neben der Uhr zeigt nur diese.",
  "studio.capture.languages.noHints":
    "Das verwendete Erkennungsmodell findet die Sprache selbst heraus. Diese Liste bestimmt, was das Menü des Symbols neben der Uhr zeigt und welche Erkennungsmodelle zu Ihnen passen. Steht die Sprache auf „Automatisch erkennen“, beginnt kein Diktat mit einem Modell, das keine davon erkennt.",
  "studio.capture.languages.any": "Keine gewählt: Jede Sprache wird erkannt.",
  "studio.capture.languages.single":
    "Mit nur einer Sprache geht das Diktieren schneller: Es gibt nichts herauszufinden.",
  "studio.capture.languages.several":
    "Sie können beim Diktieren zwischen ihnen wechseln: Sonolect hört es nach einer kurzen Pause.",
  "studio.capture.languages.fixed":
    "Die Diktatsprache steht auf {language}: Alles, was Sie sagen, wird in dieser Sprache geschrieben.",
  "studio.capture.languages.fixed.change":
    "Um beim Diktieren zwischen ihnen zu wechseln, lassen Sie Sonolect die Sprache erkennen.",
  "studio.capture.languages.detect": "Sprache erkennen lassen",
  "studio.capture.languages.full": "Höchstens {count} Sprachen.",
  "studio.capture.keep": "Was von einem Diktat bleibt",
  "studio.capture.memory": "Arbeitsspeicher",
  "studio.capture.keep.effect":
    "Für Diktate in andere Apps. Aufnahmen im Studio werden immer behalten.",
  "studio.capture.keep.all": "Text und Audio",
  "studio.capture.keep.all.effect":
    "Sie können es in der Bibliothek noch einmal anhören und erneut transkribieren.",
  "studio.capture.keep.text": "Nur Text",
  "studio.capture.keep.text.effect":
    "Das Audio wird nach dem Transkribieren gelöscht. Nach einem Fehler bleibt es einen Tag lang, damit Sie es noch einmal versuchen können.",
  "studio.capture.keep.nothing": "Nichts",
  "studio.capture.keep.nothing.effect":
    "Der Text wird eingefügt und hinterlässt keine Spur in Sonolect, auch nicht in den Zahlen der Statistik. Nach einem Fehler bleibt das Audio eine Stunde lang, damit Sie es noch einmal versuchen können.",
  "studio.capture.free": "Speicher des Erkennungsmodells freigeben nach",
  "studio.capture.free.effect":
    "Zeit ohne Diktat. Beim nächsten wird das Modell wieder geladen, während Sie sprechen. Der Text kommt dann etwas später.",
  "studio.capture.free.now": "Jetzt freigeben",
  "studio.capture.free.done":
    "Der Speicher ist frei. Beim nächsten Diktat wird das Modell wieder geladen.",
  "studio.mic.order": "Falls dieses Mikrofon nicht angeschlossen ist",
  "studio.mic.order.effect":
    "Aufgenommen wird mit dem ersten angeschlossenen Mikrofon dieser Liste.",
  "studio.mic.away": "Nicht angeschlossen",
  "studio.mic.moveUp": "{name} nach oben",
  "studio.mic.moveDown": "{name} nach unten",
  "studio.mic.forget": "{name} aus der Liste entfernen",
  "studio.mic.add": "Mikrofon hinzufügen",
  "studio.mic.add.choose": "Auswählen…",
  "studio.mic.virtual": "Virtuelle Geräte",
  "studio.mic.bluetoothHint":
    "Bei einem Bluetooth-Headset klingt alles, was Sie hören, während der Aufnahme schlechter. Mit dem Mikrofon des Computers passiert das nicht.",
  "native.modelInUse":
    "Das Erkennungsmodell wird gerade benutzt. Versuchen Sie es nach dieser Aufnahme noch einmal.",
  "native.micSettingsNotOpened":
    "Die Mikrofoneinstellungen des Systems konnten nicht geöffnet werden.",
  "native.downloadRunning": "Es wird bereits ein Modell heruntergeladen.",
  "native.cannotLoadModel":
    "Das Erkennungsmodell kann nicht geladen werden: {reason}",
  "native.cannotSaveRecording":
    "Die Aufnahme kann nicht gespeichert werden: {reason}",
  "native.chooseFormat": "Wählen Sie MP3, WAV oder PCM als Ausgabe.",
  "native.localTtsLinux": "Lokales Vorlesen braucht unter Linux espeak-ng.",
  "native.localTtsRate": "Wählen Sie ein Sprechtempo zwischen 0,5× und 2×.",
  "native.localTtsEmpty": "Beim lokalen Vorlesen entstand kein Ton.",
  "native.localTtsVoicesRead":
    "Die installierten Stimmen des Systems konnten nicht gelesen werden.",
  "native.localTtsUnavailable":
    "Lokales Vorlesen ist auf diesem System nicht verfügbar.",
  "native.chooseModel": "Wählen Sie ein gültiges Modell aus der Liste.",
  "native.keyDeleteFailed":
    "Der gespeicherte Schlüssel konnte nicht gelöscht werden.",
  "native.deleteFailed": "{name} konnte nicht gelöscht werden: {reason}",
  "native.providerInit":
    "Die Verbindung zum Anbieter konnte nicht vorbereitet werden.",
  "native.modelsLoadFailed":
    "Die Modelle konnten nicht geladen werden. Prüfen Sie Ihre Internetverbindung.",
  "native.credentialRead":
    "Der Schlüsselspeicher des Systems konnte nicht gelesen werden.",
  "native.credentialSave":
    "Der Schlüssel konnte nicht im Schlüsselspeicher des Systems gespeichert werden.",
  "native.credentialUnavailable":
    "Der Schlüsselspeicher des Systems ist nicht verfügbar.",
  "native.invalidKey":
    "Geben Sie einen gültigen API-Schlüssel ohne Leerzeichen und Zeilenumbrüche ein.",
  "native.ttsLength":
    "Geben Sie zwischen 1 und 12.000 Zeichen zum Vorlesen ein.",
  "native.ttsLengthVoice":
    "Geben Sie zwischen 1 und 12.000 Zeichen und eine gültige Stimme ein.",
  "native.installModel":
    "Installieren Sie zuerst das lokale Erkennungsmodell in den Einstellungen.",
  "native.invalidPcm":
    "Ungültiges Audio (PCM, 16 Bit, mono) oder ungültige Abtastrate.",
  "native.invalidWav": "Ungültige WAV-Datei: {reason}",
  "native.invalidCatalog": "Die Modellliste ist kein gültiges JSON.",
  "native.invalidModelPath": "Ungültiger Pfad zum Modell",
  "native.invalidRecordingId": "Ungültige Kennung der Aufnahme.",
  "native.invalidRecordingSize": "Ungültige Größe der Aufnahme.",
  "native.invalidTextResponse": "Ungültige Textantwort.",
  "native.invalidTranscription": "Ungültige Antwort der Erkennung.",
  "native.localPcm":
    "Die lokale Erkennung braucht PCM-Audio mit 16 kHz in mono.",
  "native.checksum":
    "Die Prüfsumme des Modells stimmt nicht. Bitte laden Sie es noch einmal herunter.",
  "native.diskNeeds":
    "Für diesen Download fehlen {size} MB freier Speicherplatz.",
  "native.downloadStopped": "Der Download wurde angehalten.",
  "native.recordingFirst": "Beenden Sie zuerst Ihre Aufnahme.",
  "native.modelNotDeleted": "Das Modell konnte nicht gelöscht werden.",
  "native.notWhisper":
    "Diese Datei ist kein Modell von Whisper oder Parakeet für whisper.cpp (.bin).",
  "native.modelIncomplete": "Diese Datei ist beschädigt oder unvollständig.",
  "native.modelDamaged":
    "Dieses Erkennungsmodell ist beschädigt. Löschen Sie es und laden Sie es noch einmal herunter.",
  "native.otherLanguage":
    "Dieses Erkennungsmodell erkennt die gewählte Sprache nicht. Wählen Sie in den Einstellungen ein anderes Modell.",
  "native.discoveryInterrupted": "Die Suche nach Modellen wurde unterbrochen.",
  "native.downloadFailed":
    "Das Modell konnte nicht heruntergeladen werden: {reason}",
  "native.modelTooLarge": "Das Modell ist größer als erwartet.",
  "native.noAudio": "Es wurde kein Ton aufgenommen.",
  "native.transcriptionInterrupted":
    "Die Online-Transkription wurde unterbrochen.",
  "native.zenNoSpeech":
    "OpenCode Zen bietet keine eigene Schnittstelle für Sprache an. Nutzen Sie online OpenRouter oder zum Transkribieren das lokale Whisper.",
  "native.processingInterrupted":
    "Die Verarbeitung wurde unterbrochen. Versuchen Sie es mit dieser Aufnahme noch einmal.",
  "native.tooLong": "Die Aufnahme ist länger als drei Minuten.",
  "native.speechServerAddress":
    "Geben Sie zuerst unter „Modelle & Stimmen“ die Adresse Ihres Erkennungsservers ein.",
  "native.speechServerElsewhere":
    "„Nur lokal“ ist an. Dieser Erkennungsserver läuft auf einem anderen Computer. Deshalb wurde nichts gesendet.",
  "native.speechModelMissing":
    "Wählen Sie zuerst unter „Modelle & Stimmen“ ein Erkennungsmodell.",
  "native.saveKeyFirst":
    "Speichern Sie zuerst unter „Modelle & Stimmen“ den API-Schlüssel dieses Anbieters.",
  "native.speechInterrupted": "Das Erzeugen der Sprache wurde unterbrochen.",
  "native.noEditableText":
    "Das Modell hat keinen bearbeitbaren Text geliefert.",
  "native.connectionFailed":
    "Die Verbindung zum Anbieter ist fehlgeschlagen oder hat zu lange gedauert.",
  "native.responseTooLarge": "Die Antwort des Anbieters ist zu groß.",
  "native.responseInterrupted": "Die Antwort des Anbieters wurde unterbrochen.",
  "native.providerCatalog":
    "Der Anbieter hat eine ungültige Modellliste geliefert.",
  "native.unexpectedAudio":
    "Der Anbieter hat ein unerwartetes Audioformat geliefert. Prüfen Sie das Format in den Einstellungen des Modells.",
  "native.emptyAudio": "Der Anbieter hat leeres Audio geliefert.",
  "native.noTranscriptField":
    "In der Antwort des Anbieters fehlt das Transkript.",
  "native.notWhisperModel":
    "Die gewählte Datei ist kein Erkennungsmodell, das Sonolect kennt.",
  "native.unknownProvider": "Unbekannter Anbieter.",
  "native.unsupportedRate": "Diese PCM-Abtastrate wird nicht unterstützt.",
  "native.engineUnavailable": "Die Spracherkennung ist nicht verfügbar",
  "native.engineNotRunning": "Die Spracherkennung läuft nicht.",
  "native.engineStopped": "Die Spracherkennung wurde beendet: {reason}.",
  "native.modelPathRequired": "Geben Sie den Pfad zu einem Erkennungsmodell an",
  "native.keyRejected":
    "Der Anbieter hat diesen API-Schlüssel oder den Zugriff auf das Modell abgelehnt.",
  "native.needsCredits": "Das Konto beim Anbieter braucht Guthaben.",
  "native.rateLimited":
    "Der Anbieter begrenzt gerade die Anfragen. Versuchen Sie es später noch einmal.",
  "native.modelUnavailable":
    "Das Modell oder die Stimme ist nicht verfügbar oder unterstützt diese Einstellungen nicht. Laden Sie die Liste neu, und prüfen Sie die Auswahl.",
  "native.requestFailed":
    "Die Anfrage beim Anbieter ist fehlgeschlagen. Prüfen Sie die Verbindung, und versuchen Sie es noch einmal.",
  "studio.segments.viewLabel": "Ansicht",
  "studio.segments.viewText": "Text",
  "studio.segments.viewSegments": "Abschnitte",
  "studio.segments.listLabel": "Abschnitte des Transkripts",
  "studio.segments.empty":
    "Nehmen Sie etwas auf, oder tippen Sie, um es in Abschnitten zu sehen.",
  "studio.segments.hint":
    "Haken Sie Abschnitte an, um sie zu verbinden, zu teilen oder zu benennen.",
  "studio.segments.hintPlay":
    "Haken Sie Abschnitte an, um sie zu verbinden, zu teilen oder zu benennen. Klicken Sie auf eine Zeit, um ab dort zuzuhören.",
  "studio.segments.merge": "Verbinden",
  "studio.segments.split": "Teilen",
  "studio.segments.splitTitle":
    "Teilt an der Schreibmarke oder in der Mitte. Beim Tippen geht das auch mit Strg + Eingabe.",
  "studio.segments.selected.one": "{count} Abschnitt ausgewählt",
  "studio.segments.selected.other": "{count} Abschnitte ausgewählt",
  "studio.segments.clearSelection": "Auswahl aufheben",
  "studio.segments.speakerForSelection": "Sprecher für die Auswahl",
  "studio.segments.applySpeaker": "Übernehmen",
  "studio.segments.speakerPlaceholder": "Sprecher",
  "studio.segments.select": "Abschnitt {number} auswählen",
  "studio.segments.speakerOf": "Sprecher von Abschnitt {number}",
  "studio.segments.textOf": "Text von Abschnitt {number}",
  "studio.segments.moveUp": "Abschnitt {number} nach oben",
  "studio.segments.moveDown": "Abschnitt {number} nach unten",
  "studio.segments.playFrom": "Ab {time} abspielen",
  "studio.segments.pauseAt": "Bei {time} anhalten",
  "studio.segments.approx": "Geschätzte Zeit",
  "studio.segments.saveToLibrary": "In der Bibliothek speichern",
  "studio.segments.saved": "In Ihrer Bibliothek gespeichert.",
  "studio.segments.savedAsText":
    "Als eigener Text in Ihrer Bibliothek gespeichert. Die Aufnahmen bleiben, wie sie sind.",
  "studio.segments.savedRefined":
    "In Ihrer Bibliothek gespeichert. Der bereinigte Text bleibt dort unter „Vorher“ erhalten.",
  "studio.segments.learned.one": "{words} steht jetzt in Ihrem Wörterbuch.",
  "studio.segments.learned.other": "Jetzt in Ihrem Wörterbuch: {words}.",
  "studio.segments.remember": "{words} in Ihr Wörterbuch aufnehmen?",
  "studio.segments.savedWithCopy":
    "Gespeichert. Diese Aufnahme wurde inzwischen auf einem anderen Gerät geändert: Die dortige Fassung liegt als Konfliktkopie in Ihrer Bibliothek.",
  "studio.library.listen": "Anhören",
  "studio.library.pause": "Pause",
  "studio.library.synced": "Synchronisiert",
  "studio.library.noAudio":
    "Die Aufnahme bleibt auf dem Gerät, das sie gemacht hat.",
  "studio.library.conflictOf": "Konfliktkopie der Notiz vom {date}",
  "studio.library.conflictCopy": "Konfliktkopie",
  "studio.library.saveAudio": "Audio speichern",
  "native.audioGone":
    "Das Audio dieser Aufnahme ist nicht mehr auf diesem Gerät.",
  "native.recordingGone": "Diese Aufnahme ist nicht mehr in Ihrer Bibliothek.",
  "native.editTooLarge":
    "Das bearbeitete Transkript ist zu groß zum Speichern.",
  "native.segmentOrder": "Ein Abschnitt endet, bevor er beginnt.",
  "native.speakerTooLong":
    "Namen von Sprechern dürfen höchstens 80 Zeichen haben.",
  "capture.recorderBehind":
    "Die Aufnahme kommt dem Mikrofon nicht hinterher. Sie wurde beendet und gespeichert.",
  "native.fourHourLimit":
    "Die Aufnahme hat die Grenze von vier Stunden erreicht.",
  "native.notInProgress": "Diese Aufnahme läuft nicht mehr.",
  "native.cannotReadRecording":
    "Die Aufnahme kann nicht gelesen werden: {reason}",
  "studio.transcribe.progress": "Wird transkribiert… {done} von {total}",
  "studio.mic.title": "Mikrofon",
  "studio.mic.meta": "Womit Ihre Stimme aufgenommen wird",
  "studio.mic.choose": "Aufnehmen mit",
  "studio.mic.systemDefault": "Standard des Systems",
  "studio.mic.numbered": "Mikrofon {position}",
  "studio.mic.notConnected": "Gewähltes Mikrofon (nicht angeschlossen)",
  "studio.mic.notConnectedHint":
    "Das gewählte Mikrofon ist nicht angeschlossen. Bis es wieder da ist, wird mit dem Standardmikrofon des Systems aufgenommen.",
  "studio.mic.namesHint":
    "Die Namen der Mikrofone erscheinen, sobald der Zugriff erlaubt ist. Starten Sie einen Test, um ihn zu erlauben.",
  "studio.mic.test": "Mikrofon testen",
  "studio.mic.stopTest": "Test beenden",
  "studio.mic.testHint":
    "Sprechen Sie ganz normal: Der Balken sollte sich mit Ihrer Stimme bewegen. Es wird nichts aufgenommen.",
  "studio.mic.level": "Pegel des Mikrofons",
  "studio.mic.fellBack":
    "Das gewählte Mikrofon ist nicht angeschlossen. Deshalb wird das Standardmikrofon des Systems verwendet.",
  "toast.micFellBack":
    "Gewähltes Mikrofon nicht gefunden. Aufgenommen wird mit dem Standardmikrofon des Systems.",
  "studio.storage.format": "Aufnahmen speichern als",
  "studio.storage.wav": "Sprachqualität (WAV, 16 kHz mono)",
  "studio.storage.opus": "Sprachqualität, komprimiert (Opus, 10× kleiner)",
  "studio.storage.hq": "Hohe Qualität (Opus, 48 kHz, Stereo bei Stereoquelle)",
  "studio.storage.compressNow": "Gespeicherte Aufnahmen komprimieren",
  "studio.storage.compressing": "Wird komprimiert…",
  "studio.storage.compressed.one":
    "{count} Aufnahme komprimiert, {size} frei geworden.",
  "studio.storage.compressed.other":
    "{count} Aufnahmen komprimiert, {size} frei geworden.",
  "studio.storage.nothingToCompress":
    "Alle gespeicherten Aufnahmen sind schon komprimiert.",
  "studio.storage.failed.one":
    "{count} Aufnahme konnte nicht komprimiert werden und bleibt, wie sie ist.",
  "studio.storage.failed.other":
    "{count} Aufnahmen konnten nicht komprimiert werden und bleiben, wie sie sind.",
  "studio.storage.savedOpus":
    "Neue Aufnahmen werden nach dem Transkribieren komprimiert. Sie können sie weiterhin anhören und erneut transkribieren.",
  "studio.storage.savedWav":
    "Neue Aufnahmen werden als WAV in Sprachqualität gespeichert. Bereits komprimierte Aufnahmen bleiben komprimiert.",
  "studio.storage.savedHq":
    "Neue Aufnahmen werden mit 48 kHz gespeichert, in Stereo, wenn die Quelle Stereo ist. Importierte Dateien und ältere Aufnahmen werden in Sprachqualität komprimiert.",
  "studio.transcribe.liveLabel": "Bisher verstanden",
  "capture.keptForRetry":
    "{error} Die Aufnahme ist in Ihrer Bibliothek. Dort können Sie sie erneut transkribieren.",
  "native.invalidCompressed": "Ungültiges komprimiertes Audio.",
  "native.cannotCompress":
    "Das komprimierte Audio kann nicht geschrieben werden: {reason}",
  "native.opusError": "Opus-Fehler: {reason}",
  "studio.source.label": "Aufnehmen von",
  "studio.source.microphone": "Mikrofon",
  "studio.source.system": "Ton dieses Computers",
  "studio.source.systemHint":
    "Die Aufnahmetaste nimmt auf, was auf diesem Computer abgespielt wird, etwa ein Meeting oder ein Video. Das gilt auch für ein Tastenkürzel zum Diktieren, solange Sonolect im Vordergrund ist. Diktate in andere Apps und die Sprechblase nutzen immer das Mikrofon.",
  "studio.dock.recordingSystem": "Computerton wird aufgenommen…",
  "native.noPlaybackDevice":
    "Es gibt kein Wiedergabegerät, das aufgenommen werden kann.",
  "native.playbackFormat":
    "Das Wiedergabeformat kann nicht gelesen werden: {reason}",
  "native.playbackNoFormat": "Das Wiedergabegerät meldet kein Audioformat.",
  "native.playbackUnsupported":
    "Dieses Wiedergabeformat wird nicht unterstützt: {format}.",
  "native.systemAudioCannotStart":
    "Die Aufnahme des Systemtons kann nicht starten: {reason}",
  "native.systemAudioCannotRecord":
    "Der Systemton kann nicht aufgenommen werden: {reason}",
  "native.systemAudioStoppedReason":
    "Die Aufnahme des Systemtons wurde beendet: {reason}",
  "native.systemAudioStopped": "Die Aufnahme des Systemtons wurde beendet.",
  "native.systemAudioStoppedUnexpectedly":
    "Die Aufnahme des Systemtons wurde unerwartet beendet.",
  "native.systemAudioDidNotStart":
    "Die Aufnahme des Systemtons ist nicht gestartet.",
  "native.systemAudioUnavailable":
    "Der Systemton kann auf diesem System nicht aufgenommen werden.",
  "native.systemRecorderCannotStart":
    "Der Rekorder für den Systemton kann nicht starten: {reason}",
  "native.systemRecorderCannotRead":
    "Der Rekorder für den Systemton kann nicht gelesen werden.",
  "native.noMonitorSource":
    "Es wurde keine Monitorquelle von PulseAudio gefunden.",
  "native.pactlFailed": "pactl ist fehlgeschlagen: {reason}",
  "native.systemAudioBusy": "Der Systemton ist nicht verfügbar.",
  "native.ffmpegNeeded": "Zum Aufnehmen des Systemtons wird ffmpeg gebraucht.",
  "native.invalidPcmFormat": "Ungültige Abtastrate oder Anzahl der Kanäle.",
  "native.invalidPcmFrames":
    "Ungültiges PCM-Audio (16 Bit) oder ungültige Blockgröße.",
  "native.pcmFormatChanged":
    "Das Audioformat hat sich während der Aufnahme geändert.",
  "native.invalidQuality": "Ungültige Aufnahmequalität.",
  "native.cannotConvert": "Das Audio kann nicht umgewandelt werden: {reason}",
  "native.syncNotAvailable":
    "Die Synchronisierung ist in dieser Version von Sonolect nicht verfügbar.",
  "native.syncKeychainLinux":
    "Die Synchronisierung ist auf diesem System nicht verfügbar: Sie bewahrt ihren Schlüssel in einem Schlüsselbund auf (Secret Service, etwa GNOME Keyring oder KWallet), und es läuft keiner.",
  "native.syncKeychainUnavailable":
    "Die Synchronisierung ist auf diesem System nicht verfügbar: Der Schlüsselbund konnte nicht geöffnet werden.",
  "native.syncKeychainFailed":
    "Der Synchronisierungsschlüssel konnte im Schlüsselbund nicht gelesen oder gespeichert werden.",
  "native.syncInvalidKey": "Das ist kein gültiger Synchronisierungsschlüssel.",
  "native.syncKeyExists":
    "Die Synchronisierung ist bereits mit einem anderen Schlüssel an. Schalten Sie sie zuerst aus.",
  "native.syncStateFailed":
    "Der Stand der Synchronisierung konnte nicht gespeichert werden.",
  "native.syncInterrupted": "Die Synchronisierung wurde unterbrochen.",
  "native.syncInvalidNote": "Ungültige synchronisierte Notiz.",
  // Speaker detection
  "studio.speakers.detect": "Sprecher erkennen",
  "studio.speakers.oneRecording":
    "Sprecher lassen sich nur in einem Text aus einer einzigen Aufnahme erkennen.",
  "studio.speakers.count": "Sprecher",
  "studio.speakers.auto": "Automatisch",
  "studio.speakers.label": "Sprecher {number}",
  "studio.speakers.consent":
    "Das Sprechermodell ({size}) herunterladen? Ihr Audio bleibt auf diesem Gerät.",
  "studio.speakers.download": "Herunterladen",
  "studio.speakers.notNow": "Nicht jetzt",
  "studio.speakers.downloading":
    "Sprechermodell wird heruntergeladen… {progress}\u00a0%",
  "studio.speakers.keepOrReplace":
    "Einige Abschnitte haben schon Namen. Behalten oder ersetzen?",
  "studio.speakers.keep": "Namen behalten",
  "studio.speakers.replace": "Namen ersetzen",
  "studio.speakers.cancel": "Abbrechen",
  "studio.speakers.detecting": "Sprecher werden erkannt… {progress}\u00a0%",
  "studio.speakers.found.one": "{count} Sprecher gefunden.",
  "studio.speakers.found.other": "{count} Sprecher gefunden.",
  "studio.speakers.noSpeech":
    "In dieser Aufnahme wurde keine Sprache gefunden.",
  "studio.speakers.stale":
    "Inzwischen wurde ein anderes Transkript geöffnet. Deshalb wurden keine Namen geändert.",
  "studio.speakers.legend": "Sprecher in diesem Transkript",
  "studio.speakers.rename": "{name} überall umbenennen",
  "studio.speakers.segments.one": "{count} Abschnitt",
  "studio.speakers.segments.other": "{count} Abschnitte",
  "studio.settings.speakerModelTitle": "Sprechermodell",
  "studio.settings.speakerModelMeta": "Sprecher erkennen · CPU",
  "studio.settings.speakerModelReady":
    "Das Sprechermodell ist auf diesem Computer.",
  "studio.settings.speakerModelMissing":
    "Laden Sie es einmal herunter, um zu erkennen, wer in einer Aufnahme spricht. Ihr Audio bleibt auf diesem Gerät.",
  "studio.settings.speakerModelInstall": "Sprechermodell herunterladen",
  "studio.settings.speakerModelReinstall": "Sprechermodell neu installieren",
  "studio.settings.speakerModelDownloaded":
    "Sprechermodell heruntergeladen und Prüfsumme bestätigt.",
  "native.speakersCancelled": "Das Erkennen der Sprecher wurde abgebrochen.",
  "native.speakersBusy": "Die Sprecher werden bereits erkannt.",
  "native.speakerCount": "Wählen Sie zwischen 2 und 8 Sprechern.",
  "native.speakerModelMissing": "Laden Sie zuerst das Sprechermodell herunter.",
  "native.speakerModelDamaged":
    "Das Sprechermodell war beschädigt und wurde entfernt. Laden Sie es noch einmal herunter.",
  "native.speakersStillRecording":
    "Beenden Sie die Aufnahme, bevor Sie die Sprecher erkennen lassen.",
  "native.speakerModelUnreadable":
    "Das Sprechermodell kann nicht gelesen werden: {reason}",
  "native.speakerModelLoad":
    "Das Sprechermodell kann nicht geladen werden: {reason}",
  "native.speakerModelFailed":
    "Das Sprechermodell hat nicht funktioniert: {reason}",
  "studio.transcribe.new": "Neu",
  "studio.transcribe.newHint":
    "Beginnt ein leeres Transkript. „Rückgängig“ holt dieses hier zurück.",
  "studio.dictationSettings.title": "Rund um den Cursor",
  "studio.dictationSettings.learning": "Von Ihnen lernen",
  "studio.dictationSettings.spaceAfter":
    "Nach jedem Diktat ein Leerzeichen setzen",
  "studio.dictationSettings.spaceAfter.effect":
    "Damit das nächste nicht daran klebt. Nicht nach einem Textbaustein, der allein gesagt wird, zum Beispiel einer E-Mail-Adresse.",
  "toast.notSaved":
    "Diese Änderung konnte nicht gespeichert werden: Der Platz für Einstellungen ist voll. Löschen Sie Text im Studio, und versuchen Sie es noch einmal.",
  "studio.common.cancel": "Abbrechen",
  "studio.vocab.import": "Importieren",
  "studio.vocab.export": "Exportieren",
  "studio.vocab.select": "Auswählen",
  "studio.vocab.selectAll.one": "{count} Eintrag auswählen",
  "studio.vocab.selectAll.other": "Alle {count} auswählen",
  "studio.vocab.deleteSelected.one": "{count} löschen",
  "studio.vocab.deleteSelected.other": "{count} löschen",
  "studio.vocab.star": "{name} an den Anfang stellen",
  "studio.vocab.star.effect":
    "Wörter mit Stern werden der Spracherkennung zuerst mitgeteilt.",
  "studio.vocab.star.order": "Wörter mit Stern stehen oben in der Liste.",
  "studio.vocab.learned": "Aus einer Korrektur gelernt",
  "studio.vocab.onlyLearned": "Gelernt: {count}",
  "studio.vocab.more": "Mehr anzeigen (noch {count})",
  "studio.vocab.deleted.one": "{count} Eintrag gelöscht.",
  "studio.vocab.deleted.other": "{count} Einträge gelöscht.",
  "studio.vocab.imported.one": "{count} Eintrag importiert.",
  "studio.vocab.imported.other": "{count} Einträge importiert.",
  "studio.vocab.file.tooLarge":
    "Diese Datei ist größer als 10 MB. Teilen Sie sie in kleinere auf.",
  "studio.vocab.file.nothing":
    "Keine Einträge in {name} gefunden. Schreiben Sie ein Wort pro Zeile oder zwei Spalten: was gesagt wird und was geschrieben werden soll.",
  "studio.vocab.file.unreadable": "{name} konnte nicht gelesen werden.",
  "studio.vocab.file.new.one": "{count} neu",
  "studio.vocab.file.new.other": "{count} neu",
  "studio.vocab.file.changed.one": "{count} geändert",
  "studio.vocab.file.changed.other": "{count} geändert",
  "studio.vocab.file.same.one": "{count} schon vorhanden",
  "studio.vocab.file.same.other": "{count} schon vorhanden",
  "studio.vocab.file.skipped.one": "{count} Zeile nicht verstanden",
  "studio.vocab.file.skipped.other": "{count} Zeilen nicht verstanden",
  "studio.vocab.file.left.one": "{count} ausgelassen, die Liste ist voll",
  "studio.vocab.file.left.other": "{count} ausgelassen, die Liste ist voll",
  "studio.vocab.file.take.one": "{count} Eintrag hinzufügen",
  "studio.vocab.file.take.other": "{count} Einträge hinzufügen",
  "studio.vocab.file.state.new": "Neu",
  "studio.vocab.file.state.changed": "Ändert Ihren",
  "studio.vocab.file.state.same": "Schon vorhanden",
  "studio.vocab.file.state.left": "Liste ist voll",
  "studio.vocab.file.tickAll.one": "{count} Eintrag nehmen",
  "studio.vocab.file.tickAll.other": "Alle {count} nehmen",
  "studio.vocab.file.search": "Diese Datei durchsuchen",
  "studio.vocab.file.empty": "In diesen Spalten wurde nichts gefunden.",
  "studio.vocab.file.plain": "Webformatierung in einfachen Text umwandeln",
  "studio.vocab.file.columnNamed": "Spalte {number}: {text}",
  "studio.vocab.file.columnOf": "Spalte {number}, beginnt mit „{text}“",
  "studio.vocab.file.noColumn": "Nicht in dieser Datei",
  "studio.vocab.file.heading": "Die erste Zeile benennt die Spalten",
  "studio.snippets.variables": "Füllt sich von selbst aus:",
  "studio.snippets.preview": "Jetzt würde eingefügt: {text}",
  "studio.snippets.unknown":
    "Wird unverändert eingefügt, weil Sonolect es nicht kennt: {names}",
  "studio.snippets.variable.date": "Datum",
  "studio.snippets.variable.dateLong": "Langes Datum",
  "studio.snippets.variable.dateIso": "2026-12-31",
  "studio.snippets.variable.time": "Uhrzeit",
  "studio.snippets.variable.weekday": "Wochentag",
  "studio.snippets.variable.name": "Mein Name",
  "studio.snippets.variable.firstName": "Mein Vorname",
  "studio.snippets.variable.email": "Meine E-Mail-Adresse",
  "studio.snippets.variable.clipboard": "Zuletzt Kopiertes",
  "studio.snippets.variable.cursor": "Schreibmarke hierhin",
  "studio.snippets.clipboardHint":
    "Was Sie kopiert haben, wird nur gelesen, wenn Sie den Textbaustein sagen, und nie, wenn es von einem Passwortmanager stammt. Es wird eingefügt, aber nicht aufbewahrt: Ihre Bibliothek zeigt nur, wo es stand.",
  "studio.snippets.cursorHint":
    "In den meisten Apps springt die Schreibmarke an ihre Stelle. In einem Terminal bleibt sie am Ende.",
  "studio.snippets.warnClipboard.one":
    "Der Textbaustein „{name}“ fügt ein, was Sie zuletzt kopiert haben. Lesen Sie ihn, bevor Sie ihn hinzufügen: Er könnte etwas Privates in eine Nachricht setzen.",
  "studio.snippets.warnClipboard.other":
    "{count} Textbausteine fügen ein, was Sie zuletzt kopiert haben. Lesen Sie sie, bevor Sie sie hinzufügen: So könnte etwas Privates in eine Nachricht geraten.",
  "studio.snippets.you": "Über Sie",
  "studio.snippets.you.hint":
    "Für Textbausteine, in denen Ihr Name oder Ihre E-Mail-Adresse vorkommt. Bleibt auf diesem Gerät.",
  "studio.snippets.you.name": "Ihr Name",
  "studio.snippets.you.email": "Ihre E-Mail-Adresse",
  "studio.rules.title": "Schreibstil",
  "studio.rules.hint":
    "Wie Ihre Worte aufgeschrieben werden. Das geschieht auf Ihrem Computer, noch vor einer Bereinigung durch KI.",
  "studio.rules.written": "Geschrieben",
  "studio.rules.written.effect": "Großbuchstaben, Punkte, kein „äh“.",
  "studio.rules.chat": "Chat",
  "studio.rules.chat.effect": "Kein Punkt nach einem einzelnen Satz.",
  "studio.rules.small": "Kleinbuchstaben",
  "studio.rules.small.effect":
    "Locker: keine Großbuchstaben, kein Punkt am Schluss.",
  "studio.rules.asSaid": "Wie gesprochen",
  "studio.rules.asSaid.effect": "Jedes Wort bleibt, auch „äh“.",
  "studio.rules.example":
    "Ähm, ich ich habe den Bericht fertig. Komma, rufen Sie mich morgen um zehn an.",
  "studio.rules.said": "Was Sie sagen",
  "studio.rules.result": "Was geschrieben wird",
  "studio.rules.more": "Jede Regel einzeln einstellen",
  "studio.rules.capitals": "Sätze mit einem Großbuchstaben beginnen",
  "studio.rules.capitals.effect":
    "Wörter aus Ihrem Wörterbuch bleiben immer, wie sie dort stehen.",
  "studio.rules.fillers": "„Äh“ und doppelt gesagte Wörter weglassen",
  "studio.rules.fillers.effect":
    "„Ich ich komme“ wird zu „Ich komme“. „Sehr sehr“ bleibt.",
  "studio.rules.punctuation": "Gesprochene Satzzeichen schreiben",
  "studio.rules.punctuation.effect":
    "Machen Sie eine Pause, sagen Sie „Fragezeichen“ oder „Komma“, und sprechen Sie weiter. „Anführungszeichen auf … Anführungszeichen zu“ geht ohne Pause.",
  "studio.rules.lists": "Listen schreiben",
  "studio.rules.lists.effect":
    "Sagen Sie „Nummer eins …, Nummer zwei …“ oder vor jedem Punkt „Aufzählungspunkt“.",
  "studio.rules.digits": "Zahlen in Ziffern schreiben",
  "studio.rules.digits.effect":
    "Ab 10, auf Englisch und Französisch: „twenty-five percent“ wird zu „25%“.",
  "studio.rules.finalStop": "Punkt am Ende",
  "studio.rules.finalStop.always": "Immer",
  "studio.rules.finalStop.several": "Nur nach mehreren Sätzen",
  "studio.rules.finalStop.never": "Nie",
  "studio.rules.moreFillers": "Auch weglassen",
  "studio.rules.moreFillers.placeholder": "sozusagen, irgendwie",
  "studio.keys.space": "Leertaste",
  "studio.keys.enter": "Eingabe",
  "studio.keys.backspace": "Rücktaste",
  "studio.keys.delete": "Entf",
  "studio.keys.insert": "Einfg",
  "studio.keys.home": "Pos1",
  "studio.keys.end": "Ende",
  "studio.keys.pageUp": "Bild auf",
  "studio.keys.pageDown": "Bild ab",
  "studio.keys.up": "Pfeil auf",
  "studio.keys.down": "Pfeil ab",
  "studio.keys.left": "Pfeil links",
  "studio.keys.right": "Pfeil rechts",
  "studio.keys.leftCtrl": "Strg links",
  "studio.keys.rightCtrl": "Strg rechts",
  "studio.keys.leftAlt": "Alt links",
  "studio.keys.rightAlt": "Alt rechts (Alt Gr)",
  "studio.keys.capsLock": "Feststelltaste",
  "studio.keys.middleMouse": "Mittlere Maustaste",
  "studio.keys.mouse": "Maustaste {button}",
  "studio.keys.numpad": "Ziffernblock {digit}",
  "studio.keys.ctrl": "Strg",
  "studio.shortcuts.holdOrTap":
    "Zum Sprechen halten oder kurz drücken, damit Sonolect weiter zuhört",
  "studio.shortcuts.works": "Funktioniert",
  "studio.shortcuts.taken": "Von einer anderen App belegt",
  "studio.shortcuts.impossible": "Hier nicht möglich",
  "studio.shortcuts.cancelWhen":
    "Für andere Apps nur gesperrt, während Sie diktieren.",
  "studio.shortcuts.navWhen":
    "Funktioniert, solange Sonolect im Vordergrund ist.",
  "studio.shortcuts.changeKeys": "{keys} ändern ({action})",
  "studio.shortcuts.remove": "Entfernen",
  "studio.shortcuts.removeKeys": "{keys} entfernen ({action})",
  "studio.shortcuts.add": "Weiteres hinzufügen",
  "studio.shortcuts.addTo": "Weiteres Tastenkürzel hinzufügen ({action})",
  "studio.shortcuts.pressHint":
    "Drücken Sie eine Kombination oder eine Funktionstaste. Esc geht zurück.",
  "studio.shortcuts.pressHintAlone":
    "Drücken Sie eine Kombination, eine einzelne Taste wie Strg rechts oder eine Seitentaste der Maus. Esc geht zurück.",
  "studio.shortcuts.trying": "{keys} wird geprüft…",
  "studio.shortcuts.keptTaken":
    "Eine andere App verwendet {keys} bereits. Ihr Tastenkürzel ist unverändert.",
  "studio.shortcuts.keptImpossible":
    "{keys} kann auf diesem Computer nicht verwendet werden. Ihr Tastenkürzel ist unverändert.",
  "studio.shortcuts.useInstead": "Stattdessen {keys} verwenden",
  "studio.shortcuts.use": "{keys} verwenden",
  "studio.shortcuts.useFor": "{keys} verwenden ({action})",
  "studio.shortcuts.pasteLast.what":
    "Noch einmal, in der App im Vordergrund. Auch nach einem Neustart.",
  "studio.shortcuts.copyLast.what": "Um es selbst einzufügen, wo Sie möchten.",
  "studio.shortcuts.retryFailed.what":
    "Transkribiert das letzte, das fehlgeschlagen ist, und fügt es in die App im Vordergrund ein.",
  "studio.shortcuts.undoCancel.what":
    "Einige Sekunden lang, nachdem Sie es abgebrochen haben. Es wird wie gewohnt eingefügt.",
  "studio.shortcuts.assistant.what":
    "Sagen Sie eine Frage oder eine kleine Aufgabe. Die Antwort erscheint in einem kleinen Fenster.",
  "studio.shortcuts.refuseKey":
    "Diese Taste kann hier kein Tastenkürzel sein. Versuchen Sie eine andere.",
  "studio.shortcuts.refuseReserved":
    "Diese Kombination behält Windows für sich. Versuchen Sie eine andere.",
  "studio.shortcuts.warnApps":
    "Auch andere Apps verwenden diese Kombination. Solange Sonolect offen ist, kommt sie bei ihnen nicht mehr an.",
  "studio.shortcuts.warnMouse":
    "Solange Sonolect offen ist, tut diese Taste nicht mehr, was sie sonst tut, zum Beispiel eine Seite zurückgehen.",
  "studio.shortcuts.warnAlone":
    "Diese Taste brauchen Sie auch für andere Tastenkürzel. Folgt innerhalb einer Sekunde eine weitere Taste, wird nichts diktiert.",
  "studio.shortcuts.warnLanguage":
    "Windows wechselt mit diesen Tasten vielleicht auch die Sprache der Tastatur.",
  "studio.shortcuts.warnAltGr":
    "Auf vielen Tastaturen schreiben diese Tasten ein Zeichen wie @ oder €. Solange Sonolect offen ist, tun sie das nicht mehr.",
  "studio.shortcuts.tap": "Wenn Sie die Taste zum Halten nur kurz drücken",
  "studio.shortcuts.tap.tap": "Bis zum nächsten Drücken weiter zuhören",
  "studio.shortcuts.tap.doubleTap": "Nach zweimaligem Drücken weiter zuhören",
  "studio.shortcuts.tap.off": "Nichts weiter tun",
  "studio.shortcuts.holdTime": "Kurz drücken oder halten",
  "studio.shortcuts.holdTime.from": "Ab {seconds} s zählt ein Druck als Halten",
  "studio.shortcuts.holdTime.effect":
    "Länger, wenn das Diktat nach kurzem Drücken endet. Kürzer, wenn es nach einem kurzen Wort weiterläuft.",
  "studio.shortcuts.holdTime.try":
    "Ausprobieren: hier drücken oder Ihre Tasten nehmen",
  "studio.shortcuts.holdTime.tap": "{seconds} s: kurz gedrückt.",
  "studio.shortcuts.holdTime.hold":
    "{seconds} s: gehalten. Beim Loslassen endet das Diktat.",
  "studio.shortcuts.seeAll": "Alle Tastenkürzel ansehen",
  "studio.shortcuts.sheetTitle": "Tastenkürzel",
  "studio.shortcuts.sheetClose": "Schließen",
  "studio.shortcuts.sheetEverywhere": "Diktieren, in jeder App",
  "studio.shortcuts.sheetPreview": "Diktieren, nur auf dieser Seite",
  "studio.shortcuts.sheetSonolect": "In Sonolect",
  "studio.shortcuts.sheetTranscript": "Im Transkript",
  "studio.shortcuts.sheetLibrary": "In der Bibliothek",
  "studio.shortcuts.listMove": "Nächste oder vorige Aufnahme",
  "studio.shortcuts.listOpen": "Öffnen",
  "studio.shortcuts.listCopy": "Text kopieren",
  "studio.shortcuts.listDelete": "Löschen",
  "studio.shortcuts.listUndo": "Letztes Löschen rückgängig machen",
  "studio.shortcuts.listSelect": "Auswählen",
  "studio.shortcuts.listSelectAll": "Alle auswählen",
  "studio.palette.trash": "Papierkorb öffnen",
  "studio.palette.trash.words":
    "gelöscht, wiederherstellen, zurückholen, Mülleimer",
  "studio.palette.tags.words": "Tag, Ordner, ordnen, Kategorie, umbenennen",
  "studio.shortcuts.sheetShow": "Diese Liste zeigen",
  "studio.shortcuts.undo": "Rückgängig",
  "studio.shortcuts.redo": "Wiederholen",
  "studio.shortcuts.sheetChange": "In den Einstellungen ändern",
  "toast.shortcutTaken":
    "Eine andere App verwendet {keys} bereits. Wählen Sie in den Einstellungen ein anderes Tastenkürzel.",
  "toast.shortcutFails":
    "{keys} funktioniert auf diesem Computer nicht. Wählen Sie in den Einstellungen ein anderes Tastenkürzel.",
  "bubble.paste.elevated":
    "Kopiert. Dieses Fenster läuft als Administrator: Drücken Sie selbst {key}.",
  "bubble.paste.noField":
    "Kopiert. Es war kein Textfeld offen: Klicken Sie dorthin, wo der Text stehen soll, und drücken Sie {key}.",
  "bubble.paste.notTaken":
    "Kopiert. Die App hat den Text nicht angenommen: Klicken Sie dorthin, wo er stehen soll, und drücken Sie {key}.",
  "bubble.paste.targetGone":
    "Kopiert. Das Fenster, in das Sie diktiert haben, ist geschlossen. Drücken Sie {key} dort, wo Sie den Text brauchen.",
  "bubble.paste.targetRefused":
    "Kopiert. Das Fenster, in das Sie diktiert haben, blieb im Hintergrund. Gehen Sie dorthin zurück, und drücken Sie {key}.",
  "bubble.paste.switched":
    "Kopiert. Ein anderes Fenster kam in den Vordergrund. Drücken Sie {key} dort, wo Sie den Text brauchen.",
  "bubble.paste.replaced":
    "Inzwischen wurde etwas anderes kopiert. Ihr Diktat liegt jetzt in der Zwischenablage: Drücken Sie {key}.",
  "bubble.paste.notAllowed":
    "Kopiert. macOS lässt Sonolect noch nicht einfügen: siehe „Einfügen“ in den Einstellungen. Drücken Sie bis dahin {key}.",
  "bubble.paste.lineBreak":
    "Nicht eingefügt: Ein Zeilenumbruch allein könnte hier einen Befehl ausführen.",
  "bubble.paste.enterMissed": "Eingefügt. Drücken Sie die Eingabetaste selbst.",
  "bubble.paste.enterHeldBack":
    "Eingefügt. In einem Terminal drücken Sie die Eingabetaste selbst.",
  "bubble.paste.linesJoined":
    "In einer Zeile eingefügt, damit nichts von selbst ausgeführt wird.",
  "bubble.paste.enterFailed": "Die Eingabetaste konnte nicht gedrückt werden.",
  "studio.paste.title": "Wohin Ihr Text geht",
  "studio.paste.hint":
    "Sonolect fügt ein Diktat in die App ein, in der Sie schreiben.",
  "studio.paste.auto": "Automatisch einfügen",
  "studio.paste.auto.effect":
    "Aus: Ihr Text wird nur kopiert, und Sie fügen ihn ein, wo Sie möchten.",
  "studio.paste.where": "In welches Fenster",
  "studio.paste.where.start": "Das Fenster, in dem ich angefangen habe",
  "studio.paste.where.start.effect":
    "Sie können sich beim Sprechen etwas anderes ansehen.",
  "studio.paste.where.current": "Das Fenster, das am Ende vorn ist",
  "studio.paste.where.current.effect":
    "Gehen Sie dorthin, wo der Text hingehört, bevor Sie aufhören.",
  "studio.paste.keep": "Diktat in der Zwischenablage lassen",
  "studio.paste.keep.effect":
    "Aus: Was Sie vorher kopiert hatten, kommt zurück. Ein Diktat erscheint nie unter Win+V.",
  "studio.paste.keep.effect.text":
    "Aus: Der Text, den Sie vorher kopiert hatten, kommt zurück.",
  "studio.macAccess.title": "Sonolect einfügen lassen",
  "studio.macAccess.hint":
    "Zum Einfügen drückt Sonolect ⌘V für Sie. macOS erlaubt das, sobald Sie Sonolect unter Datenschutz & Sicherheit, Bedienungshilfen einschalten. Bis dahin werden Ihre Worte nur kopiert.",
  "studio.macAccess.open": "Einstellungen des Mac öffnen",
  "studio.macAccess.done": "Sonolect kann jetzt einfügen.",
  "studio.paste.rules.title": "Apps, die etwas anderes brauchen",
  "studio.paste.rules.hint":
    "Sonolect kennt die meisten Terminals und Editoren. Fügen Sie eine App hinzu, wenn das Einfügen dort nicht klappt oder nach jedem Diktat die Eingabetaste gedrückt werden soll. In einem Terminal geschieht das nie automatisch.",
  "studio.paste.rules.method": "Einfügen mit",
  "studio.paste.rules.enter": "Danach drücken",
  "studio.paste.rules.add": "Die zuletzt benutzte App hinzufügen",
  "studio.paste.rules.added": "{app} steht in der Liste.",
  "studio.paste.rules.already": "{app} steht schon in der Liste.",
  "studio.paste.rules.removed": "In {app} wird wieder wie üblich eingefügt.",
  "studio.paste.rules.noApp":
    "Noch keine andere App. Öffnen Sie die gewünschte App, kommen Sie zurück, und versuchen Sie es noch einmal.",
  "studio.paste.rules.remove": "{app} entfernen",
  "studio.paste.method.auto": "Was zur App passt",
  "studio.paste.method.ctrlV": "Strg+V",
  "studio.paste.method.ctrlShiftV": "Strg+Umschalt+V",
  "studio.paste.method.shiftInsert": "Umschalt+Einfg",
  "studio.paste.method.type": "Tippen, Buchstabe für Buchstabe",
  "studio.paste.method.copy": "Nichts: nur kopieren",
  "studio.paste.enter.none": "Nichts",
  "studio.paste.enter.enter": "Eingabe",
  "studio.paste.enter.ctrlEnter": "Strg+Eingabe",
  "native.selectionUnreadable": "Die Auswahl konnte nicht gelesen werden.",
  "native.selectionWindowsOnly":
    "Die Auswahl lässt sich nur unter Windows lesen.",
  "native.selectionNoApp": "Keine App ist im Vordergrund.",
  "native.selectionTerminal":
    "Eine Auswahl in einem Terminal kann nicht geändert werden.",
  "native.selectionElevated":
    "Dieses Fenster hat Administratorrechte. Deshalb kann Sonolect die Auswahl nicht lesen.",
  "native.selectionSwitched": "Ein anderes Fenster kam in den Vordergrund.",
  "native.clipboardBusy":
    "Ein anderes Programm blockiert gerade die Zwischenablage.",
  "studio.files.title": "Dateien zum Transkribieren",
  "studio.files.drop": "Audio- oder Videodateien hier ablegen",
  "studio.files.dropNow": "Zum Transkribieren loslassen",
  "studio.files.hint":
    "MP3, M4A, WAV, FLAC, OGG, MP4, MOV, MKV und WebM, jeweils bis zu vier Stunden. Die Dateien bleiben, wo sie sind.",
  "studio.files.pick": "Dateien auswählen",
  "studio.files.kind": "Audio und Video",
  "studio.files.count": "{done} von {total} fertig",
  "studio.files.clear": "Fertige entfernen",
  "studio.files.waiting": "wartet",
  "studio.files.working": "Wird transkribiert…",
  "studio.files.saved": "in der Bibliothek gespeichert",
  "studio.files.cut":
    "nur die ersten vier Stunden, in der Bibliothek gespeichert",
  "studio.files.open": "Öffnen",
  "studio.files.openNamed": "Text von {name} öffnen",
  "studio.files.progress": "Fortschritt von {name}",
  "studio.files.retry": "{name} noch einmal versuchen",
  "studio.files.cancel": "Transkribieren von {name} abbrechen",
  "studio.files.remove": "{name} von der Liste nehmen",
  "toast.filesNotMedia":
    "Nur Audio- und Videodateien lassen sich transkribieren.",
  "native.fileUnreadable": "Diese Datei kann nicht gelesen werden.",
  "native.fileNoSound": "In dieser Datei ist kein Ton.",
  "native.fileGone":
    "Diese Datei steht nicht mehr in der Liste. Fügen Sie sie noch einmal hinzu.",
  "native.fileCancelled": "Das Transkribieren wurde abgebrochen.",
  "native.fileTwice": "Diese Datei wird bereits transkribiert.",
  "bubble.phase.learned": "Wort gelernt",
  "bubble.phase.newWord": "Neues Wort?",
  "bubble.remember": "Merken",
  "studio.dictationSettings.fitCursor":
    "An den Text bei der Schreibmarke anschließen",
  "studio.dictationSettings.fitCursor.effect":
    "Mitten in einem Satz beginnt ein Diktat klein und setzt ein Leerzeichen. Der Text um die Schreibmarke wird auf diesem Gerät gelesen und nie gespeichert. In Code-Editoren und Terminals geschieht das nicht.",
  "studio.dictationSettings.learnWords": "Wörter, die Sie korrigieren",
  "studio.dictationSettings.learnWords.learn": "Lernen",
  "studio.dictationSettings.learnWords.ask": "Erst fragen",
  "studio.dictationSettings.learnWords.off": "Nichts tun",
  "studio.dictationSettings.learnWords.effect":
    "Wenn Sie einen Namen innerhalb einer halben Minute nach einem Diktat korrigieren oder in einem Transkript, das Sie in Ihrer Bibliothek speichern, kann er in Ihr Wörterbuch kommen. Nur das Wort wird gespeichert, und Sie können es jederzeit wieder entfernen.",
  "studio.dictationSettings.learnWords.transcripts":
    "Wenn Sie einen Namen in einem Transkript korrigieren und es in Ihrer Bibliothek speichern, kann er in Ihr Wörterbuch kommen. Nur das Wort wird gespeichert, und Sie können es jederzeit wieder entfernen.",
  "studio.commands.title": "Terminals und Code-Editoren",
  "studio.commands.terminals": "In Terminals Befehle schreiben",
  "studio.commands.terminals.effect":
    "Ein einzelner Satz bekommt keinen Großbuchstaben, keinen Punkt und kein Leerzeichen danach: „git status“. Mehrere Sätze bleiben, wie sie sind, damit eine Nachricht an Claude Code oder Codex gut lesbar ist.",
  "studio.commands.editors": "In Code-Editoren ebenso",
  "studio.commands.editors.effect":
    "Für das Terminal in VS Code oder Cursor. Kommentare und Dokumente werden dann auch so geschrieben.",
  "studio.ownProgram.title": "Ihre eigenen Programme",
  "studio.ownProgram.hint":
    "Für alle, die Skripte schreiben: Jedes Diktat geht durch ein Programm von Ihnen, bevor es eingefügt wird. Es läuft auf diesem Computer mit Ihren Rechten. Wählen Sie deshalb nur eines, dem Sie vertrauen.",
  "studio.ownProgram.hint.windows":
    "Für alle, die Skripte schreiben: Ein Programm von Ihnen kann jedes Diktat ändern, bevor es eingefügt wird. Über das Menü der Sprechblase kann es auch einen Text ändern, den Sie markiert haben. Es läuft auf diesem Computer mit Ihren Rechten. Wählen Sie deshalb nur eines, dem Sie vertrauen.",
  "studio.ownProgram.gone":
    "Dieses Programm gibt es nicht mehr. Es ändert deshalb nichts.",
  "studio.ownProgram.changed":
    "Diese Datei ist nicht mehr die, die Sie gewählt haben. Sie wird deshalb nicht ausgeführt.",
  "studio.ownProgram.accept": "So ausführen, wie sie jetzt ist",
  "studio.ownProgram.each": "Jedes Diktat geht hindurch",
  "studio.ownProgram.kind": "Programme und Skripte",
  "studio.ownProgram.choose": "Programm wählen",
  "studio.ownProgram.another": "Weiteres hinzufügen",
  "studio.ownProgram.remove": "Nicht mehr verwenden",
  "studio.ownProgram.try": "Mit diesem Text ausprobieren",
  "studio.ownProgram.which": "Programm",
  "studio.ownProgram.sample": "Bitte schicken Sie mir den Bericht ASAP.",
  "studio.ownProgram.run": "Ausprobieren",
  "studio.ownProgram.answer": "Die Antwort:",
  "studio.ownProgram.how": "So schreiben Sie eines",
  "studio.ownProgram.how.windows":
    "Ein PowerShell-Skript (.ps1) oder ein Programm (.exe). Es bekommt den Text als Eingabe, und was es ausgibt, tritt an dessen Stelle. Dieses Skript ersetzt ein Wort:",
  "studio.ownProgram.how.others":
    "Ein Skript oder Programm, das ausgeführt werden darf. Es bekommt den Text als Eingabe, und was es ausgibt, wird eingefügt. Dieses Skript ersetzt ein Wort:",
  "studio.ownProgram.how.more":
    "SONOLECT_LANGUAGE enthält die gesprochene Sprache, SONOLECT_APP die App, in die Sie diktieren. Das Programm hat 5 Sekunden. Dauert es länger, schlägt es fehl oder gibt es nichts aus, wird der Text eingefügt, wie er war. Was es startet, endet mit ihm. Eine Einrichtungsdatei enthält das Programm nicht.",
  "bubble.ownProgram.notStarted":
    "Unverändert: Ihr Programm konnte nicht gestartet werden.",
  "bubble.ownProgram.failed":
    "Unverändert: Ihr Programm hat einen Fehler gemeldet.",
  "bubble.ownProgram.slow":
    "Unverändert: Ihr Programm brauchte länger als 5 Sekunden.",
  "bubble.ownProgram.unusable":
    "Unverändert: Ihr Programm hat keinen Text ausgegeben.",
  "bubble.ownProgram.changed":
    "Unverändert: Ihr Programm ist nicht mehr die Datei, die Sie gewählt haben. Sehen Sie in den Einstellungen nach.",
  "bubble.ownProgram.nothing":
    "Markieren Sie zuerst einen Text, und wählen Sie das Programm dann erneut.",
  "studio.words.ownProgram":
    "Skript, PowerShell, automatisieren, Befehl, ersetzen",
  "native.ownProgramKind":
    "Wählen Sie ein Programm (.exe) oder ein PowerShell-Skript (.ps1).",
  "native.ownProgramMost": "Entfernen Sie zuerst eines Ihrer Programme.",
  "studio.aiTools.title": "KI-Werkzeuge",
  "studio.aiTools.hint":
    "Ein KI-Werkzeug auf diesem Computer, zum Beispiel eine Programmierhilfe, kann in Ihrer Sonolect-Bibliothek nachschlagen. Es startet das Leseprogramm von Sonolect selbst: Kein Port wird geöffnet, und es kann nur lesen.",
  "studio.aiTools.enabled": "KI-Werkzeuge dürfen meine Bibliothek lesen",
  "studio.aiTools.enabled.effect":
    "Das Werkzeug sendet das Gelesene womöglich an seinen eigenen Online-Dienst, auch wenn Sonolect nur auf diesem Computer arbeitet.",
  "studio.aiTools.dictations": "Auch Diktate",
  "studio.aiTools.dictations.effect":
    "Was Sie in andere Apps diktiert haben: Nachrichten, E-Mails, Dokumente. Ältere Aufnahmen, importierte Transkripte und Sprachnotizen vom Telefon gehören auch dazu, weil sie nicht verraten, was sie sind.",
  "studio.aiTools.configure":
    "Tragen Sie das in die Konfiguration Ihres KI-Werkzeugs ein:",
  "studio.aiTools.copied": "Konfiguration kopiert.",
  "studio.aiTools.used": "Letzte Anfragen",
  "studio.aiTools.neverUsed": "Bisher hat kein Werkzeug etwas angefragt.",
  "studio.aiTools.unnamed": "Werkzeug ohne Namen",
  "studio.assistant.title": "Assistent",
  "studio.assistant.hint":
    "Stellen Sie eine Frage oder geben Sie eine kleine Aufgabe per Sprache, und lesen Sie die Antwort in einem kleinen Fenster. Ihr Textmodell antwortet. Nichts wird aufbewahrt, außer Sie speichern es.",
  "studio.assistant.noModel": "Der Assistent braucht ein Textmodell.",
  "studio.assistant.usual":
    "{model} braucht für eine Antwort meist etwa {time}. Das wurde auf diesem Computer gemessen.",
  "studio.assistant.shortcut": "Tastenkürzel zum Fragen",
  "studio.assistant.reads": "Darf meine Bibliothek lesen",
  "studio.assistant.reads.effect":
    "Er schaut in Ihre Notizen, Diktate und Aufnahmen, wenn es in einer Frage um sie gehen könnte. Nur mit einem Textmodell auf diesem Computer.",
  "studio.assistant.adds": "Darf Notizen und Wörter vorschlagen",
  "studio.assistant.adds.effect":
    "Eine neue Notiz oder ein Wort für das Wörterbuch. Sie sehen alles, bevor es hinzugefügt wird, und sagen Ja oder Nein.",
  "studio.assistant.sees": "Darf das Fenster sehen, in dem ich bin",
  "studio.assistant.sees.effect":
    "Wenn Sie per Sprache fragen und nichts markiert ist, geht ein Bild dieses Fensters mit Ihrer Frage mit. Nur mit einem Textmodell auf diesem Computer, das Bilder sehen kann. Es wird nie gespeichert und ist weg, sobald Sie den Assistenten schließen.",
  "studio.assistant.type": "Frage eintippen",
  "assistant.title": "Assistent",
  "assistant.close": "Schließen",
  "assistant.empty":
    "Stellen Sie eine Frage, oder geben Sie eine kleine Aufgabe.",
  "assistant.empty.kept":
    "Wenn Sie dieses Fenster schließen, ist sein Inhalt weg.",
  "assistant.usual":
    "Das gewählte Modell braucht für eine Antwort meist etwa {time}.",
  "assistant.usual.short": "Meist etwa {time}",
  "assistant.ask.label": "Ihre Frage",
  "assistant.ask.first": "Fragen Sie etwas",
  "assistant.ask.further": "Fragen Sie weiter",
  "assistant.ask.send": "Fragen",
  "assistant.speak": "Per Sprache fragen",
  "assistant.speak.taken":
    "Sonolect ist mit einer anderen Aufnahme beschäftigt. Sie können Ihre Frage eintippen.",
  "assistant.hearing.starting": "Einen Moment…",
  "assistant.hearing.listening": "Hört zu. Stellen Sie Ihre Frage.",
  "assistant.hearing.transcribing": "Schreibt Ihre Frage auf…",
  "assistant.hearing.done": "Fertig",
  "assistant.phase.waiting": "Wartet auf das Ende Ihres Diktats",
  "assistant.phase.loading": "Lädt das Textmodell",
  "assistant.phase.reading": "Liest Ihre Frage",
  "assistant.phase.thinking": "Denkt nach",
  "assistant.phase.writing": "Schreibt",
  "assistant.phase.searching": "Schaut in Ihre Bibliothek",
  "assistant.phase.online": "Wartet auf {name}",
  "assistant.slow":
    "Dieser Computer braucht dafür etwas Zeit. Ein kleineres Textmodell antwortet früher.",
  "assistant.stop": "Anhalten",
  "assistant.stopped": "Sie haben diese Antwort angehalten.",
  "assistant.again": "Noch einmal",
  "assistant.edit": "Frage ändern",
  "assistant.askAgain": "Noch einmal fragen",
  "assistant.settings": "Einstellungen öffnen",
  "assistant.noModel.title": "Es gibt noch kein Textmodell",
  "assistant.noModel.what":
    "Der Assistent antwortet mit dem Textmodell, das auch Ihre Diktate bereinigt. Wählen Sie eines, auf diesem Computer oder online.",
  "assistant.noModel.lead": "Textmodell wählen",
  "assistant.onlyLocal.title": "„Nur lokal“ ist an",
  "assistant.onlyLocal.what":
    "Ihr Textmodell ist online, und so verlässt kein Text den Computer. Wählen Sie ein Modell auf diesem Computer, oder ändern Sie den Modus.",
  "assistant.fault.tooLong":
    "Diese Frage ist zu lang. Kürzen Sie sie, oder markieren Sie einen langen Text in seiner App, und fragen Sie danach.",
  "assistant.fault.tooLong.short": "Diese Frage ist zu lang. Kürzen Sie sie.",
  "assistant.fault.empty":
    "Das Modell hat keine Antwort gegeben. Versuchen Sie es noch einmal, oder wählen Sie ein anderes Textmodell.",
  "assistant.cut": "Die Antwort wurde zu lang, deshalb fehlt ihr Ende.",
  "assistant.partly": "Ein Teil Ihrer Frage wurde nicht verstanden.",
  "assistant.withoutTools":
    "Dieses Textmodell kann weder von selbst in Ihre Bibliothek schauen noch Notizen und Wörter vorschlagen.",
  "assistant.selection": "Markierter Text",
  "assistant.selection.in": "Markiert in {app}",
  "assistant.selection.cut":
    "Nur der Anfang wurde gelesen: Er ist zu lang für den Assistenten.",
  "assistant.selection.notRead":
    "Falls dort ein Text markiert ist, hat der Assistent ihn nicht gesehen.",
  "assistant.insert": "Einfügen",
  "assistant.replace": "Markierung ersetzen",
  "assistant.insert.blocked":
    "Diese Antwort betrifft nur einen Teil des Textes und kann die Markierung deshalb nicht ersetzen. Sie können sie kopieren.",
  "assistant.insert.changed":
    "Kopiert, nicht eingefügt: Dort ist jetzt etwas anderes markiert. Drücken Sie {key} dort, wo Sie den Text brauchen.",
  "assistant.insert.selected":
    "Kopiert, nicht eingefügt: Dort ist ein Text markiert, und er würde ersetzt. Drücken Sie {key} dort, wo Sie den Text brauchen.",
  "assistant.insert.unchecked":
    "Kopiert, nicht eingefügt: Sonolect konnte nicht sehen, was dort markiert ist. Drücken Sie {key} dort, wo Sie den Text brauchen.",
  "assistant.insert.failed":
    "Das konnte weder eingefügt noch kopiert werden. Speichern Sie es als Notiz.",
  "assistant.copied": "Kopiert",
  "assistant.save": "Als Notiz speichern",
  "assistant.saved": "Gespeichert",
  "assistant.from.here": "Auf diesem Computer beantwortet.",
  "assistant.from.server": "Vom Server {name} beantwortet.",
  "assistant.from.online": "Online von {name} beantwortet.",
  "assistant.from.read": "Dafür gelesen: {names}.",
  "assistant.from.unread": "Ihre Bibliothek wurde dafür nicht gelesen.",
  "assistant.look": "In meiner Bibliothek nachsehen",
  "assistant.add.note": "Diese Notiz hinzufügen?",
  "assistant.add.word": "Dieses Wort ins Wörterbuch aufnehmen?",
  "assistant.add.heardAs": "statt „{words}“",
  "assistant.add.instead":
    "„{heard}“ wird jetzt „{entry}“ geschrieben. Wenn Sie dies hinzufügen, wird daraus „{word}“.",
  "assistant.add.warning":
    "Der Assistent hat Texte gelesen, die andere geschrieben haben können. Fügen Sie dies nur hinzu, wenn Sie es wollten.",
  "assistant.add.failed": "Das konnte nicht hinzugefügt werden.",
  "assistant.add.yes": "Ja, hinzufügen",
  "assistant.add.no": "Nein",
  "assistant.add.declined": "Nicht hinzugefügt.",
  "assistant.added.note": "Notiz hinzugefügt.",
  "assistant.added.word": "Ins Wörterbuch aufgenommen.",
  "assistant.undo": "Rückgängig machen",
  "assistant.undo.done": "Rückgängig gemacht.",
  "assistant.undo.kept":
    "Seitdem geändert oder gelöscht. Es wurde nichts rückgängig gemacht.",
  "assistant.undo.failed": "Das ließ sich nicht rückgängig machen.",
  "assistant.picture.take": "Ein Fenster zeigen",
  "assistant.picture.take.hint":
    "Das Fenster hinter diesem zeigen. Sie sehen das Bild, bevor es gesendet wird.",
  "assistant.picture.app": "Bild von {app}",
  "assistant.picture.window": "Bild eines Fensters",
  "assistant.picture.screen": "Bild des ganzen Bildschirms",
  "assistant.picture.stays":
    "Geht mit Ihrer Frage mit und bleibt auf diesem Computer.",
  "assistant.picture.goesTo": "Wird mit Ihrer Frage an {name} gesendet.",
  "assistant.picture.blind":
    "Dieses Textmodell kann keine Bilder sehen. Wählen Sie eines, das es kann, etwa Qwen3.5 oder Gemma.",
  "assistant.picture.toScreen": "Den ganzen Bildschirm zeigen",
  "assistant.picture.toWindow": "Nur das Fenster zeigen",
  "assistant.picture.remove": "Das Bild entfernen",
  "assistant.picture.ready": "Das Bild ist da. Stellen Sie Ihre Frage.",
  "assistant.ask.picture": "Fragen Sie etwas zum Bild",
  "assistant.unseen.elsewhere":
    "Der Assistent hat Ihren Bildschirm nicht gesehen: Dieses Textmodell läuft nicht auf diesem Computer.",
  "assistant.unseen.blind":
    "Der Assistent hat Ihren Bildschirm nicht gesehen: Dieses Textmodell kann keine Bilder sehen.",
  "assistant.unseen.tooLong":
    "Der Assistent hat Ihren Bildschirm nicht gesehen: Neben einer so langen Frage ist kein Platz für ein Bild.",
  "assistant.unseen.failed":
    "Der Assistent hat Ihren Bildschirm nicht gesehen: Es ließ sich kein Bild davon machen.",
  "assistant.ready": "Die Antwort ist da.",
  "assistant.ready.asks": "Der Assistent möchte etwas hinzufügen.",
  "studio.tray.listening": "Sonolect: hört zu",
  "studio.tray.recording": "Sonolect: nimmt auf",
  "studio.tray.working": "Sonolect: transkribiert",
  "studio.tray.problem": "Sonolect: {detail}",
  "studio.tray.stopped":
    "Sonolect: reagiert nicht mehr. Klicken Sie, um es noch einmal zu versuchen.",
  "studio.tray.shortcutTaken": "Sonolect: eine andere App verwendet {keys}",
  "studio.tray.changeShortcut": "{keys} ändern (von anderer App belegt)",
  "studio.tray.start": "Diktat starten",
  "studio.tray.stop": "Diktat beenden",
  "studio.tray.stopRecording": "Aufnahme beenden",
  "studio.tray.cancel": "Diktat abbrechen",
  "studio.tray.undoCancel": "Abgebrochenes Diktat zurückholen",
  "studio.tray.retryFailed": "Fehlgeschlagenes Diktat noch einmal versuchen",
  "studio.tray.notes": "Notizfenster öffnen",
  "studio.tray.ask": "Assistenten fragen",
  "studio.tray.pasteLast": "Letztes Diktat einfügen",
  "studio.tray.copyLast": "Letztes Diktat kopieren",
  "studio.tray.ownProgram": "{name} auf die Auswahl anwenden",
  "studio.tray.ownPrograms": "Auf die Auswahl anwenden",
  "studio.tray.copied": "Das letzte Diktat wurde kopiert, nicht eingefügt.",
  "studio.tray.notCopied": "Das letzte Diktat konnte nicht kopiert werden.",
  "studio.tray.microphone": "Mikrofon",
  "studio.tray.language": "Gesprochene Sprache",
  "studio.tray.cleanup": "Bereinigung",
  "studio.tray.quiet": "Leise Stimme",
  "studio.tray.spokenStart": "Starten, wenn ich „{words}“ sage",
  "studio.tray.waits": "Sonolect: wartet auf „{words}“",
  "studio.tray.more": "Mehr",
  "studio.tray.freeModel": "Erkennungsmodell aus dem Speicher nehmen",
  "studio.tray.hideBubble": "Sprechblase eine Stunde lang ausblenden",
  "studio.tray.open": "Sonolect öffnen",
  "studio.tray.settings": "Einstellungen",
  "studio.tray.update": "Neu starten und auf {version} aktualisieren",
  "studio.tray.quit": "Sonolect beenden",
  "studio.sounds.title": "Töne und Musik",
  "studio.sounds.on": "Beim Diktieren Töne abspielen",
  "studio.sounds.on.effect":
    "Wenn das Mikrofon zuhört, wenn es nach kurzem Drücken weiter zuhört, wenn es aufhört, wenn Sie abbrechen, wenn der Text da ist und wenn etwas schiefging. Aufnahmen in Sonolect bleiben ohne Töne.",
  "studio.sounds.volume": "Lautstärke",
  "studio.sounds.try": "Anhören",
  "studio.sounds.media": "Musik und andere Apps beim Diktieren",
  "studio.sounds.media.off": "Nichts ändern",
  "studio.sounds.media.off.effect": "Alles spielt weiter.",
  "studio.sounds.media.pause": "Wiedergabe anhalten",
  "studio.sounds.media.pause.effect":
    "Musik und Videos laufen danach weiter. Das geht mit den Playern, die Windows kennt.",
  "studio.sounds.media.mute": "Andere Apps stummschalten",
  "studio.sounds.media.mute.effect":
    "Die anderen Apps spielen ohne Ton weiter. Anrufe bleiben unberührt.",
  "studio.look.title": "Darstellung",
  "studio.look.hint":
    "Für dieses Fenster. Die Sprechblase über Ihren anderen Apps behält ihr dunkles Glas.",
  "studio.look.theme": "Farbschema",
  "studio.look.dark": "Dunkel",
  "studio.look.light": "Hell",
  "studio.look.system": "Wie das System",
  "studio.look.size": "Größe der Texte",
  "studio.look.size.100": "Normal",
  "studio.look.size.110": "Groß",
  "studio.look.size.125": "Größer",
  "studio.look.size.150": "Am größten",
  "studio.bubble.place": "Wo die Sprechblase sitzt",
  "studio.bubble.place.bottom": "Unten am Bildschirm",
  "studio.bubble.place.top": "Oben am Bildschirm",
  "studio.bubble.place.left": "Am linken Rand",
  "studio.bubble.place.right": "Am rechten Rand",
  "studio.bubble.place.own": "Wohin Sie sie gezogen haben",
  "studio.bubble.place.hint":
    "Sie können die Sprechblase auch ziehen. Sie rückt an den nächsten Rand und behält ihren Platz auf diesem Bildschirm.",
  "studio.bubble.screen": "Auf welchem Bildschirm",
  "studio.bubble.screen.window": "Auf dem mit dem aktiven Fenster",
  "studio.bubble.screen.mouse": "Auf dem mit dem Mauszeiger",
  "studio.bubble.hidden": "Die Sprechblase ist bis {time} ausgeblendet.",
  "studio.bubble.showAgain": "Wieder anzeigen",
  "native.bubblePlaceNotSaved":
    "Der Platz der Sprechblase kann nicht gespeichert werden: {reason}",
  "studio.updates.title": "Updates",
  "studio.updates.this": "Das ist Sonolect {version}.",
  "studio.updates.answered": "Zuletzt gesucht: {when}.",
  "studio.updates.daily": "Jeden Tag nach Updates suchen",
  "studio.updates.daily.effect":
    "Einmal am Tag fragt Sonolect GitHub nach der neuesten Version und lädt sie herunter. Sie wird installiert, wenn Sie Sonolect beenden, nie während der Arbeit. Über Sie oder Ihre Aufnahmen wird nichts gesendet.",
  "studio.updates.look": "Jetzt nach Updates suchen",
  "studio.updates.looking": "Es wird nach einer neueren Version gesucht…",
  "studio.updates.fetching": "Die neue Version wird heruntergeladen…",
  "studio.updates.newest": "Sie haben die neueste Version.",
  "studio.updates.unknown":
    "GitHub nennt im Moment keine neueste Version. Versuchen Sie es später noch einmal.",
  "studio.updates.ready": "Sonolect {version} ist bereit",
  "studio.updates.ready.hint":
    "Die neue Version wird installiert, wenn Sie Sonolect beenden, oder jetzt mit einem kurzen Neustart.",
  "studio.updates.ready.busy":
    "Sonolect kann neu starten, sobald fertig ist, woran es arbeitet: eine Aufnahme, eine Transkription, eine Zusammenfassung oder ein Hörbuch.",
  "studio.updates.notes": "Das ist neu",
  "studio.updates.restart": "Neu starten und aktualisieren",
  "studio.updates.waits": "Auf {version} aktualisieren",
  "studio.updates.now": "Jetzt aktualisieren",
  "studio.updates.now.hint":
    "Sonolect schließt sich, aktualisiert sich und öffnet sich von selbst wieder.",
  "studio.updates.later": "Später",
  "studio.updates.restarting":
    "Sonolect wird aktualisiert. Es schließt sich und öffnet sich von selbst wieder.",
  "studio.updates.failed": "Sonolect {version} wurde nicht installiert",
  "studio.updates.failed.hint":
    "Der letzte Versuch hat nicht geklappt, und nichts ging verloren. Versuchen Sie es noch einmal, oder laden Sie diese Version von github.com/samhanoun/sonolect/releases.",
  "studio.updates.failed.again": "Noch einmal versuchen",
  "studio.updates.ask": "Darf Sonolect jeden Tag nach Updates suchen?",
  "studio.updates.ask.yes": "Ja, jeden Tag",
  "studio.updates.ask.no": "Nein, ich suche selbst",
  "studio.report.title": "Problembericht",
  "studio.report.hint":
    "Wenn etwas schiefgeht, hilft dieser Bericht, den Grund zu finden. Er sagt, wann Sonolect gestartet ist, welche Modelle geladen wurden, wie lange Diktate gedauert haben und welche Fehler auftraten.",
  "studio.report.private":
    "Er enthält nie, was Sie diktieren, keine Dateinamen, keine Fenstertitel und keine API-Schlüssel. Nichts wird gesendet: Lesen Sie ihn zuerst, und geben Sie ihn dann der Person, die Ihnen hilft.",
  "studio.report.show": "Bericht anzeigen",
  "studio.report.hide": "Bericht ausblenden",
  "studio.report.label": "Bericht",
  "studio.report.copy": "Kopieren",
  "studio.report.copied": "Der Bericht ist kopiert.",
  "studio.report.notCopied": "Der Bericht konnte nicht kopiert werden.",
  "studio.report.save": "Als Datei speichern",
  "studio.report.delete": "Protokoll löschen",
  "studio.report.deleted": "Das Protokoll ist gelöscht.",
  "studio.report.folder": "Ordner des Protokolls öffnen",
  "studio.happened.title": "Was zuletzt geschah",
  "studio.happened.dictation": "Ihr letztes Diktat, {time}",
  "studio.happened.none": "Seit dem Start von Sonolect wurde nichts diktiert.",
  "studio.happened.seconds": "{seconds} s",
  "studio.happened.waited": "Ihre Wartezeit, vom letzten Wort bis zum Ende",
  "studio.happened.step.microphone": "Das Mikrofon ging an",
  "studio.happened.step.speaking": "Sie haben gesprochen",
  "studio.happened.step.lastWord": "Sonolect wartete auf Ihr letztes Wort",
  "studio.happened.step.speechModel": "Das Erkennungsmodell schrieb den Rest",
  "studio.happened.step.rules":
    "Ihre Regeln und Ihr Wörterbuch wurden angewendet",
  "studio.happened.step.textModel": "Das Textmodell hat daran gearbeitet",
  "studio.happened.step.program": "Ihr eigenes Programm hat daran gearbeitet",
  "studio.happened.step.paste": "Der Text wurde eingesetzt",
  "studio.happened.notices": "Die letzten Hinweise der Sprechblase",
  "studio.happened.notices.none": "Nichts, was Sie wissen sollten.",
  "studio.happened.kept":
    "Beim Beenden vergisst Sonolect das. Der Bericht enthält die Zeiten und die Art jedes Hinweises.",
  "studio.privacy.problemLog": "Problembericht: {reason}",
  "native.noLog": "Auf diesem Computer gibt es kein Protokoll.",
  "native.logFolder": "Der Ordner des Protokolls konnte nicht geöffnet werden.",
  "native.logNotDeleted":
    "Das Protokoll konnte nicht gelöscht werden: {reason}",
  "studio.startup.title": "Sonolect in Windows",
  "studio.startup.withWindows": "Mit Windows starten",
  "studio.startup.withWindows.effect":
    "Sonolect wartet dann im Infobereich, ohne sein Fenster.",
  "studio.startup.hideBubble": "Sprechblase bei Bildschirmfreigabe verbergen",
  "studio.startup.hideBubble.effect":
    "Sie selbst sehen sie weiterhin, ebenso das kleine Fenster für Notizen. In Meetings, Aufzeichnungen und Bildschirmfotos fehlen beide. Bei einem älteren Windows 10 erscheint an ihrer Stelle ein schwarzer Kasten.",
  "studio.startup.words":
    "Diktate per Skript oder mit einem anderen Werkzeug steuern",
  "studio.startup.words.all": "Die Wörter, mit Beispielen",
  "studio.startup.words.hint":
    "Starten Sie Sonolect noch einmal mit einem dieser Wörter. Das bereits laufende Sonolect erledigt den Rest.",
  "studio.startup.word.toggle": "startet oder beendet ein Diktat",
  "studio.startup.word.start": "startet ein Diktat",
  "studio.startup.word.stop": "beendet es und schreibt den Text",
  "studio.startup.word.cancel": "verwirft es",
  "studio.startup.word.pasteLast": "fügt das letzte Diktat noch einmal ein",
  "studio.startup.word.copyLast": "kopiert das letzte Diktat",
  "studio.startup.word.transform":
    "schreibt den markierten Text um; auch der Name einer eigenen Umwandlung geht",
  "studio.startup.word.language":
    "die Sprache der nächsten Diktate; mit „next“ die nächste Ihrer Sprachen",
  "studio.startup.word.microphone":
    "das Mikrofon, mit seinem Namen oder einem Teil davon",
  "studio.startup.word.notes": "öffnet das Notizfenster",
  "studio.startup.word.show": "zeigt dieses Fenster",
  "studio.startup.word.listModels":
    "listet die Erkennungsmodelle auf diesem Computer auf",
  "studio.startup.word.listMicrophones": "listet die Mikrofone auf",
  "studio.startup.codes":
    "Der Rückgabewert ist 0, wenn es erledigt ist, 1, wenn es nicht geklappt hat, 2 bei einem unbekannten Wort oder Namen, 3, wenn Sonolect nicht läuft oder nicht antwortet, 4, wenn es kein Diktat oder nichts aufzulisten gibt.",
  "studio.startup.example.powerShell":
    "Nur mit | Out-Null wartet PowerShell und kennt den Wert.",
  "studio.startup.example.autoHotkey":
    "Strg+Alt+D startet oder beendet ein Diktat, Strg+Alt+F hört auf Französisch.",
  "studio.startup.example.streamDeck":
    "Wählen Sie die Aktion System, Öffnen, und fügen Sie diese Zeile bei App / Datei ein.",
  "studio.startup.example.copy": "Beispiel für {name} kopieren",
  "studio.startup.example.copied": "Das Beispiel für {name} ist kopiert.",
  "native.startupNotChanged":
    "Windows hat Sonolect nicht ändern lassen, was mit Windows startet.",
  "native.startupOnlyWindows":
    "Der Start mit dem Computer geht bisher nur unter Windows.",
  "native.bubbleSharingNotChanged":
    "Windows hat Sonolect nicht ändern lassen, wer die Sprechblase sieht.",
  "bubble.cleanup.changed":
    "Nicht bereinigt: Das Modell hat den Sinn verändert.",
  "bubble.cleanup.failed":
    "Nicht bereinigt: Das Textmodell hat nicht geantwortet.",
  "bubble.cleanup.loading":
    "Noch nicht bereinigt: Das Textmodell wird noch geladen.",
  "bubble.cleanup.notTranslated": "Nicht übersetzt: Das haben Sie gesagt.",
  "bubble.cleanup.slow": "Nicht bereinigt: Das Modell hat zu lange gebraucht.",
  "studio.cleanup.title": "Diktate bereinigen",
  "studio.cleanup.hint":
    "Ein Textmodell entfernt Füllwörter und Wiederholungen und setzt die Satzzeichen richtig, bevor der Text eingefügt wird. Es antwortet nie auf das, was Sie sagen.",
  "studio.cleanup.said": "Sie sagen:",
  "studio.cleanup.example":
    "also äh ich ich denke, wir sollten uns am Montag treffen, nein, am Dienstag, und und die Pläne mitbringen",
  "studio.cleanup.off": "Aus",
  "studio.cleanup.off.effect": "Nur die festen Schreibregeln.",
  "studio.cleanup.off.example":
    "Also ich denke, wir sollten uns am Montag treffen, nein, am Dienstag, und die Pläne mitbringen.",
  "studio.cleanup.light": "Leicht",
  "studio.cleanup.light.effect": "Ihre Worte, ohne die Versprecher.",
  "studio.cleanup.light.example":
    "Ich denke, wir sollten uns am Dienstag treffen, und die Pläne mitbringen.",
  "studio.cleanup.medium": "Mittel",
  "studio.cleanup.medium.effect": "Auch holprige Sätze lesen sich gut.",
  "studio.cleanup.medium.example":
    "Ich denke, wir sollten uns am Dienstag treffen und die Pläne mitbringen.",
  "studio.cleanup.strong": "Stark",
  "studio.cleanup.strong.effect": "Neu formuliert, kurz und klar.",
  "studio.cleanup.strong.example":
    "Wir sollten uns am Dienstag mit den Plänen treffen.",
  "studio.cleanup.needsModel":
    "Dafür ist ein Textmodell nötig, und es ist noch keines gewählt. Bis dahin gelten für Ihre Diktate nur die Schreibregeln.",
  "studio.cleanup.try": "Ausprobieren",
  "studio.cleanup.try.said": "Was Sie sagen",
  "studio.cleanup.try.result": "Was eingefügt wird",
  "studio.cleanup.try.took": "Vom Modell in {time} erledigt.",
  "studio.cleanup.why.skipped":
    "Nichts zu bereinigen: Für diesen Text genügen die Schreibregeln.",
  "studio.cleanup.why.loading":
    "Das Modell wird noch geladen. Das ist der Text nach den Schreibregeln.",
  "studio.cleanup.why.slow":
    "Das Modell hat zu lange gebraucht. Das ist der Text nach den Schreibregeln.",
  "studio.cleanup.why.cancelled":
    "Abgebrochen. Das ist der Text nach den Schreibregeln.",
  "studio.cleanup.why.failed":
    "Das Modell hat nicht geantwortet. Das ist der Text nach den Schreibregeln.",
  "studio.cleanup.why.changed":
    "Das Modell hat verändert, was Sie gesagt haben. Sein Text wurde deshalb nicht verwendet. Das ist der Text nach den Schreibregeln.",
  "studio.cleanup.limits": "Zeit und Sprachen",
  "studio.cleanup.translation": "Übersetzung",
  "studio.cleanup.seconds": "Längste Wartezeit bei einem kurzen Diktat",
  "studio.cleanup.seconds.hint":
    "Ist die Zeit um, wird der Text ohne Bereinigung eingefügt. Lange Diktate bekommen etwas mehr Zeit, und sehr kurze warten gar nicht.",
  "studio.cleanup.translate": "Meine Diktate übersetzen in",
  "studio.cleanup.translate.no": "Nicht übersetzen",
  "studio.cleanup.translate.needsModel":
    "Ohne Textmodell wird nichts übersetzt.",
  "studio.cleanup.translateWith": "Wer übersetzt",
  "studio.cleanup.translateWith.text": "Das Textmodell",
  "studio.cleanup.translateWith.speech": "Das Erkennungsmodell",
  "studio.cleanup.translateWith.speech.effect":
    "Es schreibt auf Englisch auf, was Sie sagen, ohne Textmodell. Es macht mehr Fehler als eines. „Erneut transkribieren“ in der Bibliothek gibt Ihnen Ihre eigenen Worte.",
  "studio.cleanup.translateWith.speech.notKept":
    "Es schreibt auf Englisch auf, was Sie sagen, ohne Textmodell. Es macht mehr Fehler als eines. Ihre eigenen Worte bleiben nicht erhalten, weil das Audio eines Diktats gelöscht wird.",
  "studio.cleanup.translateWith.unable":
    "Das verwendete Erkennungsmodell kann nicht übersetzen. Diese können es: {models}.",
  "studio.cleanup.translateWith.untilThen":
    "Bis dahin übersetzt das Textmodell.",
  "studio.cleanup.translateWith.nobody": "Bis dahin wird nichts übersetzt.",
  "studio.cleanup.translateWith.service.text":
    "Der verwendete Erkennungsdienst übersetzt nicht. Das übernimmt das Textmodell.",
  "studio.cleanup.translateWith.service.nobody":
    "Der verwendete Erkennungsdienst übersetzt nicht. Dafür braucht es ein Textmodell oder ein Erkennungsmodell auf diesem Computer.",
  "studio.cleanup.languages.all": "Sprachen: alle",
  "studio.cleanup.languages.some": "Sprachen: {languages}",
  "studio.cleanup.languages.hint":
    "Nur diese Sprachen bereinigen. Ist keine angehakt, dann alle.",
  "studio.textModel.title": "Textmodell",
  "studio.textModel.hint":
    "Es erledigt die Bereinigung, die Umwandlungen und die Zusammenfassungen. Mit Ollama bleibt Ihr Text auf diesem Computer, außer das Modell ist mit „läuft online“ gekennzeichnet.",
  "studio.textModel.source": "Wo es läuft",
  "studio.textModel.source.ollama": "Dieser Computer, mit Ollama",
  "studio.textModel.source.server":
    "Ein anderer lokaler Server (LM Studio, llama.cpp)",
  "studio.textModel.source.openrouter": "Online, mit OpenRouter",
  "studio.textModel.source.opencode": "Online, mit OpenCode Zen",
  "studio.textModel.model": "Modell",
  "studio.textModel.choose": "Modell wählen",
  "studio.textModel.runsOnline": "läuft online",
  "studio.textModel.none":
    "Wählen Sie zuerst in den Einstellungen ein Textmodell.",
  "studio.textModel.looking": "Das Textmodell wird gesucht…",
  "studio.textModel.loading":
    "Das Modell wird geladen. Beim ersten Mal kann das ein, zwei Minuten dauern.",
  "studio.textModel.running":
    "Läuft unter {address}. Das Modell wird geladen, sobald es gebraucht wird.",
  "studio.textModel.ready": "Bereit: Das Modell ist im Speicher.",
  "studio.textModel.partlyOnCard":
    "Das Modell ist im Speicher, aber nur {percent}\u00a0% davon passen auf die Grafikkarte. Ein kleineres ist schneller.",
  "studio.textModel.stopped": "Ollama ist installiert, aber es läuft nicht.",
  "studio.textModel.notInstalled":
    "Ollama ist nicht auf diesem Computer. Es ist kostenlos: Installieren Sie es von ollama.com, und suchen Sie dann noch einmal.",
  "studio.textModel.noServer": "Unter dieser Adresse antwortet kein Server.",
  "studio.textModel.noAddress": "Geben Sie die Adresse des Servers ein.",
  "studio.textModel.noModels":
    "Es gibt noch kein Textmodell. Fügen Sie unten eines hinzu.",
  "studio.textModel.gone":
    "Das gewählte Modell ist nicht mehr da. Wählen Sie ein anderes.",
  "studio.textModel.start": "Ollama starten",
  "studio.textModel.look": "Noch einmal suchen",
  "studio.textModel.unload": "Speicher freigeben",
  "studio.textModel.keep": "Modell nach Gebrauch im Speicher behalten für",
  "studio.textModel.address": "Adresse",
  "studio.textModel.address.hint":
    "LM Studio läuft meist unter http://127.0.0.1:1234 und llama.cpp unter http://127.0.0.1:8080. Bei „Nur lokal“ ist nur dieser Computer erlaubt.",
  "studio.textModel.connect": "Verbinden",
  "studio.textModel.online.sends":
    "Der Text Ihrer Diktate wird an diesen Dienst gesendet.",
  "studio.textModel.online.blocked":
    "„Nur lokal“ ist an. Es wird also nichts gesendet, und dieses Modell wird nicht genutzt.",
  "studio.textModel.unencrypted":
    "Die Verbindung zu diesem Server ist nicht verschlüsselt: Andere in Ihrem Netzwerk könnten den Text lesen.",
  "studio.textModel.loadList": "Liste laden",
  "studio.textModel.noKey":
    "Speichern Sie zuerst einen Schlüssel für {provider}: auf der Seite „Modelle & Stimmen“, unter „Dienste im Internet“.",
  "studio.textModel.more": "Ein kleines Modell hinzufügen",
  "studio.textModel.more.hint":
    "Diese Modelle können viele Sprachen und sind kostenlos, auch für den beruflichen Einsatz. Die kleineren antworten schneller und brauchen weniger Speicher.",
  "studio.textModel.download": "Herunterladen",
  "studio.textModel.download.name": "{model} herunterladen",
  "studio.textModel.downloading": "{model} wird heruntergeladen",
  "studio.styles.title": "Stile je nach App",
  "studio.styles.hint":
    "Einen Chat schreibt man anders als eine E-Mail. Wählen Sie, wo Diktate bereinigt werden und in welchem Ton.",
  "studio.styles.chat": "Chats",
  "studio.styles.chat.examples": "Slack, WhatsApp, Discord, Teams",
  "studio.styles.email": "E-Mail",
  "studio.styles.email.examples": "Outlook, Gmail, Thunderbird",
  "studio.styles.documents": "Dokumente",
  "studio.styles.documents.examples": "Word, Notion, Obsidian, Google Docs",
  "studio.styles.code": "Code und Terminals",
  "studio.styles.code.examples": "VS Code, Cursor, Windows Terminal",
  "studio.styles.rest": "Alles andere",
  "studio.styles.rest.examples": "Apps, die nicht bekannt sind",
  "studio.styles.tone": "Ton",
  "studio.styles.tone.asSpoken": "Unverändert",
  "studio.styles.tone.casual": "Locker",
  "studio.styles.tone.neutral": "Neutral",
  "studio.styles.tone.formal": "Förmlich",
  "studio.styles.note": "Außerdem verlangen",
  "studio.styles.note.placeholder": "Immer siezen",
  "studio.styles.apps": "Andere Apps und Websites",
  "studio.styles.apps.hint": "Ordnen Sie eine App einer der Gruppen oben zu.",
  "studio.styles.apps.kind": "Gruppe von {app}",
  "studio.styles.apps.match":
    "Programm oder Wörter aus dem Titel seines Fensters",
  "studio.styles.apps.placeholder": "app.exe oder Intranet",
  "studio.styles.apps.add": "Hinzufügen",
  "studio.styles.apps.last": "Die eben benutzte App hinzufügen",
  "studio.styles.apps.none": "Bisher wurde keine andere App benutzt.",
  "studio.styles.apps.added": "{app} ist hinzugefügt. Wählen Sie die Gruppe.",
  "studio.styles.apps.already": "{app} steht schon in der Liste.",
  "studio.styles.apps.remove": "{app} entfernen",
  "studio.styles.apps.removed": "{app} ist entfernt.",
  "studio.transforms.hint":
    "Lassen Sie einen Text neu schreiben: klarer, kürzer, in einem anderen Ton oder einer anderen Sprache.",
  "studio.transforms.try": "Einen Text neu schreiben",
  "studio.transforms.which": "Was mit dem Text geschehen soll",
  "studio.transforms.language": "Übersetzen in",
  "studio.transforms.text": "Ihr Text",
  "studio.transforms.text.placeholder": "Text eingeben oder einfügen",
  "studio.transforms.result": "Neuer Text",
  "studio.transforms.run": "Neu schreiben",
  "studio.transforms.again": "Mit diesem Text weitermachen",
  "studio.transforms.copied": "Der neue Text ist kopiert.",
  "studio.transforms.part": "Teil {part} von {all}…",
  "studio.transforms.shortcuts": "Tastenkürzel",
  "studio.transforms.shortcuts.hint":
    "Markieren Sie in einer beliebigen App einen Text, und drücken Sie das Tastenkürzel: Der neue Text tritt an seine Stelle. Eine Antwort wird stattdessen kopiert.",
  "studio.transforms.polish": "Verbessern",
  "studio.transforms.polish.effect": "Klar und richtig, in Ihrem Ton.",
  "studio.transforms.shorter": "Kürzer",
  "studio.transforms.shorter.effect": "Etwa halb so lang.",
  "studio.transforms.longer": "Länger",
  "studio.transforms.longer.effect": "Aus Stichworten werden ganze Sätze.",
  "studio.transforms.formal": "Förmlich",
  "studio.transforms.formal.effect": "Höflich, für die Arbeit.",
  "studio.transforms.friendly": "Freundlich",
  "studio.transforms.friendly.effect": "Herzlich und locker.",
  "studio.transforms.spelling": "Nur Rechtschreibung",
  "studio.transforms.spelling.effect": "Behebt Fehler, behält Ihre Worte.",
  "studio.transforms.list": "Aufzählung",
  "studio.transforms.list.effect": "Ein kurzer Punkt pro Zeile.",
  "studio.transforms.translate": "Übersetzen",
  "studio.transforms.translate.effect": "In die Sprache Ihrer Wahl.",
  "studio.transforms.reply": "Antworten",
  "studio.transforms.reply.effect": "Entwirft eine Antwort auf eine Nachricht.",
  "studio.transforms.own": "Ihre eigenen Umwandlungen",
  "studio.transforms.own.hint":
    "Sagen Sie mit eigenen Worten, was mit einem Text geschehen soll.",
  "studio.transforms.own.add": "Neue Umwandlung",
  "studio.transforms.own.name": "Name",
  "studio.transforms.own.prompt": "Was mit dem Text geschehen soll",
  "studio.transforms.own.prompt.placeholder":
    "Mache daraus eine Nachricht für Kunden, die sich mit Software nicht auskennen.",
  "studio.transforms.own.save": "Speichern",
  "studio.transforms.own.saved": "{name} ist gespeichert.",
  "studio.transforms.own.edit": "{name} bearbeiten",
  "studio.transforms.own.delete": "{name} löschen",
  "studio.transforms.own.deleted": "{name} ist gelöscht.",
  "studio.transforms.fault.empty":
    "Es gibt keinen Text, der neu geschrieben werden kann.",
  "studio.transforms.fault.terminal":
    "Texte in einem Terminal werden nicht neu geschrieben: Was dort eingefügt wird, könnte ausgeführt werden.",
  "studio.transforms.fault.tooLong":
    "Dieser Text ist zu lang. Versuchen Sie es mit einem Teil davon.",
  "studio.transforms.fault.unknown": "Diese Umwandlung gibt es nicht mehr.",
  "studio.transforms.fault.noAnswer":
    "Das Modell hat keinen Text geliefert. Versuchen Sie es noch einmal.",
  "studio.transforms.fault.cut":
    "Das Modell hat seinen Text nicht zu Ende geschrieben. Versuchen Sie es mit einem kürzeren.",
  "studio.transforms.fault.changed":
    "Das Modell hat etwas anderes geschrieben. Ihr Text bleibt deshalb, wie er ist.",
  "studio.summary.title": "Zusammenfassung",
  "studio.summary.hint":
    "Das Textmodell liest das Transkript und hält fest, was wichtig ist.",
  "studio.summary.template": "Art der Aufnahme",
  "studio.summary.template.general": "Allgemein",
  "studio.summary.template.meeting": "Meeting",
  "studio.summary.template.lecture": "Vortrag",
  "studio.summary.template.interview": "Interview",
  "studio.summary.template.tasks": "Nur Aufgaben",
  "studio.summary.sameLanguage": "Wie das Transkript",
  "studio.summary.create": "Zusammenfassen",
  "studio.summary.again": "Noch einmal zusammenfassen",
  "studio.summary.part": "Teil {part} von {all}…",
  "studio.translation.title": "Transkript übersetzen",
  "studio.translation.hint":
    "Das Textmodell übersetzt es Teil für Teil. Zeiten und Sprecher bleiben.",
  "studio.translation.done": "Übersetzung fertig: {language}.",
  "studio.translation.failed.one":
    "{count} Teil bleibt, wie er war: Das Modell ist daran gescheitert.",
  "studio.translation.failed.other":
    "{count} Teile bleiben, wie sie waren: Das Modell ist daran gescheitert.",
  "studio.translation.already":
    "Dieses Transkript ist schon in dieser Sprache: {language}.",
  "studio.translation.stopped": "Abgebrochen. Das Transkript ist, wie es war.",
  "studio.translation.edited":
    "Das Transkript hat sich inzwischen geändert, deshalb wurde die Übersetzung nicht eingesetzt. Starten Sie sie noch einmal.",
  "studio.translation.original": "Zurück zum Original",
  "studio.translation.save": "Neben dem Original speichern",
  "studio.translation.saved":
    "Die Übersetzung ist in Ihrer Bibliothek, neben dem Original.",
  "studio.translation.savedTitle": "{title} ({language})",
  "studio.summary.nothing":
    "In diesem Transkript gibt es nichts zusammenzufassen.",
  "studio.summary.check":
    "Von einem Textmodell geschrieben. Vergleichen Sie Namen, Zahlen und Entscheidungen mit dem Transkript.",
  "studio.summary.tooLong":
    "Von diesem sehr langen Transkript wurde nur der erste Teil gelesen.",
  "studio.summary.insert": "Zum Transkript hinzufügen",
  "studio.summary.inserted": "Die Zusammenfassung steht im Transkript.",
  "studio.summary.copied": "Die Zusammenfassung ist kopiert.",
  "studio.summary.section.summary": "Zusammenfassung",
  "studio.summary.section.points": "Wichtigste Punkte",
  "studio.summary.section.decisions": "Entscheidungen",
  "studio.summary.section.tasks": "Aufgaben",
  "studio.summary.section.questions": "Offene Fragen",
  "studio.summary.older":
    "Der Text hat sich seitdem geändert. Fassen Sie ihn noch einmal zusammen, um dies zu aktualisieren.",
  "studio.summary.notKept":
    "Speichern Sie den Text in Ihrer Bibliothek, um die Zusammenfassung zu behalten.",
  "studio.summary.remove": "Entfernen",
  "studio.summary.confirmRemove":
    "Diese Zusammenfassung entfernen? Der Text bleibt, und Sie können ihn wieder zusammenfassen.",
  "studio.summary.removed": "Die Zusammenfassung ist entfernt.",
  "studio.summary.listen": "Ab {time} anhören",
  "studio.summary.ask": "Frage zu diesem Text stellen",
  "studio.summary.own": "Eigene Vorlagen",
  "studio.summary.templates": "Eigene Vorlagen für Zusammenfassungen",
  "studio.summary.templates.hint":
    "Legen Sie fest, welche Überschriften eine Zusammenfassung hat und was Ihnen wichtig ist. Die Vorlage wählen Sie beim Zusammenfassen.",
  "studio.summary.templates.add": "Neue Vorlage",
  "studio.summary.templates.headings": "Überschriften, eine pro Zeile",
  "studio.summary.templates.headings.example":
    "Entscheidungen\nRisiken\nNächste Schritte",
  "studio.summary.templates.ready": "Überschriften zum Hinzufügen",
  "studio.summary.templates.headings.hint":
    "Höchstens {most}. Was unter „Aufgaben“ steht, können Sie später abhaken.",
  "studio.summary.templates.wish": "Was Ihnen wichtig ist",
  "studio.summary.templates.wish.example":
    "Zum Beispiel: zuerst den Kunden nennen und kurz bleiben.",
  "studio.words.summaries": "Protokoll, Meeting, Bericht, Überschriften, KI",
  "studio.words.sound": "Audio, Speicherplatz, löschen, Aufbewahrung, nur Text",
  "assistant.about": "Zu „{title}“",
  "assistant.about.untitled": "Zu diesem Text",
  "assistant.about.cut":
    "Dieser Text ist lang. Gelesen werden die Stellen, die am besten zu Ihrer Frage passen.",
  "assistant.ask.about": "Fragen Sie etwas zu diesem Text",
  "native.attemptStopped": "Das wurde angehalten. Der Text bleibt, wie er war.",
  "native.attemptRunning": "Diese Aufnahme wird schon transkribiert.",
  "native.notInTrash": "Das ist nicht mehr im Papierkorb.",
  "native.tagNeedsName": "Geben Sie diesem Schlagwort einen Namen.",
  "native.summaryTooLong": "Diese Zusammenfassung ist zu lang zum Speichern.",
  "native.textCancelled": "Abgebrochen.",
  "native.textTooSlow": "Das Textmodell hat zu lange gebraucht.",
  "native.textNoAnswer":
    "Der Server des Textmodells antwortet nicht. Prüfen Sie, ob er läuft.",
  "native.textBadAnswer":
    "Die Antwort vom Server des Textmodells ist nicht lesbar.",
  "native.textLocalOnly":
    "„Nur lokal“ ist an. Dieses Textmodell läuft auf einem anderen Computer. Deshalb wurde nichts gesendet.",
  "native.textAddress":
    "Geben Sie die Adresse des Servers ein, zum Beispiel http://127.0.0.1:1234.",
  "native.textEncrypted":
    "Verwenden Sie eine https-Adresse: Im Internet könnten andere lesen, was Sie senden.",
  "native.textChooseModel": "Wählen Sie zuerst ein Textmodell.",
  "native.textConnection":
    "Die Verbindung zum Textmodell konnte nicht vorbereitet werden.",
  "native.textRefusedWhy": "Der Server des Textmodells hat abgelehnt: {reason}",
  "native.textRefused": "Der Server des Textmodells hat die Anfrage abgelehnt.",
  "native.textStopped":
    "Das Textmodell hat mitten in seiner Antwort aufgehört.",
  "native.textStays":
    "Dieses Textmodell läuft auf einem anderen Computer. Deshalb wurde nichts aus Ihrer Bibliothek gesendet.",
  "native.notesWindow": "Das Fenster für Notizen ließ sich nicht öffnen.",
  "native.link": "Der Link ließ sich nicht öffnen.",
  "native.assistantWindow":
    "Das Fenster des Assistenten konnte nicht geöffnet werden.",
  "native.textModelGone":
    "Dieses Textmodell ist nicht mehr installiert. Wählen Sie ein anderes.",
  "native.textTooLong": "Dieser Text ist zu lang für das Textmodell.",
  "native.textOllamaOnly":
    "Modelle lassen sich nur zum Ollama auf diesem Computer hinzufügen.",
  "native.textNoOllama": "Ollama ist auf diesem Computer nicht installiert.",
  "native.textOllamaStart":
    "Ollama konnte nicht gestartet werden. Öffnen Sie es selbst, und suchen Sie dann noch einmal.",
  // What the native side says only when something is wrong inside
  "native.localOnly":
    "„Nur lokal“ ist an. Wählen Sie die Cloud-Verarbeitung, bevor Sie Audio oder Text online senden.",
  "native.invalidRequest": "Ungültige Anfrage an den Anbieter.",
  "native.settingsOnly": "Das wird in den Einstellungen geändert.",
  "native.calendarNotRead": "Der Kalender konnte nicht gelesen werden.",
  "native.calendarGone":
    "Die Kalenderdatei ist nicht mehr da. Wählen Sie sie noch einmal aus.",
  "native.calendarFormat": "Das ist kein Kalender im Format .ics.",
  "native.calendarTooLarge": "Der Kalender ist zu groß.",
  "native.calendarNoAnswer": "Der Kalender hat nicht geantwortet.",
  "native.calendarRefused":
    "Der Kalender hat die Adresse abgelehnt (HTTP {status}).",
  "native.calendarAddress":
    "Geben Sie eine Adresse ein, die mit https:// oder webcal:// beginnt.",
  "native.calendarLocalOnly":
    "Eine Kalenderadresse wird online gelesen, und „Nur lokal“ ist eingeschaltet. Wählen Sie stattdessen eine Datei, oder schalten Sie „Nur lokal“ aus.",
  "native.notStarted": "Die App ist noch nicht gestartet.",
  "native.mainWindowMissing": "Das Hauptfenster fehlt",
  "native.bubbleMissing": "Das Fenster der Sprechblase fehlt",
  "native.bubbleNotMoved": "Windows hat die Sprechblase nicht verschoben.",
  "native.bubbleNoScreen": "Es gibt keinen Bildschirm für die Sprechblase.",
  "native.bubbleNotFound": "Die Sprechblase ist nicht zu finden.",
  "native.themeNotSaved":
    "Das Farbschema kann nicht gespeichert werden: {reason}",
  "native.logInUse":
    "Das Protokoll konnte nicht gelöscht werden: Es wird gerade benutzt",
  "native.audioNotBytes": "Die Aufnahme wurde nicht als Audiodaten gesendet.",
  "native.audioNotBinary": "Senden Sie die Aufnahme als binäres Audio.",
  "native.audioFormat": "Ungültiges Audioformat.",
  "native.recordingNotUpdated":
    "Die Aufnahme kann nicht geändert werden: {reason}",
  "native.compressedShorter":
    "Das komprimierte Audio ist kürzer als die Aufnahme.",
  "native.speechLock": "Die Spracherkennung ist blockiert",
  "native.speechSegment": "Ein Teil der Erkennung fehlt",
  "native.dictationOutcome": "Unbekanntes Ergebnis eines Diktats.",
  "native.invalidNoteId": "Ungültige Kennung der Notiz.",
  "studio.transforms.shortcuts.set": "Tastenkürzel festlegen",
  "studio.transforms.shortcuts.setFor": "Tastenkürzel festlegen ({name})",
  "studio.shortcuts.sheetRewrite":
    "Markierten Text neu schreiben, in jeder App",
  "bubble.phase.rewriting": "Schreibt neu",
  "bubble.phase.notRewritten": "Neu schreiben nicht möglich",
  "bubble.rewrite.nothing":
    "Markieren Sie zuerst einen Text, und drücken Sie dann das Tastenkürzel.",
  "bubble.rewrite.here":
    "Das Tastenkürzel funktioniert in anderen Apps. In Sonolect verwenden Sie die Seite „Umwandlungen“.",
  "bubble.phase.cancelled": "Abgebrochen",
  "bubble.bringBack": "Zurückholen",
  "bubble.last.none": "Es gibt noch kein Diktat zum Einfügen.",
  "bubble.preparingCard": "Grafikkarte wird einmalig vorbereitet",
  "bubble.last.here":
    "Setzen Sie die Schreibmarke in die App, in die der Text gehört, und drücken Sie das Tastenkürzel noch einmal.",
  "bubble.tryAgain": "Noch einmal",
  "bubble.failed.none": "Es ist kein Diktat fehlgeschlagen.",
  "bubble.cancelled.none":
    "Es gibt kein abgebrochenes Diktat, das sich zurückholen lässt.",
  "bubble.snippet.nothingCopied":
    "Es ist nichts kopiert, was der Textbaustein verwenden könnte.",
  "studio.setup.title": "Ihre Einrichtung",
  "studio.setup.hint":
    "Speichern Sie Ihre Wörter, Textbausteine, Schreibregeln, Umwandlungen, Tastenkürzel, Einstellungen und die Darstellung von Sonolect in einer Datei, und laden Sie sie auf einem anderen Computer. Aufnahmen, API-Schlüssel, Ihr Name und die Adresse Ihres Textmodells sind nicht enthalten.",
  "studio.setup.save": "Meine Einrichtung speichern",
  "studio.setup.load": "Einrichtung laden",
  "studio.setup.changes": "Was {name} hier ändert",
  "studio.setup.words": "Wörterbuch",
  "studio.setup.snippets": "Textbausteine",
  "studio.setup.writing": "Schreibregeln und Stile",
  "studio.setup.writing.effect":
    "Satzzeichen, Zahlen, Bereinigung und der Ton für jede Art von App.",
  "studio.setup.transforms": "Umwandlungen",
  "studio.setup.transforms.effect":
    "Ihre eigenen kommen zu denen hinzu, die schon hier sind.",
  "studio.setup.shortcuts": "Tastenkürzel",
  "studio.setup.shortcuts.effect":
    "Ersetzt die Tastenkürzel auf diesem Computer.",
  "studio.setup.switches": "Diktieren, Einfügen und Töne",
  "studio.setup.look.theme": "Farbschema: {name}",
  "studio.setup.look.size": "Größe der Texte: {name}",
  "studio.setup.switches.effect":
    "Wie ein Diktat beginnt, wohin es geht, Regeln für Apps, Töne und Sprachen.",
  "studio.setup.warnEnter":
    "Mit dieser Datei drückt Sonolect nach manchen Diktaten die Eingabetaste. Das kann eine Nachricht senden oder einen Befehl ausführen.",
  "studio.setup.prompts.one":
    "{count} Anweisung an das Textmodell: Lesen Sie sie zuerst",
  "studio.setup.prompts.other":
    "{count} Anweisungen an das Textmodell: Lesen Sie sie zuerst",
  "studio.setup.take": "Diese laden",
  "studio.setup.loaded": "Ihre Einrichtung ist geladen.",
  "studio.setup.undo": "Rückgängig",
  "studio.setup.undone": "Alles ist wieder wie vorher.",
  "studio.setup.nothing": "Alles aus dieser Datei ist schon hier.",
  "studio.setup.unknown": "{name} ist keine Einrichtung von Sonolect.",
  "studio.setup.newer":
    "Diese Datei stammt von einer neueren Version von Sonolect. Aktualisieren Sie Sonolect hier zuerst.",
  "studio.setup.tooLarge": "Diese Datei ist zu groß für eine Einrichtung.",
  "studio.setup.see": "Inhalt ansehen",
  "studio.setup.was": "Vorher: {text}",
  "studio.setup.warnMethod":
    "Diese Datei legt fest, wie Text in manche Apps kommt. In einem Editor mit Terminal können mehrere Zeilen dann als Befehle ausgeführt werden.",
  "studio.setup.rule": "Einfügen mit: {method}\nDanach drücken: {enter}",
  "studio.rules.codeNames": "Namen für Code schreiben",
  "studio.rules.codeNames.effect":
    "„Camel case user name“ wird zu userName und „main Punkt tsx“ zu main.tsx. Auch snake, pascal, kebab und constant case. In einem Code-Editor wird „erwähne main Punkt tsx“ zu @main.tsx.",
  "studio.group.microphone.hint":
    "Welches Mikrofon zuhört, wann es beginnt und aufhört, und was Sie dabei hören.",
  "studio.group.languages": "Sprachen",
  "studio.group.languages.hint":
    "Die Sprachen, die Sie sprechen, und die, in der Ihr Text geschrieben wird.",
  "studio.group.shortcuts.hint": "Die Tasten, die in jeder App funktionieren.",
  "studio.group.model": "Erkennungsmodell",
  "studio.group.model.hint": "Was aus Ihrer Stimme Text macht.",
  "studio.group.writing": "Schreibweise",
  "studio.group.writing.hint":
    "Großschreibung, Satzzeichen, Listen und Zahlen: feste Regeln, ohne Textmodell.",
  "studio.group.cleanup": "KI-Bereinigung",
  "studio.group.cleanup.hint":
    "Ein Textmodell überarbeitet Ihr Diktat vor dem Einfügen, wenn Sie das möchten.",
  "studio.group.paste": "Einfügen",
  "studio.group.paste.hint":
    "Wie Ihre Wörter in die App kommen, in der Sie schreiben.",
  "studio.group.bubble": "Sprechblase",
  "studio.group.bubble.hint":
    "Was Sie auf dem Bildschirm sehen, während Sie sprechen.",
  "studio.group.calls": "Anrufe und Zusammenfassungen",
  "studio.group.calls.hint":
    "Wie lange ein Anruf aufgenommen wird, welcher Kalender ihn benennt und wie seine Zusammenfassung aussieht.",
  "studio.group.assistant.hint":
    "Was Sie per Stimme fragen können und was er dafür lesen darf.",
  "studio.group.connect": "Verbindungen",
  "studio.group.connect.hint":
    "Andere Programme, die Ihre Notizen lesen, Ihre Texte ändern oder ein Diktat starten.",
  "studio.group.look.hint":
    "Hell oder dunkel, die Größe der Texte und die Sprache von Sonolect.",
  "studio.group.system": "System",
  "studio.group.system.hint":
    "Wie Sonolect startet, aktuell bleibt und auf ein anderes Gerät mitkommt.",
  "studio.group.help": "Hilfe",
  "studio.group.help.hint":
    "Die ersten Schritte noch einmal und ein Bericht, falls etwas schiefgeht.",
  "studio.group.privacy": "Datenschutz und Daten",
  "studio.group.privacy.hint":
    "Was auf diesem Computer bleibt und was online gehen darf.",
  "studio.group.sonolect": "Sonolect",
  "studio.sidebar.dictate": "Diktieren",
  "studio.sidebar.search": "Suchen",
  "studio.sidebar.hideNames": "Nur Symbole anzeigen",
  "studio.sidebar.showNames": "Namen anzeigen",
  "studio.words.home": "Übersicht, Anfang",
  "studio.words.speech": "Sprachausgabe, Stimme, anhören, Buch, Dokument, PDF",
  "studio.settings.groups": "Bereiche der Einstellungen",
  "studio.settings.path": "Das Diktat, Schritt für Schritt",
  "studio.settings.tools": "Weitere Werkzeuge",
  "studio.group.microphone": "Mikrofon und Zuhören",
  "studio.settings.search": "Einstellungen durchsuchen",
  "studio.settings.search.placeholder": "Suchen…",
  "studio.settings.search.clear": "Suche leeren",
  "studio.settings.search.none": "Keine Einstellung zu „{query}“.",
  "studio.settings.search.found.one": "{count} Einstellung",
  "studio.settings.search.found.other": "{count} Einstellungen",
  "studio.settings.onlineTitle": "Auf diesem Computer oder online",
  "studio.settings.ownLanguage": "Sprache von Sonolect",
  "studio.words.languages":
    "mehrsprachig, Deutsch, Englisch, sprechen, automatisch",
  "studio.words.translate":
    "Übersetzung, Fremdsprache, ins Englische, Erkennungsmodell",
  "studio.words.silence": "automatisch beenden, Pause, Stille, Zeitlimit",
  "studio.words.script":
    "Kommandozeile, Befehlszeile, Terminal, PowerShell, AutoHotkey, Stream Deck, Rückgabewert",
  "studio.words.paste": "einfügen, tippen, Zwischenablage, kopieren, Textfeld",
  "studio.words.appRules": "Ausnahmen, Terminal, Editor, je App",
  "studio.words.bubble": "Blase, Overlay, schwebendes Fenster, Anzeige",
  "studio.words.sounds": "Piepton, Geräusch, Lautstärke, stumm, Signal",
  "studio.words.microphone": "Mikro, Eingang, Headset, Aufnahmegerät, Pegel",
  "studio.words.quiet": "flüstern, leise sprechen, Flüstermodus",
  "studio.words.spokenStart":
    "Aktivierungswort, Sprachaktivierung, freihändig, Weckwort, Hey, ohne Taste",
  "studio.words.memory":
    "RAM, VRAM, entladen, Speicher freigeben, Grafikspeicher",
  "studio.words.notesWindow":
    "notizen, notizblock, kleines fenster, merken, aufschreiben, zettel",
  "studio.words.shortcuts":
    "Hotkey, Shortcut, Tasten, Tastatur, Maustaste, gedrückt halten",
  "studio.words.holdTime":
    "Verzögerung, Dauer, Millisekunden, Empfindlichkeit, langer Druck",
  "studio.words.model":
    "Spracherkennung, Transkription, Genauigkeit, Tempo, Download, Whisper, Parakeet, NVIDIA",
  "studio.words.graphics": "Grafikkarte, GPU, Prozessor, CPU, Tempo",
  "studio.words.cleanup":
    "KI, umschreiben, korrigieren, Grammatik, Zögern, Füllwörter, schreiben und bereinigen",
  "studio.words.textModel": "KI, LLM, Ollama, LM Studio, OpenRouter",
  "studio.words.aiTools":
    "MCP, Assistent, Claude, Cursor, Zugriff, KI-Werkzeuge und Geräte",
  "studio.words.assistant": "fragen, Frage, Antwort, KI, Chat, Agent",
  "studio.words.online": "Cloud, Internet, offline, lokal, Datenschutz",
  "studio.words.recordings":
    "Aufbewahrung, Verlauf, Speicher, Speicherplatz, löschen",
  "studio.words.setup":
    "Sicherung, Backup, exportieren, importieren, übertragen, anderer Computer",
  "studio.words.look":
    "Aussehen, Design, dunkel, hell, Nacht, Tag, Schrift, Zoom, Größe",
  "studio.words.updates": "Version, neu, Aktualisierung, Update",
  "studio.words.report":
    "Protokoll, Fehler, Absturz, Support, Diagnose, langsam, Hinweise",
  "studio.words.interface": "Übersetzung, Deutsch, Englisch, Anzeigesprache",
  "studio.firstRun.card": "Erste Schritte",
  "studio.firstRun.card.hint":
    "Sprache, Erkennungsmodell, Mikrofon und Tastenkürzel, eins nach dem anderen, und ein erstes Diktat zum Ausprobieren.",
  "studio.firstRun.waits": "Die ersten Schritte sind noch nicht fertig.",
  "studio.palette.last": "Zuletzt benutzt",
  "studio.palette.actions": "Aktionen",
  "studio.palette.pages": "Seiten",
  "studio.palette.best": "Beste Treffer",
  "studio.palette.words": "Wörter und Textbausteine",
  "studio.palette.recordings": "Aufnahmen",
  "studio.palette.choice": "{name}: {value}",
  "studio.palette.changed": "{name}: {value}",
  "studio.palette.now": "In Gebrauch",
  "studio.palette.quiet.on": "An",
  "studio.palette.quiet.off": "Aus",
  "studio.palette.moreModels": "Weitere Modelle",
  "studio.palette.export": "Offenen Text exportieren",
  "studio.palette.export.words":
    "als Datei speichern, herunterladen, Transkript",
  "studio.palette.back": "Zurück",
  "studio.palette.move": "wählen",
  "studio.palette.run": "öffnen",
  "studio.palette.esc": "Esc",
  "studio.palette.found.one": "{count} Treffer",
  "studio.palette.found.other": "{count} Treffer",
  "studio.palette.foundMore": "Die besten {count} Treffer",
  "studio.palette.copied": "Das letzte Diktat ist kopiert.",
  "studio.palette.dictate.words":
    "aufnehmen, Aufnahme, starten, beenden, Stimme",
  "studio.palette.ask.words": "Frage, Antwort, Sprache, KI, Chat",
  "studio.palette.askTyping": "Dem Assistenten eine Frage tippen",
  "studio.palette.paste.words": "noch einmal, einfügen, Zwischenablage",
  "studio.palette.paste.where": "in die zuvor benutzte App",
  "studio.palette.undoCancel.words": "rückgängig, zurückholen, Esc",
  "studio.palette.retryFailed.words": "erneut, wiederholen, Fehler",
  "studio.palette.import.words": "Wörter importieren",
  "studio.palette.import.snippets": "Textbausteine importieren",
  "studio.palette.import.transcripts": "Transkripte importieren",
  "studio.palette.import.notes": "Einen Ordner mit Notizen hinzufügen",
  "studio.palette.import.words.also":
    "Datei öffnen csv json srt vtt txt Liste Wispr Flow OpenWhispr OpenFlow Otter Obsidian Markdown md",
  "studio.palette.cleanupNeedsModel":
    "Die Bereinigung braucht ein Textmodell. Sie können hier eines wählen.",
  "studio.palette.setting": "Einstellung",
  "studio.firstRun.later": "Später fertig machen",
  "studio.firstRun.later.toast":
    "Sie können jederzeit in den Einstellungen unter „Hilfe“ weitermachen.",
  "studio.firstRun.done": "erledigt",
  "studio.firstRun.percent": "{progress}\u00a0%",
  "studio.firstRun.next": "Weiter",
  "studio.firstRun.skip": "Vorerst überspringen",
  "studio.firstRun.finish": "Mit Sonolect loslegen",
  "studio.firstRun.open": "Erste Schritte durchgehen",
  "studio.firstRun.again": "Noch einmal durchgehen",
  "studio.firstRun.resume": "Weitermachen ({done} von {all} erledigt)",
  "studio.firstRun.language.name": "Sprachen",
  "studio.firstRun.language.title": "Welche Sprachen verwenden Sie?",
  "studio.firstRun.language.text": "Sie können beides jederzeit ändern.",
  "studio.firstRun.language.interface": "Sonolect wird angezeigt auf",
  "studio.firstRun.language.spoken": "Ich diktiere auf",
  "studio.firstRun.language.single":
    "Sonolect achtet nur auf diese Sprache: {language}. So geht es am schnellsten und am zuverlässigsten.",
  "studio.firstRun.language.several":
    "Sonolect findet selbst heraus, welche dieser Sprachen Sie gerade sprechen, auch wenn Sie nach einer kurzen Pause wechseln.",
  "studio.firstRun.language.none":
    "Keine gewählt: Sonolect erkennt jede Sprache. Es macht weniger Fehler, wenn es Ihre kennt.",
  "studio.firstRun.language.next":
    "Im nächsten Schritt schlägt Sonolect ein Erkennungsmodell vor, das die Sprachen erkennt, die Sie sprechen.",
  "studio.firstRun.model.name": "Erkennungsmodell",
  "studio.firstRun.model.title": "Wählen Sie ein Erkennungsmodell",
  "studio.firstRun.model.text":
    "Es macht auf diesem Computer aus Ihrer Stimme Text. Es wird einmal heruntergeladen, danach funktioniert das Diktieren ohne Internet.",
  "studio.firstRun.model.base": "Schnell",
  "studio.firstRun.model.baseHint":
    "Antwortet auf jedem Computer rasch. Macht die meisten Fehler.",
  "studio.firstRun.model.small": "Ausgewogen",
  "studio.firstRun.model.smallHint":
    "Genauer und auch ohne Grafikkarte noch gut.",
  "studio.firstRun.model.parakeet": "Schnell und genau",
  "studio.firstRun.model.parakeetHint":
    "Die beste Wahl ohne Grafikkarte. Erkennt 25 europäische Sprachen.",
  "studio.firstRun.model.large": "Genau",
  "studio.firstRun.model.largeHint":
    "Der beste Text. Schnell mit einer Grafikkarte, langsam ohne.",
  "studio.firstRun.model.best": "Empfohlen",
  "studio.firstRun.model.looking": "Es wird geprüft, was dieser Computer kann…",
  "studio.firstRun.model.whyMac":
    "Auf einem Mac läuft das genaueste Modell schnell.",
  "studio.firstRun.model.whyCard":
    "Auf Ihrer Grafikkarte ({card}) läuft das genaueste Modell schnell.",
  "studio.firstRun.model.whyParakeet":
    "Hier wird Sprache auf dem Prozessor erkannt. Das Modell „{model}“ ist dafür gemacht.",
  "studio.firstRun.model.whySmall":
    "Sonolect hat keine Grafikkarte gefunden, die es nutzen kann. Das ausgewogene Modell passt zu Ihrem Prozessor.",
  "studio.firstRun.model.whyBase":
    "Sonolect hat keine Grafikkarte gefunden, die es nutzen kann. Das schnelle Modell passt am besten zu Ihrem Prozessor.",
  "studio.firstRun.model.download": "Herunterladen ({size})",
  "studio.firstRun.model.meanwhile": "Sie können inzwischen weitermachen.",
  "studio.firstRun.model.ready": "Das Erkennungsmodell ist bereit.",
  "studio.firstRun.model.failed": "Das Herunterladen hat nicht geklappt.",
  "studio.firstRun.microphone.title": "Kann Sonolect Sie hören?",
  "studio.firstRun.microphone.text":
    "Wählen Sie Ihr Mikrofon, starten Sie den Test, und sagen Sie ein paar Worte. Es wird nichts aufgenommen.",
  "studio.firstRun.microphone.speak":
    "Sagen Sie etwas: Der Balken sollte sich mit Ihrer Stimme bewegen.",
  "studio.firstRun.microphone.silent":
    "Bisher ist nichts zu hören. Ist das Mikrofon stummgeschaltet? Wenn nicht, wählen Sie ein anderes.",
  "studio.firstRun.microphone.works": "Sonolect hört Sie.",
  "studio.firstRun.shortcut.name": "Tastenkürzel",
  "studio.firstRun.shortcut.title": "Testen Sie Ihr Tastenkürzel",
  "studio.firstRun.shortcut.text":
    "Halten Sie diese Tasten, während Sie sprechen, und lassen Sie los, wenn Sie fertig sind. Das geht in jeder App.",
  "studio.firstRun.shortcut.press":
    "Drücken Sie sie jetzt. Hier wird nichts aufgenommen.",
  "studio.firstRun.shortcut.works": "Das Tastenkürzel funktioniert.",
  "studio.firstRun.shortcut.taken":
    "Eine andere App verwendet diese Tasten bereits.",
  "studio.firstRun.shortcut.impossible":
    "Diese Tasten können auf diesem Computer nicht verwendet werden.",
  "studio.firstRun.shortcut.change": "Andere Tasten verwenden",
  "studio.firstRun.shortcut.tap":
    "Wenn Sie sie nur kurz drücken, hört Sonolect zu, bis Sie sie wieder drücken.",
  "studio.firstRun.shortcut.doubleTap":
    "Wenn Sie sie zweimal kurz drücken, hört Sonolect zu, bis Sie sie wieder drücken.",
  "studio.firstRun.practice.name": "Erstes Diktat",
  "studio.firstRun.practice.title": "Ihr erstes Diktat",
  "studio.firstRun.practice.text":
    "Halten Sie die Tasten, sagen Sie den Satz unten oder etwas anderes, und lassen Sie los.",
  "studio.firstRun.practice.sentence":
    "„Hallo, das ist mein erstes Diktat mit Sonolect.“",
  "studio.firstRun.practice.withoutKeys": "Ohne die Tasten starten",
  "studio.firstRun.practice.field": "Was Sie gesagt haben",
  "studio.firstRun.practice.here": "Hier erscheinen Ihre Worte.",
  "studio.firstRun.practice.listening":
    "Sonolect hört zu. Wenn Sie fertig sind, lassen Sie die Tasten los, oder beenden Sie das Diktat.",
  "studio.firstRun.practice.works": "Es funktioniert.",
  "studio.firstRun.practice.took":
    "Es funktioniert. Der Text war {seconds} s nach dem Ende da.",
  "studio.firstRun.practice.next":
    "In jeder anderen App erscheint der Text an der Schreibmarke.",
  "studio.firstRun.practice.kept":
    "Dieses Diktat liegt wie alle anderen in Ihrer Bibliothek.",
  "studio.firstRun.options.name": "Vorlieben",
  "studio.firstRun.options.title": "So, wie Sie es mögen",
  "studio.firstRun.options.text":
    "Sie müssen hier nichts ändern. Alles steht auch in den Einstellungen.",
  "studio.firstRun.practice.nothing":
    "Es war nichts zu hören. Versuchen Sie es noch einmal, etwas lauter.",
  "studio.firstRun.practice.wait":
    "Das Erkennungsmodell wird noch heruntergeladen. Sobald es da ist, können Sie es ausprobieren.",
  "studio.firstRun.practice.noModel":
    "Zum Diktieren brauchen Sie zuerst ein Erkennungsmodell.",
  "studio.firstRun.practice.toModel": "Erkennungsmodell wählen",
};
