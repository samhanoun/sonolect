import type { LocaleKeys } from "./en";

export const it: Partial<Record<LocaleKeys, string>> = {
  // Navigation
  "nav.transforms": "Trasformazioni",

  // Errors
  "error.micUnavailable": "Qui non è possibile registrare con il microfono.",
  "error.mediaRecorderUnsupported":
    "MediaRecorder non è supportato su questo sistema.",
  "error.recordingError": "Si è verificato un errore durante la registrazione.",
  "error.sendFailed":
    "Non è stato possibile inviare la registrazione al server.",
  "error.micPermissionDenied":
    "L’accesso al microfono è negato o non c’è un microfono disponibile.",

  // Studio shell
  "studio.nav.insights": "Statistiche",
  "studio.nav.notes": "Note",
  "studio.library.filter": "Mostra",
  "studio.library.filterAll": "Tutto",
  "studio.library.filterDictations": "Dettature",
  "studio.library.filterRecordings": "Registrazioni",
  "studio.library.filterFiles": "File",
  "studio.library.filterFavourites": "Preferiti",
  "studio.library.filterFailed": "Non riuscite",
  "studio.library.sort": "Ordina per",
  "studio.library.sortBest": "Prima i più pertinenti",
  "studio.library.sortNewest": "Prima le più recenti",
  "studio.library.sortOldest": "Prima le meno recenti",
  "studio.library.sortLongest": "Prima le più lunghe",
  "studio.library.kindDictation": "Dettatura",
  "studio.library.kindRecording": "Registrazione",
  "studio.library.kindFile": "File",
  "studio.library.kindImported": "Trascrizione importata",
  "studio.library.kindComposed": "Testo dall’editor",
  "studio.library.hasSummary": "con un riassunto",
  "studio.library.keys":
    "Scorri le registrazioni con le frecce: ognuna viene mostrata, e Tab porta al suo interno. Invio ne apre il testo nell’editor, Spazio la seleziona, Canc la elimina.",
  "studio.library.today": "Oggi",
  "studio.library.yesterday": "Ieri",
  "studio.library.showMore": "Mostra altro",
  "studio.library.showAll": "Mostra tutto",
  "studio.library.emptyFilter": "Con questo filtro non c’è ancora nulla.",
  "studio.library.select": "Seleziona la registrazione del giorno {date}",
  "studio.library.selection": "Registrazioni selezionate",
  "studio.library.selected.one": "{count} selezionata",
  "studio.library.selected.other": "{count} selezionate",
  "studio.library.selectAll.one": "Selezionala",
  "studio.library.selectAll.other": "Seleziona tutte e {count}",
  "studio.library.selectNone": "Deseleziona",
  "studio.library.deleteSelected": "Elimina la selezione",
  "studio.library.deleted.one": "{count} registrazione spostata nel cestino.",
  "studio.library.deleted.other": "{count} registrazioni spostate nel cestino.",
  "studio.library.deletedEverywhere.one":
    "{count} registrazione spostata qui nel cestino ed eliminata dagli altri tuoi dispositivi.",
  "studio.library.deletedEverywhere.other":
    "{count} registrazioni spostate qui nel cestino ed eliminate dagli altri tuoi dispositivi.",
  "studio.library.notDeleted":
    "Alcune registrazioni non sono state eliminate. Riprova.",
  "studio.library.favourite": "Preferita",
  "studio.library.nameIt": "Aggiungi un titolo",
  "studio.library.rename": "Rinomina",
  "studio.library.titleLabel": "Titolo",
  "studio.library.titleSave": "Salva il titolo",
  "studio.library.export": "Esporta",
  "studio.library.exportAs": "Esporta come",
  "studio.library.transcribeAgain": "Trascrivi di nuovo",
  "studio.library.retryModel": "Modello",
  "studio.library.retryUsual": "{name}, quello che usi di solito",
  "studio.library.retryUsualModel": "Il modello che usi di solito",
  "studio.library.retryOnline": "Online: {name}",
  "studio.library.retryStart": "Trascrivi",
  "studio.library.retryNote":
    "Avviene su questo computer. Il testo attuale viene conservato.",
  "studio.library.retryNoLanguage": "Questo modello capisce la lingua da solo.",
  "studio.library.retryOnlineNote":
    "La registrazione viene inviata al tuo servizio vocale. Il testo attuale viene conservato.",
  "studio.library.tookOver":
    "fatto su questo computer, il servizio vocale non ha risposto",
  "studio.library.inEnglish": "tradotto dal modello vocale",
  "studio.library.transcribed": "Registrazione trascritta.",
  "studio.library.transcribedAgain":
    "Trascritta di nuovo. Il testo di prima si trova in «Prima».",
  "studio.library.transcribedSame":
    "Trascritta di nuovo. Il testo è lo stesso.",
  "studio.tags.title": "Etichette",
  "studio.tags.show": "Mostra tutto ciò che ha l’etichetta «{tag}»",
  "studio.tags.remove": "Rimuovi l’etichetta «{tag}»",
  "studio.tags.new": "Nuova etichetta",
  "studio.tags.type": "Per esempio un progetto o una persona",
  "studio.tags.full": "Qui non c’è posto per altre etichette.",
  "studio.tags.add": "Aggiungi",
  "studio.tags.addFirst": "Aggiungi un’etichetta",
  "studio.tags.change": "Modifica le etichette",
  "studio.tags.done": "Fatto",
  "studio.tags.suggested": "Etichette che hai già",
  "studio.tags.notChanged":
    "Non è stato possibile modificare alcune registrazioni. Riprova.",
  "studio.tags.notFit.one":
    "L’etichetta «{tag}» non è stata aggiunta a {count} registrazione: ha già {most} etichette.",
  "studio.tags.notFit.other":
    "L’etichetta «{tag}» non è stata aggiunta a {count} registrazioni: hanno già {most} etichette.",
  "studio.tags.none":
    "Ancora nessuna etichetta. Aggiungine una a una registrazione o a una nota.",
  "studio.tags.all.one": "Tutte e {count} le etichette",
  "studio.tags.all.other": "Tutte le {count} etichette",
  "studio.tags.manage": "Gestisci le etichette",
  "studio.tags.manageHint":
    "Una modifica vale subito ovunque, anche nelle tue note.",
  "studio.tags.count.one": "{count} volta",
  "studio.tags.count.other": "{count} volte",
  "studio.tags.renameOne": "Rinomina «{tag}»",
  "studio.tags.newName": "Nuovo nome per «{tag}»",
  "studio.tags.save": "Salva",
  "studio.tags.join": "Unisci",
  "studio.tags.joinHint": "«{tag}» esiste già. Le due diventano una sola.",
  "studio.tags.removeOne": "Rimuovi «{tag}» ovunque",
  "studio.tags.removeEverywhere": "Rimuovi",
  "studio.tags.confirmRemove.one":
    "Rimuovere l’etichetta «{tag}» da {count} registrazione o nota? La registrazione o la nota resta.",
  "studio.tags.confirmRemove.other":
    "Rimuovere l’etichetta «{tag}» da {count} registrazioni e note? Queste restano.",
  "studio.tags.renamed.one":
    "L’etichetta ora si chiama «{tag}», in {count} posto.",
  "studio.tags.renamed.other":
    "L’etichetta ora si chiama «{tag}», in {count} posti.",
  "studio.tags.removedAll.one":
    "L’etichetta «{tag}» è stata rimossa da {count} posto.",
  "studio.tags.removedAll.other":
    "L’etichetta «{tag}» è stata rimossa da {count} posti.",
  "studio.filters.title": "Filtri",
  "studio.filters.active": "Filtri attivi",
  "studio.filters.remove": "Rimuovi il filtro «{name}»",
  "studio.filters.clear": "Rimuovi tutti",
  "studio.filters.app": "App",
  "studio.filters.anyApp": "Tutte",
  "studio.filters.anyLanguage": "Tutte",
  "studio.filters.time": "Periodo",
  "studio.filters.anyTime": "Qualsiasi",
  "studio.filters.today": "Oggi",
  "studio.filters.week": "Ultimi 7 giorni",
  "studio.filters.month": "Ultimi 30 giorni",
  "studio.filters.days": "Tra due giorni",
  "studio.filters.firstDay": "Primo giorno",
  "studio.filters.lastDay": "Ultimo giorno",
  "studio.filters.fromTo": "dal {from} al {to}",
  "studio.filters.from": "Dal {date}",
  "studio.filters.until": "Fino al {date}",
  "studio.trash.title": "Cestino",
  "studio.trash.toLibrary": "Torna alla libreria",
  "studio.trash.subtitle.one":
    "Ciò che elimini resta qui {count} giorno. Poi sparisce per sempre.",
  "studio.trash.subtitle.other":
    "Ciò che elimini resta qui {count} giorni. Poi sparisce per sempre.",
  "studio.trash.synced":
    "Gli altri tuoi dispositivi lo eliminano subito. Se lo ripristini qui, torna anche lì.",
  "studio.trash.empty": "Svuota il cestino",
  "studio.trash.nothing": "Il cestino è vuoto",
  "studio.trash.nothingHint": "Ciò che elimini si può recuperare da qui.",
  "studio.trash.note": "Nota",
  "studio.trash.left.one": "resta {count} giorno",
  "studio.trash.left.other": "restano {count} giorni",
  "studio.trash.restore": "Ripristina",
  "studio.trash.restoreOne": "Ripristina: {name}",
  "studio.trash.delete": "Elimina ora",
  "studio.trash.deleteOne": "Elimina ora: {name}",
  "studio.trash.confirmDelete":
    "Eliminare per sempre? L’operazione non può essere annullata.",
  "studio.trash.confirmEmpty.one":
    "Eliminare per sempre {count} elemento? L’operazione non può essere annullata.",
  "studio.trash.confirmEmpty.other":
    "Eliminare per sempre {count} elementi? L’operazione non può essere annullata.",
  "studio.trash.back": "È di nuovo nella tua libreria.",
  "studio.trash.noteBack": "È di nuovo tra le tue note.",
  "studio.trash.gone": "Eliminato per sempre.",
  "studio.trash.emptied": "Ora il cestino è vuoto.",
  "studio.trash.failed": "Non è stato possibile modificare tutto. Riprova.",
  "studio.retry.ownLanguage": "Ognuna nella sua lingua",
  "studio.retry.waiting": "In attesa del suo turno",
  "studio.retry.dictationFirst": "Prima la tua dettatura…",
  "studio.retry.cleaning": "Pulizia in corso…",
  "studio.retry.progress": "Avanzamento della trascrizione",
  "studio.retry.of": "Registrazione {number} di {all}",
  "studio.retry.stopAll": "Interrompi tutto",
  "studio.retry.doneAll.one": "{count} registrazione trascritta di nuovo.",
  "studio.retry.doneAll.other": "{count} registrazioni trascritte di nuovo.",
  "studio.retry.changed.one": "{count} testo ora è diverso.",
  "studio.retry.changed.other": "{count} testi ora sono diversi.",
  "studio.compare.title": "Testo vecchio e nuovo",
  "studio.compare.isNew": "Questo testo è nuovo.",
  "studio.compare.open": "Confronta",
  "studio.compare.old": "Testo vecchio",
  "studio.compare.new": "Testo nuovo",
  "studio.compare.words.one": "{count} parola è diversa.",
  "studio.compare.words.other": "{count} parole sono diverse.",
  "studio.compare.onlySigns": "Cambiano solo spazi o segni.",
  "studio.compare.tooDifferent":
    "I due testi hanno troppo poco in comune per segnare ogni modifica.",
  "studio.compare.keepNew": "Tieni il testo nuovo",
  "studio.compare.keepOld": "Tieni il testo vecchio",
  "studio.captureText.which": "Versione del testo",
  "studio.captureText.pasted": "Come incollato",
  "studio.captureText.copied": "Come copiato",
  "studio.captureText.refined": "Ripulito",
  "studio.captureText.said": "Come l’hai detto",
  "studio.captureText.previous": "Prima",
  "studio.captureText.cleanedUp": "Ripulito da un modello linguistico",
  "studio.captureText.byProgram": "Modificato dal tuo programma",
  "studio.captureText.more": "Mostra tutto",
  "studio.captureText.less": "Mostra meno",
  "studio.captureText.pasteAgain": "Incolla di nuovo",
  "studio.captureText.pastedAgain": "Incollato nell’app in cui eri prima.",
  "studio.captureText.onlyCopied": "Copiato. Incollalo dove ti serve.",
  "studio.captureText.putBack": "Usa di nuovo questo testo",
  "studio.captureText.putBackDone": "Il testo di prima è tornato.",
  "studio.insights.subtitle":
    "Calcolato su questo computer. Non viene inviato nulla.",
  "studio.insights.emptyTitle": "Ancora nessuna dettatura.",
  "studio.insights.emptyBody":
    "Quando avrai dettato qualcosa, qui vedrai le parole, la velocità e il tempo risparmiato.",
  "studio.insights.period": "Periodo",
  "studio.insights.period7": "7 giorni",
  "studio.insights.period30": "30 giorni",
  "studio.insights.period90": "90 giorni",
  "studio.insights.period365": "Anno",
  "studio.insights.periodAll": "Tutto",
  "studio.insights.words": "Parole",
  "studio.insights.inDictations.one": "in {count} dettatura",
  "studio.insights.inDictations.other": "in {count} dettature",
  "studio.insights.speaking": "Tempo di parola",
  "studio.insights.perMinute": "{count} parole al minuto",
  "studio.insights.tooLittle": "Troppo breve per calcolare la velocità",
  "studio.insights.saved": "Tempo risparmiato",
  "studio.insights.savedNote":
    "rispetto a {speed} parole al minuto con la tastiera",
  "studio.insights.streak": "Giorni di fila",
  "studio.insights.dayCount.one": "{count} giorno",
  "studio.insights.dayCount.other": "{count} giorni",
  "studio.insights.longestStreak.one": "massimo: {count} giorno",
  "studio.insights.longestStreak.other": "massimo: {count} giorni",
  "studio.insights.overTime": "Parole nel tempo",
  "studio.insights.when": "Quando",
  "studio.insights.weekOf": "Settimana dal giorno {date}",
  "studio.insights.most": "Al massimo {count} parole",
  "studio.insights.wordCount.one": "{count} parola",
  "studio.insights.wordCount.other": "{count} parole",
  "studio.insights.dictationCount.one": "{count} dettatura",
  "studio.insights.dictationCount.other": "{count} dettature",
  "studio.insights.asTable": "Mostra come tabella",
  "studio.insights.byApp": "Per app",
  "studio.insights.byLanguage": "Per lingua",
  "studio.insights.byWeekday": "Per giorno della settimana",
  "studio.insights.byHour": "Per ora del giorno",
  "studio.insights.weekday": "Giorno",
  "studio.insights.hour": "Ora",
  "studio.insights.others": "Altre",
  "studio.insights.noApps": "Qui compariranno le app in cui detti.",
  "studio.insights.noLanguages": "Per questo periodo la lingua non è nota.",
  "studio.insights.languageUnknown.one":
    "Di {count} altra dettatura non si conosce la lingua.",
  "studio.insights.languageUnknown.other":
    "Di altre {count} dettature non si conosce la lingua.",
  "studio.insights.languageUntold":
    "Il modello vocale in uso non dice quale lingua ha riconosciuto.",
  "studio.insights.appUnknown.one":
    "Di {count} altra dettatura non si conosce l’app.",
  "studio.insights.appUnknown.other":
    "Di altre {count} dettature non si conosce l’app.",
  "studio.insights.lookBack": "Uno sguardo indietro",
  "studio.insights.topWords": "Parole che dici spesso",
  "studio.insights.times.one": "{count} volta",
  "studio.insights.times.other": "{count} volte",
  "studio.insights.busiestDay": "Il tuo giorno più attivo",
  "studio.insights.busiestHour": "La tua ora più attiva",
  "studio.insights.fromTo": "{from} – {to}",
  "studio.insights.longest": "La tua dettatura più lunga",
  "studio.insights.typing": "La tua velocità con la tastiera",
  "studio.insights.typingSpeed": "{count} parole al minuto",
  "studio.insights.howCounted":
    "Conta ogni dettatura conservata nella libreria, anche dopo che è stata eliminata. Riunioni, file e note di altri dispositivi non sono compresi.",
  "studio.insights.weekBefore": "{count} la settimana prima",
  "studio.insights.before": "{count} nei {days} giorni prima",
  "studio.insights.stay":
    "Questi numeri restano quando elimini una registrazione. Non contengono testi, titoli o nomi di note, e non lasciano mai questo computer.",
  "studio.insights.since": "Contati dal {date}.",
  "studio.insights.forget": "Rimuovi i numeri",
  "studio.insights.confirmForget":
    "Rimuovere tutti questi numeri? Le registrazioni restano. Il conteggio riparte da zero.",
  "studio.insights.emptySince":
    "I numeri sono stati rimossi il {date}. Ripartono con la tua prossima dettatura.",
  "studio.notes.title": "Note",
  "studio.notes.new": "Nuova nota",
  "studio.notes.search": "Cerca nelle tue note",
  "studio.notes.searchHint": "Cerca nelle tue note…",
  "studio.notes.noMatch": "Nessuna nota corrispondente",
  "studio.notes.format": "Formato del testo",
  "studio.notes.heading": "Titolo",
  "studio.notes.bold": "Grassetto",
  "studio.notes.bullets": "Elenco",
  "studio.notes.boxes": "Elenco da spuntare",
  "studio.notes.preview": "Anteprima",
  "studio.notes.link": "Apre {address} nel tuo browser",
  "studio.notes.versions": "Versioni precedenti",
  "studio.notes.versions.none":
    "Non c’è ancora una versione precedente di questa nota. Sonolect ne conserva una quando fai una pausa, e prima di una modifica più grande.",
  "studio.notes.versions.off":
    "Non viene conservata alcuna versione precedente finché «Che cosa resta di una dettatura» è su «Nulla».",
  "studio.notes.versions.text": "La nota del {date}",
  "studio.notes.versions.back": "Ripristina",
  "studio.notes.versions.close": "Torna alla nota",
  "studio.notes.versions.done":
    "La nota è di nuovo com’era il {date}. {keys} annulla il ripristino.",
  "studio.notes.notKept":
    "La nota non è stata conservata, perché è stato eliminato tutto.",
  "studio.notes.openWindow": "Apri la finestra piccola",
  "studio.notes.pin": "Tieni in primo piano",
  "studio.notes.list": "Le tue note",
  "studio.notes.editor": "Nota aperta",
  "studio.notes.text": "Testo della nota",
  "studio.notes.untitled": "Nota vuota",
  "studio.notes.placeholder":
    "Inizia a scrivere, oppure premi «Detta» e parla…",
  "studio.notes.dictate": "Detta",
  "studio.notes.stop": "Ferma",
  "studio.notes.copied": "Nota copiata.",
  "studio.notes.saveFile": "Salva come file",
  "studio.notes.words.one": "{count} parola",
  "studio.notes.words.other": "{count} parole",
  "studio.notes.kept": "Salvata mentre scrivi, solo su questo computer.",
  "studio.notes.deleted": "«{name}» è stata eliminata.",
  "studio.notes.problem": "Impossibile salvare o leggere le note: {detail}",
  "studio.notes.emptyTitle": "Ancora nessuna nota.",
  "studio.notes.emptyBody": "Una nota è solo tua: resta su questo computer.",
  "studio.notes.folder": "Aggiungi una cartella",
  "studio.notes.folder.effect":
    "Copia nelle tue note i file Markdown di una cartella e delle sue sottocartelle, per esempio da Obsidian.",
  "studio.notes.folder.looking": "Ricerca nella cartella…",
  "studio.notes.folder.card": "Note da una cartella",
  "studio.notes.folder.title": "Note in «{name}»",
  "studio.notes.folder.found.one": "{count} nota trovata",
  "studio.notes.folder.found.other": "{count} note trovate",
  "studio.notes.folder.there.one": "{count} già presente",
  "studio.notes.folder.there.other": "{count} già presenti",
  "studio.notes.folder.others.one": "{count} altro file",
  "studio.notes.folder.others.other": "{count} altri file",
  "studio.notes.folder.hint":
    "Vengono copiate. La cartella resta com’è, e le modifiche successive non arrivano qui.",
  "studio.notes.folder.none": "In questa cartella non ci sono file Markdown.",
  "studio.notes.folder.all": "Ci sono già tutte.",
  "studio.notes.folder.add.one": "Aggiungi {count} nota",
  "studio.notes.folder.add.other": "Aggiungi {count} note",
  "studio.notes.folder.adding": "{done} di {count}",
  "studio.notes.folder.added.one": "{count} nota aggiunta",
  "studio.notes.folder.added.other": "{count} note aggiunte",
  "studio.notes.folder.left.one": "{count} non letta",
  "studio.notes.folder.left.other": "{count} non lette",
  "studio.notes.folder.leftOut.one": "{count} tralasciato",
  "studio.notes.folder.leftOut.other": "{count} tralasciati",
  "studio.notes.folder.why.link":
    "è un collegamento. I collegamenti non vengono seguiti.",
  "studio.notes.folder.why.hidden": "è una cartella nascosta.",
  "studio.notes.folder.why.long": "è troppo lungo per una nota.",
  "studio.notes.folder.why.many": "è di troppo. Entrano 5.000 note alla volta.",
  "studio.notes.folder.why.failed":
    "non è stato possibile leggerlo o salvarlo.",
  "studio.notes.folder.more": "e altri {count}",
  "native.spokenTooShort":
    "Queste parole sono troppo corte: anche altre avvierebbero una dettatura.",
  "native.spokenTooLong": "Queste parole sono troppo lunghe.",
  "native.pictureGone": "L’immagine non c’è più. Rifalla.",
  "native.pictureFailed": "Non è stato possibile fare l’immagine.",
  "native.pictureMinimised":
    "Questa finestra è ridotta a icona, quindi non c’è niente da vedere.",
  "native.pictureHangs": "Questa app al momento non risponde.",
  "native.pictureHides":
    "Questa app non permette di fare un’immagine della sua finestra.",
  "native.pictureWindows":
    "Le immagini dello schermo funzionano solo su Windows.",
  "native.noEarlierText":
    "Per questa registrazione non c’è un testo precedente.",
  "native.update.connection":
    "Non è stato possibile scaricare l’aggiornamento. Controlla la connessione a Internet e riprova.",
  "native.update.computer":
    "La versione più recente non è disponibile per questo computer.",
  "native.update.signature":
    "L’aggiornamento non è firmato con la chiave di Sonolect, quindi è stato scartato.",
  "native.update.other": "Non è stato possibile preparare l’aggiornamento.",
  "native.update.looking": "Sonolect sta già cercando un aggiornamento.",
  "native.update.none": "Non ci sono aggiornamenti da installare.",
  "native.noteTooLong": "Questa nota è troppo lunga per essere salvata.",
  "studio.nav.home": "Home",
  "studio.nav.transcribe": "Trascrivi",
  "studio.nav.speech": "Lettura ad alta voce",
  "studio.nav.library": "Libreria",
  "studio.nav.dictionary": "Dizionario",
  "studio.nav.snippets": "Frammenti",
  "studio.nav.models": "Modelli e voci",
  "studio.nav.settings": "Impostazioni",
  "studio.group.workspace": "Area di lavoro",
  "studio.group.create": "Crea",
  "studio.group.words": "Il tuo modo di scrivere",
  "studio.version": "Versione",
  "studio.quickNav.label": "Ricerca rapida",
  "studio.quickNav.find":
    "Trova una pagina, un’impostazione, un’azione o una registrazione",
  "studio.quickNav.placeholder": "Che cosa vuoi fare?",
  "studio.quickNav.close": "Chiudi",
  "studio.quickNav.empty": "Nessun risultato per «{query}».",
  "studio.dock.listening": "In ascolto…",
  "studio.dock.starting": "Mi preparo…",
  "studio.dock.processing": "Elaborazione…",
  "studio.dock.error": "C’è stato un problema con la registrazione",
  "studio.dock.ready": "Il tuo testo è pronto",
  "studio.dock.added": "Aggiunto al testo aperto.",
  "studio.dock.newText": "Inizia un nuovo testo",
  "studio.dock.stop": "Ferma",
  "studio.dock.cancel": "Annulla",
  "studio.dock.dismiss": "Chiudi",
  "studio.damaged.words": "Non è stato possibile leggere il tuo dizionario",
  "studio.damaged.words.part":
    "Non è stato possibile leggere alcune delle tue parole",
  "studio.damaged.snippets": "Non è stato possibile leggere i tuoi frammenti",
  "studio.damaged.snippets.part":
    "Non è stato possibile leggere alcuni dei tuoi frammenti",
  "studio.damaged.settings":
    "Non è stato possibile leggere le tue impostazioni",
  "studio.damaged.hint":
    "Ciò che era salvato è danneggiato, quindi la lista riparte vuota.",
  "studio.damaged.part.hint": "Ciò che è danneggiato è stato lasciato fuori.",
  "studio.damaged.settings.hint":
    "Ciò che era salvato è danneggiato, quindi trasformazioni, regole per le app e altre scelte sono come all’inizio.",
  "studio.damaged.shortcuts":
    "Non è stato possibile leggere le tue scorciatoie",
  "studio.damaged.shortcuts.hint": "Le scorciatoie sono come all’inizio.",
  "studio.damaged.noRoom":
    "Non c’è spazio per una copia. Ciò che cambi qui non viene salvato finché non chiudi questo avviso, quindi salva prima un file.",
  "studio.damaged.kept":
    "Una copia viene conservata finché non chiudi questo avviso.",
  "studio.damaged.save": "Salva la copia come file",
  "studio.damaged.backup": "Carica un backup",
  "studio.damaged.dismissed": "La copia danneggiata è stata eliminata.",
  "studio.dictation.new": "Nuova dettatura",
  "studio.dictation.start": "Inizia a dettare",
  "studio.dictation.stop": "Ferma la dettatura",
  "studio.mode.label": "Modalità di elaborazione",
  "studio.mode.local": "Solo locale",
  "studio.mode.cloud": "Cloud attivo",
  "studio.mode.localHint":
    "Le registrazioni restano su questo dispositivo, a meno che tu non scelga l’elaborazione online.",
  "studio.mode.cloudHint":
    "Le richieste online usano il fornitore e la chiave API che hai scelto.",
  "studio.common.copy": "Copia",
  "studio.common.delete": "Elimina",
  "studio.common.refresh": "Aggiorna",
  "studio.common.undo": "Annulla",
  "studio.common.redo": "Ripeti",
  "studio.common.language": "Lingua",
  "studio.common.working": "Un momento…",
  "studio.common.saving": "Salvataggio…",

  // Studio overview
  "studio.signal.listening": "In ascolto",
  "studio.signal.ready": "Pronto",
  "studio.signal.meta": "16 kHz · mono · sul dispositivo",
  "studio.signal.metaHigh": "48 kHz · stereo se disponibile · sul dispositivo",
  "studio.signal.formatHigh": "48 kHz · stereo se disponibile",
  "studio.overview.statRecordings": "Registrazioni",
  "studio.overview.statWords": "Parole raccolte",
  "studio.overview.statRetry": "Pronte per un altro tentativo",
  "studio.overview.recent": "Registrazioni recenti",
  "studio.home.console": "Dettatura",
  "studio.home.hold": "Tieni premuto {keys} e parla",
  "studio.home.press": "Premi {keys} e parla",
  "studio.home.noKeys": "Al momento non funziona nessuna scorciatoia",
  "studio.home.keys": "Cambia i tasti",
  "studio.home.file": "Trascrivere un file",
  "studio.home.call": "Registrare una chiamata",
  "studio.home.listen": "Ascoltare un testo",
  "studio.home.note": "Scrivere una nota",
  "studio.home.ask": "Chiedere all’assistente",
  "studio.home.all": "Vedi tutto",
  "studio.home.week": "Ultimi 7 giorni",
  "studio.home.weekWords": "parole dettate",
  "studio.home.weekSaved": "risparmiati rispetto alla tastiera",
  "studio.home.insights": "Tutte le statistiche",
  "studio.home.retry": "Mostra ciò che non è riuscito",
  "studio.path.mic": "Microfono",
  "studio.path.mic.default": "Quello di sistema",
  "studio.path.mic.away": "{name} non è collegato",
  "studio.path.mic.blocked": "Non consentito dal sistema",
  "studio.path.language": "Lingua",
  "studio.path.language.auto": "Rilevata",
  "studio.path.translated": "traduzione: {language}",
  "studio.path.translated.waits": "traduzione: non ancora possibile",
  "studio.path.model.here": "Modelli vocali su questo computer",
  "studio.path.model.own": "Il tuo file",
  "studio.path.model.none": "Ancora nessuno",
  "studio.path.model.unset": "Nessun modello scelto",
  "studio.path.model.service":
    "{service} ascolta le tue dettature, con il modello {model}. Cambi entrambi in «Modelli e voci».",
  "studio.path.model.noService":
    "{service} non ha ancora un modello, quindi le tue dettature non si possono trascrivere. Scegline uno in «Modelli e voci».",
  "studio.path.here": "Su questo computer",
  "studio.path.online": "In rete",
  "studio.path.writing.own": "Le tue regole",
  "studio.path.cleanup": "Pulizia con l’IA: {level}",
  "studio.path.cleanup.waits": "Pulizia con l’IA: non ancora possibile",
  "studio.path.paste.auto": "Automatico",
  "studio.path.paste.copy": "Solo copia",
  "studio.path.paste.start": "Finestra dell’inizio",
  "studio.path.paste.current": "Finestra in primo piano",
  "studio.path.more": "Altre impostazioni: {page}",
  "studio.overview.empty": "Qui comparirà la tua prima registrazione.",

  // Studio transcribe
  "studio.transcribe.subtitle":
    "Registra la tua voce, importa un audio o lavora alla prossima bozza.",
  "studio.transcribe.import": "Importa audio",
  "studio.transcribe.yourTranscript": "La tua trascrizione",
  "studio.transcribe.editorLabel": "Editor della trascrizione",
  "studio.transcribe.placeholder":
    "Qui compariranno le tue parole. Puoi anche iniziare a scrivere…",
  "studio.transcribe.words.one": "{count} parola",
  "studio.transcribe.words.other": "{count} parole",
  "studio.transcribe.stopRecording": "Ferma la registrazione",
  "studio.transcribe.record": "Registra per aggiungere testo",
  "studio.transcribe.copied": "Trascrizione copiata.",
  "studio.transcribe.copyBlocked":
    "La copia è stata bloccata. Seleziona il testo per copiarlo a mano.",
  "studio.transcribe.exportFormat": "Formato di esportazione",
  "studio.transcribe.export": "Esporta la trascrizione",
  "studio.transcribe.exportTitle": "Trascrizione di Sonolect",
  "studio.transcribe.previewNotice":
    "Anteprima nel browser. Qui puoi scrivere, modificare ed esportare testo. Per registrare e trascrivere serve l’app desktop di Sonolect.",
  "studio.transcribe.previewImport":
    "L’anteprima nel browser non può trascrivere file audio. Apri questo file nell’app desktop di Sonolect. Non è stato inviato nulla.",
  "studio.export.txt": "Solo testo (.txt)",
  "studio.export.md": "Markdown (.md)",
  "studio.export.srt": "Sottotitoli (.srt)",
  "studio.export.vtt": "Sottotitoli web (.vtt)",
  "studio.export.json": "JSON con i tempi (.json)",
  "studio.transcribe.fileTooLarge":
    "Scegli un file audio di meno di 25 MB e tre minuti.",
  "studio.transcribe.notReady": "La trascrizione non è pronta.",
  "studio.transcribe.saved": "Audio trascritto e salvato.",
  "studio.transcribe.noSpeech": "Non è stata rilevata nessuna voce.",
  "studio.transcribe.recognition": "Riconoscimento",
  "studio.transcribe.polishTitle": "Un ultimo ritocco",
  "studio.transcribe.polishBody":
    "Applica il tuo dizionario e una formattazione locale prudente.",
  "studio.transcribe.cleanLocal": "Ripulisci in locale",
  "studio.transcribe.refineOnline": "Migliora con un modello online",
  "studio.transcribe.instruction": "Istruzione per la modifica",
  "studio.transcribe.defaultInstruction":
    "Rendilo chiaro e conciso senza cambiarne il senso.",
  "studio.transcribe.previewEdit": "Anteprima della modifica online",
  "studio.transcribe.editParts":
    "Questo testo è lungo: viene inviato in {count} parti, una dopo l’altra, e ognuna viene riscritta da sola. Un’istruzione sull’intero testo, come un riassunto, in questo caso non funziona.",
  "studio.transcribe.editOlder":
    "Il tuo testo è cambiato nel frattempo, quindi questa modifica non è più adatta.",
  "studio.transcribe.chooseModel": "Scegli un modello per la modifica →",
  "studio.transcribe.reviewTitle": "Controlla la modifica proposta",
  "studio.transcribe.apply": "Applica la modifica",
  "studio.transcribe.keep": "Mantieni l’originale",

  // Studio text to speech
  "studio.speech.subtitle":
    "Apri un libro o un documento, oppure incolla un testo, e seguilo mentre una voce lo legge.",
  "studio.speech.download": "Scarica {format}",
  "studio.reader.documents": "I tuoi documenti",
  "studio.reader.libraryLoading": "Caricamento dei tuoi documenti…",
  "studio.reader.emptyTitle": "Apri un libro o un documento",
  "studio.reader.emptyBody":
    "Testo, Word, PDF o EPUB, anche un libro intero. La prossima volta riprendi da dove avevi interrotto.",
  "studio.reader.chooseFile": "Scegli un file",
  "studio.reader.pasteText": "Incolla testo",
  "studio.reader.localNote":
    "Con una voce locale, il testo resta su questo computer.",
  "studio.reader.start": "Inizia",
  "studio.reader.continue": "Continua",
  "studio.reader.again": "Riascolta",
  "studio.reader.opening": "Apertura…",
  "studio.reader.readingNow": "In lettura",
  "studio.reader.percentRead": "{percent} letto",
  "studio.reader.rename": "Rinomina {title}",
  "studio.reader.renameShort": "Rinomina",
  "studio.reader.newTitle": "Nuovo titolo",
  "studio.reader.save": "Salva",
  "studio.reader.delete": "Elimina {title}",
  "studio.reader.deleteShort": "Elimina",
  "studio.reader.confirmDelete":
    "Rimuovere «{title}» dai tuoi documenti? Il file originale non viene modificato.",
  "studio.reader.cancel": "Annulla",
  "studio.reader.close": "Chiudi",
  "studio.reader.dismiss": "Chiudi questo messaggio",
  "studio.reader.tryAgain": "Riprova",
  "studio.reader.format.paste": "Incollato",
  "studio.reader.format.text": "Testo",
  "studio.reader.format.markdown": "Markdown",
  "studio.reader.format.docx": "Word",
  "studio.reader.format.pdf": "PDF",
  "studio.reader.format.epub": "EPUB",
  "studio.reader.import.reading": "Lettura del documento…",
  "studio.reader.import.cleaning": "Ricerca di capitoli e paragrafi…",
  "studio.reader.import.saving": "Aggiunta ai tuoi documenti…",
  "studio.reader.pastedText": "Testo incollato",
  "studio.reader.pasteTitle": "Incolla testo",
  "studio.reader.pasteLabel": "Testo da leggere",
  "studio.reader.pastePlaceholder":
    "Incolla un articolo, una lettera o più capitoli…",
  "studio.reader.pasteName": "Titolo (facoltativo)",
  "studio.reader.characters.one": "{count} carattere",
  "studio.reader.characters.other": "{count} caratteri",
  "studio.reader.addText": "Apri per la lettura",
  "studio.reader.adding": "Aggiunta…",
  "studio.reader.passwordTitle": "Questo file ha una password",
  "studio.reader.password": "Password",
  "studio.reader.openFile": "Apri il file",
  "studio.reader.warning.pages.one":
    "{count} pagina è senza testo e non viene letta.",
  "studio.reader.warning.pages.other":
    "{count} pagine sono senza testo e non vengono lette.",
  "studio.reader.warning.parts.one":
    "Non è stato possibile leggere {count} parte di questo documento.",
  "studio.reader.warning.parts.other":
    "Non è stato possibile leggere {count} parti di questo documento.",
  "studio.reader.library": "Documenti",
  "studio.reader.backToLibrary": "Torna ai tuoi documenti",
  "studio.reader.text": "Testo del documento",
  "studio.reader.enterHint": "Premi Invio per leggere da qui.",
  "studio.reader.notRead": "Questa nota non viene letta ad alta voce.",
  "studio.reader.chapters": "Capitoli",
  "studio.reader.untitledChapter": "Senza titolo",
  "studio.reader.chapterRead": "Letto",
  "studio.reader.chapterOf": "Capitolo {number} di {total}",
  "studio.reader.page": "Pagina {page}",
  "studio.reader.backToVoice": "Torna alla voce",
  "studio.reader.readFromHere": "Leggi da qui",
  "studio.reader.display": "Testo e tastiera",
  "studio.reader.textSize": "Dimensione testo",
  "studio.reader.smallerText": "Testo più piccolo",
  "studio.reader.largerText": "Testo più grande",
  "studio.reader.follow": "Scorri con la voce",
  "studio.reader.keys": "Tastiera",
  "studio.reader.key.space": "Spazio",
  "studio.reader.key.arrows": "← →",
  "studio.reader.key.shiftArrows": "Maiusc + ← →",
  "studio.reader.key.controlArrows": "Ctrl + ← →",
  "studio.reader.key.controlUpDown": "Ctrl + ↑ ↓",
  "studio.reader.key.enter": "Invio",
  "studio.reader.key.angles": "< >",
  "studio.reader.key.r": "R",
  "studio.reader.keyDoes.toggle": "Riproduci o metti in pausa",
  "studio.reader.keyDoes.sentence": "Frase precedente o successiva",
  "studio.reader.keyDoes.paragraph": "Paragrafo precedente o successivo",
  "studio.reader.keyDoes.chapter": "Capitolo precedente o successivo",
  "studio.reader.keyDoes.move": "Scorri i paragrafi",
  "studio.reader.keyDoes.readHere": "Leggi da questo paragrafo",
  "studio.reader.keyDoes.speed": "Più lento o più veloce",
  "studio.reader.keyDoes.back": "Torna alla voce",
  "studio.reader.player": "Lettura",
  "studio.reader.play": "Riproduci",
  "studio.reader.pause": "Pausa",
  "studio.reader.previousSentence": "Frase precedente",
  "studio.reader.nextSentence": "Frase successiva",
  "studio.reader.previousParagraph": "Paragrafo precedente",
  "studio.reader.nextParagraph": "Paragrafo successivo",
  "studio.reader.progress": "Posizione nel documento",
  "studio.reader.state.ready": "Pronto",
  "studio.reader.state.preparing": "Preparazione della voce…",
  "studio.reader.state.playing": "In lettura",
  "studio.reader.state.paused": "In pausa",
  "studio.reader.state.waiting": "Un attimo… La voce riprende subito.",
  "studio.reader.state.ended": "Finito",
  "studio.reader.state.error": "Interrotto",
  "studio.reader.endReached": "Sei alla fine.",
  "studio.reader.sentenceFailed":
    "Non è stato possibile leggere questa frase. La tua posizione è salvata.",
  "studio.reader.skip": "Salta",
  "studio.reader.timeLeft.hours": "Ancora {hours} h {minutes} min",
  "studio.reader.timeLeft.minutes.one": "Ancora {count} min",
  "studio.reader.timeLeft.minutes.other": "Ancora {count} min",
  "studio.reader.timeLeft.soon": "Meno di un minuto alla fine",
  "studio.reader.speed": "Velocità",
  "studio.reader.speedButton": "Velocità e volume, {speed}",
  "studio.reader.slower": "Più lento",
  "studio.reader.faster": "Più veloce",
  "studio.reader.volume": "Volume",
  "studio.reader.sleep.title": "Timer di stop",
  "studio.reader.sleep.minutes": "Tra {minutes} min",
  "studio.reader.sleep.chapter": "Alla fine del capitolo",
  "studio.reader.sleep.off": "Disattiva il timer",
  "studio.reader.sleep.in.one": "Si ferma tra {count} min",
  "studio.reader.sleep.in.other": "Si ferma tra {count} min",
  "studio.reader.openReader": "Apri {title}",
  "studio.reader.closeReader": "Ferma e chiudi",
  "studio.reader.exportFormat": "audio",
  "studio.reader.exportHint":
    "Salva tutto il documento come file audio nella cartella Download",
  "studio.reader.exporting": "Salvataggio dell’audio: {percent}",
  "studio.reader.exported": "Audio salvato in Download",
  "studio.reader.exportedWithout.one":
    "Audio salvato in Download. La voce non è riuscita a dire {count} frase: al suo posto c’è un silenzio.",
  "studio.reader.exportedWithout.other":
    "Audio salvato in Download. La voce non è riuscita a dire {count} frasi: al loro posto c’è un silenzio.",
  "studio.reader.voices": "Voci",
  "studio.reader.voiceButton": "Voce: {name}",
  "studio.reader.noVoice": "Nessuna voce",
  "studio.reader.voicesLoading": "Ricerca delle voci di questo computer…",
  "studio.reader.voicesNone": "Questo computer non ha voci di lettura.",
  "studio.reader.engine.natural": "Naturale",
  "studio.reader.engine.system": "Sistema",
  "studio.reader.engine.online": "Online",
  "studio.reader.otherLanguage": "Altra",
  "studio.reader.documentLanguage": "Lingua di questo documento",
  "studio.reader.languageUnknown": "Sconosciuta",
  "studio.reader.listen": "Ascolta",
  "studio.reader.stop": "Ferma",
  "studio.reader.sample": "Ascolta un’anteprima di {name}",
  "studio.reader.stopSample": "Ferma l’anteprima di {name}",
  "studio.reader.use": "Usa",
  "studio.reader.useVoice": "Usa {name}",
  "studio.reader.inUse": "In uso",
  "studio.reader.download": "Scarica",
  "studio.reader.toDownload": "{size} da scaricare",
  "studio.reader.downloadVoice": "Scarica {name}, {size}",
  "studio.reader.downloadThisVoice": "Scarica la voce",
  "studio.reader.downloading": "Download della voce: {done} di {total}",
  "studio.reader.voiceNotInstalled":
    "Nessuna voce è pronta per questo documento. Scaricane una ({size}): basta farlo una volta, poi ascolti offline.",
  "studio.reader.voiceMissing": "Nessuna voce è pronta per questo documento.",
  "studio.reader.voiceLanguageNone":
    "Su questo computer non è installata nessuna voce in {language}.",
  "studio.reader.voiceInstead": "Nel frattempo, a leggere è la voce {name}.",
  "studio.reader.addVoice":
    "Aggiungine una nelle opzioni vocali del tuo sistema.",
  "studio.reader.addVoiceWindows":
    "Per aggiungerne una, apri le Impostazioni di Windows, poi Data/ora e lingua > Riconoscimento vocale > Gestisci voci > Aggiungi voci.",
  "studio.reader.otherVoice": "Scegli un’altra voce",
  "studio.reader.removeVoices": "Elimina le voci naturali",
  "studio.reader.confirmRemoveVoices":
    "Eliminare da questo computer tutte le voci naturali? Le voci del tuo sistema restano.",
  "studio.reader.voiceCredit":
    "Voci naturali: Kyutai Pocket TTS, CC BY 4.0 (creativecommons.org/licenses/by/4.0). La voce Alba è di Alba MacKenna, CC BY 4.0. Tutte funzionano su questo computer.",
  "studio.reader.voiceRules":
    "È vietato usare le voci naturali per qualsiasi scopo illecito, dannoso o ingannevole: per imitare o clonare la voce di una persona senza il suo consenso chiaro e lecito, per diffondere informazioni false o fake news, per effettuare chiamate truffa, per far passare un audio generato per la registrazione di persone o eventi reali, o per creare contenuti diffamatori, ingiuriosi, molesti, discriminatori o d’odio, o che violano la privacy di qualcuno (huggingface.co/kyutai/pocket-tts).",
  "studio.reader.onlineVoices": "Voci online",
  "studio.reader.onlineWarning":
    "Con una voce online, il testo letto lascia questo dispositivo: viene inviato a OpenRouter.",
  "studio.reader.onlineNote":
    "Voce online: il testo lascia questo dispositivo.",
  "studio.reader.chooseOnlineModel": "Scegli un modello online",
  "studio.reader.onlineVoiceName": "Nome della voce, come lo indica il modello",
  "reader.problem.empty":
    "Questo documento non ha testo da leggere. Scegline un altro.",
  "reader.problem.tooLarge":
    "Questo documento è troppo grande. Dividilo in file più piccoli o incolla la parte che vuoi ascoltare.",
  "reader.problem.unsupported":
    "Questo tipo di file non può essere letto. Scegli un file di testo, Word, PDF o EPUB.",
  "reader.problem.legacyWord":
    "I vecchi file Word (.doc) non sono supportati. Salva il documento come .docx e riprova.",
  "reader.problem.damaged":
    "Questo file è danneggiato o incompleto. Procurati un’altra copia, poi riprova.",
  "reader.problem.passwordNeeded":
    "Questo file è protetto da una password. Inseriscila per aprirlo.",
  "reader.problem.passwordWrong": "La password non è corretta. Riprova.",
  "reader.problem.scannedPdf":
    "Questo PDF contiene immagini, non testo, quindi per ora non può essere letto ad alta voce. Scegli una versione con testo.",
  "reader.problem.protected":
    "Questo file è protetto e non può essere aperto qui. Scegli una copia senza protezione.",
  "reader.problem.pdfUnavailable":
    "Su questo sistema non è possibile aprire i file PDF. In alternativa, incolla il testo.",
  "reader.problem.cancelled":
    "L’importazione è stata annullata. Scegli di nuovo il file per ricominciare.",
  "reader.problem.noVoice":
    "Nessuna voce di questo computer parla la lingua di questo documento. Scegline un’altra o aggiungi una voce al tuo sistema.",
  "reader.problem.badSpeech": "La voce ha inviato un audio illeggibile.",
  "reader.problem.sound":
    "Non è stato possibile riprodurre l’audio di questa frase.",
  "reader.problem.exportVoice":
    "Con una voce online non è possibile esportare l’audio. Scegli una voce di questo computer.",
  "native.readerTooLong": "Questo documento supera i 20 milioni di caratteri.",
  "native.readerTooManyBlocks": "Questo documento ha più di 500.000 paragrafi.",
  "native.readerLibraryFull":
    "Hai già 500 documenti: eliminane uno prima di aggiungerne un altro.",
  "native.readerTitle": "Scegli un titolo da 1 a 300 caratteri.",
  "native.readerNoText": "Questo documento non ha testo da leggere.",
  "native.readerLanguage": "Scegli una lingua valida.",
  "native.readerInvalid":
    "Non è stato possibile salvare questo documento, perché il contenuto non è valido.",
  "native.readerPosition": "Questa posizione non esiste nel documento.",
  "native.readerGone": "Questo documento non è più nell’elenco.",
  "native.readerDamaged":
    "Questo documento è danneggiato e non può essere aperto: importalo di nuovo.",
  "native.readerNotSaved": "Non è stato possibile salvare questo documento.",
  "native.readerNotOpened": "Non è stato possibile aprire questo documento.",
  "native.readerNotListed": "Non è stato possibile elencare i tuoi documenti.",
  "native.readerNotDeleted":
    "Non è stato possibile eliminare questo documento.",
  "native.readerNotPurged":
    "Non è stato possibile eliminare alcuni dei tuoi documenti.",
  "native.readerVoiceGone":
    "Questa voce del sistema non è più installata. Scegli un’altra voce.",
  "native.readerCancelled": "La lettura è stata annullata.",
  "native.readerDownloadCancelled": "Il download della voce è stato annullato.",
  "native.readerExportCancelled": "L’esportazione è stata annullata.",
  "native.readerDownloadRunning": "È già in corso il download di una voce.",
  "native.readerExportRunning": "È già in corso un’esportazione.",
  "native.readerVoiceUnknown": "Questa voce non esiste. Scegli un’altra voce.",
  "native.readerNotSaid":
    "Questa voce non è riuscita a leggere una frase. Riprova o scegli un’altra voce.",
  "native.readerVoiceLanguage":
    "Questa voce non può leggere questa lingua. Scegli un’altra voce.",
  "native.readerVoicesNotOffered":
    "Le voci naturali non sono ancora disponibili.",
  "native.readerVoiceStopped": "La voce ha smesso di funzionare. Riprova.",
  "native.readerTextTooLong":
    "Questo testo è troppo lungo per essere letto in una volta sola.",
  "native.readerNothing": "In questo testo non c’è nulla da leggere.",
  "native.readerVoicesNotRemoved":
    "Non è stato possibile eliminare le voci scaricate.",
  "native.readerAudioNotSaved":
    "Non è stato possibile salvare il file audio nella cartella Download.",
  "native.readerVoiceNotInstalled":
    "Questa voce non è installata. Scaricala prima di usarla.",
  "native.readerVoiceDamaged":
    "Non è stato possibile caricare questa voce. Elimina le voci scaricate e scaricale di nuovo.",
  "native.readerDownloadOffline":
    "Il server di download non è raggiungibile. Controlla la connessione a Internet e riprova.",
  "native.readerDownloadInterrupted":
    "Il download è stato interrotto. Riprova: riprende da dove si era fermato.",
  "native.readerVoiceFolder": "Cartella del modello non valida",
  "native.readerDiskFull":
    "Sul disco non c’è abbastanza spazio libero per questo download.",
  "native.readerSystemVoiceStart":
    "Impossibile avviare la sintesi vocale locale ({label}): {detail}",
  "native.readerSystemVoiceTimeout":
    "La sintesi vocale locale non ha risposto in tempo ({label}).",
  "native.readerSystemVoiceError":
    "Errore della sintesi vocale locale ({label}): {detail}",
  "native.readerSystemVoiceFailed":
    "Errore della sintesi vocale locale ({label}).",
  "native.readerSystemVoiceSound":
    "Impossibile leggere l’audio della sintesi vocale: {detail}",
  "studio.library.title": "La tua libreria vocale",
  "studio.library.searchLabel": "Cerca nelle registrazioni salvate",
  "studio.library.searchPlaceholder": "Cerca nelle tue registrazioni…",
  "studio.library.noMatch": "Nessuna registrazione corrispondente",
  "studio.library.emptyTitle": "Un nuovo inizio.",
  "studio.library.tryOther": "Prova con un’altra parola.",
  "studio.library.emptyBody":
    "Le registrazioni compariranno qui dopo che avrai dettato o importato un audio nell’app desktop.",
  "studio.library.createFirst": "Crea la tua prima registrazione",
  "studio.transcripts.import": "Importa trascrizioni",
  "studio.transcripts.import.effect":
    "Testo, Markdown, sottotitoli (SRT, VTT) e JSON, da Sonolect e da altre app",
  "studio.transcripts.preview": "Trascrizioni da aggiungere",
  "studio.transcripts.files.one": "{count} file",
  "studio.transcripts.files.other": "{count} file",
  "studio.transcripts.found.one": "{count} trascrizione",
  "studio.transcripts.found.other": "{count} trascrizioni",
  "studio.transcripts.add.one": "Aggiungi {count} trascrizione",
  "studio.transcripts.add.other": "Aggiungi {count} trascrizioni",
  "studio.transcripts.added.one":
    "{count} trascrizione aggiunta alla libreria.",
  "studio.transcripts.added.other":
    "{count} trascrizioni aggiunte alla libreria.",
  "studio.transcripts.dateOfFile": "{date} (data del file)",
  "studio.transcripts.speakers.one": "{count} parlante",
  "studio.transcripts.speakers.other": "{count} parlanti",
  "studio.transcripts.noTimes": "senza tempi",
  "studio.transcripts.problem.empty": "è vuoto.",
  "studio.transcripts.problem.unknown":
    "non contiene trascrizioni che Sonolect possa leggere.",
  "studio.transcripts.problem.long": "è troppo lungo per la libreria.",
  "studio.transcripts.problem.unreadable": "non può essere letto.",
  "studio.library.retryNeeded": "Da riprovare",
  "studio.library.savedOnDevice": "Salvata sul dispositivo",
  "studio.library.noTranscript": "Ancora nessuna trascrizione.",
  "studio.library.openEditor": "Apri nell’editor →",
  "studio.library.copyBlocked": "La copia è stata bloccata.",
  "studio.library.transcribing": "Trascrizione in corso…",

  // Studio dictionary and snippets
  "studio.vocab.count.one": "{count} voce · salvata su questo computer",
  "studio.vocab.count.other": "{count} voci · salvate su questo computer",
  "studio.vocab.deleteLabel": "Elimina {name}",
  "studio.vocab.empty": "Ancora nessuna voce. Aggiungi la prima qui sopra.",
  "studio.vocab.save": "Salva le modifiche",
  "studio.vocab.cancelEdit": "Annulla la modifica",
  "studio.vocab.editLabel": "Modifica {name}",
  "studio.vocab.search": "Cerca in questo elenco",
  "studio.vocab.noMatch": "La ricerca non ha dato risultati.",
  "studio.dictionary.subtitle":
    "Nomi, luoghi e termini a cui il riconoscimento vocale deve fare attenzione, e come si scrivono.",
  "studio.dictionary.only": "Nomi, luoghi e termini, e come si scrivono.",
  "studio.dictionary.spokenLabel": "Spesso sentito come (facoltativo)",
  "studio.dictionary.spokenPlaceholder": "Che cosa compare al suo posto",
  "studio.dictionary.replacementLabel": "Parola o nome",
  "studio.dictionary.replacementPlaceholder": "Come va scritto",
  "studio.dictionary.hint":
    "Di solito basta la parola. Se al suo posto compare ancora qualcos’altro, modifica la voce e aggiungilo.",
  "studio.dictionary.noListening":
    "Al modello vocale in uso non si può dire quali parole aspettarsi. Aggiungi ciò che compare al posto della tua parola: Sonolect lo sostituirà nelle tue dettature. Nelle registrazioni e nei file lo fa «{clean}», nella pagina «{page}».",
  "studio.dictionary.heardAs": "anche quando sente {forms}",
  "studio.dictionary.form": "«{form}»",
  "studio.dictionary.removeForm": "Rimuovi «{form}»",
  "studio.dictionary.oneMoreForm": "Un’altra",
  "studio.dictionary.files":
    "Separa più forme con una virgola. «Importa» legge anche un semplice elenco, una tabella e i dizionari di Wispr Flow, OpenFlow e OpenWhispr.",
  "studio.dictionary.column.word": "Che cosa scrivere",
  "studio.dictionary.column.heard": "Che cosa sente invece",
  "studio.dictionary.add": "Aggiungi parola",
  "studio.dictionary.listTitle": "Dizionario personale",
  "studio.snippets.subtitle":
    "Di’ poche parole e ottieni un testo intero: un indirizzo, un link, una risposta che dai spesso.",
  "studio.snippets.triggerLabel": "Quando dici",
  "studio.snippets.triggerPlaceholder": "il mio indirizzo e-mail",
  "studio.snippets.bodyLabel": "Testo da inserire",
  "studio.snippets.bodyPlaceholder": "Il tuo testo da riutilizzare",
  "studio.snippets.add": "Aggiungi frammento",
  "studio.snippets.listTitle": "I tuoi frammenti",
  "studio.snippets.files":
    "«Importa» legge anche i frammenti di Wispr Flow e una tabella con due colonne.",
  "studio.snippets.column.trigger": "Che cosa dici",
  "studio.snippets.column.body": "Che cosa viene scritto",
  "studio.snippets.hint":
    "Scegli parole che altrimenti non diresti: vengono sostituite ovunque tu le dica. Il testo viene inserito esattamente come è scritto qui.",
  "studio.spoken.title": "Dillo mentre detti",
  "studio.spoken.subtitle":
    "Funzionano in ogni dettatura. Fai una breve pausa prima e dopo.",
  "studio.spoken.newLine": "«Nuova riga»",
  "studio.spoken.newLine.effect": "Passa alla riga successiva",
  "studio.spoken.newParagraph": "«Nuovo paragrafo»",
  "studio.spoken.newParagraph.effect": "Lascia una riga vuota",
  "studio.spoken.scratch": "«Cancella questo»",
  "studio.spoken.scratch.effect": "Toglie l’ultima frase",
  "studio.spoken.pressEnter": "«Premi Invio»",
  "studio.spoken.pressEnter.effect":
    "Preme Invio quando chiudi una dettatura con queste parole, per esempio per inviare un messaggio. In un terminale, questo esegue il comando.",

  // Studio settings and privacy
  "studio.settings.whisperTitle": "Modello vocale",
  "studio.settings.whisperMeta":
    "Whisper di OpenAI e Parakeet di NVIDIA, su questo computer",
  "studio.settings.whisperPresetLabel": "Modello preimpostato",
  "studio.settings.whisperPresetBase": "Veloce: Base Q8_0 (82 MB)",
  "studio.settings.whisperPresetSmall":
    "Equilibrato: Small Q8_0 · FR / EN / AR (264 MB)",
  "studio.settings.whisperPresetTurbo":
    "Preciso: Large v3 Turbo Q5_0 · FR / EN / AR (574 MB)",
  "studio.settings.parakeetPreset": "Veloce e preciso: Parakeet v3 (416 MB)",
  "studio.settings.whisperUseInstalled": "Usa questo modello",
  "studio.settings.whisperSwitched": "Modello vocale locale cambiato.",
  "studio.settings.modelInUse": "Modello locale in uso: {model}",
  "studio.settings.modelSlow":
    "Con il processore, questo modello impiega diversi secondi per ogni frase. «{model}» risponde in meno di un secondo.",
  "studio.speechModels.parakeetLimits":
    "Capisce la lingua da solo: non si può impostare. Non gli si può dire quali parole aspettarsi, e spesso scrive in lettere i numeri francesi. Il tuo dizionario e l’impostazione «{digits}» lo correggono dopo: nelle dettature da soli, nelle registrazioni e nei file con «{clean}».",
  "studio.speechModels.parakeetCredit":
    "Creato da NVIDIA, licenza CC BY 4.0 (creativecommons.org/licenses/by/4.0). Convertito e ridotto da ggml-org.",
  "studio.speechModels.unheard": "Non riconosce: {languages}.",
  "studio.speechModels.unheardInUse":
    "Il modello vocale in uso non riconosce: {languages}. Un altro modello può farlo.",
  "studio.speechModels.needsLarger":
    "Il modello vocale in uso fa molti errori in: {languages}. Uno più grande ne fa molti meno.",
  "studio.speechModels.weak":
    "Anche i modelli vocali più grandi fanno molti errori in: {languages}.",
  "studio.speechModels.findsLanguage":
    "Il modello vocale in uso capisce la lingua da solo. Quello che scegli qui conta solo per ciò che si fa dopo con il testo.",
  "studio.settings.graphicsLabel": "Trascrivi con",
  "studio.settings.graphicsProcessor": "Solo il processore",
  "studio.settings.graphicsPreparing":
    "Caricamento del modello in corso. La prima volta può richiedere 15 secondi.",
  "studio.settings.graphicsFailed":
    "Questa scheda grafica non è riuscita a eseguire il modello, quindi Sonolect usa il processore fino al prossimo avvio.",
  "studio.settings.graphicsNoRoom":
    "Questa scheda grafica ha troppo poca memoria libera per il modello, quindi Sonolect usa il processore. Riprova prima di ogni registrazione.",
  "studio.settings.graphicsStopped":
    "La scheda grafica ha bloccato due volte il motore vocale, quindi ora Sonolect usa il processore.",
  "studio.settings.graphicsRetry": "Riprova con la scheda grafica",
  "studio.settings.graphicsRestart":
    "Per riprovare con la scheda grafica, esci da Sonolect dalla sua icona vicino all’orologio, poi riaprilo.",
  "studio.settings.modelMissing":
    "Installa un modello una volta sola, poi detta senza connessione a Internet.",
  "studio.modelNow.title": "In memoria adesso",
  "studio.modelNow.none":
    "Nessun modello vocale. La prossima dettatura lo caricherà.",
  "studio.modelNow.loading": "{model}, in caricamento.",
  "studio.modelNow.preparing":
    "La scheda grafica si prepara per {model}. Può richiedere mezzo minuto e serve una volta sola.",
  "studio.modelNow.onCard": "{model}, sulla scheda grafica",
  "studio.modelNow.onProcessor": "{model}, sul processore",
  "studio.modelNow.free": "Libera la memoria",
  "studio.settings.downloading": "Download… {progress}%",
  "studio.settings.install": "Installa un modello locale",
  "studio.settings.modelDownloaded":
    "Modello scaricato e checksum verificato. Puoi usarlo offline.",
  "studio.settings.existingModel": "Usa un modello esistente",
  "studio.modelDownload.label": "Download del modello «{model}»",
  "studio.modelDownload.amount": "{done} di {total}",
  "studio.modelDownload.paused": "In pausa: {amount}",
  "studio.modelDownload.waiting": "in attesa della connessione…",
  "studio.modelDownload.soon": "meno di un minuto rimanente",
  "studio.modelDownload.minutes.one": "circa {count} min rimanente",
  "studio.modelDownload.minutes.other": "circa {count} min rimanenti",
  "studio.modelDownload.pause": "Pausa",
  "studio.modelDownload.continue": "Continua",
  "studio.modelDownload.cancel": "Annulla",
  "studio.modelDownload.remove": "Elimina il modello «{model}»",
  "studio.modelDownload.confirmRemove":
    "Eliminare il modello «{model}» da questo computer? Si liberano {size}. Puoi scaricarlo di nuovo quando vuoi.",
  "studio.modelDownload.removed": "Il modello «{model}» è stato eliminato.",
  "studio.modelDownload.ownKind": "Modello vocale",
  "studio.modelDownload.ownHint":
    "Un file di modello Whisper o Parakeet per whisper.cpp (.bin) già presente su questo computer.",
  "studio.settings.interfaceLanguage": "Lingua dell’interfaccia",
  "studio.settings.dictationLanguage": "Lingua di dettatura",
  "studio.settings.languageAuto": "Rileva automaticamente",
  "studio.languages.well": "Riconosciute bene",
  "studio.languages.poorly": "Con molti errori",
  "studio.languages.barely": "Riconosciute a malapena",
  "studio.languages.unmeasured": "Non misurate",
  "studio.languages.find": "Cerca una lingua",
  "studio.languages.found.one": "{count} lingua trovata",
  "studio.languages.found.other": "{count} lingue trovate",
  "studio.languages.notFound": "Nessuna lingua ha questo nome.",
  "studio.settings.modeHint":
    "«Solo locale» impedisce l’elaborazione online di audio e testo. Consultare il catalogo dei modelli e scaricarli sono azioni separate.",
  "studio.settings.shortcutsTitle": "Scorciatoie della dettatura",
  "studio.shortcuts.more": "Altre scorciatoie",
  "studio.settings.shortcutToggle": "Avvia o ferma la registrazione",
  "studio.settings.shortcutHold": "Tieni premuto per parlare",
  "studio.settings.shortcutNav": "Ricerca rapida",
  "studio.settings.shortcutCancel": "Annulla la dettatura",
  "studio.settings.shortcutChange": "Cambia",
  "studio.settings.shortcutCancelEdit": "Annulla",
  "studio.settings.shortcutPressKeys": "Premi i tasti…",
  "studio.settings.shortcutReset": "Ripristina le scorciatoie",
  "studio.settings.shortcutNeedModifier":
    "Includi Ctrl/Cmd, Alt o Maiusc (oppure usa un tasto funzione F1–F24).",
  "studio.settings.shortcutConflict":
    "Questa scorciatoia è già usata per «{action}». Scegli un’altra combinazione di tasti.",
  "studio.settings.shortcutSaved": "Scorciatoia cambiata.",
  "studio.settings.shortcutResetDone": "Scorciatoie ripristinate.",
  "studio.settings.bubbleTitle": "Bolla di dettatura",
  "studio.settings.bubbleHint":
    "Premi {toggle} (o tieni premuto {hold}) in qualsiasi app. Una bolla in primo piano mostra che Sonolect ascolta, poi le tue parole vengono incollate dove si trova il cursore. Fai clic sulla bolla per iniziare o fermare, {cancel} per annullare, clic destro per il menu.",
  "studio.settings.bubbleShow": "Mostra la bolla",
  "studio.settings.bubbleAlways": "Sempre (piccola quando non serve)",
  "studio.settings.bubbleDictating": "Solo durante la dettatura",
  "studio.settings.bubbleOff": "Mai",
  "studio.settings.bubbleText": "Parole mentre parli",
  "studio.settings.bubbleTextOff": "Non mostrare",
  "studio.settings.bubbleTextLine": "Una riga",
  "studio.settings.bubbleTextPanel": "Tre righe",
  "studio.settings.bubbleTextHint":
    "Con una scheda grafica, o con il modello «{model}», le parole compaiono circa un secondo dopo che le hai dette. Altrimenti compaiono a ogni pausa.",
  "studio.settings.storageHint":
    "Le registrazioni possono durare fino a quattro ore e restano su questo dispositivo per il tempo scelto sopra. Le chiavi API si trovano in Gestione credenziali di Windows.",
  "studio.settings.previewNotice":
    "Questa è l’anteprima nel browser. L’installazione dei modelli e il riconoscimento locale funzionano nell’app desktop di Sonolect.",
  "studio.privacy.title": "Registrazioni salvate",
  "studio.privacy.everything": "Eliminare tutto",
  "studio.privacy.subtitle":
    "Con «Solo locale», registrazioni e trascrizioni non lasciano mai questo dispositivo.",
  "studio.privacy.keep": "Conserva le registrazioni",
  "studio.privacy.deleteAll": "Elimina tutti i miei dati",
  "studio.privacy.deleting": "Eliminazione…",
  "studio.privacy.deleteAllHint":
    "Elimina registrazioni, trascrizioni, il contenuto del cestino, i numeri di Statistiche, dizionario e frammenti, documenti da ascoltare, chiavi API salvate e impostazioni. I modelli vocali e le voci di lettura scaricati vengono conservati.",
  "studio.privacy.confirmDeleteAll":
    "Eliminare da questo dispositivo tutte le registrazioni, le trascrizioni, il contenuto del cestino, i numeri di Statistiche, il dizionario, i frammenti, i documenti da ascoltare, le chiavi API salvate e le impostazioni? L’operazione non può essere annullata.",
  "studio.privacy.partialFailure":
    "Impossibile eliminare alcuni dati: {problems}",
  "studio.privacy.keptForever":
    "Le registrazioni vengono conservate finché non le elimini.",
  "studio.privacy.savedPreview": "Salvato. Vale nell’app desktop.",
  "studio.privacy.savedDeleted.one":
    "Salvato. Eliminata {count} registrazione più vecchia di {period}.",
  "studio.privacy.savedDeleted.other":
    "Salvato. Eliminate {count} registrazioni più vecchie di {period}.",
  "studio.privacy.savedAuto":
    "Salvato. Le registrazioni più vecchie di {period} vengono eliminate automaticamente.",
  "studio.privacy.sound": "Conserva l’audio",
  "studio.privacy.soundAsText": "Quanto il testo",
  "studio.privacy.soundStays": "L’audio resta quanto il testo.",
  "studio.privacy.soundSaved":
    "Salvato. Le registrazioni più vecchie di {period} conservano solo il testo.",
  "studio.privacy.confirmSound.one":
    "Conservare l’audio per {period}? {count} registrazione più vecchia perde ora l’audio e conserva il testo. L’operazione non può essere annullata.",
  "studio.privacy.confirmSound.other":
    "Conservare l’audio per {period}? {count} registrazioni più vecchie perdono ora l’audio e conservano il testo. L’operazione non può essere annullata.",
  "studio.privacy.confirmSoundUnknown":
    "Conservare l’audio per {period}? Le registrazioni più vecchie perdono ora l’audio e conservano il testo. L’operazione non può essere annullata.",
  "studio.privacy.confirmRetention.one":
    "Conservare le registrazioni per {period}? {count} registrazione più vecchia verrà eliminata ora da questo dispositivo. L’operazione non può essere annullata.",
  "studio.privacy.confirmRetention.other":
    "Conservare le registrazioni per {period}? {count} registrazioni più vecchie verranno eliminate ora da questo dispositivo. L’operazione non può essere annullata.",
  "studio.privacy.confirmRetentionUnknown":
    "Conservare le registrazioni per {period}? Quelle più vecchie verranno eliminate ora da questo dispositivo. L’operazione non può essere annullata.",
  "studio.retention.forever": "Finché non le elimino",
  "studio.retention.days.one": "{count} giorno",
  "studio.retention.days.other": "{count} giorni",

  // Note sync between devices
  "studio.sync.title": "Sincronizzazione tra dispositivi",
  "studio.sync.subtitle":
    "Le tue note su tutti i tuoi dispositivi, con crittografia end-to-end: il server di sincronizzazione le conserva, ma non può leggerle.",
  "studio.sync.server": "Server di sincronizzazione: {server}",
  "studio.sync.audioStays":
    "Le registrazioni restano sul dispositivo che le ha fatte. Si sincronizzano solo le note.",
  "studio.sync.offState": "La sincronizzazione è disattivata.",
  "studio.sync.onState": "La sincronizzazione è attiva.",
  "studio.sync.turnOn": "Attiva la sincronizzazione",
  "studio.sync.turningOn": "Attivazione…",
  "studio.sync.join": "Partecipa con un codice",
  "studio.sync.joinLabel": "Codice di sincronizzazione dell’altro dispositivo",
  "studio.sync.joinSubmit": "Partecipa",
  "studio.sync.joining": "Collegamento…",
  "studio.sync.cancel": "Annulla",
  "studio.sync.warning":
    "Partecipando, condividi ogni nota con chiunque abbia questo codice.",
  "studio.sync.lastSync": "Ultima sincronizzazione: {time}.",
  "studio.sync.neverSynced": "Non ancora sincronizzato.",
  "studio.sync.syncing": "Sincronizzazione…",
  "studio.sync.syncNow": "Sincronizza ora",
  "studio.sync.showCode": "Mostra il codice",
  "studio.sync.hideCode": "Nascondi il codice",
  "studio.sync.codeHint":
    "Sul telefono, scansiona questo codice QR con Sonolect (Settings, Sync, Scan code), non con l’app della fotocamera. Su un altro computer, scegli «Partecipa con un codice» e digita il codice.",
  "studio.sync.codeLabel": "Codice di sincronizzazione",
  "studio.sync.qrLabel": "Codice QR per partecipare a questa sincronizzazione",
  "studio.sync.turnOff": "Disattiva la sincronizzazione",
  "studio.sync.turnOffQuestion":
    "Disattivare la sincronizzazione su questo dispositivo?",
  "studio.sync.keepServer": "Conserva la copia sul server",
  "studio.sync.keepServerHint":
    "Gli altri dispositivi continuano a sincronizzarsi. Questo può partecipare di nuovo con il codice.",
  "studio.sync.deleteServer": "Elimina la copia sul server",
  "studio.sync.deleteServerHint":
    "Gli altri dispositivi vedono «Questa sincronizzazione è stata eliminata» e la disattivano. Ogni dispositivo conserva le sue note.",
  "studio.sync.turningOff": "Disattivazione…",
  "studio.sync.notesKept": "Le tue note restano su questo dispositivo.",
  "studio.sync.error.unauthorized":
    "Il server non accetta questa chiave di sincronizzazione.",
  "studio.sync.error.deleted": "Questa sincronizzazione è stata eliminata.",
  "studio.sync.error.tooLarge":
    "Una nota è troppo grande per essere sincronizzata.",
  "studio.sync.error.server":
    "La sincronizzazione non è disponibile al momento.",
  "studio.sync.error.offline":
    "Offline. Le note si sincronizzeranno quando tornerai online.",
  "studio.sync.notice.quota":
    "Lo spazio per la sincronizzazione è pieno. Elimina qualche nota per sincronizzarne di nuove.",
  "studio.sync.notice.newerSchema":
    "Aggiorna Sonolect per sincronizzare tutte le note.",
  "studio.sync.pairing.invalid":
    "Questo non è un codice di sincronizzazione di Sonolect.",
  "studio.sync.pairing.version": "Aggiorna Sonolect per usare questo codice.",
  "studio.sync.pairing.length": "Controlla il codice: ha 56 caratteri.",
  "studio.sync.pairing.typo": "Un carattere è sbagliato.",
  "studio.sync.preview": "La sincronizzazione funziona nell’app installata.",
  "studio.sync.deleteAllHint":
    "Anche la sincronizzazione viene disattivata su questo dispositivo.",
  "studio.sync.deleteAllServer":
    "La sincronizzazione è attiva. Eliminare anche la copia delle tue note sul server? Con OK viene eliminata: gli altri dispositivi disattivano la sincronizzazione e conservano le loro note. Con Annulla resta a loro disposizione.",

  // Studio models and providers
  "studio.task.stt": "Voce in testo",
  "studio.task.tts": "Testo in voce",
  "studio.task.text": "Modifica del testo",
  "studio.models.tabProviders": "Servizi in rete",
  "studio.models.where": "Chi ascolta le tue dettature",
  "studio.models.onlineEdit": "Modifica in rete, nella pagina Trascrivi",
  "studio.models.provider": "Fornitore",
  "studio.models.providerFor": "Fornitore per {task}",
  "studio.models.model": "Modello",
  "studio.models.modelFor": "Modello per {task}",
  "studio.models.localHint":
    "Il modello vocale installato funziona su questo computer.",
  "studio.models.localTtsHint":
    "La sintesi vocale del tuo sistema operativo funziona offline su questo computer.",
  "studio.models.choose": "Scegli un modello compatibile",
  "studio.models.savedSelection": "{model} · scelta salvata",
  "studio.models.loading": "Caricamento dei modelli…",
  "studio.models.loadCatalog": "Carica il catalogo aggiornato",
  "studio.models.catalogHint.stt":
    "Carica il catalogo aggiornato per vedere i modelli che trasformano la voce in testo. Durante il caricamento non viene inviato né audio né testo.",
  "studio.models.catalogHint.tts":
    "Carica il catalogo aggiornato per vedere i modelli che trasformano il testo in voce. Durante il caricamento non viene inviato né audio né testo.",
  "studio.models.catalogHint.text":
    "Carica il catalogo aggiornato per vedere i modelli che modificano il testo. Durante il caricamento non viene inviato né audio né testo.",
  "studio.models.routerTagline": "Una chiave, tanti modelli vocali",
  "studio.models.zenTagline": "Modelli per modificare i testi con cura",
  "studio.models.keySaved": "Chiave salvata",
  "studio.models.noKey": "Nessuna chiave salvata",
  "studio.models.noSpeech": "Nessun modello vocale dedicato",
  "studio.models.apiKey": "Chiave API",
  "studio.models.replaceKey":
    "Incolla una nuova chiave per sostituire quella salvata",
  "studio.models.pasteKey": "Incolla la tua chiave {provider}",
  "studio.models.saveKey": "Salva la chiave",
  "studio.models.keyNote":
    "Si trova in Gestione credenziali di Windows. Mai nelle preferenze del browser.",
  "studio.models.browse": "Vedi i modelli",
  "studio.models.removeKey": "Rimuovi la chiave salvata",
  "studio.models.previewNotice":
    "Anteprima nel browser. Il riconoscimento locale funziona nell’app desktop di Sonolect. Per ora le chiavi API dei modelli online si possono salvare solo nell’app per Windows.",
  "studio.models.localTitle": "Preferisci tenere tutto sul computer?",
  "studio.models.localBody":
    "Il modello vocale funziona sul tuo computer. Nessuna chiave API. Nessun account. Nessun audio caricato online.",
  "studio.models.manageLocal": "Gestisci il modello locale",
  "studio.models.controlTitle": "Decidi sempre tu",
  "studio.models.controlBody":
    "Aggiungere una chiave non cambia la modalità di elaborazione. Audio e testo vanno online solo quando scegli l’elaborazione nel cloud.",
  "studio.models.workflowBody": "Ogni compito può usare un modello diverso.",
  "studio.models.privateDefault": "Privato fin dall’inizio",
  "studio.models.filtered":
    "I modelli sono filtrati in base alle funzioni pubblicate dal fornitore.",
  "studio.models.zenNotice":
    "OpenCode Zen è disponibile per modificare i testi. Al momento la sua API pubblica non indica modelli vocali dedicati.",
  "studio.speechModel.hint":
    "Trasforma in testo ciò che dici. Se lo fa su questo computer, nulla esce da qui. Un servizio vocale richiede una chiave tua.",
  "studio.speechModel.another": "Un altro modello…",
  "studio.speechModel.name": "Nome del modello",
  "studio.speechModel.address.hint":
    "Qualsiasi server che accetti le registrazioni come fa OpenAI. Speaches di solito si trova su http://127.0.0.1:8000. Con «Solo locale» è consentito soltanto questo computer.",
  "studio.speechModel.serverKey": "Chiave API, se il server ne richiede una",
  "studio.speechModel.looking": "Ricerca del tuo server…",
  "studio.speechModel.running": "In funzione su {address}.",
  "studio.speechModel.namesNoModels":
    "In funzione su {address}. Non elenca i suoi modelli: digita il nome di uno.",
  "studio.speechModel.staysHere":
    "Questo server funziona su questo computer: ciò che dici non esce da qui.",
  "studio.speechModel.sent":
    "Le registrazioni vengono inviate a {provider}, insieme alle parole del tuo dizionario, perché i nomi siano scritti bene.",
  "studio.speechModel.sentToServer":
    "Le registrazioni vengono inviate a questo server, insieme alle parole del tuo dizionario, perché i nomi siano scritti bene.",
  "studio.speechModel.noTraining":
    "A Deepgram viene chiesto di non usarle per addestrare i suoi modelli.",
  "studio.speechModel.blocked":
    "«Solo locale» è attivo, quindi non viene inviato nulla e questo servizio non viene usato. Il lavoro lo fa il modello locale.",
  "studio.speechModel.unencrypted":
    "La connessione a questo server non è crittografata: altre persone nella tua rete potrebbero ascoltare le registrazioni e leggere la chiave, se ne ha una.",
  "studio.speechModel.takesOver":
    "Se non risponde, subentra il modello locale e Sonolect te lo dice.",
  "studio.speechModel.cannotTakeOver":
    "Se non risponde, il modello locale non può subentrare, perché non riconosce: {languages}.",
  "studio.speechModel.nobodyTakesOver":
    "Non c’è ancora un modello locale. Se ne hai uno, la dettatura continua anche quando questo servizio non risponde.",
  "studio.speechModel.test": "Prova",
  "studio.speechModel.test.hint":
    "Invia un secondo di una voce artificiale fornita con Sonolect.",
  "studio.speechModel.testing": "In attesa della risposta…",
  "studio.speechModel.works": "Funziona. La risposta ha richiesto {time}.",
  "studio.speechModel.services": "Solo per «Voce in testo»",
  "studio.speechModel.services.hint":
    "Salva qui una chiave, poi scegli il servizio in «Voce in testo».",
  "provider.name.local": "Su questo computer",
  "provider.name.localTts": "Voce locale del sistema",
  "provider.name.server": "Il tuo server",
  "provider.previewOnly":
    "Questa finestra è un’anteprima nel browser. Il riconoscimento locale funziona nell’app desktop di Sonolect. Per ora le chiavi API salvate funzionano solo nell’app per Windows.",
  "provider.cloudRequired":
    "Scegli l’elaborazione nel cloud prima di inviare audio o testo online.",
  "provider.cloudCancelled": "L’elaborazione nel cloud è stata annullata.",
  "provider.selectStt": "Scegli un modello vocale in «Modelli e voci».",
  "provider.selectTts":
    "Seleziona prima un modello di sintesi vocale di OpenRouter.",
  "provider.selectText":
    "Seleziona un modello per modificare i testi in «Modelli e voci».",
  "provider.modelsLoaded.one":
    "{count} modello compatibile caricato da {provider}.",
  "provider.modelsLoaded.other":
    "{count} modelli compatibili caricati da {provider}.",
  "provider.taskModelsLoaded.one":
    "{count} modello per «{task}» caricato da {provider}.",
  "provider.taskModelsLoaded.other":
    "{count} modelli per «{task}» caricati da {provider}.",
  "provider.keySaved":
    "La chiave {provider} è salvata in Gestione credenziali di Windows. Non è stato addebitato nulla e non è stata inviata nessuna richiesta di prova.",
  "provider.keyRemoved": "Chiave salvata rimossa.",

  // Capture and transcription status
  "voice.localOnly": "Solo locale: l’elaborazione nel cloud è disattivata.",
  "voice.localWhisper": "Trascritto su questo dispositivo.",
  "voice.onlineModel": "Trascritto con il modello online che hai scelto.",
  "voice.sentForTranscription":
    "Registrazione inviata a Sonolect per la trascrizione.",
  "voice.cloudPolish": "Trascrizione nel cloud e rifinitura con Gemini.",
  "voice.jobFailed":
    "L’elaborazione dell’audio sul server non è riuscita ({status})",
  "voice.transcribeFailed":
    "La trascrizione nel cloud non è riuscita ({status})",
  "voice.polishFailed": "La rifinitura nel cloud non è riuscita ({status})",
  "voice.uploadFailed":
    "L’invio dell’audio al server non è riuscito ({status})",
  "audio.invalidFormat": "Formato audio non valido.",
  "audio.tooLong": "Le registrazioni possono durare al massimo tre minuti.",
  "audio.invalidSamples": "L’audio contiene campioni non validi.",
  "voice.localUnavailableApp":
    "La trascrizione locale non è disponibile. Controlla il modello installato nelle impostazioni. Non è stato caricato alcun audio.",
  "voice.localUnavailablePreview":
    "L’anteprima nel browser non può trascrivere la voce. Usa l’app desktop di Sonolect. Questa registrazione non è stata salvata né inviata.",
  "voice.previewCannotTranscribe":
    "L’anteprima nel browser non può trascrivere la voce. Usa l’app desktop di Sonolect per registrare e trascrivere. Non è stato registrato né inviato nulla.",
  "voice.notConfigured":
    "La trascrizione online non è configurata. La registrazione è rimasta su questo dispositivo.",
  "voice.unreachable":
    "Non è stato possibile raggiungere Sonolect, quindi la registrazione è rimasta su questo dispositivo.",
  "voice.unreachableBecause":
    "Non è stato possibile raggiungere Sonolect, quindi la registrazione è rimasta su questo dispositivo ({reason}).",
  "studio.keys.shift": "Maiusc",
  "studio.keys.esc": "Esc",
  // Dictation bubble (the floating pill, in its own window)
  "bubble.start": "Inizia a dettare ({hotkey})",
  "bubble.idleTitle":
    "Fai clic o premi {hotkey} per dettare. Fai clic con il pulsante destro per il menu.",
  "bubble.dictate": "Detta",
  "bubble.cancel": "Annulla la dettatura",
  "bubble.dismiss": "Chiudi",
  "bubble.cancelTitle": "Annulla ({key})",
  "bubble.stop": "Ferma e incolla",
  "bubble.phase.idle": "Pronto",
  "bubble.phase.listening": "In ascolto",
  "bubble.phase.transcribing": "Trascrizione",
  "bubble.phase.inserted": "Incollato",
  "bubble.phase.copied": "Copiato",
  "bubble.phase.error": "Dettatura non riuscita",
  "bubble.queued": "Continua pure: la prossima dettatura segue questa.",
  "bubble.ask": "Fai la tua domanda.",
  "bubble.secret": "Campo password: non viene salvato nulla.",
  "bubble.secret.done": "Non è stato conservato nulla.",
  "bubble.secret.partly": "Manca una parte. Non è stato salvato nulla.",
  "bubble.secret.translated":
    "Campo password: il testo era tradotto e non è stato incollato. Dillo di nuovo in quel campo.",
  "bubble.askedNext": "La tua domanda segue subito questa dettatura.",
  "bubble.copiedDetail": "Copiato. Premi {key} per incollare.",
  "bubble.pasteFailed":
    "Non è stato possibile incollare. Le tue parole sono salvate in Sonolect.",
  "bubble.error.generic": "Qualcosa è andato storto.",
  "bubble.error.micUnavailable": "Nessun microfono trovato.",
  "bubble.error.micPermissionDenied": "L’accesso al microfono è stato negato.",
  "bubble.error.mediaRecorderUnsupported": "Qui non è possibile registrare.",
  "bubble.error.recordingError":
    "La registrazione si è fermata all’improvviso.",
  "bubble.error.sendFailed": "La trascrizione non è riuscita.",
  "studio.privacy.problemRecordings": "Registrazioni: {reason}",
  "studio.privacy.problemSettings": "Impostazioni: {reason}",
  "studio.privacy.problemSync": "Sincronizzazione: {reason}",
  "studio.privacy.problemKey": "Chiave API ({provider}): {reason}",
  "notice.noModel":
    "Non c’è ancora un modello vocale. Scaricane uno, poi detta.",
  "notice.noOnlineModel":
    "Non è stato scelto nessun modello vocale online. Scegline uno, oppure detta su questo computer.",
  "notice.otherLanguage":
    "Il modello vocale in uso non riconosce la lingua scelta. Scegli un altro modello o un’altra lingua.",
  "notice.micBlocked":
    "Sonolect non può usare il microfono. Consentilo nelle impostazioni sulla privacy del sistema.",
  "notice.micMissing":
    "Non è stato trovato nessun microfono. Collegane uno o scegline un altro.",
  "notice.micBusy":
    "Il microfono non si apre. Forse lo sta usando un’altra app.",
  "notice.micAsks":
    "Consenti il microfono nella finestra di Sonolect, poi parla.",
  "notice.micOther":
    "Il microfono che usi di solito non è collegato. Registrazione con «{name}».",
  "notice.muted": "Il microfono non dà alcun suono. È disattivato?",
  "notice.silent":
    "Non si sente nessuna voce. Avvicinati o controlla il microfono.",
  "notice.unplugged":
    "Il microfono si è fermato. Ciò che hai detto prima è conservato.",
  "notice.slept":
    "Il computer è andato in sospensione, quindi la dettatura è finita lì.",
  "notice.sleptRecording":
    "Il computer è andato in sospensione, quindi la registrazione è finita lì.",
  "notice.endsSoon": "Questa dettatura finisce tra un minuto.",
  "notice.stoppedSilence": "Fermata: nessuno parlava da un po’.",
  "notice.stoppedLength":
    "Fermata: la dettatura ha raggiunto il tempo massimo.",
  "notice.partMissing":
    "Una parte non è stata trascritta. La registrazione è nella libreria: riprova da lì.",
  "notice.tookOver":
    "Il servizio vocale non ha risposto. È subentrato il modello locale.",
  "notice.keyRefused":
    "Il servizio vocale ha rifiutato la tua chiave. La registrazione è nella libreria.",
  "notice.questionFirst": "Prima viene la tua domanda. Detta di nuovo dopo.",
  "notice.action.checkKey": "Controlla la chiave",
  "notice.action.getModel": "Scarica un modello",
  "notice.action.chooseOnlineModel": "Scegli un modello",
  "notice.action.openMicSettings": "Apri le impostazioni di sistema",
  "notice.action.chooseMicrophone": "Scegli un microfono",
  "notice.action.goOn": "Continua",
  "notice.action.openLibrary": "Apri la libreria",
  "studio.nav.calls": "Chiamate",
  "studio.call.title": "Registra una chiamata",
  "studio.call.subtitle":
    "Quello che dici tu e quello che dicono gli altri, in un’unica nota, con chi ha detto che cosa.",
  "studio.call.you": "Tu",
  "studio.call.others": "Gli altri",
  "studio.call.start": "Avvia la registrazione",
  "studio.call.starting": "Mi preparo…",
  "studio.call.howTo":
    "Entra nella chiamata con qualsiasi app, poi avvia qui. La chiamata deve passare da questo computer, con cuffie o altoparlanti. Con le cuffie i due lati si separano meglio.",
  "studio.call.fromMicrophone": "Il tuo microfono",
  "studio.call.fromComputer": "L’audio di questo computer",
  "studio.call.limit": "La registrazione finisce da sola dopo {time}.",
  "studio.call.stays":
    "La chiamata viene registrata e trascritta su questo computer.",
  "studio.call.goesOnline":
    "Entrambi i lati vengono inviati a {name} per la trascrizione.",
  "studio.call.settings": "Impostazioni delle chiamate",
  "studio.call.preview":
    "Le chiamate si registrano nell’app Sonolect, non in questa anteprima.",
  "studio.call.onMac":
    "Su un Mac, per l’audio del computer servono ffmpeg e il driver gratuito BlackHole. Senza, viene registrato solo il tuo lato.",
  "studio.call.onLinux":
    "Su Linux, per l’audio del computer servono i programmi pactl e parec, per PulseAudio o PipeWire. Senza, viene registrato solo il tuo lato.",
  "studio.call.noComputerSound":
    "In questo momento non è possibile registrare l’audio di questo computer. Viene registrato solo il tuo lato.",
  "studio.call.agreeTitle": "Gli altri lo sanno?",
  "studio.call.agreeBody":
    "In molti luoghi tutti devono essere d’accordo prima che una chiamata venga registrata. Avvisa prima gli altri. Sonolect lo dice solo questa volta.",
  "studio.call.agreeStart": "Lo sanno, avvia",
  "studio.call.ready": "Pronto",
  "studio.call.recording": "Registrazione in corso",
  "studio.call.stop": "Ferma la registrazione",
  "studio.call.discard": "Scarta",
  "studio.call.discardAsk":
    "Scartare questa chiamata? L’audio, il testo e le note vengono eliminati per sempre.",
  "studio.call.discardNot": "Conservala",
  "studio.call.level": "Volume: {name}",
  "studio.call.muteHint":
    "Se disattivi il microfono nella chiamata, questa registrazione continua a sentirti.",
  "studio.call.asideHint":
    "Quello che detti in un’altra app o chiedi all’assistente nel frattempo non viene registrato nella chiamata.",
  "studio.call.aside":
    "Stai parlando con Sonolect. Finché non hai finito, la chiamata non ti registra.",
  "studio.call.textTitle": "Che cosa si dice",
  "studio.call.textAfter": "Che cosa si è detto",
  "studio.call.textEmpty":
    "Il testo appare qui qualche secondo dopo che qualcuno ha parlato.",
  "studio.call.newest": "Vai al più recente",
  "studio.call.notes": "Le mie note",
  "studio.call.notesHint": "Salvate con la chiamata mentre scrivi.",
  "studio.call.notesPlaceholder": "Decisioni, nomi, prossimi passi…",
  "studio.call.quiet": "Nessuno parla da un minuto. La chiamata è finita?",
  "studio.call.goesOn": "Continua a registrare",
  "studio.call.endsSoon.one":
    "La registrazione finisce tra un minuto, al limite che hai scelto.",
  "studio.call.endsSoon.other":
    "La registrazione finisce tra {count} minuti, al limite che hai scelto.",
  "studio.call.tryAgain": "Riprova",
  "studio.call.mic.blocked":
    "Sonolect non può usare il microfono. Consentilo nelle impostazioni di sistema, poi riprova.",
  "studio.call.mic.missing":
    "Nessun microfono è collegato. Collegane uno: verrà usato subito.",
  "studio.call.mic.busy":
    "Un’altra app tiene occupato il microfono. Sonolect continua a provare.",
  "studio.call.mic.gone":
    "Il microfono è stato scollegato. Sonolect ne cerca un altro.",
  "studio.call.mic.muted":
    "Il microfono è spento. Controlla l’interruttore delle cuffie o le impostazioni di sistema.",
  "studio.call.mic.failed":
    "Dal microfono non arriva nulla. Sonolect continua a provare.",
  "studio.call.mic.othersGoOn": "Gli altri vengono registrati.",
  "studio.call.mic.never":
    "Dal tuo microfono non è ancora arrivato nulla. È disattivato?",
  "studio.call.mic.stopped":
    "Dal tuo microfono non arriva nulla da un po’. Se hai parlato, controlla che non sia disattivato.",
  "studio.call.computer.never":
    "Su questo computer non si è ancora sentito alcun suono. Controlla che la chiamata passi da qui e non da un telefono.",
  "studio.call.computer.stopped":
    "Da un po’ non si sentono gli altri. Se parlano, controlla da dove passa la chiamata.",
  "studio.call.computer.problem":
    "In questo momento gli altri non vengono registrati. {reason}",
  "studio.call.finishing": "Trascrizione delle ultime parole…",
  "studio.call.doNotWait": "Non aspettare",
  "studio.call.doNotWaitHint":
    "La chiamata viene conservata in ogni caso. La libreria può trascrivere il resto più tardi.",
  "studio.call.saved": "La chiamata è salvata",
  "studio.call.full": "La registrazione ha raggiunto il limite che hai scelto.",
  "studio.call.nobody":
    "In questa chiamata non si è sentito nessuno. L’audio è nella libreria.",
  "studio.call.notWritten":
    "Il testo di questa chiamata non c’è ancora. L’audio è salvato: apri la libreria e scegli «{action}».",
  "studio.call.again": "Nuova chiamata",
  "studio.call.openLibrary": "Apri la libreria",
  "studio.call.voicesOffer":
    "Sonolect può distinguere le voci degli altri. Serve una volta sola un modello di {size}, e tutto avviene su questo computer.",
  "studio.call.voicesGet": "Scaricalo",
  "studio.call.voicesDownloading": "Download del modello… {percent}%",
  "studio.call.voicesListening":
    "Distinzione delle voci degli altri… {percent}%",
  "studio.call.voicesFound.one":
    "Dal lato degli altri si è sentita una sola voce.",
  "studio.call.voicesFound.other":
    "Dal lato degli altri si sono sentite {count} voci.",
  "studio.call.voicesNone":
    "Dal lato degli altri non è stato possibile distinguere nessuna voce.",
  "studio.call.summaryNotes": "Includi le mie note",
  "studio.call.summaryNotes.effect": "Il modello di testo legge anche quelle.",
  "studio.call.summaryNotes.away":
    "Il modello di testo scelto non è su questo computer. Le tue note gli vengono allora inviate con la trascrizione.",
  "studio.call.voicesInEditor":
    "Le voci degli altri hanno un nome nella nota aperta nell’editor. Salvala lì per conservarli.",
  "studio.call.event": "Dal tuo calendario: {title}, dalle {from} alle {to}",
  "studio.call.event.label": "Dal tuo calendario",
  "studio.call.event.choice": "{title}, dalle {from} alle {to}",
  "studio.call.event.none": "Nessun evento",
  "studio.call.event.unused":
    "Nel tuo calendario a quest’ora: {title}, dalle {from} alle {to}",
  "studio.call.event.use": "Usalo",
  "studio.call.event.remove": "Non usarlo",
  "studio.call.names": "Chi è chi?",
  "studio.call.names.invited":
    "Vengono suggerite le persone dell’evento nel tuo calendario. Solo tu sai di chi è ogni voce.",
  "studio.call.recent": "Le tue ultime chiamate",
  "studio.call.untitled": "Chiamata",
  "studio.callSettings.title": "Chiamate",
  "studio.callSettings.longest": "Termina una chiamata dopo",
  "studio.callSettings.longest.effect":
    "Una registrazione dimenticata finisce così da sola. La chiamata viene conservata.",
  "studio.callSettings.reminder":
    "Chiedi se registrare quando inizia una chiamata",
  "studio.callSettings.reminder.effect":
    "Quando un’altra app usa il microfono per qualche secondo, la bolla te lo chiede. Nulla viene registrato prima del tuo sì.",
  "studio.words.calls":
    "riunione, conferenza, videochiamata, telefonata, Teams, Zoom, Meet, entrambi i lati, partecipanti",
  "studio.calendar.title": "Il tuo calendario",
  "studio.calendar.hint":
    "Quando inizia una chiamata, Sonolect cerca il suo evento nel tuo calendario. La chiamata ne riceve il titolo, e le persone invitate vengono suggerite come nomi per le voci. Nel calendario non cambia nulla.",
  "studio.calendar.kind": "Calendari",
  "studio.calendar.choose": "Scegli un file di calendario",
  "studio.calendar.file.used":
    "Viene letto quando inizia una chiamata. Un calendario esportato resta com’era allora.",
  "studio.calendar.file.gone": "Questo file non c’è più. Sceglilo di nuovo.",
  "studio.calendar.address": "Oppure l’indirizzo privato del tuo calendario",
  "studio.calendar.address.placeholder": "https://…",
  "studio.calendar.address.use": "Usa questo indirizzo",
  "studio.calendar.address.asking": "Lettura…",
  "studio.calendar.address.used":
    "Viene letto online quando inizia una chiamata.",
  "studio.calendar.address.waits":
    "«Solo locale» è attivo, quindi questo indirizzo non viene letto. Un file di calendario lo sarebbe.",
  "studio.calendar.address.secret":
    "Chi ha questo indirizzo può leggere il tuo calendario. Viene conservato nell’archivio delle chiavi del sistema.",
  "studio.calendar.remove": "Non usarlo più",
  "studio.calendar.where": "Dove trovare l’indirizzo",
  "studio.calendar.where.google":
    "Google Calendar: nelle impostazioni scegli il tuo calendario, poi «Integra calendario» e «Indirizzo segreto in formato iCal».",
  "studio.calendar.where.outlook":
    "Outlook sul web: nelle impostazioni scegli «Calendario», «Calendari condivisi» e «Pubblica un calendario», poi copia il collegamento ICS. Alcune aziende non lo permettono.",
  "studio.calendar.where.apple":
    "Apple, su iCloud.com: apri le informazioni sul tuo calendario, attiva «Calendario pubblico» e copia l’indirizzo.",
  "studio.words.calendar":
    "ics, iCal, Google Calendar, Outlook, Apple, iCloud, appuntamenti, eventi, titolo, nomi, invitati, agenda",
  "studio.tray.recordCall": "Registra una chiamata",
  "studio.tray.stopCall": "Ferma la registrazione della chiamata",
  "studio.tray.inCall": "Sonolect: registrazione di una chiamata",
  "studio.shortcuts.recordCall.what":
    "Avvia la registrazione di una chiamata e la ferma.",
  "studio.shortcuts.nextLanguage": "Prossima lingua di dettatura",
  "studio.shortcuts.notesWindow.what":
    "Apre le tue note in una finestra piccola, o la richiude.",
  "studio.shortcuts.nextLanguage.what":
    "Scorre le tue lingue e mostra quella nuova. Vale dalla prossima dettatura.",
  "bubble.phase.language": "Lingua di dettatura",
  "bubble.language.now": "Lingua di dettatura: {language}",
  "bubble.language.next": "Dalla prossima dettatura: {language}",
  "bubble.language.none": "Scegli prima le tue lingue nelle impostazioni.",
  "bubble.phase.call": "Chiamata",
  "bubble.phase.callEnding": "Trascrizione della chiamata",
  "bubble.phase.callNoticed": "Registrare questa chiamata?",
  "bubble.phase.message": "Sonolect",
  "bubble.message.staysInTray":
    "Sonolect resta attivo vicino all’orologio. Per uscire, fai clic destro sulla sua icona.",
  "bubble.message.shortcutTaken":
    "Un’altra app usa {keys}, quindi la scorciatoia non funziona in Sonolect.",
  "bubble.message.changeShortcut": "Cambia scorciatoia",
  "bubble.message.pageLoaded":
    "Sonolect non rispondeva più e si è riavviato. Ora funziona di nuovo.",
  "bubble.message.pageLoadedRecording":
    "Sonolect non rispondeva più e si è riavviato. La tua registrazione è nella libreria.",
  "bubble.message.pageLoadedCall":
    "Sonolect si è riavviato e non registra più la tua chiamata. Quello che è stato detto prima è nella libreria.",
  "bubble.message.pageLoadedFiles":
    "Sonolect si è riavviato prima di trascrivere tutti i tuoi file. Aggiungi di nuovo quelli non completati.",
  "bubble.message.quietVoice":
    "Non si è capito nulla: la voce era molto bassa. La modalità «Voce bassa» sente anche un sussurro.",
  "bubble.message.useQuietVoice": "Attivala",
  "bubble.callNoticed": "{app} usa il microfono.",
  "bubble.callRecord": "Registrala",
  "bubble.callSideSilent": "{name}: non si sente nulla",
  "studio.library.filterCalls": "Chiamate",
  "studio.library.kindCall": "Chiamata",
  "studio.library.addNotes": "Aggiungi note",
  "studio.library.editNotes": "Modifica le note",
  "studio.library.saveNotes": "Salva le note",
  "native.callFull": "La chiamata ha raggiunto la durata massima.",
  "native.callOneAtATime": "Una chiamata è già in registrazione.",
  "studio.capture.title": "Inizio e fine di una dettatura",
  "studio.capture.never": "Mai",
  "studio.capture.seconds": "{count} secondi",
  "studio.capture.oneMinute": "1 minuto",
  "studio.capture.minutes": "{count} minuti",
  "studio.capture.ready": "Tieni pronto il microfono dopo una dettatura",
  "studio.capture.ready.off": "No, chiudilo subito",
  "studio.capture.ready.effect":
    "Così la prossima dettatura parte subito, senza perdere la prima parola. Il sistema mostra il microfono come in uso. Finché non detti, resta in memoria solo l’ultimo quarto di secondo e non viene salvato nulla.",
  "studio.capture.tail": "Aspetta l’ultima sillaba",
  "studio.capture.tail.off": "No, ferma subito",
  "studio.capture.tail.upTo": "Fino a {seconds} secondi",
  "studio.capture.tail.effect":
    "Per quando lasci il tasto mentre stai ancora parlando. Se sei già in silenzio, non si aspetta nulla.",
  "studio.capture.silence": "Ferma quando nessuno parla da",
  "studio.capture.silence.effect":
    "Per una dettatura dimenticata. Ciò che hai detto viene comunque incollato.",
  "studio.capture.longest": "Durata massima di una dettatura",
  "studio.capture.longest.effect":
    "Ricevi un avviso un minuto prima. Le registrazioni fatte nello studio non hanno questo limite.",
  "studio.capture.quiet": "Sussurro o parlo molto piano",
  "studio.capture.quiet.effect":
    "Le parole dette piano vengono amplificate e non più scambiate per rumore. In un luogo rumoroso, lascialo disattivato.",
  "studio.voiceStart.title": "Avviare con la voce",
  "studio.voiceStart.on": "Avvia quando dico alcune parole",
  "studio.voiceStart.on.effect":
    "Senza tasto. Sonolect tiene aperto il microfono e il tuo modello vocale guarda le prime parole dopo ogni silenzio. Quello che sente non viene conservato e non lascia mai questo computer. Windows mostra sempre il suo segno del microfono.",
  "studio.voiceStart.words": "Le parole",
  "studio.voiceStart.words.effect":
    "Almeno sei lettere, e niente che dici comunque. «Hey» e un nome funzionano bene.",
  "studio.voiceStart.opens": "Che cosa avviano",
  "studio.voiceStart.opens.effect":
    "Una dettatura va dove si trova il cursore, come con la scorciatoia.",
  "studio.voiceStart.opens.dictation": "Una dettatura",
  "studio.voiceStart.opens.question": "Una domanda all’assistente",
  "studio.voiceStart.opens.question.effect":
    "Con una domanda, Sonolect legge anche ciò che è selezionato nell’app in primo piano, come con la scorciatoia.",
  "studio.voiceStart.pause": "Termina dopo una pausa di",
  "studio.voiceStart.pause.effect":
    "Anche la scorciatoia la termina, ed Esc la elimina.",
  "studio.voiceStart.state.opens": "Apertura del microfono…",
  "studio.voiceStart.state.listening": "In attesa di «{words}».",
  "studio.voiceStart.state.inCall": "Non mentre si registra una chiamata.",
  "studio.voiceStart.state.noModel":
    "Serve un modello vocale su questo computer.",
  "studio.voiceStart.state.bluetooth":
    "Non con un microfono Bluetooth: tutto ciò che ascolti suonerebbe come una telefonata. Scegli un altro microfono.",
  "studio.voiceStart.state.noMicrophone":
    "Nessun microfono dà un suono. Sonolect riprova da solo, almeno una volta al minuto.",
  "studio.voiceStart.slow":
    "Questo computer impiega più di due secondi per le parole. Un modello vocale più piccolo è più veloce.",
  "studio.voiceStart.problem":
    "Il modello vocale non ha potuto esaminare ciò che è stato detto: {problem}",
  "studio.voiceStart.try": "Prova le parole",
  "studio.voiceStart.try.stop": "Termina la prova",
  "studio.voiceStart.try.say":
    "Di’ ora «{words}». Durante la prova non si avvia niente.",
  "studio.voiceStart.heard.starts": "Sentito: «{text}» Questo avvia.",
  "studio.voiceStart.heard.nothing":
    "Sentito: «{text}» Questo non avvia niente.",
  "studio.voiceStart.accept": "Accetta anche questo",
  "studio.voiceStart.learned": "Accettato anche:",
  "studio.voiceStart.learned.remove": "Rimuovi «{text}»",
  "studio.capture.languages": "Le lingue che parlo",
  "studio.capture.languages.effect":
    "Quando la lingua è su «Rileva automaticamente», Sonolect sceglie solo tra queste. Anche il menu dell’icona vicino all’orologio mostra solo queste.",
  "studio.capture.languages.noHints":
    "Il modello vocale in uso capisce la lingua da solo. Questo elenco decide che cosa mostra il menu dell’icona vicino all’orologio e quali modelli vocali fanno per te. Quando la lingua è su «Rileva automaticamente», la dettatura non parte con un modello che non ne riconosce nessuna.",
  "studio.capture.languages.any":
    "Nessuna scelta: viene riconosciuta qualsiasi lingua.",
  "studio.capture.languages.single":
    "Con una sola lingua la dettatura è più veloce: non c’è nulla da capire prima.",
  "studio.capture.languages.several":
    "Puoi passare dall’una all’altra mentre detti: Sonolect se ne accorge dopo una breve pausa.",
  "studio.capture.languages.fixed":
    "La lingua di dettatura è impostata su {language}: tutto quello che dici viene scritto in questa lingua.",
  "studio.capture.languages.fixed.change":
    "Per passare dall’una all’altra mentre detti, lascia che Sonolect rilevi la lingua.",
  "studio.capture.languages.detect": "Rileva la lingua",
  "studio.capture.languages.full": "{count} lingue al massimo.",
  "studio.capture.keep": "Che cosa resta di una dettatura",
  "studio.capture.memory": "Memoria",
  "studio.capture.keep.effect":
    "Per le dettature in altre app. Le registrazioni fatte nello studio vengono sempre conservate.",
  "studio.capture.keep.all": "Testo e audio",
  "studio.capture.keep.all.effect":
    "Puoi riascoltare e trascrivere di nuovo nella libreria.",
  "studio.capture.keep.text": "Solo testo",
  "studio.capture.keep.text.effect":
    "L’audio viene eliminato dopo la trascrizione. Se qualcosa va storto resta per un giorno, così puoi riprovare.",
  "studio.capture.keep.nothing": "Nulla",
  "studio.capture.keep.nothing.effect":
    "Il testo viene incollato e non lascia traccia in Sonolect, nemmeno nei numeri di Statistiche. Se qualcosa va storto, l’audio resta per un’ora, così puoi riprovare.",
  "studio.capture.free": "Libera la memoria del modello vocale dopo",
  "studio.capture.free.effect":
    "Tempo senza dettature. La successiva carica di nuovo il modello mentre parli, quindi il testo arriva un po’ più tardi.",
  "studio.capture.free.now": "Libera ora",
  "studio.capture.free.done":
    "La memoria è libera. La prossima dettatura carica di nuovo il modello.",
  "studio.mic.order": "Se questo microfono non è collegato",
  "studio.mic.order.effect":
    "A registrare è il primo microfono collegato di questo elenco.",
  "studio.mic.away": "Non collegato",
  "studio.mic.moveUp": "Sposta {name} in su",
  "studio.mic.moveDown": "Sposta {name} in giù",
  "studio.mic.forget": "Rimuovi {name} dall’elenco",
  "studio.mic.add": "Aggiungi un microfono",
  "studio.mic.add.choose": "Scegli…",
  "studio.mic.virtual": "Dispositivi virtuali",
  "studio.mic.bluetoothHint":
    "Con le cuffie Bluetooth, la registrazione peggiora la qualità di ciò che ascolti. Con il microfono del computer non succede.",
  "native.modelInUse":
    "Il modello vocale è in uso. Riprova dopo questa registrazione.",
  "native.micSettingsNotOpened":
    "Non è stato possibile aprire le impostazioni del microfono del sistema.",
  "native.downloadRunning": "È già in corso il download di un modello.",
  "native.cannotLoadModel": "Impossibile caricare il modello vocale: {reason}",
  "native.cannotSaveRecording":
    "Impossibile salvare la registrazione: {reason}",
  "native.chooseFormat": "Scegli l’uscita MP3, WAV o PCM.",
  "native.localTtsLinux":
    "La sintesi vocale locale su Linux richiede espeak-ng.",
  "native.localTtsRate": "Scegli una velocità di lettura tra 0,5× e 2×.",
  "native.localTtsEmpty":
    "La sintesi vocale locale ha prodotto un audio vuoto.",
  "native.localTtsVoicesRead":
    "Non è stato possibile leggere le voci installate nel sistema.",
  "native.localTtsUnavailable":
    "La sintesi vocale locale non è disponibile su questa piattaforma.",
  "native.chooseModel": "Scegli un modello valido del catalogo.",
  "native.keyDeleteFailed":
    "Non è stato possibile eliminare la chiave salvata.",
  "native.deleteFailed": "Impossibile eliminare {name}: {reason}",
  "native.providerInit":
    "Non è stato possibile preparare la connessione al fornitore.",
  "native.modelsLoadFailed":
    "Non è stato possibile caricare i modelli. Controlla la connessione a Internet.",
  "native.credentialRead":
    "Non è stato possibile leggere l’archivio credenziali del sistema.",
  "native.credentialSave":
    "Non è stato possibile salvare la chiave nell’archivio credenziali del sistema.",
  "native.credentialUnavailable":
    "L’archivio credenziali del sistema non è disponibile.",
  "native.invalidKey":
    "Inserisci una chiave API valida, senza spazi né interruzioni di riga.",
  "native.ttsLength": "Inserisci da 1 a 12.000 caratteri per generare la voce.",
  "native.ttsLengthVoice":
    "Inserisci da 1 a 12.000 caratteri e una voce valida.",
  "native.installModel":
    "Installa prima il modello vocale locale nelle impostazioni.",
  "native.invalidPcm":
    "Audio PCM mono a 16 bit o frequenza di campionamento non validi.",
  "native.invalidWav": "Audio WAV non valido: {reason}",
  "native.invalidCatalog": "Il JSON del catalogo dei modelli non è valido.",
  "native.invalidModelPath": "Percorso del modello non valido",
  "native.invalidRecordingId": "ID della registrazione non valido.",
  "native.invalidRecordingSize": "Dimensione della registrazione non valida.",
  "native.invalidTextResponse": "Risposta di testo non valida.",
  "native.invalidTranscription": "Risposta di trascrizione non valida.",
  "native.localPcm":
    "Il riconoscimento locale richiede audio PCM mono a 16 kHz.",
  "native.checksum":
    "Il checksum del modello non corrisponde. Scaricalo di nuovo.",
  "native.diskNeeds":
    "Per questo download mancano {size} MB di spazio libero sul disco.",
  "native.downloadStopped": "Il download è stato interrotto.",
  "native.recordingFirst": "Termina prima la registrazione.",
  "native.modelNotDeleted": "Non è stato possibile eliminare il modello.",
  "native.notWhisper":
    "Questo file non è un modello Whisper o Parakeet per whisper.cpp (.bin).",
  "native.modelIncomplete": "Questo file è danneggiato o incompleto.",
  "native.modelDamaged":
    "Questo modello vocale è danneggiato. Eliminalo e scaricalo di nuovo.",
  "native.otherLanguage":
    "Questo modello vocale non riconosce la lingua scelta. Scegli un altro modello nelle impostazioni.",
  "native.discoveryInterrupted": "La ricerca dei modelli è stata interrotta.",
  "native.downloadFailed": "Il download del modello non è riuscito: {reason}",
  "native.modelTooLarge": "Il modello ha superato la dimensione prevista.",
  "native.noAudio": "Non è stato registrato alcun audio.",
  "native.transcriptionInterrupted":
    "La trascrizione online è stata interrotta.",
  "native.zenNoSpeech":
    "OpenCode Zen non indica un’API vocale dedicata. Usa OpenRouter per la voce online, o Whisper locale per la trascrizione.",
  "native.processingInterrupted":
    "L’elaborazione è stata interrotta. Riprova con questa registrazione.",
  "native.tooLong": "La registrazione supera il limite di tre minuti.",
  "native.speechServerAddress":
    "Inserisci prima l’indirizzo del tuo server vocale in «Modelli e voci».",
  "native.speechServerElsewhere":
    "«Solo locale» è attivo. Questo server vocale funziona su un altro computer, quindi non è stato inviato nulla.",
  "native.speechModelMissing":
    "Scegli prima un modello vocale in «Modelli e voci».",
  "native.saveKeyFirst":
    "Salva prima la chiave API di questo fornitore in «Modelli e voci».",
  "native.speechInterrupted": "La generazione della voce è stata interrotta.",
  "native.noEditableText":
    "Il modello non ha restituito alcun testo modificabile.",
  "native.connectionFailed":
    "La connessione al fornitore non è riuscita o è scaduta.",
  "native.responseTooLarge":
    "La risposta del fornitore ha superato la dimensione massima.",
  "native.responseInterrupted": "La risposta del fornitore è stata interrotta.",
  "native.providerCatalog":
    "Il fornitore ha restituito un catalogo di modelli non valido.",
  "native.unexpectedAudio":
    "Il fornitore ha restituito un formato audio inatteso. Controlla le impostazioni di formato del modello.",
  "native.emptyAudio": "Il fornitore ha restituito un audio vuoto.",
  "native.noTranscriptField":
    "Il fornitore ha restituito una risposta senza trascrizione.",
  "native.notWhisperModel":
    "Il file selezionato non è un modello vocale che Sonolect conosce.",
  "native.unknownProvider": "Fornitore di modelli sconosciuto.",
  "native.unsupportedRate": "Frequenza di campionamento PCM non supportata.",
  "native.engineUnavailable": "Motore vocale non disponibile",
  "native.engineNotRunning": "Il motore vocale non è in funzione.",
  "native.engineStopped": "Il motore vocale si è fermato: {reason}.",
  "native.modelPathRequired": "Indica il percorso di un modello vocale",
  "native.keyRejected":
    "Il fornitore ha rifiutato questa chiave API o l’accesso al modello.",
  "native.needsCredits":
    "Il tuo account presso il fornitore non ha credito sufficiente.",
  "native.rateLimited":
    "Il fornitore sta limitando le richieste. Riprova più tardi.",
  "native.modelUnavailable":
    "Il modello o la voce non è disponibile, o non supporta queste opzioni. Aggiorna il catalogo e controlla la scelta.",
  "native.requestFailed":
    "La richiesta al fornitore non è riuscita. Controlla la connessione e riprova.",
  "studio.segments.viewLabel": "Vista dell’editor",
  "studio.segments.viewText": "Testo",
  "studio.segments.viewSegments": "Segmenti",
  "studio.segments.listLabel": "Segmenti della trascrizione",
  "studio.segments.empty":
    "Registra o scrivi qualcosa per vederlo diviso in segmenti.",
  "studio.segments.hint":
    "Seleziona i segmenti da unire, dividere o assegnare a un parlante.",
  "studio.segments.hintPlay":
    "Seleziona i segmenti da unire, dividere o assegnare a un parlante. Fai clic su un tempo per ascoltare da lì.",
  "studio.segments.merge": "Unisci",
  "studio.segments.split": "Dividi",
  "studio.segments.splitTitle":
    "Divide dove si trova il cursore, oppure a metà. Anche Ctrl + Invio divide mentre scrivi.",
  "studio.segments.selected.one": "{count} segmento selezionato",
  "studio.segments.selected.other": "{count} segmenti selezionati",
  "studio.segments.clearSelection": "Deseleziona",
  "studio.segments.speakerForSelection": "Parlante per la selezione",
  "studio.segments.applySpeaker": "Applica",
  "studio.segments.speakerPlaceholder": "Parlante",
  "studio.segments.select": "Seleziona il segmento {number}",
  "studio.segments.speakerOf": "Parlante del segmento {number}",
  "studio.segments.textOf": "Testo del segmento {number}",
  "studio.segments.moveUp": "Sposta in su il segmento {number}",
  "studio.segments.moveDown": "Sposta in giù il segmento {number}",
  "studio.segments.playFrom": "Riproduci da {time}",
  "studio.segments.pauseAt": "Metti in pausa a {time}",
  "studio.segments.approx": "Tempo stimato",
  "studio.segments.saveToLibrary": "Salva nella libreria",
  "studio.segments.saved": "Salvato nella libreria.",
  "studio.segments.savedAsText":
    "Salvato nella tua libreria come testo a sé. Le registrazioni restano come sono.",
  "studio.segments.savedRefined":
    "Salvato nella tua libreria. Il testo ripulito resta lì sotto «Prima».",
  "studio.segments.learned.one": "{words} ora è nel tuo dizionario.",
  "studio.segments.learned.other": "Ora nel tuo dizionario: {words}.",
  "studio.segments.remember": "Aggiungere {words} al dizionario?",
  "studio.segments.savedWithCopy":
    "Salvato. Nel frattempo questa registrazione era cambiata su un altro dispositivo: quella versione è conservata nella libreria come copia in conflitto.",
  "studio.library.listen": "Ascolta",
  "studio.library.pause": "Pausa",
  "studio.library.synced": "Sincronizzata",
  "studio.library.noAudio":
    "La registrazione resta sul dispositivo che l’ha fatta.",
  "studio.library.conflictOf":
    "Copia in conflitto della nota del giorno {date}",
  "studio.library.conflictCopy": "Copia in conflitto",
  "studio.library.saveAudio": "Salva l’audio",
  "native.audioGone":
    "L’audio di questa registrazione non è più su questo dispositivo.",
  "native.recordingGone": "Questa registrazione non è più nella libreria.",
  "native.editTooLarge":
    "La trascrizione modificata è troppo grande per essere salvata.",
  "native.segmentOrder": "Un segmento finisce prima di iniziare.",
  "native.speakerTooLong":
    "I nomi dei parlanti possono avere al massimo 80 caratteri.",
  "capture.recorderBehind":
    "Il registratore non riesce a stare dietro al microfono. La registrazione è stata fermata e salvata.",
  "native.fourHourLimit":
    "La registrazione ha raggiunto il limite di quattro ore.",
  "native.notInProgress": "Questa registrazione non è più in corso.",
  "native.cannotReadRecording":
    "Impossibile leggere la registrazione: {reason}",
  "studio.transcribe.progress": "Trascrizione… {done} di {total}",
  "studio.mic.title": "Microfono",
  "studio.mic.meta": "Quale ingresso registra la tua voce",
  "studio.mic.choose": "Registra con",
  "studio.mic.systemDefault": "Predefinito del sistema",
  "studio.mic.numbered": "Microfono {position}",
  "studio.mic.notConnected": "Microfono scelto (non collegato)",
  "studio.mic.notConnectedHint":
    "Il microfono che hai scelto non è collegato. Finché non torna, si registra con quello predefinito del sistema.",
  "studio.mic.namesHint":
    "I nomi dei microfoni compaiono dopo aver consentito l’accesso. Avvia una prova per consentirlo.",
  "studio.mic.test": "Prova il microfono",
  "studio.mic.stopTest": "Ferma la prova",
  "studio.mic.testHint":
    "Parla normalmente: la barra deve muoversi con la tua voce. Non viene registrato nulla.",
  "studio.mic.level": "Livello del microfono",
  "studio.mic.fellBack":
    "Il microfono scelto non è collegato, quindi si usa quello predefinito del sistema.",
  "toast.micFellBack":
    "Il microfono scelto non è stato trovato. Registrazione con quello predefinito del sistema.",
  "studio.storage.format": "Salva le registrazioni come",
  "studio.storage.wav": "Qualità voce (WAV, 16 kHz mono)",
  "studio.storage.opus": "Qualità voce, compressa (Opus, 10 volte più piccola)",
  "studio.storage.hq":
    "Alta qualità (Opus, 48 kHz, stereo se la sorgente lo è)",
  "studio.storage.compressNow": "Comprimi le registrazioni salvate",
  "studio.storage.compressing": "Compressione…",
  "studio.storage.compressed.one":
    "{count} registrazione compressa, {size} liberati.",
  "studio.storage.compressed.other":
    "{count} registrazioni compresse, {size} liberati.",
  "studio.storage.nothingToCompress":
    "Tutte le registrazioni salvate sono già compresse.",
  "studio.storage.failed.one":
    "{count} registrazione non è stata compressa e resta com’è.",
  "studio.storage.failed.other":
    "{count} registrazioni non sono state compresse e restano come sono.",
  "studio.storage.savedOpus":
    "Le nuove registrazioni vengono compresse dopo la trascrizione. Puoi comunque riascoltarle e trascriverle di nuovo.",
  "studio.storage.savedWav":
    "Le nuove registrazioni vengono conservate in WAV, in qualità voce. Quelle già compresse restano compresse.",
  "studio.storage.savedHq":
    "Le nuove registrazioni vengono conservate a 48 kHz, in stereo se la sorgente lo è. I file importati e le registrazioni più vecchie vengono compressi in qualità voce.",
  "studio.transcribe.liveLabel": "Sentito finora",
  "capture.keptForRetry":
    "{error} La registrazione è nella libreria, dove puoi trascriverla di nuovo.",
  "native.invalidCompressed": "Audio compresso non valido.",
  "native.cannotCompress": "Impossibile scrivere l’audio compresso: {reason}",
  "native.opusError": "Errore di Opus: {reason}",
  "studio.source.label": "Registra da",
  "studio.source.microphone": "Il microfono",
  "studio.source.system": "L’audio di questo computer",
  "studio.source.systemHint":
    "Il pulsante di registrazione registra ciò che si sente su questo computer, come una riunione o un video. Lo stesso vale per una scorciatoia di dettatura premuta mentre Sonolect è in primo piano. La dettatura in altre app e la bolla usano sempre il microfono.",
  "studio.dock.recordingSystem": "Registrazione dell’audio del computer…",
  "native.noPlaybackDevice":
    "Non c’è nessun dispositivo di riproduzione da registrare.",
  "native.playbackFormat":
    "Impossibile leggere il formato di riproduzione: {reason}",
  "native.playbackNoFormat":
    "Il dispositivo di riproduzione non indica alcun formato audio.",
  "native.playbackUnsupported":
    "Formato di riproduzione non supportato: {format}.",
  "native.systemAudioCannotStart":
    "Impossibile avviare la registrazione dell’audio di sistema: {reason}",
  "native.systemAudioCannotRecord":
    "Impossibile registrare l’audio di sistema: {reason}",
  "native.systemAudioStoppedReason":
    "L’audio di sistema si è fermato: {reason}",
  "native.systemAudioStopped": "L’audio di sistema si è fermato.",
  "native.systemAudioStoppedUnexpectedly":
    "L’audio di sistema si è fermato all’improvviso.",
  "native.systemAudioDidNotStart": "L’audio di sistema non è partito.",
  "native.systemAudioUnavailable":
    "La registrazione dell’audio di sistema non è disponibile su questa piattaforma.",
  "native.systemRecorderCannotStart":
    "Impossibile avviare il registratore dell’audio di sistema: {reason}",
  "native.systemRecorderCannotRead":
    "Impossibile leggere il registratore dell’audio di sistema.",
  "native.noMonitorSource": "Nessuna sorgente monitor di PulseAudio trovata.",
  "native.pactlFailed": "pactl non è riuscito: {reason}",
  "native.systemAudioBusy": "L’audio di sistema non è disponibile.",
  "native.ffmpegNeeded": "Per registrare l’audio di sistema serve ffmpeg.",
  "native.invalidPcmFormat": "Frequenza audio o numero di canali non validi.",
  "native.invalidPcmFrames":
    "Audio PCM a 16 bit o dimensione dei blocchi non validi.",
  "native.pcmFormatChanged":
    "Il formato audio è cambiato durante la registrazione.",
  "native.invalidQuality": "Qualità di registrazione non valida.",
  "native.cannotConvert": "Impossibile convertire l’audio: {reason}",
  "native.syncNotAvailable":
    "La sincronizzazione non è disponibile in questa versione di Sonolect.",
  "native.syncKeychainLinux":
    "La sincronizzazione non è disponibile su questo sistema: conserva la sua chiave in un portachiavi (Secret Service, come GNOME Keyring o KWallet) e nessuno è in funzione.",
  "native.syncKeychainUnavailable":
    "La sincronizzazione non è disponibile su questo sistema: non è stato possibile aprire il portachiavi.",
  "native.syncKeychainFailed":
    "Non è stato possibile leggere o salvare la chiave di sincronizzazione nel portachiavi.",
  "native.syncInvalidKey":
    "Questa non è una chiave di sincronizzazione valida.",
  "native.syncKeyExists":
    "La sincronizzazione è già attiva con un’altra chiave. Disattivala prima.",
  "native.syncStateFailed":
    "Non è stato possibile salvare lo stato della sincronizzazione.",
  "native.syncInterrupted": "La sincronizzazione è stata interrotta.",
  "native.syncInvalidNote": "Nota sincronizzata non valida.",
  // Speaker detection
  "studio.speakers.detect": "Rileva i parlanti",
  "studio.speakers.oneRecording":
    "I parlanti si rilevano solo in un testo che viene da una sola registrazione.",
  "studio.speakers.count": "Parlanti",
  "studio.speakers.auto": "Automatico",
  "studio.speakers.label": "Parlante {number}",
  "studio.speakers.consent":
    "Scaricare il modello dei parlanti ({size})? L’audio resta su questo dispositivo.",
  "studio.speakers.download": "Scarica",
  "studio.speakers.notNow": "Non ora",
  "studio.speakers.downloading":
    "Download del modello dei parlanti… {progress}%",
  "studio.speakers.keepOrReplace":
    "Alcuni segmenti hanno già un nome. Vuoi conservare i nomi o sostituirli?",
  "studio.speakers.keep": "Conserva i nomi",
  "studio.speakers.replace": "Sostituisci i nomi",
  "studio.speakers.cancel": "Annulla",
  "studio.speakers.detecting": "Rilevamento dei parlanti… {progress}%",
  "studio.speakers.found.one": "{count} parlante trovato.",
  "studio.speakers.found.other": "{count} parlanti trovati.",
  "studio.speakers.noSpeech":
    "In questa registrazione non è stata trovata nessuna voce.",
  "studio.speakers.stale":
    "È stata aperta un’altra trascrizione, quindi nessun nome è cambiato.",
  "studio.speakers.legend": "Parlanti in questa trascrizione",
  "studio.speakers.rename": "Rinomina {name} ovunque",
  "studio.speakers.segments.one": "{count} segmento",
  "studio.speakers.segments.other": "{count} segmenti",
  "studio.settings.speakerModelTitle": "Modello dei parlanti",
  "studio.settings.speakerModelMeta": "Rilevamento dei parlanti · CPU",
  "studio.settings.speakerModelReady":
    "Il modello dei parlanti è su questo computer.",
  "studio.settings.speakerModelMissing":
    "Scaricalo una volta per sapere chi parla in una registrazione. L’audio resta su questo dispositivo.",
  "studio.settings.speakerModelInstall": "Scarica il modello dei parlanti",
  "studio.settings.speakerModelReinstall": "Reinstalla il modello dei parlanti",
  "studio.settings.speakerModelDownloaded":
    "Modello dei parlanti scaricato e checksum verificato.",
  "native.speakersCancelled": "Il rilevamento dei parlanti è stato annullato.",
  "native.speakersBusy": "Il rilevamento dei parlanti è già in corso.",
  "native.speakerCount": "Scegli da 2 a 8 parlanti.",
  "native.speakerModelMissing": "Scarica prima il modello dei parlanti.",
  "native.speakerModelDamaged":
    "Il modello dei parlanti era danneggiato ed è stato rimosso. Scaricalo di nuovo.",
  "native.speakersStillRecording":
    "Termina la registrazione prima di rilevare i parlanti.",
  "native.speakerModelUnreadable":
    "Impossibile leggere il modello dei parlanti: {reason}",
  "native.speakerModelLoad":
    "Impossibile caricare il modello dei parlanti: {reason}",
  "native.speakerModelFailed":
    "Il modello dei parlanti non ha funzionato: {reason}",
  "studio.transcribe.new": "Nuova",
  "studio.transcribe.newHint":
    "Inizia una trascrizione vuota. Con Annulla torna quella attuale.",
  "studio.dictationSettings.title": "Intorno al cursore",
  "studio.dictationSettings.learning": "Imparare da te",
  "studio.dictationSettings.spaceAfter":
    "Aggiungi uno spazio dopo ogni dettatura",
  "studio.dictationSettings.spaceAfter.effect":
    "Così la successiva non resta attaccata. Non dopo un frammento detto da solo, come un indirizzo e-mail.",
  "toast.notSaved":
    "Non è stato possibile salvare questa modifica: lo spazio per le impostazioni è pieno. Cancella un po’ di testo nello studio, poi riprova.",
  "studio.common.cancel": "Annulla",
  "studio.vocab.import": "Importa",
  "studio.vocab.export": "Esporta",
  "studio.vocab.select": "Seleziona",
  "studio.vocab.selectAll.one": "Seleziona {count} voce",
  "studio.vocab.selectAll.other": "Seleziona tutte e {count}",
  "studio.vocab.deleteSelected.one": "Elimina {count}",
  "studio.vocab.deleteSelected.other": "Elimina {count}",
  "studio.vocab.star": "Metti {name} in cima",
  "studio.vocab.star.effect":
    "Il riconoscimento vocale riceve per prime le parole con la stella.",
  "studio.vocab.star.order":
    "Le parole con la stella stanno in cima all’elenco.",
  "studio.vocab.learned": "Imparata da una correzione",
  "studio.vocab.onlyLearned": "Imparate: {count}",
  "studio.vocab.more": "Mostra altro (ancora {count})",
  "studio.vocab.deleted.one": "{count} voce eliminata.",
  "studio.vocab.deleted.other": "{count} voci eliminate.",
  "studio.vocab.imported.one": "{count} voce importata.",
  "studio.vocab.imported.other": "{count} voci importate.",
  "studio.vocab.file.tooLarge":
    "Questo file supera i 10 MB. Dividilo in file più piccoli.",
  "studio.vocab.file.nothing":
    "Nessuna voce trovata in {name}. Scrivi una parola per riga, oppure due colonne: ciò che si dice, poi ciò che si scrive.",
  "studio.vocab.file.unreadable": "Non è stato possibile leggere {name}.",
  "studio.vocab.file.new.one": "{count} nuova",
  "studio.vocab.file.new.other": "{count} nuove",
  "studio.vocab.file.changed.one": "{count} modificata",
  "studio.vocab.file.changed.other": "{count} modificate",
  "studio.vocab.file.same.one": "{count} già presente",
  "studio.vocab.file.same.other": "{count} già presenti",
  "studio.vocab.file.skipped.one": "{count} riga non capita",
  "studio.vocab.file.skipped.other": "{count} righe non capite",
  "studio.vocab.file.left.one": "{count} esclusa, l’elenco è pieno",
  "studio.vocab.file.left.other": "{count} escluse, l’elenco è pieno",
  "studio.vocab.file.take.one": "Aggiungi {count} voce",
  "studio.vocab.file.take.other": "Aggiungi {count} voci",
  "studio.vocab.file.state.new": "Nuova",
  "studio.vocab.file.state.changed": "Cambia la tua",
  "studio.vocab.file.state.same": "Già presente",
  "studio.vocab.file.state.left": "Elenco pieno",
  "studio.vocab.file.tickAll.one": "Prendi {count}",
  "studio.vocab.file.tickAll.other": "Prendi tutte e {count}",
  "studio.vocab.file.search": "Cerca in questo file",
  "studio.vocab.file.empty": "Nessun risultato in queste colonne.",
  "studio.vocab.file.plain": "Converti la formattazione web in testo semplice",
  "studio.vocab.file.columnNamed": "Colonna {number}: {text}",
  "studio.vocab.file.columnOf": "Colonna {number}, inizia con «{text}»",
  "studio.vocab.file.noColumn": "Non in questo file",
  "studio.vocab.file.heading": "La prima riga dà il nome alle colonne",
  "studio.snippets.variables": "Si compila da solo:",
  "studio.snippets.preview": "Se incollato ora, diventa: {text}",
  "studio.snippets.unknown":
    "Viene incollato così com’è, perché non corrisponde a nulla: {names}",
  "studio.snippets.variable.date": "Data",
  "studio.snippets.variable.dateLong": "Data estesa",
  "studio.snippets.variable.dateIso": "2026-12-31",
  "studio.snippets.variable.time": "Ora",
  "studio.snippets.variable.weekday": "Giorno della settimana",
  "studio.snippets.variable.name": "Il mio nome completo",
  "studio.snippets.variable.firstName": "Il mio nome",
  "studio.snippets.variable.email": "La mia e-mail",
  "studio.snippets.variable.clipboard": "Ultima cosa copiata",
  "studio.snippets.variable.cursor": "Il cursore va qui",
  "studio.snippets.clipboardHint":
    "Ciò che hai copiato viene letto solo quando dici il frammento, e mai se arriva da un gestore di password. Viene incollato, ma non conservato: la libreria mostra solo dove si trovava.",
  "studio.snippets.cursorHint":
    "Nella maggior parte delle app il cursore va al suo posto. In un terminale resta alla fine.",
  "studio.snippets.warnClipboard.one":
    "Il frammento «{name}» incolla l’ultima cosa che hai copiato. Leggilo prima di aggiungerlo: potrebbe mettere qualcosa di privato in un messaggio.",
  "studio.snippets.warnClipboard.other":
    "{count} frammenti incollano l’ultima cosa che hai copiato. Leggili prima di aggiungerli: potrebbero mettere qualcosa di privato in un messaggio.",
  "studio.snippets.you": "I tuoi dati",
  "studio.snippets.you.hint":
    "Per i frammenti che contengono il tuo nome o la tua e-mail. Restano su questo dispositivo.",
  "studio.snippets.you.name": "Il tuo nome completo",
  "studio.snippets.you.email": "La tua e-mail",
  "studio.rules.title": "Stile di scrittura",
  "studio.rules.hint":
    "Come vengono scritte le tue parole. Avviene sul tuo computer, prima di qualsiasi pulizia con l’IA.",
  "studio.rules.written": "Curato",
  "studio.rules.written.effect": "Maiuscole, punti, nessun «ehm».",
  "studio.rules.chat": "Chat",
  "studio.rules.chat.effect": "Senza punto dopo una frase sola.",
  "studio.rules.small": "Minuscole",
  "studio.rules.small.effect":
    "Informale: niente maiuscole, niente punto finale.",
  "studio.rules.asSaid": "Come l’ho detto",
  "studio.rules.asSaid.effect": "Resta ogni parola, anche «ehm».",
  "studio.rules.example":
    "Ehm, i i documenti sono pronti. Virgola, chiamami domani alle dieci.",
  "studio.rules.said": "Che cosa dici",
  "studio.rules.result": "Che cosa viene scritto",
  "studio.rules.more": "Imposta ogni regola a mano",
  "studio.rules.capitals": "Inizia le frasi con la maiuscola",
  "studio.rules.capitals.effect":
    "I nomi del tuo dizionario conservano sempre la loro.",
  "studio.rules.fillers": "Togli «ehm» e le parole ripetute",
  "studio.rules.fillers.effect":
    "«I i documenti» diventa «i documenti». «Molto molto» resta.",
  "studio.rules.punctuation": "Scrivi i segni detti per nome",
  "studio.rules.punctuation.effect":
    "Fai una pausa, di’ «punto interrogativo» o «virgola» e continua. «Apri le virgolette … chiudi le virgolette» funziona senza pausa.",
  "studio.rules.lists": "Scrivi elenchi",
  "studio.rules.lists.effect":
    "Di’ «numero uno …, numero due …», oppure «punto elenco» prima di ogni voce.",
  "studio.rules.digits": "Scrivi i numeri in cifre",
  "studio.rules.digits.effect":
    "Da 10 in su, in inglese e in francese: «twenty-five percent» diventa «25%».",
  "studio.rules.finalStop": "Punto alla fine",
  "studio.rules.finalStop.always": "Sempre",
  "studio.rules.finalStop.several": "Solo dopo più frasi",
  "studio.rules.finalStop.never": "Mai",
  "studio.rules.moreFillers": "Togli anche",
  "studio.rules.moreFillers.placeholder": "cioè, diciamo",
  "studio.keys.space": "Spazio",
  "studio.keys.enter": "Invio",
  "studio.keys.backspace": "Backspace",
  "studio.keys.delete": "Canc",
  "studio.keys.insert": "Ins",
  "studio.keys.home": "Inizio",
  "studio.keys.end": "Fine",
  "studio.keys.pageUp": "Pag su",
  "studio.keys.pageDown": "Pag giù",
  "studio.keys.up": "Freccia su",
  "studio.keys.down": "Freccia giù",
  "studio.keys.left": "Freccia sinistra",
  "studio.keys.right": "Freccia destra",
  "studio.keys.leftCtrl": "Ctrl sinistro",
  "studio.keys.rightCtrl": "Ctrl destro",
  "studio.keys.leftAlt": "Alt sinistro",
  "studio.keys.rightAlt": "Alt destro (AltGr)",
  "studio.keys.capsLock": "Bloc Maiusc",
  "studio.keys.middleMouse": "Pulsante centrale del mouse",
  "studio.keys.mouse": "Pulsante {button} del mouse",
  "studio.keys.numpad": "Tastierino {digit}",
  "studio.keys.ctrl": "Ctrl",
  "studio.shortcuts.holdOrTap":
    "Tieni premuto per parlare, o tocca per continuare ad ascoltare",
  "studio.shortcuts.works": "Funziona",
  "studio.shortcuts.taken": "Usata da un’altra app",
  "studio.shortcuts.impossible": "Qui non è possibile",
  "studio.shortcuts.cancelWhen": "Tolta alle altre app solo mentre detti.",
  "studio.shortcuts.navWhen": "Funziona quando Sonolect è in primo piano.",
  "studio.shortcuts.changeKeys": "Cambia {keys} ({action})",
  "studio.shortcuts.remove": "Rimuovi",
  "studio.shortcuts.removeKeys": "Rimuovi {keys} ({action})",
  "studio.shortcuts.add": "Aggiungine un’altra",
  "studio.shortcuts.addTo": "Aggiungi un’altra scorciatoia ({action})",
  "studio.shortcuts.pressHint":
    "Premi una combinazione o un tasto funzione. Esc torna indietro.",
  "studio.shortcuts.pressHintAlone":
    "Premi una combinazione, un tasto singolo come Ctrl destro o un pulsante laterale del mouse. Esc torna indietro.",
  "studio.shortcuts.trying": "Verifica di {keys}…",
  "studio.shortcuts.keptTaken":
    "Un’altra app usa già {keys}. La tua scorciatoia non è cambiata.",
  "studio.shortcuts.keptImpossible":
    "Su questo computer non si può usare {keys}. La tua scorciatoia non è cambiata.",
  "studio.shortcuts.useInstead": "Usa invece {keys}",
  "studio.shortcuts.use": "Usa {keys}",
  "studio.shortcuts.useFor": "Usa {keys} ({action})",
  "studio.shortcuts.pasteLast.what":
    "Di nuovo, nell’app in primo piano. Anche dopo un riavvio.",
  "studio.shortcuts.copyLast.what": "Per incollarla dove vuoi.",
  "studio.shortcuts.retryFailed.what":
    "Trascrive l’ultima non riuscita e la incolla nell’app in primo piano.",
  "studio.shortcuts.undoCancel.what":
    "Per qualche secondo dopo che l’hai annullata. Viene incollata come al solito.",
  "studio.shortcuts.assistant.what":
    "Di’ una domanda o un piccolo compito. La risposta appare in una piccola finestra.",
  "studio.shortcuts.refuseKey":
    "Qui questo tasto non può essere una scorciatoia. Provane un altro.",
  "studio.shortcuts.refuseReserved":
    "Windows tiene per sé questa combinazione. Provane un’altra.",
  "studio.shortcuts.warnApps":
    "Anche altre app usano questa combinazione. Non la ricevono più finché Sonolect è aperto.",
  "studio.shortcuts.warnMouse":
    "Questo pulsante non fa più il suo solito lavoro, come tornare alla pagina precedente, finché Sonolect è aperto.",
  "studio.shortcuts.warnAlone":
    "Questo tasto serve anche per altre scorciatoie. Se entro un secondo premi un altro tasto, non viene dettato nulla.",
  "studio.shortcuts.warnLanguage":
    "Con questi tasti Windows potrebbe anche cambiare la lingua della tastiera.",
  "studio.shortcuts.warnAltGr":
    "Su molte tastiere questi tasti scrivono un carattere, come @ o €. Non lo fanno più finché Sonolect è aperto.",
  "studio.shortcuts.tap": "Se tocchi soltanto il tasto da tenere premuto",
  "studio.shortcuts.tap.tap":
    "Continua ad ascoltare fino alla pressione successiva",
  "studio.shortcuts.tap.doubleTap": "Continua ad ascoltare dopo due tocchi",
  "studio.shortcuts.tap.off": "Non fare altro",
  "studio.shortcuts.holdTime": "Tocco o pressione lunga",
  "studio.shortcuts.holdTime.from":
    "Da {seconds} s in poi conta come tenere premuto",
  "studio.shortcuts.holdTime.effect":
    "Allunga se un tocco chiude la dettatura, accorcia se continua dopo una parola breve.",
  "studio.shortcuts.holdTime.try": "Prova: premi qui, o usa i tuoi tasti",
  "studio.shortcuts.holdTime.tap": "{seconds} s: un tocco.",
  "studio.shortcuts.holdTime.hold":
    "{seconds} s: tenuto premuto. Al rilascio la dettatura finisce.",
  "studio.shortcuts.seeAll": "Vedi tutte le scorciatoie",
  "studio.shortcuts.sheetTitle": "Scorciatoie da tastiera",
  "studio.shortcuts.sheetClose": "Chiudi",
  "studio.shortcuts.sheetEverywhere": "Dettatura, in ogni app",
  "studio.shortcuts.sheetPreview": "Dettatura, solo in questa pagina",
  "studio.shortcuts.sheetSonolect": "In Sonolect",
  "studio.shortcuts.sheetTranscript": "Nella trascrizione",
  "studio.shortcuts.sheetLibrary": "Nella libreria",
  "studio.shortcuts.listMove": "Registrazione successiva o precedente",
  "studio.shortcuts.listOpen": "Aprila",
  "studio.shortcuts.listCopy": "Copia il testo",
  "studio.shortcuts.listDelete": "Eliminala",
  "studio.shortcuts.listUndo": "Annulla l’ultima eliminazione",
  "studio.shortcuts.listSelect": "Selezionala",
  "studio.shortcuts.listSelectAll": "Seleziona tutto",
  "studio.palette.trash": "Apri il cestino",
  "studio.palette.trash.words":
    "eliminato, ripristinare, recuperare, cancellato",
  "studio.palette.tags.words":
    "tag, cartella, organizzare, categoria, rinominare",
  "studio.shortcuts.sheetShow": "Mostra questo elenco",
  "studio.shortcuts.undo": "Annulla",
  "studio.shortcuts.redo": "Ripeti",
  "studio.shortcuts.sheetChange": "Cambiale nelle impostazioni",
  "toast.shortcutTaken":
    "Un’altra app usa già {keys}. Scegli un’altra scorciatoia nelle impostazioni.",
  "toast.shortcutFails":
    "{keys} non funziona su questo computer. Scegli un’altra scorciatoia nelle impostazioni.",
  "bubble.paste.elevated":
    "Copiato. Questa finestra è aperta come amministratore: premi tu {key}.",
  "bubble.paste.noField":
    "Copiato. Non era aperto nessun campo di testo: fai clic dove va il testo, poi premi {key}.",
  "bubble.paste.notTaken":
    "Copiato. L’app non ha accettato il testo: fai clic dove va, poi premi {key}.",
  "bubble.paste.targetGone":
    "Copiato. La finestra in cui hai dettato è chiusa. Premi {key} dove vuoi il testo.",
  "bubble.paste.targetRefused":
    "Copiato. La finestra in cui hai dettato è rimasta dietro. Tornaci e premi {key}.",
  "bubble.paste.switched":
    "Copiato. È passata in primo piano un’altra finestra. Premi {key} dove vuoi il testo.",
  "bubble.paste.replaced":
    "Nel frattempo è stato copiato altro. Ora la dettatura è negli appunti: premi {key}.",
  "bubble.paste.notAllowed":
    "Copiato. macOS non lascia ancora incollare Sonolect: vedi «Incolla» nelle impostazioni. Fino ad allora, premi {key}.",
  "bubble.paste.lineBreak":
    "Non incollato: qui una semplice interruzione di riga potrebbe eseguire un comando.",
  "bubble.paste.enterMissed": "Incollato. Premi tu Invio.",
  "bubble.paste.enterHeldBack":
    "Incollato. In un terminale, Invio lo premi tu.",
  "bubble.paste.linesJoined":
    "Incollato su una riga sola, così nulla parte da solo.",
  "bubble.paste.enterFailed": "Non è stato possibile premere Invio.",
  "studio.paste.title": "Dove vanno le tue parole",
  "studio.paste.hint":
    "Sonolect incolla una dettatura nell’app in cui stai scrivendo.",
  "studio.paste.auto": "Incolla automaticamente",
  "studio.paste.auto.effect":
    "Disattivato: le parole vengono solo copiate e le incolli dove vuoi.",
  "studio.paste.where": "In quale finestra",
  "studio.paste.where.start": "Quella in cui ho iniziato",
  "studio.paste.where.start.effect": "Mentre parli puoi guardare altro.",
  "studio.paste.where.current": "Quella in primo piano alla fine",
  "studio.paste.where.current.effect":
    "Vai dove deve stare il testo prima di fermarti.",
  "studio.paste.keep": "Lascia la dettatura negli appunti",
  "studio.paste.keep.effect":
    "Disattivato: torna ciò che avevi copiato prima. Una dettatura non compare mai in Win+V.",
  "studio.paste.keep.effect.text":
    "Disattivato: torna il testo che avevi copiato prima.",
  "studio.macAccess.title": "Consenti a Sonolect di incollare",
  "studio.macAccess.hint":
    "Per incollare, Sonolect preme ⌘V al posto tuo. macOS lo permette quando attivi Sonolect in Privacy e sicurezza, Accessibilità. Fino ad allora le tue parole vengono solo copiate.",
  "studio.macAccess.open": "Apri le impostazioni del Mac",
  "studio.macAccess.done": "Ora Sonolect può incollare.",
  "studio.paste.rules.title": "App che richiedono altro",
  "studio.paste.rules.hint":
    "Sonolect conosce la maggior parte dei terminali e degli editor. Aggiungi un’app se lì non riesce a incollare, o per premere Invio dopo ogni dettatura. In un terminale Invio non è mai automatico.",
  "studio.paste.rules.method": "Incolla con",
  "studio.paste.rules.enter": "Poi premi",
  "studio.paste.rules.add": "Aggiungi l’ultima app che ho usato",
  "studio.paste.rules.added": "{app} è nell’elenco.",
  "studio.paste.rules.already": "{app} è già nell’elenco.",
  "studio.paste.rules.removed":
    "In {app} si incolla di nuovo nel modo consueto.",
  "studio.paste.rules.noApp":
    "Ancora nessun’altra app. Apri quella che ti serve, torna qui e riprova.",
  "studio.paste.rules.remove": "Rimuovi {app}",
  "studio.paste.method.auto": "Quello che va bene per l’app",
  "studio.paste.method.ctrlV": "Ctrl+V",
  "studio.paste.method.ctrlShiftV": "Ctrl+Maiusc+V",
  "studio.paste.method.shiftInsert": "Maiusc+Ins",
  "studio.paste.method.type": "Battitura, lettera per lettera",
  "studio.paste.method.copy": "Niente: copia soltanto",
  "studio.paste.enter.none": "Niente",
  "studio.paste.enter.enter": "Invio",
  "studio.paste.enter.ctrlEnter": "Ctrl+Invio",
  "native.selectionUnreadable": "Non è stato possibile leggere la selezione.",
  "native.selectionWindowsOnly":
    "La lettura della selezione funziona solo su Windows.",
  "native.selectionNoApp": "Nessuna app è in primo piano.",
  "native.selectionTerminal":
    "Una selezione in un terminale non può essere modificata.",
  "native.selectionElevated":
    "Questa finestra ha i diritti di amministratore, quindi Sonolect non può leggere la selezione.",
  "native.selectionSwitched": "È passata in primo piano un’altra finestra.",
  "native.clipboardBusy": "Un altro programma tiene occupati gli appunti.",
  "studio.files.title": "File da trascrivere",
  "studio.files.drop": "Trascina qui file audio o video",
  "studio.files.dropNow": "Rilascia per trascrivere",
  "studio.files.hint":
    "MP3, M4A, WAV, FLAC, OGG, MP4, MOV, MKV e WebM, fino a quattro ore ciascuno. Restano dove sono.",
  "studio.files.pick": "Scegli i file",
  "studio.files.kind": "Audio e video",
  "studio.files.count": "{done} di {total} completati",
  "studio.files.clear": "Togli i completati",
  "studio.files.waiting": "in attesa",
  "studio.files.working": "Trascrizione…",
  "studio.files.saved": "salvato nella libreria",
  "studio.files.cut": "solo le prime quattro ore, salvato nella libreria",
  "studio.files.open": "Apri",
  "studio.files.openNamed": "Apri il testo di {name}",
  "studio.files.progress": "Avanzamento di {name}",
  "studio.files.retry": "Riprova con {name}",
  "studio.files.cancel": "Ferma la trascrizione di {name}",
  "studio.files.remove": "Togli {name} dall’elenco",
  "toast.filesNotMedia": "Si possono trascrivere solo file audio e video.",
  "native.fileUnreadable": "Non è possibile leggere questo file.",
  "native.fileNoSound": "In questo file non c’è audio.",
  "native.fileGone": "Questo file non è più nell’elenco. Aggiungilo di nuovo.",
  "native.fileCancelled": "La trascrizione è stata annullata.",
  "native.fileTwice": "Questo file è già in fase di trascrizione.",
  "bubble.phase.learned": "Parola imparata",
  "bubble.phase.newWord": "Parola nuova?",
  "bubble.remember": "Ricorda",
  "studio.dictationSettings.fitCursor": "Continua dal testo vicino al cursore",
  "studio.dictationSettings.fitCursor.effect":
    "Nel mezzo di una frase, una dettatura inizia con la minuscola e mette un solo spazio. Il testo intorno al cursore viene letto su questo dispositivo e mai salvato. Gli editor di codice e i terminali sono esclusi.",
  "studio.dictationSettings.learnWords": "Le parole che correggi",
  "studio.dictationSettings.learnWords.learn": "Imparale",
  "studio.dictationSettings.learnWords.ask": "Chiedimi prima",
  "studio.dictationSettings.learnWords.off": "Non fare nulla",
  "studio.dictationSettings.learnWords.effect":
    "Quando correggi un nome entro mezzo minuto da una dettatura, o in una trascrizione che salvi nella libreria, può finire nel dizionario. Viene salvata solo la parola, e puoi sempre toglierla.",
  "studio.dictationSettings.learnWords.transcripts":
    "Quando correggi un nome in una trascrizione e la salvi nella libreria, può finire nel dizionario. Viene salvata solo la parola, e puoi sempre toglierla.",
  "studio.commands.title": "Terminali ed editor di codice",
  "studio.commands.terminals": "Scrivi comandi nei terminali",
  "studio.commands.terminals.effect":
    "Una sola frase non ha maiuscola, né punto, né spazio alla fine: «git status». Più frasi restano come sono, così un messaggio a Claude Code o Codex si legge bene.",
  "studio.commands.editors": "Fai lo stesso negli editor di codice",
  "studio.commands.editors.effect":
    "Per il terminale dentro VS Code o Cursor. Anche commenti e documenti si scrivono allora così.",
  "studio.ownProgram.title": "I tuoi programmi",
  "studio.ownProgram.hint":
    "Per chi scrive script: ogni dettatura passa da un tuo programma prima di essere incollata. Gira su questo computer con i tuoi permessi, quindi scegline solo uno di cui ti fidi.",
  "studio.ownProgram.hint.windows":
    "Per chi scrive script: un tuo programma può modificare ogni dettatura prima che venga incollata. Dal menu della bolla può modificare anche un testo che hai selezionato. Gira su questo computer con i tuoi permessi, quindi scegline solo uno di cui ti fidi.",
  "studio.ownProgram.gone":
    "Questo programma non c’è più, quindi non modifica nulla.",
  "studio.ownProgram.changed":
    "Questo file non è più quello che hai scelto, quindi non viene eseguito.",
  "studio.ownProgram.accept": "Eseguilo così com’è ora",
  "studio.ownProgram.each": "Ogni dettatura passa da qui",
  "studio.ownProgram.kind": "Programmi e script",
  "studio.ownProgram.choose": "Scegli un programma",
  "studio.ownProgram.another": "Aggiungine un altro",
  "studio.ownProgram.remove": "Non usarlo più",
  "studio.ownProgram.try": "Provalo con questo testo",
  "studio.ownProgram.which": "Programma",
  "studio.ownProgram.sample": "Mandami il rapporto ASAP.",
  "studio.ownProgram.run": "Prova",
  "studio.ownProgram.answer": "La risposta:",
  "studio.ownProgram.how": "Come scriverne uno",
  "studio.ownProgram.how.windows":
    "Uno script PowerShell (.ps1) o un programma (.exe). Riceve il testo come input, e ciò che scrive ne prende il posto. Questo script sostituisce una parola:",
  "studio.ownProgram.how.others":
    "Uno script o un programma che può essere eseguito. Riceve il testo come input, e ciò che scrive viene incollato. Questo script sostituisce una parola:",
  "studio.ownProgram.how.more":
    "SONOLECT_LANGUAGE contiene la lingua parlata, SONOLECT_APP l’app in cui detti. Il programma ha 5 secondi di tempo. Se impiega di più, fallisce o non scrive nulla, il testo viene incollato com’era. Ciò che avvia termina insieme a lui. Un file di configurazione non contiene il programma.",
  "bubble.ownProgram.notStarted":
    "Non modificato: non è stato possibile avviare il tuo programma.",
  "bubble.ownProgram.failed":
    "Non modificato: il tuo programma ha segnalato un errore.",
  "bubble.ownProgram.slow":
    "Non modificato: il tuo programma ha impiegato più di 5 secondi.",
  "bubble.ownProgram.unusable":
    "Non modificato: il tuo programma non ha scritto alcun testo.",
  "bubble.ownProgram.changed":
    "Non modificato: il tuo programma non è più il file che hai scelto. Controllalo nelle impostazioni.",
  "bubble.ownProgram.nothing":
    "Seleziona prima un testo, poi scegli di nuovo il programma.",
  "studio.words.ownProgram":
    "script, PowerShell, automatizzare, comando, sostituire",
  "native.ownProgramKind":
    "Scegli un programma (.exe) o uno script PowerShell (.ps1).",
  "native.ownProgramMost": "Rimuovi prima uno dei tuoi programmi.",
  "studio.aiTools.title": "Strumenti di IA",
  "studio.aiTools.hint":
    "Uno strumento di IA su questo computer, come un assistente per programmare, può cercare nella tua libreria di Sonolect. Avvia da solo il lettore di Sonolect: non viene aperta nessuna porta e può soltanto leggere.",
  "studio.aiTools.enabled":
    "Gli strumenti di IA possono leggere la mia libreria",
  "studio.aiTools.enabled.effect":
    "Lo strumento può inviare ciò che legge al proprio servizio online, anche quando Sonolect lavora solo su questo computer.",
  "studio.aiTools.dictations": "Anche le dettature",
  "studio.aiTools.dictations.effect":
    "Ciò che hai dettato in altre app: messaggi, e-mail, documenti. Ne fanno parte anche le registrazioni più vecchie, le trascrizioni importate e le note vocali del telefono, perché non dicono che cosa sono.",
  "studio.aiTools.configure":
    "Inserisci questo nella configurazione del tuo strumento di IA:",
  "studio.aiTools.copied": "Configurazione copiata.",
  "studio.aiTools.used": "Ultime richieste",
  "studio.aiTools.neverUsed": "Nessuno strumento ha ancora chiesto nulla.",
  "studio.aiTools.unnamed": "Strumento senza nome",
  "studio.assistant.title": "Assistente",
  "studio.assistant.hint":
    "Fai una domanda o affida un piccolo compito a voce, e leggi la risposta in una piccola finestra. Risponde il tuo modello di testo. Non viene conservato nulla, a meno che tu non lo salvi.",
  "studio.assistant.noModel": "L’assistente ha bisogno di un modello di testo.",
  "studio.assistant.usual":
    "{model} impiega di solito circa {time} per rispondere, secondo le misure fatte su questo computer.",
  "studio.assistant.shortcut": "Scorciatoia per fare una domanda",
  "studio.assistant.reads": "Può leggere la mia libreria",
  "studio.assistant.reads.effect":
    "Guarda nelle tue note, dettature e registrazioni quando una domanda potrebbe riguardarle. Solo con un modello di testo su questo computer.",
  "studio.assistant.adds": "Può proporre note e parole",
  "studio.assistant.adds.effect":
    "Una nuova nota o una parola per il dizionario. Le vedi prima che vengano aggiunte, e dici sì o no.",
  "studio.assistant.sees": "Può vedere la finestra in cui sono",
  "studio.assistant.sees.effect":
    "Quando chiedi a voce e niente è selezionato, un’immagine di quella finestra accompagna la domanda. Solo con un modello di testo su questo computer che sa vedere le immagini. Non viene mai salvata e sparisce quando chiudi l’assistente.",
  "studio.assistant.type": "Scrivi una domanda",
  "assistant.title": "Assistente",
  "assistant.close": "Chiudi",
  "assistant.empty": "Fai una domanda o affida un piccolo compito.",
  "assistant.empty.kept":
    "Quando chiudi questa finestra, il suo contenuto sparisce.",
  "assistant.usual":
    "Il modello scelto impiega di solito circa {time} per rispondere.",
  "assistant.usual.short": "Di solito circa {time}",
  "assistant.ask.label": "La tua domanda",
  "assistant.ask.first": "Chiedi qualcosa",
  "assistant.ask.further": "Fai un’altra domanda",
  "assistant.ask.send": "Chiedi",
  "assistant.speak": "Chiedi a voce",
  "assistant.speak.taken":
    "Sonolect è occupato con un’altra registrazione. Puoi scrivere la tua domanda.",
  "assistant.hearing.starting": "Un momento…",
  "assistant.hearing.listening": "In ascolto. Fai la tua domanda.",
  "assistant.hearing.transcribing": "Trascrizione della tua domanda…",
  "assistant.hearing.done": "Fatto",
  "assistant.phase.waiting": "Aspetta la fine della tua dettatura",
  "assistant.phase.loading": "Carica il modello di testo",
  "assistant.phase.reading": "Legge la tua domanda",
  "assistant.phase.thinking": "Riflette",
  "assistant.phase.writing": "Scrive",
  "assistant.phase.searching": "Guarda nella tua libreria",
  "assistant.phase.online": "Aspetta {name}",
  "assistant.slow":
    "Questo computer ha bisogno di un po’ di tempo. Un modello di testo più piccolo risponde prima.",
  "assistant.stop": "Ferma",
  "assistant.stopped": "Hai fermato questa risposta.",
  "assistant.again": "Riprova",
  "assistant.edit": "Modifica la domanda",
  "assistant.askAgain": "Chiedi di nuovo",
  "assistant.settings": "Apri le impostazioni",
  "assistant.noModel.title": "Non c’è ancora un modello di testo",
  "assistant.noModel.what":
    "L’assistente risponde con il modello di testo che ripulisce anche le tue dettature. Scegline uno, su questo computer oppure online.",
  "assistant.noModel.lead": "Scegli un modello di testo",
  "assistant.onlyLocal.title": "«Solo locale» è attivo",
  "assistant.onlyLocal.what":
    "Il tuo modello di testo è online, e in questa modalità nessun testo lascia il computer. Scegli un modello su questo computer, oppure cambia modalità.",
  "assistant.fault.tooLong":
    "Questa domanda è troppo lunga. Accorciala, oppure seleziona il testo lungo nella sua app e fai una domanda su di esso.",
  "assistant.fault.tooLong.short": "Questa domanda è troppo lunga. Accorciala.",
  "assistant.fault.empty":
    "Il modello non ha dato alcuna risposta. Riprova, oppure scegli un altro modello di testo.",
  "assistant.cut": "La risposta era troppo lunga, quindi manca la fine.",
  "assistant.partly": "Una parte della tua domanda non è stata capita.",
  "assistant.withoutTools":
    "Questo modello di testo non può guardare da solo nella tua libreria né proporre note e parole.",
  "assistant.selection": "Testo selezionato",
  "assistant.selection.in": "Selezionato in {app}",
  "assistant.selection.cut":
    "È stato letto solo l’inizio: è troppo lungo per l’assistente.",
  "assistant.selection.notRead":
    "Se lì è selezionato un testo, l’assistente non lo ha visto.",
  "assistant.insert": "Inserisci",
  "assistant.replace": "Sostituisci la selezione",
  "assistant.insert.blocked":
    "Questa risposta riguarda solo una parte del testo, quindi non può sostituire la selezione. Puoi copiarla.",
  "assistant.insert.changed":
    "Copiato, non incollato: ora lì è selezionato qualcos’altro. Premi {key} dove vuoi il testo.",
  "assistant.insert.selected":
    "Copiato, non incollato: lì è selezionato un testo, e verrebbe sostituito. Premi {key} dove vuoi il testo.",
  "assistant.insert.unchecked":
    "Copiato, non incollato: Sonolect non ha potuto vedere che cosa è selezionato lì. Premi {key} dove vuoi il testo.",
  "assistant.insert.failed":
    "Non è stato possibile né incollarlo né copiarlo. Salvalo come nota.",
  "assistant.copied": "Copiato",
  "assistant.save": "Salva come nota",
  "assistant.saved": "Salvato",
  "assistant.from.here": "Risposta data su questo computer.",
  "assistant.from.server": "Risposta del server {name}.",
  "assistant.from.online": "Risposta online di {name}.",
  "assistant.from.read": "Letto per questo: {names}.",
  "assistant.from.unread": "La tua libreria non è stata letta per questo.",
  "assistant.look": "Cerca nella mia libreria",
  "assistant.add.note": "Aggiungere questa nota?",
  "assistant.add.word": "Aggiungere questa parola al dizionario?",
  "assistant.add.heardAs": "al posto di «{words}»",
  "assistant.add.instead":
    "«{heard}» ora si scrive «{entry}». Se aggiungi questo, si scriverà «{word}».",
  "assistant.add.warning":
    "L’assistente ha letto testi che forse hanno scritto altri. Aggiungi questo solo se lo volevi.",
  "assistant.add.failed": "Non è stato possibile aggiungerlo.",
  "assistant.add.yes": "Sì, aggiungi",
  "assistant.add.no": "No",
  "assistant.add.declined": "Non aggiunto.",
  "assistant.added.note": "Nota aggiunta.",
  "assistant.added.word": "Aggiunta al dizionario.",
  "assistant.undo": "Annulla",
  "assistant.undo.done": "Annullato.",
  "assistant.undo.kept":
    "Nel frattempo è stato modificato o eliminato, quindi non è stato annullato nulla.",
  "assistant.undo.failed": "Non è stato possibile annullare.",
  "assistant.picture.take": "Mostra una finestra",
  "assistant.picture.take.hint":
    "Mostra la finestra dietro a questa. Vedi l’immagine prima che venga inviata.",
  "assistant.picture.app": "Immagine di {app}",
  "assistant.picture.window": "Immagine di una finestra",
  "assistant.picture.screen": "Immagine di tutto lo schermo",
  "assistant.picture.stays":
    "Accompagna la domanda e resta su questo computer.",
  "assistant.picture.goesTo": "Viene inviata a {name} con la domanda.",
  "assistant.picture.blind":
    "Questo modello di testo non può vedere immagini. Scegline uno che può, come Qwen3.5 o Gemma.",
  "assistant.picture.toScreen": "Mostra tutto lo schermo",
  "assistant.picture.toWindow": "Mostra solo la finestra",
  "assistant.picture.remove": "Togli l’immagine",
  "assistant.picture.ready": "L’immagine è pronta. Fai la tua domanda.",
  "assistant.ask.picture": "Chiedi qualcosa sull’immagine",
  "assistant.unseen.elsewhere":
    "L’assistente non ha visto il tuo schermo: questo modello di testo è in esecuzione su un altro computer.",
  "assistant.unseen.blind":
    "L’assistente non ha visto il tuo schermo: questo modello di testo non può vedere immagini.",
  "assistant.unseen.tooLong":
    "L’assistente non ha visto il tuo schermo: accanto a una domanda così lunga non c’è posto per un’immagine.",
  "assistant.unseen.failed":
    "L’assistente non ha visto il tuo schermo: non è stato possibile farne un’immagine.",
  "assistant.ready": "La risposta è pronta.",
  "assistant.ready.asks": "L’assistente vuole aggiungere qualcosa.",
  "studio.tray.listening": "Sonolect: in ascolto",
  "studio.tray.recording": "Sonolect: registrazione in corso",
  "studio.tray.working": "Sonolect: trascrizione in corso",
  "studio.tray.problem": "Sonolect: {detail}",
  "studio.tray.stopped": "Sonolect: non risponde più. Fai clic per riprovare.",
  "studio.tray.shortcutTaken": "Sonolect: un’altra app usa {keys}",
  "studio.tray.changeShortcut": "Cambia {keys} (usata da un’altra app)",
  "studio.tray.start": "Inizia a dettare",
  "studio.tray.stop": "Ferma la dettatura",
  "studio.tray.stopRecording": "Ferma la registrazione",
  "studio.tray.cancel": "Annulla la dettatura",
  "studio.tray.undoCancel": "Recupera la dettatura annullata",
  "studio.tray.retryFailed": "Riprova la dettatura non riuscita",
  "studio.tray.notes": "Apri la finestra delle note",
  "studio.tray.ask": "Chiedi all’assistente",
  "studio.tray.pasteLast": "Incolla l’ultima dettatura",
  "studio.tray.copyLast": "Copia l’ultima dettatura",
  "studio.tray.ownProgram": "Esegui {name} sulla selezione",
  "studio.tray.ownPrograms": "Esegui sulla selezione",
  "studio.tray.copied": "L’ultima dettatura è stata copiata, non incollata.",
  "studio.tray.notCopied": "Non è stato possibile copiare l’ultima dettatura.",
  "studio.tray.microphone": "Microfono",
  "studio.tray.language": "Lingua parlata",
  "studio.tray.cleanup": "Pulizia",
  "studio.tray.quiet": "Voce bassa",
  "studio.tray.spokenStart": "Avvia quando dico «{words}»",
  "studio.tray.waits": "Sonolect: in attesa di «{words}»",
  "studio.tray.more": "Altro",
  "studio.tray.freeModel": "Togli il modello vocale dalla memoria",
  "studio.tray.hideBubble": "Nascondi la bolla per un’ora",
  "studio.tray.open": "Apri Sonolect",
  "studio.tray.settings": "Impostazioni",
  "studio.tray.update": "Riavvia e aggiorna alla {version}",
  "studio.tray.quit": "Esci da Sonolect",
  "studio.sounds.title": "Suoni e musica",
  "studio.sounds.on": "Riproduci suoni durante la dettatura",
  "studio.sounds.on.effect":
    "Quando il microfono ascolta, quando un tocco lo lascia in ascolto, quando si ferma, quando annulli, quando il testo è al suo posto e quando qualcosa è andato storto. Le registrazioni fatte in Sonolect restano senza suoni.",
  "studio.sounds.volume": "Volume",
  "studio.sounds.try": "Ascolta",
  "studio.sounds.media": "Musica e altre app mentre detti",
  "studio.sounds.media.off": "Lasciale stare",
  "studio.sounds.media.off.effect": "Tutto continua a suonare.",
  "studio.sounds.media.pause": "Metti in pausa ciò che suona",
  "studio.sounds.media.pause.effect":
    "Dopo, musica e video riprendono. Funziona con i lettori che Windows conosce.",
  "studio.sounds.media.mute": "Togli l’audio alle altre app",
  "studio.sounds.media.mute.effect":
    "Continuano senza audio. Le chiamate non vengono toccate.",
  "studio.look.title": "Aspetto",
  "studio.look.hint":
    "Per questa finestra. La bolla sopra le altre app conserva il suo vetro scuro.",
  "studio.look.theme": "Tema",
  "studio.look.dark": "Scuro",
  "studio.look.light": "Chiaro",
  "studio.look.system": "Come il sistema",
  "studio.look.size": "Dimensione dei testi",
  "studio.look.size.100": "Normale",
  "studio.look.size.110": "Grande",
  "studio.look.size.125": "Molto grande",
  "studio.look.size.150": "Massima",
  "studio.bubble.place": "Dove sta la bolla",
  "studio.bubble.place.bottom": "In basso sullo schermo",
  "studio.bubble.place.top": "In alto sullo schermo",
  "studio.bubble.place.left": "Sul lato sinistro",
  "studio.bubble.place.right": "Sul lato destro",
  "studio.bubble.place.own": "Dove l’hai trascinata",
  "studio.bubble.place.hint":
    "Puoi anche trascinare la bolla. Va al bordo più vicino e conserva il suo posto su quello schermo.",
  "studio.bubble.screen": "Su quale schermo",
  "studio.bubble.screen.window": "Quello della finestra attiva",
  "studio.bubble.screen.mouse": "Quello del puntatore del mouse",
  "studio.bubble.hidden": "La bolla è nascosta fino alle {time}.",
  "studio.bubble.showAgain": "Mostrala di nuovo",
  "native.bubblePlaceNotSaved":
    "Impossibile salvare la posizione della bolla: {reason}",
  "studio.updates.title": "Aggiornamenti",
  "studio.updates.this": "Questo è Sonolect {version}.",
  "studio.updates.answered": "Ultimo controllo: {when}.",
  "studio.updates.daily": "Cerca aggiornamenti ogni giorno",
  "studio.updates.daily.effect":
    "Una volta al giorno, Sonolect chiede a GitHub la versione più recente e la scarica. Viene installata quando esci da Sonolect, mai mentre lavori. Non viene inviato nulla su di te o sulle tue registrazioni.",
  "studio.updates.look": "Cerca aggiornamenti ora",
  "studio.updates.looking": "Ricerca di una versione più recente…",
  "studio.updates.fetching": "Download della nuova versione…",
  "studio.updates.newest": "Hai la versione più recente.",
  "studio.updates.unknown":
    "Al momento GitHub non indica una versione più recente. Riprova più tardi.",
  "studio.updates.ready": "Sonolect {version} è pronto",
  "studio.updates.ready.hint":
    "Viene installato quando esci da Sonolect, oppure ora con un breve riavvio.",
  "studio.updates.ready.busy":
    "Sonolect può riavviarsi quando finisce ciò che sta facendo: una registrazione, una trascrizione, un riassunto o un audiolibro.",
  "studio.updates.notes": "Novità",
  "studio.updates.restart": "Riavvia e aggiorna",
  "studio.updates.waits": "Aggiorna alla {version}",
  "studio.updates.now": "Aggiorna ora",
  "studio.updates.now.hint":
    "Sonolect si chiude, si aggiorna e si riapre da solo.",
  "studio.updates.later": "Più tardi",
  "studio.updates.restarting":
    "Aggiornamento in corso. Sonolect si chiude e si riapre da solo.",
  "studio.updates.failed": "Sonolect {version} non è stato installato",
  "studio.updates.failed.hint":
    "L’ultimo tentativo non è riuscito e non è andato perso nulla. Riprova, oppure scarica questa versione da github.com/samhanoun/sonolect/releases.",
  "studio.updates.failed.again": "Riprova",
  "studio.updates.ask": "Sonolect può cercare aggiornamenti ogni giorno?",
  "studio.updates.ask.yes": "Sì, ogni giorno",
  "studio.updates.ask.no": "No, controllo io",
  "studio.report.title": "Rapporto sui problemi",
  "studio.report.hint":
    "Quando qualcosa va storto, questo rapporto aiuta a capire perché. Dice quando è stato avviato Sonolect, quali modelli ha caricato, quanto sono durate le dettature e quali errori ci sono stati.",
  "studio.report.private":
    "Non contiene mai ciò che detti, nomi di file, titoli di finestre o chiavi API. Non viene inviato nulla: leggilo prima, poi dallo a chi ti aiuta.",
  "studio.report.show": "Mostra il rapporto",
  "studio.report.hide": "Nascondi il rapporto",
  "studio.report.label": "Rapporto",
  "studio.report.copy": "Copia",
  "studio.report.copied": "Il rapporto è stato copiato.",
  "studio.report.notCopied": "Non è stato possibile copiare il rapporto.",
  "studio.report.save": "Salva come file",
  "studio.report.delete": "Elimina il registro",
  "studio.report.deleted": "Il registro è stato eliminato.",
  "studio.report.folder": "Apri la cartella del registro",
  "studio.happened.title": "Cosa è successo per ultimo",
  "studio.happened.dictation": "La tua ultima dettatura, {time}",
  "studio.happened.none":
    "Non è stato dettato nulla da quando Sonolect è stato avviato.",
  "studio.happened.seconds": "{seconds} s",
  "studio.happened.waited": "La tua attesa, dall’ultima parola alla fine",
  "studio.happened.step.microphone": "Il microfono si è aperto",
  "studio.happened.step.speaking": "Hai parlato",
  "studio.happened.step.lastWord": "Sonolect ha aspettato la tua ultima parola",
  "studio.happened.step.speechModel": "Il modello vocale ha scritto il resto",
  "studio.happened.step.rules":
    "Sono state applicate le tue regole e il tuo dizionario",
  "studio.happened.step.textModel": "Il modello di testo ci ha lavorato",
  "studio.happened.step.program": "Il tuo programma ci ha lavorato",
  "studio.happened.step.paste": "Il testo è stato messo al suo posto",
  "studio.happened.notices": "Gli ultimi avvisi della bolla",
  "studio.happened.notices.none": "Niente da segnalare.",
  "studio.happened.kept":
    "Sonolect lo dimentica quando si chiude. Il rapporto contiene i tempi e il tipo di ogni avviso.",
  "studio.privacy.problemLog": "Rapporto sui problemi: {reason}",
  "native.noLog": "Su questo computer non c’è nessun registro.",
  "native.logFolder": "Impossibile aprire la cartella del registro.",
  "native.logNotDeleted": "Impossibile eliminare il registro: {reason}",
  "studio.startup.title": "Sonolect in Windows",
  "studio.startup.withWindows": "Avvia con Windows",
  "studio.startup.withWindows.effect":
    "Sonolect aspetta nell’area di notifica, senza la sua finestra.",
  "studio.startup.hideBubble": "Nascondi la bolla quando condividi lo schermo",
  "studio.startup.hideBubble.effect":
    "Tu continui a vederla, come la finestra piccola delle note. Riunioni, registrazioni e schermate no. Su un Windows 10 meno recente, al loro posto compare un riquadro nero.",
  "studio.startup.words":
    "Controlla la dettatura da uno script o da un altro strumento",
  "studio.startup.words.all": "Le parole, con esempi",
  "studio.startup.words.hint":
    "Avvia di nuovo Sonolect con una di queste parole. Al resto pensa il Sonolect già aperto.",
  "studio.startup.word.toggle": "inizia o ferma una dettatura",
  "studio.startup.word.start": "inizia una dettatura",
  "studio.startup.word.stop": "la ferma e scrive il testo",
  "studio.startup.word.cancel": "la scarta",
  "studio.startup.word.pasteLast": "incolla di nuovo l’ultima dettatura",
  "studio.startup.word.copyLast": "copia l’ultima dettatura",
  "studio.startup.word.transform":
    "riscrive il testo selezionato; va bene anche il nome di una tua trasformazione",
  "studio.startup.word.language":
    "la lingua delle prossime dettature; con «next» la successiva delle tue",
  "studio.startup.word.microphone": "il microfono, con il suo nome o una parte",
  "studio.startup.word.notes": "apre la finestra delle note",
  "studio.startup.word.show": "mostra questa finestra",
  "studio.startup.word.listModels":
    "elenca i modelli vocali di questo computer",
  "studio.startup.word.listMicrophones": "elenca i microfoni",
  "studio.startup.codes":
    "Il codice di uscita è 0 quando è fatto, 1 quando non ha funzionato, 2 per una parola o un nome sconosciuti, 3 quando Sonolect non è aperto o non risponde, 4 quando non c’è una dettatura o niente da elencare.",
  "studio.startup.example.powerShell":
    "Solo con | Out-Null PowerShell aspetta e conosce il codice.",
  "studio.startup.example.autoHotkey":
    "Ctrl+Alt+D inizia o ferma una dettatura, Ctrl+Alt+F passa al francese.",
  "studio.startup.example.streamDeck":
    "Scegli l’azione Sistema, Apri e incolla questa riga in App / File.",
  "studio.startup.example.copy": "Copia l’esempio per {name}",
  "studio.startup.example.copied": "L’esempio per {name} è copiato.",
  "native.startupNotChanged":
    "Windows non ha permesso a Sonolect di cambiare ciò che si avvia insieme al sistema.",
  "native.startupOnlyWindows":
    "Per ora l’avvio insieme al computer funziona solo su Windows.",
  "native.bubbleSharingNotChanged":
    "Windows non ha permesso a Sonolect di cambiare chi vede la bolla.",
  "bubble.cleanup.changed": "Non ripulito: il modello ha cambiato il senso.",
  "bubble.cleanup.failed": "Non ripulito: il modello di testo non ha risposto.",
  "bubble.cleanup.loading":
    "Non ancora ripulito: il modello di testo si sta caricando.",
  "bubble.cleanup.notTranslated": "Non tradotto: questo è ciò che hai detto.",
  "bubble.cleanup.slow": "Non ripulito: il modello ci ha messo troppo.",
  "studio.cleanup.title": "Pulizia delle dettature",
  "studio.cleanup.hint":
    "Un modello di testo toglie esitazioni e ripetizioni e corregge la punteggiatura, prima che il testo venga incollato. Non risponde mai a ciò che dici.",
  "studio.cleanup.said": "Tu dici:",
  "studio.cleanup.example":
    "allora ehm penso che il il gruppo debba vedersi lunedì, no, martedì, e portare i i disegni",
  "studio.cleanup.off": "Disattivata",
  "studio.cleanup.off.effect": "Solo le regole di scrittura fisse.",
  "studio.cleanup.off.example":
    "Allora penso che il gruppo debba vedersi lunedì, no, martedì, e portare i disegni.",
  "studio.cleanup.light": "Leggera",
  "studio.cleanup.light.effect": "Le tue parole, senza gli inciampi.",
  "studio.cleanup.light.example":
    "Penso che il gruppo debba vedersi martedì, e portare i disegni.",
  "studio.cleanup.medium": "Media",
  "studio.cleanup.medium.effect": "Anche le frasi goffe diventano scorrevoli.",
  "studio.cleanup.medium.example":
    "Penso che il gruppo debba vedersi martedì e portare i disegni.",
  "studio.cleanup.strong": "Forte",
  "studio.cleanup.strong.effect": "Riscritto, breve e chiaro.",
  "studio.cleanup.strong.example": "Il gruppo si vede martedì con i disegni.",
  "studio.cleanup.needsModel":
    "Per questo serve un modello di testo, e non ne hai ancora scelto uno. Fino ad allora, le dettature seguono solo le regole di scrittura.",
  "studio.cleanup.try": "Prova",
  "studio.cleanup.try.said": "Che cosa dici",
  "studio.cleanup.try.result": "Che cosa viene incollato",
  "studio.cleanup.try.took": "Fatto dal modello in {time}.",
  "studio.cleanup.why.skipped":
    "Nulla da ripulire: a questo testo bastano le regole di scrittura.",
  "studio.cleanup.why.loading":
    "Il modello si sta ancora caricando. Questo è il testo delle regole di scrittura.",
  "studio.cleanup.why.slow":
    "Il modello ci ha messo troppo. Questo è il testo delle regole di scrittura.",
  "studio.cleanup.why.cancelled":
    "Annullato. Questo è il testo delle regole di scrittura.",
  "studio.cleanup.why.failed":
    "Il modello non ha risposto. Questo è il testo delle regole di scrittura.",
  "studio.cleanup.why.changed":
    "Il modello ha cambiato ciò che hai detto, quindi il suo testo non è stato usato. Questo è il testo delle regole di scrittura.",
  "studio.cleanup.limits": "Tempo e lingue",
  "studio.cleanup.translation": "Traduzione",
  "studio.cleanup.seconds": "Attesa massima per una dettatura breve",
  "studio.cleanup.seconds.hint":
    "Quando il tempo è scaduto, il testo viene incollato senza pulizia. Le dettature lunghe hanno un po’ più di tempo, quelle molto brevi non aspettano affatto.",
  "studio.cleanup.translate": "Traduci le mie dettature in",
  "studio.cleanup.translate.no": "Non tradurre",
  "studio.cleanup.translate.needsModel":
    "Senza un modello di testo non viene tradotto nulla.",
  "studio.cleanup.translateWith": "Chi traduce",
  "studio.cleanup.translateWith.text": "Il modello di testo",
  "studio.cleanup.translateWith.speech": "Il modello vocale",
  "studio.cleanup.translateWith.speech.effect":
    "Scrive in inglese quello che dici, senza modello di testo. Sbaglia più spesso. «Trascrivi di nuovo», nella libreria, ti restituisce le tue parole.",
  "studio.cleanup.translateWith.speech.notKept":
    "Scrive in inglese quello che dici, senza modello di testo. Sbaglia più spesso. Le tue parole non restano, perché l’audio di una dettatura non viene conservato.",
  "studio.cleanup.translateWith.unable":
    "Il modello vocale in uso non può tradurre. Questi possono: {models}.",
  "studio.cleanup.translateWith.untilThen":
    "Fino ad allora traduce il modello di testo.",
  "studio.cleanup.translateWith.nobody":
    "Fino ad allora non viene tradotto nulla.",
  "studio.cleanup.translateWith.service.text":
    "Il servizio vocale in uso non traduce. Ci pensa il modello di testo.",
  "studio.cleanup.translateWith.service.nobody":
    "Il servizio vocale in uso non traduce. Serve un modello di testo o un modello vocale su questo computer.",
  "studio.cleanup.languages.all": "Lingue: tutte",
  "studio.cleanup.languages.some": "Lingue: {languages}",
  "studio.cleanup.languages.hint":
    "Ripulisci solo le dettature in queste lingue. Se non ne scegli nessuna, valgono tutte.",
  "studio.textModel.title": "Modello di testo",
  "studio.textModel.hint":
    "Si occupa della pulizia, delle trasformazioni e dei riassunti. Con Ollama il testo resta su questo computer, a meno che il modello non sia indicato come «funziona online».",
  "studio.textModel.source": "Dove funziona",
  "studio.textModel.source.ollama": "Su questo computer, con Ollama",
  "studio.textModel.source.server":
    "Un altro server locale (LM Studio, llama.cpp)",
  "studio.textModel.source.openrouter": "Online, con OpenRouter",
  "studio.textModel.source.opencode": "Online, con OpenCode Zen",
  "studio.textModel.model": "Modello",
  "studio.textModel.choose": "Scegli un modello",
  "studio.textModel.runsOnline": "funziona online",
  "studio.textModel.none":
    "Scegli prima un modello di testo nelle impostazioni.",
  "studio.textModel.looking": "Ricerca del modello di testo…",
  "studio.textModel.loading":
    "Caricamento del modello. La prima volta può richiedere un minuto o due.",
  "studio.textModel.running":
    "In funzione su {address}. Il modello si carica quando serve.",
  "studio.textModel.ready": "Pronto: il modello è in memoria.",
  "studio.textModel.partlyOnCard":
    "Il modello è in memoria, ma solo una parte ({percent}%) entra nella scheda grafica. Uno più piccolo è più veloce.",
  "studio.textModel.stopped": "Ollama è installato, ma non è in funzione.",
  "studio.textModel.notInstalled":
    "Ollama non è su questo computer. È gratuito: installalo da ollama.com, poi controlla di nuovo.",
  "studio.textModel.noServer": "A questo indirizzo non risponde nessun server.",
  "studio.textModel.noAddress": "Inserisci l’indirizzo del server.",
  "studio.textModel.noModels":
    "Non c’è ancora un modello di testo. Aggiungine uno qui sotto.",
  "studio.textModel.gone":
    "Il modello che hai scelto non c’è più. Scegline un altro.",
  "studio.textModel.start": "Avvia Ollama",
  "studio.textModel.look": "Controlla di nuovo",
  "studio.textModel.unload": "Libera la memoria",
  "studio.textModel.keep": "Dopo l’uso, tieni il modello in memoria per",
  "studio.textModel.address": "Indirizzo",
  "studio.textModel.address.hint":
    "LM Studio di solito si trova su http://127.0.0.1:1234 e llama.cpp su http://127.0.0.1:8080. Con «Solo locale» è consentito soltanto questo computer.",
  "studio.textModel.connect": "Collega",
  "studio.textModel.online.sends":
    "Il testo delle tue dettature viene inviato a questo servizio.",
  "studio.textModel.online.blocked":
    "«Solo locale» è attivo, quindi non viene inviato nulla e questo modello non viene usato.",
  "studio.textModel.unencrypted":
    "La connessione a questo server non è crittografata: altre persone nella tua rete potrebbero leggere il testo.",
  "studio.textModel.loadList": "Carica l’elenco",
  "studio.textModel.noKey":
    "Salva prima una chiave per {provider} nella pagina «Modelli e voci», in «Servizi in rete».",
  "studio.textModel.more": "Aggiungi un modello piccolo",
  "studio.textModel.more.hint":
    "Si possono usare gratis, anche per lavoro, e parlano molte lingue. I più piccoli rispondono più in fretta e occupano meno memoria.",
  "studio.textModel.download": "Scarica",
  "studio.textModel.download.name": "Scarica {model}",
  "studio.textModel.downloading": "Download di {model}",
  "studio.styles.title": "Stili per app",
  "studio.styles.hint":
    "Una chat non si scrive come un’e-mail. Scegli dove ripulire le dettature e con quale tono.",
  "studio.styles.chat": "Chat",
  "studio.styles.chat.examples": "Slack, WhatsApp, Discord, Teams",
  "studio.styles.email": "E-mail",
  "studio.styles.email.examples": "Outlook, Gmail, Thunderbird",
  "studio.styles.documents": "Documenti",
  "studio.styles.documents.examples": "Word, Notion, Obsidian, Google Docs",
  "studio.styles.code": "Codice e terminali",
  "studio.styles.code.examples": "VS Code, Cursor, Windows Terminal",
  "studio.styles.rest": "Tutto il resto",
  "studio.styles.rest.examples": "App non conosciute",
  "studio.styles.tone": "Tono",
  "studio.styles.tone.asSpoken": "Come parli",
  "studio.styles.tone.casual": "Informale",
  "studio.styles.tone.neutral": "Neutro",
  "studio.styles.tone.formal": "Formale",
  "studio.styles.note": "Chiedi anche",
  "studio.styles.note.placeholder": "Dai sempre del Lei",
  "studio.styles.apps": "Altre app e siti web",
  "studio.styles.apps.hint": "Metti un’app in uno dei gruppi qui sopra.",
  "studio.styles.apps.kind": "Gruppo di {app}",
  "studio.styles.apps.match":
    "Programma, o parole del titolo della sua finestra",
  "studio.styles.apps.placeholder": "app.exe o Intranet",
  "studio.styles.apps.add": "Aggiungi",
  "studio.styles.apps.last": "Aggiungi l’app che ho appena usato",
  "studio.styles.apps.none": "Non è stata ancora usata nessun’altra app.",
  "studio.styles.apps.added": "{app} è stata aggiunta. Scegli il suo gruppo.",
  "studio.styles.apps.already": "{app} è già nell’elenco.",
  "studio.styles.apps.remove": "Rimuovi {app}",
  "studio.styles.apps.removed": "{app} è stata rimossa.",
  "studio.transforms.hint":
    "Fai riscrivere un testo: più chiaro, più breve, con un altro tono o in un’altra lingua.",
  "studio.transforms.try": "Riscrivi un testo",
  "studio.transforms.which": "Che cosa fare con il testo",
  "studio.transforms.language": "Traduci in",
  "studio.transforms.text": "Il tuo testo",
  "studio.transforms.text.placeholder": "Scrivi o incolla un testo",
  "studio.transforms.result": "Nuovo testo",
  "studio.transforms.run": "Riscrivi",
  "studio.transforms.again": "Continua con questo testo",
  "studio.transforms.copied": "Il nuovo testo è stato copiato.",
  "studio.transforms.part": "Parte {part} di {all}…",
  "studio.transforms.shortcuts": "Scorciatoie",
  "studio.transforms.shortcuts.hint":
    "Seleziona un testo in qualsiasi app e premi la scorciatoia: il nuovo testo ne prende il posto. Una risposta, invece, viene copiata.",
  "studio.transforms.polish": "Migliora",
  "studio.transforms.polish.effect": "Chiaro e corretto, con il tuo tono.",
  "studio.transforms.shorter": "Accorcia",
  "studio.transforms.shorter.effect": "Circa la metà.",
  "studio.transforms.longer": "Allunga",
  "studio.transforms.longer.effect": "Gli appunti diventano frasi complete.",
  "studio.transforms.formal": "Formale",
  "studio.transforms.formal.effect": "Cortese, per il lavoro.",
  "studio.transforms.friendly": "Amichevole",
  "studio.transforms.friendly.effect": "Caloroso e informale.",
  "studio.transforms.spelling": "Solo ortografia",
  "studio.transforms.spelling.effect":
    "Corregge gli errori, conserva le tue parole.",
  "studio.transforms.list": "Elenco puntato",
  "studio.transforms.list.effect": "Un punto breve per riga.",
  "studio.transforms.translate": "Traduci",
  "studio.transforms.translate.effect": "Nella lingua che scegli.",
  "studio.transforms.reply": "Rispondi",
  "studio.transforms.reply.effect":
    "Prepara la bozza di risposta a un messaggio.",
  "studio.transforms.own": "Le tue trasformazioni",
  "studio.transforms.own.hint":
    "Di’ con parole tue che cosa deve succedere a un testo.",
  "studio.transforms.own.add": "Nuova trasformazione",
  "studio.transforms.own.name": "Nome",
  "studio.transforms.own.prompt": "Che cosa fare con il testo",
  "studio.transforms.own.prompt.placeholder":
    "Trasformalo in un messaggio per un cliente che non sa nulla di informatica.",
  "studio.transforms.own.save": "Salva",
  "studio.transforms.own.saved": "{name} è stata salvata.",
  "studio.transforms.own.edit": "Modifica {name}",
  "studio.transforms.own.delete": "Elimina {name}",
  "studio.transforms.own.deleted": "{name} è stata eliminata.",
  "studio.transforms.fault.empty": "Non c’è nessun testo da riscrivere.",
  "studio.transforms.fault.terminal":
    "I testi in un terminale non vengono riscritti: ciò che si incolla lì potrebbe essere eseguito.",
  "studio.transforms.fault.tooLong":
    "Questo testo è troppo lungo. Prova con una parte.",
  "studio.transforms.fault.unknown": "Questa trasformazione non esiste più.",
  "studio.transforms.fault.noAnswer":
    "Il modello non ha restituito alcun testo. Riprova.",
  "studio.transforms.fault.cut":
    "Il modello non ha finito il suo testo. Prova con uno più breve.",
  "studio.transforms.fault.changed":
    "Il modello ha scritto altro, quindi il tuo testo resta com’è.",
  "studio.summary.title": "Riassunto",
  "studio.summary.hint":
    "Il modello di testo legge la trascrizione e annota ciò che conta.",
  "studio.summary.template": "Tipo di registrazione",
  "studio.summary.template.general": "Generale",
  "studio.summary.template.meeting": "Riunione",
  "studio.summary.template.lecture": "Lezione",
  "studio.summary.template.interview": "Intervista",
  "studio.summary.template.tasks": "Solo attività",
  "studio.summary.sameLanguage": "Come la trascrizione",
  "studio.summary.create": "Riassumi",
  "studio.summary.again": "Riassumi di nuovo",
  "studio.summary.part": "Parte {part} di {all}…",
  "studio.translation.title": "Traduci la trascrizione",
  "studio.translation.hint":
    "Il modello di testo la traduce parte per parte. I tempi e i parlanti restano.",
  "studio.translation.done": "Tradotto in {language}.",
  "studio.translation.failed.one":
    "{count} parte resta com’era: il modello non ci è riuscito.",
  "studio.translation.failed.other":
    "{count} parti restano com’erano: il modello non ci è riuscito.",
  "studio.translation.already":
    "Questa trascrizione è già in quella lingua: {language}.",
  "studio.translation.stopped": "Interrotto. La trascrizione è com’era.",
  "studio.translation.edited":
    "Nel frattempo la trascrizione è cambiata, quindi la traduzione non è stata inserita. Avviala di nuovo.",
  "studio.translation.original": "Torna all’originale",
  "studio.translation.save": "Salva accanto all’originale",
  "studio.translation.saved":
    "La traduzione è nella tua libreria, accanto all’originale.",
  "studio.translation.savedTitle": "{title} ({language})",
  "studio.summary.nothing":
    "In questa trascrizione non c’è nulla da riassumere.",
  "studio.summary.check":
    "Scritto da un modello di testo. Confronta nomi, numeri e decisioni con la trascrizione.",
  "studio.summary.tooLong":
    "È stata letta solo la prima parte di questa trascrizione molto lunga.",
  "studio.summary.insert": "Aggiungi alla trascrizione",
  "studio.summary.inserted": "Il riassunto è nella trascrizione.",
  "studio.summary.copied": "Il riassunto è stato copiato.",
  "studio.summary.section.summary": "Riassunto",
  "studio.summary.section.points": "Punti principali",
  "studio.summary.section.decisions": "Decisioni",
  "studio.summary.section.tasks": "Attività",
  "studio.summary.section.questions": "Domande aperte",
  "studio.summary.older":
    "Da allora il testo è cambiato. Riassumilo di nuovo per aggiornare.",
  "studio.summary.notKept":
    "Salva il testo nella libreria per conservare il riassunto.",
  "studio.summary.remove": "Rimuovi",
  "studio.summary.confirmRemove":
    "Rimuovere questo riassunto? Il testo resta e puoi riassumerlo di nuovo.",
  "studio.summary.removed": "Il riassunto è stato rimosso.",
  "studio.summary.listen": "Ascolta da {time}",
  "studio.summary.ask": "Fai una domanda su questo testo",
  "studio.summary.own": "I tuoi modelli",
  "studio.summary.templates": "I tuoi modelli di riassunto",
  "studio.summary.templates.hint":
    "Indica quali titoli ha un riassunto e che cosa conta per te. Il modello si sceglie quando riassumi.",
  "studio.summary.templates.add": "Nuovo modello",
  "studio.summary.templates.headings": "Titoli, uno per riga",
  "studio.summary.templates.headings.example":
    "Decisioni\nRischi\nProssimi passi",
  "studio.summary.templates.ready": "Titoli da aggiungere",
  "studio.summary.templates.headings.hint":
    "Al massimo {most}. Ciò che sta sotto «Attività» si può spuntare in seguito.",
  "studio.summary.templates.wish": "Che cosa conta per te",
  "studio.summary.templates.wish.example":
    "Per esempio: indicare prima il cliente ed essere breve.",
  "studio.words.summaries": "verbale, riunione, resoconto, titoli, IA",
  "studio.words.sound":
    "audio, spazio su disco, eliminare, conservazione, solo testo",
  "assistant.about": "Su «{title}»",
  "assistant.about.untitled": "Su questo testo",
  "assistant.about.cut":
    "Questo testo è lungo. Vengono lette le parti più vicine alla tua domanda.",
  "assistant.ask.about": "Chiedi qualcosa su questo testo",
  "native.attemptStopped": "Interrotto. Il testo resta com’era.",
  "native.attemptRunning":
    "Questa registrazione è già in fase di trascrizione.",
  "native.notInTrash": "Non è più nel cestino.",
  "native.tagNeedsName": "Dai un nome a questa etichetta.",
  "native.summaryTooLong":
    "Questo riassunto è troppo lungo per essere salvato.",
  "native.textCancelled": "Annullato.",
  "native.textTooSlow": "Il modello di testo ci ha messo troppo.",
  "native.textNoAnswer":
    "Il server del modello di testo non risponde. Controlla che sia in funzione.",
  "native.textBadAnswer":
    "Il server del modello di testo ha dato una risposta illeggibile.",
  "native.textLocalOnly":
    "«Solo locale» è attivo. Questo modello di testo funziona su un altro computer, quindi non è stato inviato nulla.",
  "native.textAddress":
    "Inserisci l’indirizzo del server, per esempio http://127.0.0.1:1234.",
  "native.textEncrypted":
    "Usa un indirizzo https: su Internet altri potrebbero leggere ciò che invii.",
  "native.textChooseModel": "Scegli prima un modello di testo.",
  "native.textConnection":
    "Non è stato possibile preparare la connessione al modello di testo.",
  "native.textRefusedWhy":
    "Il server del modello di testo ha rifiutato: {reason}",
  "native.textRefused":
    "Il server del modello di testo ha rifiutato la richiesta.",
  "native.textStopped":
    "Il modello di testo si è fermato a metà della risposta.",
  "native.textStays":
    "Questo modello di testo funziona su un altro computer, quindi non è stato inviato nulla della tua libreria.",
  "native.notesWindow": "Impossibile aprire la finestra delle note.",
  "native.link": "Impossibile aprire il link.",
  "native.assistantWindow":
    "Non è stato possibile aprire la finestra dell’assistente.",
  "native.textModelGone":
    "Questo modello di testo non è più installato. Scegline un altro.",
  "native.textTooLong": "Questo testo è troppo lungo per il modello di testo.",
  "native.textOllamaOnly":
    "I modelli si possono aggiungere solo all’Ollama di questo computer.",
  "native.textNoOllama": "Ollama non è installato su questo computer.",
  "native.textOllamaStart":
    "Non è stato possibile avviare Ollama. Aprilo tu, poi controlla di nuovo.",
  // What the native side says only when something is wrong inside
  "native.localOnly":
    "«Solo locale» è attivo. Scegli l’elaborazione nel cloud prima di inviare audio o testo online.",
  "native.invalidRequest": "Richiesta al fornitore non valida.",
  "native.settingsOnly": "Questo si cambia nelle impostazioni.",
  "native.calendarNotRead": "Non è stato possibile leggere il calendario.",
  "native.calendarGone":
    "Il file di calendario non c’è più. Sceglilo di nuovo.",
  "native.calendarFormat": "Questo non è un calendario in formato .ics.",
  "native.calendarTooLarge": "Il calendario è troppo grande.",
  "native.calendarNoAnswer": "Il calendario non ha risposto.",
  "native.calendarRefused":
    "Il calendario ha rifiutato l’indirizzo (HTTP {status}).",
  "native.calendarAddress":
    "Inserisci un indirizzo che inizia con https:// o webcal://.",
  "native.calendarLocalOnly":
    "L’indirizzo di un calendario viene letto online, e «Solo locale» è attivo. Scegli invece un file, oppure disattiva «Solo locale».",
  "native.notStarted": "L’app non è ancora avviata.",
  "native.mainWindowMissing": "Manca la finestra principale",
  "native.bubbleMissing": "Manca la finestra della bolla di dettatura",
  "native.bubbleNotMoved": "Windows non ha spostato la bolla.",
  "native.bubbleNoScreen": "Non c’è uno schermo per la bolla.",
  "native.bubbleNotFound": "Impossibile trovare la bolla.",
  "native.themeNotSaved": "Impossibile salvare il tema: {reason}",
  "native.logInUse": "Non è stato possibile eliminare il registro: è in uso",
  "native.audioNotBytes":
    "La registrazione non è stata inviata come dati audio.",
  "native.audioNotBinary": "Invia la registrazione come audio binario.",
  "native.audioFormat": "Formato audio non valido.",
  "native.recordingNotUpdated":
    "Impossibile aggiornare la registrazione: {reason}",
  "native.compressedShorter":
    "L’audio compresso è più corto della registrazione.",
  "native.speechLock": "Il blocco del motore vocale non è riuscito",
  "native.speechSegment": "Manca un segmento vocale",
  "native.dictationOutcome": "Esito sconosciuto di una dettatura.",
  "native.invalidNoteId": "ID della nota non valido.",
  "studio.transforms.shortcuts.set": "Imposta una scorciatoia",
  "studio.transforms.shortcuts.setFor": "Imposta una scorciatoia ({name})",
  "studio.shortcuts.sheetRewrite": "Riscrivi il testo selezionato, in ogni app",
  "bubble.phase.rewriting": "Riscrittura",
  "bubble.phase.notRewritten": "Riscrittura non riuscita",
  "bubble.rewrite.nothing":
    "Seleziona prima un testo, poi premi la scorciatoia.",
  "bubble.rewrite.here":
    "La scorciatoia funziona nelle altre app. In Sonolect, usa la pagina Trasformazioni.",
  "bubble.phase.cancelled": "Annullata",
  "bubble.bringBack": "Recupera",
  "bubble.last.none": "Non c’è ancora nessuna dettatura da incollare.",
  "bubble.preparingCard": "Preparazione unica della scheda grafica",
  "bubble.last.here":
    "Metti il cursore nell’app in cui va il testo, poi premi di nuovo la scorciatoia.",
  "bubble.tryAgain": "Riprova",
  "bubble.failed.none": "Nessuna dettatura è fallita.",
  "bubble.cancelled.none": "Non c’è nessuna dettatura annullata da recuperare.",
  "bubble.snippet.nothingCopied":
    "Non hai copiato nulla che il frammento possa usare.",
  "studio.setup.title": "La tua configurazione",
  "studio.setup.hint":
    "Salva in un solo file parole, frammenti, regole di scrittura, trasformazioni, scorciatoie, impostazioni e l’aspetto di Sonolect, e caricalo su un altro computer. Non contiene registrazioni, chiavi API, il tuo nome né l’indirizzo del tuo modello di testo.",
  "studio.setup.save": "Salva la mia configurazione",
  "studio.setup.load": "Carica una configurazione",
  "studio.setup.changes": "Che cosa cambia qui con {name}",
  "studio.setup.words": "Dizionario",
  "studio.setup.snippets": "Frammenti",
  "studio.setup.writing": "Regole di scrittura e stili",
  "studio.setup.writing.effect":
    "Punteggiatura, numeri, pulizia e tono per ogni tipo di app.",
  "studio.setup.transforms": "Trasformazioni",
  "studio.setup.transforms.effect":
    "Le tue si aggiungono a quelle già presenti qui.",
  "studio.setup.shortcuts": "Scorciatoie",
  "studio.setup.shortcuts.effect":
    "Sostituiscono le scorciatoie di questo computer.",
  "studio.setup.switches": "Dettatura, inserimento e suoni",
  "studio.setup.look.theme": "Tema: {name}",
  "studio.setup.look.size": "Dimensione dei testi: {name}",
  "studio.setup.switches.effect":
    "Come inizia una dettatura, dove va, regole per le app, suoni e lingue.",
  "studio.setup.warnEnter":
    "Con questo file Sonolect preme Invio dopo alcune dettature. Questo può inviare un messaggio o eseguire un comando.",
  "studio.setup.prompts.one":
    "{count} istruzione per il modello di testo: leggila prima",
  "studio.setup.prompts.other":
    "{count} istruzioni per il modello di testo: leggile prima",
  "studio.setup.take": "Carica questi elementi",
  "studio.setup.loaded": "La tua configurazione è stata caricata.",
  "studio.setup.undo": "Annulla",
  "studio.setup.undone": "Tutto è come prima.",
  "studio.setup.nothing": "Tutto il contenuto di questo file è già qui.",
  "studio.setup.unknown": "{name} non è una configurazione di Sonolect.",
  "studio.setup.newer":
    "Questo file è stato salvato da una versione più recente di Sonolect. Aggiorna prima Sonolect qui.",
  "studio.setup.tooLarge":
    "Questo file è troppo grande per essere una configurazione.",
  "studio.setup.see": "Vedi che cosa contiene",
  "studio.setup.was": "Prima: {text}",
  "studio.setup.warnMethod":
    "Questo file decide come il testo arriva in alcune app. In un editor con un terminale, più righe possono quindi essere eseguite come comandi.",
  "studio.setup.rule": "Incolla con: {method}\nPoi premi: {enter}",
  "studio.rules.codeNames": "Scrivi nomi per il codice",
  "studio.rules.codeNames.effect":
    "«Camel case user name» diventa userName e «main punto tsx» main.tsx. Anche snake, pascal, kebab e constant case. In un editor di codice, «menziona main punto tsx» diventa @main.tsx.",
  "studio.group.microphone.hint":
    "Quale microfono ascolta, quando inizia e finisce, e che cosa senti nel frattempo.",
  "studio.group.languages": "Lingue",
  "studio.group.languages.hint":
    "Le lingue che parli e quella in cui viene scritto il testo.",
  "studio.group.shortcuts.hint": "I tasti che funzionano in ogni app.",
  "studio.group.model": "Modello vocale",
  "studio.group.model.hint": "Che cosa trasforma la tua voce in testo.",
  "studio.group.writing": "Scrittura",
  "studio.group.writing.hint":
    "Maiuscole, punteggiatura, elenchi e numeri: regole fisse, senza modello di testo.",
  "studio.group.cleanup": "Pulizia con l’IA",
  "studio.group.cleanup.hint":
    "Un modello di testo rivede la dettatura prima di incollarla, se lo desideri.",
  "studio.group.paste": "Incolla",
  "studio.group.paste.hint":
    "Come le tue parole arrivano nell’app in cui scrivi.",
  "studio.group.bubble": "Bolla",
  "studio.group.bubble.hint": "Che cosa vedi sullo schermo mentre parli.",
  "studio.group.calls": "Chiamate e riassunti",
  "studio.group.calls.hint":
    "Per quanto tempo viene registrata una chiamata, il calendario che le dà il nome e come appare il riassunto.",
  "studio.group.assistant.hint":
    "Che cosa puoi chiedere a voce e che cosa può leggere per rispondere.",
  "studio.group.connect": "Connessioni",
  "studio.group.connect.hint":
    "Altri programmi che leggono le tue note, modificano i tuoi testi o avviano una dettatura.",
  "studio.group.look.hint":
    "Chiaro o scuro, la dimensione dei testi e la lingua di Sonolect.",
  "studio.group.system": "Sistema",
  "studio.group.system.hint":
    "Come Sonolect si avvia, resta aggiornato e ti segue su un altro dispositivo.",
  "studio.group.help": "Aiuto",
  "studio.group.help.hint":
    "I primi passi da rifare e un rapporto per quando qualcosa va storto.",
  "studio.group.privacy": "Privacy e dati",
  "studio.group.privacy.hint":
    "Che cosa resta su questo computer, e che cosa può andare online.",
  "studio.group.sonolect": "Sonolect",
  "studio.sidebar.dictate": "Detta",
  "studio.sidebar.search": "Cerca",
  "studio.sidebar.hideNames": "Mostra solo le icone",
  "studio.sidebar.showNames": "Mostra i nomi",
  "studio.words.home": "panoramica, inizio",
  "studio.words.speech":
    "sintesi vocale, leggere, ascoltare, libro, documento, PDF",
  "studio.settings.groups": "Sezioni delle impostazioni",
  "studio.settings.path": "La dettatura, passo per passo",
  "studio.settings.tools": "Altri strumenti",
  "studio.group.microphone": "Microfono e ascolto",
  "studio.settings.search": "Cerca nelle impostazioni",
  "studio.settings.search.placeholder": "Cerca…",
  "studio.settings.search.clear": "Cancella la ricerca",
  "studio.settings.search.none": "Nessuna impostazione per «{query}».",
  "studio.settings.search.found.one": "{count} impostazione",
  "studio.settings.search.found.other": "{count} impostazioni",
  "studio.settings.onlineTitle": "Su questo computer o online",
  "studio.settings.ownLanguage": "Lingua di Sonolect",
  "studio.words.languages":
    "multilingue, italiano, inglese, parlare, automatico",
  "studio.words.translate":
    "traduzione, lingua straniera, in inglese, modello vocale",
  "studio.words.silence":
    "arresto automatico, pausa, silenzio, limite di tempo",
  "studio.words.script":
    "riga di comando, terminale, PowerShell, AutoHotkey, Stream Deck, codice di uscita",
  "studio.words.paste": "inserire, scrivere, appunti, copiare, campo di testo",
  "studio.words.appRules": "eccezioni, terminale, editor, per app",
  "studio.words.bubble":
    "sovrapposizione, finestra mobile, indicatore, pillola",
  "studio.words.sounds": "bip, rumore, volume, muto, segnale",
  "studio.words.microphone":
    "mic, ingresso, cuffie, dispositivo di registrazione, livello",
  "studio.words.quiet": "sussurrare, sussurro, parlare piano",
  "studio.words.spokenStart":
    "parola di attivazione, attivazione vocale, mani libere, hey, senza tasto",
  "studio.words.memory":
    "RAM, VRAM, scaricare, liberare la memoria, memoria grafica",
  "studio.words.notesWindow":
    "note, blocco note, finestra piccola, appunti, promemoria",
  "studio.words.shortcuts":
    "tasti, tastiera, combinazione, pulsante del mouse, tenere premuto",
  "studio.words.holdTime": "ritardo, durata, millisecondi, sensibilità",
  "studio.words.model":
    "riconoscimento vocale, trascrizione, precisione, velocità, download, Whisper, Parakeet, NVIDIA",
  "studio.words.graphics":
    "scheda grafica, scheda video, GPU, processore, CPU, velocità",
  "studio.words.cleanup":
    "IA, riscrivere, correggere, ripulire, grammatica, esitazioni, intercalari, scrittura e pulizia",
  "studio.words.textModel": "IA, LLM, Ollama, LM Studio, OpenRouter",
  "studio.words.aiTools":
    "MCP, assistente, Claude, Cursor, accesso, Strumenti di IA e dispositivi",
  "studio.words.assistant": "chiedere, domanda, risposta, IA, chat, agente",
  "studio.words.online": "cloud, internet, offline, locale, privacy",
  "studio.words.recordings":
    "conservazione, cronologia, archiviazione, spazio su disco, eliminare",
  "studio.words.setup":
    "copia di sicurezza, backup, esportare, importare, trasferire, altro computer",
  "studio.words.look":
    "aspetto, scuro, chiaro, notte, giorno, carattere, zoom, dimensione",
  "studio.words.updates": "versione, nuovo, novità, aggiornamento",
  "studio.words.report":
    "registro, errore, arresto anomalo, assistenza, diagnostica, lento, avvisi",
  "studio.words.interface":
    "traduzione, italiano, inglese, lingua di visualizzazione",
  "studio.firstRun.card": "Primi passi",
  "studio.firstRun.card.hint":
    "Lingua, modello vocale, microfono e scorciatoia, uno dopo l’altro, e una prima dettatura per provarli.",
  "studio.firstRun.waits": "I primi passi non sono ancora completati.",
  "studio.palette.last": "Usati per ultimi",
  "studio.palette.actions": "Azioni",
  "studio.palette.pages": "Pagine",
  "studio.palette.best": "Migliori corrispondenze",
  "studio.palette.words": "Parole e frammenti",
  "studio.palette.recordings": "Registrazioni",
  "studio.palette.choice": "{name}: {value}",
  "studio.palette.changed": "{name}: {value}",
  "studio.palette.now": "In uso",
  "studio.palette.quiet.on": "Attiva",
  "studio.palette.quiet.off": "Disattivata",
  "studio.palette.moreModels": "Altri modelli",
  "studio.palette.export": "Esporta il testo aperto",
  "studio.palette.export.words": "salva come file, scarica, trascrizione",
  "studio.palette.back": "Indietro",
  "studio.palette.move": "scegli",
  "studio.palette.run": "apri",
  "studio.palette.esc": "Esc",
  "studio.palette.found.one": "{count} risultato",
  "studio.palette.found.other": "{count} risultati",
  "studio.palette.foundMore": "I {count} risultati migliori",
  "studio.palette.copied": "L’ultima dettatura è stata copiata.",
  "studio.palette.dictate.words":
    "registrare, registrazione, iniziare, fermare, voce",
  "studio.palette.ask.words": "domanda, risposta, voce, IA, chat",
  "studio.palette.askTyping": "Scrivi una domanda all’assistente",
  "studio.palette.paste.words": "di nuovo, inserire, appunti",
  "studio.palette.paste.where": "nell’app usata prima",
  "studio.palette.undoCancel.words": "annullare, recuperare, esc",
  "studio.palette.retryFailed.words": "ripetere, ancora, errore",
  "studio.palette.import.words": "Importa parole",
  "studio.palette.import.snippets": "Importa frammenti",
  "studio.palette.import.transcripts": "Importa trascrizioni",
  "studio.palette.import.notes": "Aggiungi una cartella di note",
  "studio.palette.import.words.also":
    "file aprire csv json srt vtt txt elenco Wispr Flow OpenWhispr OpenFlow Otter Obsidian Markdown md",
  "studio.palette.cleanupNeedsModel":
    "Per la pulizia serve un modello di testo. Puoi sceglierne uno qui.",
  "studio.palette.setting": "Impostazione",
  "studio.firstRun.later": "Finisci più tardi",
  "studio.firstRun.later.toast":
    "Puoi continuare in qualsiasi momento nelle impostazioni, in «Aiuto».",
  "studio.firstRun.done": "fatto",
  "studio.firstRun.percent": "{progress}%",
  "studio.firstRun.next": "Continua",
  "studio.firstRun.skip": "Salta per ora",
  "studio.firstRun.finish": "Inizia a usare Sonolect",
  "studio.firstRun.open": "Segui i primi passi",
  "studio.firstRun.again": "Seguili di nuovo",
  "studio.firstRun.resume": "Continua ({done} di {all} completati)",
  "studio.firstRun.language.name": "Lingue",
  "studio.firstRun.language.title": "Quali lingue usi?",
  "studio.firstRun.language.text":
    "Puoi cambiare entrambe in qualsiasi momento.",
  "studio.firstRun.language.interface": "Lingua di Sonolect",
  "studio.firstRun.language.spoken": "Lingue in cui detto",
  "studio.firstRun.language.single":
    "Sonolect riconosce solo {language}. È il modo più veloce e più affidabile.",
  "studio.firstRun.language.several":
    "Sonolect capisce da solo quale di queste lingue stai parlando, anche quando cambi dopo una breve pausa.",
  "studio.firstRun.language.none":
    "Nessuna scelta: Sonolect riconosce qualsiasi lingua. Fa meno errori quando conosce la tua.",
  "studio.firstRun.language.next":
    "Nel prossimo passaggio Sonolect ti propone un modello vocale che riconosce le lingue che parli.",
  "studio.firstRun.model.name": "Modello vocale",
  "studio.firstRun.model.title": "Scegli un modello vocale",
  "studio.firstRun.model.text":
    "Trasforma la tua voce in testo su questo computer. Si scarica una volta sola, poi la dettatura funziona senza Internet.",
  "studio.firstRun.model.base": "Veloce",
  "studio.firstRun.model.baseHint":
    "Risponde in fretta su qualsiasi computer. Fa più errori degli altri.",
  "studio.firstRun.model.small": "Equilibrato",
  "studio.firstRun.model.smallHint":
    "Più preciso, e va bene anche senza scheda grafica.",
  "studio.firstRun.model.parakeet": "Veloce e preciso",
  "studio.firstRun.model.parakeetHint":
    "La scelta migliore senza scheda grafica. Riconosce 25 lingue europee.",
  "studio.firstRun.model.large": "Preciso",
  "studio.firstRun.model.largeHint":
    "Il testo migliore. Rapido con una scheda grafica, lento senza.",
  "studio.firstRun.model.best": "Consigliato",
  "studio.firstRun.model.looking":
    "Controllo di ciò che può fare questo computer…",
  "studio.firstRun.model.whyMac":
    "Su un Mac il modello più preciso funziona velocemente.",
  "studio.firstRun.model.whyCard":
    "Con la tua scheda grafica ({card}) il modello più preciso funziona velocemente.",
  "studio.firstRun.model.whyParakeet":
    "Qui il parlato viene riconosciuto dal processore. Il modello «{model}» è fatto per questo.",
  "studio.firstRun.model.whySmall":
    "Sonolect non ha trovato nessuna scheda grafica utilizzabile. Il modello equilibrato è adatto al tuo processore.",
  "studio.firstRun.model.whyBase":
    "Sonolect non ha trovato nessuna scheda grafica utilizzabile. Il modello veloce è il più adatto al tuo processore.",
  "studio.firstRun.model.download": "Scarica ({size})",
  "studio.firstRun.model.meanwhile": "Nel frattempo puoi continuare.",
  "studio.firstRun.model.ready": "Il modello vocale è pronto.",
  "studio.firstRun.model.failed": "Il download non è riuscito.",
  "studio.firstRun.microphone.title": "Sonolect ti sente?",
  "studio.firstRun.microphone.text":
    "Scegli il microfono, avvia la prova e di’ qualche parola. Non viene registrato nulla.",
  "studio.firstRun.microphone.speak":
    "Di’ qualcosa: la barra deve muoversi con la tua voce.",
  "studio.firstRun.microphone.silent":
    "Non si sente ancora nulla. Il microfono è disattivato? Se non lo è, scegline un altro.",
  "studio.firstRun.microphone.works": "Sonolect ti sente.",
  "studio.firstRun.shortcut.name": "Scorciatoia",
  "studio.firstRun.shortcut.title": "Prova la scorciatoia",
  "studio.firstRun.shortcut.text":
    "Tieni premuti questi tasti mentre parli e lasciali quando hai finito. Funzionano in ogni app.",
  "studio.firstRun.shortcut.press":
    "Premili ora. Qui non viene registrato nulla.",
  "studio.firstRun.shortcut.works": "La scorciatoia funziona.",
  "studio.firstRun.shortcut.taken": "Un’altra app usa già questi tasti.",
  "studio.firstRun.shortcut.impossible":
    "Su questo computer non si possono usare questi tasti.",
  "studio.firstRun.shortcut.change": "Usa altri tasti",
  "studio.firstRun.shortcut.tap":
    "Se li tocchi soltanto, Sonolect continua ad ascoltare finché non li premi di nuovo.",
  "studio.firstRun.shortcut.doubleTap":
    "Se li tocchi due volte, Sonolect continua ad ascoltare finché non li premi di nuovo.",
  "studio.firstRun.practice.name": "Prima dettatura",
  "studio.firstRun.practice.title": "La tua prima dettatura",
  "studio.firstRun.practice.text":
    "Tieni premuti i tasti, di’ la frase qui sotto o quello che vuoi, e lasciali.",
  "studio.firstRun.practice.sentence":
    "«Ciao, questa è la mia prima dettatura con Sonolect.»",
  "studio.firstRun.practice.withoutKeys": "Inizia senza i tasti",
  "studio.firstRun.practice.field": "Che cosa hai detto",
  "studio.firstRun.practice.here": "Le tue parole compaiono qui.",
  "studio.firstRun.practice.listening":
    "Sonolect ascolta. Quando hai finito, lascia i tasti o ferma la dettatura.",
  "studio.firstRun.practice.works": "Funziona.",
  "studio.firstRun.practice.took":
    "Funziona. Il testo era pronto {seconds} s dopo la fine.",
  "studio.firstRun.practice.next":
    "In ogni altra app il testo compare dove si trova il cursore.",
  "studio.firstRun.practice.kept":
    "Questa dettatura è nella tua libreria, come tutte le altre.",
  "studio.firstRun.options.name": "Preferenze",
  "studio.firstRun.options.title": "Come piace a te",
  "studio.firstRun.options.text":
    "Qui non devi cambiare nulla. Trovi tutto anche nelle impostazioni.",
  "studio.firstRun.practice.nothing":
    "Non si è sentito nulla. Riprova, un po’ più forte.",
  "studio.firstRun.practice.wait":
    "Il modello vocale è ancora in download. Puoi provare appena è pronto.",
  "studio.firstRun.practice.noModel":
    "Per dettare serve prima un modello vocale.",
  "studio.firstRun.practice.toModel": "Scegli un modello vocale",
};
