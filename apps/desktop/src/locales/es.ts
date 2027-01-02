import type { LocaleKeys } from "./en";

export const es: Partial<Record<LocaleKeys, string>> = {
  // Navigation
  "nav.transforms": "Transformaciones",

  // Errors
  "error.micUnavailable": "Aquí no es posible grabar con el micrófono.",
  "error.mediaRecorderUnsupported":
    "MediaRecorder no es compatible con este sistema.",
  "error.recordingError": "Se produjo un error durante la grabación.",
  "error.sendFailed": "No se pudo enviar la grabación al servidor.",
  "error.micPermissionDenied":
    "El acceso al micrófono está denegado o no hay micrófono disponible.",

  // Studio shell
  "studio.nav.insights": "Estadísticas",
  "studio.nav.notes": "Notas",
  "studio.library.filter": "Mostrar",
  "studio.library.filterAll": "Todo",
  "studio.library.filterDictations": "Dictados",
  "studio.library.filterRecordings": "Grabaciones",
  "studio.library.filterFiles": "Archivos",
  "studio.library.filterFavourites": "Favoritos",
  "studio.library.filterFailed": "Fallidas",
  "studio.library.sort": "Ordenar por",
  "studio.library.sortBest": "Mejores resultados primero",
  "studio.library.sortNewest": "Más recientes primero",
  "studio.library.sortOldest": "Más antiguas primero",
  "studio.library.sortLongest": "Más largas primero",
  "studio.library.kindDictation": "Dictado",
  "studio.library.kindRecording": "Grabación",
  "studio.library.kindFile": "Archivo",
  "studio.library.kindImported": "Transcripción importada",
  "studio.library.kindComposed": "Texto del editor",
  "studio.library.hasSummary": "con un resumen",
  "studio.library.keys":
    "Recorra las grabaciones con las flechas: cada una se muestra, y Tab lleva a ella. Intro abre su texto en el editor, Espacio la selecciona, Supr la elimina.",
  "studio.library.today": "Hoy",
  "studio.library.yesterday": "Ayer",
  "studio.library.showMore": "Mostrar más",
  "studio.library.showAll": "Mostrar todo",
  "studio.library.emptyFilter": "Aún no hay nada con este filtro.",
  "studio.library.select": "Seleccionar la grabación del {date}",
  "studio.library.selection": "Grabaciones seleccionadas",
  "studio.library.selected.one": "{count} seleccionada",
  "studio.library.selected.other": "{count} seleccionadas",
  "studio.library.selectAll.one": "Seleccionarla",
  "studio.library.selectAll.other": "Seleccionar las {count}",
  "studio.library.selectNone": "Quitar la selección",
  "studio.library.deleteSelected": "Eliminar la selección",
  "studio.library.deleted.one": "{count} grabación movida a la papelera.",
  "studio.library.deleted.other": "{count} grabaciones movidas a la papelera.",
  "studio.library.deletedEverywhere.one":
    "{count} grabación movida aquí a la papelera y eliminada de sus otros dispositivos.",
  "studio.library.deletedEverywhere.other":
    "{count} grabaciones movidas aquí a la papelera y eliminadas de sus otros dispositivos.",
  "studio.library.notDeleted":
    "No se pudieron eliminar algunas grabaciones. Inténtelo de nuevo.",
  "studio.library.favourite": "Favorita",
  "studio.library.nameIt": "Añadir un título",
  "studio.library.rename": "Cambiar el nombre",
  "studio.library.titleLabel": "Título",
  "studio.library.titleSave": "Guardar el título",
  "studio.library.export": "Exportar",
  "studio.library.exportAs": "Exportar como",
  "studio.library.transcribeAgain": "Transcribir de nuevo",
  "studio.library.retryModel": "Modelo",
  "studio.library.retryUsual": "{name}, el que usa siempre",
  "studio.library.retryUsualModel": "El modelo que usa siempre",
  "studio.library.retryOnline": "En línea: {name}",
  "studio.library.retryStart": "Transcribir",
  "studio.library.retryNote":
    "Se hace en este equipo. El texto actual se conserva.",
  "studio.library.retryNoLanguage":
    "Este modelo averigua el idioma por sí mismo.",
  "studio.library.retryOnlineNote":
    "La grabación se envía a su servicio de voz. El texto actual se conserva.",
  "studio.library.tookOver":
    "hecho en este equipo, el servicio de voz no respondió",
  "studio.library.inEnglish": "traducido por el modelo de voz",
  "studio.library.transcribed": "Grabación transcrita.",
  "studio.library.transcribedAgain":
    "Transcrita de nuevo. El texto anterior está en «Antes».",
  "studio.library.transcribedSame":
    "Transcrita de nuevo. El texto es el mismo.",
  "studio.tags.title": "Etiquetas",
  "studio.tags.show": "Mostrar todo lo que tiene la etiqueta «{tag}»",
  "studio.tags.remove": "Quitar la etiqueta «{tag}»",
  "studio.tags.new": "Nueva etiqueta",
  "studio.tags.type": "Como un proyecto o una persona",
  "studio.tags.full": "Aquí no caben más etiquetas.",
  "studio.tags.add": "Añadir",
  "studio.tags.addFirst": "Añadir una etiqueta",
  "studio.tags.change": "Cambiar las etiquetas",
  "studio.tags.done": "Listo",
  "studio.tags.suggested": "Etiquetas que ya tiene",
  "studio.tags.notChanged":
    "No se pudieron cambiar algunas grabaciones. Inténtelo de nuevo.",
  "studio.tags.notFit.one":
    "La etiqueta «{tag}» no cabe en {count} grabación: ya tiene {most} etiquetas.",
  "studio.tags.notFit.other":
    "La etiqueta «{tag}» no cabe en {count} grabaciones: ya tienen {most} etiquetas.",
  "studio.tags.none":
    "Aún no hay etiquetas. Añada una a una grabación o a una nota.",
  "studio.tags.all.one": "Las {count} etiquetas",
  "studio.tags.all.other": "Las {count} etiquetas",
  "studio.tags.manage": "Gestionar las etiquetas",
  "studio.tags.manageHint":
    "Un cambio se aplica en todas partes a la vez, también en sus notas.",
  "studio.tags.count.one": "{count} vez",
  "studio.tags.count.other": "{count} veces",
  "studio.tags.renameOne": "Cambiar el nombre de «{tag}»",
  "studio.tags.newName": "Nuevo nombre de «{tag}»",
  "studio.tags.save": "Guardar",
  "studio.tags.join": "Unir",
  "studio.tags.joinHint": "«{tag}» ya existe. Las dos pasan a ser una.",
  "studio.tags.removeOne": "Quitar «{tag}» en todas partes",
  "studio.tags.removeEverywhere": "Quitar",
  "studio.tags.confirmRemove.one":
    "¿Quitar la etiqueta «{tag}» de {count} grabación o nota? La grabación o la nota se queda.",
  "studio.tags.confirmRemove.other":
    "¿Quitar la etiqueta «{tag}» de {count} grabaciones y notas? Estas se quedan.",
  "studio.tags.renamed.one":
    "La etiqueta se llama ahora «{tag}», en {count} lugar.",
  "studio.tags.renamed.other":
    "La etiqueta se llama ahora «{tag}», en {count} lugares.",
  "studio.tags.removedAll.one":
    "La etiqueta «{tag}» se ha quitado de {count} lugar.",
  "studio.tags.removedAll.other":
    "La etiqueta «{tag}» se ha quitado de {count} lugares.",
  "studio.filters.title": "Filtros",
  "studio.filters.active": "Filtros activos",
  "studio.filters.remove": "Quitar el filtro «{name}»",
  "studio.filters.clear": "Quitar todos",
  "studio.filters.app": "Aplicación",
  "studio.filters.anyApp": "Todas",
  "studio.filters.anyLanguage": "Todos",
  "studio.filters.time": "Período",
  "studio.filters.anyTime": "Cualquiera",
  "studio.filters.today": "Hoy",
  "studio.filters.week": "Últimos 7 días",
  "studio.filters.month": "Últimos 30 días",
  "studio.filters.days": "Entre dos días",
  "studio.filters.firstDay": "Primer día",
  "studio.filters.lastDay": "Último día",
  "studio.filters.fromTo": "del {from} al {to}",
  "studio.filters.from": "Desde el {date}",
  "studio.filters.until": "Hasta el {date}",
  "studio.trash.title": "Papelera",
  "studio.trash.toLibrary": "Volver a la biblioteca",
  "studio.trash.subtitle.one":
    "Lo que elimina se queda aquí {count} día. Después desaparece para siempre.",
  "studio.trash.subtitle.other":
    "Lo que elimina se queda aquí {count} días. Después desaparece para siempre.",
  "studio.trash.synced":
    "Sus otros dispositivos lo eliminan enseguida. Si lo restaura aquí, también vuelve allí.",
  "studio.trash.empty": "Vaciar la papelera",
  "studio.trash.nothing": "La papelera está vacía",
  "studio.trash.nothingHint": "Lo que elimina se puede recuperar desde aquí.",
  "studio.trash.note": "Nota",
  "studio.trash.left.one": "queda {count} día",
  "studio.trash.left.other": "quedan {count} días",
  "studio.trash.restore": "Restaurar",
  "studio.trash.restoreOne": "Restaurar: {name}",
  "studio.trash.delete": "Eliminar ya",
  "studio.trash.deleteOne": "Eliminar ya: {name}",
  "studio.trash.confirmDelete":
    "¿Eliminarlo para siempre? Esta acción no se puede deshacer.",
  "studio.trash.confirmEmpty.one":
    "¿Eliminar para siempre {count} elemento? Esta acción no se puede deshacer.",
  "studio.trash.confirmEmpty.other":
    "¿Eliminar para siempre {count} elementos? Esta acción no se puede deshacer.",
  "studio.trash.back": "Vuelve a estar en su biblioteca.",
  "studio.trash.noteBack": "Vuelve a estar entre sus notas.",
  "studio.trash.gone": "Eliminado para siempre.",
  "studio.trash.emptied": "La papelera ya está vacía.",
  "studio.trash.failed": "No se pudo cambiar todo. Inténtelo de nuevo.",
  "studio.retry.ownLanguage": "Cada una en su idioma",
  "studio.retry.waiting": "Espera su turno",
  "studio.retry.dictationFirst": "Su dictado va primero…",
  "studio.retry.cleaning": "Corrigiendo…",
  "studio.retry.progress": "Progreso de la transcripción",
  "studio.retry.of": "Grabación {number} de {all}",
  "studio.retry.stopAll": "Detener todo",
  "studio.retry.doneAll.one": "{count} grabación transcrita de nuevo.",
  "studio.retry.doneAll.other": "{count} grabaciones transcritas de nuevo.",
  "studio.retry.changed.one": "{count} texto es distinto ahora.",
  "studio.retry.changed.other": "{count} textos son distintos ahora.",
  "studio.compare.title": "Texto antiguo y nuevo",
  "studio.compare.isNew": "Este texto es nuevo.",
  "studio.compare.open": "Comparar",
  "studio.compare.old": "Texto antiguo",
  "studio.compare.new": "Texto nuevo",
  "studio.compare.words.one": "{count} palabra es distinta.",
  "studio.compare.words.other": "{count} palabras son distintas.",
  "studio.compare.onlySigns": "Solo cambian espacios o signos.",
  "studio.compare.tooDifferent":
    "Los dos textos tienen muy poco en común para marcar cada cambio.",
  "studio.compare.keepNew": "Conservar el texto nuevo",
  "studio.compare.keepOld": "Conservar el texto antiguo",
  "studio.captureText.which": "Versión del texto",
  "studio.captureText.pasted": "Como se pegó",
  "studio.captureText.copied": "Como se copió",
  "studio.captureText.refined": "Corregido",
  "studio.captureText.said": "Como se dijo",
  "studio.captureText.previous": "Antes",
  "studio.captureText.cleanedUp": "Corregido por un modelo de lenguaje",
  "studio.captureText.byProgram": "Cambiado por su propio programa",
  "studio.captureText.more": "Mostrar todo",
  "studio.captureText.less": "Mostrar menos",
  "studio.captureText.pasteAgain": "Pegar de nuevo",
  "studio.captureText.pastedAgain":
    "Pegado en la aplicación en la que estaba antes.",
  "studio.captureText.onlyCopied": "Copiado. Péguelo donde lo necesite.",
  "studio.captureText.putBack": "Volver a usar este texto",
  "studio.captureText.putBackDone": "Se ha recuperado el texto anterior.",
  "studio.insights.subtitle":
    "Contado en este equipo. No se envía nada a ningún sitio.",
  "studio.insights.emptyTitle": "Aún no hay dictados.",
  "studio.insights.emptyBody":
    "Cuando haya dictado algo, verá aquí sus palabras, su velocidad y el tiempo que ha ahorrado.",
  "studio.insights.period": "Período",
  "studio.insights.period7": "7 días",
  "studio.insights.period30": "30 días",
  "studio.insights.period90": "90 días",
  "studio.insights.period365": "Año",
  "studio.insights.periodAll": "Todo",
  "studio.insights.words": "Palabras",
  "studio.insights.inDictations.one": "en {count} dictado",
  "studio.insights.inDictations.other": "en {count} dictados",
  "studio.insights.speaking": "Tiempo hablado",
  "studio.insights.perMinute": "{count} palabras por minuto",
  "studio.insights.tooLittle": "Demasiado corto para saber su velocidad",
  "studio.insights.saved": "Tiempo ahorrado",
  "studio.insights.savedNote": "frente a teclear {speed} palabras por minuto",
  "studio.insights.streak": "Días seguidos",
  "studio.insights.dayCount.one": "{count} día",
  "studio.insights.dayCount.other": "{count} días",
  "studio.insights.longestStreak.one": "máximo: {count} día",
  "studio.insights.longestStreak.other": "máximo: {count} días",
  "studio.insights.overTime": "Palabras a lo largo del tiempo",
  "studio.insights.when": "Cuándo",
  "studio.insights.weekOf": "Semana del {date}",
  "studio.insights.most": "Como máximo {count} palabras",
  "studio.insights.wordCount.one": "{count} palabra",
  "studio.insights.wordCount.other": "{count} palabras",
  "studio.insights.dictationCount.one": "{count} dictado",
  "studio.insights.dictationCount.other": "{count} dictados",
  "studio.insights.asTable": "Mostrar como tabla",
  "studio.insights.byApp": "Por aplicación",
  "studio.insights.byLanguage": "Por idioma",
  "studio.insights.byWeekday": "Por día de la semana",
  "studio.insights.byHour": "Por hora del día",
  "studio.insights.weekday": "Día",
  "studio.insights.hour": "Hora",
  "studio.insights.others": "Otros",
  "studio.insights.noApps":
    "Aquí aparecerán las aplicaciones en las que dicta.",
  "studio.insights.noLanguages": "No se conoce ningún idioma de este período.",
  "studio.insights.languageUnknown.one":
    "De {count} dictado más no se conoce el idioma.",
  "studio.insights.languageUnknown.other":
    "De {count} dictados más no se conoce el idioma.",
  "studio.insights.languageUntold":
    "El modelo de voz en uso no dice qué idioma ha reconocido.",
  "studio.insights.appUnknown.one":
    "De {count} dictado más no se conoce la aplicación.",
  "studio.insights.appUnknown.other":
    "De {count} dictados más no se conoce la aplicación.",
  "studio.insights.lookBack": "Echando la vista atrás",
  "studio.insights.topWords": "Palabras que dice a menudo",
  "studio.insights.times.one": "{count} vez",
  "studio.insights.times.other": "{count} veces",
  "studio.insights.busiestDay": "Su día más activo",
  "studio.insights.busiestHour": "Su hora más activa",
  "studio.insights.fromTo": "{from} a {to}",
  "studio.insights.longest": "Su dictado más largo",
  "studio.insights.typing": "Su velocidad al teclear",
  "studio.insights.typingSpeed": "{count} palabras por minuto",
  "studio.insights.howCounted":
    "Cuenta cada dictado que se guardó en su biblioteca, también una vez eliminado. No se incluyen las reuniones, los archivos ni las notas de otros dispositivos.",
  "studio.insights.weekBefore": "{count} la semana anterior",
  "studio.insights.before": "{count} en los {days} días anteriores",
  "studio.insights.stay":
    "Estas cifras se conservan cuando elimina una grabación. No contienen textos, títulos ni nombres de notas, y nunca salen de este equipo.",
  "studio.insights.since": "Se cuentan desde el {date}.",
  "studio.insights.forget": "Borrar las cifras",
  "studio.insights.confirmForget":
    "¿Borrar todas estas cifras? Sus grabaciones se quedan. La cuenta vuelve a empezar de cero.",
  "studio.insights.emptySince":
    "Las cifras se borraron el {date}. Vuelven a empezar con su próximo dictado.",
  "studio.notes.title": "Notas",
  "studio.notes.new": "Nueva nota",
  "studio.notes.search": "Buscar en sus notas",
  "studio.notes.searchHint": "Buscar en sus notas…",
  "studio.notes.noMatch": "No hay notas que coincidan",
  "studio.notes.format": "Formato del texto",
  "studio.notes.heading": "Título",
  "studio.notes.bold": "Negrita",
  "studio.notes.bullets": "Lista",
  "studio.notes.boxes": "Lista de tareas",
  "studio.notes.preview": "Vista previa",
  "studio.notes.link": "Abre {address} en su navegador",
  "studio.notes.versions": "Versiones anteriores",
  "studio.notes.versions.none":
    "Aún no hay ninguna versión anterior de esta nota. Sonolect guarda una cuando usted hace una pausa, y antes de un cambio mayor.",
  "studio.notes.versions.off":
    "No se guarda ninguna versión anterior mientras «Qué queda de un dictado» esté en «Nada».",
  "studio.notes.versions.text": "La nota del {date}",
  "studio.notes.versions.back": "Recuperar",
  "studio.notes.versions.close": "Volver a la nota",
  "studio.notes.versions.done":
    "La nota vuelve a estar como el {date}. {keys} lo deshace.",
  "studio.notes.notKept":
    "La nota no se ha guardado, porque se ha eliminado todo.",
  "studio.notes.openWindow": "Abrir la ventana pequeña",
  "studio.notes.pin": "Mantener encima",
  "studio.notes.list": "Sus notas",
  "studio.notes.editor": "Nota abierta",
  "studio.notes.text": "Texto de la nota",
  "studio.notes.untitled": "Nota vacía",
  "studio.notes.placeholder": "Empiece a escribir, o pulse «Dictar» y hable…",
  "studio.notes.dictate": "Dictar",
  "studio.notes.stop": "Detener",
  "studio.notes.copied": "Nota copiada.",
  "studio.notes.saveFile": "Guardar como archivo",
  "studio.notes.words.one": "{count} palabra",
  "studio.notes.words.other": "{count} palabras",
  "studio.notes.kept": "Se guarda mientras escribe, solo en este equipo.",
  "studio.notes.deleted": "«{name}» se ha eliminado.",
  "studio.notes.problem": "No se pudieron guardar o leer sus notas: {detail}",
  "studio.notes.emptyTitle": "Aún no hay notas.",
  "studio.notes.emptyBody": "Una nota es solo suya: se queda en este equipo.",
  "studio.notes.folder": "Añadir una carpeta",
  "studio.notes.folder.effect":
    "Copia en sus notas los archivos Markdown de una carpeta y sus subcarpetas, por ejemplo de Obsidian.",
  "studio.notes.folder.looking": "Buscando en la carpeta…",
  "studio.notes.folder.card": "Notas de una carpeta",
  "studio.notes.folder.title": "Notas en «{name}»",
  "studio.notes.folder.found.one": "{count} nota encontrada",
  "studio.notes.folder.found.other": "{count} notas encontradas",
  "studio.notes.folder.there.one": "{count} ya está aquí",
  "studio.notes.folder.there.other": "{count} ya están aquí",
  "studio.notes.folder.others.one": "{count} archivo de otro tipo",
  "studio.notes.folder.others.other": "{count} archivos de otro tipo",
  "studio.notes.folder.hint":
    "Se copian. La carpeta queda como está, y los cambios posteriores no llegan aquí.",
  "studio.notes.folder.none": "No hay archivos Markdown en esta carpeta.",
  "studio.notes.folder.all": "Ya están todas aquí.",
  "studio.notes.folder.add.one": "Añadir {count} nota",
  "studio.notes.folder.add.other": "Añadir {count} notas",
  "studio.notes.folder.adding": "{done} de {count}",
  "studio.notes.folder.added.one": "{count} nota añadida",
  "studio.notes.folder.added.other": "{count} notas añadidas",
  "studio.notes.folder.left.one": "{count} sin mirar",
  "studio.notes.folder.left.other": "{count} sin mirar",
  "studio.notes.folder.leftOut.one": "{count} omitido",
  "studio.notes.folder.leftOut.other": "{count} omitidos",
  "studio.notes.folder.why.link": "es un enlace. No se siguen los enlaces.",
  "studio.notes.folder.why.hidden": "es una carpeta oculta.",
  "studio.notes.folder.why.long": "es demasiado largo para una nota.",
  "studio.notes.folder.why.many": "es una de más. Caben 5.000 notas a la vez.",
  "studio.notes.folder.why.failed": "no se pudo leer o guardar.",
  "studio.notes.folder.more": "y {count} más",
  "native.spokenTooShort":
    "Estas palabras son demasiado cortas: otras también empezarían un dictado.",
  "native.spokenTooLong": "Estas palabras son demasiado largas.",
  "native.pictureGone": "La imagen ya no está. Vuelva a obtenerla.",
  "native.pictureFailed": "No se pudo obtener la imagen.",
  "native.pictureMinimised":
    "Esta ventana está minimizada, así que no hay nada que ver en ella.",
  "native.pictureHangs": "Esta aplicación no responde en este momento.",
  "native.pictureHides":
    "Esta aplicación no permite obtener una imagen de su ventana.",
  "native.pictureWindows":
    "Las imágenes de la pantalla solo funcionan en Windows.",
  "native.noEarlierText": "No hay ningún texto anterior de esta grabación.",
  "native.update.connection":
    "No se pudo descargar la actualización. Compruebe la conexión a internet e inténtelo de nuevo.",
  "native.update.computer":
    "La versión más reciente no se ofrece para este equipo.",
  "native.update.signature":
    "La actualización no está firmada con la clave de Sonolect, así que se descartó.",
  "native.update.other": "No se pudo preparar la actualización.",
  "native.update.looking": "Sonolect ya está buscando una actualización.",
  "native.update.none": "No hay ninguna actualización que instalar.",
  "native.noteTooLong": "Esta nota es demasiado larga para guardarla.",
  "studio.nav.home": "Inicio",
  "studio.nav.transcribe": "Transcribir",
  "studio.nav.speech": "Lectura en voz alta",
  "studio.nav.library": "Biblioteca",
  "studio.nav.dictionary": "Diccionario",
  "studio.nav.snippets": "Fragmentos",
  "studio.nav.models": "Modelos y voces",
  "studio.nav.settings": "Ajustes",
  "studio.group.workspace": "Espacio de trabajo",
  "studio.group.create": "Crear",
  "studio.group.words": "Su forma de escribir",
  "studio.version": "Versión",
  "studio.quickNav.label": "Búsqueda rápida",
  "studio.quickNav.find":
    "Buscar una página, un ajuste, una acción o una grabación",
  "studio.quickNav.placeholder": "¿Qué quiere hacer?",
  "studio.quickNav.close": "Cerrar",
  "studio.quickNav.empty": "No hay nada para «{query}».",
  "studio.dock.listening": "Escuchando…",
  "studio.dock.starting": "Preparando…",
  "studio.dock.processing": "Procesando…",
  "studio.dock.error": "Hubo un problema con la grabación",
  "studio.dock.ready": "Su texto está listo",
  "studio.dock.added": "Añadido al texto abierto.",
  "studio.dock.newText": "Empezar un texto nuevo",
  "studio.dock.stop": "Detener",
  "studio.dock.cancel": "Cancelar",
  "studio.dock.dismiss": "Cerrar",
  "studio.damaged.words": "No se pudo leer su diccionario",
  "studio.damaged.words.part": "No se pudieron leer algunas de sus palabras",
  "studio.damaged.snippets": "No se pudieron leer sus fragmentos",
  "studio.damaged.snippets.part":
    "No se pudieron leer algunos de sus fragmentos",
  "studio.damaged.settings": "No se pudieron leer sus ajustes",
  "studio.damaged.hint":
    "Lo que estaba guardado está dañado, así que la lista empieza vacía.",
  "studio.damaged.part.hint": "Lo que está dañado se ha dejado fuera.",
  "studio.damaged.settings.hint":
    "Lo que estaba guardado está dañado, así que las transformaciones, las reglas para aplicaciones y otras opciones están como al principio.",
  "studio.damaged.shortcuts": "No se pudieron leer sus atajos",
  "studio.damaged.shortcuts.hint": "Los atajos están como al principio.",
  "studio.damaged.noRoom":
    "No hay espacio para una copia. Lo que cambie aquí no se guarda hasta que cierre este aviso, así que guarde primero un archivo.",
  "studio.damaged.kept": "Se conserva una copia hasta que cierre este aviso.",
  "studio.damaged.save": "Guardar la copia como archivo",
  "studio.damaged.backup": "Cargar una copia de seguridad",
  "studio.damaged.dismissed": "La copia dañada se ha eliminado.",
  "studio.dictation.new": "Nuevo dictado",
  "studio.dictation.start": "Empezar a dictar",
  "studio.dictation.stop": "Detener el dictado",
  "studio.mode.label": "Modo de procesamiento",
  "studio.mode.local": "Solo local",
  "studio.mode.cloud": "Nube activada",
  "studio.mode.localHint":
    "Sus grabaciones se quedan en este dispositivo, salvo que elija el procesamiento en línea.",
  "studio.mode.cloudHint":
    "Las solicitudes en línea usan el proveedor y la clave de API que ha elegido.",
  "studio.common.copy": "Copiar",
  "studio.common.delete": "Eliminar",
  "studio.common.refresh": "Actualizar",
  "studio.common.undo": "Deshacer",
  "studio.common.redo": "Rehacer",
  "studio.common.language": "Idioma",
  "studio.common.working": "Un momento…",
  "studio.common.saving": "Guardando…",

  // Studio overview
  "studio.signal.listening": "Escuchando",
  "studio.signal.ready": "Listo",
  "studio.signal.meta": "16 kHz · mono · en el dispositivo",
  "studio.signal.metaHigh":
    "48 kHz · estéreo si está disponible · en el dispositivo",
  "studio.signal.formatHigh": "48 kHz · estéreo si está disponible",
  "studio.overview.statRecordings": "Grabaciones",
  "studio.overview.statWords": "Palabras captadas",
  "studio.overview.statRetry": "Listas para otro intento",
  "studio.overview.recent": "Grabaciones recientes",
  "studio.home.console": "Dictado",
  "studio.home.hold": "Mantenga pulsado {keys} y hable",
  "studio.home.press": "Pulse {keys} y hable",
  "studio.home.noKeys": "Ahora mismo no funciona ningún atajo",
  "studio.home.keys": "Cambiar las teclas",
  "studio.home.file": "Transcribir un archivo",
  "studio.home.call": "Grabar una llamada",
  "studio.home.listen": "Escuchar un texto",
  "studio.home.note": "Escribir una nota",
  "studio.home.ask": "Preguntar al asistente",
  "studio.home.all": "Ver todo",
  "studio.home.week": "Últimos 7 días",
  "studio.home.weekWords": "palabras dictadas",
  "studio.home.weekSaved": "ahorrado frente al teclado",
  "studio.home.insights": "Todas las estadísticas",
  "studio.home.retry": "Ver lo que falló",
  "studio.path.mic": "Micrófono",
  "studio.path.mic.default": "El del sistema",
  "studio.path.mic.away": "{name} no está conectado",
  "studio.path.mic.blocked": "No permitido por el sistema",
  "studio.path.language": "Idioma",
  "studio.path.language.auto": "Detectado",
  "studio.path.translated": "traducción: {language}",
  "studio.path.translated.waits": "traducción: aún no es posible",
  "studio.path.model.here": "Modelos de voz en este ordenador",
  "studio.path.model.own": "Su archivo",
  "studio.path.model.none": "Ninguno todavía",
  "studio.path.model.unset": "Ningún modelo elegido",
  "studio.path.model.service":
    "{service} escucha sus dictados, con el modelo {model}. Ambos se cambian en «Modelos y voces».",
  "studio.path.model.noService":
    "{service} aún no tiene modelo, así que sus dictados no se pueden transcribir. Elija uno en «Modelos y voces».",
  "studio.path.here": "En este ordenador",
  "studio.path.online": "En línea",
  "studio.path.writing.own": "Sus reglas",
  "studio.path.cleanup": "Corrección con IA: {level}",
  "studio.path.cleanup.waits": "Corrección con IA: aún no es posible",
  "studio.path.paste.auto": "Automático",
  "studio.path.paste.copy": "Solo copia",
  "studio.path.paste.start": "Ventana del inicio",
  "studio.path.paste.current": "Ventana en primer plano",
  "studio.path.more": "Más ajustes: {page}",
  "studio.overview.empty": "Aquí aparecerá su primera grabación.",

  // Studio transcribe
  "studio.transcribe.subtitle":
    "Grabe su voz, importe audio o trabaje en su próximo borrador.",
  "studio.transcribe.import": "Importar audio",
  "studio.transcribe.yourTranscript": "Su transcripción",
  "studio.transcribe.editorLabel": "Editor de la transcripción",
  "studio.transcribe.placeholder":
    "Aquí aparecerán sus palabras. También puede empezar a escribir…",
  "studio.transcribe.words.one": "{count} palabra",
  "studio.transcribe.words.other": "{count} palabras",
  "studio.transcribe.stopRecording": "Detener la grabación",
  "studio.transcribe.record": "Grabar para añadir texto",
  "studio.transcribe.copied": "Transcripción copiada.",
  "studio.transcribe.copyBlocked":
    "No se permitió copiar. Seleccione el texto para copiarlo a mano.",
  "studio.transcribe.exportFormat": "Formato de exportación",
  "studio.transcribe.export": "Exportar la transcripción",
  "studio.transcribe.exportTitle": "Transcripción de Sonolect",
  "studio.transcribe.previewNotice":
    "Vista previa en el navegador. Aquí puede escribir, editar y exportar texto. Para grabar y transcribir necesita la aplicación de escritorio de Sonolect.",
  "studio.transcribe.previewImport":
    "La vista previa en el navegador no puede transcribir archivos de audio. Abra este archivo en la aplicación de escritorio de Sonolect. No se envió nada.",
  "studio.export.txt": "Texto sin formato (.txt)",
  "studio.export.md": "Markdown (.md)",
  "studio.export.srt": "Subtítulos (.srt)",
  "studio.export.vtt": "Subtítulos web (.vtt)",
  "studio.export.json": "JSON con tiempos (.json)",
  "studio.transcribe.fileTooLarge":
    "Elija un archivo de audio de menos de 25 MB y tres minutos.",
  "studio.transcribe.notReady": "La transcripción no está lista.",
  "studio.transcribe.saved": "Audio transcrito y guardado.",
  "studio.transcribe.noSpeech": "No se detectó ninguna voz.",
  "studio.transcribe.recognition": "Reconocimiento",
  "studio.transcribe.polishTitle": "Un último retoque",
  "studio.transcribe.polishBody":
    "Aplica su diccionario y retoca el formato con prudencia, en este equipo.",
  "studio.transcribe.cleanLocal": "Corregir en este equipo",
  "studio.transcribe.refineOnline": "Mejorar con un modelo en línea",
  "studio.transcribe.instruction": "Instrucción para la edición",
  "studio.transcribe.defaultInstruction":
    "Hazlo claro y conciso sin cambiar el sentido.",
  "studio.transcribe.previewEdit": "Vista previa de la edición en línea",
  "studio.transcribe.editParts":
    "Este texto es largo: se envía en {count} partes, una tras otra, y cada una se reescribe por separado. Una instrucción sobre todo el texto, como un resumen, no funciona en ese caso.",
  "studio.transcribe.editOlder":
    "Su texto ha cambiado desde entonces, así que la propuesta ya no le corresponde.",
  "studio.transcribe.chooseModel": "Elegir un modelo de edición →",
  "studio.transcribe.reviewTitle": "Revise el cambio propuesto",
  "studio.transcribe.apply": "Aplicar el cambio",
  "studio.transcribe.keep": "Conservar el original",

  // Studio text to speech
  "studio.speech.subtitle":
    "Abra un libro o un documento, o pegue un texto, y sígalo mientras una voz lo lee.",
  "studio.speech.download": "Descargar {format}",
  "studio.reader.documents": "Sus documentos",
  "studio.reader.libraryLoading": "Cargando sus documentos…",
  "studio.reader.emptyTitle": "Abra un libro o un documento",
  "studio.reader.emptyBody":
    "Texto, Word, PDF o EPUB, hasta un libro entero. La próxima vez continuará donde lo dejó.",
  "studio.reader.chooseFile": "Elegir un archivo",
  "studio.reader.pasteText": "Pegar texto",
  "studio.reader.localNote":
    "Con una voz local, su texto se queda en este equipo.",
  "studio.reader.start": "Empezar",
  "studio.reader.continue": "Continuar",
  "studio.reader.again": "Volver a escuchar",
  "studio.reader.opening": "Abriendo…",
  "studio.reader.readingNow": "Leyendo ahora",
  "studio.reader.percentRead": "{percent} leído",
  "studio.reader.rename": "Cambiar el nombre de {title}",
  "studio.reader.renameShort": "Cambiar el nombre",
  "studio.reader.newTitle": "Título nuevo",
  "studio.reader.save": "Guardar",
  "studio.reader.delete": "Eliminar {title}",
  "studio.reader.deleteShort": "Eliminar",
  "studio.reader.confirmDelete":
    "¿Quitar «{title}» de sus documentos? Su archivo original no se modifica.",
  "studio.reader.cancel": "Cancelar",
  "studio.reader.close": "Cerrar",
  "studio.reader.dismiss": "Cerrar este mensaje",
  "studio.reader.tryAgain": "Reintentar",
  "studio.reader.format.paste": "Pegado",
  "studio.reader.format.text": "Texto",
  "studio.reader.format.markdown": "Markdown",
  "studio.reader.format.docx": "Word",
  "studio.reader.format.pdf": "PDF",
  "studio.reader.format.epub": "EPUB",
  "studio.reader.import.reading": "Leyendo el documento…",
  "studio.reader.import.cleaning": "Buscando capítulos y párrafos…",
  "studio.reader.import.saving": "Añadiéndolo a sus documentos…",
  "studio.reader.pastedText": "Texto pegado",
  "studio.reader.pasteTitle": "Pegar texto",
  "studio.reader.pasteLabel": "Texto para leer",
  "studio.reader.pastePlaceholder":
    "Pegue un artículo, una carta o varios capítulos…",
  "studio.reader.pasteName": "Título (opcional)",
  "studio.reader.characters.one": "{count} carácter",
  "studio.reader.characters.other": "{count} caracteres",
  "studio.reader.addText": "Abrir para leer",
  "studio.reader.adding": "Añadiendo…",
  "studio.reader.passwordTitle": "Este archivo tiene contraseña",
  "studio.reader.password": "Contraseña",
  "studio.reader.openFile": "Abrir el archivo",
  "studio.reader.warning.pages.one":
    "{count} página no tiene texto y no se lee.",
  "studio.reader.warning.pages.other":
    "{count} páginas no tienen texto y no se leen.",
  "studio.reader.warning.parts.one":
    "No se pudo leer {count} parte de este documento.",
  "studio.reader.warning.parts.other":
    "No se pudieron leer {count} partes de este documento.",
  "studio.reader.library": "Documentos",
  "studio.reader.backToLibrary": "Volver a sus documentos",
  "studio.reader.text": "Texto del documento",
  "studio.reader.enterHint": "Pulse Intro para leer desde aquí.",
  "studio.reader.notRead": "Esta nota no se lee en voz alta.",
  "studio.reader.chapters": "Capítulos",
  "studio.reader.untitledChapter": "Sin título",
  "studio.reader.chapterRead": "Leído",
  "studio.reader.chapterOf": "Capítulo {number} de {total}",
  "studio.reader.page": "Página {page}",
  "studio.reader.backToVoice": "Volver a la voz",
  "studio.reader.readFromHere": "Leer desde aquí",
  "studio.reader.display": "Texto y teclado",
  "studio.reader.textSize": "Tamaño del texto",
  "studio.reader.smallerText": "Texto más pequeño",
  "studio.reader.largerText": "Texto más grande",
  "studio.reader.follow": "Desplazarse con la voz",
  "studio.reader.keys": "Teclado",
  "studio.reader.key.space": "Espacio",
  "studio.reader.key.arrows": "← →",
  "studio.reader.key.shiftArrows": "Mayús + ← →",
  "studio.reader.key.controlArrows": "Ctrl + ← →",
  "studio.reader.key.controlUpDown": "Ctrl + ↑ ↓",
  "studio.reader.key.enter": "Intro",
  "studio.reader.key.angles": "< >",
  "studio.reader.key.r": "R",
  "studio.reader.keyDoes.toggle": "Reproducir o pausar",
  "studio.reader.keyDoes.sentence": "Frase anterior o siguiente",
  "studio.reader.keyDoes.paragraph": "Párrafo anterior o siguiente",
  "studio.reader.keyDoes.chapter": "Capítulo anterior o siguiente",
  "studio.reader.keyDoes.move": "Recorrer los párrafos",
  "studio.reader.keyDoes.readHere": "Leer desde este párrafo",
  "studio.reader.keyDoes.speed": "Más lento o más rápido",
  "studio.reader.keyDoes.back": "Volver a la voz",
  "studio.reader.player": "Lectura",
  "studio.reader.play": "Reproducir",
  "studio.reader.pause": "Pausar",
  "studio.reader.previousSentence": "Frase anterior",
  "studio.reader.nextSentence": "Frase siguiente",
  "studio.reader.previousParagraph": "Párrafo anterior",
  "studio.reader.nextParagraph": "Párrafo siguiente",
  "studio.reader.progress": "Posición en el documento",
  "studio.reader.state.ready": "Listo",
  "studio.reader.state.preparing": "Preparando la voz…",
  "studio.reader.state.playing": "Leyendo",
  "studio.reader.state.paused": "En pausa",
  "studio.reader.state.waiting": "Un momento… La voz continuará enseguida.",
  "studio.reader.state.ended": "Terminado",
  "studio.reader.state.error": "Detenido",
  "studio.reader.endReached": "Ha llegado al final.",
  "studio.reader.sentenceFailed":
    "No se pudo leer esta frase. Su posición está guardada.",
  "studio.reader.skip": "Omitir",
  "studio.reader.timeLeft.hours": "Quedan {hours} h {minutes} min",
  "studio.reader.timeLeft.minutes.one": "Queda {count} min",
  "studio.reader.timeLeft.minutes.other": "Quedan {count} min",
  "studio.reader.timeLeft.soon": "Queda menos de un minuto",
  "studio.reader.speed": "Velocidad",
  "studio.reader.speedButton": "Velocidad y volumen, {speed}",
  "studio.reader.slower": "Más lento",
  "studio.reader.faster": "Más rápido",
  "studio.reader.volume": "Volumen",
  "studio.reader.sleep.title": "Temporizador",
  "studio.reader.sleep.minutes": "En {minutes} min",
  "studio.reader.sleep.chapter": "Al final del capítulo",
  "studio.reader.sleep.off": "Quitar el temporizador",
  "studio.reader.sleep.in.one": "Se detiene en {count} min",
  "studio.reader.sleep.in.other": "Se detiene en {count} min",
  "studio.reader.openReader": "Abrir {title}",
  "studio.reader.closeReader": "Detener y cerrar",
  "studio.reader.exportFormat": "audio",
  "studio.reader.exportHint":
    "Guarda todo el documento como archivo de audio en Descargas",
  "studio.reader.exporting": "Guardando el audio: {percent}",
  "studio.reader.exported": "Audio guardado en Descargas",
  "studio.reader.exportedWithout.one":
    "Audio guardado en Descargas. La voz no pudo leer {count} frase: en su lugar hay un silencio.",
  "studio.reader.exportedWithout.other":
    "Audio guardado en Descargas. La voz no pudo leer {count} frases: en su lugar hay silencios.",
  "studio.reader.voices": "Voces",
  "studio.reader.voiceButton": "Voz: {name}",
  "studio.reader.noVoice": "Ninguna voz",
  "studio.reader.voicesLoading": "Buscando las voces de este equipo…",
  "studio.reader.voicesNone": "Este equipo no tiene ninguna voz de lectura.",
  "studio.reader.engine.natural": "Natural",
  "studio.reader.engine.system": "Sistema",
  "studio.reader.engine.online": "En línea",
  "studio.reader.otherLanguage": "Otro",
  "studio.reader.documentLanguage": "Idioma de este documento",
  "studio.reader.languageUnknown": "Desconocido",
  "studio.reader.listen": "Escuchar",
  "studio.reader.stop": "Detener",
  "studio.reader.sample": "Escuchar una muestra de {name}",
  "studio.reader.stopSample": "Detener la muestra de {name}",
  "studio.reader.use": "Usar",
  "studio.reader.useVoice": "Usar {name}",
  "studio.reader.inUse": "En uso",
  "studio.reader.download": "Descargar",
  "studio.reader.toDownload": "Descarga de {size}",
  "studio.reader.downloadVoice": "Descargar {name}, {size}",
  "studio.reader.downloadThisVoice": "Descargar la voz",
  "studio.reader.downloading": "Descargando la voz: {done} de {total}",
  "studio.reader.voiceNotInstalled":
    "No hay ninguna voz lista para este documento. Descargue una ({size}) una sola vez y después escuche sin conexión.",
  "studio.reader.voiceMissing": "No hay ninguna voz lista para este documento.",
  "studio.reader.voiceLanguageNone":
    "No hay ninguna voz en {language} instalada en este equipo.",
  "studio.reader.voiceInstead":
    "Mientras tanto, la voz {name} lee el documento.",
  "studio.reader.addVoice": "Añada una en las opciones de voz de su sistema.",
  "studio.reader.addVoiceWindows":
    "Para añadir una, abra la Configuración de Windows y vaya a Hora e idioma > Voz > Administrar voces > Agregar voces.",
  "studio.reader.otherVoice": "Elegir otra voz",
  "studio.reader.removeVoices": "Eliminar las voces naturales",
  "studio.reader.confirmRemoveVoices":
    "¿Eliminar todas las voces naturales de este equipo? Las voces de su sistema se conservan.",
  "studio.reader.voiceCredit":
    "Voces naturales: Kyutai Pocket TTS, CC BY 4.0 (creativecommons.org/licenses/by/4.0). La voz Alba es de Alba MacKenna, CC BY 4.0. Las voces funcionan en este equipo.",
  "studio.reader.voiceRules":
    "No está permitido usar las voces naturales para nada ilícito, dañino o engañoso: ni para imitar o clonar la voz de una persona sin su consentimiento claro y lícito, ni para difundir información falsa o noticias falsas, ni para hacer llamadas fraudulentas, ni para presentar un sonido generado como si fuera una grabación de personas o hechos reales, ni para crear contenidos difamatorios, abusivos, de acoso, discriminatorios o de odio, o que invadan la privacidad de una persona (huggingface.co/kyutai/pocket-tts).",
  "studio.reader.onlineVoices": "Voces en línea",
  "studio.reader.onlineWarning":
    "Con una voz en línea, el texto que se lee sale de este dispositivo: se envía a OpenRouter.",
  "studio.reader.onlineNote":
    "Voz en línea: el texto sale de este dispositivo.",
  "studio.reader.chooseOnlineModel": "Elegir un modelo en línea",
  "studio.reader.onlineVoiceName": "Nombre de la voz, tal como lo da el modelo",
  "reader.problem.empty": "Este documento no tiene texto que leer. Elija otro.",
  "reader.problem.tooLarge":
    "Este documento es demasiado grande. Divídalo en archivos más pequeños o pegue la parte que quiera escuchar.",
  "reader.problem.unsupported":
    "Este tipo de archivo no se puede leer. Elija un archivo de texto, Word, PDF o EPUB.",
  "reader.problem.legacyWord":
    "Los archivos antiguos de Word (.doc) no son compatibles. Guarde el documento como .docx e inténtelo de nuevo.",
  "reader.problem.damaged":
    "Este archivo está dañado o incompleto. Consiga otra copia e inténtelo de nuevo.",
  "reader.problem.passwordNeeded":
    "Este archivo está protegido con una contraseña. Escríbala para abrirlo.",
  "reader.problem.passwordWrong":
    "Esta no es la contraseña correcta. Inténtelo de nuevo.",
  "reader.problem.scannedPdf":
    "Este PDF contiene imágenes, no texto, así que todavía no se puede leer en voz alta. Elija una versión con texto.",
  "reader.problem.protected":
    "Este archivo está protegido y no se puede abrir aquí. Elija una copia sin protección.",
  "reader.problem.pdfUnavailable":
    "En este sistema no se pueden abrir archivos PDF. Pegue el texto en su lugar.",
  "reader.problem.cancelled":
    "La importación se canceló. Elija de nuevo el archivo para volver a empezar.",
  "reader.problem.noVoice":
    "Ninguna voz de este equipo habla el idioma de este documento. Elija otra voz o añada una a su sistema.",
  "reader.problem.badSpeech": "La voz envió un sonido que no se puede leer.",
  "reader.problem.sound": "No se pudo reproducir el sonido de esta frase.",
  "reader.problem.exportVoice":
    "Una voz en línea no se puede exportar. Elija una voz de este equipo.",
  "native.readerTooLong":
    "Este documento supera los 20 millones de caracteres.",
  "native.readerTooManyBlocks": "Este documento tiene más de 500.000 párrafos.",
  "native.readerLibraryFull":
    "Su biblioteca ya tiene 500 documentos: elimine uno antes de añadir otro.",
  "native.readerTitle": "Elija un título de entre 1 y 300 caracteres.",
  "native.readerNoText": "Este documento no tiene texto que leer.",
  "native.readerLanguage": "Elija un idioma válido.",
  "native.readerInvalid":
    "No se pudo guardar este documento porque su contenido no es válido.",
  "native.readerPosition": "Esta posición no está en el documento.",
  "native.readerGone": "Este documento ya no está en su biblioteca.",
  "native.readerDamaged":
    "Este documento está dañado y no se puede abrir: impórtelo de nuevo.",
  "native.readerNotSaved": "No se pudo guardar este documento.",
  "native.readerNotOpened": "No se pudo abrir este documento.",
  "native.readerNotListed": "No se pudo obtener la lista de sus documentos.",
  "native.readerNotDeleted": "No se pudo eliminar este documento.",
  "native.readerNotPurged":
    "No se pudieron eliminar algunos documentos de su biblioteca.",
  "native.readerVoiceGone":
    "Esta voz del sistema ya no está instalada. Elija otra voz.",
  "native.readerCancelled": "La lectura se canceló.",
  "native.readerDownloadCancelled": "La descarga de la voz se canceló.",
  "native.readerExportCancelled": "La exportación se canceló.",
  "native.readerDownloadRunning": "Ya se está descargando una voz.",
  "native.readerExportRunning": "Ya hay una exportación en curso.",
  "native.readerVoiceUnknown": "Esta voz no existe. Elija otra voz.",
  "native.readerNotSaid":
    "Esta voz no pudo leer una frase. Inténtelo de nuevo o elija otra voz.",
  "native.readerVoiceLanguage":
    "Esta voz no puede leer este idioma. Elija otra voz.",
  "native.readerVoicesNotOffered":
    "Las voces naturales todavía no están disponibles.",
  "native.readerVoiceStopped": "La voz dejó de funcionar. Inténtelo de nuevo.",
  "native.readerTextTooLong":
    "Este texto es demasiado largo para leerlo de una vez.",
  "native.readerNothing": "No hay nada que leer en este texto.",
  "native.readerVoicesNotRemoved":
    "No se pudieron eliminar las voces descargadas.",
  "native.readerAudioNotSaved":
    "No se pudo guardar el archivo de audio en la carpeta Descargas.",
  "native.readerVoiceNotInstalled":
    "Esta voz no está instalada. Descárguela primero.",
  "native.readerVoiceDamaged":
    "No se pudo cargar esta voz. Elimine las voces descargadas y descárguelas de nuevo.",
  "native.readerDownloadOffline":
    "No se puede conectar con el servidor de descarga. Revise su conexión a internet e inténtelo de nuevo.",
  "native.readerDownloadInterrupted":
    "La descarga se interrumpió. Inténtelo de nuevo: continuará donde se detuvo.",
  "native.readerVoiceFolder": "Carpeta de modelos no válida",
  "native.readerDiskFull":
    "No hay suficiente espacio libre en el disco para esta descarga.",
  "native.readerSystemVoiceStart":
    "No se pudo iniciar la voz local ({label}): {detail}",
  "native.readerSystemVoiceTimeout":
    "La voz local tardó demasiado en responder ({label}).",
  "native.readerSystemVoiceError": "La voz local falló ({label}): {detail}",
  "native.readerSystemVoiceFailed": "La voz local falló ({label}).",
  "native.readerSystemVoiceSound":
    "No se pudo leer el sonido de la voz: {detail}",
  "studio.library.title": "Su biblioteca de voz",
  "studio.library.searchLabel": "Buscar en las grabaciones guardadas",
  "studio.library.searchPlaceholder": "Buscar en sus grabaciones…",
  "studio.library.noMatch": "Ninguna grabación coincide",
  "studio.library.emptyTitle": "Un nuevo comienzo.",
  "studio.library.tryOther": "Pruebe con otra palabra.",
  "studio.library.emptyBody":
    "Sus grabaciones aparecerán aquí cuando dicte o importe audio en la aplicación de escritorio.",
  "studio.library.createFirst": "Crear su primera grabación",
  "studio.transcripts.import": "Importar transcripciones",
  "studio.transcripts.import.effect":
    "Texto, Markdown, subtítulos (SRT, VTT) y JSON, de Sonolect y otras aplicaciones",
  "studio.transcripts.preview": "Transcripciones que se añadirán",
  "studio.transcripts.files.one": "{count} archivo",
  "studio.transcripts.files.other": "{count} archivos",
  "studio.transcripts.found.one": "{count} transcripción",
  "studio.transcripts.found.other": "{count} transcripciones",
  "studio.transcripts.add.one": "Añadir {count} transcripción",
  "studio.transcripts.add.other": "Añadir {count} transcripciones",
  "studio.transcripts.added.one":
    "Se ha añadido {count} transcripción a su biblioteca.",
  "studio.transcripts.added.other":
    "Se han añadido {count} transcripciones a su biblioteca.",
  "studio.transcripts.dateOfFile": "{date} (fecha del archivo)",
  "studio.transcripts.speakers.one": "{count} hablante",
  "studio.transcripts.speakers.other": "{count} hablantes",
  "studio.transcripts.noTimes": "sin tiempos",
  "studio.transcripts.problem.empty": "está vacío.",
  "studio.transcripts.problem.unknown":
    "no contiene ninguna transcripción que Sonolect pueda leer.",
  "studio.transcripts.problem.long": "es demasiado largo para la biblioteca.",
  "studio.transcripts.problem.unreadable": "no se pudo leer.",
  "studio.library.retryNeeded": "Hay que reintentar",
  "studio.library.savedOnDevice": "Guardada en el dispositivo",
  "studio.library.noTranscript": "Aún no hay transcripción.",
  "studio.library.openEditor": "Abrir en el editor →",
  "studio.library.copyBlocked": "No se permitió copiar.",
  "studio.library.transcribing": "Transcribiendo…",

  // Studio dictionary and snippets
  "studio.vocab.count.one": "{count} entrada · guardada en este equipo",
  "studio.vocab.count.other": "{count} entradas · guardadas en este equipo",
  "studio.vocab.deleteLabel": "Eliminar {name}",
  "studio.vocab.empty": "Aún no hay entradas. Añada la primera arriba.",
  "studio.vocab.save": "Guardar los cambios",
  "studio.vocab.cancelEdit": "Cancelar la edición",
  "studio.vocab.editLabel": "Editar {name}",
  "studio.vocab.search": "Buscar en esta lista",
  "studio.vocab.noMatch": "Nada coincide con su búsqueda.",
  "studio.dictionary.subtitle":
    "Nombres, lugares y términos a los que el reconocimiento de voz debe prestar atención, y cómo se escriben.",
  "studio.dictionary.only": "Nombres, lugares y términos, y cómo se escriben.",
  "studio.dictionary.spokenLabel": "A menudo se entiende como (opcional)",
  "studio.dictionary.spokenPlaceholder": "Lo que aparece en su lugar",
  "studio.dictionary.replacementLabel": "Palabra o nombre",
  "studio.dictionary.replacementPlaceholder": "Tal como debe escribirse",
  "studio.dictionary.hint":
    "Normalmente basta con la palabra. Si aun así aparece otra cosa en su lugar, edite la entrada y añada ahí lo que aparece.",
  "studio.dictionary.noListening":
    "Al modelo de voz en uso no se le puede decir qué palabras esperar. Añada lo que aparece en lugar de su palabra: Sonolect lo reemplazará en sus dictados. En las grabaciones y los archivos lo hace «{clean}», en la página «{page}».",
  "studio.dictionary.heardAs": "también cuando se oye {forms}",
  "studio.dictionary.form": "«{form}»",
  "studio.dictionary.removeForm": "Quitar «{form}»",
  "studio.dictionary.oneMoreForm": "Otra más",
  "studio.dictionary.files":
    "Separe varias formas con una coma. «Importar» también lee una lista sencilla, una tabla y los diccionarios de Wispr Flow, OpenFlow y OpenWhispr.",
  "studio.dictionary.column.word": "Lo que se debe escribir",
  "studio.dictionary.column.heard": "Lo que se oye en su lugar",
  "studio.dictionary.add": "Añadir palabra",
  "studio.dictionary.listTitle": "Diccionario personal",
  "studio.snippets.subtitle":
    "Diga unas palabras y obtenga un texto completo: una dirección, un enlace, una respuesta que da a menudo.",
  "studio.snippets.triggerLabel": "Cuando diga",
  "studio.snippets.triggerPlaceholder": "mi correo electrónico",
  "studio.snippets.bodyLabel": "Texto que se inserta",
  "studio.snippets.bodyPlaceholder": "Su texto reutilizable",
  "studio.snippets.add": "Añadir fragmento",
  "studio.snippets.listTitle": "Sus fragmentos",
  "studio.snippets.files":
    "«Importar» también lee los fragmentos de Wispr Flow y una tabla con dos columnas.",
  "studio.snippets.column.trigger": "Lo que dice",
  "studio.snippets.column.body": "Lo que se escribe",
  "studio.snippets.hint":
    "Elija palabras que no diría en otro caso: se sustituyen siempre que las diga. El texto se inserta exactamente como está escrito aquí.",
  "studio.spoken.title": "Dígalo mientras dicta",
  "studio.spoken.subtitle":
    "Funcionan en todos los dictados. Haga una breve pausa antes y después.",
  "studio.spoken.newLine": "«Nueva línea»",
  "studio.spoken.newLine.effect": "Pasa a la línea siguiente",
  "studio.spoken.newParagraph": "«Nuevo párrafo»",
  "studio.spoken.newParagraph.effect": "Deja una línea en blanco",
  "studio.spoken.scratch": "«Borra eso»",
  "studio.spoken.scratch.effect": "Elimina la última frase",
  "studio.spoken.pressEnter": "«Pulsa Intro»",
  "studio.spoken.pressEnter.effect":
    "Pulsa Intro cuando termina un dictado con estas palabras, por ejemplo para enviar un mensaje. En un terminal, eso ejecuta el comando.",

  // Studio settings and privacy
  "studio.settings.whisperTitle": "Modelo de voz",
  "studio.settings.whisperMeta":
    "Whisper de OpenAI y Parakeet de NVIDIA, en este equipo",
  "studio.settings.whisperPresetLabel": "Modelo recomendado",
  "studio.settings.whisperPresetBase": "Rápido: Base Q8_0 (82 MB)",
  "studio.settings.whisperPresetSmall":
    "Equilibrado: Small Q8_0 · FR / EN / AR (264 MB)",
  "studio.settings.whisperPresetTurbo":
    "Preciso: Large v3 Turbo Q5_0 · FR / EN / AR (574 MB)",
  "studio.settings.parakeetPreset": "Rápido y preciso: Parakeet v3 (416 MB)",
  "studio.settings.whisperUseInstalled": "Usar este modelo",
  "studio.settings.whisperSwitched": "Modelo de voz local cambiado.",
  "studio.settings.modelInUse": "Modelo local en uso: {model}",
  "studio.settings.modelSlow":
    "Con el procesador, este modelo tarda varios segundos en cada frase. «{model}» responde en menos de un segundo.",
  "studio.speechModels.parakeetLimits":
    "Averigua el idioma por sí mismo: no se puede fijar. No se le puede decir qué palabras esperar, y a menudo escribe los números franceses con letras. Su diccionario y el ajuste «{digits}» lo corrigen después: en los dictados, por sí solos; en las grabaciones y los archivos, con «{clean}».",
  "studio.speechModels.parakeetCredit":
    "Creado por NVIDIA, licencia CC BY 4.0 (creativecommons.org/licenses/by/4.0). Convertido y reducido por ggml-org.",
  "studio.speechModels.unheard": "No reconoce: {languages}.",
  "studio.speechModels.unheardInUse":
    "El modelo de voz en uso no reconoce: {languages}. Otro modelo sí puede.",
  "studio.speechModels.needsLarger":
    "El modelo de voz en uso comete muchos errores en: {languages}. Uno más grande comete muchos menos.",
  "studio.speechModels.weak":
    "Incluso los modelos de voz más grandes cometen muchos errores en: {languages}.",
  "studio.speechModels.findsLanguage":
    "El modelo de voz en uso averigua el idioma por sí mismo. Lo que elija aquí solo cuenta para lo que se hace después con el texto.",
  "studio.settings.graphicsLabel": "Transcribir con",
  "studio.settings.graphicsProcessor": "Solo el procesador",
  "studio.settings.graphicsPreparing":
    "Cargando el modelo. La primera vez puede tardar 15 segundos.",
  "studio.settings.graphicsFailed":
    "Esta tarjeta gráfica no pudo ejecutar el modelo, así que Sonolect usa el procesador hasta que vuelva a iniciarse.",
  "studio.settings.graphicsNoRoom":
    "Esta tarjeta gráfica tiene muy poca memoria libre para el modelo, así que Sonolect usa el procesador. Lo intenta de nuevo antes de cada grabación.",
  "studio.settings.graphicsStopped":
    "La tarjeta gráfica detuvo dos veces el motor de voz, así que Sonolect ahora usa el procesador.",
  "studio.settings.graphicsRetry": "Probar otra vez la tarjeta gráfica",
  "studio.settings.graphicsRestart":
    "Para probar otra vez la tarjeta gráfica, salga de Sonolect desde su icono junto al reloj y vuelva a abrirlo.",
  "studio.settings.modelMissing":
    "Instale un modelo una vez y dicte sin conexión a internet.",
  "studio.modelNow.title": "En la memoria ahora",
  "studio.modelNow.none":
    "Ningún modelo de voz. El próximo dictado lo cargará.",
  "studio.modelNow.loading": "{model}, cargándose.",
  "studio.modelNow.preparing":
    "La tarjeta gráfica se está preparando para {model}. Puede tardar medio minuto y solo hace falta una vez.",
  "studio.modelNow.onCard": "{model}, en la tarjeta gráfica",
  "studio.modelNow.onProcessor": "{model}, en el procesador",
  "studio.modelNow.free": "Liberar la memoria",
  "studio.settings.downloading": "Descargando {progress}\u00a0%",
  "studio.settings.install": "Instalar un modelo local",
  "studio.settings.modelDownloaded":
    "Modelo descargado y suma de comprobación verificada. Puede usarlo sin conexión.",
  "studio.settings.existingModel": "Usar un modelo existente",
  "studio.modelDownload.label": "Descarga del modelo «{model}»",
  "studio.modelDownload.amount": "{done} de {total}",
  "studio.modelDownload.paused": "En pausa: {amount}",
  "studio.modelDownload.waiting": "esperando la conexión…",
  "studio.modelDownload.soon": "menos de un minuto restante",
  "studio.modelDownload.minutes.one": "aprox. {count} min restante",
  "studio.modelDownload.minutes.other": "aprox. {count} min restantes",
  "studio.modelDownload.pause": "Pausar",
  "studio.modelDownload.continue": "Continuar",
  "studio.modelDownload.cancel": "Cancelar",
  "studio.modelDownload.remove": "Eliminar el modelo «{model}»",
  "studio.modelDownload.confirmRemove":
    "¿Eliminar el modelo «{model}» de este equipo? Se liberan {size}. Puede volver a descargarlo cuando quiera.",
  "studio.modelDownload.removed": "El modelo «{model}» se eliminó.",
  "studio.modelDownload.ownKind": "Modelo de voz",
  "studio.modelDownload.ownHint":
    "Un archivo de modelo de Whisper o Parakeet para whisper.cpp (.bin) que ya está en este equipo.",
  "studio.settings.interfaceLanguage": "Idioma de la interfaz",
  "studio.settings.dictationLanguage": "Idioma del dictado",
  "studio.settings.languageAuto": "Detectar automáticamente",
  "studio.languages.well": "Se reconocen bien",
  "studio.languages.poorly": "Con muchos errores",
  "studio.languages.barely": "Apenas se reconocen",
  "studio.languages.unmeasured": "Sin medir",
  "studio.languages.find": "Buscar un idioma",
  "studio.languages.found.one": "{count} idioma encontrado",
  "studio.languages.found.other": "{count} idiomas encontrados",
  "studio.languages.notFound": "Ningún idioma se llama así.",
  "studio.settings.modeHint":
    "«Solo local» impide procesar audio y texto en línea. Consultar el catálogo de modelos y descargarlos son acciones aparte.",
  "studio.settings.shortcutsTitle": "Atajos del dictado",
  "studio.shortcuts.more": "Más atajos",
  "studio.settings.shortcutToggle": "Iniciar o detener la grabación",
  "studio.settings.shortcutHold": "Mantener pulsado para hablar",
  "studio.settings.shortcutNav": "Búsqueda rápida",
  "studio.settings.shortcutCancel": "Cancelar el dictado",
  "studio.settings.shortcutChange": "Cambiar",
  "studio.settings.shortcutCancelEdit": "Cancelar",
  "studio.settings.shortcutPressKeys": "Pulse las teclas…",
  "studio.settings.shortcutReset": "Restablecer los atajos",
  "studio.settings.shortcutNeedModifier":
    "Incluya Ctrl/Cmd, Alt o Mayús (o use una tecla de función F1–F24).",
  "studio.settings.shortcutConflict":
    "Ese atajo ya se usa para «{action}». Elija otra combinación de teclas.",
  "studio.settings.shortcutSaved": "Atajo cambiado.",
  "studio.settings.shortcutResetDone": "Atajos restablecidos.",
  "studio.settings.bubbleTitle": "Burbuja de dictado",
  "studio.settings.bubbleHint":
    "Pulse {toggle} (o mantenga pulsado {hold}) en cualquier aplicación. Una burbuja flotante muestra que Sonolect escucha y después sus palabras se pegan donde está el cursor. Haga clic en la burbuja para empezar o detener, pulse {cancel} para cancelar o haga clic derecho en ella para abrir su menú.",
  "studio.settings.bubbleShow": "Mostrar la burbuja",
  "studio.settings.bubbleAlways": "Siempre (pequeña cuando no se usa)",
  "studio.settings.bubbleDictating": "Solo mientras dicta",
  "studio.settings.bubbleOff": "Desactivada",
  "studio.settings.bubbleText": "Palabras mientras habla",
  "studio.settings.bubbleTextOff": "No mostrar",
  "studio.settings.bubbleTextLine": "Una línea",
  "studio.settings.bubbleTextPanel": "Tres líneas",
  "studio.settings.bubbleTextHint":
    "Con una tarjeta gráfica, o con el modelo «{model}», las palabras aparecen más o menos un segundo después de decirlas. Si no, aparecen en cada pausa.",
  "studio.settings.storageHint":
    "Las grabaciones pueden durar hasta cuatro horas y se guardan en este dispositivo durante el tiempo elegido arriba. Las claves de API se guardan en el Administrador de credenciales de Windows.",
  "studio.settings.previewNotice":
    "Esta es la vista previa en el navegador. Los modelos se instalan y el reconocimiento local funciona en la aplicación de escritorio de Sonolect.",
  "studio.privacy.title": "Grabaciones guardadas",
  "studio.privacy.everything": "Borrar todo",
  "studio.privacy.subtitle":
    "Con «Solo local», las grabaciones y transcripciones nunca salen de este dispositivo.",
  "studio.privacy.keep": "Conservar las grabaciones",
  "studio.privacy.deleteAll": "Eliminar todos mis datos",
  "studio.privacy.deleting": "Eliminando…",
  "studio.privacy.deleteAllHint":
    "Elimina las grabaciones, las transcripciones, lo que hay en la papelera, las cifras de Estadísticas, su diccionario y sus fragmentos, los documentos que escucha, las claves de API guardadas y los ajustes. Los modelos de voz y las voces de lectura descargados se conservan.",
  "studio.privacy.confirmDeleteAll":
    "¿Eliminar de este dispositivo todas sus grabaciones y transcripciones, lo que hay en la papelera, las cifras de Estadísticas, su diccionario, sus fragmentos, los documentos que escucha, las claves de API guardadas y los ajustes? Esta acción no se puede deshacer.",
  "studio.privacy.partialFailure":
    "No se pudieron eliminar algunos datos: {problems}",
  "studio.privacy.keptForever":
    "Las grabaciones se conservan hasta que las elimine.",
  "studio.privacy.savedPreview":
    "Guardado. Se aplica en la aplicación de escritorio.",
  "studio.privacy.savedDeleted.one":
    "Guardado. Se eliminó {count} grabación de hace más de {period}.",
  "studio.privacy.savedDeleted.other":
    "Guardado. Se eliminaron {count} grabaciones de hace más de {period}.",
  "studio.privacy.savedAuto":
    "Guardado. Las grabaciones de hace más de {period} se eliminan automáticamente.",
  "studio.privacy.sound": "Conservar el audio",
  "studio.privacy.soundAsText": "Tanto como el texto",
  "studio.privacy.soundStays": "El audio se conserva tanto como el texto.",
  "studio.privacy.soundSaved":
    "Guardado. Las grabaciones de más de {period} solo conservan su texto.",
  "studio.privacy.confirmSound.one":
    "¿Conservar el audio durante {period}? {count} grabación más antigua pierde ahora su audio y conserva su texto. Esta acción no se puede deshacer.",
  "studio.privacy.confirmSound.other":
    "¿Conservar el audio durante {period}? {count} grabaciones más antiguas pierden ahora su audio y conservan su texto. Esta acción no se puede deshacer.",
  "studio.privacy.confirmSoundUnknown":
    "¿Conservar el audio durante {period}? Las grabaciones más antiguas pierden ahora su audio y conservan su texto. Esta acción no se puede deshacer.",
  "studio.privacy.confirmRetention.one":
    "¿Conservar las grabaciones durante {period}? Ahora se eliminará de este dispositivo {count} grabación más antigua. Esta acción no se puede deshacer.",
  "studio.privacy.confirmRetention.other":
    "¿Conservar las grabaciones durante {period}? Ahora se eliminarán de este dispositivo {count} grabaciones más antiguas. Esta acción no se puede deshacer.",
  "studio.privacy.confirmRetentionUnknown":
    "¿Conservar las grabaciones durante {period}? Las más antiguas se eliminarán ahora de este dispositivo. Esta acción no se puede deshacer.",
  "studio.retention.forever": "Hasta que las elimine",
  "studio.retention.days.one": "{count} día",
  "studio.retention.days.other": "{count} días",

  // Note sync between devices
  "studio.sync.title": "Sincronización entre dispositivos",
  "studio.sync.subtitle":
    "Sus notas en todos sus dispositivos, cifradas de extremo a extremo: el servidor de sincronización las guarda, pero no puede leerlas.",
  "studio.sync.server": "Servidor de sincronización: {server}",
  "studio.sync.audioStays":
    "Las grabaciones se quedan en el dispositivo que las hizo. Solo se sincronizan las notas.",
  "studio.sync.offState": "La sincronización está desactivada.",
  "studio.sync.onState": "La sincronización está activada.",
  "studio.sync.turnOn": "Activar la sincronización",
  "studio.sync.turningOn": "Activando…",
  "studio.sync.join": "Unirse con un código",
  "studio.sync.joinLabel": "Código de sincronización de su otro dispositivo",
  "studio.sync.joinSubmit": "Unirse",
  "studio.sync.joining": "Uniéndose…",
  "studio.sync.cancel": "Cancelar",
  "studio.sync.warning":
    "Al unirse, comparte todas sus notas con quien tenga este código.",
  "studio.sync.lastSync": "Última sincronización: {time}.",
  "studio.sync.neverSynced": "Aún no se ha sincronizado.",
  "studio.sync.syncing": "Sincronizando…",
  "studio.sync.syncNow": "Sincronizar ahora",
  "studio.sync.showCode": "Mostrar el código",
  "studio.sync.hideCode": "Ocultar el código",
  "studio.sync.codeHint":
    "En su teléfono, escanee este código QR con Sonolect (Settings, Sync, Scan code), no con la aplicación de la cámara. En otro equipo, elija «Unirse con un código» y escriba el código.",
  "studio.sync.codeLabel": "Código de sincronización",
  "studio.sync.qrLabel": "Código QR para unirse a esta sincronización",
  "studio.sync.turnOff": "Desactivar la sincronización",
  "studio.sync.turnOffQuestion":
    "¿Desactivar la sincronización en este dispositivo?",
  "studio.sync.keepServer": "Conservar la copia del servidor",
  "studio.sync.keepServerHint":
    "Sus otros dispositivos siguen sincronizándose. Este puede volver a unirse con el código.",
  "studio.sync.deleteServer": "Eliminar la copia del servidor",
  "studio.sync.deleteServerHint":
    "Sus otros dispositivos verán «Esta sincronización se eliminó» y la desactivarán. Cada dispositivo conserva sus notas.",
  "studio.sync.turningOff": "Desactivando…",
  "studio.sync.notesKept": "Sus notas se quedan en este dispositivo.",
  "studio.sync.error.unauthorized":
    "El servidor no acepta esta clave de sincronización.",
  "studio.sync.error.deleted": "Esta sincronización se eliminó.",
  "studio.sync.error.tooLarge":
    "Una nota es demasiado grande para sincronizarla.",
  "studio.sync.error.server":
    "La sincronización no está disponible en este momento.",
  "studio.sync.error.offline":
    "Sin conexión. Las notas se sincronizarán cuando vuelva a tener conexión.",
  "studio.sync.notice.quota":
    "El espacio de sincronización está lleno. Elimine notas para sincronizar otras nuevas.",
  "studio.sync.notice.newerSchema":
    "Actualice Sonolect para sincronizar todas las notas.",
  "studio.sync.pairing.invalid":
    "Este no es un código de sincronización de Sonolect.",
  "studio.sync.pairing.version": "Actualice Sonolect para usar este código.",
  "studio.sync.pairing.length": "Revise el código: debe tener 56 caracteres.",
  "studio.sync.pairing.typo": "Hay un carácter incorrecto.",
  "studio.sync.preview":
    "La sincronización funciona en la aplicación instalada.",
  "studio.sync.deleteAllHint":
    "La sincronización también se desactiva en este dispositivo.",
  "studio.sync.deleteAllServer":
    "La sincronización está activada. ¿Eliminar también la copia de sus notas en el servidor? «Aceptar» la elimina: sus otros dispositivos desactivan la sincronización y conservan sus notas. «Cancelar» la conserva para ellos.",

  // Studio models and providers
  "studio.task.stt": "Voz a texto",
  "studio.task.tts": "Texto a voz",
  "studio.task.text": "Edición de texto",
  "studio.models.tabProviders": "Servicios en línea",
  "studio.models.where": "Quién escucha sus dictados",
  "studio.models.onlineEdit": "Edición en línea, en la página Transcribir",
  "studio.models.provider": "Proveedor",
  "studio.models.providerFor": "Proveedor de {task}",
  "studio.models.model": "Modelo",
  "studio.models.modelFor": "Modelo de {task}",
  "studio.models.localHint":
    "El modelo de voz instalado funciona en este equipo.",
  "studio.models.localTtsHint":
    "La síntesis de voz de su sistema operativo funciona sin conexión en este equipo.",
  "studio.models.choose": "Elija un modelo compatible",
  "studio.models.savedSelection": "{model} · selección guardada",
  "studio.models.loading": "Cargando modelos…",
  "studio.models.loadCatalog": "Cargar el catálogo actual",
  "studio.models.catalogHint.stt":
    "Cargue el catálogo actual para ver los modelos que convierten voz en texto. Al cargarlo no se envía audio ni texto.",
  "studio.models.catalogHint.tts":
    "Cargue el catálogo actual para ver los modelos que convierten texto en voz. Al cargarlo no se envía audio ni texto.",
  "studio.models.catalogHint.text":
    "Cargue el catálogo actual para ver los modelos que editan texto. Al cargarlo no se envía audio ni texto.",
  "studio.models.routerTagline": "Una clave, muchos modelos de voz",
  "studio.models.zenTagline": "Modelos para una edición de texto cuidada",
  "studio.models.keySaved": "Clave guardada",
  "studio.models.noKey": "Ninguna clave guardada",
  "studio.models.noSpeech": "Sin modelos de voz",
  "studio.models.apiKey": "Clave de API",
  "studio.models.replaceKey":
    "Pegue una clave nueva para sustituir la guardada",
  "studio.models.pasteKey": "Pegue su clave de {provider}",
  "studio.models.saveKey": "Guardar la clave",
  "studio.models.keyNote":
    "Se guarda en el Administrador de credenciales de Windows. Nunca en las preferencias del navegador.",
  "studio.models.browse": "Ver los modelos",
  "studio.models.removeKey": "Eliminar la clave guardada",
  "studio.models.previewNotice":
    "Vista previa en el navegador. La voz local funciona en la aplicación de escritorio de Sonolect. Por ahora, las claves de API de los modelos en línea solo pueden guardarse en la aplicación para Windows.",
  "studio.models.localTitle": "¿Prefiere que todo sea local?",
  "studio.models.localBody":
    "El modelo de voz funciona en su equipo. Sin clave de API. Sin cuenta. Sin subir audio.",
  "studio.models.manageLocal": "Gestionar el modelo local",
  "studio.models.controlTitle": "Siempre bajo su control",
  "studio.models.controlBody":
    "Añadir una clave no cambia el modo de procesamiento. El audio y el texto solo salen a internet cuando usted elige el procesamiento en la nube.",
  "studio.models.workflowBody": "Cada tarea puede usar un modelo distinto.",
  "studio.models.privateDefault": "Privado desde el principio",
  "studio.models.filtered":
    "Los modelos se filtran según las capacidades que publica el proveedor.",
  "studio.models.zenNotice":
    "OpenCode Zen está disponible para editar texto. Por ahora, su API pública no anuncia modelos dedicados a la voz.",
  "studio.speechModel.hint":
    "Esto convierte en texto lo que usted dice. Si se hace en este equipo, nada sale de él. Para usar un servicio de voz necesita su propia clave.",
  "studio.speechModel.another": "Otro modelo…",
  "studio.speechModel.name": "Nombre del modelo",
  "studio.speechModel.address.hint":
    "Cualquier servidor que reciba grabaciones como lo hace OpenAI. Speaches suele estar en http://127.0.0.1:8000. Con «Solo local», solo se permite este equipo.",
  "studio.speechModel.serverKey": "Clave de API, si su servidor pide una",
  "studio.speechModel.looking": "Buscando su servidor…",
  "studio.speechModel.running": "Funciona en {address}.",
  "studio.speechModel.namesNoModels":
    "Funciona en {address}. No muestra la lista de sus modelos: escriba el nombre de uno.",
  "studio.speechModel.staysHere":
    "Este servidor funciona en este equipo: lo que usted dice no sale de él.",
  "studio.speechModel.sent":
    "Sus grabaciones se envían a {provider}, con las palabras de su diccionario para que los nombres se escriban bien.",
  "studio.speechModel.sentToServer":
    "Sus grabaciones se envían a este servidor, con las palabras de su diccionario para que los nombres se escriban bien.",
  "studio.speechModel.noTraining":
    "Se le pide a Deepgram que no entrene sus modelos con ellas.",
  "studio.speechModel.blocked":
    "«Solo local» está activado, así que no se envía nada y este servicio no se usa. Su modelo local hace el trabajo.",
  "studio.speechModel.unencrypted":
    "La conexión con este servidor no está cifrada: otras personas en su red podrían escuchar sus grabaciones y leer su clave, si la tiene.",
  "studio.speechModel.takesOver":
    "Si no responde, su modelo local toma el relevo y Sonolect le avisa.",
  "studio.speechModel.cannotTakeOver":
    "Si no responde, su modelo local no puede tomar el relevo, porque no reconoce: {languages}.",
  "studio.speechModel.nobodyTakesOver":
    "Todavía no hay un modelo local. Con uno, el dictado continúa cuando este servicio no responde.",
  "studio.speechModel.test": "Probar",
  "studio.speechModel.test.hint":
    "Envía un segundo de una voz artificial que viene con Sonolect.",
  "studio.speechModel.testing": "Esperando la respuesta…",
  "studio.speechModel.works": "Funciona. La respuesta tardó {time}.",
  "studio.speechModel.services": "Solo para voz a texto",
  "studio.speechModel.services.hint":
    "Guarde aquí una clave y elija después el servicio en «Voz a texto».",
  "provider.name.local": "En este equipo",
  "provider.name.localTts": "Voz local del sistema",
  "provider.name.server": "Su propio servidor",
  "provider.previewOnly":
    "Esta ventana es una vista previa en el navegador. La voz local funciona en la aplicación de escritorio de Sonolect. Por ahora, las claves de API guardadas solo funcionan en la aplicación para Windows.",
  "provider.cloudRequired":
    "Elija el procesamiento en la nube antes de enviar audio o texto a internet.",
  "provider.cloudCancelled": "El procesamiento en la nube se canceló.",
  "provider.selectStt": "Elija un modelo de voz en «Modelos y voces».",
  "provider.selectTts": "Elija primero un modelo de texto a voz de OpenRouter.",
  "provider.selectText":
    "Elija un modelo de edición de texto en «Modelos y voces».",
  "provider.modelsLoaded.one":
    "{count} modelo compatible cargado de {provider}.",
  "provider.modelsLoaded.other":
    "{count} modelos compatibles cargados de {provider}.",
  "provider.taskModelsLoaded.one":
    "{count} modelo de «{task}» cargado de {provider}.",
  "provider.taskModelsLoaded.other":
    "{count} modelos de «{task}» cargados de {provider}.",
  "provider.keySaved":
    "La clave de {provider} se guardó en el Administrador de credenciales de Windows. No se ha cobrado nada ni se ha enviado ninguna solicitud de prueba.",
  "provider.keyRemoved": "Clave guardada eliminada.",

  // Capture and transcription status
  "voice.localOnly":
    "Solo local: el procesamiento en la nube está desactivado.",
  "voice.localWhisper": "Transcrito en este dispositivo.",
  "voice.onlineModel": "Transcrito con el modelo en línea que eligió.",
  "voice.sentForTranscription":
    "Grabación enviada a Sonolect para transcribirla.",
  "voice.cloudPolish": "Transcripción en la nube + corrección con Gemini.",
  "voice.jobFailed": "El servidor no pudo procesar la grabación ({status})",
  "voice.transcribeFailed": "La transcripción en la nube falló ({status})",
  "voice.polishFailed": "La corrección en la nube falló ({status})",
  "voice.uploadFailed": "No se pudo subir la grabación ({status})",
  "audio.invalidFormat": "Formato de audio no válido.",
  "audio.tooLong": "Las grabaciones pueden durar tres minutos como máximo.",
  "audio.invalidSamples": "El audio contiene muestras no válidas.",
  "voice.localUnavailableApp":
    "La transcripción local no está disponible. Revise el modelo instalado en Ajustes. No se subió ningún audio.",
  "voice.localUnavailablePreview":
    "La vista previa en el navegador no puede transcribir voz. Use la aplicación de escritorio de Sonolect. Esta grabación no se guardó ni se envió.",
  "voice.previewCannotTranscribe":
    "La vista previa en el navegador no puede transcribir voz. Use la aplicación de escritorio de Sonolect para grabar y transcribir. No se grabó ni se envió nada.",
  "voice.notConfigured":
    "La transcripción en línea no está configurada. Su grabación se quedó en este dispositivo.",
  "voice.unreachable":
    "No se pudo conectar con Sonolect, así que su grabación se quedó en este dispositivo.",
  "voice.unreachableBecause":
    "No se pudo conectar con Sonolect, así que su grabación se quedó en este dispositivo ({reason}).",
  "studio.keys.shift": "Mayús",
  "studio.keys.esc": "Esc",
  // Dictation bubble (the floating pill, in its own window)
  "bubble.start": "Empezar a dictar ({hotkey})",
  "bubble.idleTitle":
    "Haga clic o pulse {hotkey} para dictar. Clic derecho para el menú.",
  "bubble.dictate": "Dictar",
  "bubble.cancel": "Cancelar el dictado",
  "bubble.dismiss": "Cerrar",
  "bubble.cancelTitle": "Cancelar ({key})",
  "bubble.stop": "Detener e insertar",
  "bubble.phase.idle": "Listo",
  "bubble.phase.listening": "Escuchando",
  "bubble.phase.transcribing": "Transcribiendo",
  "bubble.phase.inserted": "Pegado",
  "bubble.phase.copied": "Copiado",
  "bubble.phase.error": "No se pudo dictar",
  "bubble.queued": "Siga hablando: el próximo dictado va después de este.",
  "bubble.ask": "Haga su pregunta.",
  "bubble.secret": "Contraseña: no se guarda nada.",
  "bubble.secret.done": "No se ha guardado nada.",
  "bubble.secret.partly": "Falta una parte. No se ha guardado nada.",
  "bubble.secret.translated":
    "Contraseña: el texto estaba traducido y no se ha pegado. Dígalo otra vez en ese campo.",
  "bubble.askedNext": "Su pregunta va justo después de este dictado.",
  "bubble.copiedDetail": "Copiado. Pulse {key} para pegar.",
  "bubble.pasteFailed": "No se pudo pegar. Su texto está guardado en Sonolect.",
  "bubble.error.generic": "Algo salió mal.",
  "bubble.error.micUnavailable": "No se encontró ningún micrófono.",
  "bubble.error.micPermissionDenied": "Se denegó el acceso al micrófono.",
  "bubble.error.mediaRecorderUnsupported": "Aquí no es posible grabar.",
  "bubble.error.recordingError": "La grabación se detuvo de forma inesperada.",
  "bubble.error.sendFailed": "La transcripción falló.",
  "studio.privacy.problemRecordings": "Grabaciones: {reason}",
  "studio.privacy.problemSettings": "Ajustes: {reason}",
  "studio.privacy.problemSync": "Sincronización: {reason}",
  "studio.privacy.problemKey": "Clave de API ({provider}): {reason}",
  "notice.noModel":
    "Todavía no hay un modelo de voz. Descargue uno y después dicte.",
  "notice.noOnlineModel":
    "No ha elegido ningún modelo de voz en línea. Elija uno, o dicte en este equipo.",
  "notice.otherLanguage":
    "El modelo de voz en uso no reconoce el idioma elegido. Elija otro modelo u otro idioma.",
  "notice.micBlocked":
    "Sonolect no tiene permiso para usar el micrófono. Permítalo en los ajustes de privacidad del sistema.",
  "notice.micMissing":
    "No se encontró ningún micrófono. Conecte uno o elija otro.",
  "notice.micBusy":
    "El micrófono no se abre. Puede que otra aplicación lo esté usando.",
  "notice.micAsks":
    "Permita el micrófono en la ventana de Sonolect y después hable.",
  "notice.micOther":
    "Su micrófono habitual no está conectado. Se graba con «{name}».",
  "notice.muted": "El micrófono no da ningún sonido. ¿Está silenciado?",
  "notice.silent":
    "No se oye ninguna voz. Hable más cerca o revise el micrófono.",
  "notice.unplugged": "El micrófono se detuvo. Lo que dijo antes se conserva.",
  "notice.slept":
    "El equipo entró en suspensión, así que el dictado terminó ahí.",
  "notice.sleptRecording":
    "El equipo entró en suspensión, así que la grabación terminó ahí.",
  "notice.endsSoon": "Este dictado termina dentro de un minuto.",
  "notice.stoppedSilence": "Detenido: hacía un rato que nadie hablaba.",
  "notice.stoppedLength": "Detenido: el dictado llegó a su duración máxima.",
  "notice.partMissing":
    "Una parte no se pudo transcribir. La grabación está en la biblioteca: inténtelo de nuevo allí.",
  "notice.tookOver":
    "El servicio de voz no respondió. Su modelo local tomó el relevo.",
  "notice.keyRefused":
    "El servicio de voz rechazó su clave. La grabación está en la biblioteca.",
  "notice.questionFirst": "Primero va su pregunta. Dicte de nuevo después.",
  "notice.action.checkKey": "Revisar la clave",
  "notice.action.getModel": "Obtener un modelo",
  "notice.action.chooseOnlineModel": "Elegir un modelo",
  "notice.action.openMicSettings": "Abrir los ajustes del sistema",
  "notice.action.chooseMicrophone": "Elegir un micrófono",
  "notice.action.goOn": "Continuar",
  "notice.action.openLibrary": "Abrir la biblioteca",
  "studio.nav.calls": "Llamadas",
  "studio.call.title": "Grabar una llamada",
  "studio.call.subtitle":
    "Lo que dice usted y lo que dicen los demás, en una sola nota, con quién dijo qué.",
  "studio.call.you": "Usted",
  "studio.call.others": "Los demás",
  "studio.call.start": "Empezar a grabar",
  "studio.call.starting": "Preparando…",
  "studio.call.howTo":
    "Entre en la llamada con cualquier aplicación y después empiece aquí. La llamada tiene que sonar en este equipo, con auriculares o altavoces. Con auriculares, los dos lados se separan mejor.",
  "studio.call.fromMicrophone": "Su micrófono",
  "studio.call.fromComputer": "El sonido de este equipo",
  "studio.call.limit": "La grabación termina sola después de {time}.",
  "studio.call.stays": "La llamada se graba y se transcribe en este equipo.",
  "studio.call.goesOnline":
    "Los dos lados se envían a {name} para transcribirlos.",
  "studio.call.settings": "Ajustes de las llamadas",
  "studio.call.preview":
    "Las llamadas se graban en la aplicación Sonolect, no en esta vista previa.",
  "studio.call.onMac":
    "En un Mac, el sonido del equipo necesita ffmpeg y el controlador gratuito BlackHole. Sin ellos, solo se graba su lado.",
  "studio.call.onLinux":
    "En Linux, el sonido del equipo necesita los programas pactl y parec, para PulseAudio o PipeWire. Sin ellos, solo se graba su lado.",
  "studio.call.noComputerSound":
    "El sonido de este equipo no se puede grabar en este momento. Solo se graba su lado.",
  "studio.call.agreeTitle": "¿Lo saben los demás?",
  "studio.call.agreeBody":
    "En muchos lugares, todos tienen que estar de acuerdo antes de que se grabe una llamada. Avise primero a los demás. Sonolect lo dice solo esta vez.",
  "studio.call.agreeStart": "Lo saben, empezar",
  "studio.call.ready": "Listo",
  "studio.call.recording": "Grabando",
  "studio.call.stop": "Detener la grabación",
  "studio.call.discard": "Descartar",
  "studio.call.discardAsk":
    "¿Descartar esta llamada? El sonido, el texto y las notas se eliminan para siempre.",
  "studio.call.discardNot": "Conservarla",
  "studio.call.level": "Volumen: {name}",
  "studio.call.muteHint":
    "Silenciarse en la llamada no silencia esta grabación.",
  "studio.call.asideHint":
    "Lo que dicte en otra aplicación o pregunte al asistente mientras tanto no se graba en la llamada.",
  "studio.call.aside":
    "Está hablando con Sonolect. Hasta que usted termine de hablar, la llamada no graba su voz.",
  "studio.call.textTitle": "Lo que se dice",
  "studio.call.textAfter": "Lo que se dijo",
  "studio.call.textEmpty":
    "El texto aparece aquí unos segundos después de que alguien hable.",
  "studio.call.newest": "Ir a lo más reciente",
  "studio.call.notes": "Mis notas",
  "studio.call.notesHint": "Se guardan con la llamada mientras escribe.",
  "studio.call.notesPlaceholder": "Decisiones, nombres, próximos pasos…",
  "studio.call.quiet":
    "Hace un minuto que nadie habla. ¿Ha terminado la llamada?",
  "studio.call.goesOn": "Seguir grabando",
  "studio.call.endsSoon.one":
    "La grabación termina dentro de un minuto, en el límite que eligió.",
  "studio.call.endsSoon.other":
    "La grabación termina dentro de {count} minutos, en el límite que eligió.",
  "studio.call.tryAgain": "Intentarlo de nuevo",
  "studio.call.mic.blocked":
    "Sonolect no tiene permiso para usar el micrófono. Permítalo en los ajustes del sistema e inténtelo de nuevo.",
  "studio.call.mic.missing":
    "No hay ningún micrófono conectado. Conecte uno y se usará enseguida.",
  "studio.call.mic.busy":
    "Otra aplicación tiene ocupado el micrófono. Sonolect lo sigue intentando.",
  "studio.call.mic.gone": "El micrófono se desconectó. Sonolect busca otro.",
  "studio.call.mic.muted":
    "El micrófono está apagado. Revise el interruptor de los auriculares o los ajustes del sistema.",
  "studio.call.mic.failed":
    "El micrófono no da nada. Sonolect lo sigue intentando.",
  "studio.call.mic.othersGoOn": "A los demás sí se los graba.",
  "studio.call.mic.never":
    "Todavía no ha llegado nada de su micrófono. ¿Está silenciado?",
  "studio.call.mic.stopped":
    "Hace un rato que no llega nada de su micrófono. Si ha hablado, compruebe que no esté silenciado.",
  "studio.call.computer.never":
    "Todavía no ha sonado nada en este equipo. Compruebe que la llamada suene aquí y no en un teléfono.",
  "studio.call.computer.stopped":
    "Hace un rato que no se oye a los demás. Si están hablando, compruebe dónde suena la llamada.",
  "studio.call.computer.problem":
    "En este momento no se graba a los demás. {reason}",
  "studio.call.finishing": "Transcribiendo las últimas palabras…",
  "studio.call.doNotWait": "No esperar",
  "studio.call.doNotWaitHint":
    "La llamada se conserva en cualquier caso. La biblioteca puede transcribir el resto más tarde.",
  "studio.call.saved": "La llamada se ha guardado",
  "studio.call.full": "La grabación llegó al límite que eligió.",
  "studio.call.nobody":
    "No se oyó a nadie en esta llamada. El sonido está en la biblioteca.",
  "studio.call.notWritten":
    "El texto de esta llamada aún no está. El sonido se ha guardado: abra la biblioteca y elija «{action}».",
  "studio.call.again": "Nueva llamada",
  "studio.call.openLibrary": "Abrir la biblioteca",
  "studio.call.voicesOffer":
    "Sonolect puede distinguir las voces de los demás. Necesita una sola vez un modelo de {size} y funciona en este equipo.",
  "studio.call.voicesGet": "Descargarlo",
  "studio.call.voicesDownloading": "Descargando el modelo… {percent}\u00a0%",
  "studio.call.voicesListening":
    "Distinguiendo las voces de los demás… {percent}\u00a0%",
  "studio.call.voicesFound.one": "Se oyó una sola voz del lado de los demás.",
  "studio.call.voicesFound.other":
    "Se oyeron {count} voces del lado de los demás.",
  "studio.call.voicesNone":
    "No se pudo distinguir ninguna voz del lado de los demás.",
  "studio.call.summaryNotes": "Incluir mis notas",
  "studio.call.summaryNotes.effect": "El modelo de texto también las lee.",
  "studio.call.summaryNotes.away":
    "El modelo de texto elegido no está en este equipo. Sus notas se le envían entonces con la transcripción.",
  "studio.call.voicesInEditor":
    "Las voces de los demás tienen nombre en la nota abierta en el editor. Guárdela allí para conservarlos.",
  "studio.call.event": "De su calendario: {title}, de {from} a {to}",
  "studio.call.event.label": "De su calendario",
  "studio.call.event.choice": "{title}, de {from} a {to}",
  "studio.call.event.none": "Ningún evento",
  "studio.call.event.unused":
    "En su calendario a esta hora: {title}, de {from} a {to}",
  "studio.call.event.use": "Usarlo",
  "studio.call.event.remove": "No usarlo",
  "studio.call.names": "¿Quién es quién?",
  "studio.call.names.invited":
    "Se sugieren las personas del evento de su calendario. Solo usted sabe de quién es cada voz.",
  "studio.call.recent": "Sus últimas llamadas",
  "studio.call.untitled": "Llamada",
  "studio.callSettings.title": "Llamadas",
  "studio.callSettings.longest": "Terminar una llamada después de",
  "studio.callSettings.longest.effect":
    "Una grabación olvidada termina así por sí sola. La llamada se conserva.",
  "studio.callSettings.reminder":
    "Preguntar si se graba cuando empieza una llamada",
  "studio.callSettings.reminder.effect":
    "Cuando otra aplicación usa el micrófono durante unos segundos, la burbuja pregunta. No se graba nada antes de que usted lo diga.",
  "studio.words.calls":
    "reunión, conferencia, videollamada, Teams, Zoom, Meet, los dos lados, participantes",
  "studio.calendar.title": "Su calendario",
  "studio.calendar.hint":
    "Cuando empieza una llamada, Sonolect busca su evento en el calendario. La llamada recibe el título, y las personas invitadas se sugieren como nombres para las voces. En el calendario no se cambia nada.",
  "studio.calendar.kind": "Calendarios",
  "studio.calendar.choose": "Elegir un archivo de calendario",
  "studio.calendar.file.used":
    "Se lee cuando empieza una llamada. Un calendario exportado se queda como estaba entonces.",
  "studio.calendar.file.gone": "Este archivo ya no está. Elíjalo de nuevo.",
  "studio.calendar.address": "O la dirección privada de su calendario",
  "studio.calendar.address.placeholder": "https://…",
  "studio.calendar.address.use": "Usar esta dirección",
  "studio.calendar.address.asking": "Leyendo…",
  "studio.calendar.address.used": "Se lee en línea cuando empieza una llamada.",
  "studio.calendar.address.waits":
    "«Solo local» está activado, así que esta dirección no se lee. Un archivo de calendario sí se leería.",
  "studio.calendar.address.secret":
    "Quien tenga esta dirección puede leer su calendario. Se guarda en el almacén de claves de su sistema.",
  "studio.calendar.remove": "Dejar de usarlo",
  "studio.calendar.where": "Dónde encontrar la dirección",
  "studio.calendar.where.google":
    "Google Calendar: en los ajustes, elija su calendario, luego «Integrar el calendario» y «Dirección secreta en formato iCal».",
  "studio.calendar.where.outlook":
    "Outlook en la web: en los ajustes, elija «Calendario», «Calendarios compartidos» y «Publicar un calendario», y copie el vínculo ICS. Algunas empresas no lo permiten.",
  "studio.calendar.where.apple":
    "Apple, en iCloud.com: abra la información de su calendario, active «Calendario público» y copie la dirección.",
  "studio.words.calendar":
    "ics, iCal, Google Calendar, Outlook, Apple, iCloud, citas, eventos, título, nombres, invitados, agenda",
  "studio.tray.recordCall": "Grabar una llamada",
  "studio.tray.stopCall": "Detener la grabación de la llamada",
  "studio.tray.inCall": "Sonolect: grabando una llamada",
  "studio.shortcuts.recordCall.what":
    "Empieza la grabación de una llamada y la termina.",
  "studio.shortcuts.nextLanguage": "Siguiente idioma de dictado",
  "studio.shortcuts.notesWindow.what":
    "Abre sus notas en una ventana pequeña, o la vuelve a cerrar.",
  "studio.shortcuts.nextLanguage.what":
    "Recorre sus idiomas y muestra el nuevo. Cuenta a partir del siguiente dictado.",
  "bubble.phase.language": "Idioma de dictado",
  "bubble.language.now": "Idioma de dictado: {language}",
  "bubble.language.next": "Desde el siguiente dictado: {language}",
  "bubble.language.none": "Elija primero sus idiomas en los ajustes.",
  "bubble.phase.call": "Llamada",
  "bubble.phase.callEnding": "Transcribiendo la llamada",
  "bubble.phase.callNoticed": "¿Grabar esta llamada?",
  "bubble.phase.message": "Sonolect",
  "bubble.message.staysInTray":
    "Sonolect sigue activo junto al reloj. Para salir, haga clic derecho en su icono.",
  "bubble.message.shortcutTaken":
    "Otra aplicación usa {keys}, así que ese atajo no funciona en Sonolect.",
  "bubble.message.changeShortcut": "Cambiar el atajo",
  "bubble.message.pageLoaded":
    "Sonolect dejó de responder y se reinició. Ya funciona de nuevo.",
  "bubble.message.pageLoadedRecording":
    "Sonolect dejó de responder y se reinició. Su grabación está en la biblioteca.",
  "bubble.message.pageLoadedCall":
    "Sonolect se reinició y ya no graba su llamada. Lo anterior está en la biblioteca.",
  "bubble.message.pageLoadedFiles":
    "Sonolect se reinició antes de transcribir todos sus archivos. Añada de nuevo los que no se terminaron.",
  "bubble.message.quietVoice":
    "No se entendió nada: la voz era muy baja. El modo «Voz baja» oye también un susurro.",
  "bubble.message.useQuietVoice": "Activarlo",
  "bubble.callNoticed": "{app} usa el micrófono.",
  "bubble.callRecord": "Grabarla",
  "bubble.callSideSilent": "{name}: no se oye nada",
  "studio.library.filterCalls": "Llamadas",
  "studio.library.kindCall": "Llamada",
  "studio.library.addNotes": "Añadir notas",
  "studio.library.editNotes": "Editar las notas",
  "studio.library.saveNotes": "Guardar las notas",
  "native.callFull": "La llamada llegó a su duración máxima.",
  "native.callOneAtATime": "Ya se está grabando una llamada.",
  "studio.capture.title": "Inicio y final de un dictado",
  "studio.capture.never": "Nunca",
  "studio.capture.seconds": "{count} segundos",
  "studio.capture.oneMinute": "1 minuto",
  "studio.capture.minutes": "{count} minutos",
  "studio.capture.ready": "Dejar el micrófono listo después de un dictado",
  "studio.capture.ready.off": "No, cerrarlo enseguida",
  "studio.capture.ready.effect":
    "Así el próximo dictado empieza al instante, sin perder la primera palabra. El sistema muestra el micrófono como en uso. Hasta que usted dicta, solo queda en memoria el último cuarto de segundo, y no se guarda nada.",
  "studio.capture.tail": "Esperar a su última sílaba",
  "studio.capture.tail.off": "No, parar enseguida",
  "studio.capture.tail.upTo": "Hasta {seconds} segundos",
  "studio.capture.tail.effect":
    "Para cuando suelta la tecla mientras todavía habla. Si ya está en silencio, no se espera nada.",
  "studio.capture.silence": "Detener cuando nadie hable durante",
  "studio.capture.silence.effect":
    "Para un dictado que haya olvidado. Lo que dijo se pega igualmente.",
  "studio.capture.longest": "Duración máxima de un dictado",
  "studio.capture.longest.effect":
    "Se le avisa un minuto antes. Las grabaciones hechas en el estudio no tienen este límite.",
  "studio.capture.quiet": "Susurro o hablo muy bajo",
  "studio.capture.quiet.effect":
    "Las palabras dichas en voz baja se amplifican y ya no se toman por ruido. En un lugar ruidoso, déjelo desactivado.",
  "studio.voiceStart.title": "Empezar hablando",
  "studio.voiceStart.on": "Empezar cuando digo unas palabras",
  "studio.voiceStart.on.effect":
    "Sin tecla. Sonolect mantiene abierto su micrófono y su modelo de voz mira las primeras palabras después de cada silencio. Lo que oye no se guarda y nunca sale de este equipo. Windows muestra todo el tiempo su señal del micrófono.",
  "studio.voiceStart.words": "Las palabras",
  "studio.voiceStart.words.effect":
    "Al menos seis letras, y nada que diga de todos modos. «Hey» y un nombre funcionan bien.",
  "studio.voiceStart.opens": "Qué empiezan",
  "studio.voiceStart.opens.effect":
    "Un dictado va donde está su cursor, como con el atajo.",
  "studio.voiceStart.opens.dictation": "Un dictado",
  "studio.voiceStart.opens.question": "Una pregunta al asistente",
  "studio.voiceStart.opens.question.effect":
    "Con una pregunta, Sonolect también lee lo que está seleccionado en la aplicación de delante, como con el atajo.",
  "studio.voiceStart.pause": "Terminar tras una pausa de",
  "studio.voiceStart.pause.effect":
    "El atajo también lo termina, y Esc lo descarta.",
  "studio.voiceStart.state.opens": "Abriendo el micrófono…",
  "studio.voiceStart.state.listening": "A la espera de «{words}».",
  "studio.voiceStart.state.inCall": "No mientras se graba una llamada.",
  "studio.voiceStart.state.noModel":
    "Esto necesita un modelo de voz en este equipo.",
  "studio.voiceStart.state.bluetooth":
    "No con un micrófono Bluetooth: todo lo que escucha sonaría como una llamada. Elija otro micrófono.",
  "studio.voiceStart.state.noMicrophone":
    "Ningún micrófono da sonido. Sonolect lo intenta de nuevo por sí solo, al menos una vez por minuto.",
  "studio.voiceStart.slow":
    "Este equipo necesita más de dos segundos para las palabras. Un modelo de voz más pequeño es más rápido.",
  "studio.voiceStart.problem":
    "El modelo de voz no pudo mirar lo que se dijo: {problem}",
  "studio.voiceStart.try": "Probar las palabras",
  "studio.voiceStart.try.stop": "Dejar de probar",
  "studio.voiceStart.try.say":
    "Diga ahora «{words}». Mientras prueba no empieza nada.",
  "studio.voiceStart.heard.starts": "Se oyó: «{text}» Eso lo empieza.",
  "studio.voiceStart.heard.nothing": "Se oyó: «{text}» Eso no empieza nada.",
  "studio.voiceStart.accept": "Aceptar también esto",
  "studio.voiceStart.learned": "También se acepta:",
  "studio.voiceStart.learned.remove": "Quitar «{text}»",
  "studio.capture.languages": "Los idiomas que hablo",
  "studio.capture.languages.effect":
    "Cuando el idioma está en «Detectar automáticamente», Sonolect solo elige entre estos. El menú del icono junto al reloj también muestra solo estos.",
  "studio.capture.languages.noHints":
    "El modelo de voz en uso averigua el idioma por sí mismo. Esta lista determina lo que muestra el menú del icono junto al reloj y qué modelos de voz le convienen. Cuando el idioma está en «Detectar automáticamente», no empieza ningún dictado con un modelo que no reconozca ninguno de ellos.",
  "studio.capture.languages.any":
    "Ninguno elegido: se reconoce cualquier idioma.",
  "studio.capture.languages.single":
    "Con un solo idioma, el dictado es más rápido: no hay nada que averiguar.",
  "studio.capture.languages.several":
    "Puede pasar de uno a otro mientras dicta: Sonolect lo nota después de una breve pausa.",
  "studio.capture.languages.fixed":
    "El idioma de dictado está fijado en {language}: todo lo que diga se escribe en ese idioma.",
  "studio.capture.languages.fixed.change":
    "Para pasar de uno a otro mientras dicta, deje que Sonolect detecte el idioma.",
  "studio.capture.languages.detect": "Detectar el idioma",
  "studio.capture.languages.full": "{count} idiomas como máximo.",
  "studio.capture.keep": "Qué queda de un dictado",
  "studio.capture.memory": "Memoria",
  "studio.capture.keep.effect":
    "Para los dictados en otras aplicaciones. Las grabaciones hechas en el estudio se conservan siempre.",
  "studio.capture.keep.all": "Texto y audio",
  "studio.capture.keep.all.effect":
    "Puede volver a escucharlo y a transcribirlo en la biblioteca.",
  "studio.capture.keep.text": "Solo el texto",
  "studio.capture.keep.text.effect":
    "El audio se elimina una vez transcrito. Si algo falla, se queda un día para que pueda intentarlo de nuevo.",
  "studio.capture.keep.nothing": "Nada",
  "studio.capture.keep.nothing.effect":
    "El texto se pega y no deja rastro en Sonolect, tampoco en las cifras de Estadísticas. Si algo falla, el audio se queda una hora para que pueda intentarlo de nuevo.",
  "studio.capture.free": "Liberar la memoria del modelo de voz después de",
  "studio.capture.free.effect":
    "Tiempo sin dictar. El siguiente dictado vuelve a cargar el modelo mientras usted habla, así que su texto llega un poco más tarde.",
  "studio.capture.free.now": "Liberarla ahora",
  "studio.capture.free.done":
    "La memoria está libre. El próximo dictado vuelve a cargar el modelo.",
  "studio.mic.order": "Si este micrófono no está conectado",
  "studio.mic.order.effect":
    "Graba el primer micrófono de esta lista que esté conectado.",
  "studio.mic.away": "No conectado",
  "studio.mic.moveUp": "Subir {name}",
  "studio.mic.moveDown": "Bajar {name}",
  "studio.mic.forget": "Quitar {name} de la lista",
  "studio.mic.add": "Añadir un micrófono",
  "studio.mic.add.choose": "Elegir…",
  "studio.mic.virtual": "Dispositivos virtuales",
  "studio.mic.bluetoothHint":
    "Con unos auriculares Bluetooth, grabar empeora el sonido de lo que oye. El micrófono del equipo lo evita.",
  "native.modelInUse":
    "El modelo de voz está en uso. Inténtelo de nuevo después de esta grabación.",
  "native.micSettingsNotOpened":
    "No se pudieron abrir los ajustes del micrófono del sistema.",
  "native.downloadRunning": "Ya se está descargando un modelo.",
  "native.cannotLoadModel": "No se puede cargar el modelo de voz: {reason}",
  "native.cannotSaveRecording": "No se puede guardar la grabación: {reason}",
  "native.chooseFormat": "Elija MP3, WAV o PCM como formato de salida.",
  "native.localTtsLinux":
    "La voz local del sistema necesita espeak-ng en Linux.",
  "native.localTtsRate": "Elija una velocidad de voz entre 0,5× y 2×.",
  "native.localTtsEmpty": "La voz local generó un audio vacío.",
  "native.localTtsVoicesRead":
    "No se pudieron leer las voces instaladas en el sistema.",
  "native.localTtsUnavailable":
    "La voz local del sistema no está disponible en esta plataforma.",
  "native.chooseModel": "Elija un modelo válido del catálogo.",
  "native.keyDeleteFailed": "No se pudo eliminar la clave guardada.",
  "native.deleteFailed": "No se pudo eliminar {name}: {reason}",
  "native.providerInit": "No se pudo preparar la conexión con el proveedor.",
  "native.modelsLoadFailed":
    "No se pudieron cargar los modelos. Revise su conexión a internet.",
  "native.credentialRead":
    "No se pudo leer el almacén de credenciales del sistema.",
  "native.credentialSave":
    "No se pudo guardar la clave en el almacén de credenciales del sistema.",
  "native.credentialUnavailable":
    "El almacén de credenciales del sistema no está disponible.",
  "native.invalidKey":
    "Escriba una clave de API válida, sin espacios ni saltos de línea.",
  "native.ttsLength":
    "Escriba entre 1 y 12.000 caracteres para generar la voz.",
  "native.ttsLengthVoice":
    "Escriba entre 1 y 12.000 caracteres y elija una voz válida.",
  "native.installModel": "Instale primero el modelo de voz local en Ajustes.",
  "native.invalidPcm":
    "El audio PCM mono de 16 bits o la frecuencia de muestreo no son válidos.",
  "native.invalidWav": "Audio WAV no válido: {reason}",
  "native.invalidCatalog": "El catálogo de modelos no es un JSON válido.",
  "native.invalidModelPath": "Ruta del modelo no válida",
  "native.invalidRecordingId": "Identificador de grabación no válido.",
  "native.invalidRecordingSize": "Tamaño de grabación no válido.",
  "native.invalidTextResponse": "Respuesta de texto no válida.",
  "native.invalidTranscription": "Respuesta de transcripción no válida.",
  "native.localPcm": "La voz local necesita audio PCM mono de 16 kHz.",
  "native.checksum":
    "La suma de comprobación del modelo no coincide. Descárguelo de nuevo.",
  "native.diskNeeds":
    "Faltan {size} MB de espacio libre en el disco para esta descarga.",
  "native.downloadStopped": "La descarga se detuvo.",
  "native.recordingFirst": "Termine primero su grabación.",
  "native.modelNotDeleted": "No se pudo eliminar el modelo.",
  "native.notWhisper":
    "Este archivo no es un modelo de Whisper ni de Parakeet para whisper.cpp (.bin).",
  "native.modelIncomplete": "Este archivo está dañado o incompleto.",
  "native.modelDamaged":
    "Este modelo de voz está dañado. Elimínelo y descárguelo de nuevo.",
  "native.otherLanguage":
    "Este modelo de voz no reconoce el idioma elegido. Elija otro modelo en los ajustes.",
  "native.discoveryInterrupted": "La búsqueda de modelos se interrumpió.",
  "native.downloadFailed": "La descarga del modelo falló: {reason}",
  "native.modelTooLarge": "El modelo es más grande de lo esperado.",
  "native.noAudio": "No se grabó ningún audio.",
  "native.transcriptionInterrupted":
    "La transcripción en línea se interrumpió.",
  "native.zenNoSpeech":
    "OpenCode Zen no anuncia una API de voz propia. Use OpenRouter para la voz en línea o el Whisper local para transcribir.",
  "native.processingInterrupted":
    "El procesamiento se interrumpió. Vuelva a intentarlo con esta grabación.",
  "native.tooLong": "La grabación supera el límite de tres minutos.",
  "native.speechServerAddress":
    "Escriba primero la dirección de su servidor de voz en «Modelos y voces».",
  "native.speechServerElsewhere":
    "«Solo local» está activado. Este servidor de voz funciona en otro equipo, así que no se envió nada.",
  "native.speechModelMissing":
    "Elija primero un modelo de voz en «Modelos y voces».",
  "native.saveKeyFirst":
    "Guarde primero la clave de API de este proveedor en «Modelos y voces».",
  "native.speechInterrupted": "La generación de voz se interrumpió.",
  "native.noEditableText": "El modelo no devolvió ningún texto editable.",
  "native.connectionFailed":
    "La conexión con el proveedor falló o tardó demasiado.",
  "native.responseTooLarge": "La respuesta del proveedor es demasiado grande.",
  "native.responseInterrupted": "La respuesta del proveedor se interrumpió.",
  "native.providerCatalog":
    "El proveedor devolvió un catálogo de modelos no válido.",
  "native.unexpectedAudio":
    "El proveedor devolvió un formato de audio inesperado. Revise el formato en los ajustes del modelo.",
  "native.emptyAudio": "El proveedor devolvió un audio vacío.",
  "native.noTranscriptField":
    "La respuesta del proveedor no contiene ninguna transcripción.",
  "native.notWhisperModel":
    "El archivo elegido no es un modelo de voz que Sonolect conozca.",
  "native.unknownProvider": "Proveedor de modelos desconocido.",
  "native.unsupportedRate": "Frecuencia de muestreo PCM no compatible.",
  "native.engineUnavailable": "El motor de voz no está disponible",
  "native.engineNotRunning": "El motor de voz no está en marcha.",
  "native.engineStopped": "El motor de voz se ha detenido: {reason}.",
  "native.modelPathRequired": "Indique la ruta de un modelo de voz",
  "native.keyRejected":
    "El proveedor rechazó esta clave de API o el acceso al modelo.",
  "native.needsCredits": "La cuenta del proveedor necesita saldo.",
  "native.rateLimited":
    "El proveedor está limitando las solicitudes. Inténtelo de nuevo más tarde.",
  "native.modelUnavailable":
    "El modelo o la voz no está disponible, o no admite estas opciones. Actualice el catálogo y revise la selección.",
  "native.requestFailed":
    "La solicitud al proveedor falló. Revise la conexión e inténtelo de nuevo.",
  "studio.segments.viewLabel": "Vista del editor",
  "studio.segments.viewText": "Texto",
  "studio.segments.viewSegments": "Segmentos",
  "studio.segments.listLabel": "Segmentos de la transcripción",
  "studio.segments.empty": "Grabe o escriba algo para verlo en segmentos.",
  "studio.segments.hint":
    "Marque segmentos para unirlos, dividirlos o ponerles nombre.",
  "studio.segments.hintPlay":
    "Marque segmentos para unirlos, dividirlos o ponerles nombre. Haga clic en una marca de tiempo para escuchar desde ahí.",
  "studio.segments.merge": "Unir",
  "studio.segments.split": "Dividir",
  "studio.segments.splitTitle":
    "Divide donde está el cursor, o por la mitad. Ctrl + Intro también divide mientras escribe.",
  "studio.segments.selected.one": "{count} segmento seleccionado",
  "studio.segments.selected.other": "{count} segmentos seleccionados",
  "studio.segments.clearSelection": "Quitar la selección",
  "studio.segments.speakerForSelection": "Hablante para la selección",
  "studio.segments.applySpeaker": "Aplicar",
  "studio.segments.speakerPlaceholder": "Hablante",
  "studio.segments.select": "Seleccionar el segmento {number}",
  "studio.segments.speakerOf": "Hablante del segmento {number}",
  "studio.segments.textOf": "Texto del segmento {number}",
  "studio.segments.moveUp": "Subir el segmento {number}",
  "studio.segments.moveDown": "Bajar el segmento {number}",
  "studio.segments.playFrom": "Reproducir desde {time}",
  "studio.segments.pauseAt": "Pausar en {time}",
  "studio.segments.approx": "Tiempo estimado",
  "studio.segments.saveToLibrary": "Guardar en la biblioteca",
  "studio.segments.saved": "Guardado en su biblioteca.",
  "studio.segments.savedAsText":
    "Guardado en su biblioteca como un texto aparte. Las grabaciones quedan como están.",
  "studio.segments.savedRefined":
    "Guardado en su biblioteca. El texto corregido se conserva allí en «Antes».",
  "studio.segments.learned.one": "{words} ya está en su diccionario.",
  "studio.segments.learned.other": "Ya están en su diccionario: {words}.",
  "studio.segments.remember": "¿Añadir {words} a su diccionario?",
  "studio.segments.savedWithCopy":
    "Guardado. Mientras tanto, esta grabación había cambiado en otro dispositivo: esa versión se conserva como copia en conflicto en su biblioteca.",
  "studio.library.listen": "Escuchar",
  "studio.library.pause": "Pausar",
  "studio.library.synced": "Sincronizada",
  "studio.library.noAudio":
    "La grabación se queda en el dispositivo que la hizo.",
  "studio.library.conflictOf": "Copia en conflicto de la nota del {date}",
  "studio.library.conflictCopy": "Copia en conflicto",
  "studio.library.saveAudio": "Guardar el audio",
  "native.audioGone":
    "El audio de esta grabación ya no está en este dispositivo.",
  "native.recordingGone": "Esta grabación ya no está en su biblioteca.",
  "native.editTooLarge":
    "La transcripción editada es demasiado grande para guardarla.",
  "native.segmentOrder": "Un segmento termina antes de empezar.",
  "native.speakerTooLong":
    "Los nombres de los hablantes pueden tener 80 caracteres como máximo.",
  "capture.recorderBehind":
    "La grabadora no sigue el ritmo del micrófono. La grabación se detuvo y se guardó.",
  "native.fourHourLimit": "La grabación llegó al límite de cuatro horas.",
  "native.notInProgress": "Esta grabación ya no está en curso.",
  "native.cannotReadRecording": "No se puede leer la grabación: {reason}",
  "studio.transcribe.progress": "Transcribiendo… {done} de {total}",
  "studio.mic.title": "Micrófono",
  "studio.mic.meta": "Qué entrada graba su voz",
  "studio.mic.choose": "Grabar con",
  "studio.mic.systemDefault": "Predeterminado del sistema",
  "studio.mic.numbered": "Micrófono {position}",
  "studio.mic.notConnected": "Micrófono elegido (no conectado)",
  "studio.mic.notConnectedHint":
    "El micrófono que eligió no está conectado. Hasta que vuelva, se graba con el predeterminado del sistema.",
  "studio.mic.namesHint":
    "Los nombres de los micrófonos aparecen cuando se permite el acceso. Haga una prueba para permitirlo.",
  "studio.mic.test": "Probar el micrófono",
  "studio.mic.stopTest": "Detener la prueba",
  "studio.mic.testHint":
    "Hable con normalidad: la barra debería moverse con su voz. No se graba nada.",
  "studio.mic.level": "Nivel del micrófono",
  "studio.mic.fellBack":
    "El micrófono elegido no está conectado, así que se usa el predeterminado del sistema.",
  "toast.micFellBack":
    "No se encontró el micrófono elegido. Se graba con el predeterminado del sistema.",
  "studio.storage.format": "Guardar las grabaciones como",
  "studio.storage.wav": "Calidad de voz (WAV, 16 kHz mono)",
  "studio.storage.opus": "Calidad de voz, comprimida (Opus, 10× más pequeña)",
  "studio.storage.hq":
    "Alta calidad (Opus, 48 kHz, estéreo si la fuente lo tiene)",
  "studio.storage.compressNow": "Comprimir las grabaciones guardadas",
  "studio.storage.compressing": "Comprimiendo…",
  "studio.storage.compressed.one":
    "{count} grabación comprimida, {size} liberados.",
  "studio.storage.compressed.other":
    "{count} grabaciones comprimidas, {size} liberados.",
  "studio.storage.nothingToCompress":
    "Todas las grabaciones guardadas ya están comprimidas.",
  "studio.storage.failed.one":
    "{count} grabación no se pudo comprimir y se queda como está.",
  "studio.storage.failed.other":
    "{count} grabaciones no se pudieron comprimir y se quedan como están.",
  "studio.storage.savedOpus":
    "Las grabaciones nuevas se comprimen una vez transcritas. Podrá seguir escuchándolas y volver a transcribirlas.",
  "studio.storage.savedWav":
    "Las grabaciones nuevas se guardan en WAV, con calidad de voz. Las que ya están comprimidas siguen comprimidas.",
  "studio.storage.savedHq":
    "Las grabaciones nuevas se guardan a 48 kHz, en estéreo si la fuente lo tiene. Los archivos importados y las grabaciones anteriores se comprimen con calidad de voz.",
  "studio.transcribe.liveLabel": "Oído hasta ahora",
  "capture.keptForRetry":
    "{error} La grabación está en su biblioteca, donde puede volver a transcribirla.",
  "native.invalidCompressed": "Audio comprimido no válido.",
  "native.cannotCompress": "No se puede escribir el audio comprimido: {reason}",
  "native.opusError": "Error de Opus: {reason}",
  "studio.source.label": "Grabar desde",
  "studio.source.microphone": "El micrófono",
  "studio.source.system": "El sonido de este equipo",
  "studio.source.systemHint":
    "El botón de grabar graba lo que suena en este equipo, como una reunión o un vídeo. También lo hace un atajo de dictado pulsado mientras Sonolect está delante. El dictado en otras aplicaciones y la burbuja usan siempre el micrófono.",
  "studio.dock.recordingSystem": "Grabando el sonido del equipo…",
  "native.noPlaybackDevice":
    "No hay ningún dispositivo de reproducción que grabar.",
  "native.playbackFormat":
    "No se puede leer el formato de reproducción: {reason}",
  "native.playbackNoFormat":
    "El dispositivo de reproducción no indica ningún formato de audio.",
  "native.playbackUnsupported":
    "Formato de reproducción no compatible: {format}.",
  "native.systemAudioCannotStart":
    "No se puede empezar a grabar el audio del sistema: {reason}",
  "native.systemAudioCannotRecord":
    "No se puede grabar el audio del sistema: {reason}",
  "native.systemAudioStoppedReason": "El audio del sistema se detuvo: {reason}",
  "native.systemAudioStopped": "El audio del sistema se detuvo.",
  "native.systemAudioStoppedUnexpectedly":
    "El audio del sistema se detuvo de forma inesperada.",
  "native.systemAudioDidNotStart": "El audio del sistema no se inició.",
  "native.systemAudioUnavailable":
    "En esta plataforma no se puede grabar el audio del sistema.",
  "native.systemRecorderCannotStart":
    "No se puede iniciar la grabadora del audio del sistema: {reason}",
  "native.systemRecorderCannotRead":
    "No se puede leer la grabadora del audio del sistema.",
  "native.noMonitorSource":
    "No se encontró ninguna fuente de monitorización de PulseAudio.",
  "native.pactlFailed": "pactl falló: {reason}",
  "native.systemAudioBusy": "El audio del sistema no está disponible.",
  "native.ffmpegNeeded": "Hace falta ffmpeg para grabar el audio del sistema.",
  "native.invalidPcmFormat":
    "La frecuencia de audio o el número de canales no son válidos.",
  "native.invalidPcmFrames":
    "El audio PCM de 16 bits o el tamaño de bloque no son válidos.",
  "native.pcmFormatChanged": "El formato de audio cambió durante la grabación.",
  "native.invalidQuality": "Calidad de grabación no válida.",
  "native.cannotConvert": "No se puede convertir el audio: {reason}",
  "native.syncNotAvailable":
    "La sincronización no está disponible en esta versión de Sonolect.",
  "native.syncKeychainLinux":
    "La sincronización no está disponible en este sistema: guarda su clave en un llavero (Secret Service, como GNOME Keyring o KWallet), y no hay ninguno en marcha.",
  "native.syncKeychainUnavailable":
    "La sincronización no está disponible en este sistema: no se pudo abrir el llavero.",
  "native.syncKeychainFailed":
    "No se pudo leer o guardar la clave de sincronización en el llavero.",
  "native.syncInvalidKey": "Esta no es una clave de sincronización válida.",
  "native.syncKeyExists":
    "La sincronización ya está activada con otra clave. Desactívela primero.",
  "native.syncStateFailed":
    "No se pudo guardar el estado de la sincronización.",
  "native.syncInterrupted": "La sincronización se interrumpió.",
  "native.syncInvalidNote": "Nota sincronizada no válida.",
  // Speaker detection
  "studio.speakers.detect": "Detectar hablantes",
  "studio.speakers.oneRecording":
    "Los hablantes solo se detectan en un texto de una sola grabación.",
  "studio.speakers.count": "Hablantes",
  "studio.speakers.auto": "Automático",
  "studio.speakers.label": "Hablante {number}",
  "studio.speakers.consent":
    "¿Descargar el modelo de hablantes ({size})? Su audio se queda en este dispositivo.",
  "studio.speakers.download": "Descargar",
  "studio.speakers.notNow": "Ahora no",
  "studio.speakers.downloading":
    "Descargando el modelo de hablantes… {progress}\u00a0%",
  "studio.speakers.keepOrReplace":
    "Algunos segmentos ya tienen nombre. ¿Quiere conservarlos o reemplazarlos?",
  "studio.speakers.keep": "Conservar los nombres",
  "studio.speakers.replace": "Reemplazar los nombres",
  "studio.speakers.cancel": "Cancelar",
  "studio.speakers.detecting": "Detectando hablantes… {progress}\u00a0%",
  "studio.speakers.found.one": "Se encontró {count} hablante.",
  "studio.speakers.found.other": "Se encontraron {count} hablantes.",
  "studio.speakers.noSpeech": "No se encontró ninguna voz en esta grabación.",
  "studio.speakers.stale":
    "Se abrió otra transcripción, así que no se cambió ningún nombre.",
  "studio.speakers.legend": "Hablantes de esta transcripción",
  "studio.speakers.rename": "Cambiar el nombre de {name} en todas partes",
  "studio.speakers.segments.one": "{count} segmento",
  "studio.speakers.segments.other": "{count} segmentos",
  "studio.settings.speakerModelTitle": "Modelo de hablantes",
  "studio.settings.speakerModelMeta": "Detección de hablantes · CPU",
  "studio.settings.speakerModelReady":
    "El modelo de hablantes está en este equipo.",
  "studio.settings.speakerModelMissing":
    "Descárguelo una vez para detectar quién habla en una grabación. Su audio se queda en este dispositivo.",
  "studio.settings.speakerModelInstall": "Descargar el modelo de hablantes",
  "studio.settings.speakerModelReinstall": "Reinstalar el modelo de hablantes",
  "studio.settings.speakerModelDownloaded":
    "Modelo de hablantes descargado y suma de comprobación verificada.",
  "native.speakersCancelled": "La detección de hablantes se canceló.",
  "native.speakersBusy": "Ya se están detectando los hablantes.",
  "native.speakerCount": "Elija entre 2 y 8 hablantes.",
  "native.speakerModelMissing": "Descargue primero el modelo de hablantes.",
  "native.speakerModelDamaged":
    "El modelo de hablantes estaba dañado y se ha eliminado. Descárguelo de nuevo.",
  "native.speakersStillRecording":
    "Termine la grabación antes de detectar los hablantes.",
  "native.speakerModelUnreadable":
    "No se puede leer el modelo de hablantes: {reason}",
  "native.speakerModelLoad":
    "No se puede cargar el modelo de hablantes: {reason}",
  "native.speakerModelFailed": "El modelo de hablantes falló: {reason}",
  "studio.transcribe.new": "Nueva",
  "studio.transcribe.newHint":
    "Empieza una transcripción vacía. Con «Deshacer» recupera esta.",
  "studio.dictationSettings.title": "Alrededor del cursor",
  "studio.dictationSettings.learning": "Aprender de usted",
  "studio.dictationSettings.spaceAfter":
    "Añadir un espacio después de cada dictado",
  "studio.dictationSettings.spaceAfter.effect":
    "Para que el siguiente no quede pegado. No se añade después de un fragmento dicho solo, como una dirección de correo.",
  "toast.notSaved":
    "No se pudo guardar este cambio: el espacio para los ajustes está lleno. Borre algo de texto del estudio e inténtelo de nuevo.",
  "studio.common.cancel": "Cancelar",
  "studio.vocab.import": "Importar",
  "studio.vocab.export": "Exportar",
  "studio.vocab.select": "Seleccionar",
  "studio.vocab.selectAll.one": "Seleccionar {count} entrada",
  "studio.vocab.selectAll.other": "Seleccionar las {count}",
  "studio.vocab.deleteSelected.one": "Eliminar {count}",
  "studio.vocab.deleteSelected.other": "Eliminar {count}",
  "studio.vocab.star": "Poner {name} en primer lugar",
  "studio.vocab.star.effect":
    "El reconocimiento de voz recibe primero las palabras con estrella.",
  "studio.vocab.star.order":
    "Las palabras con estrella van al principio de la lista.",
  "studio.vocab.learned": "Aprendida de una corrección",
  "studio.vocab.onlyLearned": "Aprendidas: {count}",
  "studio.vocab.more": "Mostrar más (quedan {count})",
  "studio.vocab.deleted.one": "{count} entrada eliminada.",
  "studio.vocab.deleted.other": "{count} entradas eliminadas.",
  "studio.vocab.imported.one": "{count} entrada importada.",
  "studio.vocab.imported.other": "{count} entradas importadas.",
  "studio.vocab.file.tooLarge":
    "Este archivo ocupa más de 10 MB. Divídalo en otros más pequeños.",
  "studio.vocab.file.nothing":
    "No se encontraron entradas en {name}. Ponga una palabra por línea, o dos columnas: lo que se dice y lo que hay que escribir.",
  "studio.vocab.file.unreadable": "No se pudo leer {name}.",
  "studio.vocab.file.new.one": "{count} nueva",
  "studio.vocab.file.new.other": "{count} nuevas",
  "studio.vocab.file.changed.one": "{count} cambiada",
  "studio.vocab.file.changed.other": "{count} cambiadas",
  "studio.vocab.file.same.one": "{count} ya existente",
  "studio.vocab.file.same.other": "{count} ya existentes",
  "studio.vocab.file.skipped.one": "{count} línea no entendida",
  "studio.vocab.file.skipped.other": "{count} líneas no entendidas",
  "studio.vocab.file.left.one": "{count} sin añadir, la lista está llena",
  "studio.vocab.file.left.other": "{count} sin añadir, la lista está llena",
  "studio.vocab.file.take.one": "Añadir {count} entrada",
  "studio.vocab.file.take.other": "Añadir {count} entradas",
  "studio.vocab.file.state.new": "Nueva",
  "studio.vocab.file.state.changed": "Cambia la suya",
  "studio.vocab.file.state.same": "Ya existe",
  "studio.vocab.file.state.left": "Lista llena",
  "studio.vocab.file.tickAll.one": "Seleccionar {count}",
  "studio.vocab.file.tickAll.other": "Seleccionar las {count}",
  "studio.vocab.file.search": "Buscar en este archivo",
  "studio.vocab.file.empty": "No hay nada en estas columnas.",
  "studio.vocab.file.plain": "Convertir el formato web en texto sin formato",
  "studio.vocab.file.columnNamed": "Columna {number}: {text}",
  "studio.vocab.file.columnOf": "Columna {number}, empieza por «{text}»",
  "studio.vocab.file.noColumn": "No está en este archivo",
  "studio.vocab.file.heading": "La primera línea da nombre a las columnas",
  "studio.snippets.variables": "Se rellena solo:",
  "studio.snippets.preview": "Si se pega ahora, dice: {text}",
  "studio.snippets.unknown":
    "Se pega tal como está escrito, porque no corresponde a nada: {names}",
  "studio.snippets.variable.date": "Fecha",
  "studio.snippets.variable.dateLong": "Fecha larga",
  "studio.snippets.variable.dateIso": "2026-12-31",
  "studio.snippets.variable.time": "Hora",
  "studio.snippets.variable.weekday": "Día de la semana",
  "studio.snippets.variable.name": "Mi nombre completo",
  "studio.snippets.variable.firstName": "Mi nombre de pila",
  "studio.snippets.variable.email": "Mi correo electrónico",
  "studio.snippets.variable.clipboard": "Lo último que copié",
  "studio.snippets.variable.cursor": "El cursor va aquí",
  "studio.snippets.clipboardHint":
    "Lo que copió solo se lee cuando dice el fragmento, y nunca si lo puso ahí un gestor de contraseñas. Se pega, pero no se guarda: su biblioteca solo muestra dónde estaba.",
  "studio.snippets.cursorHint":
    "En la mayoría de las aplicaciones, el cursor va a su sitio. En un terminal se queda al final.",
  "studio.snippets.warnClipboard.one":
    "El fragmento «{name}» pega lo último que haya copiado. Léalo antes de añadirlo: podría poner algo privado en un mensaje.",
  "studio.snippets.warnClipboard.other":
    "{count} fragmentos pegan lo último que haya copiado. Léalos antes de añadirlos: podrían poner algo privado en un mensaje.",
  "studio.snippets.you": "Sobre usted",
  "studio.snippets.you.hint":
    "Para los fragmentos que incluyen su nombre o su correo. Se queda en este dispositivo.",
  "studio.snippets.you.name": "Su nombre",
  "studio.snippets.you.email": "Su correo electrónico",
  "studio.rules.title": "Estilo de escritura",
  "studio.rules.hint":
    "Cómo se escriben sus palabras. Se hace en su equipo, antes de cualquier corrección con IA.",
  "studio.rules.written": "Texto cuidado",
  "studio.rules.written.effect": "Mayúsculas, puntos y ningún «ehm».",
  "studio.rules.chat": "Chat",
  "studio.rules.chat.effect": "Sin punto después de una sola frase.",
  "studio.rules.small": "Minúsculas",
  "studio.rules.small.effect": "Informal: ni mayúsculas ni punto final.",
  "studio.rules.asSaid": "Tal como lo dije",
  "studio.rules.asSaid.effect": "Se conserva cada palabra, también «ehm».",
  "studio.rules.example":
    "Ehm, los los informes están listos. Coma, llámeme mañana a las diez.",
  "studio.rules.said": "Lo que usted dice",
  "studio.rules.result": "Lo que se escribe",
  "studio.rules.more": "Ajustar cada regla",
  "studio.rules.capitals": "Empezar las frases con mayúscula",
  "studio.rules.capitals.effect":
    "Los nombres de su diccionario conservan siempre la suya.",
  "studio.rules.fillers": "Omitir los «ehm» y las palabras repetidas",
  "studio.rules.fillers.effect":
    "«Los los informes» pasa a ser «los informes». «Muy muy» se queda.",
  "studio.rules.punctuation": "Escribir la puntuación dictada",
  "studio.rules.punctuation.effect":
    "Haga una pausa, diga «signo de interrogación» o «coma» y continúe. «Abre comillas … cierra comillas» funciona sin pausa.",
  "studio.rules.lists": "Escribir listas",
  "studio.rules.lists.effect":
    "Diga «número uno …, número dos …», o «nueva viñeta» antes de cada elemento.",
  "studio.rules.digits": "Escribir los números en cifras",
  "studio.rules.digits.effect":
    "A partir de 10, en inglés y en francés: «twenty-five percent» pasa a ser «25%».",
  "studio.rules.finalStop": "Punto al final",
  "studio.rules.finalStop.always": "Siempre",
  "studio.rules.finalStop.several": "Solo después de varias frases",
  "studio.rules.finalStop.never": "Nunca",
  "studio.rules.moreFillers": "Omitir también",
  "studio.rules.moreFillers.placeholder": "o sea, digamos",
  "studio.keys.space": "Espacio",
  "studio.keys.enter": "Intro",
  "studio.keys.backspace": "Retroceso",
  "studio.keys.delete": "Supr",
  "studio.keys.insert": "Insert",
  "studio.keys.home": "Inicio",
  "studio.keys.end": "Fin",
  "studio.keys.pageUp": "Re Pág",
  "studio.keys.pageDown": "Av Pág",
  "studio.keys.up": "Flecha arriba",
  "studio.keys.down": "Flecha abajo",
  "studio.keys.left": "Flecha izquierda",
  "studio.keys.right": "Flecha derecha",
  "studio.keys.leftCtrl": "Ctrl izquierdo",
  "studio.keys.rightCtrl": "Ctrl derecho",
  "studio.keys.leftAlt": "Alt izquierdo",
  "studio.keys.rightAlt": "Alt derecho (Alt Gr)",
  "studio.keys.capsLock": "Bloq Mayús",
  "studio.keys.middleMouse": "Botón central del ratón",
  "studio.keys.mouse": "Botón {button} del ratón",
  "studio.keys.numpad": "Teclado numérico {digit}",
  "studio.keys.ctrl": "Ctrl",
  "studio.shortcuts.holdOrTap":
    "Mantener pulsado para hablar, o pulsar para seguir escuchando",
  "studio.shortcuts.works": "Funciona",
  "studio.shortcuts.taken": "Ocupado por otra aplicación",
  "studio.shortcuts.impossible": "No es posible aquí",
  "studio.shortcuts.cancelWhen":
    "Solo se les quita a las demás aplicaciones mientras dicta.",
  "studio.shortcuts.navWhen": "Funciona mientras Sonolect está delante.",
  "studio.shortcuts.changeKeys": "Cambiar {keys} ({action})",
  "studio.shortcuts.remove": "Quitar",
  "studio.shortcuts.removeKeys": "Quitar {keys} ({action})",
  "studio.shortcuts.add": "Añadir otro",
  "studio.shortcuts.addTo": "Añadir otro atajo ({action})",
  "studio.shortcuts.pressHint":
    "Pulse una combinación o una tecla de función. Esc vuelve atrás.",
  "studio.shortcuts.pressHintAlone":
    "Pulse una combinación, una sola tecla como Ctrl derecho o un botón lateral del ratón. Esc vuelve atrás.",
  "studio.shortcuts.trying": "Comprobando {keys}…",
  "studio.shortcuts.keptTaken":
    "Otra aplicación ya usa {keys}. Su atajo no ha cambiado.",
  "studio.shortcuts.keptImpossible":
    "{keys} no se puede usar en este equipo. Su atajo no ha cambiado.",
  "studio.shortcuts.useInstead": "Usar {keys} en su lugar",
  "studio.shortcuts.use": "Usar {keys}",
  "studio.shortcuts.useFor": "Usar {keys} ({action})",
  "studio.shortcuts.pasteLast.what":
    "Otra vez, en la aplicación en primer plano. También después de reiniciar.",
  "studio.shortcuts.copyLast.what": "Para pegarlo usted mismo donde quiera.",
  "studio.shortcuts.retryFailed.what":
    "Transcribe el último que falló y lo pega en la aplicación que está delante.",
  "studio.shortcuts.undoCancel.what":
    "Durante unos segundos después de cancelarlo. Se pega como siempre.",
  "studio.shortcuts.assistant.what":
    "Diga una pregunta o una pequeña tarea. La respuesta aparece en una ventana pequeña.",
  "studio.shortcuts.refuseKey":
    "Esta tecla no puede ser un atajo aquí. Pruebe con otra.",
  "studio.shortcuts.refuseReserved":
    "Windows se reserva esta combinación. Pruebe con otra.",
  "studio.shortcuts.warnApps":
    "Otras aplicaciones también usan esta combinación. Dejan de recibirla mientras Sonolect está abierto.",
  "studio.shortcuts.warnMouse":
    "Mientras Sonolect está abierto, este botón deja de hacer lo habitual, como volver a la página anterior.",
  "studio.shortcuts.warnAlone":
    "También necesita esta tecla para otros atajos. Si pulsa otra tecla en menos de un segundo, no se dicta nada.",
  "studio.shortcuts.warnLanguage":
    "Es posible que Windows también cambie el idioma del teclado con estas teclas.",
  "studio.shortcuts.warnAltGr":
    "En muchos teclados, estas teclas escriben un carácter, como @ o €. Dejan de hacerlo mientras Sonolect está abierto.",
  "studio.shortcuts.tap":
    "Cuando solo da un toque a la tecla que se mantiene pulsada",
  "studio.shortcuts.tap.tap": "Seguir escuchando hasta la próxima pulsación",
  "studio.shortcuts.tap.doubleTap": "Seguir escuchando después de dos toques",
  "studio.shortcuts.tap.off": "No hacer nada más",
  "studio.shortcuts.holdTime": "Toque o pulsación mantenida",
  "studio.shortcuts.holdTime.from":
    "A partir de {seconds} s cuenta como mantener pulsado",
  "studio.shortcuts.holdTime.effect":
    "Alárguelo si un toque termina el dictado; acórtelo si sigue después de una palabra corta.",
  "studio.shortcuts.holdTime.try": "Pruébelo: pulse aquí o use sus teclas",
  "studio.shortcuts.holdTime.tap": "{seconds} s: un toque.",
  "studio.shortcuts.holdTime.hold":
    "{seconds} s: mantenido. Al soltar termina el dictado.",
  "studio.shortcuts.seeAll": "Ver todos los atajos",
  "studio.shortcuts.sheetTitle": "Atajos de teclado",
  "studio.shortcuts.sheetClose": "Cerrar",
  "studio.shortcuts.sheetEverywhere": "Dictado, en todas las aplicaciones",
  "studio.shortcuts.sheetPreview": "Dictado, solo en esta página",
  "studio.shortcuts.sheetSonolect": "En Sonolect",
  "studio.shortcuts.sheetTranscript": "En la transcripción",
  "studio.shortcuts.sheetLibrary": "En la biblioteca",
  "studio.shortcuts.listMove": "Grabación siguiente o anterior",
  "studio.shortcuts.listOpen": "Abrirla",
  "studio.shortcuts.listCopy": "Copiar su texto",
  "studio.shortcuts.listDelete": "Eliminarla",
  "studio.shortcuts.listUndo": "Deshacer la última eliminación",
  "studio.shortcuts.listSelect": "Seleccionarla",
  "studio.shortcuts.listSelectAll": "Seleccionar todo",
  "studio.palette.trash": "Abrir la papelera",
  "studio.palette.trash.words": "eliminado, restaurar, recuperar, basura",
  "studio.palette.tags.words": "tag, carpeta, organizar, categoría, renombrar",
  "studio.shortcuts.sheetShow": "Mostrar esta lista",
  "studio.shortcuts.undo": "Deshacer",
  "studio.shortcuts.redo": "Rehacer",
  "studio.shortcuts.sheetChange": "Cambiarlos en los ajustes",
  "toast.shortcutTaken":
    "Otra aplicación ya usa {keys}. Elija otro atajo en los ajustes.",
  "toast.shortcutFails":
    "{keys} no funciona en este equipo. Elija otro atajo en los ajustes.",
  "bubble.paste.elevated":
    "Copiado. Esta ventana se ejecuta como administrador: pulse {key} usted mismo.",
  "bubble.paste.noField":
    "Copiado. No había ningún campo de texto abierto: haga clic donde va el texto y pulse {key}.",
  "bubble.paste.notTaken":
    "Copiado. La aplicación no aceptó el texto: haga clic donde va y pulse {key}.",
  "bubble.paste.targetGone":
    "Copiado. La ventana en la que dictó está cerrada. Pulse {key} donde quiera el texto.",
  "bubble.paste.targetRefused":
    "Copiado. La ventana en la que dictó se quedó detrás. Vuelva a ella y pulse {key}.",
  "bubble.paste.switched":
    "Copiado. Otra ventana pasó delante. Pulse {key} donde quiera el texto.",
  "bubble.paste.replaced":
    "Mientras tanto se copió otra cosa. Su dictado está ahora en el portapapeles: pulse {key}.",
  "bubble.paste.notAllowed":
    "Copiado. macOS aún no deja que Sonolect pegue: vea «Pegado» en los ajustes. Hasta entonces, pulse {key}.",
  "bubble.paste.lineBreak":
    "No se pegó: aquí, un salto de línea solo podría ejecutar un comando.",
  "bubble.paste.enterMissed": "Pegado. Pulse Intro usted mismo.",
  "bubble.paste.enterHeldBack": "Pegado. En un terminal, Intro lo pulsa usted.",
  "bubble.paste.linesJoined":
    "Pegado en una sola línea, para que nada se ejecute solo.",
  "bubble.paste.enterFailed": "No se pudo pulsar Intro.",
  "studio.paste.title": "Adónde va su texto",
  "studio.paste.hint":
    "Sonolect pega el dictado en la aplicación en la que está escribiendo.",
  "studio.paste.auto": "Pegar automáticamente",
  "studio.paste.auto.effect":
    "Desactivado: su texto solo se copia y usted lo pega donde quiera.",
  "studio.paste.where": "En qué ventana",
  "studio.paste.where.start": "La ventana en la que empecé",
  "studio.paste.where.start.effect": "Puede mirar otra cosa mientras habla.",
  "studio.paste.where.current": "La ventana que esté delante al final",
  "studio.paste.where.current.effect":
    "Vaya adonde debe ir el texto antes de terminar.",
  "studio.paste.keep": "Dejar el dictado en el portapapeles",
  "studio.paste.keep.effect":
    "Desactivado: vuelve lo que había copiado antes. Un dictado nunca aparece en Win+V.",
  "studio.paste.keep.effect.text":
    "Desactivado: vuelve el texto que había copiado antes.",
  "studio.macAccess.title": "Permitir que Sonolect pegue",
  "studio.macAccess.hint":
    "Para pegar, Sonolect pulsa ⌘V por usted. macOS lo permite cuando activa Sonolect en Privacidad y seguridad, Accesibilidad. Hasta entonces, sus palabras solo se copian.",
  "studio.macAccess.open": "Abrir los ajustes del Mac",
  "studio.macAccess.done": "Sonolect ya puede pegar.",
  "studio.paste.rules.title": "Aplicaciones que necesitan otra cosa",
  "studio.paste.rules.hint":
    "Sonolect conoce la mayoría de los terminales y editores. Añada una aplicación si en ella falla el pegado, o para pulsar Intro después de cada dictado. En un terminal, Intro nunca es automático.",
  "studio.paste.rules.method": "Pegar con",
  "studio.paste.rules.enter": "Después pulsar",
  "studio.paste.rules.add": "Añadir la última aplicación que usé",
  "studio.paste.rules.added": "{app} está en la lista.",
  "studio.paste.rules.already": "{app} ya está en la lista.",
  "studio.paste.rules.removed":
    "En {app} se vuelve a pegar de la forma habitual.",
  "studio.paste.rules.noApp":
    "Todavía no hay otra aplicación. Abra la que quiera, vuelva e inténtelo de nuevo.",
  "studio.paste.rules.remove": "Quitar {app}",
  "studio.paste.method.auto": "Lo que convenga a la aplicación",
  "studio.paste.method.ctrlV": "Ctrl+V",
  "studio.paste.method.ctrlShiftV": "Ctrl+Mayús+V",
  "studio.paste.method.shiftInsert": "Mayús+Insert",
  "studio.paste.method.type": "Escribir letra por letra",
  "studio.paste.method.copy": "Nada: solo copiar",
  "studio.paste.enter.none": "Nada",
  "studio.paste.enter.enter": "Intro",
  "studio.paste.enter.ctrlEnter": "Ctrl+Intro",
  "native.selectionUnreadable": "No se pudo leer la selección.",
  "native.selectionWindowsOnly": "Leer la selección solo funciona en Windows.",
  "native.selectionNoApp": "No hay ninguna aplicación delante.",
  "native.selectionTerminal":
    "No se puede cambiar una selección en un terminal.",
  "native.selectionElevated":
    "Esta ventana tiene permisos de administrador, así que Sonolect no puede leer la selección.",
  "native.selectionSwitched": "Otra ventana pasó delante.",
  "native.clipboardBusy": "Otro programa mantiene ocupado el portapapeles.",
  "studio.files.title": "Archivos para transcribir",
  "studio.files.drop": "Suelte aquí archivos de audio o vídeo",
  "studio.files.dropNow": "Suelte para transcribir",
  "studio.files.hint":
    "MP3, M4A, WAV, FLAC, OGG, MP4, MOV, MKV y WebM, de hasta cuatro horas cada uno. Se quedan donde están.",
  "studio.files.pick": "Elegir archivos",
  "studio.files.kind": "Audio y vídeo",
  "studio.files.count": "{done} de {total} terminados",
  "studio.files.clear": "Quitar los terminados",
  "studio.files.waiting": "en espera",
  "studio.files.working": "Transcribiendo…",
  "studio.files.saved": "guardado en la biblioteca",
  "studio.files.cut":
    "solo las primeras cuatro horas, guardado en la biblioteca",
  "studio.files.open": "Abrir",
  "studio.files.openNamed": "Abrir el texto de {name}",
  "studio.files.progress": "Progreso de {name}",
  "studio.files.retry": "Volver a intentar con {name}",
  "studio.files.cancel": "Dejar de transcribir {name}",
  "studio.files.remove": "Quitar {name} de la lista",
  "toast.filesNotMedia":
    "Solo se pueden transcribir archivos de audio y vídeo.",
  "native.fileUnreadable": "No se puede leer este archivo.",
  "native.fileNoSound": "Este archivo no tiene sonido.",
  "native.fileGone": "Este archivo ya no está en la lista. Añádalo de nuevo.",
  "native.fileCancelled": "La transcripción se canceló.",
  "native.fileTwice": "Este archivo ya se está transcribiendo.",
  "bubble.phase.learned": "Palabra aprendida",
  "bubble.phase.newWord": "¿Palabra nueva?",
  "bubble.remember": "Recordar",
  "studio.dictationSettings.fitCursor":
    "Continuar el texto donde está el cursor",
  "studio.dictationSettings.fitCursor.effect":
    "En medio de una frase, el dictado empieza con minúscula y pone un espacio. El texto alrededor del cursor se lee en este dispositivo y nunca se guarda. No se hace en editores de código ni en terminales.",
  "studio.dictationSettings.learnWords": "Las palabras que corrige",
  "studio.dictationSettings.learnWords.learn": "Aprenderlas",
  "studio.dictationSettings.learnWords.ask": "Preguntarme antes",
  "studio.dictationSettings.learnWords.off": "No hacer nada",
  "studio.dictationSettings.learnWords.effect":
    "Cuando corrige un nombre en el medio minuto que sigue a un dictado, o en una transcripción que guarda en su biblioteca, puede añadirse a su diccionario. Solo se guarda la palabra, y siempre puede quitarla.",
  "studio.dictationSettings.learnWords.transcripts":
    "Cuando corrige un nombre en una transcripción y la guarda en su biblioteca, puede añadirse a su diccionario. Solo se guarda la palabra, y siempre puede quitarla.",
  "studio.commands.title": "Terminales y editores de código",
  "studio.commands.terminals": "Escribir comandos en los terminales",
  "studio.commands.terminals.effect":
    "Una sola frase no lleva mayúscula, ni punto, ni espacio al final: «git status». Varias frases quedan como están, para que un mensaje a Claude Code o Codex se lea bien.",
  "studio.commands.editors": "Hacer lo mismo en los editores de código",
  "studio.commands.editors.effect":
    "Para el terminal dentro de VS Code o Cursor. Los comentarios y los documentos también se escriben entonces así.",
  "studio.ownProgram.title": "Sus propios programas",
  "studio.ownProgram.hint":
    "Para quien escribe scripts: cada dictado pasa por un programa suyo antes de pegarse. Se ejecuta en este equipo con sus permisos, así que elija solo uno de confianza.",
  "studio.ownProgram.hint.windows":
    "Para quien escribe scripts: un programa suyo puede cambiar cada dictado antes de pegarse. Desde el menú de la burbuja, también puede cambiar un texto que haya seleccionado. Se ejecuta en este equipo con sus permisos, así que elija solo uno de confianza.",
  "studio.ownProgram.gone": "Este programa ya no está, así que no cambia nada.",
  "studio.ownProgram.changed":
    "Este archivo ya no es el que eligió, así que no se ejecuta.",
  "studio.ownProgram.accept": "Ejecutarlo tal como está",
  "studio.ownProgram.each": "Cada dictado pasa por él",
  "studio.ownProgram.kind": "Programas y scripts",
  "studio.ownProgram.choose": "Elegir un programa",
  "studio.ownProgram.another": "Añadir otro",
  "studio.ownProgram.remove": "Dejar de usarlo",
  "studio.ownProgram.try": "Probarlo con este texto",
  "studio.ownProgram.which": "Programa",
  "studio.ownProgram.sample": "Envíeme el informe ASAP.",
  "studio.ownProgram.run": "Probar",
  "studio.ownProgram.answer": "La respuesta:",
  "studio.ownProgram.how": "Cómo escribir uno",
  "studio.ownProgram.how.windows":
    "Un script de PowerShell (.ps1) o un programa (.exe). Recibe el texto como entrada, y lo que escribe ocupa su lugar. Este script sustituye una palabra:",
  "studio.ownProgram.how.others":
    "Un script o programa con permiso de ejecución. Recibe el texto como entrada, y lo que escribe se pega. Este script sustituye una palabra:",
  "studio.ownProgram.how.more":
    "SONOLECT_LANGUAGE contiene el idioma hablado y SONOLECT_APP, la aplicación en la que dicta. Tiene 5 segundos. Si tarda más, falla o no escribe nada, el texto se pega tal como estaba. Lo que inicie termina con él. El programa no se incluye en un archivo de configuración.",
  "bubble.ownProgram.notStarted":
    "Sin cambios: no se pudo iniciar su programa.",
  "bubble.ownProgram.failed": "Sin cambios: su programa indicó un error.",
  "bubble.ownProgram.slow": "Sin cambios: su programa tardó más de 5 segundos.",
  "bubble.ownProgram.unusable":
    "Sin cambios: su programa no escribió ningún texto.",
  "bubble.ownProgram.changed":
    "Sin cambios: su programa ya no es el archivo que eligió. Revíselo en los ajustes.",
  "bubble.ownProgram.nothing":
    "Seleccione primero un texto y luego elija de nuevo el programa.",
  "studio.words.ownProgram":
    "script, PowerShell, automatizar, comando, sustituir",
  "native.ownProgramKind":
    "Elija un programa (.exe) o un script de PowerShell (.ps1).",
  "native.ownProgramMost": "Quite primero uno de sus programas.",
  "studio.aiTools.title": "Herramientas de IA",
  "studio.aiTools.hint":
    "Una herramienta de IA de este equipo, como un asistente de programación, puede consultar su biblioteca de Sonolect. Ella misma inicia el lector de Sonolect: no se abre ningún puerto y solo puede leer.",
  "studio.aiTools.enabled":
    "Permitir que las herramientas de IA lean mi biblioteca",
  "studio.aiTools.enabled.effect":
    "Es posible que la herramienta envíe lo que lee a su propio servicio en línea, aunque Sonolect trabaje solo en este equipo.",
  "studio.aiTools.dictations": "También los dictados",
  "studio.aiTools.dictations.effect":
    "Lo que dictó en otras aplicaciones: mensajes, correos, documentos. Aquí entran también las grabaciones antiguas, las transcripciones importadas y las notas de voz del teléfono, porque no indican qué son.",
  "studio.aiTools.configure":
    "Ponga esto en la configuración de su herramienta de IA:",
  "studio.aiTools.copied": "Configuración copiada.",
  "studio.aiTools.used": "Últimas consultas",
  "studio.aiTools.neverUsed": "Ninguna herramienta ha pedido nada todavía.",
  "studio.aiTools.unnamed": "Herramienta sin nombre",
  "studio.assistant.title": "Asistente",
  "studio.assistant.hint":
    "Haga una pregunta o dé una pequeña tarea de viva voz y lea la respuesta en una ventana pequeña. Responde su modelo de texto. No se conserva nada, salvo lo que guarde.",
  "studio.assistant.noModel": "El asistente necesita un modelo de texto.",
  "studio.assistant.usual":
    "{model} suele tardar aproximadamente {time} en responder, según lo medido en este equipo.",
  "studio.assistant.shortcut": "Atajo para preguntar",
  "studio.assistant.reads": "Permitir que lea mi biblioteca",
  "studio.assistant.reads.effect":
    "Consulta sus notas, dictados y grabaciones cuando una pregunta puede tratar de ellos. Solo con un modelo de texto en este equipo.",
  "studio.assistant.adds": "Permitir que proponga notas y palabras",
  "studio.assistant.adds.effect":
    "Una nota nueva o una palabra para el diccionario. Usted ve cada una antes de que se añada y dice sí o no.",
  "studio.assistant.sees": "Permitir que vea la ventana en la que estoy",
  "studio.assistant.sees.effect":
    "Si pregunta de viva voz y no hay nada seleccionado, una imagen de esa ventana acompaña su pregunta. Solo con un modelo de texto en este equipo que pueda ver imágenes. Nunca se guarda y desaparece al cerrar el asistente.",
  "studio.assistant.type": "Escribir una pregunta",
  "assistant.title": "Asistente",
  "assistant.close": "Cerrar",
  "assistant.empty": "Haga una pregunta o dé una pequeña tarea.",
  "assistant.empty.kept":
    "Al cerrar esta ventana, desaparece lo que hay en ella.",
  "assistant.usual":
    "El modelo elegido suele tardar aproximadamente {time} en responder.",
  "assistant.usual.short": "Suele tardar {time}",
  "assistant.ask.label": "Su pregunta",
  "assistant.ask.first": "Pregunte algo",
  "assistant.ask.further": "Haga otra pregunta",
  "assistant.ask.send": "Preguntar",
  "assistant.speak": "Preguntar de viva voz",
  "assistant.speak.taken":
    "Sonolect está ocupado con otra grabación. Puede escribir su pregunta.",
  "assistant.hearing.starting": "Un momento…",
  "assistant.hearing.listening": "Escuchando. Haga su pregunta.",
  "assistant.hearing.transcribing": "Transcribiendo su pregunta…",
  "assistant.hearing.done": "Listo",
  "assistant.phase.waiting": "Espera a que termine su dictado",
  "assistant.phase.loading": "Carga el modelo de texto",
  "assistant.phase.reading": "Lee su pregunta",
  "assistant.phase.thinking": "Piensa",
  "assistant.phase.writing": "Escribe",
  "assistant.phase.searching": "Consulta su biblioteca",
  "assistant.phase.online": "Espera a {name}",
  "assistant.slow":
    "Este equipo necesita un rato. Un modelo de texto más pequeño responde antes.",
  "assistant.stop": "Detener",
  "assistant.stopped": "Ha detenido esta respuesta.",
  "assistant.again": "Intentar de nuevo",
  "assistant.edit": "Cambiar la pregunta",
  "assistant.askAgain": "Preguntar de nuevo",
  "assistant.settings": "Abrir los ajustes",
  "assistant.noModel.title": "Aún no hay un modelo de texto",
  "assistant.noModel.what":
    "El asistente responde con el modelo de texto que también corrige sus dictados. Elija uno, en este equipo o en línea.",
  "assistant.noModel.lead": "Elegir un modelo de texto",
  "assistant.onlyLocal.title": "«Solo local» está activado",
  "assistant.onlyLocal.what":
    "Su modelo de texto está en línea y, en este modo, ningún texto sale del equipo. Elija un modelo en este equipo o cambie de modo.",
  "assistant.fault.tooLong":
    "Esta pregunta es demasiado larga. Acórtela, o seleccione el texto largo en su aplicación y pregunte sobre él.",
  "assistant.fault.tooLong.short":
    "Esta pregunta es demasiado larga. Acórtela.",
  "assistant.fault.empty":
    "El modelo no dio ninguna respuesta. Inténtelo de nuevo o elija otro modelo de texto.",
  "assistant.cut": "La respuesta era demasiado larga, así que falta el final.",
  "assistant.partly": "Una parte de su pregunta no se entendió.",
  "assistant.withoutTools":
    "Este modelo de texto no puede consultar su biblioteca por sí mismo ni proponer notas y palabras.",
  "assistant.selection": "Texto seleccionado",
  "assistant.selection.in": "Seleccionado en {app}",
  "assistant.selection.cut":
    "Solo se leyó el principio: es demasiado largo para el asistente.",
  "assistant.selection.notRead":
    "Si hay un texto seleccionado allí, el asistente no lo ha visto.",
  "assistant.insert": "Insertar",
  "assistant.replace": "Reemplazar la selección",
  "assistant.insert.blocked":
    "Esta respuesta solo abarca una parte del texto, así que no puede reemplazar la selección. Puede copiarla.",
  "assistant.insert.changed":
    "Copiado, no pegado: ahora hay otra cosa seleccionada allí. Pulse {key} donde quiera el texto.",
  "assistant.insert.selected":
    "Copiado, no pegado: allí hay un texto seleccionado, y se reemplazaría. Pulse {key} donde quiera el texto.",
  "assistant.insert.unchecked":
    "Copiado, no pegado: Sonolect no pudo ver qué hay seleccionado allí. Pulse {key} donde quiera el texto.",
  "assistant.insert.failed": "No se pudo pegar ni copiar. Guárdelo como nota.",
  "assistant.copied": "Copiado",
  "assistant.save": "Guardar como nota",
  "assistant.saved": "Guardado",
  "assistant.from.here": "Respondido en este equipo.",
  "assistant.from.server": "Respondido por el servidor {name}.",
  "assistant.from.online": "Respondido en línea por {name}.",
  "assistant.from.read": "Leído para ello: {names}.",
  "assistant.from.unread": "No se ha leído su biblioteca para ello.",
  "assistant.look": "Buscar en mi biblioteca",
  "assistant.add.note": "¿Añadir esta nota?",
  "assistant.add.word": "¿Añadir esta palabra al diccionario?",
  "assistant.add.heardAs": "en lugar de «{words}»",
  "assistant.add.instead":
    "«{heard}» se escribe ahora «{entry}». Si añade esto, se escribirá «{word}».",
  "assistant.add.warning":
    "El asistente ha leído textos que quizá escribieron otras personas. Añada esto solo si lo quería.",
  "assistant.add.failed": "No se pudo añadir.",
  "assistant.add.yes": "Sí, añadir",
  "assistant.add.no": "No",
  "assistant.add.declined": "No añadido.",
  "assistant.added.note": "Nota añadida.",
  "assistant.added.word": "Añadida al diccionario.",
  "assistant.undo": "Deshacer",
  "assistant.undo.done": "Se ha deshecho.",
  "assistant.undo.kept":
    "Se cambió o se eliminó después, así que no se ha deshecho nada.",
  "assistant.undo.failed": "No se ha podido deshacer.",
  "assistant.picture.take": "Mostrar una ventana",
  "assistant.picture.take.hint":
    "Mostrar la ventana que hay detrás de esta. Usted ve la imagen antes de enviarla.",
  "assistant.picture.app": "Imagen de {app}",
  "assistant.picture.window": "Imagen de una ventana",
  "assistant.picture.screen": "Imagen de toda la pantalla",
  "assistant.picture.stays": "Acompaña su pregunta y se queda en este equipo.",
  "assistant.picture.goesTo": "Se envía a {name} con su pregunta.",
  "assistant.picture.blind":
    "Este modelo de texto no puede ver imágenes. Elija uno que pueda, como Qwen3.5 o Gemma.",
  "assistant.picture.toScreen": "Mostrar toda la pantalla",
  "assistant.picture.toWindow": "Mostrar solo la ventana",
  "assistant.picture.remove": "Quitar la imagen",
  "assistant.picture.ready": "La imagen está lista. Haga su pregunta.",
  "assistant.ask.picture": "Pregunte algo sobre la imagen",
  "assistant.unseen.elsewhere":
    "El asistente no ha visto su pantalla: este modelo de texto se ejecuta en otro equipo.",
  "assistant.unseen.blind":
    "El asistente no ha visto su pantalla: este modelo de texto no puede ver imágenes.",
  "assistant.unseen.tooLong":
    "El asistente no ha visto su pantalla: junto a una pregunta tan larga no cabe una imagen.",
  "assistant.unseen.failed":
    "El asistente no ha visto su pantalla: no se pudo obtener una imagen de ella.",
  "assistant.ready": "La respuesta está lista.",
  "assistant.ready.asks": "El asistente quiere añadir algo.",
  "studio.tray.listening": "Sonolect: escuchando",
  "studio.tray.recording": "Sonolect: grabando",
  "studio.tray.working": "Sonolect: transcribiendo",
  "studio.tray.problem": "Sonolect: {detail}",
  "studio.tray.stopped":
    "Sonolect: ha dejado de responder. Haga clic para intentarlo de nuevo.",
  "studio.tray.shortcutTaken": "Sonolect: otra aplicación usa {keys}",
  "studio.tray.changeShortcut": "Cambiar {keys} (en uso por otra aplicación)",
  "studio.tray.start": "Empezar a dictar",
  "studio.tray.stop": "Detener el dictado",
  "studio.tray.stopRecording": "Detener la grabación",
  "studio.tray.cancel": "Cancelar el dictado",
  "studio.tray.undoCancel": "Recuperar el dictado cancelado",
  "studio.tray.retryFailed": "Reintentar el dictado que falló",
  "studio.tray.notes": "Abrir la ventana de notas",
  "studio.tray.ask": "Preguntar al asistente",
  "studio.tray.pasteLast": "Pegar el último dictado",
  "studio.tray.copyLast": "Copiar el último dictado",
  "studio.tray.ownProgram": "Ejecutar {name} en la selección",
  "studio.tray.ownPrograms": "Ejecutar en la selección",
  "studio.tray.copied": "El último dictado se copió, no se pegó.",
  "studio.tray.notCopied": "No se pudo copiar el último dictado.",
  "studio.tray.microphone": "Micrófono",
  "studio.tray.language": "Idioma hablado",
  "studio.tray.cleanup": "Corrección",
  "studio.tray.quiet": "Voz baja",
  "studio.tray.spokenStart": "Empezar cuando digo «{words}»",
  "studio.tray.waits": "Sonolect: a la espera de «{words}»",
  "studio.tray.more": "Más",
  "studio.tray.freeModel": "Quitar el modelo de voz de la memoria",
  "studio.tray.hideBubble": "Ocultar la burbuja durante una hora",
  "studio.tray.open": "Abrir Sonolect",
  "studio.tray.settings": "Ajustes",
  "studio.tray.update": "Reiniciar y actualizar a {version}",
  "studio.tray.quit": "Salir de Sonolect",
  "studio.sounds.title": "Sonidos y música",
  "studio.sounds.on": "Reproducir sonidos al dictar",
  "studio.sounds.on.effect":
    "Cuando el micrófono escucha, cuando un toque lo deja escuchando, cuando se detiene, cuando usted cancela, cuando el texto está en su sitio y cuando algo salió mal. Las grabaciones hechas en Sonolect no suenan.",
  "studio.sounds.volume": "Volumen",
  "studio.sounds.try": "Escuchar",
  "studio.sounds.media": "La música y otras aplicaciones mientras dicta",
  "studio.sounds.media.off": "No hacer nada",
  "studio.sounds.media.off.effect": "Todo sigue sonando.",
  "studio.sounds.media.pause": "Pausar lo que suena",
  "studio.sounds.media.pause.effect":
    "La música y los vídeos continúan después. Funciona con los reproductores que Windows conoce.",
  "studio.sounds.media.mute": "Silenciar las demás aplicaciones",
  "studio.sounds.media.mute.effect":
    "Siguen funcionando sin sonido. Las llamadas no se tocan.",
  "studio.look.title": "Apariencia",
  "studio.look.hint":
    "Para esta ventana. La burbuja que aparece sobre las demás aplicaciones conserva su cristal oscuro.",
  "studio.look.theme": "Tema",
  "studio.look.dark": "Oscuro",
  "studio.look.light": "Claro",
  "studio.look.system": "Como el sistema",
  "studio.look.size": "Tamaño del texto",
  "studio.look.size.100": "Normal",
  "studio.look.size.110": "Grande",
  "studio.look.size.125": "Muy grande",
  "studio.look.size.150": "Máximo",
  "studio.bubble.place": "Dónde se coloca la burbuja",
  "studio.bubble.place.bottom": "En la parte inferior de la pantalla",
  "studio.bubble.place.top": "En la parte superior de la pantalla",
  "studio.bubble.place.left": "En el lado izquierdo",
  "studio.bubble.place.right": "En el lado derecho",
  "studio.bubble.place.own": "Donde la arrastró",
  "studio.bubble.place.hint":
    "También puede arrastrar la burbuja. Va al borde más cercano y conserva su sitio en esa pantalla.",
  "studio.bubble.screen": "En qué pantalla",
  "studio.bubble.screen.window": "La de la ventana activa",
  "studio.bubble.screen.mouse": "La del puntero del ratón",
  "studio.bubble.hidden": "La burbuja está oculta hasta las {time}.",
  "studio.bubble.showAgain": "Mostrarla de nuevo",
  "native.bubblePlaceNotSaved":
    "No se puede guardar la posición de la burbuja: {reason}",
  "studio.updates.title": "Actualizaciones",
  "studio.updates.this": "Este es Sonolect {version}.",
  "studio.updates.answered": "Última búsqueda: {when}.",
  "studio.updates.daily": "Buscar actualizaciones todos los días",
  "studio.updates.daily.effect":
    "Una vez al día, Sonolect pregunta a GitHub por la versión más reciente y la descarga. Se instala cuando usted sale de Sonolect, nunca mientras trabaja. No se envía nada sobre usted ni sobre sus grabaciones.",
  "studio.updates.look": "Buscar actualizaciones ahora",
  "studio.updates.looking": "Buscando una versión más reciente…",
  "studio.updates.fetching": "Descargando la nueva versión…",
  "studio.updates.newest": "Tiene la versión más reciente.",
  "studio.updates.unknown":
    "GitHub no indica ninguna versión más reciente en este momento. Inténtelo de nuevo más tarde.",
  "studio.updates.ready": "Sonolect {version} está listo",
  "studio.updates.ready.hint":
    "Se instala cuando salga de Sonolect, o ahora con un breve reinicio.",
  "studio.updates.ready.busy":
    "Sonolect puede reiniciarse cuando termine lo que está haciendo: una grabación, una transcripción, un resumen o un audiolibro.",
  "studio.updates.notes": "Novedades",
  "studio.updates.restart": "Reiniciar y actualizar",
  "studio.updates.waits": "Actualizar a {version}",
  "studio.updates.now": "Actualizar ahora",
  "studio.updates.now.hint":
    "Sonolect se cierra, se actualiza y se abre de nuevo solo.",
  "studio.updates.later": "Más tarde",
  "studio.updates.restarting":
    "Actualizando. Sonolect se cierra y se abre de nuevo solo.",
  "studio.updates.failed": "Sonolect {version} no se instaló",
  "studio.updates.failed.hint":
    "El último intento no funcionó y no se perdió nada. Inténtelo de nuevo o descargue esta versión de github.com/samhanoun/sonolect/releases.",
  "studio.updates.failed.again": "Intentarlo de nuevo",
  "studio.updates.ask":
    "¿Puede Sonolect buscar actualizaciones todos los días?",
  "studio.updates.ask.yes": "Sí, todos los días",
  "studio.updates.ask.no": "No, las busco yo",
  "studio.report.title": "Informe de problemas",
  "studio.report.hint":
    "Cuando algo falla, este informe ayuda a saber por qué. Dice cuándo se inició Sonolect, qué modelos cargó, cuánto duraron los dictados y qué errores aparecieron.",
  "studio.report.private":
    "Nunca contiene lo que usted dicta, nombres de archivos, títulos de ventanas ni claves de API. No se envía nada: léalo primero y déselo después a quien le ayude.",
  "studio.report.show": "Mostrar el informe",
  "studio.report.hide": "Ocultar el informe",
  "studio.report.label": "Informe",
  "studio.report.copy": "Copiar",
  "studio.report.copied": "El informe se ha copiado.",
  "studio.report.notCopied": "No se pudo copiar el informe.",
  "studio.report.save": "Guardar como archivo",
  "studio.report.delete": "Eliminar el registro",
  "studio.report.deleted": "El registro se ha eliminado.",
  "studio.report.folder": "Abrir la carpeta del registro",
  "studio.happened.title": "Lo último que pasó",
  "studio.happened.dictation": "Su último dictado, {time}",
  "studio.happened.none": "No se ha dictado nada desde que se inició Sonolect.",
  "studio.happened.seconds": "{seconds} s",
  "studio.happened.waited": "Su espera, desde la última palabra hasta el final",
  "studio.happened.step.microphone": "Se abrió el micrófono",
  "studio.happened.step.speaking": "Usted habló",
  "studio.happened.step.lastWord": "Sonolect esperó su última palabra",
  "studio.happened.step.speechModel": "El modelo de voz escribió el resto",
  "studio.happened.step.rules": "Se aplicaron sus reglas y su diccionario",
  "studio.happened.step.textModel": "El modelo de texto lo revisó",
  "studio.happened.step.program": "Su propio programa lo procesó",
  "studio.happened.step.paste": "El texto se puso en su sitio",
  "studio.happened.notices": "Lo último que dijo la burbuja",
  "studio.happened.notices.none": "Nada que deba saber.",
  "studio.happened.kept":
    "Sonolect lo olvida al cerrarse. El informe contiene los tiempos y el tipo de cada aviso.",
  "studio.privacy.problemLog": "Informe de problemas: {reason}",
  "native.noLog": "No hay ningún registro en este equipo.",
  "native.logFolder": "No se pudo abrir la carpeta del registro.",
  "native.logNotDeleted": "No se pudo eliminar el registro: {reason}",
  "studio.startup.title": "Sonolect en Windows",
  "studio.startup.withWindows": "Iniciar con Windows",
  "studio.startup.withWindows.effect":
    "Sonolect espera entonces en el área de notificación, sin su ventana.",
  "studio.startup.hideBubble": "Ocultar la burbuja al compartir la pantalla",
  "studio.startup.hideBubble.effect":
    "Usted la sigue viendo, y también la ventana pequeña de notas. Las reuniones, grabaciones y capturas de pantalla, no. En un Windows 10 antiguo aparece un recuadro negro en su lugar.",
  "studio.startup.words":
    "Controlar el dictado desde un script u otra herramienta",
  "studio.startup.words.all": "Las palabras, con ejemplos",
  "studio.startup.words.hint":
    "Inicie Sonolect otra vez con una de estas palabras. El Sonolect que ya está abierto hace el resto.",
  "studio.startup.word.toggle": "empieza o detiene un dictado",
  "studio.startup.word.start": "empieza un dictado",
  "studio.startup.word.stop": "lo detiene y escribe el texto",
  "studio.startup.word.cancel": "lo descarta",
  "studio.startup.word.pasteLast": "vuelve a pegar el último dictado",
  "studio.startup.word.copyLast": "copia el último dictado",
  "studio.startup.word.transform":
    "reescribe el texto seleccionado; también vale el nombre de una transformación suya",
  "studio.startup.word.language":
    "el idioma de los próximos dictados; con «next», el siguiente de los suyos",
  "studio.startup.word.microphone":
    "el micrófono, por su nombre o una parte de él",
  "studio.startup.word.notes": "abre la ventana de notas",
  "studio.startup.word.show": "muestra esta ventana",
  "studio.startup.word.listModels": "muestra los modelos de voz de este equipo",
  "studio.startup.word.listMicrophones": "muestra los micrófonos",
  "studio.startup.codes":
    "El código de salida es 0 cuando está hecho, 1 cuando no ha funcionado, 2 con una palabra o un nombre desconocidos, 3 cuando Sonolect no está abierto o no responde, 4 cuando no hay dictado o nada que mostrar.",
  "studio.startup.example.powerShell":
    "Solo con | Out-Null espera PowerShell y conoce el código.",
  "studio.startup.example.autoHotkey":
    "Ctrl+Alt+D empieza o detiene un dictado, Ctrl+Alt+F pasa al francés.",
  "studio.startup.example.streamDeck":
    "Elija la acción Sistema, Abrir y pegue esta línea en App / Archivo.",
  "studio.startup.example.copy": "Copiar el ejemplo para {name}",
  "studio.startup.example.copied": "Se ha copiado el ejemplo para {name}.",
  "native.startupNotChanged":
    "Windows no permitió que Sonolect cambiara lo que se inicia con él.",
  "native.startupOnlyWindows":
    "Por ahora, iniciar con el equipo solo funciona en Windows.",
  "native.bubbleSharingNotChanged":
    "Windows no permitió que Sonolect cambiara quién ve la burbuja.",
  "bubble.cleanup.changed": "Sin corregir: el modelo cambió el sentido.",
  "bubble.cleanup.failed": "Sin corregir: el modelo de texto no respondió.",
  "bubble.cleanup.loading":
    "Todavía sin corregir: el modelo de texto aún se está cargando.",
  "bubble.cleanup.notTranslated": "Sin traducir: esto es lo que dijo.",
  "bubble.cleanup.slow": "Sin corregir: el modelo tardó demasiado.",
  "studio.cleanup.title": "Corrección de los dictados",
  "studio.cleanup.hint":
    "Un modelo de texto quita los titubeos y las repeticiones y arregla la puntuación antes de pegar el texto. Nunca responde a lo que usted dice.",
  "studio.cleanup.said": "Usted dice:",
  "studio.cleanup.example":
    "bueno ehm creo que que deberíamos vernos el lunes, no, el martes, y llevar los los planos",
  "studio.cleanup.off": "Desactivada",
  "studio.cleanup.off.effect": "Solo las reglas de escritura fijas.",
  "studio.cleanup.off.example":
    "Bueno creo que deberíamos vernos el lunes, no, el martes, y llevar los planos.",
  "studio.cleanup.light": "Ligera",
  "studio.cleanup.light.effect": "Sus palabras, sin los tropiezos.",
  "studio.cleanup.light.example":
    "Creo que deberíamos vernos el martes, y llevar los planos.",
  "studio.cleanup.medium": "Media",
  "studio.cleanup.medium.effect": "También se arreglan las frases torpes.",
  "studio.cleanup.medium.example":
    "Creo que deberíamos vernos el martes y llevar los planos.",
  "studio.cleanup.strong": "Fuerte",
  "studio.cleanup.strong.effect": "Reescrito, breve y claro.",
  "studio.cleanup.strong.example":
    "Deberíamos vernos el martes con los planos.",
  "studio.cleanup.needsModel":
    "Para esto hace falta un modelo de texto, y aún no hay ninguno elegido. Hasta entonces, sus dictados solo siguen las reglas de escritura.",
  "studio.cleanup.try": "Probar",
  "studio.cleanup.try.said": "Lo que usted dice",
  "studio.cleanup.try.result": "Lo que se pega",
  "studio.cleanup.try.took": "Hecho por el modelo en {time}.",
  "studio.cleanup.why.skipped":
    "Nada que corregir: a este texto le bastan las reglas de escritura.",
  "studio.cleanup.why.loading":
    "El modelo aún se está cargando. Este texto solo sigue las reglas de escritura.",
  "studio.cleanup.why.slow":
    "El modelo tardó demasiado. Este texto solo sigue las reglas de escritura.",
  "studio.cleanup.why.cancelled":
    "Cancelado. Este texto solo sigue las reglas de escritura.",
  "studio.cleanup.why.failed":
    "El modelo no respondió. Este texto solo sigue las reglas de escritura.",
  "studio.cleanup.why.changed":
    "El modelo cambió lo que usted dijo, así que su texto no se usó. Este texto solo sigue las reglas de escritura.",
  "studio.cleanup.limits": "Tiempo e idiomas",
  "studio.cleanup.translation": "Traducción",
  "studio.cleanup.seconds": "Espera máxima para un dictado corto",
  "studio.cleanup.seconds.hint":
    "Cuando se acaba el tiempo, el texto se pega sin corregir. Los dictados largos tienen un poco más de tiempo y los muy cortos no esperan.",
  "studio.cleanup.translate": "Traducir mis dictados al",
  "studio.cleanup.translate.no": "No traducir",
  "studio.cleanup.translate.needsModel":
    "Sin un modelo de texto no se traduce nada.",
  "studio.cleanup.translateWith": "Quién traduce",
  "studio.cleanup.translateWith.text": "El modelo de texto",
  "studio.cleanup.translateWith.speech": "El modelo de voz",
  "studio.cleanup.translateWith.speech.effect":
    "Escribe en inglés lo que usted dice, sin modelo de texto. Se equivoca más que uno. «Transcribir de nuevo», en la biblioteca, le devuelve sus propias palabras.",
  "studio.cleanup.translateWith.speech.notKept":
    "Escribe en inglés lo que usted dice, sin modelo de texto. Se equivoca más que uno. Sus propias palabras no se conservan, porque el audio de un dictado tampoco.",
  "studio.cleanup.translateWith.unable":
    "El modelo de voz en uso no puede traducir. Estos sí: {models}.",
  "studio.cleanup.translateWith.untilThen":
    "Hasta entonces traduce el modelo de texto.",
  "studio.cleanup.translateWith.nobody": "Hasta entonces no se traduce nada.",
  "studio.cleanup.translateWith.service.text":
    "El servicio de voz en uso no traduce. De eso se encarga el modelo de texto.",
  "studio.cleanup.translateWith.service.nobody":
    "El servicio de voz en uso no traduce. Hace falta un modelo de texto o un modelo de voz en este equipo.",
  "studio.cleanup.languages.all": "Idiomas: todos",
  "studio.cleanup.languages.some": "Idiomas: {languages}",
  "studio.cleanup.languages.hint":
    "Corregir solo estos idiomas. Si no marca ninguno, todos.",
  "studio.textModel.title": "Modelo de texto",
  "studio.textModel.hint":
    "Hace la corrección, las transformaciones y los resúmenes. Con Ollama, su texto se queda en este equipo, salvo que el modelo lleve la indicación «funciona en línea».",
  "studio.textModel.source": "Dónde funciona",
  "studio.textModel.source.ollama": "Este equipo, con Ollama",
  "studio.textModel.source.server":
    "Otro servidor local (LM Studio, llama.cpp)",
  "studio.textModel.source.openrouter": "En línea, con OpenRouter",
  "studio.textModel.source.opencode": "En línea, con OpenCode Zen",
  "studio.textModel.model": "Modelo",
  "studio.textModel.choose": "Elegir un modelo",
  "studio.textModel.runsOnline": "funciona en línea",
  "studio.textModel.none": "Elija primero un modelo de texto en los ajustes.",
  "studio.textModel.looking": "Buscando el modelo de texto…",
  "studio.textModel.loading":
    "Cargando el modelo. La primera vez puede tardar uno o dos minutos.",
  "studio.textModel.running":
    "Funciona en {address}. El modelo se carga cuando hace falta.",
  "studio.textModel.ready": "Listo: el modelo está en la memoria.",
  "studio.textModel.partlyOnCard":
    "El modelo está en la memoria, pero solo cabe un {percent}\u00a0% en la tarjeta gráfica. Uno más pequeño es más rápido.",
  "studio.textModel.stopped": "Ollama está instalado, pero no está en marcha.",
  "studio.textModel.notInstalled":
    "Ollama no está en este equipo. Es gratuito: instálelo desde ollama.com y busque de nuevo.",
  "studio.textModel.noServer": "Ningún servidor responde en esta dirección.",
  "studio.textModel.noAddress": "Escriba la dirección del servidor.",
  "studio.textModel.noModels":
    "Todavía no hay ningún modelo de texto. Añada uno abajo.",
  "studio.textModel.gone": "El modelo que eligió ya no está. Elija otro.",
  "studio.textModel.start": "Iniciar Ollama",
  "studio.textModel.look": "Buscar de nuevo",
  "studio.textModel.unload": "Liberar la memoria",
  "studio.textModel.keep":
    "Mantener el modelo en la memoria después de usarlo durante",
  "studio.textModel.address": "Dirección",
  "studio.textModel.address.hint":
    "LM Studio suele estar en http://127.0.0.1:1234, y llama.cpp en http://127.0.0.1:8080. Con «Solo local», solo se permite este equipo.",
  "studio.textModel.connect": "Conectar",
  "studio.textModel.online.sends":
    "El texto de sus dictados se envía a este servicio.",
  "studio.textModel.online.blocked":
    "«Solo local» está activado, así que no se envía nada y este modelo no se usa.",
  "studio.textModel.unencrypted":
    "La conexión con este servidor no está cifrada: otras personas en su red podrían leer el texto.",
  "studio.textModel.loadList": "Cargar la lista",
  "studio.textModel.noKey":
    "Guarde primero una clave de {provider} en la página «Modelos y voces», en «Servicios en línea».",
  "studio.textModel.more": "Añadir un modelo pequeño",
  "studio.textModel.more.hint":
    "Son gratuitos, también en el trabajo, y hablan muchos idiomas. Los más pequeños responden antes y ocupan menos memoria.",
  "studio.textModel.download": "Descargar",
  "studio.textModel.download.name": "Descargar {model}",
  "studio.textModel.downloading": "Descargando {model}",
  "studio.styles.title": "Estilos por aplicación",
  "studio.styles.hint":
    "Un chat no se escribe como un correo. Elija dónde se corrigen los dictados y con qué tono.",
  "studio.styles.chat": "Chats",
  "studio.styles.chat.examples": "Slack, WhatsApp, Discord, Teams",
  "studio.styles.email": "Correo electrónico",
  "studio.styles.email.examples": "Outlook, Gmail, Thunderbird",
  "studio.styles.documents": "Documentos",
  "studio.styles.documents.examples": "Word, Notion, Obsidian, Google Docs",
  "studio.styles.code": "Código y terminales",
  "studio.styles.code.examples": "VS Code, Cursor, Windows Terminal",
  "studio.styles.rest": "Todo lo demás",
  "studio.styles.rest.examples": "Aplicaciones que no se conocen",
  "studio.styles.tone": "Tono",
  "studio.styles.tone.asSpoken": "Tal cual",
  "studio.styles.tone.casual": "Informal",
  "studio.styles.tone.neutral": "Neutro",
  "studio.styles.tone.formal": "Formal",
  "studio.styles.note": "Pedir también",
  "studio.styles.note.placeholder": "Tratar de usted",
  "studio.styles.apps": "Otras aplicaciones y sitios web",
  "studio.styles.apps.hint":
    "Ponga una aplicación en uno de los grupos de arriba.",
  "studio.styles.apps.kind": "Grupo de {app}",
  "studio.styles.apps.match": "Programa, o palabras del título de su ventana",
  "studio.styles.apps.placeholder": "app.exe o Intranet",
  "studio.styles.apps.add": "Añadir",
  "studio.styles.apps.last": "Añadir la aplicación que acabo de usar",
  "studio.styles.apps.none": "Todavía no se ha usado otra aplicación.",
  "studio.styles.apps.added": "{app} se ha añadido. Elija su grupo.",
  "studio.styles.apps.already": "{app} ya está en la lista.",
  "studio.styles.apps.remove": "Quitar {app}",
  "studio.styles.apps.removed": "{app} se ha quitado.",
  "studio.transforms.hint":
    "Reescriba un texto: más claro, más corto, con otro tono o en otro idioma.",
  "studio.transforms.try": "Reescribir un texto",
  "studio.transforms.which": "Qué hacer con el texto",
  "studio.transforms.language": "Traducir al",
  "studio.transforms.text": "Su texto",
  "studio.transforms.text.placeholder": "Escriba o pegue un texto",
  "studio.transforms.result": "Texto nuevo",
  "studio.transforms.run": "Reescribir",
  "studio.transforms.again": "Continuar con este texto",
  "studio.transforms.copied": "El texto nuevo se ha copiado.",
  "studio.transforms.part": "Parte {part} de {all}…",
  "studio.transforms.shortcuts": "Atajos",
  "studio.transforms.shortcuts.hint":
    "Seleccione un texto en cualquier aplicación y pulse el atajo: el texto nuevo ocupa su lugar. Una respuesta, en cambio, solo se copia.",
  "studio.transforms.polish": "Mejorar",
  "studio.transforms.polish.effect": "Claro y correcto, con su tono.",
  "studio.transforms.shorter": "Más corto",
  "studio.transforms.shorter.effect": "Cerca de la mitad de largo.",
  "studio.transforms.longer": "Más largo",
  "studio.transforms.longer.effect":
    "Las notas se convierten en frases completas.",
  "studio.transforms.formal": "Formal",
  "studio.transforms.formal.effect": "Educado, para el trabajo.",
  "studio.transforms.friendly": "Amable",
  "studio.transforms.friendly.effect": "Cercano y relajado.",
  "studio.transforms.spelling": "Solo ortografía",
  "studio.transforms.spelling.effect":
    "Corrige los errores y conserva sus palabras.",
  "studio.transforms.list": "Lista con viñetas",
  "studio.transforms.list.effect": "Un punto breve por línea.",
  "studio.transforms.translate": "Traducir",
  "studio.transforms.translate.effect": "Al idioma que elija.",
  "studio.transforms.reply": "Responder",
  "studio.transforms.reply.effect": "Prepara una respuesta a un mensaje.",
  "studio.transforms.own": "Sus propias transformaciones",
  "studio.transforms.own.hint":
    "Diga con sus palabras qué hay que hacer con un texto.",
  "studio.transforms.own.add": "Nueva transformación",
  "studio.transforms.own.name": "Nombre",
  "studio.transforms.own.prompt": "Qué hacer con el texto",
  "studio.transforms.own.prompt.placeholder":
    "Convertirlo en un mensaje para un cliente que no sabe nada de informática.",
  "studio.transforms.own.save": "Guardar",
  "studio.transforms.own.saved": "{name} se ha guardado.",
  "studio.transforms.own.edit": "Editar {name}",
  "studio.transforms.own.delete": "Eliminar {name}",
  "studio.transforms.own.deleted": "{name} se ha eliminado.",
  "studio.transforms.fault.empty": "No hay ningún texto que reescribir.",
  "studio.transforms.fault.terminal":
    "Los textos de un terminal no se reescriben: lo que se pega ahí podría ejecutarse.",
  "studio.transforms.fault.tooLong":
    "Este texto es demasiado largo. Pruebe con una parte.",
  "studio.transforms.fault.unknown": "Esta transformación ya no existe.",
  "studio.transforms.fault.noAnswer":
    "El modelo no dio ningún texto. Inténtelo de nuevo.",
  "studio.transforms.fault.cut":
    "El modelo no terminó su texto. Pruebe con uno más corto.",
  "studio.transforms.fault.changed":
    "El modelo escribió otra cosa, así que su texto se queda como está.",
  "studio.summary.title": "Resumen",
  "studio.summary.hint":
    "El modelo de texto lee la transcripción y anota lo importante.",
  "studio.summary.template": "Tipo de grabación",
  "studio.summary.template.general": "General",
  "studio.summary.template.meeting": "Reunión",
  "studio.summary.template.lecture": "Clase o conferencia",
  "studio.summary.template.interview": "Entrevista",
  "studio.summary.template.tasks": "Solo tareas",
  "studio.summary.sameLanguage": "El mismo que la transcripción",
  "studio.summary.create": "Resumir",
  "studio.summary.again": "Resumir de nuevo",
  "studio.summary.part": "Parte {part} de {all}…",
  "studio.translation.title": "Traducir la transcripción",
  "studio.translation.hint":
    "El modelo de texto la traduce parte por parte. Los tiempos y los hablantes se conservan.",
  "studio.translation.done": "Traducido al {language}.",
  "studio.translation.failed.one":
    "{count} parte se queda como estaba: el modelo no pudo con ella.",
  "studio.translation.failed.other":
    "{count} partes se quedan como estaban: el modelo no pudo con ellas.",
  "studio.translation.already":
    "Esta transcripción ya está en ese idioma: {language}.",
  "studio.translation.stopped": "Detenido. La transcripción está como estaba.",
  "studio.translation.edited":
    "La transcripción ha cambiado entretanto y la traducción no se ha insertado. Vuelva a empezar.",
  "studio.translation.original": "Volver al original",
  "studio.translation.save": "Guardar junto al original",
  "studio.translation.saved":
    "La traducción está en su biblioteca, junto al original.",
  "studio.translation.savedTitle": "{title} ({language})",
  "studio.summary.nothing": "No hay nada que resumir en esta transcripción.",
  "studio.summary.check":
    "Escrito por un modelo de texto. Compare los nombres, las cifras y las decisiones con la transcripción.",
  "studio.summary.tooLong":
    "Solo se leyó la primera parte de esta transcripción tan larga.",
  "studio.summary.insert": "Añadir a la transcripción",
  "studio.summary.inserted": "El resumen está en la transcripción.",
  "studio.summary.copied": "El resumen se ha copiado.",
  "studio.summary.section.summary": "Resumen",
  "studio.summary.section.points": "Puntos principales",
  "studio.summary.section.decisions": "Decisiones",
  "studio.summary.section.tasks": "Tareas",
  "studio.summary.section.questions": "Preguntas pendientes",
  "studio.summary.older":
    "El texto ha cambiado desde entonces. Resúmalo de nuevo para actualizar esto.",
  "studio.summary.notKept":
    "Guarde el texto en su biblioteca para conservar su resumen.",
  "studio.summary.remove": "Quitar",
  "studio.summary.confirmRemove":
    "¿Quitar este resumen? El texto se queda y puede resumirlo de nuevo.",
  "studio.summary.removed": "El resumen se ha quitado.",
  "studio.summary.listen": "Escuchar desde {time}",
  "studio.summary.ask": "Preguntar sobre este texto",
  "studio.summary.own": "Sus propias plantillas",
  "studio.summary.templates": "Sus propias plantillas de resumen",
  "studio.summary.templates.hint":
    "Indique qué títulos tiene un resumen y qué le importa. La plantilla se elige al resumir.",
  "studio.summary.templates.add": "Nueva plantilla",
  "studio.summary.templates.headings": "Títulos, uno por línea",
  "studio.summary.templates.headings.example":
    "Decisiones\nRiesgos\nPróximos pasos",
  "studio.summary.templates.ready": "Títulos para añadir",
  "studio.summary.templates.headings.hint":
    "{most} como máximo. Lo que está bajo «Tareas» se puede marcar después.",
  "studio.summary.templates.wish": "Lo que le importa",
  "studio.summary.templates.wish.example":
    "Por ejemplo: nombrar primero al cliente y ser breve.",
  "studio.words.summaries": "acta, reunión, informe, títulos, IA",
  "studio.words.sound":
    "audio, espacio en disco, eliminar, conservación, solo texto",
  "assistant.about": "Sobre «{title}»",
  "assistant.about.untitled": "Sobre este texto",
  "assistant.about.cut":
    "Este texto es largo. Se leen las partes que mejor encajan con su pregunta.",
  "assistant.ask.about": "Pregunte algo sobre este texto",
  "native.attemptStopped": "Se ha detenido. El texto queda como estaba.",
  "native.attemptRunning": "Esta grabación ya se está transcribiendo.",
  "native.notInTrash": "Esto ya no está en la papelera.",
  "native.tagNeedsName": "Dé un nombre a esta etiqueta.",
  "native.summaryTooLong": "Este resumen es demasiado largo para guardarlo.",
  "native.textCancelled": "Cancelado.",
  "native.textTooSlow": "El modelo de texto tardó demasiado.",
  "native.textNoAnswer":
    "El servidor del modelo de texto no responde. Compruebe que está en marcha.",
  "native.textBadAnswer":
    "El servidor del modelo de texto dio una respuesta que no se puede leer.",
  "native.textLocalOnly":
    "«Solo local» está activado. Este modelo de texto funciona en otro equipo, así que no se envió nada.",
  "native.textAddress":
    "Escriba la dirección del servidor, por ejemplo http://127.0.0.1:1234.",
  "native.textEncrypted":
    "Use una dirección https: en internet, otras personas podrían leer lo que envía.",
  "native.textChooseModel": "Elija primero un modelo de texto.",
  "native.textConnection":
    "No se pudo preparar la conexión con el modelo de texto.",
  "native.textRefusedWhy":
    "El servidor del modelo de texto rechazó la solicitud: {reason}",
  "native.textRefused": "El servidor del modelo de texto rechazó la solicitud.",
  "native.textStopped":
    "El modelo de texto se detuvo en medio de su respuesta.",
  "native.textStays":
    "Este modelo de texto funciona en otro equipo, así que no se envió nada de su biblioteca.",
  "native.notesWindow": "No se pudo abrir la ventana de notas.",
  "native.link": "No se pudo abrir el enlace.",
  "native.assistantWindow": "No se pudo abrir la ventana del asistente.",
  "native.textModelGone":
    "Este modelo de texto ya no está instalado. Elija otro.",
  "native.textTooLong":
    "Este texto es demasiado largo para el modelo de texto.",
  "native.textOllamaOnly":
    "Solo se pueden añadir modelos al Ollama de este equipo.",
  "native.textNoOllama": "Ollama no está instalado en este equipo.",
  "native.textOllamaStart":
    "No se pudo iniciar Ollama. Ábralo usted mismo y busque de nuevo.",
  // What the native side says only when something is wrong inside
  "native.localOnly":
    "«Solo local» está activado. Elija el procesamiento en la nube antes de enviar audio o texto a internet.",
  "native.invalidRequest": "Solicitud al proveedor no válida.",
  "native.settingsOnly": "Esto se cambia en los ajustes.",
  "native.calendarNotRead": "No se pudo leer el calendario.",
  "native.calendarGone":
    "El archivo de calendario ya no está. Elíjalo de nuevo.",
  "native.calendarFormat": "Esto no es un calendario en formato .ics.",
  "native.calendarTooLarge": "El calendario es demasiado grande.",
  "native.calendarNoAnswer": "El calendario no respondió.",
  "native.calendarRefused":
    "El calendario rechazó la dirección (HTTP {status}).",
  "native.calendarAddress":
    "Escriba una dirección que empiece por https:// o webcal://.",
  "native.calendarLocalOnly":
    "Una dirección de calendario se lee en línea, y «Solo local» está activado. Elija un archivo o desactive «Solo local».",
  "native.notStarted": "La aplicación aún no se ha iniciado.",
  "native.mainWindowMissing": "Falta la ventana principal",
  "native.bubbleMissing": "Falta la ventana de la burbuja de dictado",
  "native.bubbleNotMoved": "Windows no movió la burbuja.",
  "native.bubbleNoScreen": "No hay ninguna pantalla para la burbuja.",
  "native.bubbleNotFound": "No se encuentra la burbuja.",
  "native.themeNotSaved": "No se puede guardar el tema: {reason}",
  "native.logInUse": "No se pudo eliminar el registro: está en uso",
  "native.audioNotBytes": "La grabación no se envió como datos de audio.",
  "native.audioNotBinary": "Envíe la grabación como audio binario.",
  "native.audioFormat": "Formato de audio no válido.",
  "native.recordingNotUpdated": "No se puede actualizar la grabación: {reason}",
  "native.compressedShorter":
    "El audio comprimido es más corto que la grabación.",
  "native.speechLock": "El motor de voz está bloqueado",
  "native.speechSegment": "Falta un segmento de voz",
  "native.dictationOutcome": "Resultado de un dictado desconocido.",
  "native.invalidNoteId": "Identificador de nota no válido.",
  "studio.transforms.shortcuts.set": "Definir un atajo",
  "studio.transforms.shortcuts.setFor": "Definir un atajo ({name})",
  "studio.shortcuts.sheetRewrite":
    "Reescribir el texto seleccionado, en todas las aplicaciones",
  "bubble.phase.rewriting": "Reescribiendo",
  "bubble.phase.notRewritten": "No se pudo reescribir",
  "bubble.rewrite.nothing":
    "Seleccione primero un texto y pulse después el atajo.",
  "bubble.rewrite.here":
    "El atajo funciona en otras aplicaciones. En Sonolect, use la página «Transformaciones».",
  "bubble.phase.cancelled": "Cancelado",
  "bubble.bringBack": "Recuperar",
  "bubble.last.none": "Todavía no hay ningún dictado que pegar.",
  "bubble.preparingCard": "Preparación única de la tarjeta gráfica",
  "bubble.last.here":
    "Ponga el cursor en la aplicación donde va el texto y pulse el atajo otra vez.",
  "bubble.tryAgain": "Reintentar",
  "bubble.failed.none": "No ha fallado ningún dictado.",
  "bubble.cancelled.none": "No hay ningún dictado cancelado que recuperar.",
  "bubble.snippet.nothingCopied":
    "No hay nada copiado que el fragmento pueda usar.",
  "studio.setup.title": "Su configuración",
  "studio.setup.hint":
    "Guarde sus palabras, fragmentos, reglas de escritura, transformaciones, atajos, ajustes y la apariencia de Sonolect en un solo archivo, y cárguelo en otro equipo. No incluye las grabaciones, las claves de API, su nombre ni la dirección de su modelo de texto.",
  "studio.setup.save": "Guardar mi configuración",
  "studio.setup.load": "Cargar una configuración",
  "studio.setup.changes": "Lo que {name} cambia aquí",
  "studio.setup.words": "Diccionario",
  "studio.setup.snippets": "Fragmentos",
  "studio.setup.writing": "Reglas de escritura y estilos",
  "studio.setup.writing.effect":
    "Puntuación, números, corrección y el tono para cada tipo de aplicación.",
  "studio.setup.transforms": "Transformaciones",
  "studio.setup.transforms.effect":
    "Las suyas se añaden a las que ya están aquí.",
  "studio.setup.shortcuts": "Atajos",
  "studio.setup.shortcuts.effect": "Sustituye los atajos de este equipo.",
  "studio.setup.switches": "Dictado, pegado y sonidos",
  "studio.setup.look.theme": "Tema: {name}",
  "studio.setup.look.size": "Tamaño del texto: {name}",
  "studio.setup.switches.effect":
    "Cómo empieza un dictado, adónde va, reglas por aplicación, sonidos e idiomas.",
  "studio.setup.warnEnter":
    "Con este archivo, Sonolect pulsa Intro después de algunos dictados. Eso puede enviar un mensaje o ejecutar un comando.",
  "studio.setup.prompts.one":
    "{count} instrucción para el modelo de texto: léala primero",
  "studio.setup.prompts.other":
    "{count} instrucciones para el modelo de texto: léalas primero",
  "studio.setup.take": "Cargar esto",
  "studio.setup.loaded": "Su configuración se ha cargado.",
  "studio.setup.undo": "Deshacer",
  "studio.setup.undone": "Todo vuelve a estar como antes.",
  "studio.setup.nothing": "Todo lo que hay en este archivo ya está aquí.",
  "studio.setup.unknown": "{name} no es una configuración de Sonolect.",
  "studio.setup.newer":
    "Este archivo se guardó con una versión más reciente de Sonolect. Actualice primero Sonolect aquí.",
  "studio.setup.tooLarge":
    "Este archivo es demasiado grande para ser una configuración.",
  "studio.setup.see": "Ver qué contiene",
  "studio.setup.was": "Antes: {text}",
  "studio.setup.warnMethod":
    "Este archivo decide cómo llega el texto a algunas aplicaciones. En un editor con terminal, varias líneas pueden ejecutarse entonces como comandos.",
  "studio.setup.rule": "Pegar con: {method}\nDespués pulsar: {enter}",
  "studio.rules.codeNames": "Escribir nombres de código",
  "studio.rules.codeNames.effect":
    "«Camel case user name» pasa a ser userName, y «main punto tsx», main.tsx. También snake, pascal, kebab y constant case. En un editor de código, «menciona main punto tsx» pasa a ser @main.tsx.",
  "studio.group.microphone.hint":
    "Qué micrófono escucha, cuándo empieza y termina, y qué oye usted mientras tanto.",
  "studio.group.languages": "Idiomas",
  "studio.group.languages.hint":
    "Los idiomas que habla y el idioma en que se escribe su texto.",
  "studio.group.shortcuts.hint":
    "Las teclas que funcionan en todas las aplicaciones.",
  "studio.group.model": "Modelo de voz",
  "studio.group.model.hint": "Lo que convierte su voz en texto.",
  "studio.group.writing": "Escritura",
  "studio.group.writing.hint":
    "Mayúsculas, puntuación, listas y números: reglas fijas, sin modelo de texto.",
  "studio.group.cleanup": "Corrección con IA",
  "studio.group.cleanup.hint":
    "Un modelo de texto repasa su dictado antes de pegarlo, si usted quiere.",
  "studio.group.paste": "Pegado",
  "studio.group.paste.hint":
    "Cómo llegan sus palabras a la aplicación en la que escribe.",
  "studio.group.bubble": "Burbuja",
  "studio.group.bubble.hint": "Lo que ve en la pantalla mientras habla.",
  "studio.group.calls": "Llamadas y resúmenes",
  "studio.group.calls.hint":
    "Cuánto tiempo se graba una llamada, el calendario que le da nombre y cómo es su resumen.",
  "studio.group.assistant.hint":
    "Lo que puede preguntar con la voz y lo que puede leer para responder.",
  "studio.group.connect": "Conexiones",
  "studio.group.connect.hint":
    "Otros programas que leen sus notas, cambian sus textos o inician un dictado.",
  "studio.group.look.hint":
    "Claro u oscuro, el tamaño de los textos y el idioma de Sonolect.",
  "studio.group.system": "Sistema",
  "studio.group.system.hint":
    "Cómo se inicia Sonolect, se mantiene al día y le acompaña a otro dispositivo.",
  "studio.group.help": "Ayuda",
  "studio.group.help.hint":
    "Los primeros pasos otra vez y un informe por si algo sale mal.",
  "studio.group.privacy": "Privacidad y datos",
  "studio.group.privacy.hint":
    "Qué se queda en este equipo y qué puede salir a internet.",
  "studio.group.sonolect": "Sonolect",
  "studio.sidebar.dictate": "Dictar",
  "studio.sidebar.search": "Buscar",
  "studio.sidebar.hideNames": "Mostrar solo los iconos",
  "studio.sidebar.showNames": "Mostrar los nombres",
  "studio.words.home": "resumen, principio",
  "studio.words.speech": "texto a voz, leer, escuchar, libro, documento, PDF",
  "studio.settings.groups": "Partes de los ajustes",
  "studio.settings.path": "El dictado, paso a paso",
  "studio.settings.tools": "Otras herramientas",
  "studio.group.microphone": "Micrófono y escucha",
  "studio.settings.search": "Buscar en los ajustes",
  "studio.settings.search.placeholder": "Buscar…",
  "studio.settings.search.clear": "Borrar la búsqueda",
  "studio.settings.search.none": "Ningún ajuste para «{query}».",
  "studio.settings.search.found.one": "{count} ajuste",
  "studio.settings.search.found.other": "{count} ajustes",
  "studio.settings.onlineTitle": "En este equipo o en línea",
  "studio.settings.ownLanguage": "Idioma de Sonolect",
  "studio.words.languages": "multilingüe, español, inglés, hablar, automático",
  "studio.words.translate":
    "traducción, idioma extranjero, al inglés, modelo de voz",
  "studio.words.silence":
    "detener automáticamente, pausa, silencio, tiempo límite",
  "studio.words.script":
    "línea de comandos, terminal, PowerShell, AutoHotkey, Stream Deck, código de salida",
  "studio.words.paste":
    "insertar, escribir, portapapeles, copiar, campo de texto",
  "studio.words.appRules": "excepciones, terminal, editor, por aplicación",
  "studio.words.bubble": "superposición, ventana flotante, globo, indicador",
  "studio.words.sounds": "pitido, ruido, volumen, silencio, señal",
  "studio.words.microphone":
    "micro, entrada, auriculares, dispositivo de grabación, nivel",
  "studio.words.quiet": "susurrar, susurro, hablar bajo",
  "studio.words.spokenStart":
    "palabra de activación, activación por voz, manos libres, hey, sin tecla",
  "studio.words.memory":
    "RAM, VRAM, descargar, liberar la memoria, memoria gráfica",
  "studio.words.notesWindow":
    "notas, bloc de notas, ventana pequeña, apuntar, recordatorio",
  "studio.words.shortcuts":
    "teclas, teclado, combinación, botón del ratón, mantener pulsado",
  "studio.words.holdTime":
    "retardo, duración, milisegundos, sensibilidad, pulsación larga",
  "studio.words.model":
    "reconocimiento de voz, transcripción, precisión, velocidad, descarga, Whisper, Parakeet, NVIDIA",
  "studio.words.graphics": "tarjeta gráfica, GPU, procesador, CPU, velocidad",
  "studio.words.cleanup":
    "IA, reescribir, corregir, limpiar, gramática, dudas, muletillas, escritura y corrección",
  "studio.words.textModel": "IA, LLM, Ollama, LM Studio, OpenRouter",
  "studio.words.aiTools":
    "MCP, asistente, Claude, Cursor, acceso, Herramientas de IA y dispositivos",
  "studio.words.assistant": "preguntar, pregunta, respuesta, IA, chat, agente",
  "studio.words.online": "nube, internet, sin conexión, local, privacidad",
  "studio.words.recordings":
    "conservación, historial, almacenamiento, espacio en disco, eliminar",
  "studio.words.setup":
    "copia de seguridad, exportar, importar, transferir, otro equipo",
  "studio.words.look":
    "aspecto, oscuro, claro, noche, día, letra, zoom, tamaño",
  "studio.words.updates": "versión, nuevo, novedad, actualizar",
  "studio.words.report":
    "registro, error, fallo, cierre inesperado, ayuda, diagnóstico, lento, avisos",
  "studio.words.interface":
    "traducción, español, inglés, idioma de la pantalla",
  "studio.firstRun.card": "Primeros pasos",
  "studio.firstRun.card.hint":
    "Idioma, modelo de voz, micrófono y atajo, uno tras otro, y un primer dictado para probarlos.",
  "studio.firstRun.waits": "Los primeros pasos aún no están terminados.",
  "studio.palette.last": "Usado recientemente",
  "studio.palette.actions": "Acciones",
  "studio.palette.pages": "Páginas",
  "studio.palette.best": "Mejores resultados",
  "studio.palette.words": "Palabras y fragmentos",
  "studio.palette.recordings": "Grabaciones",
  "studio.palette.choice": "{name}: {value}",
  "studio.palette.changed": "{name}: {value}",
  "studio.palette.now": "En uso",
  "studio.palette.quiet.on": "Activada",
  "studio.palette.quiet.off": "Desactivada",
  "studio.palette.moreModels": "Más modelos",
  "studio.palette.export": "Exportar el texto abierto",
  "studio.palette.export.words":
    "guardar como archivo, descargar, transcripción",
  "studio.palette.back": "Atrás",
  "studio.palette.move": "elegir",
  "studio.palette.run": "abrir",
  "studio.palette.esc": "Esc",
  "studio.palette.found.one": "{count} resultado",
  "studio.palette.found.other": "{count} resultados",
  "studio.palette.foundMore": "Los {count} mejores resultados",
  "studio.palette.copied": "El último dictado se ha copiado.",
  "studio.palette.dictate.words": "grabar, grabación, empezar, detener, voz",
  "studio.palette.ask.words": "pregunta, respuesta, voz, IA, chat",
  "studio.palette.askTyping": "Escribir una pregunta al asistente",
  "studio.palette.paste.words": "otra vez, insertar, portapapeles",
  "studio.palette.paste.where": "en la aplicación que usaba antes",
  "studio.palette.undoCancel.words": "deshacer, recuperar, escape",
  "studio.palette.retryFailed.words": "repetir, otra vez, error",
  "studio.palette.import.words": "Importar palabras",
  "studio.palette.import.snippets": "Importar fragmentos",
  "studio.palette.import.transcripts": "Importar transcripciones",
  "studio.palette.import.notes": "Añadir una carpeta de notas",
  "studio.palette.import.words.also":
    "archivo abrir csv json srt vtt txt lista Wispr Flow OpenWhispr OpenFlow Otter Obsidian Markdown md",
  "studio.palette.cleanupNeedsModel":
    "La corrección necesita un modelo de texto. Puede elegir uno aquí.",
  "studio.palette.setting": "Ajuste",
  "studio.firstRun.later": "Terminar más tarde",
  "studio.firstRun.later.toast":
    "Puede continuar cuando quiera en los ajustes, en «Ayuda».",
  "studio.firstRun.done": "hecho",
  "studio.firstRun.percent": "{progress}\u00a0%",
  "studio.firstRun.next": "Continuar",
  "studio.firstRun.skip": "Omitir por ahora",
  "studio.firstRun.finish": "Empezar a usar Sonolect",
  "studio.firstRun.open": "Seguir los primeros pasos",
  "studio.firstRun.again": "Volver a seguirlos",
  "studio.firstRun.resume": "Continuar ({done} de {all} hechos)",
  "studio.firstRun.language.name": "Idiomas",
  "studio.firstRun.language.title": "¿Qué idiomas usa?",
  "studio.firstRun.language.text": "Puede cambiar ambos en cualquier momento.",
  "studio.firstRun.language.interface": "Sonolect se muestra en",
  "studio.firstRun.language.spoken": "Dicto en",
  "studio.firstRun.language.single":
    "Sonolect solo escucha este idioma: {language}. Es lo más rápido y lo más fiable.",
  "studio.firstRun.language.several":
    "Sonolect averigua por sí mismo en cuál de estos idiomas está hablando usted, también cuando cambia después de una breve pausa.",
  "studio.firstRun.language.none":
    "Ninguno elegido: Sonolect reconoce cualquier idioma. Se equivoca menos cuando conoce los suyos.",
  "studio.firstRun.language.next":
    "En el paso siguiente, Sonolect le propone un modelo de voz que reconoce los idiomas que habla.",
  "studio.firstRun.model.name": "Modelo de voz",
  "studio.firstRun.model.title": "Elija un modelo de voz",
  "studio.firstRun.model.text":
    "Convierte su voz en texto en este equipo. Se descarga una sola vez y después puede dictar sin internet.",
  "studio.firstRun.model.base": "Rápido",
  "studio.firstRun.model.baseHint":
    "Responde enseguida en cualquier equipo. Es el que más errores comete.",
  "studio.firstRun.model.small": "Equilibrado",
  "studio.firstRun.model.smallHint":
    "Más preciso, y también va bien sin tarjeta gráfica.",
  "studio.firstRun.model.parakeet": "Rápido y preciso",
  "studio.firstRun.model.parakeetHint":
    "La mejor opción sin tarjeta gráfica. Reconoce 25 idiomas europeos.",
  "studio.firstRun.model.large": "Preciso",
  "studio.firstRun.model.largeHint":
    "El mejor texto. Rápido con una tarjeta gráfica, lento sin ella.",
  "studio.firstRun.model.best": "Recomendado",
  "studio.firstRun.model.looking": "Comprobando de qué es capaz este equipo…",
  "studio.firstRun.model.whyMac":
    "Un Mac ejecuta con rapidez el modelo más preciso.",
  "studio.firstRun.model.whyCard":
    "Su tarjeta gráfica ({card}) ejecuta con rapidez el modelo más preciso.",
  "studio.firstRun.model.whyParakeet":
    "Aquí, la voz se reconoce con el procesador. El modelo «{model}» está hecho para eso.",
  "studio.firstRun.model.whySmall":
    "Sonolect no encontró ninguna tarjeta gráfica que pueda usar. El modelo equilibrado es adecuado para su procesador.",
  "studio.firstRun.model.whyBase":
    "Sonolect no encontró ninguna tarjeta gráfica que pueda usar. El modelo rápido es el más adecuado para su procesador.",
  "studio.firstRun.model.download": "Descargar ({size})",
  "studio.firstRun.model.meanwhile": "Puede continuar mientras tanto.",
  "studio.firstRun.model.ready": "El modelo de voz está listo.",
  "studio.firstRun.model.failed": "La descarga no funcionó.",
  "studio.firstRun.microphone.title": "¿Le oye Sonolect?",
  "studio.firstRun.microphone.text":
    "Elija su micrófono, inicie la prueba y diga unas palabras. No se graba nada.",
  "studio.firstRun.microphone.speak":
    "Diga algo: la barra debería moverse con su voz.",
  "studio.firstRun.microphone.silent":
    "Todavía no se oye nada. ¿Está silenciado el micrófono? Si no, elija otro.",
  "studio.firstRun.microphone.works": "Sonolect le oye.",
  "studio.firstRun.shortcut.name": "Atajo",
  "studio.firstRun.shortcut.title": "Pruebe su atajo",
  "studio.firstRun.shortcut.text":
    "Mantenga pulsadas estas teclas mientras habla y suéltelas cuando termine. Funcionan en todas las aplicaciones.",
  "studio.firstRun.shortcut.press": "Púlselas ahora. Aquí no se graba nada.",
  "studio.firstRun.shortcut.works": "El atajo funciona.",
  "studio.firstRun.shortcut.taken": "Otra aplicación ya usa estas teclas.",
  "studio.firstRun.shortcut.impossible":
    "Estas teclas no se pueden usar en este equipo.",
  "studio.firstRun.shortcut.change": "Usar otras teclas",
  "studio.firstRun.shortcut.tap":
    "Si solo les da un toque, Sonolect sigue escuchando hasta que las pulse de nuevo.",
  "studio.firstRun.shortcut.doubleTap":
    "Si les da dos toques, Sonolect sigue escuchando hasta que las pulse de nuevo.",
  "studio.firstRun.practice.name": "Primer dictado",
  "studio.firstRun.practice.title": "Su primer dictado",
  "studio.firstRun.practice.text":
    "Mantenga pulsadas las teclas, diga la frase de abajo o cualquier otra cosa y suéltelas.",
  "studio.firstRun.practice.sentence":
    "«Hola, este es mi primer dictado con Sonolect.»",
  "studio.firstRun.practice.withoutKeys": "Empezar sin las teclas",
  "studio.firstRun.practice.field": "Lo que dijo",
  "studio.firstRun.practice.here": "Sus palabras aparecen aquí.",
  "studio.firstRun.practice.listening":
    "Sonolect está escuchando. Cuando termine, suelte las teclas o detenga el dictado.",
  "studio.firstRun.practice.works": "Funciona.",
  "studio.firstRun.practice.took":
    "Funciona. El texto estaba ahí {seconds} s después de terminar.",
  "studio.firstRun.practice.next":
    "En las demás aplicaciones, el texto aparece donde está el cursor.",
  "studio.firstRun.practice.kept":
    "Este dictado está en su biblioteca, como todos los demás.",
  "studio.firstRun.options.name": "Preferencias",
  "studio.firstRun.options.title": "Como a usted le gusta",
  "studio.firstRun.options.text":
    "No hace falta cambiar nada aquí. Todo está también en los ajustes.",
  "studio.firstRun.practice.nothing":
    "No se oyó nada. Inténtelo de nuevo, un poco más alto.",
  "studio.firstRun.practice.wait":
    "El modelo de voz aún se está descargando. Podrá probar en cuanto esté listo.",
  "studio.firstRun.practice.noModel":
    "Hace falta un modelo de voz para poder dictar.",
  "studio.firstRun.practice.toModel": "Elegir un modelo de voz",
};
