import type { LocaleKeys } from "./en";

export const fr: Record<LocaleKeys, string> = {
  // Navigation
  "nav.transforms": "Transformations",

  // Errors
  "error.micUnavailable":
    "La capture micro n'est pas disponible dans cet environnement.",
  "error.mediaRecorderUnsupported":
    "MediaRecorder n'est pas supporté par ce runtime desktop.",
  "error.recordingError": "Erreur pendant l'enregistrement audio.",
  "error.sendFailed": "Impossible d'envoyer la capture au backend.",
  "error.micPermissionDenied": "Permission micro refusée ou indisponible.",

  // Studio shell
  "studio.nav.insights": "Statistiques",
  "studio.nav.notes": "Notes",
  "studio.library.filter": "Afficher",
  "studio.library.filterAll": "Tout",
  "studio.library.filterDictations": "Dictées",
  "studio.library.filterRecordings": "Enregistrements",
  "studio.library.filterFiles": "Fichiers",
  "studio.library.filterFavourites": "Favoris",
  "studio.library.filterFailed": "Échecs",
  "studio.library.sort": "Trier par",
  "studio.library.sortBest": "Les plus pertinents d’abord",
  "studio.library.sortNewest": "Plus récents",
  "studio.library.sortOldest": "Plus anciens",
  "studio.library.sortLongest": "Plus longs",
  "studio.library.kindDictation": "Dictée",
  "studio.library.kindRecording": "Enregistrement",
  "studio.library.kindFile": "Fichier",
  "studio.library.kindImported": "Transcription importée",
  "studio.library.kindComposed": "Texte de l’éditeur",
  "studio.library.hasSummary": "avec un résumé",
  "studio.library.keys":
    "Parcourez les enregistrements avec les flèches : chacun s’affiche, et Tab y mène. Entrée ouvre son texte dans l’éditeur, Espace le sélectionne, Suppr le supprime.",
  "studio.library.today": "Aujourd’hui",
  "studio.library.yesterday": "Hier",
  "studio.library.showMore": "Afficher la suite",
  "studio.library.showAll": "Tout afficher",
  "studio.library.emptyFilter": "Rien pour l’instant avec ce filtre.",
  "studio.library.select": "Sélectionner l’enregistrement du {date}",
  "studio.library.selection": "Enregistrements sélectionnés",
  "studio.library.selected.one": "{count} sélectionné",
  "studio.library.selected.other": "{count} sélectionnés",
  "studio.library.selectAll.one": "Le sélectionner",
  "studio.library.selectAll.other": "Sélectionner les {count}",
  "studio.library.selectNone": "Tout désélectionner",
  "studio.library.deleteSelected": "Supprimer la sélection",
  "studio.library.deleted.one": "{count} enregistrement mis à la corbeille.",
  "studio.library.deleted.other": "{count} enregistrements mis à la corbeille.",
  "studio.library.deletedEverywhere.one":
    "{count} enregistrement mis à la corbeille ici et supprimé de vos autres appareils.",
  "studio.library.deletedEverywhere.other":
    "{count} enregistrements mis à la corbeille ici et supprimés de vos autres appareils.",
  "studio.library.notDeleted":
    "Certains enregistrements n’ont pas pu être supprimés. Veuillez réessayer.",
  "studio.library.favourite": "Favori",
  "studio.library.nameIt": "Ajouter un titre",
  "studio.library.rename": "Renommer",
  "studio.library.titleLabel": "Titre",
  "studio.library.titleSave": "Enregistrer le titre",
  "studio.library.export": "Exporter",
  "studio.library.exportAs": "Exporter au format",
  "studio.library.transcribeAgain": "Transcrire à nouveau",
  "studio.library.retryModel": "Modèle",
  "studio.library.retryUsual": "{name}, celui que vous utilisez",
  "studio.library.retryUsualModel": "Le modèle que vous utilisez",
  "studio.library.retryOnline": "En ligne : {name}",
  "studio.library.retryStart": "Transcrire",
  "studio.library.retryNote":
    "Tout se passe sur cet ordinateur. Le texte actuel est conservé.",
  "studio.library.retryNoLanguage": "Ce modèle détermine lui-même la langue.",
  "studio.library.retryOnlineNote":
    "L’enregistrement est envoyé à votre service vocal. Le texte actuel est conservé.",
  "studio.library.tookOver":
    "fait sur cet ordinateur, le service vocal n’a pas répondu",
  "studio.library.inEnglish": "traduit par le modèle vocal",
  "studio.library.transcribed": "Enregistrement transcrit.",
  "studio.library.transcribedAgain":
    "Transcription refaite. L’ancien texte se trouve sous « Avant ».",
  "studio.library.transcribedSame":
    "Transcription refaite. Le texte est identique.",
  "studio.tags.title": "Étiquettes",
  "studio.tags.show": "Afficher tout ce qui a l’étiquette «\u00a0{tag}\u00a0»",
  "studio.tags.remove": "Retirer l’étiquette «\u00a0{tag}\u00a0»",
  "studio.tags.new": "Nouvelle étiquette",
  "studio.tags.type": "Par exemple un projet ou une personne",
  "studio.tags.full": "Il n’y a plus de place pour une étiquette.",
  "studio.tags.add": "Ajouter",
  "studio.tags.addFirst": "Ajouter une étiquette",
  "studio.tags.change": "Modifier les étiquettes",
  "studio.tags.done": "Terminé",
  "studio.tags.suggested": "Étiquettes existantes",
  "studio.tags.notChanged":
    "Certains enregistrements n’ont pas pu être modifiés. Réessayez.",
  "studio.tags.notFit.one":
    "L’étiquette «\u00a0{tag}\u00a0» n’a pas été ajoutée à {count} enregistrement\u00a0: il a déjà {most} étiquettes.",
  "studio.tags.notFit.other":
    "L’étiquette «\u00a0{tag}\u00a0» n’a pas été ajoutée à {count} enregistrements\u00a0: ils ont déjà {most} étiquettes.",
  "studio.tags.none":
    "Aucune étiquette pour l’instant. Ajoutez-en une à un enregistrement ou à une note.",
  "studio.tags.all.one": "Voir {count} étiquette",
  "studio.tags.all.other": "Voir les {count} étiquettes",
  "studio.tags.manage": "Gérer les étiquettes",
  "studio.tags.manageHint":
    "Un changement s’applique partout d’un coup, y compris dans vos notes.",
  "studio.tags.count.one": "{count} fois",
  "studio.tags.count.other": "{count} fois",
  "studio.tags.renameOne": "Renommer «\u00a0{tag}\u00a0»",
  "studio.tags.newName": "Nouveau nom de «\u00a0{tag}\u00a0»",
  "studio.tags.save": "Enregistrer",
  "studio.tags.join": "Réunir",
  "studio.tags.joinHint":
    "«\u00a0{tag}\u00a0» existe déjà. Les deux n’en feront plus qu’une.",
  "studio.tags.removeOne": "Retirer «\u00a0{tag}\u00a0» partout",
  "studio.tags.removeEverywhere": "Retirer",
  "studio.tags.confirmRemove.one":
    "Retirer l’étiquette «\u00a0{tag}\u00a0» de {count} enregistrement ou note\u00a0? L’enregistrement ou la note reste.",
  "studio.tags.confirmRemove.other":
    "Retirer l’étiquette «\u00a0{tag}\u00a0» de {count} enregistrements et notes\u00a0? Eux-mêmes restent.",
  "studio.tags.renamed.one":
    "L’étiquette s’appelle maintenant «\u00a0{tag}\u00a0», à {count} endroit.",
  "studio.tags.renamed.other":
    "L’étiquette s’appelle maintenant «\u00a0{tag}\u00a0», à {count} endroits.",
  "studio.tags.removedAll.one":
    "L’étiquette «\u00a0{tag}\u00a0» est retirée à {count} endroit.",
  "studio.tags.removedAll.other":
    "L’étiquette «\u00a0{tag}\u00a0» est retirée à {count} endroits.",
  "studio.filters.title": "Filtres",
  "studio.filters.active": "Filtres actifs",
  "studio.filters.remove": "Retirer le filtre «\u00a0{name}\u00a0»",
  "studio.filters.clear": "Tout retirer",
  "studio.filters.app": "Application",
  "studio.filters.anyApp": "Toutes",
  "studio.filters.anyLanguage": "Toutes",
  "studio.filters.time": "Période",
  "studio.filters.anyTime": "Toutes",
  "studio.filters.today": "Aujourd’hui",
  "studio.filters.week": "7 derniers jours",
  "studio.filters.month": "30 derniers jours",
  "studio.filters.days": "Entre deux jours",
  "studio.filters.firstDay": "Premier jour",
  "studio.filters.lastDay": "Dernier jour",
  "studio.filters.fromTo": "du {from} au {to}",
  "studio.filters.from": "À partir du {date}",
  "studio.filters.until": "Jusqu’au {date}",
  "studio.trash.title": "Corbeille",
  "studio.trash.toLibrary": "Retour à la bibliothèque",
  "studio.trash.subtitle.one":
    "Ce que vous supprimez reste ici {count} jour, puis disparaît définitivement.",
  "studio.trash.subtitle.other":
    "Ce que vous supprimez reste ici {count} jours, puis disparaît définitivement.",
  "studio.trash.synced":
    "Vos autres appareils le suppriment aussitôt. Si vous le restaurez ici, il y revient aussi.",
  "studio.trash.empty": "Vider la corbeille",
  "studio.trash.nothing": "La corbeille est vide",
  "studio.trash.nothingHint": "Ce que vous supprimez peut être récupéré ici.",
  "studio.trash.note": "Note",
  "studio.trash.left.one": "encore {count} jour",
  "studio.trash.left.other": "encore {count} jours",
  "studio.trash.restore": "Restaurer",
  "studio.trash.restoreOne": "Restaurer\u00a0: {name}",
  "studio.trash.delete": "Supprimer",
  "studio.trash.deleteOne": "Supprimer\u00a0: {name}",
  "studio.trash.confirmDelete":
    "Supprimer définitivement\u00a0? Cette action est irréversible.",
  "studio.trash.confirmEmpty.one":
    "Supprimer définitivement {count} élément\u00a0? Cette action est irréversible.",
  "studio.trash.confirmEmpty.other":
    "Supprimer définitivement {count} éléments\u00a0? Cette action est irréversible.",
  "studio.trash.back": "C’est de nouveau dans votre bibliothèque.",
  "studio.trash.noteBack": "C’est de nouveau parmi vos notes.",
  "studio.trash.gone": "Supprimé définitivement.",
  "studio.trash.emptied": "La corbeille est vide maintenant.",
  "studio.trash.failed": "Tout n’a pas pu être modifié. Réessayez.",
  "studio.retry.ownLanguage": "Chacun dans sa langue",
  "studio.retry.waiting": "En attente de son tour",
  "studio.retry.dictationFirst": "Votre dictée passe d’abord…",
  "studio.retry.cleaning": "Nettoyage…",
  "studio.retry.progress": "Avancement de la transcription",
  "studio.retry.of": "Enregistrement {number} sur {all}",
  "studio.retry.stopAll": "Tout arrêter",
  "studio.retry.doneAll.one": "{count} enregistrement transcrit à nouveau.",
  "studio.retry.doneAll.other": "{count} enregistrements transcrits à nouveau.",
  "studio.retry.changed.one": "{count} texte est différent maintenant.",
  "studio.retry.changed.other": "{count} textes sont différents maintenant.",
  "studio.compare.title": "Ancien et nouveau texte",
  "studio.compare.isNew": "Ce texte est nouveau.",
  "studio.compare.open": "Comparer",
  "studio.compare.old": "Ancien texte",
  "studio.compare.new": "Nouveau texte",
  "studio.compare.words.one": "{count} mot est différent.",
  "studio.compare.words.other": "{count} mots sont différents.",
  "studio.compare.onlySigns": "Seuls des espaces ou des signes changent.",
  "studio.compare.tooDifferent":
    "Les deux textes ont trop peu en commun pour marquer chaque changement.",
  "studio.compare.keepNew": "Garder le nouveau texte",
  "studio.compare.keepOld": "Garder l’ancien texte",
  "studio.captureText.which": "Version du texte",
  "studio.captureText.pasted": "Texte collé",
  "studio.captureText.copied": "Texte copié",
  "studio.captureText.refined": "Texte corrigé",
  "studio.captureText.said": "Texte dicté",
  "studio.captureText.previous": "Avant",
  "studio.captureText.cleanedUp": "Corrigé par un modèle de langage",
  "studio.captureText.byProgram": "Modifié par votre propre programme",
  "studio.captureText.more": "Tout afficher",
  "studio.captureText.less": "Réduire",
  "studio.captureText.pasteAgain": "Coller à nouveau",
  "studio.captureText.pastedAgain": "Collé dans l’application où vous étiez.",
  "studio.captureText.onlyCopied": "Copié. Collez-le où vous voulez.",
  "studio.captureText.putBack": "Reprendre ce texte",
  "studio.captureText.putBackDone": "L’ancien texte est rétabli.",
  "studio.insights.subtitle": "Compté sur cet ordinateur. Rien n’est envoyé.",
  "studio.insights.emptyTitle": "Aucune dictée pour l’instant.",
  "studio.insights.emptyBody":
    "Dès votre première dictée, vous verrez ici vos mots, votre vitesse et le temps gagné.",
  "studio.insights.period": "Période",
  "studio.insights.period7": "7 jours",
  "studio.insights.period30": "30 jours",
  "studio.insights.period90": "90 jours",
  "studio.insights.period365": "Année",
  "studio.insights.periodAll": "Tout",
  "studio.insights.words": "Mots",
  "studio.insights.inDictations.one": "en {count} dictée",
  "studio.insights.inDictations.other": "en {count} dictées",
  "studio.insights.speaking": "Temps de parole",
  "studio.insights.perMinute": "{count} mots par minute",
  "studio.insights.tooLittle": "Trop court pour mesurer votre vitesse",
  "studio.insights.saved": "Temps gagné",
  "studio.insights.savedNote": "par rapport à {speed} mots tapés par minute",
  "studio.insights.streak": "Jours d’affilée",
  "studio.insights.dayCount.one": "{count} jour",
  "studio.insights.dayCount.other": "{count} jours",
  "studio.insights.longestStreak.one": "record : {count} jour",
  "studio.insights.longestStreak.other": "record : {count} jours",
  "studio.insights.overTime": "Mots au fil du temps",
  "studio.insights.when": "Quand",
  "studio.insights.weekOf": "Semaine du {date}",
  "studio.insights.most": "{count} mots au maximum",
  "studio.insights.wordCount.one": "{count} mot",
  "studio.insights.wordCount.other": "{count} mots",
  "studio.insights.dictationCount.one": "{count} dictée",
  "studio.insights.dictationCount.other": "{count} dictées",
  "studio.insights.asTable": "Afficher en tableau",
  "studio.insights.byApp": "Par application",
  "studio.insights.byLanguage": "Par langue",
  "studio.insights.byWeekday": "Par jour de la semaine",
  "studio.insights.byHour": "Par heure de la journée",
  "studio.insights.weekday": "Jour",
  "studio.insights.hour": "Heure",
  "studio.insights.others": "Autres",
  "studio.insights.noApps": "Les applications où vous dictez apparaîtront ici.",
  "studio.insights.noLanguages": "Aucune langue connue pour cette période.",
  "studio.insights.languageUnknown.one":
    "Pour {count} autre dictée, la langue n’est pas connue.",
  "studio.insights.languageUnknown.other":
    "Pour {count} autres dictées, la langue n’est pas connue.",
  "studio.insights.languageUntold":
    "Le modèle vocal utilisé ne dit pas quelle langue il a reconnue.",
  "studio.insights.appUnknown.one":
    "Pour {count} autre dictée, l’application n’est pas connue.",
  "studio.insights.appUnknown.other":
    "Pour {count} autres dictées, l’application n’est pas connue.",
  "studio.insights.lookBack": "Rétrospective",
  "studio.insights.topWords": "Vos mots les plus fréquents",
  "studio.insights.times.one": "{count} fois",
  "studio.insights.times.other": "{count} fois",
  "studio.insights.busiestDay": "Votre journée la plus chargée",
  "studio.insights.busiestHour": "Votre heure la plus chargée",
  "studio.insights.fromTo": "de {from} à {to}",
  "studio.insights.longest": "Votre plus longue dictée",
  "studio.insights.typing": "Votre vitesse de frappe",
  "studio.insights.typingSpeed": "{count} mots par minute",
  "studio.insights.howCounted":
    "Chaque dictée gardée dans votre bibliothèque compte, même une fois supprimée. Les réunions, les fichiers et les notes d’autres appareils ne sont pas comptés.",
  "studio.insights.weekBefore": "{count} la semaine précédente",
  "studio.insights.before": "{count} les {days} jours précédents",
  "studio.insights.stay":
    "Ces chiffres restent quand vous supprimez un enregistrement. Ils ne contiennent ni texte, ni titre, ni nom de note, et ne quittent jamais cet ordinateur.",
  "studio.insights.since": "Comptés depuis le {date}.",
  "studio.insights.forget": "Effacer les chiffres",
  "studio.insights.confirmForget":
    "Effacer tous ces chiffres\u00a0? Vos enregistrements restent. Le compte repart de zéro.",
  "studio.insights.emptySince":
    "Les chiffres ont été effacés le {date}. Ils reprendront avec votre prochaine dictée.",
  "studio.notes.title": "Notes",
  "studio.notes.new": "Nouvelle note",
  "studio.notes.search": "Rechercher dans vos notes",
  "studio.notes.searchHint": "Rechercher dans vos notes…",
  "studio.notes.noMatch": "Aucune note correspondante",
  "studio.notes.format": "Mise en forme du texte",
  "studio.notes.heading": "Titre",
  "studio.notes.bold": "Gras",
  "studio.notes.bullets": "Liste",
  "studio.notes.boxes": "Liste à cocher",
  "studio.notes.preview": "Aperçu",
  "studio.notes.link": "Ouvre {address} dans votre navigateur",
  "studio.notes.versions": "Versions précédentes",
  "studio.notes.versions.none":
    "Il n’y a pas encore de version précédente de cette note. Sonolect en garde une quand vous faites une pause, et avant un changement plus important.",
  "studio.notes.versions.off":
    "Aucune version précédente n’est gardée tant que «\u00a0Ce qui reste d’une dictée\u00a0» est réglé sur «\u00a0Rien\u00a0».",
  "studio.notes.versions.text": "La note du {date}",
  "studio.notes.versions.back": "Rétablir",
  "studio.notes.versions.close": "Retour à la note",
  "studio.notes.versions.done":
    "La note est de nouveau comme le {date}. {keys} annule ce retour.",
  "studio.notes.notKept":
    "La note n’a pas été gardée, car tout a été supprimé.",
  "studio.notes.openWindow": "Ouvrir la petite fenêtre",
  "studio.notes.pin": "Garder au premier plan",
  "studio.notes.list": "Vos notes",
  "studio.notes.editor": "Note ouverte",
  "studio.notes.text": "Texte de la note",
  "studio.notes.untitled": "Note vide",
  "studio.notes.placeholder":
    "Commencez à écrire, ou appuyez sur Dicter et parlez…",
  "studio.notes.dictate": "Dicter",
  "studio.notes.stop": "Arrêter",
  "studio.notes.copied": "Note copiée.",
  "studio.notes.saveFile": "Enregistrer dans un fichier",
  "studio.notes.words.one": "{count} mot",
  "studio.notes.words.other": "{count} mots",
  "studio.notes.kept":
    "Enregistré au fil de la frappe, sur cet ordinateur uniquement.",
  "studio.notes.deleted": "« {name} » est supprimée.",
  "studio.notes.problem":
    "Vos notes n’ont pas pu être enregistrées ou lues : {detail}",
  "studio.notes.emptyTitle": "Aucune note pour l’instant.",
  "studio.notes.emptyBody":
    "Une note n’est qu’à vous : elle reste sur cet ordinateur.",
  "studio.notes.folder": "Ajouter un dossier",
  "studio.notes.folder.effect":
    "Copie dans vos notes les fichiers Markdown d’un dossier et de ses sous-dossiers, par exemple d’Obsidian.",
  "studio.notes.folder.looking": "Lecture du dossier…",
  "studio.notes.folder.card": "Notes d’un dossier",
  "studio.notes.folder.title": "Notes dans «\u00a0{name}\u00a0»",
  "studio.notes.folder.found.one": "{count} note trouvée",
  "studio.notes.folder.found.other": "{count} notes trouvées",
  "studio.notes.folder.there.one": "{count} déjà là",
  "studio.notes.folder.there.other": "{count} déjà là",
  "studio.notes.folder.others.one": "{count} autre fichier",
  "studio.notes.folder.others.other": "{count} autres fichiers",
  "studio.notes.folder.hint":
    "Elles sont copiées. Le dossier reste tel quel, et ses changements futurs n’arrivent pas ici.",
  "studio.notes.folder.none":
    "Il n’y a pas de fichier Markdown dans ce dossier.",
  "studio.notes.folder.all": "Elles sont déjà toutes là.",
  "studio.notes.folder.add.one": "Ajouter {count} note",
  "studio.notes.folder.add.other": "Ajouter {count} notes",
  "studio.notes.folder.adding": "{done} sur {count}",
  "studio.notes.folder.added.one": "{count} note ajoutée",
  "studio.notes.folder.added.other": "{count} notes ajoutées",
  "studio.notes.folder.left.one": "{count} non lue",
  "studio.notes.folder.left.other": "{count} non lues",
  "studio.notes.folder.leftOut.one": "{count} laissé de côté",
  "studio.notes.folder.leftOut.other": "{count} laissés de côté",
  "studio.notes.folder.why.link": "est un lien. Les liens ne sont pas suivis.",
  "studio.notes.folder.why.hidden": "est un dossier caché.",
  "studio.notes.folder.why.long": "est trop long pour une note.",
  "studio.notes.folder.why.many": "est de trop\u00a0: 5 000 notes à la fois.",
  "studio.notes.folder.why.failed": "n’a pas pu être lu ou enregistré.",
  "studio.notes.folder.more": "et {count} de plus",
  "native.spokenTooShort":
    "Ces mots sont trop courts\u00a0: d’autres démarreraient aussi une dictée.",
  "native.spokenTooLong": "Ces mots sont trop longs.",
  "native.pictureGone": "L’image n’est plus là. Reprenez-la.",
  "native.pictureFailed": "L’image n’a pas pu être prise.",
  "native.pictureMinimised":
    "Cette fenêtre est réduite, il n’y a donc rien à y voir.",
  "native.pictureHangs": "Cette application ne répond pas pour le moment.",
  "native.pictureHides":
    "Cette application n’autorise pas d’image de sa fenêtre.",
  "native.pictureWindows":
    "Les images de l’écran ne fonctionnent que sous Windows.",
  "native.noEarlierText":
    "Il n’y a pas de texte antérieur pour cet enregistrement.",
  "native.update.connection":
    "La mise à jour n’a pas pu être téléchargée. Vérifiez la connexion Internet et réessayez.",
  "native.update.computer":
    "La version la plus récente n’est pas proposée pour cet ordinateur.",
  "native.update.signature":
    "La mise à jour n’est pas signée avec la clé de Sonolect\u00a0: elle a été supprimée.",
  "native.update.other": "La mise à jour n’a pas pu être préparée.",
  "native.update.looking": "Sonolect cherche déjà une mise à jour.",
  "native.update.none": "Il n’y a aucune mise à jour à installer.",
  "native.noteTooLong": "Cette note est trop longue pour être enregistrée.",
  "studio.nav.home": "Accueil",
  "studio.nav.transcribe": "Transcrire",
  "studio.nav.speech": "Lecture à voix haute",
  "studio.nav.library": "Bibliothèque",
  "studio.nav.dictionary": "Dictionnaire",
  "studio.nav.snippets": "Extraits",
  "studio.nav.models": "Modèles et voix",
  "studio.nav.settings": "Réglages",
  "studio.group.workspace": "Espace de travail",
  "studio.group.create": "Créer",
  "studio.group.words": "Votre façon d’écrire",
  "studio.version": "Version",
  "studio.quickNav.label": "Navigation rapide",
  "studio.quickNav.find":
    "Trouver une page, un réglage, une action ou un enregistrement",
  "studio.quickNav.placeholder": "Que souhaitez-vous faire\u00a0?",
  "studio.quickNav.close": "Fermer",
  "studio.quickNav.empty": "Rien pour «\u00a0{query}\u00a0».",
  "studio.dock.listening": "Écoute en cours…",
  "studio.dock.starting": "Préparation…",
  "studio.dock.processing": "Traitement en cours…",
  "studio.dock.error": "L'enregistrement demande votre attention",
  "studio.dock.ready": "Votre texte est prêt",
  "studio.dock.added": "Ajouté au texte ouvert.",
  "studio.dock.newText": "En faire un nouveau texte",
  "studio.dock.stop": "Arrêter",
  "studio.dock.cancel": "Annuler",
  "studio.dock.dismiss": "Fermer",
  "studio.damaged.words": "Votre dictionnaire n’a pas pu être lu",
  "studio.damaged.words.part": "Certains de vos mots n’ont pas pu être lus",
  "studio.damaged.snippets": "Vos extraits n’ont pas pu être lus",
  "studio.damaged.snippets.part":
    "Certains de vos extraits n’ont pas pu être lus",
  "studio.damaged.settings": "Vos réglages n’ont pas pu être lus",
  "studio.damaged.hint":
    "Ce qui était enregistré est endommagé. La liste repart donc vide.",
  "studio.damaged.part.hint": "Ce qui est endommagé a été laissé de côté.",
  "studio.damaged.settings.hint":
    "Ce qui était enregistré est endommagé. Les transformations, les règles par application et les autres choix sont donc comme au début.",
  "studio.damaged.shortcuts": "Vos raccourcis n’ont pas pu être lus",
  "studio.damaged.shortcuts.hint": "Les raccourcis sont comme au début.",
  "studio.damaged.noRoom":
    "Il n’y a pas assez de place pour une copie. Vos changements ici ne sont pas enregistrés tant que ce message n’est pas fermé. Enregistrez donc d’abord un fichier.",
  "studio.damaged.kept":
    "Une copie est conservée jusqu’à ce que vous fermiez ce message.",
  "studio.damaged.save": "Enregistrer la copie dans un fichier",
  "studio.damaged.backup": "Reprendre une sauvegarde",
  "studio.damaged.dismissed": "La copie endommagée est supprimée.",
  "studio.dictation.new": "Nouvelle dictée",
  "studio.dictation.start": "Commencer à dicter",
  "studio.dictation.stop": "Arrêter la dictée",
  "studio.mode.label": "Mode de traitement",
  "studio.mode.local": "Local uniquement",
  "studio.mode.cloud": "Cloud activé",
  "studio.mode.localHint":
    "Vos enregistrements restent sur cet appareil, sauf si vous choisissez le traitement en ligne.",
  "studio.mode.cloudHint":
    "Les requêtes en ligne utilisent le fournisseur et la clé API que vous avez choisis.",
  "studio.common.copy": "Copier",
  "studio.common.delete": "Supprimer",
  "studio.common.refresh": "Actualiser",
  "studio.common.undo": "Annuler",
  "studio.common.redo": "Rétablir",
  "studio.common.language": "Langue",
  "studio.common.working": "En cours…",
  "studio.common.saving": "Enregistrement…",

  // Studio overview
  "studio.signal.listening": "Écoute",
  "studio.signal.ready": "Prêt",
  "studio.signal.meta": "16 kHz · mono · sur l'appareil",
  "studio.signal.metaHigh": "48 kHz · stéréo si disponible · sur l'appareil",
  "studio.signal.formatHigh": "48 kHz · stéréo si disponible",
  "studio.overview.statRecordings": "Enregistrements",
  "studio.overview.statWords": "Mots dictés",
  "studio.overview.statRetry": "À reprendre",
  "studio.overview.recent": "Enregistrements récents",
  "studio.home.console": "Dictée",
  "studio.home.hold": "Maintenez {keys} et parlez",
  "studio.home.press": "Appuyez sur {keys} et parlez",
  "studio.home.noKeys": "Aucun raccourci ne fonctionne en ce moment",
  "studio.home.keys": "Changer les touches",
  "studio.home.file": "Transcrire un fichier",
  "studio.home.call": "Enregistrer un appel",
  "studio.home.listen": "Écouter un texte",
  "studio.home.note": "Écrire une note",
  "studio.home.ask": "Demander à l’assistant",
  "studio.home.all": "Tout voir",
  "studio.home.week": "7 derniers jours",
  "studio.home.weekWords": "mots dictés",
  "studio.home.weekSaved": "gagnées sur le clavier",
  "studio.home.insights": "Toutes les statistiques",
  "studio.home.retry": "Voir ce qui a échoué",
  "studio.path.mic": "Micro",
  "studio.path.mic.default": "Celui du système",
  "studio.path.mic.away": "{name} n’est pas connecté",
  "studio.path.mic.blocked": "Non autorisé par le système",
  "studio.path.language": "Langue",
  "studio.path.language.auto": "Détectée",
  "studio.path.translated": "traduction : {language}",
  "studio.path.translated.waits": "traduction : pas encore possible",
  "studio.path.model.here": "Modèles vocaux sur cet ordinateur",
  "studio.path.model.own": "Votre fichier",
  "studio.path.model.none": "Aucun pour l’instant",
  "studio.path.model.unset": "Aucun modèle choisi",
  "studio.path.model.service":
    "{service} écoute vos dictées, avec le modèle {model}. Vous changez les deux dans « Modèles et voix ».",
  "studio.path.model.noService":
    "{service} n’a pas encore de modèle : vos dictées ne peuvent pas être transcrites. Choisissez-en un dans « Modèles et voix ».",
  "studio.path.here": "Sur cet ordinateur",
  "studio.path.online": "En ligne",
  "studio.path.writing.own": "Vos règles",
  "studio.path.cleanup": "Retouche par l’IA : {level}",
  "studio.path.cleanup.waits": "Retouche par l’IA : pas encore possible",
  "studio.path.paste.auto": "Automatique",
  "studio.path.paste.copy": "Copie seulement",
  "studio.path.paste.start": "Fenêtre du début",
  "studio.path.paste.current": "Fenêtre au premier plan",
  "studio.path.more": "Plus de réglages : {page}",
  "studio.overview.empty": "Votre premier enregistrement apparaîtra ici.",

  // Studio transcribe
  "studio.transcribe.subtitle":
    "Enregistrez votre voix, importez un fichier audio ou travaillez votre prochain brouillon.",
  "studio.transcribe.import": "Importer un audio",
  "studio.transcribe.yourTranscript": "Votre transcription",
  "studio.transcribe.editorLabel": "Éditeur de transcription",
  "studio.transcribe.placeholder":
    "Vos mots apparaîtront ici. Vous pouvez aussi commencer à écrire…",
  "studio.transcribe.words.one": "{count} mot",
  "studio.transcribe.words.other": "{count} mots",
  "studio.transcribe.stopRecording": "Arrêter l'enregistrement",
  "studio.transcribe.record": "Enregistrer pour ajouter du texte",
  "studio.transcribe.copied": "Transcription copiée.",
  "studio.transcribe.copyBlocked":
    "La copie a été bloquée. Sélectionnez le texte pour le copier manuellement.",
  "studio.transcribe.exportFormat": "Format d'export",
  "studio.transcribe.export": "Exporter la transcription",
  "studio.transcribe.exportTitle": "Transcription Sonolect",
  "studio.transcribe.previewNotice":
    "Aperçu dans le navigateur. Vous pouvez saisir, modifier et exporter du texte ici. L'enregistrement et la transcription nécessitent l'application de bureau Sonolect.",
  "studio.transcribe.previewImport":
    "L'aperçu dans le navigateur ne peut pas transcrire de fichiers audio. Ouvrez ce fichier dans l'application de bureau Sonolect. Rien n'a été envoyé.",
  "studio.export.txt": "Texte brut (.txt)",
  "studio.export.md": "Markdown (.md)",
  "studio.export.srt": "Sous-titres (.srt)",
  "studio.export.vtt": "Sous-titres web (.vtt)",
  "studio.export.json": "JSON avec minutage (.json)",
  "studio.transcribe.fileTooLarge":
    "Choisissez un fichier audio de moins de 25 Mo et de trois minutes.",
  "studio.transcribe.notReady": "La transcription n'est pas prête.",
  "studio.transcribe.saved": "Audio transcrit et enregistré.",
  "studio.transcribe.noSpeech": "Aucune parole n'a été détectée.",
  "studio.transcribe.recognition": "Reconnaissance",
  "studio.transcribe.polishTitle": "Une touche de finition",
  "studio.transcribe.polishBody":
    "Applique votre dictionnaire et une mise en forme locale prudente.",
  "studio.transcribe.cleanLocal": "Nettoyer en local",
  "studio.transcribe.refineOnline": "Affiner avec un modèle en ligne",
  "studio.transcribe.instruction": "Consigne de réécriture",
  "studio.transcribe.defaultInstruction":
    "Rends ce texte clair et concis sans en changer le sens.",
  "studio.transcribe.previewEdit": "Aperçu de la réécriture en ligne",
  "studio.transcribe.editParts":
    "Ce texte est long\u00a0: il est envoyé en {count} parties, l’une après l’autre, et chacune est réécrite séparément. Une consigne qui porte sur tout le texte, comme un résumé, ne fonctionne pas dans ce cas.",
  "studio.transcribe.editOlder":
    "Votre texte a changé depuis\u00a0: cette modification ne lui correspond plus.",
  "studio.transcribe.chooseModel": "Choisir le modèle de réécriture →",
  "studio.transcribe.reviewTitle": "Vérifiez la modification proposée",
  "studio.transcribe.apply": "Appliquer la modification",
  "studio.transcribe.keep": "Garder l'original",

  // Studio text to speech
  "studio.speech.subtitle":
    "Ouvrez un livre ou un document, ou collez un texte, et suivez-le pendant qu'une voix le lit.",
  "studio.speech.download": "Télécharger en {format}",
  // The reader: library
  "studio.reader.documents": "Vos documents",
  "studio.reader.libraryLoading": "Chargement de vos documents…",
  "studio.reader.emptyTitle": "Ouvrez un livre ou un document",
  "studio.reader.emptyBody":
    "Texte, Word, PDF ou EPUB, jusqu'au livre entier. Votre position est gardée pour la prochaine fois.",
  "studio.reader.chooseFile": "Choisir un fichier",
  "studio.reader.pasteText": "Coller du texte",
  "studio.reader.localNote":
    "Avec une voix locale, votre texte reste sur cet ordinateur.",
  "studio.reader.start": "Commencer",
  "studio.reader.continue": "Continuer",
  "studio.reader.again": "Réécouter",
  "studio.reader.opening": "Ouverture…",
  "studio.reader.readingNow": "Lecture en cours",
  "studio.reader.percentRead": "{percent} lus",
  "studio.reader.rename": "Renommer {title}",
  "studio.reader.renameShort": "Renommer",
  "studio.reader.newTitle": "Nouveau titre",
  "studio.reader.save": "Enregistrer",
  "studio.reader.delete": "Supprimer {title}",
  "studio.reader.deleteShort": "Supprimer",
  "studio.reader.confirmDelete":
    "Retirer «\u00a0{title}\u00a0» de vos documents\u202f? Votre fichier d'origine n'est pas modifié.",
  "studio.reader.cancel": "Annuler",
  "studio.reader.close": "Fermer",
  "studio.reader.dismiss": "Masquer ce message",
  "studio.reader.tryAgain": "Réessayer",
  "studio.reader.format.paste": "Texte collé",
  "studio.reader.format.text": "Texte",
  "studio.reader.format.markdown": "Markdown",
  "studio.reader.format.docx": "Word",
  "studio.reader.format.pdf": "PDF",
  "studio.reader.format.epub": "EPUB",
  // The reader: import
  "studio.reader.import.reading": "Lecture du document…",
  "studio.reader.import.cleaning":
    "Recherche des chapitres et des paragraphes…",
  "studio.reader.import.saving": "Ajout à vos documents…",
  "studio.reader.pastedText": "Texte collé",
  "studio.reader.pasteTitle": "Coller du texte",
  "studio.reader.pasteLabel": "Texte à lire",
  "studio.reader.pastePlaceholder":
    "Collez un article, une lettre ou plusieurs chapitres…",
  "studio.reader.pasteName": "Titre (facultatif)",
  "studio.reader.characters.one": "{count} caractère",
  "studio.reader.characters.other": "{count} caractères",
  "studio.reader.addText": "Ouvrir pour la lecture",
  "studio.reader.adding": "Ajout…",
  "studio.reader.passwordTitle": "Ce fichier a un mot de passe",
  "studio.reader.password": "Mot de passe",
  "studio.reader.openFile": "Ouvrir le fichier",
  "studio.reader.warning.pages.one":
    "{count} page est sans texte et n'est pas lue.",
  "studio.reader.warning.pages.other":
    "{count} pages sont sans texte et ne sont pas lues.",
  "studio.reader.warning.parts.one":
    "{count} partie de ce document n'a pas pu être lue.",
  "studio.reader.warning.parts.other":
    "{count} parties de ce document n'ont pas pu être lues.",
  // The reader: document
  "studio.reader.library": "Documents",
  "studio.reader.backToLibrary": "Retour à vos documents",
  "studio.reader.text": "Texte du document",
  "studio.reader.enterHint": "Appuyez sur Entrée pour lire à partir d'ici.",
  "studio.reader.notRead": "Cette note n'est pas lue à voix haute.",
  "studio.reader.chapters": "Chapitres",
  "studio.reader.untitledChapter": "Sans titre",
  "studio.reader.chapterRead": "Lu",
  "studio.reader.chapterOf": "Chapitre {number} sur {total}",
  "studio.reader.page": "Page {page}",
  "studio.reader.backToVoice": "Revenir à la voix",
  "studio.reader.readFromHere": "Lire à partir d'ici",
  "studio.reader.display": "Texte et clavier",
  "studio.reader.textSize": "Taille du texte",
  "studio.reader.smallerText": "Texte plus petit",
  "studio.reader.largerText": "Texte plus grand",
  "studio.reader.follow": "Défiler avec la voix",
  "studio.reader.keys": "Clavier",
  "studio.reader.key.space": "Espace",
  "studio.reader.key.arrows": "← →",
  "studio.reader.key.shiftArrows": "Maj + ← →",
  "studio.reader.key.controlArrows": "Ctrl + ← →",
  "studio.reader.key.controlUpDown": "Ctrl + ↑ ↓",
  "studio.reader.key.enter": "Entrée",
  "studio.reader.key.angles": "< >",
  "studio.reader.key.r": "R",
  "studio.reader.keyDoes.toggle": "Lire ou mettre en pause",
  "studio.reader.keyDoes.sentence": "Phrase précédente ou suivante",
  "studio.reader.keyDoes.paragraph": "Paragraphe précédent ou suivant",
  "studio.reader.keyDoes.chapter": "Chapitre précédent ou suivant",
  "studio.reader.keyDoes.move": "Parcourir les paragraphes",
  "studio.reader.keyDoes.readHere": "Lire à partir de ce paragraphe",
  "studio.reader.keyDoes.speed": "Plus lent ou plus rapide",
  "studio.reader.keyDoes.back": "Revenir à la voix",
  // The reader: player
  "studio.reader.player": "Lecture",
  "studio.reader.play": "Lire",
  "studio.reader.pause": "Mettre en pause",
  "studio.reader.previousSentence": "Phrase précédente",
  "studio.reader.nextSentence": "Phrase suivante",
  "studio.reader.previousParagraph": "Paragraphe précédent",
  "studio.reader.nextParagraph": "Paragraphe suivant",
  "studio.reader.progress": "Position dans le document",
  "studio.reader.state.ready": "Prêt",
  "studio.reader.state.preparing": "Préparation de la voix…",
  "studio.reader.state.playing": "Lecture en cours",
  "studio.reader.state.paused": "En pause",
  "studio.reader.state.waiting": "Un instant… La voix reprend dans un moment.",
  "studio.reader.state.ended": "Terminé",
  "studio.reader.state.error": "Arrêté",
  "studio.reader.endReached": "Vous êtes arrivé à la fin.",
  "studio.reader.sentenceFailed":
    "Cette phrase n'a pas pu être lue. Votre position est enregistrée.",
  "studio.reader.skip": "Passer",
  "studio.reader.timeLeft.hours": "{hours} h {minutes} min restantes",
  "studio.reader.timeLeft.minutes.one": "{count} min restante",
  "studio.reader.timeLeft.minutes.other": "{count} min restantes",
  "studio.reader.timeLeft.soon": "Moins d'une minute restante",
  "studio.reader.speed": "Vitesse",
  "studio.reader.speedButton": "Vitesse et volume, {speed}",
  "studio.reader.slower": "Plus lent",
  "studio.reader.faster": "Plus rapide",
  "studio.reader.volume": "Volume",
  "studio.reader.sleep.title": "Minuterie d'arrêt",
  "studio.reader.sleep.minutes": "Dans {minutes} min",
  "studio.reader.sleep.chapter": "À la fin du chapitre",
  "studio.reader.sleep.off": "Désactiver la minuterie",
  "studio.reader.sleep.in.one": "Arrêt dans {count} min",
  "studio.reader.sleep.in.other": "Arrêt dans {count} min",
  "studio.reader.openReader": "Ouvrir {title}",
  "studio.reader.closeReader": "Arrêter et fermer",
  "studio.reader.exportFormat": "audio",
  "studio.reader.exportHint":
    "Enregistre tout le document en fichier audio dans Téléchargements",
  "studio.reader.exporting": "Enregistrement de l'audio\u00a0: {percent}",
  "studio.reader.exported": "Audio enregistré dans Téléchargements",
  "studio.reader.exportedWithout.one":
    "Audio enregistré dans Téléchargements. La voix n'a pas pu dire {count} phrase\u00a0: elle est remplacée par un silence.",
  "studio.reader.exportedWithout.other":
    "Audio enregistré dans Téléchargements. La voix n'a pas pu dire {count} phrases\u00a0: elles sont remplacées par un silence.",
  // The reader: voices
  "studio.reader.voices": "Voix",
  "studio.reader.voiceButton": "Voix\u00a0: {name}",
  "studio.reader.noVoice": "Aucune voix",
  "studio.reader.voicesLoading": "Recherche des voix de cet ordinateur…",
  "studio.reader.voicesNone": "Cet ordinateur n'a aucune voix de lecture.",
  "studio.reader.engine.natural": "Naturelle",
  "studio.reader.engine.system": "Système",
  "studio.reader.engine.online": "En ligne",
  "studio.reader.otherLanguage": "Autre",
  "studio.reader.documentLanguage": "Langue de ce document",
  "studio.reader.languageUnknown": "Inconnue",
  "studio.reader.listen": "Écouter",
  "studio.reader.stop": "Arrêter",
  "studio.reader.sample": "Écouter un extrait de {name}",
  "studio.reader.stopSample": "Arrêter l'extrait de {name}",
  "studio.reader.use": "Utiliser",
  "studio.reader.useVoice": "Utiliser {name}",
  "studio.reader.inUse": "Utilisée",
  "studio.reader.download": "Télécharger",
  "studio.reader.toDownload": "{size} à télécharger",
  "studio.reader.downloadVoice": "Télécharger {name}, {size}",
  "studio.reader.downloadThisVoice": "Télécharger la voix",
  "studio.reader.downloading":
    "Téléchargement de la voix\u00a0: {done} sur {total}",
  "studio.reader.voiceNotInstalled":
    "Aucune voix n'est prête pour ce document. Téléchargez-en une seule fois ({size}), puis écoutez hors ligne.",
  "studio.reader.voiceMissing": "Aucune voix n'est prête pour ce document.",
  "studio.reader.voiceLanguageNone":
    "Aucune voix en {language} n'est installée sur cet ordinateur.",
  "studio.reader.voiceInstead": "En attendant, c'est la voix {name} qui lit.",
  "studio.reader.addVoice":
    "Ajoutez-en une dans les options vocales de votre système.",
  "studio.reader.addVoiceWindows":
    "Pour en ajouter une, ouvrez les Paramètres de Windows, puis Heure et langue > Voix > Gérer les voix > Ajouter des voix.",
  "studio.reader.otherVoice": "Choisir une autre voix",
  "studio.reader.removeVoices": "Supprimer les voix naturelles",
  "studio.reader.confirmRemoveVoices":
    "Supprimer toutes les voix naturelles de cet ordinateur\u202f? Les voix de votre système restent en place.",
  "studio.reader.voiceCredit":
    "Voix naturelles\u00a0: Kyutai Pocket TTS, CC BY 4.0 (creativecommons.org/licenses/by/4.0). La voix Alba est celle d'Alba MacKenna, CC BY 4.0. Elles fonctionnent sur cet ordinateur.",
  // In our words, the uses the model card forbids (docs/release.md).
  "studio.reader.voiceRules":
    "Il est interdit d'utiliser les voix naturelles à des fins illégales, nuisibles ou trompeuses\u00a0: imiter ou cloner la voix d'une personne sans son accord clair et licite, diffuser de fausses informations ou passer des appels frauduleux, faire passer un son généré pour l'enregistrement de personnes ou de faits réels, ou créer des contenus diffamatoires, injurieux, harcelants, discriminatoires, haineux ou qui portent atteinte à la vie privée (huggingface.co/kyutai/pocket-tts).",
  "studio.reader.onlineVoices": "Voix en ligne",
  "studio.reader.onlineWarning":
    "Avec une voix en ligne, le texte lu quitte cet appareil\u00a0: il est envoyé à OpenRouter.",
  "studio.reader.onlineNote":
    "Voix en ligne\u00a0: le texte quitte cet appareil.",
  "studio.reader.chooseOnlineModel": "Choisir un modèle en ligne",
  "studio.reader.onlineVoiceName": "Nom de la voix, tel que le modèle le donne",
  // The reader: what can go wrong
  "reader.problem.empty":
    "Ce document n'a pas de texte à lire. Choisissez-en un autre.",
  "reader.problem.tooLarge":
    "Ce document est trop volumineux. Divisez-le en fichiers plus petits, ou collez la partie à écouter.",
  "reader.problem.unsupported":
    "Ce type de fichier ne peut pas être lu. Choisissez un fichier texte, Word, PDF ou EPUB.",
  "reader.problem.legacyWord":
    "Les anciens fichiers Word (.doc) ne sont pas pris en charge. Enregistrez ce document en .docx et réessayez.",
  "reader.problem.damaged":
    "Ce fichier est endommagé ou incomplet. Procurez-vous une autre copie, puis réessayez.",
  "reader.problem.passwordNeeded":
    "Ce fichier est protégé par un mot de passe. Saisissez-le pour l'ouvrir.",
  "reader.problem.passwordWrong":
    "Ce n'est pas le bon mot de passe. Réessayez.",
  "reader.problem.scannedPdf":
    "Ce PDF contient des images et non du texte. Il ne peut pas encore être lu à voix haute. Choisissez une version avec du texte.",
  "reader.problem.protected":
    "Ce fichier est protégé et ne peut pas être ouvert ici. Choisissez une copie sans protection.",
  "reader.problem.pdfUnavailable":
    "Les fichiers PDF ne peuvent pas être ouverts sur ce système. Collez plutôt le texte.",
  "reader.problem.cancelled":
    "L'importation a été annulée. Choisissez à nouveau le fichier pour recommencer.",
  "reader.problem.noVoice":
    "Aucune voix de cet ordinateur ne parle la langue de ce document. Choisissez-en une autre ou ajoutez une voix à votre système.",
  "reader.problem.badSpeech": "La voix a envoyé un son illisible.",
  "reader.problem.sound": "Le son de cette phrase n'a pas pu être joué.",
  "reader.problem.exportVoice":
    "Une voix en ligne ne peut pas être exportée. Choisissez une voix de cet ordinateur.",
  // What the reader's native side says (see nativeMessages.ts)
  "native.readerTooLong": "Ce document dépasse 20 millions de caractères.",
  "native.readerTooManyBlocks":
    "Ce document a plus de 500\u00a0000 paragraphes.",
  "native.readerLibraryFull":
    "Vous avez déjà 500 documents\u00a0: supprimez-en un avant d'en ajouter un autre.",
  "native.readerTitle": "Choisissez un titre de 1 à 300 caractères.",
  "native.readerNoText": "Ce document n'a pas de texte à lire.",
  "native.readerLanguage": "Choisissez une langue valide.",
  "native.readerInvalid":
    "Ce document n'a pas pu être enregistré, car son contenu n'est pas valide.",
  "native.readerPosition": "Cette position n'est pas dans le document.",
  "native.readerGone": "Ce document n'est plus dans vos documents.",
  "native.readerDamaged":
    "Ce document est endommagé et ne peut pas être ouvert\u00a0: importez-le à nouveau.",
  "native.readerNotSaved": "Ce document n'a pas pu être enregistré.",
  "native.readerNotOpened": "Ce document n'a pas pu être ouvert.",
  "native.readerNotListed": "La liste de vos documents n'a pas pu être lue.",
  "native.readerNotDeleted": "Ce document n'a pas pu être supprimé.",
  "native.readerNotPurged":
    "Certains de vos documents n'ont pas pu être supprimés.",
  "native.readerVoiceGone":
    "Cette voix du système n'est plus installée. Choisissez une autre voix.",
  "native.readerCancelled": "La lecture a été annulée.",
  "native.readerDownloadCancelled":
    "Le téléchargement de la voix a été annulé.",
  "native.readerExportCancelled": "L'enregistrement de l'audio a été annulé.",
  "native.readerDownloadRunning":
    "Une voix est déjà en cours de téléchargement.",
  "native.readerExportRunning":
    "Un enregistrement de l'audio est déjà en cours.",
  "native.readerVoiceUnknown":
    "Cette voix n'existe pas. Choisissez une autre voix.",
  "native.readerNotSaid":
    "Cette voix n'a pas pu lire une phrase. Réessayez ou choisissez une autre voix.",
  "native.readerVoiceLanguage":
    "Cette voix ne peut pas lire cette langue. Choisissez une autre voix.",
  "native.readerVoicesNotOffered":
    "Les voix naturelles ne sont pas encore disponibles.",
  "native.readerVoiceStopped": "La voix s'est arrêtée. Réessayez.",
  "native.readerTextTooLong":
    "Ce texte est trop long pour être lu en une fois.",
  "native.readerNothing": "Il n'y a rien à lire dans ce texte.",
  "native.readerVoicesNotRemoved":
    "Les voix téléchargées n'ont pas pu être supprimées.",
  "native.readerAudioNotSaved":
    "Le fichier audio n'a pas pu être enregistré dans le dossier Téléchargements.",
  "native.readerVoiceNotInstalled":
    "Cette voix n'est pas installée. Téléchargez-la d'abord.",
  "native.readerVoiceDamaged":
    "Cette voix n'a pas pu être chargée. Supprimez les voix téléchargées, puis téléchargez-les à nouveau.",
  "native.readerDownloadOffline":
    "Le serveur de téléchargement est injoignable. Vérifiez votre connexion internet et réessayez.",
  "native.readerDownloadInterrupted":
    "Le téléchargement a été interrompu. Réessayez\u00a0: il reprendra où il s'est arrêté.",
  "native.readerVoiceFolder": "Dossier de modèles non valide",
  "native.readerDiskFull":
    "Il n'y a pas assez d'espace libre sur le disque pour ce téléchargement.",
  "native.readerSystemVoiceStart":
    "La voix du système n'a pas pu démarrer ({label})\u00a0: {detail}",
  "native.readerSystemVoiceTimeout":
    "La voix du système n'a pas répondu à temps ({label}).",
  "native.readerSystemVoiceError":
    "La voix du système a échoué ({label})\u00a0: {detail}",
  "native.readerSystemVoiceFailed": "La voix du système a échoué ({label}).",
  "native.readerSystemVoiceSound":
    "Le son de la voix n'a pas pu être lu\u00a0: {detail}",

  // Studio library
  "studio.library.title": "Votre bibliothèque vocale",
  "studio.library.searchLabel": "Rechercher dans les enregistrements",
  "studio.library.searchPlaceholder": "Chercher un enregistrement…",
  "studio.library.noMatch": "Aucun enregistrement correspondant",
  "studio.library.emptyTitle": "Tout commence ici.",
  "studio.library.tryOther": "Essayez un autre mot.",
  "studio.library.emptyBody":
    "Vos enregistrements apparaîtront ici après une dictée ou un import audio dans l'application de bureau.",
  "studio.library.createFirst": "Créer votre premier enregistrement",
  "studio.transcripts.import": "Importer des transcriptions",
  "studio.transcripts.import.effect":
    "Texte, Markdown, sous-titres (SRT, VTT) et JSON, de Sonolect et d’autres applications",
  "studio.transcripts.preview": "Transcriptions à ajouter",
  "studio.transcripts.files.one": "{count} fichier",
  "studio.transcripts.files.other": "{count} fichiers",
  "studio.transcripts.found.one": "{count} transcription",
  "studio.transcripts.found.other": "{count} transcriptions",
  "studio.transcripts.add.one": "Ajouter {count} transcription",
  "studio.transcripts.add.other": "Ajouter {count} transcriptions",
  "studio.transcripts.added.one":
    "{count} transcription ajoutée à votre bibliothèque.",
  "studio.transcripts.added.other":
    "{count} transcriptions ajoutées à votre bibliothèque.",
  "studio.transcripts.dateOfFile": "{date} (date du fichier)",
  "studio.transcripts.speakers.one": "{count} intervenant",
  "studio.transcripts.speakers.other": "{count} intervenants",
  "studio.transcripts.noTimes": "sans minutage",
  "studio.transcripts.problem.empty": "est vide.",
  "studio.transcripts.problem.unknown":
    "ne contient aucune transcription lisible par Sonolect.",
  "studio.transcripts.problem.long": "est trop long pour la bibliothèque.",
  "studio.transcripts.problem.unreadable": "n’a pas pu être lu.",
  "studio.library.retryNeeded": "À relancer",
  "studio.library.savedOnDevice": "Enregistré sur l'appareil",
  "studio.library.noTranscript": "Pas encore de transcription.",
  "studio.library.openEditor": "Ouvrir l'éditeur →",
  "studio.library.copyBlocked": "La copie a été bloquée.",
  "studio.library.transcribing": "Transcription…",

  // Studio dictionary and snippets
  "studio.vocab.count.one": "{count} entrée · stockée en local",
  "studio.vocab.count.other": "{count} entrées · stockées en local",
  "studio.vocab.deleteLabel": "Supprimer {name}",
  "studio.vocab.empty":
    "Aucune entrée pour l'instant. Ajoutez la première ci-dessus.",
  "studio.vocab.save": "Enregistrer",
  "studio.vocab.cancelEdit": "Annuler la modification",
  "studio.vocab.editLabel": "Modifier {name}",
  "studio.vocab.search": "Rechercher dans la liste",
  "studio.vocab.noMatch": "Aucun résultat pour cette recherche.",
  "studio.dictionary.subtitle":
    "Les noms, les lieux et les termes que la reconnaissance vocale doit guetter, et leur orthographe.",
  "studio.dictionary.only":
    "Les noms, les lieux et les termes, et leur orthographe.",
  "studio.dictionary.spokenLabel": "Souvent entendu comme (facultatif)",
  "studio.dictionary.spokenPlaceholder": "Ce qui apparaît à la place",
  "studio.dictionary.replacementLabel": "Mot ou nom",
  "studio.dictionary.replacementPlaceholder": "Comme il doit s'écrire",
  "studio.dictionary.hint":
    "Le mot seul suffit le plus souvent. Si autre chose apparaît encore à sa place, modifiez l'entrée et ajoutez-le.",
  "studio.dictionary.noListening":
    "On ne peut pas dire au modèle vocal utilisé quels mots attendre. Ajoutez ce qui apparaît à la place de votre mot\u00a0: Sonolect le remplacera dans vos dictées. Dans les enregistrements et les fichiers, c’est «\u00a0{clean}\u00a0», sur la page «\u00a0{page}\u00a0», qui le fait.",
  "studio.dictionary.heardAs": "aussi quand {forms} est entendu",
  "studio.dictionary.form": "«\u00a0{form}\u00a0»",
  "studio.dictionary.removeForm": "Retirer «\u00a0{form}\u00a0»",
  "studio.dictionary.oneMoreForm": "Une autre",
  "studio.dictionary.files":
    "Séparez plusieurs formes par une virgule. «\u00a0Importer\u00a0» lit aussi une simple liste, un tableau et les dictionnaires de Wispr Flow, OpenFlow et OpenWhispr.",
  "studio.dictionary.column.word": "Ce qu’il faut écrire",
  "studio.dictionary.column.heard": "Ce qui est entendu à la place",
  "studio.dictionary.add": "Ajouter le mot",
  "studio.dictionary.listTitle": "Dictionnaire personnel",
  "studio.snippets.subtitle":
    "Dites quelques mots et obtenez tout un texte\u00a0: une adresse, un lien, une réponse que vous donnez souvent.",
  "studio.snippets.triggerLabel": "Quand vous dites",
  "studio.snippets.triggerPlaceholder": "mon adresse mail",
  "studio.snippets.bodyLabel": "Texte à insérer",
  "studio.snippets.bodyPlaceholder": "Votre texte réutilisable",
  "studio.snippets.add": "Ajouter l'extrait",
  "studio.snippets.listTitle": "Vos extraits",
  "studio.snippets.files":
    "«\u00a0Importer\u00a0» lit aussi les extraits de Wispr Flow et un tableau à deux colonnes.",
  "studio.snippets.column.trigger": "Ce que vous dites",
  "studio.snippets.column.body": "Ce qui est écrit",
  "studio.snippets.hint":
    "Choisissez des mots que vous ne diriez pas autrement\u00a0: ils sont remplacés partout où vous les dites. Le texte est inséré exactement comme il est écrit ici.",
  "studio.spoken.title": "À dire pendant la dictée",
  "studio.spoken.subtitle":
    "Ces commandes marchent dans toutes les dictées. Faites une courte pause avant et après.",
  "studio.spoken.newLine": "«\u00a0Nouvelle ligne\u00a0»",
  "studio.spoken.newLine.effect": "Passe à la ligne suivante",
  "studio.spoken.newParagraph": "«\u00a0Nouveau paragraphe\u00a0»",
  "studio.spoken.newParagraph.effect": "Laisse une ligne vide",
  "studio.spoken.scratch": "«\u00a0Efface ça\u00a0»",
  "studio.spoken.scratch.effect": "Supprime la dernière phrase",
  "studio.spoken.pressEnter": "«\u00a0Appuie sur entrée\u00a0»",
  "studio.spoken.pressEnter.effect":
    "Appuie sur Entrée quand vous terminez une dictée par ces mots, pour envoyer un message par exemple. Dans un terminal, cela lance la commande.",

  // Studio settings and privacy
  "studio.settings.whisperTitle": "Modèle vocal",
  "studio.settings.whisperMeta":
    "Whisper d’OpenAI et Parakeet de NVIDIA, sur cet ordinateur",
  "studio.settings.whisperPresetLabel": "Modèle recommandé",
  "studio.settings.whisperPresetBase": "Rapide\u00a0: Base Q8_0 (82 Mo)",
  "studio.settings.whisperPresetSmall":
    "Équilibré\u00a0: Small Q8_0 · FR / EN / AR (264 Mo)",
  "studio.settings.whisperPresetTurbo":
    "Précis\u00a0: Large v3 Turbo Q5_0 · FR / EN / AR (574 Mo)",
  "studio.settings.parakeetPreset":
    "Rapide et précis\u00a0: Parakeet v3 (416\u00a0Mo)",
  "studio.settings.whisperUseInstalled": "Utiliser ce modèle",
  "studio.settings.whisperSwitched": "Modèle vocal local mis à jour.",
  "studio.settings.modelInUse": "Modèle local utilisé\u00a0: {model}",
  "studio.settings.modelSlow":
    "Sur le processeur, ce modèle prend plusieurs secondes pour chaque phrase. «\u00a0{model}\u00a0» répond en moins d’une seconde.",
  "studio.speechModels.parakeetLimits":
    "Il détermine lui-même la langue\u00a0: on ne peut pas la choisir. On ne peut pas lui dire quels mots attendre, et il écrit souvent les nombres français en lettres. Votre dictionnaire et le réglage «\u00a0{digits}\u00a0» corrigent cela ensuite\u00a0: tout seuls dans les dictées, avec «\u00a0{clean}\u00a0» dans les enregistrements et les fichiers.",
  "studio.speechModels.parakeetCredit":
    "Créé par NVIDIA, licence CC BY 4.0 (creativecommons.org/licenses/by/4.0). Converti et réduit par ggml-org.",
  "studio.speechModels.unheard": "Il ne reconnaît pas\u00a0: {languages}.",
  "studio.speechModels.unheardInUse":
    "Le modèle vocal utilisé ne reconnaît pas\u00a0: {languages}. Un autre modèle le peut.",
  "studio.speechModels.needsLarger":
    "Le modèle vocal utilisé fait beaucoup d’erreurs dans ces langues\u00a0: {languages}. Un modèle plus grand en fait bien moins.",
  "studio.speechModels.weak":
    "Même les plus grands modèles vocaux font beaucoup d’erreurs dans ces langues\u00a0: {languages}.",
  "studio.speechModels.findsLanguage":
    "Le modèle vocal utilisé détermine lui-même la langue. Votre choix ne compte ici que pour le traitement du texte ensuite.",
  "studio.settings.graphicsLabel": "Transcrire avec",
  "studio.settings.graphicsProcessor": "Le processeur seulement",
  "studio.settings.graphicsPreparing":
    "Chargement du modèle. La première fois, cela peut prendre 15 secondes.",
  "studio.settings.graphicsFailed":
    "Cette carte graphique n'a pas pu utiliser le modèle. Sonolect utilise donc le processeur jusqu'à son prochain démarrage.",
  "studio.settings.graphicsNoRoom":
    "Cette carte graphique n'a pas assez de mémoire libre pour le modèle. Sonolect utilise donc le processeur, et réessaie avant chaque enregistrement.",
  "studio.settings.graphicsStopped":
    "La carte graphique a arrêté deux fois le moteur vocal. Sonolect utilise donc le processeur.",
  "studio.settings.graphicsRetry": "Réessayer la carte graphique",
  "studio.settings.graphicsRestart":
    "Pour réessayer la carte graphique, quittez Sonolect depuis son icône près de l'horloge, puis rouvrez-le.",
  "studio.settings.modelMissing":
    "Installez un modèle une fois, puis dictez sans connexion Internet.",
  "studio.modelNow.title": "En mémoire en ce moment",
  "studio.modelNow.none":
    "Aucun modèle vocal. La prochaine dictée le chargera.",
  "studio.modelNow.loading": "{model}, en cours de chargement.",
  "studio.modelNow.preparing":
    "La carte graphique se prépare pour {model}. Cela peut prendre une demi-minute et n’arrive qu’une fois.",
  "studio.modelNow.onCard": "{model}, sur la carte graphique",
  "studio.modelNow.onProcessor": "{model}, sur le processeur",
  "studio.modelNow.free": "Libérer la mémoire",
  "studio.settings.downloading": "Téléchargement {progress}\u00a0%",
  "studio.settings.install": "Installer le modèle local",
  "studio.settings.modelDownloaded":
    "Modèle téléchargé et somme de contrôle vérifiée. Vous pouvez l'utiliser hors ligne.",
  "studio.settings.existingModel": "Utiliser un modèle existant",
  "studio.modelDownload.label": "Téléchargement du modèle « {model} »",
  "studio.modelDownload.amount": "{done} sur {total}",
  "studio.modelDownload.paused": "En pause : {amount}",
  "studio.modelDownload.waiting": "en attente de la connexion…",
  "studio.modelDownload.soon": "moins d’une minute restante",
  "studio.modelDownload.minutes.one": "environ {count} min restante",
  "studio.modelDownload.minutes.other": "environ {count} min restantes",
  "studio.modelDownload.pause": "Pause",
  "studio.modelDownload.continue": "Continuer",
  "studio.modelDownload.cancel": "Annuler",
  "studio.modelDownload.remove": "Supprimer le modèle « {model} »",
  "studio.modelDownload.confirmRemove":
    "Supprimer le modèle « {model} » de cet ordinateur ? Cela libère {size}. Vous pourrez le télécharger à nouveau à tout moment.",
  "studio.modelDownload.removed": "Le modèle « {model} » est supprimé.",
  "studio.modelDownload.ownKind": "Modèle vocal",
  "studio.modelDownload.ownHint":
    "Un fichier de modèle Whisper ou Parakeet pour whisper.cpp (.bin) déjà présent sur cet ordinateur.",
  "studio.settings.interfaceLanguage": "Langue de l'interface",
  "studio.settings.dictationLanguage": "Langue de dictée",
  "studio.settings.languageAuto": "Détection automatique",
  "studio.languages.well": "Bien reconnues",
  "studio.languages.poorly": "Avec beaucoup d’erreurs",
  "studio.languages.barely": "À peine reconnues",
  "studio.languages.unmeasured": "Non mesurées",
  "studio.languages.find": "Chercher une langue",
  "studio.languages.found.one": "{count} langue trouvée",
  "studio.languages.found.other": "{count} langues trouvées",
  "studio.languages.notFound": "Aucune langue ne porte ce nom.",
  "studio.settings.modeHint":
    "Le mode Local uniquement bloque tout traitement en ligne de l'audio et du texte. La consultation du catalogue et le téléchargement de modèles sont des actions distinctes.",
  "studio.settings.shortcutsTitle": "Raccourcis de dictée",
  "studio.shortcuts.more": "Autres raccourcis",
  "studio.settings.shortcutToggle": "Démarrer ou arrêter l'enregistrement",
  "studio.settings.shortcutHold": "Maintenir pour parler",
  "studio.settings.shortcutNav": "Navigation rapide",
  "studio.settings.shortcutCancel": "Annuler la dictée",
  "studio.settings.shortcutChange": "Modifier",
  "studio.settings.shortcutCancelEdit": "Annuler",
  "studio.settings.shortcutPressKeys": "Appuyez sur une combinaison…",
  "studio.settings.shortcutReset": "Réinitialiser",
  "studio.settings.shortcutNeedModifier":
    "Incluez Ctrl/Cmd, Alt ou Maj (ou utilisez une touche F1–F24).",
  "studio.settings.shortcutConflict":
    "Ce raccourci est déjà utilisé pour «\u00a0{action}\u00a0». Choisissez une autre combinaison.",
  "studio.settings.shortcutSaved": "Raccourci mis à jour.",
  "studio.settings.shortcutResetDone": "Raccourcis réinitialisés par défaut.",
  "studio.settings.bubbleTitle": "Bulle de dictée",
  "studio.settings.bubbleHint":
    "Appuyez sur {toggle} (ou maintenez {hold}) dans n'importe quelle application. Une bulle flottante indique que Sonolect écoute, puis vos mots sont collés à l'emplacement du curseur. Cliquez sur la bulle pour démarrer ou arrêter, {cancel} pour annuler, clic droit pour son menu.",
  "studio.settings.bubbleShow": "Afficher la bulle",
  "studio.settings.bubbleAlways": "Toujours (petite pastille au repos)",
  "studio.settings.bubbleDictating": "Seulement pendant la dictée",
  "studio.settings.bubbleOff": "Jamais",
  "studio.settings.bubbleText": "Les mots pendant que vous parlez",
  "studio.settings.bubbleTextOff": "Ne pas les afficher",
  "studio.settings.bubbleTextLine": "Une ligne",
  "studio.settings.bubbleTextPanel": "Trois lignes",
  "studio.settings.bubbleTextHint":
    "Avec une carte graphique, ou avec le modèle «\u00a0{model}\u00a0», les mots s’affichent environ une seconde après. Sinon, ils s’affichent à chaque pause.",
  "studio.settings.storageHint":
    "Les enregistrements peuvent durer jusqu'à quatre heures et sont conservés sur cet appareil pendant la durée choisie ci-dessus. Les clés API utilisent le Gestionnaire d'identification Windows.",
  "studio.settings.previewNotice":
    "Ceci est l'aperçu dans le navigateur. L'installation des modèles et la reconnaissance locale fonctionnent dans l'application de bureau Sonolect.",
  "studio.privacy.title": "Enregistrements conservés",
  "studio.privacy.everything": "Tout supprimer",
  "studio.privacy.subtitle":
    "En mode Local uniquement, les enregistrements et les transcriptions ne quittent jamais cet appareil.",
  "studio.privacy.keep": "Conserver les enregistrements",
  "studio.privacy.deleteAll": "Supprimer toutes mes données",
  "studio.privacy.deleting": "Suppression…",
  "studio.privacy.deleteAllHint":
    "Supprime les enregistrements, les transcriptions, le contenu de la corbeille, les chiffres de Statistiques, votre dictionnaire et vos extraits, les documents à écouter, les clés API enregistrées et les réglages. Les modèles vocaux et les voix de lecture téléchargés sont conservés.",
  "studio.privacy.confirmDeleteAll":
    "Supprimer de cet appareil tous vos enregistrements, transcriptions, contenu de la corbeille, chiffres de Statistiques, dictionnaire, extraits, documents à écouter, clés API enregistrées et réglages\u00a0? Cette action est irréversible.",
  "studio.privacy.partialFailure":
    "Certaines données n'ont pas pu être supprimées\u00a0: {problems}",
  "studio.privacy.keptForever":
    "Les enregistrements sont conservés jusqu'à ce que vous les supprimiez.",
  "studio.privacy.savedPreview":
    "Enregistré. Le réglage s'applique dans l'application de bureau.",
  "studio.privacy.savedDeleted.one":
    "Enregistré. {count} enregistrement de plus de {period} a été supprimé.",
  "studio.privacy.savedDeleted.other":
    "Enregistré. {count} enregistrements de plus de {period} ont été supprimés.",
  "studio.privacy.savedAuto":
    "Enregistré. Les enregistrements de plus de {period} sont supprimés automatiquement.",
  "studio.privacy.sound": "Conserver l’audio",
  "studio.privacy.soundAsText": "Aussi longtemps que le texte",
  "studio.privacy.soundStays": "L’audio reste aussi longtemps que le texte.",
  "studio.privacy.soundSaved":
    "Enregistré. Les enregistrements de plus de {period} ne gardent que leur texte.",
  "studio.privacy.confirmSound.one":
    "Conserver l’audio pendant {period}\u00a0? {count} enregistrement plus ancien perd son audio maintenant et garde son texte. Cette action est irréversible.",
  "studio.privacy.confirmSound.other":
    "Conserver l’audio pendant {period}\u00a0? {count} enregistrements plus anciens perdent leur audio maintenant et gardent leur texte. Cette action est irréversible.",
  "studio.privacy.confirmSoundUnknown":
    "Conserver l’audio pendant {period}\u00a0? Les enregistrements plus anciens perdent leur audio maintenant et gardent leur texte. Cette action est irréversible.",
  "studio.privacy.confirmRetention.one":
    "Conserver les enregistrements pendant {period}\u202f? {count} enregistrement plus ancien sera supprimé de cet appareil dès maintenant. Cette action est irréversible.",
  "studio.privacy.confirmRetention.other":
    "Conserver les enregistrements pendant {period}\u202f? {count} enregistrements plus anciens seront supprimés de cet appareil dès maintenant. Cette action est irréversible.",
  "studio.privacy.confirmRetentionUnknown":
    "Conserver les enregistrements pendant {period}\u202f? Les enregistrements plus anciens seront supprimés de cet appareil dès maintenant. Cette action est irréversible.",
  "studio.retention.forever": "Jusqu'à ce que je les supprime",
  "studio.retention.days.one": "{count} jour",
  "studio.retention.days.other": "{count} jours",

  // Note sync between devices
  "studio.sync.title": "Synchronisation entre appareils",
  "studio.sync.subtitle":
    "Vos notes sur tous vos appareils, chiffrées de bout en bout\u00a0: le serveur de synchronisation les conserve mais ne peut pas les lire.",
  "studio.sync.server": "Serveur de synchronisation\u00a0: {server}",
  "studio.sync.audioStays":
    "Les enregistrements restent sur l'appareil qui les a faits. Seules les notes se synchronisent.",
  "studio.sync.offState": "La synchronisation est désactivée.",
  "studio.sync.onState": "La synchronisation est activée.",
  "studio.sync.turnOn": "Activer la synchronisation",
  "studio.sync.turningOn": "Activation…",
  "studio.sync.join": "Rejoindre avec un code",
  "studio.sync.joinLabel": "Code de synchronisation de votre autre appareil",
  "studio.sync.joinSubmit": "Rejoindre",
  "studio.sync.joining": "Connexion…",
  "studio.sync.cancel": "Annuler",
  "studio.sync.warning":
    "Rejoindre partage chaque note avec quiconque détient ce code.",
  "studio.sync.lastSync": "Dernière synchronisation\u00a0: {time}.",
  "studio.sync.neverSynced": "Pas encore synchronisé.",
  "studio.sync.syncing": "Synchronisation…",
  "studio.sync.syncNow": "Synchroniser maintenant",
  "studio.sync.showCode": "Afficher le code",
  "studio.sync.hideCode": "Masquer le code",
  "studio.sync.codeHint":
    "Sur votre téléphone, scannez ce code QR avec Sonolect (Réglages, Synchronisation, Scanner un code), pas avec l'app Appareil photo. Sur un autre ordinateur, choisissez Rejoindre avec un code et saisissez le code.",
  "studio.sync.codeLabel": "Code de synchronisation",
  "studio.sync.qrLabel": "Code QR pour rejoindre cette synchronisation",
  "studio.sync.turnOff": "Désactiver la synchronisation",
  "studio.sync.turnOffQuestion":
    "Désactiver la synchronisation sur cet appareil ?",
  "studio.sync.keepServer": "Garder la copie du serveur",
  "studio.sync.keepServerHint":
    "Vos autres appareils continuent de se synchroniser. Celui-ci pourra la rejoindre de nouveau avec le code.",
  "studio.sync.deleteServer": "Supprimer la copie du serveur",
  "studio.sync.deleteServerHint":
    "Vos autres appareils voient «\u00a0Cette synchronisation a été supprimée\u00a0» et désactivent la synchronisation. Chaque appareil garde ses notes.",
  "studio.sync.turningOff": "Désactivation…",
  "studio.sync.notesKept": "Vos notes restent sur cet appareil.",
  "studio.sync.error.unauthorized":
    "Le serveur n'accepte pas cette clé de synchronisation.",
  "studio.sync.error.deleted": "Cette synchronisation a été supprimée.",
  "studio.sync.error.tooLarge":
    "Une note est trop volumineuse pour être synchronisée.",
  "studio.sync.error.server":
    "La synchronisation est indisponible pour le moment.",
  "studio.sync.error.offline":
    "Hors ligne. Les notes se synchroniseront à votre retour en ligne.",
  "studio.sync.notice.quota":
    "L'espace de synchronisation est plein. Supprimez des notes pour synchroniser les nouvelles.",
  "studio.sync.notice.newerSchema":
    "Mettez Sonolect à jour pour synchroniser toutes les notes.",
  "studio.sync.pairing.invalid":
    "Ce n'est pas un code de synchronisation Sonolect.",
  "studio.sync.pairing.version":
    "Mettez Sonolect à jour pour utiliser ce code.",
  "studio.sync.pairing.length":
    "Vérifiez le code\u00a0: il compte 56 caractères.",
  "studio.sync.pairing.typo": "Un caractère est erroné.",
  "studio.sync.preview":
    "La synchronisation fonctionne dans l'application installée.",
  "studio.sync.deleteAllHint":
    "La synchronisation est aussi désactivée sur cet appareil.",
  "studio.sync.deleteAllServer":
    "La synchronisation est activée. Supprimer aussi la copie de vos notes sur le serveur ? OK la supprime\u00a0: vos autres appareils désactivent la synchronisation et gardent leurs notes. Annuler la conserve pour eux.",

  // Studio models and providers
  "studio.task.stt": "Reconnaissance vocale",
  "studio.task.tts": "Synthèse vocale",
  "studio.task.text": "Réécriture de texte",
  "studio.models.tabProviders": "Services en ligne",
  "studio.models.where": "Qui écoute vos dictées",
  "studio.models.onlineEdit": "Retouche en ligne, dans la page Transcrire",
  "studio.models.provider": "Fournisseur",
  "studio.models.providerFor": "Fournisseur\u00a0: {task}",
  "studio.models.model": "Modèle",
  "studio.models.modelFor": "Modèle\u00a0: {task}",
  "studio.models.localHint":
    "Votre modèle vocal installé fonctionne sur cet ordinateur.",
  "studio.models.localTtsHint":
    "La synthèse vocale intégrée à votre système fonctionne hors ligne sur cet ordinateur.",
  "studio.models.choose": "Choisir un modèle",
  "studio.models.savedSelection": "{model} · sélection enregistrée",
  "studio.models.loading": "Chargement des modèles…",
  "studio.models.loadCatalog": "Charger le catalogue en ligne",
  "studio.models.catalogHint.stt":
    "Chargez le catalogue en ligne pour voir les modèles compatibles avec la reconnaissance vocale. Aucun audio ni texte n'est envoyé lors du chargement des modèles.",
  "studio.models.catalogHint.tts":
    "Chargez le catalogue en ligne pour voir les modèles compatibles avec la synthèse vocale. Aucun audio ni texte n'est envoyé lors du chargement des modèles.",
  "studio.models.catalogHint.text":
    "Chargez le catalogue en ligne pour voir les modèles compatibles avec la réécriture de texte. Aucun audio ni texte n'est envoyé lors du chargement des modèles.",
  "studio.models.routerTagline": "Une clé, de nombreux modèles vocaux",
  "studio.models.zenTagline": "Des modèles pour une réécriture soignée",
  "studio.models.keySaved": "Clé enregistrée",
  "studio.models.noKey": "Aucune clé enregistrée",
  "studio.models.noSpeech": "Pas de modèle vocal dédié",
  "studio.models.apiKey": "Clé API",
  "studio.models.replaceKey":
    "Collez une nouvelle clé pour remplacer la clé enregistrée",
  "studio.models.pasteKey": "Collez votre clé {provider}",
  "studio.models.saveKey": "Enregistrer la clé",
  "studio.models.keyNote":
    "Stockée dans le Gestionnaire d'identification Windows. Jamais dans les préférences du navigateur.",
  "studio.models.browse": "Parcourir les modèles",
  "studio.models.removeKey": "Supprimer la clé enregistrée",
  "studio.models.previewNotice":
    "Aperçu dans le navigateur. La reconnaissance locale fonctionne dans l'application de bureau Sonolect. L'enregistrement des clés API pour les modèles en ligne ne fonctionne pour l'instant que dans l'application Windows.",
  "studio.models.localTitle": "Vous préférez rester en local\u202f?",
  "studio.models.localBody":
    "Le modèle vocal fonctionne sur votre ordinateur. Sans clé API. Sans compte. Sans envoi d’audio.",
  "studio.models.manageLocal": "Gérer le modèle local",
  "studio.models.controlTitle": "Toujours sous votre contrôle",
  "studio.models.controlBody":
    "Ajouter une clé ne change pas votre mode de traitement. L'audio et le texte ne partent en ligne que si vous choisissez le traitement cloud.",
  "studio.models.workflowBody":
    "Chaque tâche peut utiliser un modèle différent.",
  "studio.models.privateDefault": "Privé par défaut",
  "studio.models.filtered":
    "Les modèles sont filtrés selon les capacités publiées par le fournisseur.",
  "studio.models.zenNotice":
    "OpenCode Zen est disponible pour la réécriture de texte. Son API publique ne propose pas actuellement de modèles vocaux dédiés.",
  "studio.speechModel.hint":
    "C’est ce qui transforme vos paroles en texte. Sur cet ordinateur, rien n’en sort. Un service vocal demande votre propre clé.",
  "studio.speechModel.another": "Un autre modèle…",
  "studio.speechModel.name": "Nom du modèle",
  "studio.speechModel.address.hint":
    "Tout serveur qui reçoit les enregistrements comme le fait OpenAI. Speaches est en général à http://127.0.0.1:8000. En mode local uniquement, seul cet ordinateur est permis.",
  "studio.speechModel.serverKey": "Clé API, si votre serveur en demande une",
  "studio.speechModel.looking": "Recherche de votre serveur…",
  "studio.speechModel.running": "En marche à l’adresse {address}.",
  "studio.speechModel.namesNoModels":
    "En marche à l’adresse {address}. Il ne donne pas la liste de ses modèles\u00a0: tapez le nom de l’un d’eux.",
  "studio.speechModel.staysHere":
    "Ce serveur tourne sur cet ordinateur\u00a0: ce que vous dites n’en sort pas.",
  "studio.speechModel.sent":
    "Vos enregistrements sont envoyés à {provider}, avec les mots de votre dictionnaire pour bien écrire les noms.",
  "studio.speechModel.sentToServer":
    "Vos enregistrements sont envoyés à ce serveur, avec les mots de votre dictionnaire pour bien écrire les noms.",
  "studio.speechModel.noTraining":
    "Sonolect demande à Deepgram de ne pas entraîner ses modèles avec.",
  "studio.speechModel.blocked":
    "Le mode local uniquement est activé\u00a0: rien n’est envoyé et ce service n’est pas utilisé. Votre modèle local fait le travail.",
  "studio.speechModel.unencrypted":
    "La connexion à ce serveur n’est pas chiffrée\u00a0: d’autres personnes de votre réseau pourraient écouter vos enregistrements, et lire sa clé s’il en a une.",
  "studio.speechModel.takesOver":
    "S’il ne répond pas, votre modèle local prend le relais et Sonolect vous le dit.",
  "studio.speechModel.cannotTakeOver":
    "S’il ne répond pas, votre modèle local ne peut pas prendre le relais, car il ne reconnaît pas\u00a0: {languages}.",
  "studio.speechModel.nobodyTakesOver":
    "Il n’y a pas encore de modèle local. Avec lui, la dictée continue quand ce service ne répond pas.",
  "studio.speechModel.test": "Tester",
  "studio.speechModel.test.hint":
    "Envoie une seconde d’une voix de synthèse fournie avec Sonolect.",
  "studio.speechModel.testing": "En attente de la réponse…",
  "studio.speechModel.works": "Ça marche. La réponse a pris {time}.",
  "studio.speechModel.services": "Uniquement pour la reconnaissance vocale",
  "studio.speechModel.services.hint":
    "Enregistrez une clé ici, puis choisissez le service sous Reconnaissance vocale.",
  "provider.name.local": "Sur cet ordinateur",
  "provider.name.localTts": "Voix système locale",
  "provider.name.server": "Votre propre serveur",
  "provider.previewOnly":
    "Cette fenêtre est un aperçu dans le navigateur. La reconnaissance locale fonctionne dans l'application de bureau Sonolect. Les clés API enregistrées ne fonctionnent pour l'instant que dans l'application Windows.",
  "provider.cloudRequired":
    "Activez le traitement cloud avant d'envoyer de l'audio ou du texte en ligne.",
  "provider.cloudCancelled": "Le traitement cloud a été annulé.",
  "provider.selectStt": "Choisissez un modèle vocal dans Modèles et voix.",
  "provider.selectTts":
    "Sélectionnez d'abord un modèle de synthèse vocale OpenRouter.",
  "provider.selectText":
    "Sélectionnez un modèle de réécriture dans Modèles et voix.",
  "provider.modelsLoaded.one":
    "{count} modèle compatible chargé depuis {provider}.",
  "provider.modelsLoaded.other":
    "{count} modèles compatibles chargés depuis {provider}.",
  "provider.taskModelsLoaded.one":
    "{count} modèle {task} chargé depuis {provider}.",
  "provider.taskModelsLoaded.other":
    "{count} modèles {task} chargés depuis {provider}.",
  "provider.keySaved":
    "Clé {provider} enregistrée dans le Gestionnaire d'identification Windows. Elle n'a été ni facturée ni utilisée pour une requête de test.",
  "provider.keyRemoved": "Clé enregistrée supprimée.",

  // Capture and transcription status
  "voice.localOnly":
    "Local uniquement\u00a0: le traitement cloud est désactivé.",
  "voice.localWhisper": "Transcrit sur cet appareil.",
  "voice.onlineModel": "Transcrit avec le modèle en ligne sélectionné.",
  "voice.sentForTranscription":
    "Enregistrement envoyé à Sonolect pour transcription.",
  "voice.cloudPolish": "Reconnaissance cloud et finition Gemini.",
  "voice.jobFailed": "La tâche audio du serveur a échoué ({status})",
  "voice.transcribeFailed": "La transcription cloud a échoué ({status})",
  "voice.polishFailed": "La finition cloud a échoué ({status})",
  "voice.uploadFailed": "L'envoi de l'audio au serveur a échoué ({status})",
  "audio.invalidFormat": "Format audio non valide.",
  "audio.tooLong": "Les enregistrements sont limités à trois minutes.",
  "audio.invalidSamples": "L'audio contient des échantillons non valides.",
  "voice.localUnavailableApp":
    "Transcription locale indisponible. Vérifiez le modèle installé dans Réglages. Aucun audio n'a été envoyé.",
  "voice.localUnavailablePreview":
    "L'aperçu dans le navigateur ne peut pas transcrire la parole. Utilisez l'application de bureau Sonolect. Cet enregistrement n'a été ni conservé ni envoyé.",
  "voice.previewCannotTranscribe":
    "L'aperçu dans le navigateur ne peut pas transcrire la parole. Utilisez l'application de bureau Sonolect pour enregistrer et transcrire. Rien n'a été enregistré ni envoyé.",
  "voice.notConfigured":
    "La transcription en ligne n'est pas configurée. Votre enregistrement est resté sur cet appareil.",
  "voice.unreachable":
    "Sonolect est injoignable, votre enregistrement est donc resté sur cet appareil.",
  "voice.unreachableBecause":
    "Sonolect est injoignable, votre enregistrement est donc resté sur cet appareil ({reason}).",
  "studio.keys.shift": "Maj",
  "studio.keys.esc": "Échap",
  // Bulle de dictée (la pastille flottante, dans sa propre fenêtre)
  "bubble.start": "Démarrer la dictée ({hotkey})",
  "bubble.idleTitle":
    "Cliquez ou appuyez sur {hotkey} pour dicter. Clic droit pour le menu.",
  "bubble.dictate": "Dicter",
  "bubble.cancel": "Annuler la dictée",
  "bubble.dismiss": "Fermer",
  "bubble.cancelTitle": "Annuler ({key})",
  "bubble.stop": "Arrêter et insérer",
  "bubble.phase.idle": "Prêt",
  "bubble.phase.listening": "Écoute",
  "bubble.phase.transcribing": "Transcription",
  "bubble.phase.inserted": "Inséré",
  "bubble.phase.copied": "Copié",
  "bubble.phase.error": "Dictée impossible",
  "bubble.queued": "Continuez : la prochaine dictée suit celle-ci.",
  "bubble.ask": "Posez votre question.",
  "bubble.secret": "Mot de passe : rien n’est conservé.",
  "bubble.secret.done": "Rien n’en a été conservé.",
  "bubble.secret.partly": "Il manque une partie. Rien n’est conservé.",
  "bubble.secret.translated":
    "Mot de passe : le texte était traduit, il n’a pas été collé. Redites-le dans ce champ.",
  "bubble.askedNext": "Votre question suit cette dictée.",
  "bubble.copiedDetail": "Copié. Appuyez sur {key} pour coller.",
  "bubble.pasteFailed":
    "Collage impossible. Vos mots sont enregistrés dans Sonolect.",
  "bubble.error.generic": "Une erreur s'est produite.",
  "bubble.error.micUnavailable": "Aucun micro détecté.",
  "bubble.error.micPermissionDenied": "L'accès au micro a été refusé.",
  "bubble.error.mediaRecorderUnsupported":
    "L'enregistrement n'est pas pris en charge ici.",
  "bubble.error.recordingError":
    "L'enregistrement s'est arrêté de façon inattendue.",
  "bubble.error.sendFailed": "La transcription a échoué.",
  "studio.privacy.problemRecordings": "Enregistrements\u00a0: {reason}",
  "studio.privacy.problemSettings": "Réglages\u00a0: {reason}",
  "studio.privacy.problemSync": "Synchronisation\u00a0: {reason}",
  "studio.privacy.problemKey": "Clé API ({provider})\u00a0: {reason}",
  "notice.noModel":
    "Il manque un modèle vocal. Téléchargez-en un, puis dictez.",
  "notice.noOnlineModel":
    "Aucun modèle vocal en ligne n’est choisi. Choisissez-en un, ou dictez sur cet ordinateur.",
  "notice.otherLanguage":
    "Le modèle vocal utilisé ne reconnaît pas la langue choisie. Choisissez un autre modèle, ou une autre langue.",
  "notice.micBlocked":
    "Sonolect n’a pas accès au micro. Autorisez-le dans les réglages de confidentialité du système.",
  "notice.micMissing":
    "Aucun micro n’a été trouvé. Branchez-en un, ou choisissez-en un autre.",
  "notice.micBusy":
    "Le micro ne s’ouvre pas. Une autre application l’utilise peut-être.",
  "notice.micAsks":
    "Autorisez le micro dans la fenêtre de Sonolect, puis parlez.",
  "notice.micOther":
    "Votre micro habituel n’est pas branché. Enregistrement avec « {name} ».",
  "notice.muted": "Le micro ne donne aucun son. Est-il coupé ?",
  "notice.silent":
    "Aucune voix n’est entendue. Rapprochez-vous, ou vérifiez le micro.",
  "notice.unplugged":
    "Le micro s’est arrêté. Ce que vous avez dit avant est gardé.",
  "notice.slept":
    "L’ordinateur s’est mis en veille, la dictée s’est donc arrêtée là.",
  "notice.sleptRecording":
    "L’ordinateur s’est mis en veille, l’enregistrement s’est donc arrêté là.",
  "notice.endsSoon": "Cette dictée se termine dans une minute.",
  "notice.stoppedSilence":
    "Dictée arrêtée : personne ne parlait depuis un moment.",
  "notice.stoppedLength": "Dictée arrêtée : elle a atteint sa durée maximale.",
  "notice.partMissing":
    "Une partie n’a pas pu être transcrite. L’enregistrement est dans la bibliothèque : réessayez là-bas.",
  "notice.tookOver":
    "Le service vocal n’a pas répondu. Votre modèle local a pris le relais.",
  "notice.keyRefused":
    "Le service vocal a refusé votre clé. L’enregistrement est dans la bibliothèque.",
  "notice.questionFirst":
    "Votre question passe d’abord. Dictez de nouveau après elle.",
  "notice.action.checkKey": "Vérifier la clé",
  "notice.action.getModel": "Obtenir un modèle",
  "notice.action.chooseOnlineModel": "Choisir un modèle",
  "notice.action.openMicSettings": "Ouvrir les réglages du système",
  "notice.action.chooseMicrophone": "Choisir un micro",
  "notice.action.goOn": "Continuer",
  "notice.action.openLibrary": "Ouvrir la bibliothèque",
  "studio.nav.calls": "Appels",
  "studio.call.title": "Enregistrer un appel",
  "studio.call.subtitle":
    "Ce que vous dites et ce que disent les autres, dans une seule note, avec qui a dit quoi.",
  "studio.call.you": "Vous",
  "studio.call.others": "Les autres",
  "studio.call.start": "Démarrer l’enregistrement",
  "studio.call.starting": "Démarrage…",
  "studio.call.howTo":
    "Rejoignez votre appel dans n’importe quelle application, puis démarrez ici. L’appel doit passer par cet ordinateur, avec un casque ou des haut-parleurs. Un casque sépare le mieux les deux côtés.",
  "studio.call.fromMicrophone": "Votre microphone",
  "studio.call.fromComputer": "Le son de cet ordinateur",
  "studio.call.limit":
    "L’enregistrement s’arrête de lui-même au bout de {time}.",
  "studio.call.stays":
    "L’appel est enregistré et transcrit sur cet ordinateur.",
  "studio.call.goesOnline":
    "Les deux côtés sont envoyés à {name} pour être transcrits.",
  "studio.call.settings": "Réglages des appels",
  "studio.call.preview":
    "Les appels s’enregistrent dans l’application Sonolect, pas dans cet aperçu.",
  "studio.call.onMac":
    "Sur un Mac, le son de l’ordinateur demande ffmpeg et le pilote gratuit BlackHole. Sans eux, seul votre côté est enregistré.",
  "studio.call.onLinux":
    "Sous Linux, le son de l’ordinateur demande les programmes pactl et parec, pour PulseAudio ou PipeWire. Sans eux, seul votre côté est enregistré.",
  "studio.call.noComputerSound":
    "Le son de cet ordinateur ne peut pas être enregistré pour le moment. Seul votre côté est enregistré.",
  "studio.call.agreeTitle": "Les autres sont-ils au courant\u00a0?",
  "studio.call.agreeBody":
    "Dans de nombreux pays, tous les participants doivent être d’accord avant qu’un appel soit enregistré. Prévenez-les d’abord. Sonolect ne le dit qu’une fois.",
  "studio.call.agreeStart": "Ils le savent, démarrer",
  "studio.call.ready": "Prêt",
  "studio.call.recording": "Enregistrement en cours",
  "studio.call.stop": "Arrêter l’enregistrement",
  "studio.call.discard": "Jeter",
  "studio.call.discardAsk":
    "Jeter cet appel\u00a0? Le son, le texte et les notes sont supprimés définitivement.",
  "studio.call.discardNot": "Le garder",
  "studio.call.level": "Volume\u00a0: {name}",
  "studio.call.muteHint":
    "Couper votre micro dans l’appel ne coupe pas cet enregistrement.",
  "studio.call.asideHint":
    "Ce que vous dictez dans une autre application ou demandez à l’assistant pendant ce temps n’est pas enregistré dans l’appel.",
  "studio.call.aside":
    "Vous parlez à Sonolect. L’appel ne vous enregistre pas tant que vous n’avez pas fini.",
  "studio.call.textTitle": "Ce qui est dit",
  "studio.call.textAfter": "Ce qui a été dit",
  "studio.call.textEmpty":
    "Le texte apparaît ici quelques secondes après que quelqu’un a parlé.",
  "studio.call.newest": "Aller au plus récent",
  "studio.call.notes": "Mes notes",
  "studio.call.notesHint":
    "Enregistrées avec l’appel à mesure que vous écrivez.",
  "studio.call.notesPlaceholder": "Décisions, noms, suite à donner…",
  "studio.call.quiet":
    "Personne n’a parlé depuis une minute. L’appel est-il terminé\u00a0?",
  "studio.call.goesOn": "Continuer",
  "studio.call.endsSoon.one":
    "L’enregistrement s’arrête dans une minute, à la limite que vous avez choisie.",
  "studio.call.endsSoon.other":
    "L’enregistrement s’arrête dans {count} minutes, à la limite que vous avez choisie.",
  "studio.call.tryAgain": "Réessayer",
  "studio.call.mic.blocked":
    "Sonolect n’a pas accès au microphone. Autorisez-le dans les réglages du système, puis réessayez.",
  "studio.call.mic.missing":
    "Aucun microphone n’est branché. Branchez-en un, il sera utilisé aussitôt.",
  "studio.call.mic.busy":
    "Une autre application garde le microphone pour elle. Sonolect continue d’essayer.",
  "studio.call.mic.gone":
    "Le microphone a été débranché. Sonolect en cherche un autre.",
  "studio.call.mic.muted":
    "Le microphone est coupé. Vérifiez l’interrupteur de votre casque ou les réglages du système.",
  "studio.call.mic.failed":
    "Le microphone ne donne rien. Sonolect continue d’essayer.",
  "studio.call.mic.othersGoOn": "Les autres sont enregistrés.",
  "studio.call.mic.never":
    "Rien n’est encore venu de votre microphone. Est-il coupé\u00a0?",
  "studio.call.mic.stopped":
    "Rien ne vient de votre microphone depuis un moment. Si vous avez parlé, vérifiez qu’il n’est pas coupé.",
  "studio.call.computer.never":
    "Aucun son n’est encore passé par cet ordinateur. Vérifiez que l’appel passe bien ici, et non par un téléphone.",
  "studio.call.computer.stopped":
    "On n’entend plus les autres depuis un moment. S’ils parlent, vérifiez par où passe l’appel.",
  "studio.call.computer.problem":
    "Les autres ne sont pas enregistrés pour le moment. {reason}",
  "studio.call.finishing": "Transcription des derniers mots…",
  "studio.call.doNotWait": "Ne pas attendre",
  "studio.call.doNotWaitHint":
    "L’appel est gardé dans tous les cas. La bibliothèque peut transcrire la suite plus tard.",
  "studio.call.saved": "L’appel est enregistré",
  "studio.call.full":
    "L’enregistrement a atteint la limite que vous avez choisie.",
  "studio.call.nobody":
    "Personne n’a été entendu dans cet appel. Le son est dans la bibliothèque.",
  "studio.call.notWritten":
    "Le texte de cet appel n’est pas encore là. Le son est enregistré\u00a0: ouvrez la bibliothèque et choisissez «\u00a0{action}\u00a0».",
  "studio.call.again": "Nouvel appel",
  "studio.call.openLibrary": "Ouvrir la bibliothèque",
  "studio.call.voicesOffer":
    "Sonolect peut distinguer les voix des autres. Il lui faut une fois un modèle de {size}, et tout se passe sur cet ordinateur.",
  "studio.call.voicesGet": "Le télécharger",
  "studio.call.voicesDownloading": "Téléchargement du modèle… {percent}\u00a0%",
  "studio.call.voicesListening":
    "Distinction des voix des autres… {percent}\u00a0%",
  "studio.call.voicesFound.one":
    "Une seule voix a été entendue du côté des autres.",
  "studio.call.voicesFound.other":
    "{count} voix ont été entendues du côté des autres.",
  "studio.call.voicesNone":
    "Aucune voix n’a pu être distinguée du côté des autres.",
  "studio.call.summaryNotes": "Inclure mes notes",
  "studio.call.summaryNotes.effect": "Le modèle de texte les lit alors aussi.",
  "studio.call.summaryNotes.away":
    "Le modèle de texte choisi n’est pas sur cet ordinateur. Vos notes lui sont alors envoyées avec la transcription.",
  "studio.call.voicesInEditor":
    "Les voix des autres ont reçu un nom dans la note ouverte dans l’éditeur. Enregistrez-la pour les garder.",
  "studio.call.event":
    "D’après votre calendrier\u00a0: {title}, de {from} à {to}",
  "studio.call.event.label": "D’après votre calendrier",
  "studio.call.event.choice": "{title}, de {from} à {to}",
  "studio.call.event.none": "Aucun événement",
  "studio.call.event.unused":
    "Dans votre calendrier à cette heure\u00a0: {title}, de {from} à {to}",
  "studio.call.event.use": "L’utiliser",
  "studio.call.event.remove": "Ne pas l’utiliser",
  "studio.call.names": "Qui est qui\u00a0?",
  "studio.call.names.invited":
    "Les personnes de l’événement de votre calendrier sont proposées. C’est à vous de dire à qui est chaque voix.",
  "studio.call.recent": "Vos derniers appels",
  "studio.call.untitled": "Appel",
  "studio.callSettings.title": "Appels",
  "studio.callSettings.longest": "Terminer un appel au bout de",
  "studio.callSettings.longest.effect":
    "Un enregistrement oublié s’arrête alors de lui-même. L’appel est gardé.",
  "studio.callSettings.reminder":
    "Proposer d’enregistrer quand un appel commence",
  "studio.callSettings.reminder.effect":
    "Quand une autre application utilise le microphone pendant quelques secondes, la bulle pose la question. Rien n’est enregistré sans votre accord.",
  "studio.words.calls":
    "réunion, conférence, visio, Teams, Zoom, Meet, deux côtés, participants",
  "studio.calendar.title": "Votre calendrier",
  "studio.calendar.hint":
    "Quand un appel commence, Sonolect cherche son événement dans votre calendrier. L’appel en reçoit le titre, et les personnes invitées sont proposées comme noms pour les voix. Rien n’est modifié dans le calendrier.",
  "studio.calendar.kind": "Calendriers",
  "studio.calendar.choose": "Choisir un fichier de calendrier",
  "studio.calendar.file.used":
    "Lu quand un appel commence. Un calendrier exporté reste tel qu’il était ce jour-là.",
  "studio.calendar.file.gone":
    "Ce fichier n’est plus là. Choisissez-le de nouveau.",
  "studio.calendar.address": "Ou l’adresse privée de votre calendrier",
  "studio.calendar.address.placeholder": "https://…",
  "studio.calendar.address.use": "Utiliser cette adresse",
  "studio.calendar.address.asking": "Lecture…",
  "studio.calendar.address.used": "Lue en ligne quand un appel commence.",
  "studio.calendar.address.waits":
    "«\u00a0Local uniquement\u00a0» est activé, donc cette adresse n’est pas lue. Un fichier de calendrier le serait.",
  "studio.calendar.address.secret":
    "Toute personne qui a cette adresse peut lire votre calendrier. Elle est gardée dans le coffre de clés de votre système.",
  "studio.calendar.remove": "Ne plus l’utiliser",
  "studio.calendar.where": "Où trouver l’adresse",
  "studio.calendar.where.google":
    "Google Agenda\u00a0: dans les paramètres, choisissez votre agenda, puis «\u00a0Intégrer l’agenda\u00a0» et «\u00a0Adresse secrète au format iCal\u00a0».",
  "studio.calendar.where.outlook":
    "Outlook sur le web\u00a0: dans les paramètres, choisissez «\u00a0Calendrier\u00a0», «\u00a0Calendriers partagés\u00a0» et «\u00a0Publier un calendrier\u00a0», puis copiez le lien ICS. Certaines entreprises ne le permettent pas.",
  "studio.calendar.where.apple":
    "Apple, sur iCloud.com\u00a0: ouvrez les informations de votre calendrier, activez «\u00a0Calendrier public\u00a0» et copiez l’adresse.",
  "studio.words.calendar":
    "ics, iCal, Google Agenda, Outlook, Apple, iCloud, rendez-vous, événements, titre, noms, invités, agenda",
  "studio.tray.recordCall": "Enregistrer un appel",
  "studio.tray.stopCall": "Arrêter l’enregistrement de l’appel",
  "studio.tray.inCall": "Sonolect\u00a0: enregistrement d’un appel",
  "studio.shortcuts.recordCall.what":
    "Démarre l’enregistrement d’un appel, puis l’arrête.",
  "studio.shortcuts.nextLanguage": "Langue de dictée suivante",
  "studio.shortcuts.notesWindow.what":
    "Ouvre vos notes dans une petite fenêtre, ou la referme.",
  "studio.shortcuts.nextLanguage.what":
    "Parcourt vos langues et montre la nouvelle. Elle compte à partir de la dictée suivante.",
  "bubble.phase.language": "Langue de dictée",
  "bubble.language.now": "Langue de dictée\u00a0: {language}",
  "bubble.language.next": "Dès la prochaine dictée\u00a0: {language}",
  "bubble.language.none": "Choisissez d’abord vos langues dans les réglages.",
  "bubble.phase.call": "Appel",
  "bubble.phase.callEnding": "Transcription de l’appel",
  "bubble.phase.callNoticed": "Enregistrer cet appel\u00a0?",
  "bubble.phase.message": "Sonolect",
  "bubble.message.staysInTray":
    "Sonolect reste actif près de l’horloge. Pour le quitter, faites un clic droit sur son icône.",
  "bubble.message.shortcutTaken":
    "Une autre application utilise {keys}. Ce raccourci n’a donc pas d’effet dans Sonolect.",
  "bubble.message.changeShortcut": "Changer le raccourci",
  "bubble.message.pageLoaded":
    "Sonolect ne répondait plus et a redémarré. Tout fonctionne à nouveau.",
  "bubble.message.pageLoadedRecording":
    "Sonolect ne répondait plus et a redémarré. Votre enregistrement est dans la bibliothèque.",
  "bubble.message.pageLoadedCall":
    "Sonolect a redémarré et n’enregistre plus votre appel. Ce qui précède se trouve dans la bibliothèque.",
  "bubble.message.pageLoadedFiles":
    "Sonolect a redémarré avant d’avoir transcrit tous vos fichiers. Ajoutez de nouveau ceux qui ne sont pas terminés.",
  "bubble.message.quietVoice":
    "Rien n’a été compris\u00a0: c’était très bas. Le mode Voix basse entend aussi un chuchotement.",
  "bubble.message.useQuietVoice": "L’activer",
  "bubble.callNoticed": "{app} utilise le microphone.",
  "bubble.callRecord": "L’enregistrer",
  "bubble.callSideSilent": "{name}\u00a0: aucun son",
  "studio.library.filterCalls": "Appels",
  "studio.library.kindCall": "Appel",
  "studio.library.addNotes": "Ajouter des notes",
  "studio.library.editNotes": "Modifier les notes",
  "studio.library.saveNotes": "Enregistrer les notes",
  "native.callFull": "L’appel a atteint sa durée maximale.",
  "native.callOneAtATime": "Un appel est déjà en cours d’enregistrement.",
  "studio.capture.title": "Début et fin d’une dictée",
  "studio.capture.never": "Jamais",
  "studio.capture.seconds": "{count} secondes",
  "studio.capture.oneMinute": "1 minute",
  "studio.capture.minutes": "{count} minutes",
  "studio.capture.ready": "Garder le micro prêt après une dictée",
  "studio.capture.ready.off": "Non, le fermer aussitôt",
  "studio.capture.ready.effect":
    "La dictée suivante démarre alors tout de suite, sans perdre le premier mot. Le système indique que le micro est utilisé. Tant que vous ne dictez pas, seul le dernier quart de seconde reste en mémoire, et rien n’est enregistré.",
  "studio.capture.tail": "Attendre votre dernière syllabe",
  "studio.capture.tail.off": "Non, arrêter aussitôt",
  "studio.capture.tail.upTo": "Jusqu’à {seconds} seconde",
  "studio.capture.tail.effect":
    "Si vous relâchez la touche en parlant encore. Quand vous vous taisez déjà, rien n’attend.",
  "studio.capture.silence": "Arrêter quand personne ne parle pendant",
  "studio.capture.silence.effect":
    "Pour une dictée oubliée. Ce que vous avez dit est quand même collé.",
  "studio.capture.longest": "Durée maximale d’une dictée",
  "studio.capture.longest.effect":
    "Vous êtes prévenu une minute avant. Les enregistrements du Studio n’ont pas cette limite.",
  "studio.capture.quiet": "Je chuchote ou je parle très bas",
  "studio.capture.quiet.effect":
    "Les mots prononcés tout bas sont amplifiés et ne passent plus pour du bruit. Dans un lieu bruyant, laissez cette option désactivée.",
  "studio.voiceStart.title": "Démarrer à la voix",
  "studio.voiceStart.on": "Démarrer quand je dis certains mots",
  "studio.voiceStart.on.effect":
    "Sans touche. Sonolect garde votre micro ouvert, et votre modèle vocal regarde les premiers mots après chaque silence. Ce qu’il entend n’est pas gardé et ne quitte jamais cet ordinateur. Windows affiche tout le temps son signe de micro.",
  "studio.voiceStart.words": "Les mots",
  "studio.voiceStart.words.effect":
    "Au moins six lettres, et rien que vous dites de toute façon. «\u00a0Hey\u00a0» et un nom conviennent bien.",
  "studio.voiceStart.opens": "Ce qu’ils démarrent",
  "studio.voiceStart.opens.effect":
    "Une dictée va là où se trouve votre curseur, comme avec le raccourci.",
  "studio.voiceStart.opens.dictation": "Une dictée",
  "studio.voiceStart.opens.question": "Une question à l’assistant",
  "studio.voiceStart.opens.question.effect":
    "Pour une question, Sonolect lit aussi ce qui est sélectionné dans l’application au premier plan, comme avec le raccourci.",
  "studio.voiceStart.pause": "Arrêter après une pause de",
  "studio.voiceStart.pause.effect":
    "Le raccourci l’arrête aussi, et Échap la supprime.",
  "studio.voiceStart.state.opens": "Ouverture du micro…",
  "studio.voiceStart.state.listening": "Attend «\u00a0{words}\u00a0».",
  "studio.voiceStart.state.inCall": "Pas pendant l’enregistrement d’un appel.",
  "studio.voiceStart.state.noModel":
    "Il faut pour cela un modèle vocal sur cet ordinateur.",
  "studio.voiceStart.state.bluetooth":
    "Pas avec un micro Bluetooth\u00a0: tout ce que vous écoutez aurait le son d’un appel téléphonique. Choisissez un autre micro.",
  "studio.voiceStart.state.noMicrophone":
    "Aucun micro ne donne de son. Sonolect réessaie tout seul, au moins une fois par minute.",
  "studio.voiceStart.slow":
    "Cet ordinateur met plus de deux secondes à comprendre les mots. Un modèle vocal plus petit est plus rapide.",
  "studio.voiceStart.problem":
    "Le modèle vocal n’a pas pu examiner ce qui a été dit : {problem}",
  "studio.voiceStart.try": "Essayer les mots",
  "studio.voiceStart.try.stop": "Arrêter l’essai",
  "studio.voiceStart.try.say":
    "Dites maintenant «\u00a0{words}\u00a0». Rien ne démarre pendant l’essai.",
  "studio.voiceStart.heard.starts":
    "Entendu\u00a0: «\u00a0{text}\u00a0» Cela démarre.",
  "studio.voiceStart.heard.nothing":
    "Entendu\u00a0: «\u00a0{text}\u00a0» Cela ne démarre rien.",
  "studio.voiceStart.accept": "Accepter aussi cela",
  "studio.voiceStart.learned": "Aussi accepté\u00a0:",
  "studio.voiceStart.learned.remove": "Retirer «\u00a0{text}\u00a0»",
  "studio.capture.languages": "Les langues que je parle",
  "studio.capture.languages.effect":
    "Quand la langue est sur « Auto », Sonolect choisit seulement parmi celles-ci. Le menu de l’icône dans la zone de notification ne montre qu’elles.",
  "studio.capture.languages.noHints":
    "Le modèle vocal utilisé détermine lui-même la langue. Cette liste décide de ce que montre le menu de l’icône dans la zone de notification et des modèles vocaux qui vous conviennent. Quand la langue est sur «\u00a0Auto\u00a0», aucune dictée ne démarre avec un modèle qui n’en reconnaît aucune.",
  "studio.capture.languages.any":
    "Aucune choisie : toutes les langues sont reconnues.",
  "studio.capture.languages.single":
    "Avec une seule langue, la dictée est plus rapide : il n’y a rien à deviner.",
  "studio.capture.languages.several":
    "Vous pouvez passer de l’une à l’autre pendant une dictée\u00a0: Sonolect l’entend après une courte pause.",
  "studio.capture.languages.fixed":
    "Langue de dictée choisie\u00a0: {language}. Tout ce que vous dites est écrit dans cette langue.",
  "studio.capture.languages.fixed.change":
    "Pour passer de l’une à l’autre pendant une dictée, laissez Sonolect détecter la langue.",
  "studio.capture.languages.detect": "Détecter la langue",
  "studio.capture.languages.full": "{count} langues au maximum.",
  "studio.capture.keep": "Ce qui reste d’une dictée",
  "studio.capture.memory": "Mémoire",
  "studio.capture.keep.effect":
    "Pour les dictées dans d’autres applications. Les enregistrements du Studio sont toujours gardés.",
  "studio.capture.keep.all": "Le texte et le son",
  "studio.capture.keep.all.effect":
    "Vous pouvez réécouter et retranscrire dans la bibliothèque.",
  "studio.capture.keep.text": "Le texte seulement",
  "studio.capture.keep.text.effect":
    "Le son est supprimé dès qu’il est transcrit. Après un échec, il reste un jour pour pouvoir réessayer.",
  "studio.capture.keep.nothing": "Rien",
  "studio.capture.keep.nothing.effect":
    "Le texte est collé et ne laisse aucune trace dans Sonolect, pas même dans les chiffres de Statistiques. Après un échec, le son reste une heure pour pouvoir réessayer.",
  "studio.capture.free": "Libérer la mémoire du modèle vocal après",
  "studio.capture.free.effect":
    "Temps passé sans dicter. La dictée suivante recharge le modèle pendant que vous parlez, son texte arrive donc un peu plus tard.",
  "studio.capture.free.now": "La libérer maintenant",
  "studio.capture.free.done":
    "La mémoire est libérée. La prochaine dictée rechargera le modèle.",
  "studio.mic.order": "Si ce micro n’est pas branché",
  "studio.mic.order.effect":
    "Le premier micro branché de cette liste enregistre.",
  "studio.mic.away": "Non branché",
  "studio.mic.moveUp": "Monter {name}",
  "studio.mic.moveDown": "Descendre {name}",
  "studio.mic.forget": "Retirer {name} de la liste",
  "studio.mic.add": "Ajouter un micro",
  "studio.mic.add.choose": "Choisir…",
  "studio.mic.virtual": "Appareils virtuels",
  "studio.mic.bluetoothHint":
    "Avec un casque Bluetooth, l’enregistrement baisse la qualité du son que vous entendez. Le micro de l’ordinateur l’évite.",
  "native.modelInUse":
    "Le modèle vocal est utilisé. Réessayez après cet enregistrement.",
  "native.micSettingsNotOpened":
    "Les réglages du micro du système n’ont pas pu être ouverts.",
  "native.downloadRunning": "Un téléchargement de modèle est déjà en cours.",
  "native.cannotLoadModel":
    "Impossible de charger le modèle vocal\u00a0: {reason}",
  "native.cannotSaveRecording":
    "Impossible d'enregistrer l'audio\u00a0: {reason}",
  "native.chooseFormat": "Choisissez une sortie MP3, WAV ou PCM.",
  "native.localTtsLinux":
    "La synthèse vocale locale sous Linux nécessite espeak-ng.",
  "native.localTtsRate": "Choisissez une vitesse de lecture entre 0,5x et 2x.",
  "native.localTtsEmpty": "La synthèse vocale locale a produit un audio vide.",
  "native.localTtsVoicesRead":
    "Impossible de lire les voix système installées.",
  "native.localTtsUnavailable":
    "La synthèse vocale locale n'est pas disponible sur cette plateforme.",
  "native.chooseModel": "Choisissez un modèle valide dans le catalogue.",
  "native.keyDeleteFailed": "Impossible de supprimer la clé enregistrée.",
  "native.deleteFailed": "Impossible de supprimer {name}\u00a0: {reason}",
  "native.providerInit":
    "Impossible d'initialiser la connexion au fournisseur.",
  "native.modelsLoadFailed":
    "Impossible de charger les modèles. Vérifiez votre connexion Internet.",
  "native.credentialRead":
    "Impossible de lire le stockage d'identifiants du système.",
  "native.credentialSave":
    "Impossible d'enregistrer la clé dans le stockage d'identifiants du système.",
  "native.credentialUnavailable":
    "Le stockage d'identifiants du système est indisponible.",
  "native.invalidKey":
    "Saisissez une clé API valide, sans espace ni retour à la ligne.",
  "native.ttsLength": "Saisissez entre 1 et 12 000 caractères à synthétiser.",
  "native.ttsLengthVoice":
    "Saisissez entre 1 et 12 000 caractères et une voix valide.",
  "native.installModel":
    "Installez d'abord le modèle vocal local dans Réglages.",
  "native.invalidPcm":
    "Audio PCM 16 bits mono ou fréquence d'échantillonnage non valide.",
  "native.invalidWav": "Audio WAV non valide\u00a0: {reason}",
  "native.invalidCatalog": "Catalogue de modèles non valide.",
  "native.invalidModelPath": "Chemin de modèle non valide",
  "native.invalidRecordingId": "Identifiant d'enregistrement non valide.",
  "native.invalidRecordingSize": "Taille d'enregistrement non valide.",
  "native.invalidTextResponse": "Réponse texte non valide.",
  "native.invalidTranscription": "Réponse de transcription non valide.",
  "native.localPcm":
    "La reconnaissance locale exige un audio PCM mono à 16 kHz.",
  "native.checksum":
    "La vérification du modèle a échoué. Relancez le téléchargement.",
  "native.diskNeeds":
    "Il manque {size} Mo d’espace libre sur le disque pour ce téléchargement.",
  "native.downloadStopped": "Le téléchargement a été arrêté.",
  "native.recordingFirst": "Terminez d’abord votre enregistrement.",
  "native.modelNotDeleted": "Le modèle n’a pas pu être supprimé.",
  "native.notWhisper":
    "Ce fichier n’est pas un modèle Whisper ou Parakeet pour whisper.cpp (.bin).",
  "native.modelIncomplete": "Ce fichier est endommagé ou incomplet.",
  "native.modelDamaged":
    "Ce modèle vocal est endommagé. Supprimez-le, puis téléchargez-le à nouveau.",
  "native.otherLanguage":
    "Ce modèle vocal ne reconnaît pas la langue choisie. Choisissez un autre modèle dans les réglages.",
  "native.discoveryInterrupted": "La recherche de modèles a été interrompue.",
  "native.downloadFailed":
    "Le téléchargement du modèle a échoué\u00a0: {reason}",
  "native.modelTooLarge": "Le modèle dépasse la taille attendue.",
  "native.noAudio": "Aucun audio n'a été enregistré.",
  "native.transcriptionInterrupted":
    "La transcription en ligne a été interrompue.",
  "native.zenNoSpeech":
    "OpenCode Zen ne propose pas d'API vocale dédiée. Utilisez OpenRouter pour la voix en ligne, ou Whisper local pour la transcription.",
  "native.processingInterrupted":
    "Le traitement a été interrompu. Relancez cet enregistrement.",
  "native.tooLong": "L'enregistrement dépasse la limite de trois minutes.",
  "native.speechServerAddress":
    "Indiquez d’abord l’adresse de votre serveur vocal dans Modèles et voix.",
  "native.speechServerElsewhere":
    "Le mode local uniquement est activé. Ce serveur vocal tourne sur un autre ordinateur\u00a0: rien n’a été envoyé.",
  "native.speechModelMissing":
    "Choisissez d’abord un modèle vocal dans Modèles et voix.",
  "native.saveKeyFirst":
    "Enregistrez d'abord la clé API de ce fournisseur dans Modèles et voix.",
  "native.speechInterrupted": "La génération de l'audio a été interrompue.",
  "native.noEditableText": "Le modèle n'a renvoyé aucun texte exploitable.",
  "native.connectionFailed":
    "La connexion au fournisseur a échoué ou a expiré.",
  "native.responseTooLarge":
    "La réponse du fournisseur dépasse la taille autorisée.",
  "native.responseInterrupted": "La réponse du fournisseur a été interrompue.",
  "native.providerCatalog":
    "Le fournisseur a renvoyé un catalogue de modèles non valide.",
  "native.unexpectedAudio":
    "Le fournisseur a renvoyé un format audio inattendu. Vérifiez les réglages de format du modèle.",
  "native.emptyAudio": "Le fournisseur a renvoyé un audio vide.",
  "native.noTranscriptField":
    "Le fournisseur n'a renvoyé aucune transcription.",
  "native.notWhisperModel":
    "Le fichier sélectionné n’est pas un modèle vocal que Sonolect connaît.",
  "native.unknownProvider": "Fournisseur de modèles inconnu.",
  "native.unsupportedRate":
    "Fréquence d'échantillonnage PCM non prise en charge.",
  "native.engineUnavailable": "Moteur vocal indisponible",
  "native.engineNotRunning": "Le moteur vocal n’est pas en marche.",
  "native.engineStopped": "Le moteur vocal s’est arrêté\u00a0: {reason}.",
  "native.modelPathRequired": "Indiquez le chemin d’un modèle vocal",
  "native.keyRejected":
    "Le fournisseur a refusé cette clé API ou l'accès à ce modèle.",
  "native.needsCredits": "Le compte du fournisseur n'a plus de crédits.",
  "native.rateLimited":
    "Le fournisseur limite le nombre de requêtes. Réessayez plus tard.",
  "native.modelUnavailable":
    "Le modèle ou la voix est indisponible, ou ne prend pas en charge ces options. Actualisez le catalogue et vérifiez la sélection.",
  "native.requestFailed":
    "La requête au fournisseur a échoué. Vérifiez la connexion et réessayez.",
  "studio.segments.viewLabel": "Vue de l'éditeur",
  "studio.segments.viewText": "Texte",
  "studio.segments.viewSegments": "Segments",
  "studio.segments.listLabel": "Segments de la transcription",
  "studio.segments.empty":
    "Enregistrez ou saisissez du texte pour le voir en segments.",
  "studio.segments.hint":
    "Cochez des segments pour les fusionner, les scinder ou leur attribuer un intervenant.",
  "studio.segments.hintPlay":
    "Cochez des segments pour les fusionner, les scinder ou leur attribuer un intervenant. Cliquez sur un horodatage pour écouter à partir de là.",
  "studio.segments.merge": "Fusionner",
  "studio.segments.split": "Scinder",
  "studio.segments.splitTitle":
    "Scinde à l'emplacement du curseur, ou au milieu. Ctrl + Entrée scinde aussi pendant la saisie.",
  "studio.segments.selected.one": "{count} segment sélectionné",
  "studio.segments.selected.other": "{count} segments sélectionnés",
  "studio.segments.clearSelection": "Tout désélectionner",
  "studio.segments.speakerForSelection": "Intervenant de la sélection",
  "studio.segments.applySpeaker": "Appliquer",
  "studio.segments.speakerPlaceholder": "Intervenant",
  "studio.segments.select": "Sélectionner le segment {number}",
  "studio.segments.speakerOf": "Intervenant du segment {number}",
  "studio.segments.textOf": "Texte du segment {number}",
  "studio.segments.moveUp": "Monter le segment {number}",
  "studio.segments.moveDown": "Descendre le segment {number}",
  "studio.segments.playFrom": "Écouter à partir de {time}",
  "studio.segments.pauseAt": "Mettre en pause à {time}",
  "studio.segments.approx": "Horodatage estimé",
  "studio.segments.saveToLibrary": "Enregistrer dans la bibliothèque",
  "studio.segments.saved": "Enregistré dans votre bibliothèque.",
  "studio.segments.savedAsText":
    "Enregistré dans votre bibliothèque comme un texte à part. Les enregistrements restent tels quels.",
  "studio.segments.savedRefined":
    "Enregistré dans votre bibliothèque. Le texte corrigé y est conservé sous « Avant ».",
  "studio.segments.learned.one":
    "{words} est maintenant dans votre dictionnaire.",
  "studio.segments.learned.other":
    "Maintenant dans votre dictionnaire\u00a0: {words}.",
  "studio.segments.remember": "Ajouter {words} à votre dictionnaire\u00a0?",
  "studio.segments.savedWithCopy":
    "Enregistré. Cet enregistrement avait changé sur un autre appareil entre-temps\u00a0: cette version est conservée comme copie de conflit dans votre bibliothèque.",
  "studio.library.listen": "Écouter",
  "studio.library.pause": "Pause",
  "studio.library.synced": "Synchronisé",
  "studio.library.noAudio":
    "L'enregistrement reste sur l'appareil qui l'a fait.",
  "studio.library.conflictOf": "Copie de conflit de la note du {date}",
  "studio.library.conflictCopy": "Copie de conflit",
  "studio.library.saveAudio": "Enregistrer l'audio",
  "native.audioGone":
    "L'audio de cet enregistrement n'est plus sur cet appareil.",
  "native.recordingGone":
    "Cet enregistrement n'est plus dans votre bibliothèque.",
  "native.editTooLarge":
    "La transcription modifiée est trop volumineuse pour être enregistrée.",
  "native.segmentOrder": "Un segment se termine avant de commencer.",
  "native.speakerTooLong":
    "Les noms d'intervenants peuvent contenir jusqu'à 80 caractères.",
  "capture.recorderBehind":
    "L'enregistreur ne suit plus le microphone. L'enregistrement a été arrêté et sauvegardé.",
  "native.fourHourLimit":
    "L'enregistrement a atteint la limite de quatre heures.",
  "native.notInProgress": "Cet enregistrement n'est plus en cours.",
  "native.cannotReadRecording":
    "Impossible de lire l'enregistrement\u00a0: {reason}",
  "studio.transcribe.progress": "Transcription en cours… {done} sur {total}",
  "studio.mic.title": "Microphone",
  "studio.mic.meta": "L'entrée qui enregistre votre voix",
  "studio.mic.choose": "Enregistrer avec",
  "studio.mic.systemDefault": "Micro par défaut du système",
  "studio.mic.numbered": "Microphone {position}",
  "studio.mic.notConnected": "Micro choisi (non connecté)",
  "studio.mic.notConnectedHint":
    "Le micro choisi n'est pas connecté. En attendant, les enregistrements utilisent le micro par défaut du système.",
  "studio.mic.namesHint":
    "Les noms des micros apparaissent une fois l'accès autorisé. Lancez un test pour l'autoriser.",
  "studio.mic.test": "Tester le micro",
  "studio.mic.stopTest": "Arrêter le test",
  "studio.mic.testHint":
    "Parlez normalement\u00a0: la barre doit suivre votre voix. Rien n'est enregistré.",
  "studio.mic.level": "Niveau du micro",
  "studio.mic.fellBack":
    "Le micro choisi n'est pas connecté\u00a0: le micro par défaut du système est utilisé.",
  "toast.micFellBack":
    "Micro choisi introuvable. Enregistrement avec le micro par défaut du système.",
  "studio.storage.format": "Format des enregistrements",
  "studio.storage.wav": "Qualité voix (WAV, 16 kHz mono)",
  "studio.storage.opus": "Qualité voix, compressé (Opus, 10× plus léger)",
  "studio.storage.hq":
    "Haute qualité (Opus, 48 kHz, stéréo si la source l'est)",
  "studio.storage.compressNow": "Compresser les enregistrements",
  "studio.storage.compressing": "Compression…",
  "studio.storage.compressed.one":
    "{count} enregistrement compressé, {size} libérés.",
  "studio.storage.compressed.other":
    "{count} enregistrements compressés, {size} libérés.",
  "studio.storage.nothingToCompress":
    "Tous les enregistrements sont déjà compressés.",
  "studio.storage.failed.one":
    "{count} enregistrement n'a pas pu être compressé et reste tel quel.",
  "studio.storage.failed.other":
    "{count} enregistrements n'ont pas pu être compressés et restent tels quels.",
  "studio.storage.savedOpus":
    "Les nouveaux enregistrements sont compressés une fois transcrits. Vous pouvez toujours les écouter et les transcrire à nouveau.",
  "studio.storage.savedWav":
    "Les nouveaux enregistrements sont conservés en WAV, en qualité voix. Ceux déjà compressés le restent.",
  "studio.storage.savedHq":
    "Les nouveaux enregistrements sont conservés en 48 kHz, en stéréo si la source l'est. Les fichiers importés et les anciens enregistrements sont compressés en qualité voix.",
  "studio.transcribe.liveLabel": "Entendu jusqu'ici",
  "capture.keptForRetry":
    "{error} L'enregistrement est dans votre Bibliothèque, où vous pouvez le transcrire à nouveau.",
  "native.invalidCompressed": "Audio compressé invalide.",
  "native.cannotCompress":
    "Impossible d'écrire l'audio compressé\u00a0: {reason}",
  "native.opusError": "Erreur Opus\u00a0: {reason}",
  "studio.source.label": "Enregistrer depuis",
  "studio.source.microphone": "Le microphone",
  "studio.source.system": "Le son de cet ordinateur",
  "studio.source.systemHint":
    "Le bouton d'enregistrement capte ce qui est joué sur cet ordinateur, une réunion ou une vidéo par exemple. Un raccourci de dictée pressé quand Sonolect est au premier plan fait de même. La dictée dans d'autres applications et la bulle utilisent toujours le microphone.",
  "studio.dock.recordingSystem": "Enregistrement du son de l'ordinateur…",
  "native.noPlaybackDevice": "Aucun périphérique de lecture à enregistrer.",
  "native.playbackFormat":
    "Impossible de lire le format de lecture\u00a0: {reason}",
  "native.playbackNoFormat":
    "Le périphérique de lecture n'indique aucun format audio.",
  "native.playbackUnsupported":
    "Format de lecture non pris en charge\u00a0: {format}.",
  "native.systemAudioCannotStart":
    "Impossible de démarrer l'enregistrement du son de l'ordinateur\u00a0: {reason}",
  "native.systemAudioCannotRecord":
    "Impossible d'enregistrer le son de l'ordinateur\u00a0: {reason}",
  "native.systemAudioStoppedReason":
    "Le son de l'ordinateur n'est plus enregistré\u00a0: {reason}",
  "native.systemAudioStopped": "Le son de l'ordinateur n'est plus enregistré.",
  "native.systemAudioStoppedUnexpectedly":
    "L'enregistrement du son de l'ordinateur s'est arrêté de façon inattendue.",
  "native.systemAudioDidNotStart":
    "L'enregistrement du son de l'ordinateur n'a pas démarré.",
  "native.systemAudioUnavailable":
    "La capture du son de l'ordinateur n'est pas disponible sur cette plateforme.",
  "native.systemRecorderCannotStart":
    "Impossible de démarrer l'enregistreur du son de l'ordinateur\u00a0: {reason}",
  "native.systemRecorderCannotRead":
    "Impossible de lire l'enregistreur du son de l'ordinateur.",
  "native.noMonitorSource": "Aucune source de contrôle PulseAudio trouvée.",
  "native.pactlFailed": "Échec de pactl\u00a0: {reason}",
  "native.systemAudioBusy": "Le son de l'ordinateur n'est pas disponible.",
  "native.ffmpegNeeded":
    "ffmpeg est nécessaire pour enregistrer le son de l'ordinateur.",
  "native.invalidPcmFormat":
    "Fréquence d'échantillonnage ou nombre de canaux non valide.",
  "native.invalidPcmFrames": "Audio PCM 16 bits ou taille de trame non valide.",
  "native.pcmFormatChanged":
    "Le format audio a changé pendant l'enregistrement.",
  "native.invalidQuality": "Qualité d'enregistrement non valide.",
  "native.cannotConvert": "Impossible de convertir l'audio\u00a0: {reason}",
  "native.syncNotAvailable":
    "La synchronisation n'est pas disponible dans cette version de Sonolect.",
  "native.syncKeychainLinux":
    "La synchronisation est indisponible sur ce système\u00a0: elle garde sa clé dans un trousseau (Secret Service, comme GNOME Keyring ou KWallet), et aucun n'est lancé.",
  "native.syncKeychainUnavailable":
    "La synchronisation est indisponible sur ce système\u00a0: le trousseau n'a pas pu être ouvert.",
  "native.syncKeychainFailed":
    "La clé de synchronisation n'a pas pu être lue ou enregistrée dans le trousseau.",
  "native.syncInvalidKey": "Ce n'est pas une clé de synchronisation valide.",
  "native.syncKeyExists":
    "La synchronisation est déjà activée avec une autre clé. Désactivez-la d'abord.",
  "native.syncStateFailed":
    "L'état de la synchronisation n'a pas pu être enregistré.",
  "native.syncInterrupted": "La synchronisation a été interrompue.",
  "native.syncInvalidNote": "Note synchronisée non valide.",
  // Speaker detection
  "studio.speakers.detect": "Détecter les intervenants",
  "studio.speakers.oneRecording":
    "Les intervenants ne se détectent que dans un texte issu d’un seul enregistrement.",
  "studio.speakers.count": "Intervenants",
  "studio.speakers.auto": "Auto",
  "studio.speakers.label": "Intervenant {number}",
  "studio.speakers.consent":
    "Télécharger le modèle d'intervenants de {size}\u202f? Votre audio reste sur cet appareil.",
  "studio.speakers.download": "Télécharger",
  "studio.speakers.notNow": "Plus tard",
  "studio.speakers.downloading":
    "Téléchargement du modèle d'intervenants… {progress}\u00a0%",
  "studio.speakers.keepOrReplace":
    "Certains segments ont déjà un nom. Les garder ou les remplacer\u202f?",
  "studio.speakers.keep": "Garder les noms",
  "studio.speakers.replace": "Remplacer les noms",
  "studio.speakers.cancel": "Annuler",
  "studio.speakers.detecting": "Détection des intervenants… {progress}\u00a0%",
  "studio.speakers.found.one": "{count} intervenant trouvé.",
  "studio.speakers.found.other": "{count} intervenants trouvés.",
  "studio.speakers.noSpeech":
    "Aucune parole n'a été trouvée dans cet enregistrement.",
  "studio.speakers.stale":
    "Une autre transcription a été ouverte, aucun nom n'a donc été modifié.",
  "studio.speakers.legend": "Intervenants de cette transcription",
  "studio.speakers.rename": "Renommer {name} partout",
  "studio.speakers.segments.one": "{count} segment",
  "studio.speakers.segments.other": "{count} segments",
  "studio.settings.speakerModelTitle": "Modèle d'intervenants",
  "studio.settings.speakerModelMeta": "Détection des intervenants · CPU",
  "studio.settings.speakerModelReady":
    "Le modèle d'intervenants est sur cet ordinateur.",
  "studio.settings.speakerModelMissing":
    "Téléchargez-le une fois pour détecter qui parle dans un enregistrement. Votre audio reste sur cet appareil.",
  "studio.settings.speakerModelInstall": "Télécharger le modèle d'intervenants",
  "studio.settings.speakerModelReinstall":
    "Réinstaller le modèle d'intervenants",
  "studio.settings.speakerModelDownloaded":
    "Modèle d'intervenants téléchargé et somme de contrôle vérifiée.",
  "native.speakersCancelled": "La détection des intervenants a été annulée.",
  "native.speakersBusy": "La détection des intervenants est déjà en cours.",
  "native.speakerCount": "Choisissez entre 2 et 8 intervenants.",
  "native.speakerModelMissing": "Téléchargez d'abord le modèle d'intervenants.",
  "native.speakerModelDamaged":
    "Le modèle d'intervenants était endommagé et a été supprimé. Téléchargez-le à nouveau.",
  "native.speakersStillRecording":
    "Terminez l'enregistrement avant de détecter les intervenants.",
  "native.speakerModelUnreadable":
    "Impossible de lire le modèle d'intervenants\u00a0: {reason}",
  "native.speakerModelLoad":
    "Impossible de charger le modèle d'intervenants\u00a0: {reason}",
  "native.speakerModelFailed":
    "Le modèle d'intervenants a échoué\u00a0: {reason}",
  "studio.transcribe.new": "Nouveau",
  "studio.transcribe.newHint":
    "Commence une transcription vide. Annuler fait revenir celle-ci.",
  "studio.dictationSettings.title": "Autour du curseur",
  "studio.dictationSettings.learning": "Apprendre de vous",
  "studio.dictationSettings.spaceAfter":
    "Ajouter une espace après chaque dictée",
  "studio.dictationSettings.spaceAfter.effect":
    "Pour que la suivante ne la touche pas. Pas après un extrait dit seul, comme une adresse e-mail.",
  "toast.notSaved":
    "Ce changement n’a pas pu être enregistré\u00a0: l’espace réservé aux réglages est plein. Effacez du texte dans le Studio, puis réessayez.",
  "studio.common.cancel": "Annuler",
  "studio.vocab.import": "Importer",
  "studio.vocab.export": "Exporter",
  "studio.vocab.select": "Sélectionner",
  "studio.vocab.selectAll.one": "Sélectionner {count} entrée",
  "studio.vocab.selectAll.other": "Tout sélectionner ({count})",
  "studio.vocab.deleteSelected.one": "Supprimer {count}",
  "studio.vocab.deleteSelected.other": "Supprimer {count}",
  "studio.vocab.star": "Mettre {name} en premier",
  "studio.vocab.star.effect":
    "Le moteur vocal tient compte en premier des mots marqués d’une étoile.",
  "studio.vocab.star.order":
    "Les mots marqués d’une étoile sont en tête de la liste.",
  "studio.vocab.learned": "Appris d’une correction",
  "studio.vocab.onlyLearned": "Appris\u00a0: {count}",
  "studio.vocab.more": "Afficher la suite ({count} restantes)",
  "studio.vocab.deleted.one": "{count} entrée supprimée.",
  "studio.vocab.deleted.other": "{count} entrées supprimées.",
  "studio.vocab.imported.one": "{count} entrée importée.",
  "studio.vocab.imported.other": "{count} entrées importées.",
  "studio.vocab.file.tooLarge":
    "Ce fichier dépasse 10\u00a0Mo. Divisez-le en fichiers plus petits.",
  "studio.vocab.file.nothing":
    "Aucune entrée trouvée dans {name}. Mettez un mot par ligne, ou deux colonnes\u00a0: ce qui est dit, puis ce qu’il faut écrire.",
  "studio.vocab.file.unreadable": "Impossible de lire {name}.",
  "studio.vocab.file.new.one": "{count} nouvelle",
  "studio.vocab.file.new.other": "{count} nouvelles",
  "studio.vocab.file.changed.one": "{count} modifiée",
  "studio.vocab.file.changed.other": "{count} modifiées",
  "studio.vocab.file.same.one": "{count} déjà présente",
  "studio.vocab.file.same.other": "{count} déjà présentes",
  "studio.vocab.file.skipped.one": "{count} ligne non comprise",
  "studio.vocab.file.skipped.other": "{count} lignes non comprises",
  "studio.vocab.file.left.one": "{count} laissée de côté, la liste est pleine",
  "studio.vocab.file.left.other":
    "{count} laissées de côté, la liste est pleine",
  "studio.vocab.file.take.one": "Ajouter {count} entrée",
  "studio.vocab.file.take.other": "Ajouter {count} entrées",
  "studio.vocab.file.state.new": "Nouvelle",
  "studio.vocab.file.state.changed": "Change la vôtre",
  "studio.vocab.file.state.same": "Déjà présente",
  "studio.vocab.file.state.left": "Liste pleine",
  "studio.vocab.file.tickAll.one": "Prendre {count} entrée",
  "studio.vocab.file.tickAll.other": "Tout prendre ({count})",
  "studio.vocab.file.search": "Rechercher dans le fichier",
  "studio.vocab.file.empty": "Rien trouvé dans ces colonnes.",
  "studio.vocab.file.plain": "Convertir la mise en forme web en texte simple",
  "studio.vocab.file.columnNamed": "Colonne {number}\u00a0: {text}",
  "studio.vocab.file.columnOf":
    "Colonne {number}, commence par «\u00a0{text}\u00a0»",
  "studio.vocab.file.noColumn": "Pas dans ce fichier",
  "studio.vocab.file.heading": "La première ligne nomme les colonnes",
  "studio.snippets.variables": "Se remplit tout seul\u00a0:",
  "studio.snippets.preview": "Collé maintenant\u00a0: {text}",
  "studio.snippets.unknown":
    "Collé tel quel, car cela ne correspond à rien\u00a0: {names}",
  "studio.snippets.variable.date": "Date",
  "studio.snippets.variable.dateLong": "Date longue",
  "studio.snippets.variable.dateIso": "2026-12-31",
  "studio.snippets.variable.time": "Heure",
  "studio.snippets.variable.weekday": "Jour de la semaine",
  "studio.snippets.variable.name": "Mon nom",
  "studio.snippets.variable.firstName": "Mon prénom",
  "studio.snippets.variable.email": "Mon e-mail",
  "studio.snippets.variable.clipboard": "Ce que j’ai copié",
  "studio.snippets.variable.cursor": "Curseur ici",
  "studio.snippets.clipboardHint":
    "Ce que vous avez copié n’est lu que lorsque vous dites l’extrait, et jamais s’il vient d’un gestionnaire de mots de passe. Le texte est collé, mais pas conservé\u00a0: votre bibliothèque montre seulement où il était.",
  "studio.snippets.cursorHint":
    "Le curseur va à sa place dans la plupart des applications. Dans un terminal, il reste à la fin.",
  "studio.snippets.warnClipboard.one":
    "L’extrait «\u00a0{name}\u00a0» colle ce que vous avez copié en dernier. Lisez-le avant de l’ajouter\u00a0: il pourrait mettre quelque chose de privé dans un message.",
  "studio.snippets.warnClipboard.other":
    "{count} extraits collent ce que vous avez copié en dernier. Lisez-les avant de les ajouter\u00a0: ils pourraient mettre quelque chose de privé dans un message.",
  "studio.snippets.you": "À propos de vous",
  "studio.snippets.you.hint":
    "Pour les extraits qui contiennent votre nom ou votre e-mail. Gardé sur cet appareil.",
  "studio.snippets.you.name": "Votre nom",
  "studio.snippets.you.email": "Votre e-mail",
  "studio.rules.title": "Style d’écriture",
  "studio.rules.hint":
    "Comment vos paroles sont écrites. Cela se fait sur votre ordinateur, avant toute correction par l’IA.",
  "studio.rules.written": "Soigné",
  "studio.rules.written.effect": "Majuscules, points, sans «\u00a0euh\u00a0».",
  "studio.rules.chat": "Message",
  "studio.rules.chat.effect": "Pas de point après une phrase seule.",
  "studio.rules.small": "Minuscules",
  "studio.rules.small.effect":
    "Décontracté\u00a0: ni majuscules, ni point final.",
  "studio.rules.asSaid": "Tel quel",
  "studio.rules.asSaid.effect": "Chaque mot reste, même «\u00a0euh\u00a0».",
  "studio.rules.example":
    "Euh, le le rapport est prêt. Virgule, appelle-moi dans vingt-cinq minutes.",
  "studio.rules.said": "Ce que vous dites",
  "studio.rules.result": "Ce qui est écrit",
  "studio.rules.more": "Régler chaque règle",
  "studio.rules.capitals": "Mettre une majuscule en début de phrase",
  "studio.rules.capitals.effect":
    "Les noms de votre dictionnaire gardent toujours la leur.",
  "studio.rules.fillers": "Retirer les «\u00a0euh\u00a0» et les mots répétés",
  "studio.rules.fillers.effect":
    "«\u00a0Le le rapport\u00a0» devient «\u00a0le rapport\u00a0». «\u00a0Très très\u00a0» reste.",
  "studio.rules.punctuation": "Écrire la ponctuation dictée",
  "studio.rules.punctuation.effect":
    "Faites une pause, dites «\u00a0point d’interrogation\u00a0» ou «\u00a0virgule\u00a0», et continuez. «\u00a0Ouvrez les guillemets … fermez les guillemets\u00a0» marche sans pause.",
  "studio.rules.lists": "Écrire des listes",
  "studio.rules.lists.effect":
    "Dites «\u00a0numéro un …, numéro deux …\u00a0», ou «\u00a0nouvelle puce\u00a0» avant chaque élément.",
  "studio.rules.digits": "Écrire les nombres en chiffres",
  "studio.rules.digits.effect":
    "À partir de 10, en français et en anglais\u00a0: «\u00a0vingt-cinq pour cent\u00a0» devient «\u00a025\u00a0%\u00a0».",
  "studio.rules.finalStop": "Point à la fin",
  "studio.rules.finalStop.always": "Toujours",
  "studio.rules.finalStop.several": "Seulement après plusieurs phrases",
  "studio.rules.finalStop.never": "Jamais",
  "studio.rules.moreFillers": "Retirer aussi",
  "studio.rules.moreFillers.placeholder": "en gros, du coup",
  "studio.keys.space": "Espace",
  "studio.keys.enter": "Entrée",
  "studio.keys.backspace": "Retour arrière",
  "studio.keys.delete": "Suppr",
  "studio.keys.insert": "Inser",
  "studio.keys.home": "Début",
  "studio.keys.end": "Fin",
  "studio.keys.pageUp": "Page préc.",
  "studio.keys.pageDown": "Page suiv.",
  "studio.keys.up": "Flèche haut",
  "studio.keys.down": "Flèche bas",
  "studio.keys.left": "Flèche gauche",
  "studio.keys.right": "Flèche droite",
  "studio.keys.leftCtrl": "Ctrl gauche",
  "studio.keys.rightCtrl": "Ctrl droite",
  "studio.keys.leftAlt": "Alt gauche",
  "studio.keys.rightAlt": "Alt droite (AltGr)",
  "studio.keys.capsLock": "Verr. Maj",
  "studio.keys.middleMouse": "Bouton central de la souris",
  "studio.keys.mouse": "Bouton {button} de la souris",
  "studio.keys.numpad": "Pavé numérique {digit}",
  "studio.keys.ctrl": "Ctrl",
  "studio.shortcuts.holdOrTap":
    "Maintenir pour parler, ou appuyer brièvement pour continuer sans tenir",
  "studio.shortcuts.works": "Fonctionne",
  "studio.shortcuts.taken": "Pris par une autre application",
  "studio.shortcuts.impossible": "Impossible ici",
  "studio.shortcuts.cancelWhen":
    "Réservé à Sonolect seulement pendant une dictée.",
  "studio.shortcuts.navWhen": "Fonctionne quand Sonolect est au premier plan.",
  "studio.shortcuts.changeKeys": "Modifier {keys} ({action})",
  "studio.shortcuts.remove": "Retirer",
  "studio.shortcuts.removeKeys": "Retirer {keys} ({action})",
  "studio.shortcuts.add": "En ajouter un",
  "studio.shortcuts.addTo": "En ajouter un ({action})",
  "studio.shortcuts.pressHint":
    "Appuyez sur une combinaison ou une touche de fonction. Échap pour revenir.",
  "studio.shortcuts.pressHintAlone":
    "Appuyez sur une combinaison, une touche seule comme Ctrl droite, ou un bouton latéral de la souris. Échap pour revenir.",
  "studio.shortcuts.trying": "Vérification de {keys}…",
  "studio.shortcuts.keptTaken":
    "Une autre application utilise déjà {keys}. Votre raccourci n’a pas changé.",
  "studio.shortcuts.keptImpossible":
    "{keys} ne peut pas servir sur cet ordinateur. Votre raccourci n’a pas changé.",
  "studio.shortcuts.useInstead": "Utiliser plutôt {keys}",
  "studio.shortcuts.use": "Utiliser {keys}",
  "studio.shortcuts.useFor": "Utiliser {keys} ({action})",
  "studio.shortcuts.pasteLast.what":
    "Encore une fois, dans l’application au premier plan. Même après un redémarrage.",
  "studio.shortcuts.copyLast.what": "Pour la coller vous-même, où vous voulez.",
  "studio.shortcuts.retryFailed.what":
    "Transcrit la dernière qui a échoué et la colle dans l’application au premier plan.",
  "studio.shortcuts.undoCancel.what":
    "Pendant quelques secondes après l’annulation. Elle est collée comme d’habitude.",
  "studio.shortcuts.assistant.what":
    "Dites une question ou une petite tâche. La réponse s’affiche dans une petite fenêtre.",
  "studio.shortcuts.refuseKey":
    "Cette touche ne peut pas servir de raccourci ici. Essayez-en une autre.",
  "studio.shortcuts.refuseReserved":
    "Windows garde cette combinaison pour lui. Essayez-en une autre.",
  "studio.shortcuts.warnApps":
    "D’autres applications utilisent aussi cette combinaison. Elles ne la reçoivent plus tant que Sonolect est ouvert.",
  "studio.shortcuts.warnMouse":
    "Ce bouton ne fait plus son travail habituel, comme revenir à la page précédente, tant que Sonolect est ouvert.",
  "studio.shortcuts.warnAlone":
    "Cette touche sert aussi à d’autres raccourcis. Si une autre touche suit dans la seconde, rien n’est dicté.",
  "studio.shortcuts.warnLanguage":
    "Windows peut aussi changer la langue du clavier avec ces touches.",
  "studio.shortcuts.warnAltGr":
    "Sur beaucoup de claviers, ces touches écrivent un caractère, comme @ ou €. Elles ne le font plus tant que Sonolect est ouvert.",
  "studio.shortcuts.tap":
    "Si vous appuyez brièvement sur la touche à maintenir",
  "studio.shortcuts.tap.tap": "Continuer d’écouter jusqu’au prochain appui",
  "studio.shortcuts.tap.doubleTap": "Continuer d’écouter après deux appuis",
  "studio.shortcuts.tap.off": "Ne rien faire de plus",
  "studio.shortcuts.holdTime": "Appui bref ou maintenu",
  "studio.shortcuts.holdTime.from":
    "L’appui compte comme maintenu à partir de {seconds} s",
  "studio.shortcuts.holdTime.effect":
    "Allongez si vos appuis brefs arrêtent la dictée, raccourcissez si elle continue après un mot court.",
  "studio.shortcuts.holdTime.try":
    "Essayez\u00a0: appuyez ici, ou utilisez vos touches",
  "studio.shortcuts.holdTime.tap": "{seconds} s\u00a0: appui bref.",
  "studio.shortcuts.holdTime.hold":
    "{seconds} s\u00a0: maintenu. Relâcher termine la dictée.",
  "studio.shortcuts.seeAll": "Voir tous les raccourcis",
  "studio.shortcuts.sheetTitle": "Raccourcis clavier",
  "studio.shortcuts.sheetClose": "Fermer",
  "studio.shortcuts.sheetEverywhere": "Dictée, dans toutes les applications",
  "studio.shortcuts.sheetPreview": "Dictée, sur cette page seulement",
  "studio.shortcuts.sheetSonolect": "Dans Sonolect",
  "studio.shortcuts.sheetTranscript": "Dans la transcription",
  "studio.shortcuts.sheetLibrary": "Dans la bibliothèque",
  "studio.shortcuts.listMove": "Enregistrement suivant ou précédent",
  "studio.shortcuts.listOpen": "L’ouvrir",
  "studio.shortcuts.listCopy": "Copier son texte",
  "studio.shortcuts.listDelete": "Le supprimer",
  "studio.shortcuts.listUndo": "Annuler la dernière suppression",
  "studio.shortcuts.listSelect": "Le sélectionner",
  "studio.shortcuts.listSelectAll": "Tout sélectionner",
  "studio.palette.trash": "Ouvrir la corbeille",
  "studio.palette.trash.words": "supprimé, restaurer, récupérer, poubelle",
  "studio.palette.tags.words":
    "libellé, dossier, organiser, catégorie, renommer",
  "studio.shortcuts.sheetShow": "Afficher cette liste",
  "studio.shortcuts.undo": "Annuler la dernière modification",
  "studio.shortcuts.redo": "Rétablir la modification",
  "studio.shortcuts.sheetChange": "Les modifier dans les réglages",
  "toast.shortcutTaken":
    "Une autre application utilise déjà {keys}. Choisissez un autre raccourci dans les réglages.",
  "toast.shortcutFails":
    "{keys} ne fonctionne pas sur cet ordinateur. Choisissez un autre raccourci dans les réglages.",
  "bubble.paste.elevated":
    "Copié. Cette fenêtre est en mode administrateur\u00a0: appuyez vous-même sur {key}.",
  "bubble.paste.noField":
    "Copié. Aucune zone de texte n’était ouverte\u00a0: cliquez au bon endroit, puis appuyez sur {key}.",
  "bubble.paste.notTaken":
    "Copié. L’application n’a pas pris le texte\u00a0: cliquez au bon endroit, puis appuyez sur {key}.",
  "bubble.paste.targetGone":
    "Copié. La fenêtre où vous dictiez est fermée. Appuyez sur {key} là où vous voulez le texte.",
  "bubble.paste.targetRefused":
    "Copié. La fenêtre où vous dictiez est restée derrière. Revenez-y et appuyez sur {key}.",
  "bubble.paste.switched":
    "Copié. Une autre fenêtre est passée devant. Appuyez sur {key} là où vous voulez le texte.",
  "bubble.paste.replaced":
    "Autre chose a été copié entre-temps. Votre dictée est maintenant dans le presse-papiers\u00a0: appuyez sur {key}.",
  "bubble.paste.notAllowed":
    "Copié. macOS ne laisse pas encore Sonolect coller : voyez « Collage » dans les réglages. D’ici là, appuyez sur {key}.",
  "bubble.paste.lineBreak":
    "Non collé\u00a0: un simple retour à la ligne pourrait lancer une commande ici.",
  "bubble.paste.enterMissed": "Collé. Appuyez vous-même sur Entrée.",
  "bubble.paste.enterHeldBack": "Collé. Dans un terminal, Entrée est à vous.",
  "bubble.paste.linesJoined": "Collé sur une seule ligne, sans rien lancer.",
  "bubble.paste.enterFailed": "Impossible d’appuyer sur Entrée.",
  "studio.paste.title": "Où vont vos mots",
  "studio.paste.hint":
    "Sonolect colle la dictée dans l’application où vous écrivez.",
  "studio.paste.auto": "Coller automatiquement",
  "studio.paste.auto.effect":
    "Désactivé\u00a0: vos mots sont seulement copiés, et vous les collez où vous voulez.",
  "studio.paste.where": "Quelle fenêtre",
  "studio.paste.where.start": "La fenêtre du début",
  "studio.paste.where.start.effect":
    "Vous pouvez regarder autre chose pendant que vous parlez.",
  "studio.paste.where.current": "La fenêtre au premier plan à la fin",
  "studio.paste.where.current.effect":
    "Allez là où le texte doit arriver avant d’arrêter.",
  "studio.paste.keep": "Laisser la dictée dans le presse-papiers",
  "studio.paste.keep.effect":
    "Désactivé\u00a0: ce que vous aviez copié avant revient. Une dictée n’apparaît jamais dans Win+V.",
  "studio.paste.keep.effect.text":
    "Désactivé : le texte que vous aviez copié avant revient.",
  "studio.macAccess.title": "Autoriser Sonolect à coller",
  "studio.macAccess.hint":
    "Pour coller, Sonolect appuie sur ⌘V à votre place. macOS l’autorise dès que vous activez Sonolect dans Confidentialité et sécurité, Accessibilité. D’ici là, vos mots sont seulement copiés.",
  "studio.macAccess.open": "Ouvrir les réglages du Mac",
  "studio.macAccess.done": "Sonolect peut maintenant coller.",
  "studio.paste.rules.title": "Applications à part",
  "studio.paste.rules.hint":
    "Sonolect connaît la plupart des terminaux et des éditeurs. Ajoutez une application si le collage y échoue, ou pour appuyer sur Entrée après chaque dictée. Dans un terminal, Entrée n’est jamais automatique.",
  "studio.paste.rules.method": "Coller avec",
  "studio.paste.rules.enter": "Puis appuyer sur",
  "studio.paste.rules.add": "Ajouter la dernière application utilisée",
  "studio.paste.rules.added": "{app} est dans la liste.",
  "studio.paste.rules.already": "{app} est déjà dans la liste.",
  "studio.paste.rules.removed": "Le collage dans {app} redevient habituel.",
  "studio.paste.rules.noApp":
    "Pas encore d’autre application. Ouvrez celle que vous voulez, revenez et réessayez.",
  "studio.paste.rules.remove": "Retirer {app}",
  "studio.paste.method.auto": "Ce qui convient à l’application",
  "studio.paste.method.ctrlV": "Ctrl+V",
  "studio.paste.method.ctrlShiftV": "Ctrl+Maj+V",
  "studio.paste.method.shiftInsert": "Maj+Inser",
  "studio.paste.method.type": "La frappe, lettre par lettre",
  "studio.paste.method.copy": "Rien\u00a0: copier seulement",
  "studio.paste.enter.none": "Rien",
  "studio.paste.enter.enter": "Entrée",
  "studio.paste.enter.ctrlEnter": "Ctrl+Entrée",
  "native.selectionUnreadable": "La sélection n’a pas pu être lue.",
  "native.selectionWindowsOnly":
    "La lecture de la sélection ne fonctionne que sous Windows.",
  "native.selectionNoApp": "Aucune application n’est au premier plan.",
  "native.selectionTerminal":
    "Une sélection dans un terminal ne peut pas être modifiée.",
  "native.selectionElevated":
    "Cette fenêtre a les droits d’administrateur, donc Sonolect ne peut pas lire la sélection.",
  "native.selectionSwitched": "Une autre fenêtre est passée au premier plan.",
  "native.clipboardBusy": "Un autre programme occupe le presse-papiers.",
  "studio.files.title": "Fichiers à transcrire",
  "studio.files.drop": "Déposez ici des fichiers audio ou vidéo",
  "studio.files.dropNow": "Déposez pour transcrire",
  "studio.files.hint":
    "MP3, M4A, WAV, FLAC, OGG, MP4, MOV, MKV et WebM, jusqu’à quatre heures chacun. Ils restent où ils sont.",
  "studio.files.pick": "Choisir des fichiers",
  "studio.files.kind": "Audio et vidéo",
  "studio.files.count": "{done} sur {total} terminés",
  "studio.files.clear": "Retirer les terminés",
  "studio.files.waiting": "en attente",
  "studio.files.working": "Transcription en cours…",
  "studio.files.saved": "enregistré dans la bibliothèque",
  "studio.files.cut":
    "les quatre premières heures seulement, enregistrées dans la bibliothèque",
  "studio.files.open": "Ouvrir",
  "studio.files.openNamed": "Ouvrir le texte de {name}",
  "studio.files.progress": "Avancement de {name}",
  "studio.files.retry": "Réessayer {name}",
  "studio.files.cancel": "Arrêter la transcription de {name}",
  "studio.files.remove": "Retirer {name} de la liste",
  "toast.filesNotMedia":
    "Seuls les fichiers audio et vidéo peuvent être transcrits.",
  "native.fileUnreadable": "Ce fichier ne peut pas être lu.",
  "native.fileNoSound": "Il n’y a pas de son dans ce fichier.",
  "native.fileGone":
    "Ce fichier n’est plus dans la liste. Ajoutez-le à nouveau.",
  "native.fileCancelled": "La transcription a été annulée.",
  "native.fileTwice": "Ce fichier est déjà en cours de transcription.",
  "bubble.phase.learned": "Mot appris",
  "bubble.phase.newWord": "Nouveau mot\u00a0?",
  "bubble.remember": "Retenir",
  "studio.dictationSettings.fitCursor":
    "Continuer le texte à l’endroit du curseur",
  "studio.dictationSettings.fitCursor.effect":
    "Au milieu d’une phrase, une dictée commence par une minuscule et met une seule espace. Le texte autour du curseur est lu sur cet appareil et jamais enregistré. Les éditeurs de code et les terminaux ne sont pas interrogés.",
  "studio.dictationSettings.learnWords": "Les mots que vous corrigez",
  "studio.dictationSettings.learnWords.learn": "Les apprendre",
  "studio.dictationSettings.learnWords.ask": "Me demander d’abord",
  "studio.dictationSettings.learnWords.off": "Ne rien faire",
  "studio.dictationSettings.learnWords.effect":
    "Quand vous corrigez un nom dans la demi-minute qui suit une dictée, ou dans une transcription que vous enregistrez dans la bibliothèque, il peut entrer dans votre dictionnaire. Seul le mot est conservé, et vous pouvez toujours le retirer.",
  "studio.dictationSettings.learnWords.transcripts":
    "Quand vous corrigez un nom dans une transcription et l’enregistrez dans la bibliothèque, il peut entrer dans votre dictionnaire. Seul le mot est conservé, et vous pouvez toujours le retirer.",
  "studio.commands.title": "Terminaux et éditeurs de code",
  "studio.commands.terminals": "Écrire des commandes dans les terminaux",
  "studio.commands.terminals.effect":
    "Une phrase seule n’a ni majuscule, ni point, ni espace à la fin\u00a0: «\u00a0git status\u00a0». Plusieurs phrases restent telles quelles, pour qu’un message à Claude Code ou à Codex se lise bien.",
  "studio.commands.editors": "Faire de même dans les éditeurs de code",
  "studio.commands.editors.effect":
    "Pour le terminal de VS Code ou de Cursor. Les commentaires et les documents s’écrivent alors aussi de cette façon.",
  "studio.ownProgram.title": "Vos propres programmes",
  "studio.ownProgram.hint":
    "Pour les personnes qui écrivent des scripts\u00a0: chaque dictée passe par votre programme avant d’être collée. Il tourne sur cet ordinateur avec vos droits\u00a0: choisissez-en un en qui vous avez confiance.",
  "studio.ownProgram.hint.windows":
    "Pour les personnes qui écrivent des scripts\u00a0: un programme à vous peut modifier chaque dictée avant qu’elle soit collée. Depuis le menu de la bulle, il peut aussi modifier un texte que vous avez sélectionné. Il tourne sur cet ordinateur avec vos droits\u00a0: choisissez-en un en qui vous avez confiance.",
  "studio.ownProgram.gone":
    "Ce programme n’est plus là\u00a0: il ne modifie donc rien.",
  "studio.ownProgram.changed":
    "Ce fichier n’est plus celui que vous avez choisi\u00a0: il ne s’exécute donc pas.",
  "studio.ownProgram.accept": "L’exécuter tel qu’il est",
  "studio.ownProgram.each": "Chaque dictée passe par lui",
  "studio.ownProgram.kind": "Programmes et scripts",
  "studio.ownProgram.choose": "Choisir un programme",
  "studio.ownProgram.another": "En ajouter un autre",
  "studio.ownProgram.remove": "Ne plus l’utiliser",
  "studio.ownProgram.try": "L’essayer avec ce texte",
  "studio.ownProgram.which": "Programme",
  "studio.ownProgram.sample": "Envoyez-moi le rapport ASAP.",
  "studio.ownProgram.run": "Essayer",
  "studio.ownProgram.answer": "La réponse\u00a0:",
  "studio.ownProgram.how": "Comment en écrire un",
  "studio.ownProgram.how.windows":
    "Un script PowerShell (.ps1) ou un programme (.exe). Il reçoit le texte en entrée, et ce qu’il écrit prend sa place. Ce script remplace un mot\u00a0:",
  "studio.ownProgram.how.others":
    "Un script ou un programme exécutable. Il reçoit le texte en entrée, et ce qu’il écrit est collé. Ce script remplace un mot\u00a0:",
  "studio.ownProgram.how.more":
    "SONOLECT_LANGUAGE contient la langue parlée, SONOLECT_APP l’application dans laquelle vous dictez. Il a 5 secondes. S’il est plus lent, échoue ou n’écrit rien, le texte est collé tel quel. Ce qu’il lance s’arrête avec lui. Un programme ne fait pas partie d’un fichier de configuration.",
  "bubble.ownProgram.notStarted":
    "Inchangé\u00a0: votre programme n’a pas pu démarrer.",
  "bubble.ownProgram.failed":
    "Inchangé\u00a0: votre programme a signalé une erreur.",
  "bubble.ownProgram.slow":
    "Inchangé\u00a0: votre programme a pris plus de 5 secondes.",
  "bubble.ownProgram.unusable":
    "Inchangé\u00a0: votre programme n’a écrit aucun texte.",
  "bubble.ownProgram.changed":
    "Inchangé\u00a0: votre programme n’est plus le fichier que vous avez choisi. Vérifiez-le dans les réglages.",
  "bubble.ownProgram.nothing":
    "Sélectionnez d’abord un texte, puis choisissez de nouveau le programme.",
  "studio.words.ownProgram":
    "script, PowerShell, automatiser, commande, remplacer",
  "native.ownProgramKind":
    "Choisissez un programme (.exe) ou un script PowerShell (.ps1).",
  "native.ownProgramMost": "Retirez d’abord l’un de vos programmes.",
  "studio.aiTools.title": "Outils d’IA",
  "studio.aiTools.hint":
    "Un outil d’IA de cet ordinateur, comme un assistant de code, peut chercher dans votre bibliothèque Sonolect. Il lance lui-même le lecteur de Sonolect\u00a0: aucun port n’est ouvert, et il ne peut que lire.",
  "studio.aiTools.enabled": "Autoriser les outils d’IA à lire ma bibliothèque",
  "studio.aiTools.enabled.effect":
    "L’outil peut envoyer ce qu’il lit à son propre service en ligne, même si Sonolect ne travaille que sur cet ordinateur.",
  "studio.aiTools.dictations": "Les dictées aussi",
  "studio.aiTools.dictations.effect":
    "Ce que vous avez dicté dans d’autres applications\u00a0: messages, e-mails, documents. Les anciens enregistrements, les transcriptions importées et les notes vocales du téléphone en font partie, car rien n’indique ce qu’ils sont.",
  "studio.aiTools.configure":
    "Mettez ceci dans la configuration de votre outil d’IA\u00a0:",
  "studio.aiTools.copied": "Configuration copiée.",
  "studio.aiTools.used": "Dernières demandes",
  "studio.aiTools.neverUsed": "Aucun outil n’a encore rien demandé.",
  "studio.aiTools.unnamed": "Outil sans nom",
  "studio.assistant.title": "Assistant",
  "studio.assistant.hint":
    "Posez une question ou confiez une petite tâche à voix haute, et lisez la réponse dans une petite fenêtre. C’est votre modèle de texte qui répond. Rien n’est conservé, sauf si vous l’enregistrez.",
  "studio.assistant.noModel": "L’assistant a besoin d’un modèle de texte.",
  "studio.assistant.usual":
    "{model} met d’habitude environ {time} pour répondre, d’après les mesures faites sur cet ordinateur.",
  "studio.assistant.shortcut": "Raccourci pour poser une question",
  "studio.assistant.reads": "L’autoriser à lire ma bibliothèque",
  "studio.assistant.reads.effect":
    "Il consulte vos notes, dictées et enregistrements quand une question peut porter sur eux. Seulement avec un modèle de texte sur cet ordinateur.",
  "studio.assistant.adds": "L’autoriser à proposer des notes et des mots",
  "studio.assistant.adds.effect":
    "Une nouvelle note, ou un mot pour le dictionnaire. Vous voyez chaque ajout avant qu’il soit fait, et dites oui ou non.",
  "studio.assistant.sees": "L’autoriser à voir la fenêtre où je suis",
  "studio.assistant.sees.effect":
    "Quand vous posez une question à la voix sans rien sélectionner, une image de cette fenêtre part avec votre question. Seulement avec un modèle de texte sur cet ordinateur qui sait lire les images. Elle n’est jamais enregistrée et disparaît quand vous fermez l’assistant.",
  "studio.assistant.type": "Écrire une question",
  "assistant.title": "Assistant",
  "assistant.close": "Fermer",
  "assistant.empty": "Posez une question ou confiez une petite tâche.",
  "assistant.empty.kept":
    "Quand vous fermez cette fenêtre, son contenu disparaît.",
  "assistant.usual":
    "Le modèle choisi met d’habitude environ {time} pour répondre.",
  "assistant.usual.short": "D’habitude environ {time}",
  "assistant.ask.label": "Votre question",
  "assistant.ask.first": "Posez une question",
  "assistant.ask.further": "Posez une autre question",
  "assistant.ask.send": "Demander",
  "assistant.speak": "Demander à voix haute",
  "assistant.speak.taken":
    "Sonolect est occupé par un autre enregistrement. Vous pouvez écrire votre question.",
  "assistant.hearing.starting": "Un instant…",
  "assistant.hearing.listening": "À l’écoute. Posez votre question.",
  "assistant.hearing.transcribing": "Transcription de votre question…",
  "assistant.hearing.done": "Terminé",
  "assistant.phase.waiting": "Attend la fin de votre dictée",
  "assistant.phase.loading": "Charge le modèle de texte",
  "assistant.phase.reading": "Lit votre question",
  "assistant.phase.thinking": "Réfléchit",
  "assistant.phase.writing": "Écrit",
  "assistant.phase.searching": "Consulte votre bibliothèque",
  "assistant.phase.online": "Attend {name}",
  "assistant.slow":
    "Cet ordinateur a besoin de temps. Un modèle de texte plus petit répond plus vite.",
  "assistant.stop": "Arrêter",
  "assistant.stopped": "Vous avez arrêté cette réponse.",
  "assistant.again": "Réessayer",
  "assistant.edit": "Modifier la question",
  "assistant.askAgain": "Poser à nouveau",
  "assistant.settings": "Ouvrir les réglages",
  "assistant.noModel.title": "Il n’y a pas encore de modèle de texte",
  "assistant.noModel.what":
    "L’assistant répond avec le modèle de texte qui retouche aussi vos dictées. Choisissez-en un, sur cet ordinateur ou en ligne.",
  "assistant.noModel.lead": "Choisir un modèle de texte",
  "assistant.onlyLocal.title": "Le mode local uniquement est activé",
  "assistant.onlyLocal.what":
    "Votre modèle de texte est en ligne, et dans ce mode aucun texte ne quitte l’ordinateur. Choisissez un modèle sur cet ordinateur, ou changez de mode.",
  "assistant.fault.tooLong":
    "Cette question est trop longue. Raccourcissez-la, ou sélectionnez le long texte dans son application et posez une question dessus.",
  "assistant.fault.tooLong.short":
    "Cette question est trop longue. Raccourcissez-la.",
  "assistant.fault.empty":
    "Le modèle n’a donné aucune réponse. Réessayez, ou choisissez un autre modèle de texte.",
  "assistant.cut": "La réponse était trop longue, il manque donc la fin.",
  "assistant.partly": "Une partie de votre question n’a pas été comprise.",
  "assistant.withoutTools":
    "Ce modèle de texte ne peut ni consulter de lui-même votre bibliothèque ni proposer des notes et des mots.",
  "assistant.selection": "Texte sélectionné",
  "assistant.selection.in": "Sélectionné dans {app}",
  "assistant.selection.cut":
    "Seul le début a été lu\u00a0: il est trop long pour l’assistant.",
  "assistant.selection.notRead":
    "Si un texte y est sélectionné, l’assistant ne l’a pas vu.",
  "assistant.insert": "Insérer",
  "assistant.replace": "Remplacer la sélection",
  "assistant.insert.blocked":
    "Cette réponse ne couvre qu’une partie du texte, elle ne peut donc pas remplacer la sélection. Vous pouvez la copier.",
  "assistant.insert.changed":
    "Copié, pas collé\u00a0: autre chose y est sélectionné maintenant. Appuyez sur {key} là où vous voulez le texte.",
  "assistant.insert.selected":
    "Copié, pas collé\u00a0: un texte y est sélectionné, et il serait remplacé. Appuyez sur {key} là où vous voulez le texte.",
  "assistant.insert.unchecked":
    "Copié, pas collé\u00a0: Sonolect n’a pas pu voir ce qui y est sélectionné. Appuyez sur {key} là où vous voulez le texte.",
  "assistant.insert.failed":
    "Cette réponse n’a pu être ni collée ni copiée. Enregistrez-la comme note.",
  "assistant.copied": "Copié",
  "assistant.save": "Enregistrer comme note",
  "assistant.saved": "Enregistré",
  "assistant.from.here": "Réponse faite sur cet ordinateur.",
  "assistant.from.server": "Réponse du serveur {name}.",
  "assistant.from.online": "Réponse en ligne de {name}.",
  "assistant.from.read": "Lu pour cela\u00a0: {names}.",
  "assistant.from.unread": "Votre bibliothèque n’a pas été lue pour cela.",
  "assistant.look": "Chercher dans ma bibliothèque",
  "assistant.add.note": "Ajouter cette note\u00a0?",
  "assistant.add.word": "Ajouter ce mot au dictionnaire\u00a0?",
  "assistant.add.heardAs": "au lieu de «\u00a0{words}\u00a0»",
  "assistant.add.instead":
    "«\u00a0{heard}\u00a0» s’écrit maintenant «\u00a0{entry}\u00a0». Si vous ajoutez ceci, ce sera «\u00a0{word}\u00a0».",
  "assistant.add.warning":
    "L’assistant a lu des textes que d’autres ont peut-être écrits. N’ajoutez ceci que si vous le vouliez.",
  "assistant.add.failed": "L’ajout n’a pas pu être fait.",
  "assistant.add.yes": "Oui, ajouter",
  "assistant.add.no": "Non",
  "assistant.add.declined": "Non ajouté.",
  "assistant.added.note": "Note ajoutée.",
  "assistant.added.word": "Ajouté au dictionnaire.",
  "assistant.undo": "Annuler l’ajout",
  "assistant.undo.done": "Ajout annulé.",
  "assistant.undo.kept":
    "Il a été modifié ou supprimé depuis, donc rien n’a été annulé.",
  "assistant.undo.failed": "L’ajout n’a pas pu être annulé.",
  "assistant.picture.take": "Montrer une fenêtre",
  "assistant.picture.take.hint":
    "Montrer la fenêtre derrière celle-ci. Vous voyez l’image avant son envoi.",
  "assistant.picture.app": "Image de {app}",
  "assistant.picture.window": "Image d’une fenêtre",
  "assistant.picture.screen": "Image de tout l’écran",
  "assistant.picture.stays":
    "Part avec votre question et reste sur cet ordinateur.",
  "assistant.picture.goesTo": "Est envoyée à {name} avec votre question.",
  "assistant.picture.blind":
    "Ce modèle de texte ne sait pas lire les images. Choisissez-en un qui le peut, comme Qwen3.5 ou Gemma.",
  "assistant.picture.toScreen": "Montrer tout l’écran",
  "assistant.picture.toWindow": "Montrer seulement la fenêtre",
  "assistant.picture.remove": "Retirer l’image",
  "assistant.picture.ready": "L’image est prête. Posez votre question.",
  "assistant.ask.picture": "Posez une question sur l’image",
  "assistant.unseen.elsewhere":
    "L’assistant n’a pas vu votre écran\u00a0: ce modèle de texte ne tourne pas sur cet ordinateur.",
  "assistant.unseen.blind":
    "L’assistant n’a pas vu votre écran\u00a0: ce modèle de texte ne sait pas lire les images.",
  "assistant.unseen.tooLong":
    "L’assistant n’a pas vu votre écran\u00a0: avec une question aussi longue, il n’y a pas de place pour une image.",
  "assistant.unseen.failed":
    "L’assistant n’a pas vu votre écran\u00a0: aucune image n’a pu en être prise.",
  "assistant.ready": "La réponse est là.",
  "assistant.ready.asks": "L’assistant veut ajouter quelque chose.",
  "studio.tray.listening": "Sonolect\u00a0: à l’écoute",
  "studio.tray.recording": "Sonolect\u00a0: enregistrement en cours",
  "studio.tray.working": "Sonolect\u00a0: transcription en cours",
  "studio.tray.problem": "Sonolect\u00a0: {detail}",
  "studio.tray.stopped": "Sonolect : ne répond plus. Cliquez pour réessayer.",
  "studio.tray.shortcutTaken":
    "Sonolect : une autre application utilise {keys}",
  "studio.tray.changeShortcut":
    "Changer {keys} (utilisé par une autre application)",
  "studio.tray.start": "Démarrer la dictée",
  "studio.tray.stop": "Arrêter la dictée",
  "studio.tray.stopRecording": "Arrêter l’enregistrement",
  "studio.tray.cancel": "Annuler la dictée",
  "studio.tray.undoCancel": "Rétablir la dictée annulée",
  "studio.tray.retryFailed": "Réessayer la dictée qui a échoué",
  "studio.tray.notes": "Ouvrir la fenêtre de notes",
  "studio.tray.ask": "Demander à l’assistant",
  "studio.tray.pasteLast": "Coller la dernière dictée",
  "studio.tray.copyLast": "Copier la dernière dictée",
  "studio.tray.ownProgram": "Exécuter {name} sur la sélection",
  "studio.tray.ownPrograms": "Exécuter sur la sélection",
  "studio.tray.copied": "La dernière dictée a été copiée, pas collée.",
  "studio.tray.notCopied": "La dernière dictée n’a pas pu être copiée.",
  "studio.tray.microphone": "Microphone",
  "studio.tray.language": "Langue parlée",
  "studio.tray.cleanup": "Retouche",
  "studio.tray.quiet": "Voix basse",
  "studio.tray.spokenStart": "Démarrer quand je dis «\u00a0{words}\u00a0»",
  "studio.tray.waits": "Sonolect\u00a0: attend «\u00a0{words}\u00a0»",
  "studio.tray.more": "Plus",
  "studio.tray.freeModel": "Retirer le modèle vocal de la mémoire",
  "studio.tray.hideBubble": "Masquer la bulle pendant une heure",
  "studio.tray.open": "Ouvrir Sonolect",
  "studio.tray.settings": "Réglages",
  "studio.tray.update": "Redémarrer et passer à {version}",
  "studio.tray.quit": "Quitter Sonolect",
  "studio.sounds.title": "Sons et musique",
  "studio.sounds.on": "Jouer des sons pendant la dictée",
  "studio.sounds.on.effect":
    "Quand le micro écoute, quand un appui bref le laisse écouter, quand il s’arrête, quand vous annulez, quand le texte est en place et en cas de problème. Les enregistrements faits dans Sonolect restent silencieux.",
  "studio.sounds.volume": "Volume",
  "studio.sounds.try": "Écouter",
  "studio.sounds.media":
    "La musique et les autres applications pendant la dictée",
  "studio.sounds.media.off": "Ne rien changer",
  "studio.sounds.media.off.effect": "Tout continue de jouer.",
  "studio.sounds.media.pause": "Mettre en pause",
  "studio.sounds.media.pause.effect":
    "La musique et les vidéos reprennent ensuite. Fonctionne avec les lecteurs que Windows reconnaît.",
  "studio.sounds.media.mute": "Couper le son",
  "studio.sounds.media.mute.effect":
    "Elles continuent sans le son. Les appels ne sont pas touchés.",
  "studio.look.title": "Apparence",
  "studio.look.hint":
    "Pour cette fenêtre. La bulle, elle, garde son verre sombre.",
  "studio.look.theme": "Thème",
  "studio.look.dark": "Sombre",
  "studio.look.light": "Clair",
  "studio.look.system": "Comme le système",
  "studio.look.size": "Taille des textes",
  "studio.look.size.100": "Normale",
  "studio.look.size.110": "Grande",
  "studio.look.size.125": "Très grande",
  "studio.look.size.150": "Maximale",
  "studio.bubble.place": "Emplacement de la bulle",
  "studio.bubble.place.bottom": "En bas de l’écran",
  "studio.bubble.place.top": "En haut de l’écran",
  "studio.bubble.place.left": "Sur le côté gauche",
  "studio.bubble.place.right": "Sur le côté droit",
  "studio.bubble.place.own": "Là où vous l’avez glissée",
  "studio.bubble.place.hint":
    "Vous pouvez aussi faire glisser la bulle. Elle rejoint le bord le plus proche et garde sa place sur cet écran.",
  "studio.bubble.screen": "Sur quel écran",
  "studio.bubble.screen.window": "Celui de la fenêtre active",
  "studio.bubble.screen.mouse": "Celui du pointeur de la souris",
  "studio.bubble.hidden": "La bulle est masquée jusqu’à {time}.",
  "studio.bubble.showAgain": "L’afficher de nouveau",
  "native.bubblePlaceNotSaved":
    "Impossible d’enregistrer la place de la bulle\u00a0: {reason}",
  "studio.updates.title": "Mises à jour",
  "studio.updates.this": "Vous utilisez Sonolect {version}.",
  "studio.updates.answered": "Dernière recherche\u00a0: {when}.",
  "studio.updates.daily": "Chercher les mises à jour chaque jour",
  "studio.updates.daily.effect":
    "Une fois par jour, Sonolect demande à GitHub la version la plus récente et la télécharge. Elle s’installe quand vous quittez Sonolect, jamais pendant que vous travaillez. Rien n’est envoyé sur vous ni sur vos enregistrements.",
  "studio.updates.look": "Chercher une mise à jour maintenant",
  "studio.updates.looking": "Recherche d’une version plus récente…",
  "studio.updates.fetching": "Téléchargement de la nouvelle version…",
  "studio.updates.newest": "Vous avez la version la plus récente.",
  "studio.updates.unknown":
    "GitHub n’indique aucune version récente pour le moment. Réessayez plus tard.",
  "studio.updates.ready": "Sonolect {version} est prêt",
  "studio.updates.ready.hint":
    "La mise à jour s’installe quand vous quittez Sonolect, ou maintenant avec un court redémarrage.",
  "studio.updates.ready.busy":
    "Sonolect pourra redémarrer quand ce qui est en cours sera terminé : un enregistrement, une transcription, un résumé ou un livre audio.",
  "studio.updates.notes": "Nouveautés",
  "studio.updates.restart": "Redémarrer et mettre à jour",
  "studio.updates.waits": "Passer à la version {version}",
  "studio.updates.now": "Mettre à jour",
  "studio.updates.now.hint":
    "Sonolect se ferme, se met à jour et se rouvre tout seul.",
  "studio.updates.later": "Plus tard",
  "studio.updates.restarting":
    "Mise à jour en cours. Sonolect se ferme et se rouvre tout seul.",
  "studio.updates.failed": "Sonolect {version} n’a pas été installé",
  "studio.updates.failed.hint":
    "Le dernier essai n’a pas fonctionné, et rien n’est perdu. Réessayez, ou téléchargez cette version sur github.com/samhanoun/sonolect/releases.",
  "studio.updates.failed.again": "Réessayer",
  "studio.updates.ask":
    "Sonolect peut-il chercher les mises à jour chaque jour\u00a0?",
  "studio.updates.ask.yes": "Oui, chaque jour",
  "studio.updates.ask.no": "Non, je cherche moi-même",
  "studio.report.title": "Rapport de problème",
  "studio.report.hint":
    "En cas de problème, ce rapport aide à comprendre pourquoi. Il indique quand Sonolect a démarré, quels modèles ont été chargés, combien de temps les dictées ont pris et quelles erreurs sont survenues.",
  "studio.report.private":
    "Il ne contient jamais ce que vous dictez, ni noms de fichiers, ni titres de fenêtres, ni clés API. Rien n’est envoyé\u00a0: lisez-le d’abord, puis donnez-le à la personne qui vous aide.",
  "studio.report.show": "Afficher le rapport",
  "studio.report.hide": "Masquer le rapport",
  "studio.report.label": "Rapport",
  "studio.report.copy": "Copier",
  "studio.report.copied": "Le rapport est copié.",
  "studio.report.notCopied": "Le rapport n’a pas pu être copié.",
  "studio.report.save": "Enregistrer dans un fichier",
  "studio.report.delete": "Supprimer le journal",
  "studio.report.deleted": "Le journal est supprimé.",
  "studio.report.folder": "Ouvrir le dossier du journal",
  "studio.happened.title": "Ce qui s’est passé en dernier",
  "studio.happened.dictation": "Votre dernière dictée, {time}",
  "studio.happened.none": "Aucune dictée depuis le démarrage de Sonolect.",
  "studio.happened.seconds": "{seconds}\u00a0s",
  "studio.happened.waited": "Votre attente, du dernier mot à la fin",
  "studio.happened.step.microphone": "Le microphone s’est ouvert",
  "studio.happened.step.speaking": "Vous avez parlé",
  "studio.happened.step.lastWord": "Sonolect a attendu votre dernier mot",
  "studio.happened.step.speechModel": "Le modèle vocal a écrit le reste",
  "studio.happened.step.rules":
    "Vos règles et votre dictionnaire ont été appliqués",
  "studio.happened.step.textModel": "Le modèle de texte l’a retouché",
  "studio.happened.step.program": "Votre propre programme l’a traité",
  "studio.happened.step.paste": "Le texte a été mis à sa place",
  "studio.happened.notices": "Les derniers messages de la bulle",
  "studio.happened.notices.none": "Rien à signaler.",
  "studio.happened.kept":
    "Sonolect oublie tout cela à sa fermeture. Le rapport contient les durées et le type de chaque message.",
  "studio.privacy.problemLog": "Rapport de problème\u00a0: {reason}",
  "native.noLog": "Il n’y a pas de journal sur cet ordinateur.",
  "native.logFolder": "Le dossier du journal n’a pas pu être ouvert.",
  "native.logNotDeleted": "Le journal n’a pas pu être supprimé\u00a0: {reason}",
  "studio.startup.title": "Sonolect dans Windows",
  "studio.startup.withWindows": "Démarrer avec Windows",
  "studio.startup.withWindows.effect":
    "Sonolect attend alors dans la zone de notification, sans ouvrir sa fenêtre.",
  "studio.startup.hideBubble": "Masquer la bulle lors d’un partage d’écran",
  "studio.startup.hideBubble.effect":
    "Vous la voyez toujours, comme la petite fenêtre de notes, mais pas les réunions, les enregistrements ni les captures d’écran. Sur un ancien Windows 10, un rectangle noir les remplace.",
  "studio.startup.words":
    "Piloter la dictée depuis un script ou un autre outil",
  "studio.startup.words.all": "Les mots, avec des exemples",
  "studio.startup.words.hint":
    "Relancez Sonolect avec l’un de ces mots. La copie déjà ouverte s’occupe du reste.",
  "studio.startup.word.toggle": "démarre ou arrête une dictée",
  "studio.startup.word.start": "démarre une dictée",
  "studio.startup.word.stop": "l’arrête et écrit le texte",
  "studio.startup.word.cancel": "l’abandonne",
  "studio.startup.word.pasteLast": "colle de nouveau la dernière dictée",
  "studio.startup.word.copyLast": "copie la dernière dictée",
  "studio.startup.word.transform":
    "réécrit le texte sélectionné\u00a0; le nom d’une de vos transformations convient aussi",
  "studio.startup.word.language":
    "la langue des prochaines dictées\u00a0; «\u00a0next\u00a0» passe à la suivante",
  "studio.startup.word.microphone":
    "le micro, par son nom ou une partie de son nom",
  "studio.startup.word.notes": "ouvre la fenêtre de notes",
  "studio.startup.word.show": "affiche cette fenêtre",
  "studio.startup.word.listModels":
    "liste les modèles vocaux de cet ordinateur",
  "studio.startup.word.listMicrophones": "liste les micros",
  "studio.startup.codes":
    "Le code de sortie est 0 quand c’est fait, 1 quand cela n’a pas marché, 2 pour un mot ou un nom inconnu, 3 quand Sonolect n’est pas ouvert ou ne répond pas, 4 quand il n’y a pas de dictée ou rien à lister.",
  "studio.startup.example.powerShell":
    "Sans | Out-Null, PowerShell n’attend pas et ne connaît pas le code.",
  "studio.startup.example.autoHotkey":
    "Ctrl+Alt+D démarre ou arrête une dictée, Ctrl+Alt+F passe au français.",
  "studio.startup.example.streamDeck":
    "Choisissez l’action Système, Ouvrir et collez cette ligne dans App / Fichier.",
  "studio.startup.example.copy": "Copier l’exemple pour {name}",
  "studio.startup.example.copied": "L’exemple pour {name} est copié.",
  "native.startupNotChanged":
    "Windows n’a pas laissé Sonolect modifier les programmes lancés au démarrage.",
  "native.startupOnlyWindows":
    "Le lancement au démarrage ne fonctionne que sous Windows pour l’instant.",
  "native.bubbleSharingNotChanged":
    "Windows n’a pas laissé Sonolect changer qui voit la bulle.",
  "bubble.cleanup.changed": "Sans retouche\u00a0: le modèle changeait le sens.",
  "bubble.cleanup.failed":
    "Sans retouche\u00a0: le modèle de texte n’a pas répondu.",
  "bubble.cleanup.loading":
    "Sans retouche\u00a0: le modèle de texte se charge encore.",
  "bubble.cleanup.notTranslated":
    "Pas traduit\u00a0: voici ce que vous avez dit.",
  "bubble.cleanup.slow": "Sans retouche\u00a0: le modèle était trop lent.",
  "studio.cleanup.title": "Retouche des dictées",
  "studio.cleanup.hint":
    "Un modèle de texte enlève les hésitations et les répétitions et corrige la ponctuation, avant que le texte soit collé. Il ne répond jamais à ce que vous dites.",
  "studio.cleanup.said": "Vous dites\u00a0:",
  "studio.cleanup.example":
    "alors euh je pense que que nous devrions nous voir lundi, non, mardi, et et apporter les plans",
  "studio.cleanup.off": "Désactivée",
  "studio.cleanup.off.effect": "Seulement les règles d’écriture.",
  "studio.cleanup.off.example":
    "Alors je pense que nous devrions nous voir lundi, non, mardi, et apporter les plans.",
  "studio.cleanup.light": "Légère",
  "studio.cleanup.light.effect": "Vos mots, sans les accrocs.",
  "studio.cleanup.light.example":
    "Je pense que nous devrions nous voir mardi, et apporter les plans.",
  "studio.cleanup.medium": "Moyenne",
  "studio.cleanup.medium.effect":
    "Les phrases maladroites sont aussi arrangées.",
  "studio.cleanup.medium.example":
    "Je pense que nous devrions nous voir mardi et apporter les plans.",
  "studio.cleanup.strong": "Forte",
  "studio.cleanup.strong.effect": "Réécrit, court et clair.",
  "studio.cleanup.strong.example":
    "Nous devrions nous voir mardi avec les plans.",
  "studio.cleanup.needsModel":
    "Il faut pour cela un modèle de texte, et aucun n’est encore choisi. En attendant, vos dictées suivent seulement les règles d’écriture.",
  "studio.cleanup.try": "Essayer",
  "studio.cleanup.try.said": "Ce que vous dites",
  "studio.cleanup.try.result": "Ce qui est collé",
  "studio.cleanup.try.took": "Fait par le modèle en {time}.",
  "studio.cleanup.why.skipped":
    "Rien à retoucher\u00a0: les règles d’écriture suffisent pour ce texte.",
  "studio.cleanup.why.loading":
    "Le modèle se charge encore. Voici le texte des règles d’écriture.",
  "studio.cleanup.why.slow":
    "Le modèle était trop lent. Voici le texte des règles d’écriture.",
  "studio.cleanup.why.cancelled":
    "Annulé. Voici le texte des règles d’écriture.",
  "studio.cleanup.why.failed":
    "Le modèle n’a pas répondu. Voici le texte des règles d’écriture.",
  "studio.cleanup.why.changed":
    "Le modèle a changé ce que vous avez dit, donc son texte n’a pas été gardé. Voici le texte des règles d’écriture.",
  "studio.cleanup.limits": "Durée et langues",
  "studio.cleanup.translation": "Traduction",
  "studio.cleanup.seconds": "Attente maximale pour une dictée courte",
  "studio.cleanup.seconds.hint":
    "Une fois ce délai passé, le texte est collé sans retouche. Les longues dictées ont un peu plus de temps, et les très courtes n’attendent pas du tout.",
  "studio.cleanup.translate": "Traduire mes dictées en",
  "studio.cleanup.translate.no": "Ne pas traduire",
  "studio.cleanup.translate.needsModel":
    "Sans modèle de texte, rien n’est traduit.",
  "studio.cleanup.translateWith": "Qui traduit",
  "studio.cleanup.translateWith.text": "Le modèle de texte",
  "studio.cleanup.translateWith.speech": "Le modèle vocal",
  "studio.cleanup.translateWith.speech.effect":
    "Il écrit en anglais ce que vous dites, sans modèle de texte. Il se trompe plus souvent. «\u00a0Transcrire à nouveau\u00a0», dans la bibliothèque, vous rend vos propres mots.",
  "studio.cleanup.translateWith.speech.notKept":
    "Il écrit en anglais ce que vous dites, sans modèle de texte. Il se trompe plus souvent. Vos propres mots ne sont pas conservés, car le son d’une dictée ne l’est pas.",
  "studio.cleanup.translateWith.unable":
    "Le modèle vocal utilisé ne sait pas traduire. Ceux-ci le peuvent\u00a0: {models}.",
  "studio.cleanup.translateWith.untilThen":
    "D’ici là, le modèle de texte traduit.",
  "studio.cleanup.translateWith.nobody": "D’ici là, rien n’est traduit.",
  "studio.cleanup.translateWith.service.text":
    "Le service vocal utilisé ne traduit pas. Le modèle de texte s’en charge.",
  "studio.cleanup.translateWith.service.nobody":
    "Le service vocal utilisé ne traduit pas. Il faut un modèle de texte, ou un modèle vocal sur cet ordinateur.",
  "studio.cleanup.languages.all": "Langues\u00a0: toutes",
  "studio.cleanup.languages.some": "Langues\u00a0: {languages}",
  "studio.cleanup.languages.hint":
    "Retoucher seulement ces langues. Si rien n’est coché, toutes le sont.",
  "studio.textModel.title": "Modèle de texte",
  "studio.textModel.hint":
    "Il fait la retouche, les transformations et les résumés. Avec Ollama, votre texte reste sur cet ordinateur, sauf si le modèle porte la mention «\u00a0fonctionne en ligne\u00a0».",
  "studio.textModel.source": "Où il tourne",
  "studio.textModel.source.ollama": "Cet ordinateur, avec Ollama",
  "studio.textModel.source.server":
    "Un autre serveur local (LM Studio, llama.cpp)",
  "studio.textModel.source.openrouter": "En ligne, avec OpenRouter",
  "studio.textModel.source.opencode": "En ligne, avec OpenCode Zen",
  "studio.textModel.model": "Modèle",
  "studio.textModel.choose": "Choisissez un modèle",
  "studio.textModel.runsOnline": "fonctionne en ligne",
  "studio.textModel.none":
    "Choisissez d’abord un modèle de texte dans les réglages.",
  "studio.textModel.looking": "Recherche du modèle de texte…",
  "studio.textModel.loading":
    "Chargement du modèle. La première fois, cela peut prendre une minute ou deux.",
  "studio.textModel.running":
    "En marche à l’adresse {address}. Le modèle se charge quand il est utile.",
  "studio.textModel.ready": "Prêt\u00a0: le modèle est en mémoire.",
  "studio.textModel.partlyOnCard":
    "Le modèle est en mémoire, mais seulement {percent}\u00a0% tient sur la carte graphique. Un plus petit est plus rapide.",
  "studio.textModel.stopped": "Ollama est installé, mais il n’est pas lancé.",
  "studio.textModel.notInstalled":
    "Ollama n’est pas sur cet ordinateur. Il est gratuit\u00a0: installez-le depuis ollama.com, puis cherchez à nouveau.",
  "studio.textModel.noServer": "Aucun serveur ne répond à cette adresse.",
  "studio.textModel.noAddress": "Indiquez l’adresse du serveur.",
  "studio.textModel.noModels":
    "Il n’y a pas encore de modèle de texte. Ajoutez-en un ci-dessous.",
  "studio.textModel.gone":
    "Le modèle choisi n’est plus là. Choisissez-en un autre.",
  "studio.textModel.start": "Lancer Ollama",
  "studio.textModel.look": "Chercher à nouveau",
  "studio.textModel.unload": "Libérer la mémoire",
  "studio.textModel.keep": "Garder le modèle en mémoire après usage pendant",
  "studio.textModel.address": "Adresse",
  "studio.textModel.address.hint":
    "LM Studio est en général à http://127.0.0.1:1234, et llama.cpp à http://127.0.0.1:8080. En mode local uniquement, seul cet ordinateur est permis.",
  "studio.textModel.connect": "Se connecter",
  "studio.textModel.online.sends":
    "Le texte de vos dictées est envoyé à ce service.",
  "studio.textModel.online.blocked":
    "Le mode local uniquement est activé\u00a0: rien n’est envoyé et ce modèle n’est pas utilisé.",
  "studio.textModel.unencrypted":
    "La connexion à ce serveur n’est pas chiffrée\u00a0: d’autres personnes de votre réseau pourraient lire le texte.",
  "studio.textModel.loadList": "Charger la liste",
  "studio.textModel.noKey":
    "Enregistrez d’abord une clé pour {provider}, dans « Modèles et voix », sous « Services en ligne ».",
  "studio.textModel.more": "Ajouter un petit modèle",
  "studio.textModel.more.hint":
    "Ils sont gratuits, même au travail, et parlent de nombreuses langues. Les plus petits répondent plus vite et prennent moins de mémoire.",
  "studio.textModel.download": "Télécharger",
  "studio.textModel.download.name": "Télécharger {model}",
  "studio.textModel.downloading": "Téléchargement de {model}",
  "studio.styles.title": "Styles par application",
  "studio.styles.hint":
    "On n’écrit pas un message comme un e-mail. Choisissez où les dictées sont retouchées, et sur quel ton.",
  "studio.styles.chat": "Messageries",
  "studio.styles.chat.examples": "Slack, WhatsApp, Discord, Teams",
  "studio.styles.email": "E-mail",
  "studio.styles.email.examples": "Outlook, Gmail, Thunderbird",
  "studio.styles.documents": "Documents",
  "studio.styles.documents.examples": "Word, Notion, Obsidian, Google Docs",
  "studio.styles.code": "Code et terminaux",
  "studio.styles.code.examples": "VS Code, Cursor, Windows Terminal",
  "studio.styles.rest": "Tout le reste",
  "studio.styles.rest.examples": "Les applications inconnues",
  "studio.styles.tone": "Ton",
  "studio.styles.tone.asSpoken": "Tel quel",
  "studio.styles.tone.casual": "Détendu",
  "studio.styles.tone.neutral": "Neutre",
  "studio.styles.tone.formal": "Soutenu",
  "studio.styles.note": "Demander aussi",
  "studio.styles.note.placeholder": "Utiliser le vouvoiement",
  "studio.styles.apps": "Autres applications et sites",
  "studio.styles.apps.hint":
    "Rangez une application dans l’un des groupes ci-dessus.",
  "studio.styles.apps.kind": "Groupe de {app}",
  "studio.styles.apps.match": "Programme, ou mots du titre de sa fenêtre",
  "studio.styles.apps.placeholder": "appli.exe ou Intranet",
  "studio.styles.apps.add": "Ajouter",
  "studio.styles.apps.last": "Ajouter l’application que je viens d’utiliser",
  "studio.styles.apps.none":
    "Aucune autre application n’a encore été utilisée.",
  "studio.styles.apps.added": "{app} est ajouté. Choisissez son groupe.",
  "studio.styles.apps.already": "{app} est déjà dans la liste.",
  "studio.styles.apps.remove": "Retirer {app}",
  "studio.styles.apps.removed": "{app} est retiré.",
  "studio.transforms.hint":
    "Faites réécrire un texte\u00a0: plus clair, plus court, sur un autre ton ou dans une autre langue.",
  "studio.transforms.try": "Réécrire un texte",
  "studio.transforms.which": "Que faire du texte",
  "studio.transforms.language": "Traduire en",
  "studio.transforms.text": "Votre texte",
  "studio.transforms.text.placeholder": "Saisissez ou collez un texte",
  "studio.transforms.result": "Nouveau texte",
  "studio.transforms.run": "Réécrire",
  "studio.transforms.again": "Continuer avec ce texte",
  "studio.transforms.copied": "Le nouveau texte est copié.",
  "studio.transforms.part": "Partie {part} sur {all}…",
  "studio.transforms.shortcuts": "Raccourcis",
  "studio.transforms.shortcuts.hint":
    "Sélectionnez un texte dans n’importe quelle application et appuyez sur le raccourci\u00a0: le nouveau texte prend sa place. Une réponse est seulement copiée.",
  "studio.transforms.polish": "Améliorer",
  "studio.transforms.polish.effect": "Clair et correct, sur votre ton.",
  "studio.transforms.shorter": "Raccourcir",
  "studio.transforms.shorter.effect": "Environ deux fois plus court.",
  "studio.transforms.longer": "Développer",
  "studio.transforms.longer.effect":
    "Les notes deviennent des phrases complètes.",
  "studio.transforms.formal": "Soutenu",
  "studio.transforms.formal.effect": "Poli, pour le travail.",
  "studio.transforms.friendly": "Amical",
  "studio.transforms.friendly.effect": "Chaleureux et détendu.",
  "studio.transforms.spelling": "Orthographe seulement",
  "studio.transforms.spelling.effect": "Corrige les fautes, garde vos mots.",
  "studio.transforms.list": "Liste à puces",
  "studio.transforms.list.effect": "Un point court par ligne.",
  "studio.transforms.translate": "Traduire",
  "studio.transforms.translate.effect": "Dans la langue de votre choix.",
  "studio.transforms.reply": "Répondre",
  "studio.transforms.reply.effect": "Propose une réponse à un message.",
  "studio.transforms.own": "Vos transformations",
  "studio.transforms.own.hint":
    "Dites avec vos mots ce qu’il faut faire d’un texte.",
  "studio.transforms.own.add": "Nouvelle transformation",
  "studio.transforms.own.name": "Nom",
  "studio.transforms.own.prompt": "Que faire du texte",
  "studio.transforms.own.prompt.placeholder":
    "En faire un message pour un client qui ne connaît rien aux logiciels.",
  "studio.transforms.own.save": "Enregistrer",
  "studio.transforms.own.saved": "{name} est enregistré.",
  "studio.transforms.own.edit": "Modifier {name}",
  "studio.transforms.own.delete": "Supprimer {name}",
  "studio.transforms.own.deleted": "{name} est supprimé.",
  "studio.transforms.fault.empty": "Il n’y a pas de texte à réécrire.",
  "studio.transforms.fault.terminal":
    "Les textes d’un terminal ne sont pas réécrits\u00a0: ce qui y est collé pourrait s’exécuter.",
  "studio.transforms.fault.tooLong":
    "Ce texte est trop long. Essayez avec une partie.",
  "studio.transforms.fault.unknown": "Cette transformation n’existe plus.",
  "studio.transforms.fault.noAnswer": "Le modèle n’a rien écrit. Réessayez.",
  "studio.transforms.fault.cut":
    "Le modèle n’a pas terminé son texte. Essayez avec un texte plus court.",
  "studio.transforms.fault.changed":
    "Le modèle a écrit autre chose, donc votre texte reste tel quel.",
  "studio.summary.title": "Résumé",
  "studio.summary.hint":
    "Le modèle de texte lit la transcription et note l’essentiel.",
  "studio.summary.template": "Type d’enregistrement",
  "studio.summary.template.general": "Général",
  "studio.summary.template.meeting": "Réunion",
  "studio.summary.template.lecture": "Cours",
  "studio.summary.template.interview": "Entretien",
  "studio.summary.template.tasks": "Tâches seulement",
  "studio.summary.sameLanguage": "Celle de la transcription",
  "studio.summary.create": "Résumer",
  "studio.summary.again": "Résumer à nouveau",
  "studio.summary.part": "Partie {part} sur {all}…",
  "studio.translation.title": "Traduire la transcription",
  "studio.translation.hint":
    "Le modèle de texte la traduit partie par partie. Les temps et les intervenants restent.",
  "studio.translation.done": "Traduit en {language}.",
  "studio.translation.failed.one":
    "{count} partie reste telle quelle\u00a0: le modèle n’y est pas arrivé.",
  "studio.translation.failed.other":
    "{count} parties restent telles quelles\u00a0: le modèle n’y est pas arrivé.",
  "studio.translation.already":
    "Cette transcription est déjà dans cette langue\u00a0: {language}.",
  "studio.translation.stopped": "Arrêté. La transcription n’a pas changé.",
  "studio.translation.edited":
    "La transcription a changé entre-temps, et la traduction n’a pas été insérée. Relancez-la.",
  "studio.translation.original": "Revenir à l’original",
  "studio.translation.save": "Enregistrer à côté de l’original",
  "studio.translation.saved":
    "La traduction est dans votre bibliothèque, à côté de l’original.",
  "studio.translation.savedTitle": "{title} ({language})",
  "studio.summary.nothing": "Il n’y a rien à résumer dans cette transcription.",
  "studio.summary.check":
    "Écrit par un modèle de texte. Vérifiez les noms, les chiffres et les décisions dans la transcription.",
  "studio.summary.tooLong":
    "Seul le début de cette très longue transcription a été lu.",
  "studio.summary.insert": "Ajouter à la transcription",
  "studio.summary.inserted": "Le résumé est dans la transcription.",
  "studio.summary.copied": "Le résumé est copié.",
  "studio.summary.section.summary": "Résumé",
  "studio.summary.section.points": "Points principaux",
  "studio.summary.section.decisions": "Décisions",
  "studio.summary.section.tasks": "Tâches",
  "studio.summary.section.questions": "Questions ouvertes",
  "studio.summary.older":
    "Le texte a changé depuis. Résumez-le à nouveau pour mettre ceci à jour.",
  "studio.summary.notKept":
    "Enregistrez le texte dans votre bibliothèque pour garder son résumé.",
  "studio.summary.remove": "Retirer",
  "studio.summary.confirmRemove":
    "Retirer ce résumé\u00a0? Le texte reste, et vous pourrez le résumer à nouveau.",
  "studio.summary.removed": "Le résumé est retiré.",
  "studio.summary.listen": "Écouter à partir de {time}",
  "studio.summary.ask": "Poser une question sur ce texte",
  "studio.summary.own": "Vos propres modèles",
  "studio.summary.templates": "Vos propres modèles de résumé",
  "studio.summary.templates.hint":
    "Dites quels titres a un résumé et ce qui compte pour vous. Vous choisissez le modèle au moment de résumer.",
  "studio.summary.templates.add": "Nouveau modèle",
  "studio.summary.templates.headings": "Titres, un par ligne",
  "studio.summary.templates.headings.example":
    "Décisions\nRisques\nProchaines étapes",
  "studio.summary.templates.ready": "Titres à ajouter",
  "studio.summary.templates.headings.hint":
    "{most} au plus. Ce qui figure sous «\u00a0Tâches\u00a0» peut être coché ensuite.",
  "studio.summary.templates.wish": "Ce qui compte pour vous",
  "studio.summary.templates.wish.example":
    "Par exemple\u00a0: nommer d’abord le client, et rester bref.",
  "studio.words.summaries": "compte rendu, réunion, rapport, titres, IA",
  "studio.words.sound":
    "audio, espace disque, supprimer, conservation, texte seul",
  "assistant.about": "À propos de «\u00a0{title}\u00a0»",
  "assistant.about.untitled": "À propos de ce texte",
  "assistant.about.cut":
    "Ce texte est long. Les passages les plus proches de votre question sont lus.",
  "assistant.ask.about": "Posez une question sur ce texte",
  "native.attemptStopped": "C’est arrêté. Le texte reste comme il était.",
  "native.attemptRunning":
    "Cet enregistrement est déjà en cours de transcription.",
  "native.notInTrash": "Ce n’est plus dans la corbeille.",
  "native.tagNeedsName": "Donnez un nom à cette étiquette.",
  "native.summaryTooLong": "Ce résumé est trop long pour être enregistré.",
  "native.textCancelled": "Annulé.",
  "native.textTooSlow": "Le modèle de texte a mis trop de temps.",
  "native.textNoAnswer":
    "Le serveur du modèle de texte ne répond pas. Vérifiez qu’il est lancé.",
  "native.textBadAnswer":
    "La réponse du serveur du modèle de texte est illisible.",
  "native.textLocalOnly":
    "Le mode local uniquement est activé. Ce modèle de texte tourne sur un autre ordinateur, donc rien n’a été envoyé.",
  "native.textAddress":
    "Indiquez l’adresse du serveur, par exemple http://127.0.0.1:1234.",
  "native.textEncrypted":
    "Utilisez une adresse https\u00a0: sur Internet, d’autres personnes pourraient lire ce que vous envoyez.",
  "native.textChooseModel": "Choisissez d’abord un modèle de texte.",
  "native.textConnection":
    "Impossible de préparer la connexion au modèle de texte.",
  "native.textRefusedWhy":
    "Le serveur du modèle de texte a refusé\u00a0: {reason}",
  "native.textRefused": "Le serveur du modèle de texte a refusé la demande.",
  "native.textStopped":
    "Le modèle de texte s’est arrêté au milieu de sa réponse.",
  "native.textStays":
    "Ce modèle de texte tourne sur un autre ordinateur, donc rien de votre bibliothèque n’a été envoyé.",
  "native.notesWindow": "La fenêtre de notes n’a pas pu s’ouvrir.",
  "native.link": "Le lien n’a pas pu s’ouvrir.",
  "native.assistantWindow": "La fenêtre de l’assistant n’a pas pu s’ouvrir.",
  "native.textModelGone":
    "Ce modèle de texte n’est plus installé. Choisissez-en un autre.",
  "native.textTooLong": "Ce texte est trop long pour le modèle de texte.",
  "native.textOllamaOnly":
    "Les modèles ne peuvent être ajoutés qu’à l’Ollama de cet ordinateur.",
  "native.textNoOllama": "Ollama n’est pas installé sur cet ordinateur.",
  "native.textOllamaStart":
    "Impossible de lancer Ollama. Ouvrez-le vous-même, puis cherchez à nouveau.",
  // What the native side says only when something is wrong inside
  "native.localOnly":
    "Local uniquement est activé. Choisissez le traitement cloud avant d’envoyer du son ou du texte en ligne.",
  "native.invalidRequest": "Requête au fournisseur non valide.",
  "native.settingsOnly": "Cela se change dans les réglages.",
  "native.calendarNotRead": "Impossible de lire le calendrier.",
  "native.calendarGone":
    "Le fichier de calendrier n’est plus là. Choisissez-le de nouveau.",
  "native.calendarFormat": "Ce n’est pas un calendrier au format .ics.",
  "native.calendarTooLarge": "Le calendrier est trop volumineux.",
  "native.calendarNoAnswer": "Le calendrier n’a pas répondu.",
  "native.calendarRefused": "Le calendrier a refusé l’adresse (HTTP {status}).",
  "native.calendarAddress":
    "Saisissez une adresse qui commence par https:// ou webcal://.",
  "native.calendarLocalOnly":
    "L’adresse d’un calendrier est lue en ligne, et «\u00a0Local uniquement\u00a0» est activé. Choisissez plutôt un fichier, ou désactivez «\u00a0Local uniquement\u00a0».",
  "native.notStarted": "L’application n’a pas encore démarré.",
  "native.mainWindowMissing": "La fenêtre principale est introuvable",
  "native.bubbleMissing": "La fenêtre de la bulle de dictée est introuvable",
  "native.bubbleNotMoved": "Windows n’a pas déplacé la bulle.",
  "native.bubbleNoScreen": "Il n’y a pas d’écran pour la bulle.",
  "native.bubbleNotFound": "La bulle est introuvable.",
  "native.themeNotSaved": "Impossible d’enregistrer le thème\u00a0: {reason}",
  "native.logInUse":
    "Le journal n’a pas pu être supprimé\u00a0: il est en cours d’utilisation",
  "native.audioNotBytes":
    "L’enregistrement n’a pas été envoyé en octets audio.",
  "native.audioNotBinary": "Envoyez l’enregistrement en audio binaire.",
  "native.audioFormat": "Format audio non valide.",
  "native.recordingNotUpdated":
    "Impossible de mettre à jour l’enregistrement\u00a0: {reason}",
  "native.compressedShorter":
    "Le son compressé est plus court que l’enregistrement.",
  "native.speechLock": "Le moteur vocal n’a pas pu être réservé",
  "native.speechSegment": "Il manque un segment de parole",
  "native.dictationOutcome": "Résultat de dictée inconnu.",
  "native.invalidNoteId": "Identifiant de note non valide.",
  "studio.transforms.shortcuts.set": "Définir un raccourci",
  "studio.transforms.shortcuts.setFor": "Définir un raccourci ({name})",
  "studio.shortcuts.sheetRewrite":
    "Réécrire le texte sélectionné, dans toutes les applications",
  "bubble.phase.rewriting": "Réécriture",
  "bubble.phase.notRewritten": "Réécriture impossible",
  "bubble.rewrite.nothing":
    "Sélectionnez d’abord un texte, puis appuyez sur le raccourci.",
  "bubble.rewrite.here":
    "Le raccourci sert dans les autres applications. Dans Sonolect, utilisez la page Transformations.",
  "bubble.phase.cancelled": "Dictée annulée",
  "bubble.bringBack": "Rétablir",
  "bubble.last.none": "Il n’y a pas encore de dictée à coller.",
  "bubble.preparingCard": "Préparation unique de la carte graphique",
  "bubble.last.here":
    "Placez le curseur dans l’application voulue, puis refaites le raccourci.",
  "bubble.tryAgain": "Réessayer",
  "bubble.failed.none": "Aucune dictée n’a échoué.",
  "bubble.cancelled.none": "Il n’y a pas de dictée annulée à rétablir.",
  "bubble.snippet.nothingCopied":
    "Rien de copié que l’extrait puisse utiliser.",
  "studio.setup.title": "Votre configuration",
  "studio.setup.hint":
    "Enregistrez vos mots, extraits, règles d’écriture, transformations, raccourcis, réglages et l’apparence de Sonolect dans un seul fichier, puis chargez-le sur un autre ordinateur. Vos enregistrements, clés API, nom et l’adresse de votre modèle de texte n’y sont pas.",
  "studio.setup.save": "Enregistrer ma configuration",
  "studio.setup.load": "Charger une configuration",
  "studio.setup.changes": "Ce que {name} change ici",
  "studio.setup.words": "Dictionnaire",
  "studio.setup.snippets": "Extraits",
  "studio.setup.writing": "Règles d’écriture et styles",
  "studio.setup.writing.effect":
    "Ponctuation, nombres, nettoyage et ton pour chaque type d’application.",
  "studio.setup.transforms": "Transformations",
  "studio.setup.transforms.effect":
    "Les vôtres s’ajoutent à celles qui sont déjà ici.",
  "studio.setup.shortcuts": "Raccourcis",
  "studio.setup.shortcuts.effect": "Remplace les raccourcis de cet ordinateur.",
  "studio.setup.switches": "Dictée, collage et sons",
  "studio.setup.look.theme": "Thème\u00a0: {name}",
  "studio.setup.look.size": "Taille des textes\u00a0: {name}",
  "studio.setup.switches.effect":
    "Comment une dictée commence, où elle va, règles par application, sons et langues.",
  "studio.setup.warnEnter":
    "Avec ce fichier, Sonolect appuie sur Entrée après certaines dictées. Cela peut envoyer un message ou exécuter une commande.",
  "studio.setup.prompts.one":
    "{count} consigne pour le modèle de texte\u00a0: lisez-la d’abord",
  "studio.setup.prompts.other":
    "{count} consignes pour le modèle de texte\u00a0: lisez-les d’abord",
  "studio.setup.take": "Charger ces éléments",
  "studio.setup.loaded": "Votre configuration est chargée.",
  "studio.setup.undo": "Annuler le chargement",
  "studio.setup.undone": "Tout est de nouveau comme avant.",
  "studio.setup.nothing": "Tout ce que contient ce fichier est déjà ici.",
  "studio.setup.unknown": "{name} n’est pas une configuration Sonolect.",
  "studio.setup.newer":
    "Une version plus récente de Sonolect a enregistré ce fichier. Mettez d’abord Sonolect à jour ici.",
  "studio.setup.tooLarge":
    "Ce fichier est trop volumineux pour être une configuration.",
  "studio.setup.see": "Voir le contenu",
  "studio.setup.was": "Avant\u00a0: {text}",
  "studio.setup.warnMethod":
    "Ce fichier choisit comment le texte arrive dans certaines applications. Dans un éditeur avec un terminal, plusieurs lignes peuvent alors s’exécuter comme des commandes.",
  "studio.setup.rule":
    "Coller avec\u00a0: {method}\nPuis appuyer sur\u00a0: {enter}",
  "studio.rules.codeNames": "Écrire les noms de code",
  "studio.rules.codeNames.effect":
    "«\u00a0Camel case user name\u00a0» devient userName, et «\u00a0main point tsx\u00a0» main.tsx. Aussi snake, pascal, kebab et constant case. Dans un éditeur de code, «\u00a0mentionne main point tsx\u00a0» devient @main.tsx.",
  "studio.group.microphone.hint":
    "Le micro qui écoute, quand il commence et s’arrête, et ce que vous entendez pendant ce temps.",
  "studio.group.languages": "Langues",
  "studio.group.languages.hint":
    "Les langues que vous parlez, et celle dans laquelle votre texte est écrit.",
  "studio.group.shortcuts.hint":
    "Les touches qui fonctionnent dans toutes les applications.",
  "studio.group.model": "Modèle vocal",
  "studio.group.model.hint": "Ce qui transforme votre voix en texte.",
  "studio.group.writing": "Écriture",
  "studio.group.writing.hint":
    "Majuscules, ponctuation, listes et nombres : des règles fixes, sans modèle de texte.",
  "studio.group.cleanup": "Retouche par l’IA",
  "studio.group.cleanup.hint":
    "Un modèle de texte relit votre dictée avant le collage, si vous le voulez.",
  "studio.group.paste": "Collage",
  "studio.group.paste.hint":
    "Comment vos mots arrivent dans l’application où vous écrivez.",
  "studio.group.bubble": "Bulle",
  "studio.group.bubble.hint":
    "Ce que vous voyez à l’écran pendant que vous parlez.",
  "studio.group.calls": "Appels et résumés",
  "studio.group.calls.hint":
    "La durée d’enregistrement d’un appel, le calendrier qui lui donne son nom et la forme de son résumé.",
  "studio.group.assistant.hint":
    "Ce que vous pouvez demander à la voix, et ce qu’il peut lire pour répondre.",
  "studio.group.connect": "Connexions",
  "studio.group.connect.hint":
    "Les autres programmes qui lisent vos notes, modifient vos textes ou lancent une dictée.",
  "studio.group.look.hint":
    "Clair ou sombre, la taille des textes et la langue de Sonolect.",
  "studio.group.system": "Système",
  "studio.group.system.hint":
    "Comment Sonolect démarre, reste à jour et vous suit sur un autre appareil.",
  "studio.group.help": "Aide",
  "studio.group.help.hint":
    "Les premiers pas à refaire, et un rapport en cas de problème.",
  "studio.group.privacy": "Confidentialité et données",
  "studio.group.privacy.hint":
    "Ce qui reste sur cet ordinateur, et ce qui peut partir en ligne.",
  "studio.group.sonolect": "Sonolect",
  "studio.sidebar.dictate": "Dicter",
  "studio.sidebar.search": "Rechercher",
  "studio.sidebar.hideNames": "Afficher seulement les icônes",
  "studio.sidebar.showNames": "Afficher les noms",
  "studio.words.home": "vue d’ensemble, début, tableau de bord",
  "studio.words.speech":
    "synthèse vocale, lire, voix, écouter, livre, document, PDF",
  "studio.settings.groups": "Parties des réglages",
  "studio.settings.path": "La dictée, dans l’ordre",
  "studio.settings.tools": "Autres outils",
  "studio.group.microphone": "Micro et écoute",
  "studio.settings.search": "Chercher dans les réglages",
  "studio.settings.search.placeholder": "Chercher…",
  "studio.settings.search.clear": "Effacer la recherche",
  "studio.settings.search.none": "Aucun réglage pour «\u00a0{query}\u00a0».",
  "studio.settings.search.found.one": "{count} réglage",
  "studio.settings.search.found.other": "{count} réglages",
  "studio.settings.onlineTitle": "Sur cet ordinateur ou en ligne",
  "studio.settings.ownLanguage": "Langue de Sonolect",
  "studio.words.languages": "multilingue, français, anglais, parler, auto",
  "studio.words.translate":
    "traduction, langue étrangère, en anglais, modèle vocal",
  "studio.words.silence": "arrêt automatique, pause, délai",
  "studio.words.script":
    "ligne de commande, terminal, PowerShell, AutoHotkey, Stream Deck, code de sortie",
  "studio.words.paste":
    "insérer, écrire, presse-papiers, copier, champ de texte",
  "studio.words.appRules": "exceptions, terminal, éditeur, par application",
  "studio.words.bubble": "superposition, fenêtre flottante, pastille, témoin",
  "studio.words.sounds": "bip, bruit, volume, muet, signal",
  "studio.words.microphone":
    "micro, entrée, casque, appareil d’enregistrement, niveau",
  "studio.words.quiet": "chuchoter, murmurer, doucement, tout bas",
  "studio.words.spokenStart":
    "mot d’activation, activation vocale, mains libres, mot-clé, hey, sans touche",
  "studio.words.memory":
    "RAM, VRAM, décharger, libérer la mémoire, mémoire graphique",
  "studio.words.notesWindow":
    "notes, bloc-notes, petite fenêtre, mémo, noter, pense-bête",
  "studio.words.shortcuts":
    "touches, clavier, bouton de la souris, combinaison, maintenir",
  "studio.words.holdTime":
    "délai, durée, millisecondes, sensibilité, appui long",
  "studio.words.model":
    "reconnaissance vocale, transcription, précision, vitesse, téléchargement, Whisper, Parakeet, NVIDIA",
  "studio.words.graphics": "carte graphique, GPU, processeur, CPU, vitesse",
  "studio.words.cleanup":
    "IA, réécrire, corriger, nettoyage, grammaire, hésitations, tics de langage, écriture et retouche",
  "studio.words.textModel": "IA, LLM, Ollama, LM Studio, OpenRouter",
  "studio.words.aiTools":
    "MCP, assistant, Claude, Cursor, accès, Outils d’IA et appareils",
  "studio.words.assistant": "demander, question, réponse, IA, chat, agent",
  "studio.words.online": "cloud, internet, hors ligne, local, confidentialité",
  "studio.words.recordings":
    "durée de conservation, historique, stockage, espace disque, effacer",
  "studio.words.setup":
    "sauvegarde, exporter, importer, transférer, autre ordinateur",
  "studio.words.look":
    "apparence, sombre, clair, nuit, jour, police, zoom, taille",
  "studio.words.updates": "version, nouveau, nouveauté, update",
  "studio.words.report":
    "journal, erreur, plantage, bogue, assistance, diagnostic, lent, messages",
  "studio.words.interface": "traduction, français, anglais, langue d’affichage",
  "studio.firstRun.card": "Premiers pas",
  "studio.firstRun.card.hint":
    "Langue, modèle vocal, micro et raccourci, l’un après l’autre, puis une première dictée pour les essayer.",
  "studio.firstRun.waits": "Les premiers pas ne sont pas encore terminés.",
  "studio.palette.last": "Utilisé récemment",
  "studio.palette.actions": "Actions",
  "studio.palette.pages": "Pages",
  "studio.palette.best": "Meilleurs résultats",
  "studio.palette.words": "Mots et extraits",
  "studio.palette.recordings": "Enregistrements",
  "studio.palette.choice": "{name}\u00a0: {value}",
  "studio.palette.changed": "{name}\u00a0: {value}",
  "studio.palette.now": "En cours",
  "studio.palette.quiet.on": "Activée",
  "studio.palette.quiet.off": "Désactivée",
  "studio.palette.moreModels": "Autres modèles",
  "studio.palette.export": "Exporter le texte ouvert",
  "studio.palette.export.words":
    "enregistrer dans un fichier, télécharger, transcription",
  "studio.palette.back": "Retour",
  "studio.palette.move": "choisir",
  "studio.palette.run": "ouvrir",
  "studio.palette.esc": "Échap",
  "studio.palette.found.one": "{count} résultat",
  "studio.palette.found.other": "{count} résultats",
  "studio.palette.foundMore": "Les {count} meilleurs résultats",
  "studio.palette.copied": "La dernière dictée est copiée.",
  "studio.palette.dictate.words":
    "enregistrer, enregistrement, démarrer, arrêter, voix",
  "studio.palette.ask.words": "question, réponse, voix, IA, chat",
  "studio.palette.askTyping": "Écrire une question à l’assistant",
  "studio.palette.paste.words": "encore, insérer, presse-papiers",
  "studio.palette.paste.where": "dans l’application utilisée avant",
  "studio.palette.undoCancel.words": "annuler, récupérer, échap",
  "studio.palette.retryFailed.words": "recommencer, échec, erreur",
  "studio.palette.import.words": "Importer des mots",
  "studio.palette.import.snippets": "Importer des extraits",
  "studio.palette.import.transcripts": "Importer des transcriptions",
  "studio.palette.import.notes": "Ajouter un dossier de notes",
  "studio.palette.import.words.also":
    "fichier ouvrir csv json srt vtt txt liste Wispr Flow OpenWhispr OpenFlow Otter Obsidian Markdown md",
  "studio.palette.cleanupNeedsModel":
    "La retouche a besoin d’un modèle de texte. Vous pouvez en choisir un ici.",
  "studio.palette.setting": "Réglage",
  "studio.firstRun.later": "Terminer plus tard",
  "studio.firstRun.later.toast":
    "Vous pouvez reprendre à tout moment dans les réglages, sous «\u00a0Aide\u00a0».",
  "studio.firstRun.done": "terminé",
  "studio.firstRun.percent": "{progress}\u00a0%",
  "studio.firstRun.next": "Continuer",
  "studio.firstRun.skip": "Passer pour l’instant",
  "studio.firstRun.finish": "Commencer à utiliser Sonolect",
  "studio.firstRun.open": "Suivre les premiers pas",
  "studio.firstRun.again": "Recommencer les premiers pas",
  "studio.firstRun.resume": "Reprendre ({done} sur {all} terminés)",
  "studio.firstRun.language.name": "Langues",
  "studio.firstRun.language.title": "Quelles langues utilisez-vous\u00a0?",
  "studio.firstRun.language.text":
    "Vous pourrez changer les deux à tout moment.",
  "studio.firstRun.language.interface": "Sonolect s’affiche en",
  "studio.firstRun.language.spoken": "Je dicte en",
  "studio.firstRun.language.single":
    "Sonolect écoute seulement cette langue\u00a0: {language}. C’est le plus rapide et le plus fiable.",
  "studio.firstRun.language.several":
    "Sonolect trouve tout seul laquelle de ces langues vous parlez, même quand vous en changez après une courte pause.",
  "studio.firstRun.language.none":
    "Aucune choisie\u00a0: Sonolect reconnaît toutes les langues. Il se trompe moins quand il connaît les vôtres.",
  "studio.firstRun.language.next":
    "À l’étape suivante, Sonolect vous propose un modèle vocal qui reconnaît les langues que vous parlez.",
  "studio.firstRun.model.name": "Modèle vocal",
  "studio.firstRun.model.title": "Choisissez un modèle vocal",
  "studio.firstRun.model.text":
    "Il transforme votre voix en texte sur cet ordinateur. Il se télécharge une seule fois, puis la dictée fonctionne sans internet.",
  "studio.firstRun.model.base": "Rapide",
  "studio.firstRun.model.baseHint":
    "Répond vite sur tous les ordinateurs. Se trompe le plus souvent.",
  "studio.firstRun.model.small": "Équilibré",
  "studio.firstRun.model.smallHint":
    "Plus précis, et convient encore sans carte graphique.",
  "studio.firstRun.model.parakeet": "Rapide et précis",
  "studio.firstRun.model.parakeetHint":
    "Le meilleur choix sans carte graphique. Reconnaît 25 langues européennes.",
  "studio.firstRun.model.large": "Précis",
  "studio.firstRun.model.largeHint":
    "Le meilleur texte. Rapide avec une carte graphique, lent sans elle.",
  "studio.firstRun.model.best": "Conseillé",
  "studio.firstRun.model.looking":
    "Sonolect regarde ce que cet ordinateur peut faire…",
  "studio.firstRun.model.whyMac":
    "Un Mac fait tourner rapidement le modèle le plus précis.",
  "studio.firstRun.model.whyCard":
    "Votre carte graphique ({card}) fait tourner rapidement le modèle le plus précis.",
  "studio.firstRun.model.whyParakeet":
    "Ici, la parole est reconnue par le processeur. Le modèle «\u00a0{model}\u00a0» est fait pour cela.",
  "studio.firstRun.model.whySmall":
    "Sonolect n’a pas trouvé de carte graphique utilisable. Le modèle équilibré convient à votre processeur.",
  "studio.firstRun.model.whyBase":
    "Sonolect n’a pas trouvé de carte graphique utilisable. Le modèle rapide convient le mieux à votre processeur.",
  "studio.firstRun.model.download": "Télécharger ({size})",
  "studio.firstRun.model.meanwhile": "Vous pouvez continuer pendant ce temps.",
  "studio.firstRun.model.ready": "Le modèle vocal est prêt.",
  "studio.firstRun.model.failed": "Le téléchargement n’a pas fonctionné.",
  "studio.firstRun.microphone.title": "Sonolect vous entend-il\u00a0?",
  "studio.firstRun.microphone.text":
    "Choisissez votre micro, lancez le test et dites quelques mots. Rien n’est enregistré.",
  "studio.firstRun.microphone.speak":
    "Dites quelque chose\u00a0: la barre doit suivre votre voix.",
  "studio.firstRun.microphone.silent":
    "Rien n’est entendu pour l’instant. Le micro est-il coupé\u00a0? Sinon, choisissez-en un autre.",
  "studio.firstRun.microphone.works": "Sonolect vous entend.",
  "studio.firstRun.shortcut.name": "Raccourci",
  "studio.firstRun.shortcut.title": "Essayez votre raccourci",
  "studio.firstRun.shortcut.text":
    "Maintenez ces touches pendant que vous parlez, puis relâchez-les. Elles fonctionnent dans toutes les applications.",
  "studio.firstRun.shortcut.press":
    "Appuyez dessus maintenant. Rien n’est enregistré ici.",
  "studio.firstRun.shortcut.works": "Le raccourci fonctionne.",
  "studio.firstRun.shortcut.taken":
    "Une autre application utilise déjà ces touches.",
  "studio.firstRun.shortcut.impossible":
    "Ces touches ne peuvent pas servir sur cet ordinateur.",
  "studio.firstRun.shortcut.change": "Choisir d’autres touches",
  "studio.firstRun.shortcut.tap":
    "Si vous appuyez juste un instant, Sonolect continue d’écouter jusqu’au prochain appui.",
  "studio.firstRun.shortcut.doubleTap":
    "Si vous appuyez deux fois de suite, Sonolect continue d’écouter jusqu’au prochain appui.",
  "studio.firstRun.practice.name": "Première dictée",
  "studio.firstRun.practice.title": "Votre première dictée",
  "studio.firstRun.practice.text":
    "Maintenez les touches, dites la phrase ci-dessous ou autre chose, puis relâchez.",
  "studio.firstRun.practice.sentence":
    "«\u00a0Bonjour, ceci est ma première dictée avec Sonolect.\u00a0»",
  "studio.firstRun.practice.withoutKeys": "Démarrer sans les touches",
  "studio.firstRun.practice.field": "Ce que vous avez dit",
  "studio.firstRun.practice.here": "Vos mots apparaissent ici.",
  "studio.firstRun.practice.listening":
    "Sonolect écoute. Quand vous avez fini, relâchez les touches ou arrêtez la dictée.",
  "studio.firstRun.practice.works": "Tout fonctionne.",
  "studio.firstRun.practice.took":
    "Tout fonctionne. Le texte était là {seconds}\u00a0s après la fin de la dictée.",
  "studio.firstRun.practice.next":
    "Dans les autres applications, le texte apparaît là où se trouve votre curseur.",
  "studio.firstRun.practice.kept":
    "Cette dictée est dans votre bibliothèque, comme toutes les autres.",
  "studio.firstRun.options.name": "Préférences",
  "studio.firstRun.options.title": "Comme vous l’aimez",
  "studio.firstRun.options.text":
    "Vous n’avez rien à changer ici. Tout se trouve aussi dans les réglages.",
  "studio.firstRun.practice.nothing":
    "Rien n’a été entendu. Réessayez, un peu plus fort.",
  "studio.firstRun.practice.wait":
    "Le modèle vocal est encore en cours de téléchargement. Vous pourrez essayer dès qu’il sera là.",
  "studio.firstRun.practice.noModel":
    "Il faut un modèle vocal avant de pouvoir dicter.",
  "studio.firstRun.practice.toModel": "Choisir un modèle vocal",
};
