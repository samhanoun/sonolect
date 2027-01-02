import type { LocaleKeys } from "./en";

export const pt: Partial<Record<LocaleKeys, string>> = {
  // Navigation
  "nav.transforms": "Transformações",

  // Errors
  "error.micUnavailable": "Aqui não é possível gravar com o microfone.",
  "error.mediaRecorderUnsupported":
    "O MediaRecorder não é compatível com este sistema.",
  "error.recordingError": "Ocorreu um erro durante a gravação.",
  "error.sendFailed": "Não foi possível enviar a gravação ao servidor.",
  "error.micPermissionDenied":
    "O acesso ao microfone foi negado ou não há microfone disponível.",

  // Studio shell
  "studio.nav.insights": "Estatísticas",
  "studio.nav.notes": "Notas",
  "studio.library.filter": "Mostrar",
  "studio.library.filterAll": "Tudo",
  "studio.library.filterDictations": "Ditados",
  "studio.library.filterRecordings": "Gravações",
  "studio.library.filterFiles": "Arquivos",
  "studio.library.filterFavourites": "Favoritos",
  "studio.library.filterFailed": "Com falha",
  "studio.library.sort": "Ordenar por",
  "studio.library.sortBest": "Melhores resultados primeiro",
  "studio.library.sortNewest": "Mais recentes primeiro",
  "studio.library.sortOldest": "Mais antigas primeiro",
  "studio.library.sortLongest": "Mais longas primeiro",
  "studio.library.kindDictation": "Ditado",
  "studio.library.kindRecording": "Gravação",
  "studio.library.kindFile": "Arquivo",
  "studio.library.kindImported": "Transcrição importada",
  "studio.library.kindComposed": "Texto do editor",
  "studio.library.hasSummary": "com um resumo",
  "studio.library.keys":
    "Percorra as gravações com as setas: cada uma é mostrada, e Tab leva até ela. Enter abre o texto no editor, Espaço seleciona, Delete exclui.",
  "studio.library.today": "Hoje",
  "studio.library.yesterday": "Ontem",
  "studio.library.showMore": "Mostrar mais",
  "studio.library.showAll": "Mostrar tudo",
  "studio.library.emptyFilter": "Ainda não há nada com este filtro.",
  "studio.library.select": "Selecionar a gravação de {date}",
  "studio.library.selection": "Gravações selecionadas",
  "studio.library.selected.one": "{count} selecionada",
  "studio.library.selected.other": "{count} selecionadas",
  "studio.library.selectAll.one": "Selecionar",
  "studio.library.selectAll.other": "Selecionar todas as {count}",
  "studio.library.selectNone": "Limpar a seleção",
  "studio.library.deleteSelected": "Excluir a seleção",
  "studio.library.deleted.one": "{count} gravação movida para a lixeira.",
  "studio.library.deleted.other": "{count} gravações movidas para a lixeira.",
  "studio.library.deletedEverywhere.one":
    "{count} gravação movida para a lixeira aqui e excluída dos seus outros dispositivos.",
  "studio.library.deletedEverywhere.other":
    "{count} gravações movidas para a lixeira aqui e excluídas dos seus outros dispositivos.",
  "studio.library.notDeleted":
    "Não foi possível excluir algumas gravações. Tente de novo.",
  "studio.library.favourite": "Favorita",
  "studio.library.nameIt": "Adicionar um título",
  "studio.library.rename": "Renomear",
  "studio.library.titleLabel": "Título",
  "studio.library.titleSave": "Salvar o título",
  "studio.library.export": "Exportar",
  "studio.library.exportAs": "Exportar como",
  "studio.library.transcribeAgain": "Transcrever de novo",
  "studio.library.retryModel": "Modelo",
  "studio.library.retryUsual": "{name}, o que você costuma usar",
  "studio.library.retryUsualModel": "O modelo habitual",
  "studio.library.retryOnline": "Online: {name}",
  "studio.library.retryStart": "Transcrever",
  "studio.library.retryNote":
    "Isso acontece neste computador. O texto atual é mantido.",
  "studio.library.retryNoLanguage": "Este modelo descobre o idioma sozinho.",
  "studio.library.retryOnlineNote":
    "A gravação é enviada ao seu serviço de fala. O texto atual é mantido.",
  "studio.library.tookOver":
    "feito neste computador, o serviço de fala não respondeu",
  "studio.library.inEnglish": "traduzido pelo modelo de fala",
  "studio.library.transcribed": "Gravação transcrita.",
  "studio.library.transcribedAgain":
    "Transcrita de novo. O texto anterior está em “Antes”.",
  "studio.library.transcribedSame": "Transcrita de novo. O texto é o mesmo.",
  "studio.tags.title": "Etiquetas",
  "studio.tags.show": "Mostrar tudo com a etiqueta “{tag}”",
  "studio.tags.remove": "Remover a etiqueta “{tag}”",
  "studio.tags.new": "Nova etiqueta",
  "studio.tags.type": "Como um projeto ou uma pessoa",
  "studio.tags.full": "Não cabem mais etiquetas aqui.",
  "studio.tags.add": "Adicionar",
  "studio.tags.addFirst": "Adicionar uma etiqueta",
  "studio.tags.change": "Alterar as etiquetas",
  "studio.tags.done": "Pronto",
  "studio.tags.suggested": "Etiquetas que você já tem",
  "studio.tags.notChanged":
    "Não foi possível alterar algumas gravações. Tente de novo.",
  "studio.tags.notFit.one":
    "A etiqueta “{tag}” não coube em {count} gravação: ela já tem {most} etiquetas.",
  "studio.tags.notFit.other":
    "A etiqueta “{tag}” não coube em {count} gravações: elas já têm {most} etiquetas.",
  "studio.tags.none":
    "Ainda não há etiquetas. Adicione uma a uma gravação ou nota.",
  "studio.tags.all.one": "Todas as {count} etiquetas",
  "studio.tags.all.other": "Todas as {count} etiquetas",
  "studio.tags.manage": "Gerenciar etiquetas",
  "studio.tags.manageHint":
    "Uma alteração vale em todo lugar de uma vez, também nas suas notas.",
  "studio.tags.count.one": "{count} vez",
  "studio.tags.count.other": "{count} vezes",
  "studio.tags.renameOne": "Renomear “{tag}”",
  "studio.tags.newName": "Novo nome de “{tag}”",
  "studio.tags.save": "Salvar",
  "studio.tags.join": "Juntar",
  "studio.tags.joinHint": "“{tag}” já existe. As duas viram uma só.",
  "studio.tags.removeOne": "Remover “{tag}” de todo lugar",
  "studio.tags.removeEverywhere": "Remover",
  "studio.tags.confirmRemove.one":
    "Remover a etiqueta “{tag}” de {count} gravação ou nota? A gravação ou nota em si fica.",
  "studio.tags.confirmRemove.other":
    "Remover a etiqueta “{tag}” de {count} gravações e notas? Elas mesmas ficam.",
  "studio.tags.renamed.one":
    "A etiqueta agora se chama “{tag}”, em {count} lugar.",
  "studio.tags.renamed.other":
    "A etiqueta agora se chama “{tag}”, em {count} lugares.",
  "studio.tags.removedAll.one":
    "A etiqueta “{tag}” foi removida de {count} lugar.",
  "studio.tags.removedAll.other":
    "A etiqueta “{tag}” foi removida de {count} lugares.",
  "studio.filters.title": "Filtros",
  "studio.filters.active": "Filtros ativos",
  "studio.filters.remove": "Remover o filtro “{name}”",
  "studio.filters.clear": "Remover todos",
  "studio.filters.app": "Aplicativo",
  "studio.filters.anyApp": "Todos",
  "studio.filters.anyLanguage": "Todos",
  "studio.filters.time": "Período",
  "studio.filters.anyTime": "Qualquer",
  "studio.filters.today": "Hoje",
  "studio.filters.week": "Últimos 7 dias",
  "studio.filters.month": "Últimos 30 dias",
  "studio.filters.days": "Entre dois dias",
  "studio.filters.firstDay": "Primeiro dia",
  "studio.filters.lastDay": "Último dia",
  "studio.filters.fromTo": "de {from} a {to}",
  "studio.filters.from": "A partir de {date}",
  "studio.filters.until": "Até {date}",
  "studio.trash.title": "Lixeira",
  "studio.trash.toLibrary": "Voltar à biblioteca",
  "studio.trash.subtitle.one":
    "O que você exclui fica aqui por {count} dia. Depois some de vez.",
  "studio.trash.subtitle.other":
    "O que você exclui fica aqui por {count} dias. Depois some de vez.",
  "studio.trash.synced":
    "Seus outros dispositivos excluem na hora. Se você restaurar aqui, volta lá também.",
  "studio.trash.empty": "Esvaziar a lixeira",
  "studio.trash.nothing": "A lixeira está vazia",
  "studio.trash.nothingHint": "O que você exclui pode ser recuperado aqui.",
  "studio.trash.note": "Nota",
  "studio.trash.left.one": "some em {count} dia",
  "studio.trash.left.other": "some em {count} dias",
  "studio.trash.restore": "Restaurar",
  "studio.trash.restoreOne": "Restaurar: {name}",
  "studio.trash.delete": "Excluir já",
  "studio.trash.deleteOne": "Excluir já: {name}",
  "studio.trash.confirmDelete": "Excluir de vez? Isso não pode ser desfeito.",
  "studio.trash.confirmEmpty.one":
    "Excluir de vez {count} item? Isso não pode ser desfeito.",
  "studio.trash.confirmEmpty.other":
    "Excluir de vez {count} itens? Isso não pode ser desfeito.",
  "studio.trash.back": "Voltou para a sua biblioteca.",
  "studio.trash.noteBack": "Voltou para as suas notas.",
  "studio.trash.gone": "Excluído de vez.",
  "studio.trash.emptied": "A lixeira está vazia agora.",
  "studio.trash.failed": "Não foi possível alterar tudo. Tente de novo.",
  "studio.retry.ownLanguage": "Cada uma no seu idioma",
  "studio.retry.waiting": "Esperando a vez",
  "studio.retry.dictationFirst": "Seu ditado vai primeiro…",
  "studio.retry.cleaning": "Revisando…",
  "studio.retry.progress": "Progresso da transcrição",
  "studio.retry.of": "Gravação {number} de {all}",
  "studio.retry.stopAll": "Parar tudo",
  "studio.retry.doneAll.one": "{count} gravação transcrita de novo.",
  "studio.retry.doneAll.other": "{count} gravações transcritas de novo.",
  "studio.retry.changed.one": "{count} texto agora está diferente.",
  "studio.retry.changed.other": "{count} textos agora estão diferentes.",
  "studio.compare.title": "Texto antigo e novo",
  "studio.compare.isNew": "Este texto é novo.",
  "studio.compare.open": "Comparar",
  "studio.compare.old": "Texto antigo",
  "studio.compare.new": "Texto novo",
  "studio.compare.words.one": "{count} palavra é diferente.",
  "studio.compare.words.other": "{count} palavras são diferentes.",
  "studio.compare.onlySigns": "Só espaços ou sinais são diferentes.",
  "studio.compare.tooDifferent":
    "Os dois textos têm pouco em comum para marcar cada mudança.",
  "studio.compare.keepNew": "Manter o texto novo",
  "studio.compare.keepOld": "Manter o texto antigo",
  "studio.captureText.which": "Versão do texto",
  "studio.captureText.pasted": "Como foi colado",
  "studio.captureText.copied": "Como foi copiado",
  "studio.captureText.refined": "Revisado",
  "studio.captureText.said": "Como foi dito",
  "studio.captureText.previous": "Antes",
  "studio.captureText.cleanedUp": "Revisado por um modelo de linguagem",
  "studio.captureText.byProgram": "Alterado pelo seu próprio programa",
  "studio.captureText.more": "Mostrar tudo",
  "studio.captureText.less": "Mostrar menos",
  "studio.captureText.pasteAgain": "Colar de novo",
  "studio.captureText.pastedAgain": "Colado no app em que você estava antes.",
  "studio.captureText.onlyCopied": "Copiado. Cole onde precisar.",
  "studio.captureText.putBack": "Usar este texto de novo",
  "studio.captureText.putBackDone": "O texto anterior está de volta.",
  "studio.insights.subtitle":
    "Contado neste computador. Nada é enviado a lugar nenhum.",
  "studio.insights.emptyTitle": "Ainda não há ditados.",
  "studio.insights.emptyBody":
    "Depois que você ditar algo, verá aqui suas palavras, sua velocidade e o tempo economizado.",
  "studio.insights.period": "Período",
  "studio.insights.period7": "7 dias",
  "studio.insights.period30": "30 dias",
  "studio.insights.period90": "90 dias",
  "studio.insights.period365": "Ano",
  "studio.insights.periodAll": "Tudo",
  "studio.insights.words": "Palavras",
  "studio.insights.inDictations.one": "em {count} ditado",
  "studio.insights.inDictations.other": "em {count} ditados",
  "studio.insights.speaking": "Tempo de fala",
  "studio.insights.perMinute": "{count} palavras por minuto",
  "studio.insights.tooLittle": "Curto demais para calcular a velocidade",
  "studio.insights.saved": "Tempo economizado",
  "studio.insights.savedNote":
    "em comparação com digitar {speed} palavras por minuto",
  "studio.insights.streak": "Dias seguidos",
  "studio.insights.dayCount.one": "{count} dia",
  "studio.insights.dayCount.other": "{count} dias",
  "studio.insights.longestStreak.one": "maior sequência: {count} dia",
  "studio.insights.longestStreak.other": "maior sequência: {count} dias",
  "studio.insights.overTime": "Palavras ao longo do tempo",
  "studio.insights.when": "Quando",
  "studio.insights.weekOf": "Semana de {date}",
  "studio.insights.most": "No máximo {count} palavras",
  "studio.insights.wordCount.one": "{count} palavra",
  "studio.insights.wordCount.other": "{count} palavras",
  "studio.insights.dictationCount.one": "{count} ditado",
  "studio.insights.dictationCount.other": "{count} ditados",
  "studio.insights.asTable": "Mostrar como tabela",
  "studio.insights.byApp": "Por app",
  "studio.insights.byLanguage": "Por idioma",
  "studio.insights.byWeekday": "Por dia da semana",
  "studio.insights.byHour": "Por hora do dia",
  "studio.insights.weekday": "Dia",
  "studio.insights.hour": "Hora",
  "studio.insights.others": "Outros",
  "studio.insights.noApps": "Os apps em que você dita aparecerão aqui.",
  "studio.insights.noLanguages":
    "Não há informações de idioma para este período.",
  "studio.insights.languageUnknown.one":
    "Não se sabe em qual idioma foi feito mais {count} ditado.",
  "studio.insights.languageUnknown.other":
    "Não se sabe em qual idioma foram feitos mais {count} ditados.",
  "studio.insights.languageUntold":
    "O modelo de fala em uso não informa qual idioma reconheceu.",
  "studio.insights.appUnknown.one":
    "Não se sabe em qual app foi feito mais {count} ditado.",
  "studio.insights.appUnknown.other":
    "Não se sabe em qual app foram feitos mais {count} ditados.",
  "studio.insights.lookBack": "Retrospectiva",
  "studio.insights.topWords": "Palavras que você diz com frequência",
  "studio.insights.times.one": "{count} vez",
  "studio.insights.times.other": "{count} vezes",
  "studio.insights.busiestDay": "Seu dia mais ativo",
  "studio.insights.busiestHour": "Sua hora mais ativa",
  "studio.insights.fromTo": "{from} a {to}",
  "studio.insights.longest": "Seu ditado mais longo",
  "studio.insights.typing": "Sua velocidade ao digitar",
  "studio.insights.typingSpeed": "{count} palavras por minuto",
  "studio.insights.howCounted":
    "Conta cada ditado que ficou na sua biblioteca, mesmo depois de excluído. Reuniões, arquivos e notas de outros dispositivos ficam de fora.",
  "studio.insights.weekBefore": "{count} na semana anterior",
  "studio.insights.before": "{count} nos {days} dias anteriores",
  "studio.insights.stay":
    "Estes números ficam quando você exclui uma gravação. Eles não contêm textos, títulos nem nomes de notas, e nunca saem deste computador.",
  "studio.insights.since": "Contados desde {date}.",
  "studio.insights.forget": "Remover os números",
  "studio.insights.confirmForget":
    "Remover todos estes números? Suas gravações ficam. A contagem recomeça do zero.",
  "studio.insights.emptySince":
    "Os números foram removidos em {date}. Eles recomeçam com o seu próximo ditado.",
  "studio.notes.title": "Notas",
  "studio.notes.new": "Nova nota",
  "studio.notes.search": "Pesquisar nas suas notas",
  "studio.notes.searchHint": "Pesquisar nas suas notas…",
  "studio.notes.noMatch": "Nenhuma nota correspondente",
  "studio.notes.format": "Formato do texto",
  "studio.notes.heading": "Título",
  "studio.notes.bold": "Negrito",
  "studio.notes.bullets": "Lista",
  "studio.notes.boxes": "Lista de tarefas",
  "studio.notes.preview": "Prévia",
  "studio.notes.link": "Abre {address} no seu navegador",
  "studio.notes.versions": "Versões anteriores",
  "studio.notes.versions.none":
    "Ainda não há uma versão anterior desta nota. O Sonolect guarda uma quando você faz uma pausa, e antes de uma mudança maior.",
  "studio.notes.versions.off":
    "Nenhuma versão anterior é guardada enquanto “O que fica de um ditado” estiver em “Nada”.",
  "studio.notes.versions.text": "A nota de {date}",
  "studio.notes.versions.back": "Restaurar",
  "studio.notes.versions.close": "Voltar à nota",
  "studio.notes.versions.done":
    "A nota voltou a ser como em {date}. {keys} desfaz isso.",
  "studio.notes.notKept": "A nota não foi guardada, porque tudo foi excluído.",
  "studio.notes.openWindow": "Abrir a janela pequena",
  "studio.notes.pin": "Manter no topo",
  "studio.notes.list": "Suas notas",
  "studio.notes.editor": "Nota aberta",
  "studio.notes.text": "Texto da nota",
  "studio.notes.untitled": "Nota vazia",
  "studio.notes.placeholder": "Comece a escrever, ou clique em “Ditar” e fale…",
  "studio.notes.dictate": "Ditar",
  "studio.notes.stop": "Parar",
  "studio.notes.copied": "Nota copiada.",
  "studio.notes.saveFile": "Salvar como arquivo",
  "studio.notes.words.one": "{count} palavra",
  "studio.notes.words.other": "{count} palavras",
  "studio.notes.kept": "Salva enquanto você digita, só neste computador.",
  "studio.notes.deleted": "“{name}” foi excluída.",
  "studio.notes.problem": "Não foi possível salvar ou ler suas notas: {detail}",
  "studio.notes.emptyTitle": "Ainda não há notas.",
  "studio.notes.emptyBody": "Uma nota é só sua: ela fica neste computador.",
  "studio.notes.folder": "Adicionar uma pasta",
  "studio.notes.folder.effect":
    "Copia para as suas notas os arquivos Markdown de uma pasta e das subpastas, por exemplo do Obsidian.",
  "studio.notes.folder.looking": "Procurando na pasta…",
  "studio.notes.folder.card": "Notas de uma pasta",
  "studio.notes.folder.title": "Notas em “{name}”",
  "studio.notes.folder.found.one": "{count} nota encontrada",
  "studio.notes.folder.found.other": "{count} notas encontradas",
  "studio.notes.folder.there.one": "{count} já está aqui",
  "studio.notes.folder.there.other": "{count} já estão aqui",
  "studio.notes.folder.others.one": "{count} arquivo de outro tipo",
  "studio.notes.folder.others.other": "{count} arquivos de outro tipo",
  "studio.notes.folder.hint":
    "Elas são copiadas. A pasta fica como está, e as mudanças futuras nela não chegam aqui.",
  "studio.notes.folder.none": "Não há arquivos Markdown nesta pasta.",
  "studio.notes.folder.all": "Todas já estão aqui.",
  "studio.notes.folder.add.one": "Adicionar {count} nota",
  "studio.notes.folder.add.other": "Adicionar {count} notas",
  "studio.notes.folder.adding": "{done} de {count}",
  "studio.notes.folder.added.one": "{count} nota adicionada",
  "studio.notes.folder.added.other": "{count} notas adicionadas",
  "studio.notes.folder.left.one": "{count} não vista",
  "studio.notes.folder.left.other": "{count} não vistas",
  "studio.notes.folder.leftOut.one": "{count} deixado de fora",
  "studio.notes.folder.leftOut.other": "{count} deixados de fora",
  "studio.notes.folder.why.link": "é um link. Os links não são seguidos.",
  "studio.notes.folder.why.hidden": "é uma pasta oculta.",
  "studio.notes.folder.why.long": "é longo demais para uma nota.",
  "studio.notes.folder.why.many":
    "é uma a mais. Cabem 5.000 notas de cada vez.",
  "studio.notes.folder.why.failed": "não pôde ser lido ou salvo.",
  "studio.notes.folder.more": "e mais {count}",
  "native.spokenTooShort":
    "Estas palavras são curtas demais: outras também começariam um ditado.",
  "native.spokenTooLong": "Estas palavras são longas demais.",
  "native.pictureGone": "A imagem não está mais aqui. Capture de novo.",
  "native.pictureFailed": "Não foi possível capturar a imagem.",
  "native.pictureMinimised":
    "Esta janela está minimizada, então não há nada para ver nela.",
  "native.pictureHangs": "Este aplicativo não está respondendo no momento.",
  "native.pictureHides":
    "Este aplicativo não permite capturar uma imagem da sua janela.",
  "native.pictureWindows": "Imagens da tela só funcionam no Windows.",
  "native.noEarlierText": "Não há texto anterior para esta gravação.",
  "native.update.connection":
    "Não foi possível baixar a atualização. Verifique a conexão com a internet e tente de novo.",
  "native.update.computer":
    "A versão mais recente não é oferecida para este computador.",
  "native.update.signature":
    "A atualização não está assinada com a chave do Sonolect, por isso foi descartada.",
  "native.update.other": "Não foi possível preparar a atualização.",
  "native.update.looking": "O Sonolect já está procurando uma atualização.",
  "native.update.none": "Não há atualização para instalar.",
  "native.noteTooLong": "Esta nota é longa demais para ser salva.",
  "studio.nav.home": "Início",
  "studio.nav.transcribe": "Transcrever",
  "studio.nav.speech": "Leitura em voz alta",
  "studio.nav.library": "Biblioteca",
  "studio.nav.dictionary": "Dicionário",
  "studio.nav.snippets": "Textos prontos",
  "studio.nav.models": "Modelos e vozes",
  "studio.nav.settings": "Configurações",
  "studio.group.workspace": "Espaço de trabalho",
  "studio.group.create": "Criar",
  "studio.group.words": "Seu jeito de escrever",
  "studio.version": "Versão",
  "studio.quickNav.label": "Busca rápida",
  "studio.quickNav.find":
    "Encontrar uma página, uma configuração, uma ação ou uma gravação",
  "studio.quickNav.placeholder": "O que você quer fazer?",
  "studio.quickNav.close": "Fechar",
  "studio.quickNav.empty": "Nada para “{query}”.",
  "studio.dock.listening": "Ouvindo…",
  "studio.dock.starting": "Preparando…",
  "studio.dock.processing": "Processando…",
  "studio.dock.error": "Houve um problema com a gravação",
  "studio.dock.ready": "Seu texto está pronto",
  "studio.dock.added": "Adicionado ao texto aberto.",
  "studio.dock.newText": "Começar um texto novo",
  "studio.dock.stop": "Parar",
  "studio.dock.cancel": "Cancelar",
  "studio.dock.dismiss": "Fechar",
  "studio.damaged.words": "Não foi possível ler o seu dicionário",
  "studio.damaged.words.part": "Não foi possível ler algumas das suas palavras",
  "studio.damaged.snippets": "Não foi possível ler os seus textos prontos",
  "studio.damaged.snippets.part":
    "Não foi possível ler alguns dos seus textos prontos",
  "studio.damaged.settings": "Não foi possível ler as suas configurações",
  "studio.damaged.hint":
    "O que estava salvo está danificado, por isso a lista começa vazia.",
  "studio.damaged.part.hint": "O que está danificado ficou de fora.",
  "studio.damaged.settings.hint":
    "O que estava salvo está danificado, por isso transformações, regras para aplicativos e outras opções estão como no início.",
  "studio.damaged.shortcuts": "Não foi possível ler os seus atalhos",
  "studio.damaged.shortcuts.hint": "Os atalhos estão como no início.",
  "studio.damaged.noRoom":
    "Não há espaço para uma cópia. O que você mudar aqui não será salvo até fechar este aviso, por isso salve primeiro um arquivo.",
  "studio.damaged.kept": "Uma cópia é mantida até você fechar este aviso.",
  "studio.damaged.save": "Salvar a cópia como arquivo",
  "studio.damaged.backup": "Carregar um backup",
  "studio.damaged.dismissed": "A cópia danificada foi excluída.",
  "studio.dictation.new": "Novo ditado",
  "studio.dictation.start": "Começar a ditar",
  "studio.dictation.stop": "Parar o ditado",
  "studio.mode.label": "Modo de processamento",
  "studio.mode.local": "Somente local",
  "studio.mode.cloud": "Nuvem ativada",
  "studio.mode.localHint":
    "Suas gravações ficam neste dispositivo, a menos que você escolha o processamento online.",
  "studio.mode.cloudHint":
    "As solicitações online usam o provedor e a chave de API que você escolheu.",
  "studio.common.copy": "Copiar",
  "studio.common.delete": "Excluir",
  "studio.common.refresh": "Atualizar",
  "studio.common.undo": "Desfazer",
  "studio.common.redo": "Refazer",
  "studio.common.language": "Idioma",
  "studio.common.working": "Um momento…",
  "studio.common.saving": "Salvando…",

  // Studio overview
  "studio.signal.listening": "Ouvindo",
  "studio.signal.ready": "Pronto",
  "studio.signal.meta": "16 kHz · mono · no dispositivo",
  "studio.signal.metaHigh":
    "48 kHz · estéreo quando disponível · no dispositivo",
  "studio.signal.formatHigh": "48 kHz · estéreo quando disponível",
  "studio.overview.statRecordings": "Gravações",
  "studio.overview.statWords": "Palavras registradas",
  "studio.overview.statRetry": "Prontas para outra tentativa",
  "studio.overview.recent": "Gravações recentes",
  "studio.home.console": "Ditado",
  "studio.home.hold": "Segure {keys} e fale",
  "studio.home.press": "Pressione {keys} e fale",
  "studio.home.noKeys": "Nenhum atalho funciona agora",
  "studio.home.keys": "Mudar as teclas",
  "studio.home.file": "Transcrever um arquivo",
  "studio.home.call": "Gravar uma chamada",
  "studio.home.listen": "Ouvir um texto",
  "studio.home.note": "Escrever uma nota",
  "studio.home.ask": "Perguntar ao assistente",
  "studio.home.all": "Ver tudo",
  "studio.home.week": "Últimos 7 dias",
  "studio.home.weekWords": "palavras ditadas",
  "studio.home.weekSaved": "economizados em relação a digitar",
  "studio.home.insights": "Todas as estatísticas",
  "studio.home.retry": "Ver o que falhou",
  "studio.path.mic": "Microfone",
  "studio.path.mic.default": "O do sistema",
  "studio.path.mic.away": "{name} não está conectado",
  "studio.path.mic.blocked": "Não permitido pelo sistema",
  "studio.path.language": "Idioma",
  "studio.path.language.auto": "Detectado",
  "studio.path.translated": "tradução: {language}",
  "studio.path.translated.waits": "tradução: ainda não é possível",
  "studio.path.model.here": "Modelos de voz neste computador",
  "studio.path.model.own": "Seu arquivo",
  "studio.path.model.none": "Nenhum ainda",
  "studio.path.model.unset": "Nenhum modelo escolhido",
  "studio.path.model.service":
    "{service} ouve seus ditados, com o modelo {model}. Você muda os dois em “Modelos e vozes”.",
  "studio.path.model.noService":
    "{service} ainda não tem um modelo, então seus ditados não podem ser transcritos. Escolha um em “Modelos e vozes”.",
  "studio.path.here": "Neste computador",
  "studio.path.online": "Na internet",
  "studio.path.writing.own": "Suas regras",
  "studio.path.cleanup": "Revisão por IA: {level}",
  "studio.path.cleanup.waits": "Revisão por IA: ainda não é possível",
  "studio.path.paste.auto": "Automática",
  "studio.path.paste.copy": "Só cópia",
  "studio.path.paste.start": "Janela do início",
  "studio.path.paste.current": "Janela em primeiro plano",
  "studio.path.more": "Mais ajustes: {page}",
  "studio.overview.empty": "Sua primeira gravação aparecerá aqui.",

  // Studio transcribe
  "studio.transcribe.subtitle":
    "Grave sua voz, importe áudio ou trabalhe no próximo rascunho.",
  "studio.transcribe.import": "Importar áudio",
  "studio.transcribe.yourTranscript": "Sua transcrição",
  "studio.transcribe.editorLabel": "Editor da transcrição",
  "studio.transcribe.placeholder":
    "Suas palavras aparecerão aqui. Você também pode começar a digitar…",
  "studio.transcribe.words.one": "{count} palavra",
  "studio.transcribe.words.other": "{count} palavras",
  "studio.transcribe.stopRecording": "Parar a gravação",
  "studio.transcribe.record": "Gravar para adicionar texto",
  "studio.transcribe.copied": "Transcrição copiada.",
  "studio.transcribe.copyBlocked":
    "A cópia foi bloqueada. Selecione o texto para copiá-lo manualmente.",
  "studio.transcribe.exportFormat": "Formato de exportação",
  "studio.transcribe.export": "Exportar a transcrição",
  "studio.transcribe.exportTitle": "Transcrição do Sonolect",
  "studio.transcribe.previewNotice":
    "Prévia no navegador. Aqui você pode digitar, editar e exportar texto. Para gravar e transcrever, use o app para computador do Sonolect.",
  "studio.transcribe.previewImport":
    "A prévia no navegador não pode transcrever arquivos de áudio. Abra este arquivo no app para computador do Sonolect. Nada foi enviado.",
  "studio.export.txt": "Texto simples (.txt)",
  "studio.export.md": "Markdown (.md)",
  "studio.export.srt": "Legendas (.srt)",
  "studio.export.vtt": "Legendas para web (.vtt)",
  "studio.export.json": "JSON com tempos (.json)",
  "studio.transcribe.fileTooLarge":
    "Escolha um arquivo de áudio com menos de 25 MB e três minutos.",
  "studio.transcribe.notReady": "A transcrição não está pronta.",
  "studio.transcribe.saved": "Áudio transcrito e salvo.",
  "studio.transcribe.noSpeech": "Nenhuma fala foi detectada.",
  "studio.transcribe.recognition": "Reconhecimento",
  "studio.transcribe.polishTitle": "Um toque final",
  "studio.transcribe.polishBody":
    "Aplica seu dicionário e uma formatação local cuidadosa.",
  "studio.transcribe.cleanLocal": "Revisar neste computador",
  "studio.transcribe.refineOnline": "Aprimorar com um modelo online",
  "studio.transcribe.instruction": "Instrução para a edição",
  "studio.transcribe.defaultInstruction":
    "Deixe isto claro e conciso sem mudar o sentido.",
  "studio.transcribe.previewEdit": "Prévia da edição online",
  "studio.transcribe.editParts":
    "Este texto é longo: ele é enviado em {count} partes, uma após a outra, e cada uma é reescrita separadamente. Uma instrução sobre o texto inteiro, como um resumo, não funciona nesse caso.",
  "studio.transcribe.editOlder":
    "Seu texto mudou desde então, por isso esta edição não corresponde mais a ele.",
  "studio.transcribe.chooseModel": "Escolher um modelo de edição →",
  "studio.transcribe.reviewTitle": "Confira a edição sugerida",
  "studio.transcribe.apply": "Aplicar a edição",
  "studio.transcribe.keep": "Manter o original",

  // Studio text to speech
  "studio.speech.subtitle":
    "Abra um livro ou um documento, ou cole um texto, e acompanhe enquanto uma voz lê.",
  "studio.speech.download": "Baixar {format}",
  "studio.reader.documents": "Seus documentos",
  "studio.reader.libraryLoading": "Carregando seus documentos…",
  "studio.reader.emptyTitle": "Abra um livro ou um documento",
  "studio.reader.emptyBody":
    "Texto, Word, PDF ou EPUB, até um livro inteiro. Sua posição fica salva para a próxima vez.",
  "studio.reader.chooseFile": "Escolher um arquivo",
  "studio.reader.pasteText": "Colar texto",
  "studio.reader.localNote":
    "Com uma voz local, seu texto fica neste computador.",
  "studio.reader.start": "Começar",
  "studio.reader.continue": "Continuar",
  "studio.reader.again": "Ouvir de novo",
  "studio.reader.opening": "Abrindo…",
  "studio.reader.readingNow": "Lendo agora",
  "studio.reader.percentRead": "{percent} lido",
  "studio.reader.rename": "Renomear {title}",
  "studio.reader.renameShort": "Renomear",
  "studio.reader.newTitle": "Novo título",
  "studio.reader.save": "Salvar",
  "studio.reader.delete": "Excluir {title}",
  "studio.reader.deleteShort": "Excluir",
  "studio.reader.confirmDelete":
    "Remover “{title}” dos seus documentos? O arquivo original não será alterado.",
  "studio.reader.cancel": "Cancelar",
  "studio.reader.close": "Fechar",
  "studio.reader.dismiss": "Fechar esta mensagem",
  "studio.reader.tryAgain": "Tentar de novo",
  "studio.reader.format.paste": "Colado",
  "studio.reader.format.text": "Texto",
  "studio.reader.format.markdown": "Markdown",
  "studio.reader.format.docx": "Word",
  "studio.reader.format.pdf": "PDF",
  "studio.reader.format.epub": "EPUB",
  "studio.reader.import.reading": "Lendo o documento…",
  "studio.reader.import.cleaning": "Procurando capítulos e parágrafos…",
  "studio.reader.import.saving": "Adicionando aos seus documentos…",
  "studio.reader.pastedText": "Texto colado",
  "studio.reader.pasteTitle": "Colar texto",
  "studio.reader.pasteLabel": "Texto a ser lido",
  "studio.reader.pastePlaceholder":
    "Cole um artigo, uma carta ou vários capítulos…",
  "studio.reader.pasteName": "Título (opcional)",
  "studio.reader.characters.one": "{count} caractere",
  "studio.reader.characters.other": "{count} caracteres",
  "studio.reader.addText": "Abrir para leitura",
  "studio.reader.adding": "Adicionando…",
  "studio.reader.passwordTitle": "Este arquivo tem uma senha",
  "studio.reader.password": "Senha",
  "studio.reader.openFile": "Abrir o arquivo",
  "studio.reader.warning.pages.one":
    "{count} página não tem texto e não é lida.",
  "studio.reader.warning.pages.other":
    "{count} páginas não têm texto e não são lidas.",
  "studio.reader.warning.parts.one":
    "Não foi possível ler {count} parte deste documento.",
  "studio.reader.warning.parts.other":
    "Não foi possível ler {count} partes deste documento.",
  "studio.reader.library": "Documentos",
  "studio.reader.backToLibrary": "Voltar aos seus documentos",
  "studio.reader.text": "Texto do documento",
  "studio.reader.enterHint": "Pressione Enter para ler a partir daqui.",
  "studio.reader.notRead": "Esta nota não é lida em voz alta.",
  "studio.reader.chapters": "Capítulos",
  "studio.reader.untitledChapter": "Sem título",
  "studio.reader.chapterRead": "Lido",
  "studio.reader.chapterOf": "Capítulo {number} de {total}",
  "studio.reader.page": "Página {page}",
  "studio.reader.backToVoice": "Voltar à voz",
  "studio.reader.readFromHere": "Ler a partir daqui",
  "studio.reader.display": "Texto e teclado",
  "studio.reader.textSize": "Tamanho do texto",
  "studio.reader.smallerText": "Texto menor",
  "studio.reader.largerText": "Texto maior",
  "studio.reader.follow": "Rolar com a voz",
  "studio.reader.keys": "Teclado",
  "studio.reader.key.space": "Espaço",
  "studio.reader.key.arrows": "← →",
  "studio.reader.key.shiftArrows": "Shift + ← →",
  "studio.reader.key.controlArrows": "Ctrl + ← →",
  "studio.reader.key.controlUpDown": "Ctrl + ↑ ↓",
  "studio.reader.key.enter": "Enter",
  "studio.reader.key.angles": "< >",
  "studio.reader.key.r": "R",
  "studio.reader.keyDoes.toggle": "Reproduzir ou pausar",
  "studio.reader.keyDoes.sentence": "Frase anterior ou seguinte",
  "studio.reader.keyDoes.paragraph": "Parágrafo anterior ou seguinte",
  "studio.reader.keyDoes.chapter": "Capítulo anterior ou seguinte",
  "studio.reader.keyDoes.move": "Percorrer os parágrafos",
  "studio.reader.keyDoes.readHere": "Ler a partir deste parágrafo",
  "studio.reader.keyDoes.speed": "Mais lento ou mais rápido",
  "studio.reader.keyDoes.back": "Voltar à voz",
  "studio.reader.player": "Leitura",
  "studio.reader.play": "Reproduzir",
  "studio.reader.pause": "Pausar",
  "studio.reader.previousSentence": "Frase anterior",
  "studio.reader.nextSentence": "Próxima frase",
  "studio.reader.previousParagraph": "Parágrafo anterior",
  "studio.reader.nextParagraph": "Próximo parágrafo",
  "studio.reader.progress": "Posição no documento",
  "studio.reader.state.ready": "Pronto",
  "studio.reader.state.preparing": "Preparando a voz…",
  "studio.reader.state.playing": "Reproduzindo",
  "studio.reader.state.paused": "Pausado",
  "studio.reader.state.waiting": "Só um instante… A voz já vai continuar.",
  "studio.reader.state.ended": "Concluído",
  "studio.reader.state.error": "Parado",
  "studio.reader.endReached": "Você chegou ao fim.",
  "studio.reader.sentenceFailed":
    "Não foi possível ler esta frase. Sua posição está salva.",
  "studio.reader.skip": "Pular",
  "studio.reader.timeLeft.hours": "{hours} h {minutes} min restantes",
  "studio.reader.timeLeft.minutes.one": "{count} min restante",
  "studio.reader.timeLeft.minutes.other": "{count} min restantes",
  "studio.reader.timeLeft.soon": "Menos de um minuto restante",
  "studio.reader.speed": "Velocidade",
  "studio.reader.speedButton": "Velocidade e volume, {speed}",
  "studio.reader.slower": "Mais lento",
  "studio.reader.faster": "Mais rápido",
  "studio.reader.volume": "Volume",
  "studio.reader.sleep.title": "Timer de sono",
  "studio.reader.sleep.minutes": "Em {minutes} min",
  "studio.reader.sleep.chapter": "No fim do capítulo",
  "studio.reader.sleep.off": "Desativar o timer",
  "studio.reader.sleep.in.one": "Vai parar em {count} min",
  "studio.reader.sleep.in.other": "Vai parar em {count} min",
  "studio.reader.openReader": "Abrir {title}",
  "studio.reader.closeReader": "Parar e fechar",
  "studio.reader.exportFormat": "áudio",
  "studio.reader.exportHint":
    "Salva o documento inteiro como arquivo de áudio em Downloads",
  "studio.reader.exporting": "Salvando o áudio: {percent}",
  "studio.reader.exported": "Áudio salvo em Downloads",
  "studio.reader.exportedWithout.one":
    "Áudio salvo em Downloads. A voz não conseguiu dizer {count} frase: no lugar dela, há um silêncio.",
  "studio.reader.exportedWithout.other":
    "Áudio salvo em Downloads. A voz não conseguiu dizer {count} frases: no lugar delas, há silêncio.",
  "studio.reader.voices": "Vozes",
  "studio.reader.voiceButton": "Voz: {name}",
  "studio.reader.noVoice": "Sem voz",
  "studio.reader.voicesLoading": "Procurando as vozes deste computador…",
  "studio.reader.voicesNone": "Este computador não tem nenhuma voz de leitura.",
  "studio.reader.engine.natural": "Natural",
  "studio.reader.engine.system": "Sistema",
  "studio.reader.engine.online": "Online",
  "studio.reader.otherLanguage": "Outro",
  "studio.reader.documentLanguage": "Idioma deste documento",
  "studio.reader.languageUnknown": "Desconhecido",
  "studio.reader.listen": "Ouvir",
  "studio.reader.stop": "Parar",
  "studio.reader.sample": "Ouvir uma amostra de {name}",
  "studio.reader.stopSample": "Parar a amostra de {name}",
  "studio.reader.use": "Usar",
  "studio.reader.useVoice": "Usar {name}",
  "studio.reader.inUse": "Em uso",
  "studio.reader.download": "Baixar",
  "studio.reader.toDownload": "{size} para baixar",
  "studio.reader.downloadVoice": "Baixar {name}, {size}",
  "studio.reader.downloadThisVoice": "Baixar a voz",
  "studio.reader.downloading": "Baixando a voz: {done} de {total}",
  "studio.reader.voiceNotInstalled":
    "Nenhuma voz está pronta para este documento. Baixe uma voz ({size}) só uma vez e depois ouça offline.",
  "studio.reader.voiceMissing": "Nenhuma voz está pronta para este documento.",
  "studio.reader.voiceLanguageNone":
    "Nenhuma voz em {language} está instalada neste computador.",
  "studio.reader.voiceInstead": "Até lá, a voz {name} faz a leitura.",
  "studio.reader.addVoice": "Adicione uma nas opções de fala do seu sistema.",
  "studio.reader.addVoiceWindows":
    "Para adicionar uma, abra as Configurações do Windows e depois Hora e idioma > Fala > Gerenciar vozes > Adicionar vozes.",
  "studio.reader.otherVoice": "Escolher outra voz",
  "studio.reader.removeVoices": "Remover as vozes naturais",
  "studio.reader.confirmRemoveVoices":
    "Remover todas as vozes naturais deste computador? As vozes do seu sistema continuam instaladas.",
  "studio.reader.voiceCredit":
    "Vozes naturais: Kyutai Pocket TTS, CC BY 4.0 (creativecommons.org/licenses/by/4.0). A voz Alba é de Alba MacKenna, CC BY 4.0. Elas funcionam neste computador.",
  "studio.reader.voiceRules":
    "É proibido usar as vozes naturais para fins ilícitos, prejudiciais ou enganosos: imitar ou clonar a voz de uma pessoa sem o consentimento claro e lícito dela, espalhar informações falsas ou fake news, fazer ligações fraudulentas, apresentar um som gerado como gravação de pessoas ou acontecimentos reais, ou criar conteúdo difamatório, abusivo, discriminatório, de assédio ou de ódio, ou que invada a privacidade de alguém (huggingface.co/kyutai/pocket-tts).",
  "studio.reader.onlineVoices": "Vozes online",
  "studio.reader.onlineWarning":
    "Com uma voz online, o texto que ela lê sai deste dispositivo: ele é enviado ao OpenRouter.",
  "studio.reader.onlineNote": "Voz online: o texto sai deste dispositivo.",
  "studio.reader.chooseOnlineModel": "Escolher um modelo online",
  "studio.reader.onlineVoiceName": "Nome da voz, como indicado pelo modelo",
  "reader.problem.empty":
    "Este documento não tem texto para ler. Escolha outro.",
  "reader.problem.tooLarge":
    "Este documento é grande demais. Divida-o em arquivos menores ou cole a parte que você quer ouvir.",
  "reader.problem.unsupported":
    "Não é possível ler este tipo de arquivo. Escolha um arquivo de texto, Word, PDF ou EPUB.",
  "reader.problem.legacyWord":
    "Arquivos antigos do Word (.doc) não são compatíveis. Salve o documento como .docx e tente de novo.",
  "reader.problem.damaged":
    "Este arquivo está danificado ou incompleto. Consiga outra cópia dele e tente de novo.",
  "reader.problem.passwordNeeded":
    "Este arquivo é protegido por senha. Digite a senha para abri-lo.",
  "reader.problem.passwordWrong": "Esta não é a senha correta. Tente de novo.",
  "reader.problem.scannedPdf":
    "Este PDF contém imagens, não texto, por isso ainda não pode ser lido em voz alta. Escolha uma versão com texto.",
  "reader.problem.protected":
    "Este arquivo é protegido e não pode ser aberto aqui. Escolha uma cópia sem proteção.",
  "reader.problem.pdfUnavailable":
    "Não é possível abrir arquivos PDF neste sistema. Em vez disso, cole o texto.",
  "reader.problem.cancelled":
    "A importação foi cancelada. Escolha o arquivo de novo para recomeçar.",
  "reader.problem.noVoice":
    "Nenhuma voz deste computador fala o idioma deste documento. Escolha outra voz ou adicione uma ao seu sistema.",
  "reader.problem.badSpeech": "A voz enviou um áudio que não pode ser lido.",
  "reader.problem.sound": "Não foi possível reproduzir o som desta frase.",
  "reader.problem.exportVoice":
    "Não é possível exportar o áudio de uma voz online. Escolha uma voz deste computador.",
  "native.readerTooLong":
    "Este documento tem mais de 20 milhões de caracteres.",
  "native.readerTooManyBlocks":
    "Este documento tem mais de 500.000 parágrafos.",
  "native.readerLibraryFull":
    "Sua biblioteca já tem 500 documentos: exclua um antes de adicionar outro.",
  "native.readerTitle": "Escolha um título de 1 a 300 caracteres.",
  "native.readerNoText": "Este documento não tem texto para ler.",
  "native.readerLanguage": "Escolha um idioma válido.",
  "native.readerInvalid":
    "Não foi possível salvar este documento porque o conteúdo dele não é válido.",
  "native.readerPosition": "Esta posição não existe no documento.",
  "native.readerGone": "Este documento não está mais na sua biblioteca.",
  "native.readerDamaged":
    "Este documento está danificado e não pode ser aberto: importe-o de novo.",
  "native.readerNotSaved": "Não foi possível salvar este documento.",
  "native.readerNotOpened": "Não foi possível abrir este documento.",
  "native.readerNotListed": "Não foi possível listar seus documentos.",
  "native.readerNotDeleted": "Não foi possível excluir este documento.",
  "native.readerNotPurged":
    "Não foi possível excluir alguns documentos da sua biblioteca.",
  "native.readerVoiceGone":
    "Esta voz do sistema não está mais instalada. Escolha outra voz.",
  "native.readerCancelled": "A leitura foi cancelada.",
  "native.readerDownloadCancelled": "O download da voz foi cancelado.",
  "native.readerExportCancelled": "A exportação foi cancelada.",
  "native.readerDownloadRunning": "O download de uma voz já está em andamento.",
  "native.readerExportRunning": "Uma exportação já está em andamento.",
  "native.readerVoiceUnknown": "Esta voz não existe. Escolha outra voz.",
  "native.readerNotSaid":
    "Esta voz não conseguiu ler uma frase. Tente de novo ou escolha outra voz.",
  "native.readerVoiceLanguage":
    "Esta voz não consegue ler este idioma. Escolha outra voz.",
  "native.readerVoicesNotOffered":
    "As vozes naturais ainda não estão disponíveis.",
  "native.readerVoiceStopped": "A voz parou de funcionar. Tente de novo.",
  "native.readerTextTooLong":
    "Este texto é longo demais para ser lido de uma só vez.",
  "native.readerNothing": "Não há nada para ler neste texto.",
  "native.readerVoicesNotRemoved":
    "Não foi possível excluir as vozes baixadas.",
  "native.readerAudioNotSaved":
    "Não foi possível salvar o arquivo de áudio na pasta Downloads.",
  "native.readerVoiceNotInstalled":
    "Esta voz não está instalada. Baixe-a primeiro.",
  "native.readerVoiceDamaged":
    "Não foi possível carregar esta voz. Remova as vozes baixadas e baixe-as de novo.",
  "native.readerDownloadOffline":
    "Não foi possível acessar o servidor de download. Verifique a conexão com a internet e tente de novo.",
  "native.readerDownloadInterrupted":
    "O download foi interrompido. Tente de novo: ele continua de onde parou.",
  "native.readerVoiceFolder": "Pasta do modelo inválida",
  "native.readerDiskFull":
    "Não há espaço livre suficiente no disco para este download.",
  "native.readerSystemVoiceStart":
    "Não foi possível iniciar a voz local ({label}): {detail}",
  "native.readerSystemVoiceTimeout":
    "A voz local demorou demais para responder ({label}).",
  "native.readerSystemVoiceError": "A voz local falhou ({label}): {detail}",
  "native.readerSystemVoiceFailed": "A voz local falhou ({label}).",
  "native.readerSystemVoiceSound":
    "Não foi possível ler o áudio da voz local: {detail}",
  "studio.library.title": "Sua biblioteca de voz",
  "studio.library.searchLabel": "Buscar nas gravações salvas",
  "studio.library.searchPlaceholder": "Buscar nas suas gravações…",
  "studio.library.noMatch": "Nenhuma gravação encontrada",
  "studio.library.emptyTitle": "Um novo começo.",
  "studio.library.tryOther": "Tente outra palavra.",
  "studio.library.emptyBody":
    "Suas gravações aparecerão aqui depois que você ditar ou importar áudio no app para computador.",
  "studio.library.createFirst": "Criar sua primeira gravação",
  "studio.transcripts.import": "Importar transcrições",
  "studio.transcripts.import.effect":
    "Texto, Markdown, legendas (SRT, VTT) e JSON, do Sonolect e de outros apps",
  "studio.transcripts.preview": "Transcrições a adicionar",
  "studio.transcripts.files.one": "{count} arquivo",
  "studio.transcripts.files.other": "{count} arquivos",
  "studio.transcripts.found.one": "{count} transcrição",
  "studio.transcripts.found.other": "{count} transcrições",
  "studio.transcripts.add.one": "Adicionar {count} transcrição",
  "studio.transcripts.add.other": "Adicionar {count} transcrições",
  "studio.transcripts.added.one":
    "{count} transcrição adicionada à sua biblioteca.",
  "studio.transcripts.added.other":
    "{count} transcrições adicionadas à sua biblioteca.",
  "studio.transcripts.dateOfFile": "{date} (data do arquivo)",
  "studio.transcripts.speakers.one": "{count} falante",
  "studio.transcripts.speakers.other": "{count} falantes",
  "studio.transcripts.noTimes": "sem marcação de tempo",
  "studio.transcripts.problem.empty": "está vazio.",
  "studio.transcripts.problem.unknown":
    "não contém nenhuma transcrição que o Sonolect consiga ler.",
  "studio.transcripts.problem.long": "é longo demais para a biblioteca.",
  "studio.transcripts.problem.unreadable": "não pôde ser lido.",
  "studio.library.retryNeeded": "É preciso tentar de novo",
  "studio.library.savedOnDevice": "Salva no dispositivo",
  "studio.library.noTranscript": "Ainda não há transcrição.",
  "studio.library.openEditor": "Abrir no editor →",
  "studio.library.copyBlocked": "A cópia foi bloqueada.",
  "studio.library.transcribing": "Transcrevendo…",

  // Studio dictionary and snippets
  "studio.vocab.count.one": "{count} item · salvo neste computador",
  "studio.vocab.count.other": "{count} itens · salvos neste computador",
  "studio.vocab.deleteLabel": "Excluir {name}",
  "studio.vocab.empty": "Ainda não há itens. Adicione o primeiro acima.",
  "studio.vocab.save": "Salvar as alterações",
  "studio.vocab.cancelEdit": "Cancelar a edição",
  "studio.vocab.editLabel": "Editar {name}",
  "studio.vocab.search": "Buscar nesta lista",
  "studio.vocab.noMatch": "Nada corresponde à sua busca.",
  "studio.dictionary.subtitle":
    "Nomes, lugares e termos aos quais o reconhecimento de fala deve prestar atenção, e como escrevê-los.",
  "studio.dictionary.only": "Nomes, lugares e termos, e como escrevê-los.",
  "studio.dictionary.spokenLabel": "Muitas vezes entendido como (opcional)",
  "studio.dictionary.spokenPlaceholder": "O que aparece no lugar",
  "studio.dictionary.replacementLabel": "Palavra ou nome",
  "studio.dictionary.replacementPlaceholder": "Como deve ser escrito",
  "studio.dictionary.hint":
    "Em geral, a palavra basta. Se ainda aparecer outra coisa no lugar, edite o item e adicione-a.",
  "studio.dictionary.noListening":
    "Não é possível dizer ao modelo de fala em uso quais palavras esperar. Adicione o que aparece no lugar da sua palavra: o Sonolect vai substituir nos seus ditados. Nas gravações e nos arquivos, quem faz isso é “{clean}”, na página “{page}”.",
  "studio.dictionary.heardAs": "também quando ouve {forms}",
  "studio.dictionary.form": "“{form}”",
  "studio.dictionary.removeForm": "Remover “{form}”",
  "studio.dictionary.oneMoreForm": "Mais uma",
  "studio.dictionary.files":
    "Separe várias formas com uma vírgula. “Importar” também lê uma lista simples, uma tabela e os dicionários do Wispr Flow, do OpenFlow e do OpenWhispr.",
  "studio.dictionary.column.word": "O que escrever",
  "studio.dictionary.column.heard": "O que se ouve no lugar",
  "studio.dictionary.add": "Adicionar palavra",
  "studio.dictionary.listTitle": "Dicionário pessoal",
  "studio.snippets.subtitle":
    "Diga poucas palavras e obtenha um texto inteiro: um endereço, um link, uma resposta que você dá com frequência.",
  "studio.snippets.triggerLabel": "Quando você disser",
  "studio.snippets.triggerPlaceholder": "meu e-mail",
  "studio.snippets.bodyLabel": "Texto a inserir",
  "studio.snippets.bodyPlaceholder": "Seu texto reutilizável",
  "studio.snippets.add": "Adicionar texto pronto",
  "studio.snippets.listTitle": "Seus textos prontos",
  "studio.snippets.files":
    "“Importar” também lê os textos prontos do Wispr Flow e uma tabela com duas colunas.",
  "studio.snippets.column.trigger": "O que você diz",
  "studio.snippets.column.body": "O que é escrito",
  "studio.snippets.hint":
    "Escolha palavras que você não diria em outra situação: elas são substituídas sempre que você as disser. O texto entra exatamente como está escrito aqui.",
  "studio.spoken.title": "Diga enquanto dita",
  "studio.spoken.subtitle":
    "Funcionam em todos os ditados. Faça uma breve pausa antes e depois.",
  "studio.spoken.newLine": "“Nova linha”",
  "studio.spoken.newLine.effect": "Vai para a próxima linha",
  "studio.spoken.newParagraph": "“Novo parágrafo”",
  "studio.spoken.newParagraph.effect": "Deixa uma linha em branco",
  "studio.spoken.scratch": "“Apaga isso”",
  "studio.spoken.scratch.effect": "Remove a última frase",
  "studio.spoken.pressEnter": "“Aperte Enter”",
  "studio.spoken.pressEnter.effect":
    "Pressiona Enter quando você termina um ditado com estas palavras, para enviar uma mensagem, por exemplo. Em um terminal, isso executa o comando.",

  // Studio settings and privacy
  "studio.settings.whisperTitle": "Modelo de fala",
  "studio.settings.whisperMeta":
    "Whisper da OpenAI e Parakeet da NVIDIA, neste computador",
  "studio.settings.whisperPresetLabel": "Modelo recomendado",
  "studio.settings.whisperPresetBase": "Rápido: Base Q8_0 (82 MB)",
  "studio.settings.whisperPresetSmall":
    "Equilibrado: Small Q8_0 · FR / EN / AR (264 MB)",
  "studio.settings.whisperPresetTurbo":
    "Preciso: Large v3 Turbo Q5_0 · FR / EN / AR (574 MB)",
  "studio.settings.parakeetPreset": "Rápido e preciso: Parakeet v3 (416 MB)",
  "studio.settings.whisperUseInstalled": "Usar este modelo",
  "studio.settings.whisperSwitched": "Modelo de fala local alterado.",
  "studio.settings.modelInUse": "Modelo local em uso: {model}",
  "studio.settings.modelSlow":
    "No processador, este modelo leva vários segundos para cada frase. “{model}” responde em menos de um segundo.",
  "studio.speechModels.parakeetLimits":
    "Descobre o idioma sozinho: não é possível definir um. Não é possível dizer a ele quais palavras esperar, e muitas vezes ele escreve os números em francês por extenso. O seu dicionário e a opção “{digits}” corrigem isso depois: nos ditados, sozinhos; nas gravações e nos arquivos, com “{clean}”.",
  "studio.speechModels.parakeetCredit":
    "Criado pela NVIDIA, licença CC BY 4.0 (creativecommons.org/licenses/by/4.0). Convertido e reduzido pela ggml-org.",
  "studio.speechModels.unheard": "Não reconhece: {languages}.",
  "studio.speechModels.unheardInUse":
    "O modelo de fala em uso não reconhece: {languages}. Outro modelo reconhece.",
  "studio.speechModels.needsLarger":
    "O modelo de fala em uso comete muitos erros em: {languages}. Um maior comete bem menos.",
  "studio.speechModels.weak":
    "Mesmo os maiores modelos de fala cometem muitos erros em: {languages}.",
  "studio.speechModels.findsLanguage":
    "O modelo de fala em uso descobre o idioma sozinho. O que você escolher aqui só vale para o que é feito com o texto depois.",
  "studio.settings.graphicsLabel": "Transcrever com",
  "studio.settings.graphicsProcessor": "Somente o processador",
  "studio.settings.graphicsPreparing":
    "Carregando o modelo. Na primeira vez, isso pode levar 15 segundos.",
  "studio.settings.graphicsFailed":
    "Esta placa de vídeo não conseguiu executar o modelo, por isso o Sonolect usa o processador até ser iniciado de novo.",
  "studio.settings.graphicsNoRoom":
    "Esta placa de vídeo tem pouca memória livre para o modelo, por isso o Sonolect usa o processador. Ele tenta de novo antes de cada gravação.",
  "studio.settings.graphicsStopped":
    "A placa de vídeo interrompeu o mecanismo de fala duas vezes, por isso o Sonolect agora usa o processador.",
  "studio.settings.graphicsRetry": "Tentar de novo com a placa de vídeo",
  "studio.settings.graphicsRestart":
    "Para tentar de novo com a placa de vídeo, saia do Sonolect pelo ícone perto do relógio e abra-o outra vez.",
  "studio.settings.modelMissing":
    "Instale um modelo uma vez e dite sem conexão com a internet.",
  "studio.modelNow.title": "Na memória agora",
  "studio.modelNow.none":
    "Nenhum modelo de fala. O próximo ditado o carregará.",
  "studio.modelNow.loading": "{model}, sendo carregado.",
  "studio.modelNow.preparing":
    "A placa de vídeo está sendo preparada para {model}. Isso pode levar meio minuto e só é necessário uma vez.",
  "studio.modelNow.onCard": "{model}, na placa de vídeo",
  "studio.modelNow.onProcessor": "{model}, no processador",
  "studio.modelNow.free": "Liberar a memória",
  "studio.settings.downloading": "Baixando {progress}%",
  "studio.settings.install": "Instalar um modelo local",
  "studio.settings.modelDownloaded":
    "Modelo baixado e soma de verificação conferida. Você pode usá-lo offline.",
  "studio.settings.existingModel": "Usar um modelo existente",
  "studio.modelDownload.label": "Download do modelo “{model}”",
  "studio.modelDownload.amount": "{done} de {total}",
  "studio.modelDownload.paused": "Pausado: {amount}",
  "studio.modelDownload.waiting": "aguardando a conexão…",
  "studio.modelDownload.soon": "menos de um minuto restante",
  "studio.modelDownload.minutes.one": "cerca de {count} min restante",
  "studio.modelDownload.minutes.other": "cerca de {count} min restantes",
  "studio.modelDownload.pause": "Pausar",
  "studio.modelDownload.continue": "Continuar",
  "studio.modelDownload.cancel": "Cancelar",
  "studio.modelDownload.remove": "Excluir o modelo “{model}”",
  "studio.modelDownload.confirmRemove":
    "Excluir o modelo “{model}” deste computador? Isso libera {size}. Você pode baixá-lo de novo quando quiser.",
  "studio.modelDownload.removed": "O modelo “{model}” foi excluído.",
  "studio.modelDownload.ownKind": "Modelo de fala",
  "studio.modelDownload.ownHint":
    "Um arquivo de modelo Whisper ou Parakeet para whisper.cpp (.bin) que já está neste computador.",
  "studio.settings.interfaceLanguage": "Idioma da interface",
  "studio.settings.dictationLanguage": "Idioma do ditado",
  "studio.settings.languageAuto": "Detectar automaticamente",
  "studio.languages.well": "Bem reconhecidos",
  "studio.languages.poorly": "Com muitos erros",
  "studio.languages.barely": "Quase não reconhecidos",
  "studio.languages.unmeasured": "Não medidos",
  "studio.languages.find": "Buscar um idioma",
  "studio.languages.found.one": "{count} idioma encontrado",
  "studio.languages.found.other": "{count} idiomas encontrados",
  "studio.languages.notFound": "Nenhum idioma tem esse nome.",
  "studio.settings.modeHint":
    "“Somente local” impede o processamento online de áudio e texto. Consultar o catálogo de modelos e baixá-los são ações separadas.",
  "studio.settings.shortcutsTitle": "Atalhos do ditado",
  "studio.shortcuts.more": "Mais atalhos",
  "studio.settings.shortcutToggle": "Iniciar ou parar a gravação",
  "studio.settings.shortcutHold": "Segurar para falar",
  "studio.settings.shortcutNav": "Busca rápida",
  "studio.settings.shortcutCancel": "Cancelar o ditado",
  "studio.settings.shortcutChange": "Alterar",
  "studio.settings.shortcutCancelEdit": "Cancelar",
  "studio.settings.shortcutPressKeys": "Pressione as teclas…",
  "studio.settings.shortcutReset": "Restaurar os atalhos",
  "studio.settings.shortcutNeedModifier":
    "Inclua Ctrl/Cmd, Alt ou Shift (ou use uma tecla de função F1–F24).",
  "studio.settings.shortcutConflict":
    "Esse atalho já é usado para “{action}”. Escolha outra combinação de teclas.",
  "studio.settings.shortcutSaved": "Atalho alterado.",
  "studio.settings.shortcutResetDone": "Atalhos restaurados.",
  "studio.settings.bubbleTitle": "Balão de ditado",
  "studio.settings.bubbleHint":
    "Pressione {toggle} (ou segure {hold}) em qualquer app. Um balão flutuante mostra que o Sonolect está ouvindo, e depois suas palavras são coladas onde está o cursor. Clique no balão para começar ou parar, {cancel} para cancelar, ou clique com o botão direito para abrir o menu.",
  "studio.settings.bubbleShow": "Mostrar o balão",
  "studio.settings.bubbleAlways": "Sempre (pequeno quando parado)",
  "studio.settings.bubbleDictating": "Só durante o ditado",
  "studio.settings.bubbleOff": "Desativado",
  "studio.settings.bubbleText": "Palavras enquanto você fala",
  "studio.settings.bubbleTextOff": "Não mostrar",
  "studio.settings.bubbleTextLine": "Uma linha",
  "studio.settings.bubbleTextPanel": "Três linhas",
  "studio.settings.bubbleTextHint":
    "Com uma placa de vídeo, ou com o modelo “{model}”, as palavras aparecem cerca de um segundo depois de ditas. Senão, aparecem a cada pausa.",
  "studio.settings.storageHint":
    "As gravações podem durar até quatro horas e ficam salvas neste dispositivo pelo tempo escolhido acima. As chaves de API ficam no Gerenciador de Credenciais do Windows.",
  "studio.settings.previewNotice":
    "Esta é a prévia no navegador. A instalação de modelos e o reconhecimento local funcionam no app para computador do Sonolect.",
  "studio.privacy.title": "Gravações salvas",
  "studio.privacy.everything": "Excluir tudo",
  "studio.privacy.subtitle":
    "Em “Somente local”, gravações e transcrições nunca saem deste dispositivo.",
  "studio.privacy.keep": "Manter as gravações",
  "studio.privacy.deleteAll": "Excluir todos os meus dados",
  "studio.privacy.deleting": "Excluindo…",
  "studio.privacy.deleteAllHint":
    "Exclui gravações, transcrições, o que está na lixeira, os números de Estatísticas, seu dicionário e seus textos prontos, os documentos que você ouve, chaves de API salvas e configurações. Os modelos de fala e as vozes de leitura baixados são mantidos.",
  "studio.privacy.confirmDeleteAll":
    "Excluir deste dispositivo todas as suas gravações e transcrições, o que está na lixeira, os números de Estatísticas, o dicionário, os textos prontos, os documentos para ouvir, as chaves de API salvas e as configurações? Isso não pode ser desfeito.",
  "studio.privacy.partialFailure":
    "Não foi possível excluir alguns dados: {problems}",
  "studio.privacy.keptForever":
    "As gravações são mantidas até você excluí-las.",
  "studio.privacy.savedPreview": "Salvo. Vale no app para computador.",
  "studio.privacy.savedDeleted.one":
    "Salvo. {count} gravação com mais de {period} foi excluída.",
  "studio.privacy.savedDeleted.other":
    "Salvo. {count} gravações com mais de {period} foram excluídas.",
  "studio.privacy.savedAuto":
    "Salvo. Gravações com mais de {period} são excluídas automaticamente.",
  "studio.privacy.sound": "Manter o áudio",
  "studio.privacy.soundAsText": "Tanto quanto o texto",
  "studio.privacy.soundStays": "O áudio fica tanto quanto o texto.",
  "studio.privacy.soundSaved":
    "Salvo. Gravações com mais de {period} mantêm só o texto.",
  "studio.privacy.confirmSound.one":
    "Manter o áudio por {period}? {count} gravação mais antiga perde o áudio agora e mantém o texto. Isso não pode ser desfeito.",
  "studio.privacy.confirmSound.other":
    "Manter o áudio por {period}? {count} gravações mais antigas perdem o áudio agora e mantêm o texto. Isso não pode ser desfeito.",
  "studio.privacy.confirmSoundUnknown":
    "Manter o áudio por {period}? As gravações mais antigas perdem o áudio agora e mantêm o texto. Isso não pode ser desfeito.",
  "studio.privacy.confirmRetention.one":
    "Manter as gravações por {period}? Isso exclui agora deste dispositivo {count} gravação mais antiga. Isso não pode ser desfeito.",
  "studio.privacy.confirmRetention.other":
    "Manter as gravações por {period}? Isso exclui agora deste dispositivo {count} gravações mais antigas. Isso não pode ser desfeito.",
  "studio.privacy.confirmRetentionUnknown":
    "Manter as gravações por {period}? As mais antigas são excluídas agora deste dispositivo. Isso não pode ser desfeito.",
  "studio.retention.forever": "Até eu excluir",
  "studio.retention.days.one": "{count} dia",
  "studio.retention.days.other": "{count} dias",

  // Note sync between devices
  "studio.sync.title": "Sincronização entre dispositivos",
  "studio.sync.subtitle":
    "Suas notas em todos os seus dispositivos, com criptografia de ponta a ponta: o servidor de sincronização as guarda, mas não consegue lê-las.",
  "studio.sync.server": "Servidor de sincronização: {server}",
  "studio.sync.audioStays":
    "As gravações ficam no dispositivo que as fez. Só as notas são sincronizadas.",
  "studio.sync.offState": "A sincronização está desativada.",
  "studio.sync.onState": "A sincronização está ativada.",
  "studio.sync.turnOn": "Ativar a sincronização",
  "studio.sync.turningOn": "Ativando…",
  "studio.sync.join": "Entrar com um código",
  "studio.sync.joinLabel": "Código de sincronização do seu outro dispositivo",
  "studio.sync.joinSubmit": "Entrar",
  "studio.sync.joining": "Entrando…",
  "studio.sync.cancel": "Cancelar",
  "studio.sync.warning":
    "Ao entrar, você compartilha todas as notas com quem tiver este código.",
  "studio.sync.lastSync": "Última sincronização: {time}.",
  "studio.sync.neverSynced": "Ainda não sincronizado.",
  "studio.sync.syncing": "Sincronizando…",
  "studio.sync.syncNow": "Sincronizar agora",
  "studio.sync.showCode": "Mostrar o código",
  "studio.sync.hideCode": "Ocultar o código",
  "studio.sync.codeHint":
    "No celular, escaneie este código QR com o Sonolect (Settings, Sync, Scan code), não com o app da câmera. Em outro computador, escolha “Entrar com um código” e digite o código.",
  "studio.sync.codeLabel": "Código de sincronização",
  "studio.sync.qrLabel": "Código QR para entrar nesta sincronização",
  "studio.sync.turnOff": "Desativar a sincronização",
  "studio.sync.turnOffQuestion": "Desativar a sincronização neste dispositivo?",
  "studio.sync.keepServer": "Manter a cópia no servidor",
  "studio.sync.keepServerHint":
    "Seus outros dispositivos continuam sincronizando. Este pode entrar de novo com o código.",
  "studio.sync.deleteServer": "Excluir a cópia no servidor",
  "studio.sync.deleteServerHint":
    "Seus outros dispositivos veem “Esta sincronização foi excluída” e a desativam. Cada dispositivo mantém suas notas.",
  "studio.sync.turningOff": "Desativando…",
  "studio.sync.notesKept": "Suas notas ficam neste dispositivo.",
  "studio.sync.error.unauthorized":
    "O servidor não aceita esta chave de sincronização.",
  "studio.sync.error.deleted": "Esta sincronização foi excluída.",
  "studio.sync.error.tooLarge":
    "Uma nota é grande demais para ser sincronizada.",
  "studio.sync.error.server": "A sincronização não está disponível no momento.",
  "studio.sync.error.offline":
    "Offline. As notas serão sincronizadas quando você voltar a ficar online.",
  "studio.sync.notice.quota":
    "O espaço de sincronização está cheio. Exclua notas para sincronizar outras.",
  "studio.sync.notice.newerSchema":
    "Atualize o Sonolect para sincronizar todas as notas.",
  "studio.sync.pairing.invalid":
    "Este não é um código de sincronização do Sonolect.",
  "studio.sync.pairing.version": "Atualize o Sonolect para usar este código.",
  "studio.sync.pairing.length": "Confira o código: ele tem 56 caracteres.",
  "studio.sync.pairing.typo": "Há um caractere errado.",
  "studio.sync.preview": "A sincronização funciona no app instalado.",
  "studio.sync.deleteAllHint":
    "A sincronização também é desativada neste dispositivo.",
  "studio.sync.deleteAllServer":
    "A sincronização está ativada. Excluir também a cópia das suas notas no servidor? Com OK, ela é excluída: seus outros dispositivos desativam a sincronização e mantêm as notas deles. Com Cancelar, ela continua disponível para eles.",

  // Studio models and providers
  "studio.task.stt": "Voz em texto",
  "studio.task.tts": "Texto em voz",
  "studio.task.text": "Edição de texto",
  "studio.models.tabProviders": "Serviços na internet",
  "studio.models.where": "Quem ouve seus ditados",
  "studio.models.onlineEdit": "Edição na internet, na página Transcrever",
  "studio.models.provider": "Provedor",
  "studio.models.providerFor": "Provedor para {task}",
  "studio.models.model": "Modelo",
  "studio.models.modelFor": "Modelo para {task}",
  "studio.models.localHint":
    "O modelo de fala instalado funciona neste computador.",
  "studio.models.localTtsHint":
    "A síntese de voz do seu sistema operacional funciona offline neste computador.",
  "studio.models.choose": "Escolher um modelo compatível",
  "studio.models.savedSelection": "{model} · escolha salva",
  "studio.models.loading": "Carregando os modelos…",
  "studio.models.loadCatalog": "Carregar o catálogo atual",
  "studio.models.catalogHint.stt":
    "Carregue o catálogo atual para ver os modelos que transformam voz em texto. Nenhum áudio ou texto é enviado ao carregar os modelos.",
  "studio.models.catalogHint.tts":
    "Carregue o catálogo atual para ver os modelos que transformam texto em voz. Nenhum áudio ou texto é enviado ao carregar os modelos.",
  "studio.models.catalogHint.text":
    "Carregue o catálogo atual para ver os modelos que editam texto. Nenhum áudio ou texto é enviado ao carregar os modelos.",
  "studio.models.routerTagline": "Uma chave, muitos modelos de fala",
  "studio.models.zenTagline": "Modelos para editar textos com cuidado",
  "studio.models.keySaved": "Chave salva",
  "studio.models.noKey": "Nenhuma chave salva",
  "studio.models.noSpeech": "Sem modelos de fala próprios",
  "studio.models.apiKey": "Chave de API",
  "studio.models.replaceKey":
    "Cole uma nova chave para substituir a que está salva",
  "studio.models.pasteKey": "Cole sua chave {provider}",
  "studio.models.saveKey": "Salvar a chave",
  "studio.models.keyNote":
    "Fica no Gerenciador de Credenciais do Windows. Nunca nas preferências do navegador.",
  "studio.models.browse": "Ver os modelos",
  "studio.models.removeKey": "Remover a chave salva",
  "studio.models.previewNotice":
    "Prévia no navegador. O reconhecimento local funciona no app para computador do Sonolect. Por enquanto, só é possível salvar chaves de API para modelos online no app para Windows.",
  "studio.models.localTitle": "Prefere manter tudo no computador?",
  "studio.models.localBody":
    "O modelo de fala funciona no seu computador. Sem chave de API. Sem conta. Sem envio de áudio.",
  "studio.models.manageLocal": "Gerenciar o modelo local",
  "studio.models.controlTitle": "Você sempre decide",
  "studio.models.controlBody":
    "Adicionar uma chave não muda o modo de processamento. Áudio e texto só vão para a internet quando você escolhe o processamento na nuvem.",
  "studio.models.workflowBody": "Cada tarefa pode usar um modelo diferente.",
  "studio.models.privateDefault": "Privado desde o início",
  "studio.models.filtered":
    "Os modelos são filtrados pelos recursos que o provedor publica.",
  "studio.models.zenNotice":
    "O OpenCode Zen está disponível para editar textos. No momento, a API pública dele não indica modelos de fala próprios.",
  "studio.speechModel.hint":
    "Transforma em texto o que você diz. Neste computador, nada sai daqui. Um serviço de fala exige uma chave sua.",
  "studio.speechModel.another": "Outro modelo…",
  "studio.speechModel.name": "Nome do modelo",
  "studio.speechModel.address.hint":
    "Qualquer servidor que receba gravações do mesmo modo que a OpenAI. O Speaches costuma estar em http://127.0.0.1:8000. Com “Somente local”, só este computador é permitido.",
  "studio.speechModel.serverKey": "Chave de API, se o servidor pedir uma",
  "studio.speechModel.looking": "Procurando seu servidor…",
  "studio.speechModel.running": "Funcionando em {address}.",
  "studio.speechModel.namesNoModels":
    "Funcionando em {address}. Ele não lista seus modelos: digite o nome de um.",
  "studio.speechModel.staysHere":
    "Este servidor funciona neste computador: o que você diz não sai dele.",
  "studio.speechModel.sent":
    "Suas gravações são enviadas para {provider}, junto com as palavras do seu dicionário, para que os nomes sejam escritos corretamente.",
  "studio.speechModel.sentToServer":
    "Suas gravações são enviadas para este servidor, junto com as palavras do seu dicionário, para que os nomes sejam escritos corretamente.",
  "studio.speechModel.noTraining":
    "Pedimos ao Deepgram que não treine seus modelos com elas.",
  "studio.speechModel.blocked":
    "“Somente local” está selecionado, por isso nada é enviado e este serviço não é usado. Quem trabalha é o seu modelo local.",
  "studio.speechModel.unencrypted":
    "A conexão com este servidor não é criptografada: outras pessoas na sua rede poderiam ouvir suas gravações e ler a chave dele, se houver uma.",
  "studio.speechModel.takesOver":
    "Se ele não responder, seu modelo local assume e o Sonolect avisa você.",
  "studio.speechModel.cannotTakeOver":
    "Se ele não responder, seu modelo local não pode assumir, porque não reconhece: {languages}.",
  "studio.speechModel.nobodyTakesOver":
    "Ainda não há um modelo local. Com um, o ditado continua quando este serviço não responde.",
  "studio.speechModel.test": "Testar",
  "studio.speechModel.test.hint":
    "Envia um segundo de uma voz artificial que vem com o Sonolect.",
  "studio.speechModel.testing": "Aguardando a resposta…",
  "studio.speechModel.works": "Funciona. A resposta levou {time}.",
  "studio.speechModel.services": "Só para voz em texto",
  "studio.speechModel.services.hint":
    "Salve uma chave aqui e depois escolha o serviço em “Voz em texto”.",
  "provider.name.local": "Neste computador",
  "provider.name.localTts": "Voz local do sistema",
  "provider.name.server": "Seu próprio servidor",
  "provider.previewOnly":
    "Esta janela é uma prévia no navegador. O reconhecimento local funciona no app para computador do Sonolect. Por enquanto, as chaves de API salvas só funcionam no app para Windows.",
  "provider.cloudRequired":
    "Escolha o processamento na nuvem antes de enviar áudio ou texto pela internet.",
  "provider.cloudCancelled": "O processamento na nuvem foi cancelado.",
  "provider.selectStt": "Escolha um modelo de fala em “Modelos e vozes”.",
  "provider.selectTts":
    "Selecione primeiro um modelo de texto em voz do OpenRouter.",
  "provider.selectText":
    "Selecione um modelo de edição de texto em “Modelos e vozes”.",
  "provider.modelsLoaded.one":
    "{count} modelo compatível carregado de {provider}.",
  "provider.modelsLoaded.other":
    "{count} modelos compatíveis carregados de {provider}.",
  "provider.taskModelsLoaded.one":
    "{count} modelo para {task} carregado de {provider}.",
  "provider.taskModelsLoaded.other":
    "{count} modelos para {task} carregados de {provider}.",
  "provider.keySaved":
    "A chave {provider} foi salva no Gerenciador de Credenciais do Windows. Nada foi cobrado e nenhuma solicitação de teste foi feita.",
  "provider.keyRemoved": "Chave salva removida.",

  // Capture and transcription status
  "voice.localOnly": "Somente local: o processamento na nuvem está desativado.",
  "voice.localWhisper": "Transcrito neste dispositivo.",
  "voice.onlineModel": "Transcrito com o modelo online que você escolheu.",
  "voice.sentForTranscription":
    "Gravação enviada ao Sonolect para transcrição.",
  "voice.cloudPolish": "Transcrição na nuvem e revisão com o Gemini.",
  "voice.jobFailed": "O processamento do áudio no servidor falhou ({status})",
  "voice.transcribeFailed": "A transcrição na nuvem falhou ({status})",
  "voice.polishFailed": "A revisão na nuvem falhou ({status})",
  "voice.uploadFailed": "O envio do áudio ao servidor falhou ({status})",
  "audio.invalidFormat": "Formato de áudio inválido.",
  "audio.tooLong": "As gravações podem ter no máximo três minutos.",
  "audio.invalidSamples": "O áudio contém amostras inválidas.",
  "voice.localUnavailableApp":
    "A transcrição local não está disponível. Confira o modelo instalado nas configurações. Nenhum áudio foi enviado.",
  "voice.localUnavailablePreview":
    "A prévia no navegador não pode transcrever fala. Use o app para computador do Sonolect. Esta gravação não foi salva nem enviada.",
  "voice.previewCannotTranscribe":
    "A prévia no navegador não pode transcrever fala. Use o app para computador do Sonolect para gravar e transcrever. Nada foi gravado nem enviado.",
  "voice.notConfigured":
    "A transcrição online não está configurada. Sua gravação ficou neste dispositivo.",
  "voice.unreachable":
    "Não foi possível acessar o Sonolect, por isso sua gravação ficou neste dispositivo.",
  "voice.unreachableBecause":
    "Não foi possível acessar o Sonolect, por isso sua gravação ficou neste dispositivo ({reason}).",
  "studio.keys.shift": "Shift",
  "studio.keys.esc": "Esc",
  // Dictation bubble (the floating pill, in its own window)
  "bubble.start": "Começar a ditar ({hotkey})",
  "bubble.idleTitle":
    "Clique ou pressione {hotkey} para ditar. Clique com o botão direito para abrir o menu.",
  "bubble.dictate": "Ditar",
  "bubble.cancel": "Cancelar o ditado",
  "bubble.dismiss": "Fechar",
  "bubble.cancelTitle": "Cancelar ({key})",
  "bubble.stop": "Parar e colar",
  "bubble.phase.idle": "Pronto",
  "bubble.phase.listening": "Ouvindo",
  "bubble.phase.transcribing": "Transcrevendo",
  "bubble.phase.inserted": "Colado",
  "bubble.phase.copied": "Copiado",
  "bubble.phase.error": "Não foi possível ditar",
  "bubble.queued": "Continue: o próximo ditado vem depois deste.",
  "bubble.ask": "Faça sua pergunta.",
  "bubble.secret": "Campo de senha: nada é guardado.",
  "bubble.secret.done": "Nada foi guardado.",
  "bubble.secret.partly": "Falta uma parte. Nada foi guardado.",
  "bubble.secret.translated":
    "Campo de senha: o texto estava traduzido e não foi colado. Diga de novo nesse campo.",
  "bubble.askedNext": "Sua pergunta vem logo depois deste ditado.",
  "bubble.copiedDetail": "Copiado. Pressione {key} para colar.",
  "bubble.pasteFailed":
    "Não foi possível colar. Suas palavras estão salvas no Sonolect.",
  "bubble.error.generic": "Algo deu errado.",
  "bubble.error.micUnavailable": "Nenhum microfone encontrado.",
  "bubble.error.micPermissionDenied": "O acesso ao microfone foi negado.",
  "bubble.error.mediaRecorderUnsupported": "Não é possível gravar aqui.",
  "bubble.error.recordingError": "A gravação parou inesperadamente.",
  "bubble.error.sendFailed": "A transcrição falhou.",
  "studio.privacy.problemRecordings": "Gravações: {reason}",
  "studio.privacy.problemSettings": "Configurações: {reason}",
  "studio.privacy.problemSync": "Sincronização: {reason}",
  "studio.privacy.problemKey": "Chave de API ({provider}): {reason}",
  "notice.noModel": "Ainda não há um modelo de fala. Baixe um e depois dite.",
  "notice.noOnlineModel":
    "Nenhum modelo de fala online foi escolhido. Escolha um ou dite neste computador.",
  "notice.otherLanguage":
    "O modelo de fala em uso não reconhece o idioma escolhido. Escolha outro modelo ou outro idioma.",
  "notice.micBlocked":
    "O Sonolect não tem permissão para usar o microfone. Permita nas configurações de privacidade do sistema.",
  "notice.micMissing":
    "Nenhum microfone foi encontrado. Conecte um ou escolha outro.",
  "notice.micBusy": "O microfone não abre. Talvez outro app esteja usando-o.",
  "notice.micAsks": "Permita o microfone na janela do Sonolect e depois fale.",
  "notice.micOther":
    "O microfone de sempre não está conectado. Gravando com “{name}”.",
  "notice.muted": "O microfone não capta nenhum som. Ele está no mudo?",
  "notice.silent":
    "Não se ouve nenhuma voz. Fale mais perto ou confira o microfone.",
  "notice.unplugged": "O microfone parou. O que você disse antes foi mantido.",
  "notice.slept":
    "O computador entrou em suspensão, por isso o ditado terminou ali.",
  "notice.sleptRecording":
    "O computador entrou em suspensão, por isso a gravação terminou ali.",
  "notice.endsSoon": "Este ditado termina em um minuto.",
  "notice.stoppedSilence": "Parado: ninguém falava havia algum tempo.",
  "notice.stoppedLength": "Parado: o ditado atingiu o tempo máximo.",
  "notice.partMissing":
    "Não foi possível transcrever uma parte. A gravação está na biblioteca: tente de novo por lá.",
  "notice.tookOver":
    "O serviço de fala não respondeu. Seu modelo local assumiu.",
  "notice.keyRefused":
    "O serviço de fala recusou sua chave. A gravação está na biblioteca.",
  "notice.questionFirst":
    "Primeiro vem sua pergunta. Dite de novo depois dela.",
  "notice.action.checkKey": "Conferir a chave",
  "notice.action.getModel": "Obter um modelo",
  "notice.action.chooseOnlineModel": "Escolher um modelo",
  "notice.action.openMicSettings": "Abrir as configurações do sistema",
  "notice.action.chooseMicrophone": "Escolher um microfone",
  "notice.action.goOn": "Continuar",
  "notice.action.openLibrary": "Abrir a biblioteca",
  "studio.nav.calls": "Chamadas",
  "studio.call.title": "Gravar uma chamada",
  "studio.call.subtitle":
    "O que você diz e o que os outros dizem, em uma só nota, com quem disse o quê.",
  "studio.call.you": "Você",
  "studio.call.others": "Os outros",
  "studio.call.start": "Começar a gravar",
  "studio.call.starting": "Preparando…",
  "studio.call.howTo":
    "Entre na chamada em qualquer app e depois comece aqui. A chamada precisa tocar neste computador, com fone de ouvido ou alto-falantes. Com fone de ouvido, os dois lados se separam melhor.",
  "studio.call.fromMicrophone": "Seu microfone",
  "studio.call.fromComputer": "O som deste computador",
  "studio.call.limit": "A gravação termina sozinha depois de {time}.",
  "studio.call.stays": "A chamada é gravada e transcrita neste computador.",
  "studio.call.goesOnline":
    "Os dois lados são enviados para {name} para a transcrição.",
  "studio.call.settings": "Configurações das chamadas",
  "studio.call.preview":
    "As chamadas são gravadas no app Sonolect, não nesta prévia.",
  "studio.call.onMac":
    "No Mac, o som do computador precisa do ffmpeg e do driver gratuito BlackHole. Sem eles, só o seu lado é gravado.",
  "studio.call.onLinux":
    "No Linux, o som do computador precisa dos programas pactl e parec, para PulseAudio ou PipeWire. Sem eles, só o seu lado é gravado.",
  "studio.call.noComputerSound":
    "Não é possível gravar o som deste computador agora. Só o seu lado é gravado.",
  "studio.call.agreeTitle": "Os outros sabem?",
  "studio.call.agreeBody":
    "Em muitos lugares, todos precisam concordar antes que uma chamada seja gravada. Avise os outros primeiro. O Sonolect diz isso só desta vez.",
  "studio.call.agreeStart": "Eles sabem, começar",
  "studio.call.ready": "Pronto",
  "studio.call.recording": "Gravando",
  "studio.call.stop": "Parar a gravação",
  "studio.call.discard": "Descartar",
  "studio.call.discardAsk":
    "Descartar esta chamada? O som, o texto e as notas são excluídos para sempre.",
  "studio.call.discardNot": "Manter",
  "studio.call.level": "Volume: {name}",
  "studio.call.muteHint":
    "Ficar no mudo na chamada não tira a sua voz desta gravação.",
  "studio.call.asideHint":
    "O que você ditar em outro aplicativo ou perguntar ao assistente nesse meio-tempo não é gravado na chamada.",
  "studio.call.aside":
    "Você está falando com o Sonolect. Até você terminar de falar, a chamada não grava a sua voz.",
  "studio.call.textTitle": "O que está sendo dito",
  "studio.call.textAfter": "O que foi dito",
  "studio.call.textEmpty":
    "O texto aparece aqui alguns segundos depois que alguém fala.",
  "studio.call.newest": "Ir para o mais recente",
  "studio.call.notes": "Minhas notas",
  "studio.call.notesHint": "Salvas com a chamada enquanto você escreve.",
  "studio.call.notesPlaceholder": "Decisões, nomes, próximos passos…",
  "studio.call.quiet": "Ninguém fala há um minuto. A chamada terminou?",
  "studio.call.goesOn": "Continuar gravando",
  "studio.call.endsSoon.one":
    "A gravação termina em um minuto, no limite que você escolheu.",
  "studio.call.endsSoon.other":
    "A gravação termina em {count} minutos, no limite que você escolheu.",
  "studio.call.tryAgain": "Tentar de novo",
  "studio.call.mic.blocked":
    "O Sonolect não tem permissão para usar o microfone. Permita nas configurações do sistema e tente de novo.",
  "studio.call.mic.missing":
    "Nenhum microfone está conectado. Conecte um e ele será usado na hora.",
  "studio.call.mic.busy":
    "Outro app está ocupando o microfone. O Sonolect continua tentando.",
  "studio.call.mic.gone":
    "O microfone foi desconectado. O Sonolect procura outro.",
  "studio.call.mic.muted":
    "O microfone está desligado. Confira o botão do fone de ouvido ou as configurações do sistema.",
  "studio.call.mic.failed":
    "Nada chega do microfone. O Sonolect continua tentando.",
  "studio.call.mic.othersGoOn": "Os outros estão sendo gravados.",
  "studio.call.mic.never":
    "Ainda não chegou nada do seu microfone. Ele está no mudo?",
  "studio.call.mic.stopped":
    "Faz um tempo que nada chega do seu microfone. Se você falou, confira se ele não está no mudo.",
  "studio.call.computer.never":
    "Nenhum som tocou neste computador ainda. Confira se a chamada toca aqui, e não em um telefone.",
  "studio.call.computer.stopped":
    "Faz um tempo que não se ouvem os outros. Se eles estiverem falando, confira onde a chamada toca.",
  "studio.call.computer.problem":
    "Os outros não estão sendo gravados agora. {reason}",
  "studio.call.finishing": "Transcrevendo as últimas palavras…",
  "studio.call.doNotWait": "Não esperar",
  "studio.call.doNotWaitHint":
    "A chamada é mantida de qualquer forma. A biblioteca pode transcrever o resto mais tarde.",
  "studio.call.saved": "A chamada foi salva",
  "studio.call.full": "A gravação chegou ao limite que você escolheu.",
  "studio.call.nobody":
    "Não se ouviu ninguém nesta chamada. O som está na biblioteca.",
  "studio.call.notWritten":
    "O texto desta chamada ainda não está pronto. O som está salvo: abra a biblioteca e escolha “{action}”.",
  "studio.call.again": "Nova chamada",
  "studio.call.openLibrary": "Abrir a biblioteca",
  "studio.call.voicesOffer":
    "O Sonolect pode distinguir as vozes dos outros. É preciso um modelo de {size}, uma única vez, e tudo acontece neste computador.",
  "studio.call.voicesGet": "Baixar",
  "studio.call.voicesDownloading": "Baixando o modelo… {percent}%",
  "studio.call.voicesListening": "Distinguindo as vozes dos outros… {percent}%",
  "studio.call.voicesFound.one": "Uma só voz foi ouvida do lado dos outros.",
  "studio.call.voicesFound.other":
    "{count} vozes foram ouvidas do lado dos outros.",
  "studio.call.voicesNone":
    "Não foi possível distinguir nenhuma voz do lado dos outros.",
  "studio.call.summaryNotes": "Incluir minhas notas",
  "studio.call.summaryNotes.effect": "O modelo de texto também as lê.",
  "studio.call.summaryNotes.away":
    "O modelo de texto escolhido não está neste computador. Suas notas são então enviadas a ele com a transcrição.",
  "studio.call.voicesInEditor":
    "As vozes dos outros ganharam nomes na nota aberta no editor. Salve-a lá para mantê-los.",
  "studio.call.event": "Da sua agenda: {title}, das {from} às {to}",
  "studio.call.event.label": "Da sua agenda",
  "studio.call.event.choice": "{title}, das {from} às {to}",
  "studio.call.event.none": "Nenhum evento",
  "studio.call.event.unused":
    "Na sua agenda neste horário: {title}, das {from} às {to}",
  "studio.call.event.use": "Usar",
  "studio.call.event.remove": "Não usar",
  "studio.call.names": "Quem é quem?",
  "studio.call.names.invited":
    "As pessoas do evento da sua agenda são sugeridas. Só você sabe de quem é cada voz.",
  "studio.call.recent": "Suas últimas chamadas",
  "studio.call.untitled": "Chamada",
  "studio.callSettings.title": "Chamadas",
  "studio.callSettings.longest": "Encerrar uma chamada depois de",
  "studio.callSettings.longest.effect":
    "Uma gravação esquecida termina assim sozinha. A chamada é mantida.",
  "studio.callSettings.reminder":
    "Perguntar se quer gravar quando uma chamada começa",
  "studio.callSettings.reminder.effect":
    "Quando outro app usa o microfone por alguns segundos, o balão pergunta. Nada é gravado antes de você dizer que sim.",
  "studio.words.calls":
    "reunião, conferência, videochamada, ligação, Teams, Zoom, Meet, os dois lados, participantes",
  "studio.calendar.title": "Sua agenda",
  "studio.calendar.hint":
    "Quando uma chamada começa, o Sonolect procura o evento dela na sua agenda. A chamada recebe o título, e as pessoas convidadas são sugeridas como nomes para as vozes. Nada é alterado na agenda.",
  "studio.calendar.kind": "Agendas",
  "studio.calendar.choose": "Escolher um arquivo de agenda",
  "studio.calendar.file.used":
    "É lido quando uma chamada começa. Uma agenda exportada fica como estava naquele dia.",
  "studio.calendar.file.gone":
    "Este arquivo não está mais lá. Escolha-o de novo.",
  "studio.calendar.address": "Ou o endereço privado da sua agenda",
  "studio.calendar.address.placeholder": "https://…",
  "studio.calendar.address.use": "Usar este endereço",
  "studio.calendar.address.asking": "Lendo…",
  "studio.calendar.address.used": "É lido online quando uma chamada começa.",
  "studio.calendar.address.waits":
    "“Somente local” está ativado, então este endereço não é lido. Um arquivo de agenda seria.",
  "studio.calendar.address.secret":
    "Quem tem este endereço pode ler a sua agenda. Ele fica no cofre de chaves do seu sistema.",
  "studio.calendar.remove": "Parar de usar",
  "studio.calendar.where": "Onde encontrar o endereço",
  "studio.calendar.where.google":
    "Google Agenda: nas configurações, escolha a sua agenda, depois “Integrar agenda” e “Endereço secreto no formato iCal”.",
  "studio.calendar.where.outlook":
    "Outlook na web: nas configurações, escolha “Calendário”, “Calendários compartilhados” e “Publicar um calendário”, e copie o link ICS. Algumas empresas não permitem isso.",
  "studio.calendar.where.apple":
    "Apple, em iCloud.com: abra as informações do seu calendário, ative “Calendário Público” e copie o endereço.",
  "studio.words.calendar":
    "ics, iCal, Google Agenda, Outlook, Apple, iCloud, calendário, compromissos, eventos, título, nomes, convidados",
  "studio.tray.recordCall": "Gravar uma chamada",
  "studio.tray.stopCall": "Parar a gravação da chamada",
  "studio.tray.inCall": "Sonolect: gravando uma chamada",
  "studio.shortcuts.recordCall.what":
    "Começa a gravação de uma chamada e a encerra.",
  "studio.shortcuts.nextLanguage": "Próximo idioma de ditado",
  "studio.shortcuts.notesWindow.what":
    "Abre suas notas em uma janela pequena, ou a fecha de novo.",
  "studio.shortcuts.nextLanguage.what":
    "Percorre os seus idiomas e mostra o novo. Vale a partir do próximo ditado.",
  "bubble.phase.language": "Idioma do ditado",
  "bubble.language.now": "Idioma do ditado: {language}",
  "bubble.language.next": "A partir do próximo ditado: {language}",
  "bubble.language.none": "Escolha primeiro os seus idiomas nas configurações.",
  "bubble.phase.call": "Chamada",
  "bubble.phase.callEnding": "Transcrevendo a chamada",
  "bubble.phase.callNoticed": "Gravar esta chamada?",
  "bubble.phase.message": "Sonolect",
  "bubble.message.staysInTray":
    "O Sonolect continua ativo perto do relógio. Para sair, clique com o botão direito no ícone dele.",
  "bubble.message.shortcutTaken":
    "Outro aplicativo usa {keys}, por isso o atalho não funciona no Sonolect.",
  "bubble.message.changeShortcut": "Alterar o atalho",
  "bubble.message.pageLoaded":
    "O Sonolect parou de responder e reiniciou. Já está funcionando de novo.",
  "bubble.message.pageLoadedRecording":
    "O Sonolect parou de responder e reiniciou. Sua gravação está na biblioteca.",
  "bubble.message.pageLoadedCall":
    "O Sonolect reiniciou e não está mais gravando sua chamada. O que veio antes está na biblioteca.",
  "bubble.message.pageLoadedFiles":
    "O Sonolect reiniciou antes de transcrever todos os seus arquivos. Adicione novamente os que não foram concluídos.",
  "bubble.message.quietVoice":
    "Nada foi entendido: a voz estava muito baixa. O modo “Voz baixa” ouve também um sussurro.",
  "bubble.message.useQuietVoice": "Ativar",
  "bubble.callNoticed": "{app} está usando o microfone.",
  "bubble.callRecord": "Gravar",
  "bubble.callSideSilent": "{name}: nenhum som",
  "studio.library.filterCalls": "Chamadas",
  "studio.library.kindCall": "Chamada",
  "studio.library.addNotes": "Adicionar notas",
  "studio.library.editNotes": "Editar as notas",
  "studio.library.saveNotes": "Salvar as notas",
  "native.callFull": "A chamada atingiu a duração máxima.",
  "native.callOneAtATime": "Uma chamada já está sendo gravada.",
  "studio.capture.title": "Início e fim de um ditado",
  "studio.capture.never": "Nunca",
  "studio.capture.seconds": "{count} segundos",
  "studio.capture.oneMinute": "1 minuto",
  "studio.capture.minutes": "{count} minutos",
  "studio.capture.ready": "Manter o microfone pronto depois de um ditado",
  "studio.capture.ready.off": "Não, fechar na hora",
  "studio.capture.ready.effect":
    "Assim, o próximo ditado começa na hora, sem perder a primeira palavra. O sistema mostra o microfone como em uso. Até você ditar, só o último quarto de segundo fica na memória, e nada é salvo.",
  "studio.capture.tail": "Esperar sua última sílaba",
  "studio.capture.tail.off": "Não, parar na hora",
  "studio.capture.tail.upTo": "Até {seconds} segundos",
  "studio.capture.tail.effect":
    "Para quando você solta a tecla ainda falando. Se você já estiver em silêncio, não há espera.",
  "studio.capture.silence": "Parar quando ninguém falar por",
  "studio.capture.silence.effect":
    "Para um ditado esquecido. O que você disse é colado mesmo assim.",
  "studio.capture.longest": "Duração máxima de um ditado",
  "studio.capture.longest.effect":
    "Você recebe um aviso um minuto antes. As gravações feitas no estúdio não têm esse limite.",
  "studio.capture.quiet": "Eu sussurro ou falo muito baixo",
  "studio.capture.quiet.effect":
    "As palavras ditas em voz baixa ficam mais altas e não são mais confundidas com ruído. Em um lugar barulhento, deixe esta opção desativada.",
  "studio.voiceStart.title": "Começar falando",
  "studio.voiceStart.on": "Começar quando eu disser certas palavras",
  "studio.voiceStart.on.effect":
    "Sem tecla. O Sonolect mantém seu microfone aberto, e seu modelo de voz olha as primeiras palavras depois de cada silêncio. O que ele ouve não é guardado e nunca sai deste computador. O Windows mostra o tempo todo o sinal do microfone.",
  "studio.voiceStart.words": "As palavras",
  "studio.voiceStart.words.effect":
    "Pelo menos seis letras, e nada que você diga de qualquer forma. “Hey” e um nome funcionam bem.",
  "studio.voiceStart.opens": "O que elas começam",
  "studio.voiceStart.opens.effect":
    "Um ditado vai para onde está o cursor, como com o atalho.",
  "studio.voiceStart.opens.dictation": "Um ditado",
  "studio.voiceStart.opens.question": "Uma pergunta ao assistente",
  "studio.voiceStart.opens.question.effect":
    "Com uma pergunta, o Sonolect também lê o que está selecionado no aplicativo à frente, como com o atalho.",
  "studio.voiceStart.pause": "Terminar após uma pausa de",
  "studio.voiceStart.pause.effect": "O atalho também termina, e Esc descarta.",
  "studio.voiceStart.state.opens": "Abrindo o microfone…",
  "studio.voiceStart.state.listening": "À espera de “{words}”.",
  "studio.voiceStart.state.inCall": "Não enquanto uma chamada é gravada.",
  "studio.voiceStart.state.noModel":
    "Isso precisa de um modelo de voz neste computador.",
  "studio.voiceStart.state.bluetooth":
    "Não com um microfone Bluetooth: tudo o que você ouve soaria como uma ligação. Escolha outro microfone.",
  "studio.voiceStart.state.noMicrophone":
    "Nenhum microfone dá som. O Sonolect tenta de novo sozinho, pelo menos uma vez por minuto.",
  "studio.voiceStart.slow":
    "Este computador precisa de mais de dois segundos para as palavras. Um modelo de voz menor é mais rápido.",
  "studio.voiceStart.problem":
    "O modelo de voz não conseguiu examinar o que foi dito: {problem}",
  "studio.voiceStart.try": "Testar as palavras",
  "studio.voiceStart.try.stop": "Parar de testar",
  "studio.voiceStart.try.say":
    "Diga agora “{words}”. Nada começa durante o teste.",
  "studio.voiceStart.heard.starts": "Ouvido: “{text}” Isso começa.",
  "studio.voiceStart.heard.nothing": "Ouvido: “{text}” Isso não começa nada.",
  "studio.voiceStart.accept": "Aceitar também isto",
  "studio.voiceStart.learned": "Também aceito:",
  "studio.voiceStart.learned.remove": "Remover “{text}”",
  "studio.capture.languages": "Os idiomas que eu falo",
  "studio.capture.languages.effect":
    "Quando o idioma está em “Detectar automaticamente”, o Sonolect só escolhe entre estes. O menu do ícone perto do relógio mostra só estes.",
  "studio.capture.languages.noHints":
    "O modelo de fala em uso descobre o idioma sozinho. Esta lista define o que o menu do ícone perto do relógio mostra e quais modelos de fala servem para você. Quando o idioma está em “Detectar automaticamente”, nenhum ditado começa com um modelo que não reconhece nenhum deles.",
  "studio.capture.languages.any":
    "Nenhum escolhido: qualquer idioma é reconhecido.",
  "studio.capture.languages.single":
    "Com um só idioma, o ditado é mais rápido: não há nada a descobrir.",
  "studio.capture.languages.several":
    "Você pode passar de um para outro enquanto dita: o Sonolect percebe depois de uma pausa curta.",
  "studio.capture.languages.fixed":
    "O idioma do ditado está definido como {language}: tudo o que você diz é escrito nesse idioma.",
  "studio.capture.languages.fixed.change":
    "Para passar de um para outro enquanto dita, deixe o Sonolect detectar o idioma.",
  "studio.capture.languages.detect": "Detectar o idioma",
  "studio.capture.languages.full": "No máximo {count} idiomas.",
  "studio.capture.keep": "O que fica de um ditado",
  "studio.capture.memory": "Memória",
  "studio.capture.keep.effect":
    "Para ditados em outros apps. As gravações feitas no estúdio são sempre mantidas.",
  "studio.capture.keep.all": "Texto e áudio",
  "studio.capture.keep.all.effect":
    "Você pode ouvir e transcrever de novo na biblioteca.",
  "studio.capture.keep.text": "Só o texto",
  "studio.capture.keep.text.effect":
    "O áudio é excluído depois da transcrição. Se algo falhar, ele fica por um dia, para você tentar de novo.",
  "studio.capture.keep.nothing": "Nada",
  "studio.capture.keep.nothing.effect":
    "O texto é colado e não deixa rastro no Sonolect, nem nos números de Estatísticas. Se algo falhar, o áudio fica por uma hora, para você tentar de novo.",
  "studio.capture.free": "Liberar a memória do modelo de fala depois de",
  "studio.capture.free.effect":
    "Tempo sem ditar. O próximo ditado carrega o modelo de novo enquanto você fala, por isso o texto demora um pouco mais.",
  "studio.capture.free.now": "Liberar agora",
  "studio.capture.free.done":
    "A memória está livre. O próximo ditado carrega o modelo de novo.",
  "studio.mic.order": "Se este microfone não estiver conectado",
  "studio.mic.order.effect":
    "O primeiro microfone conectado desta lista é o que grava.",
  "studio.mic.away": "Não conectado",
  "studio.mic.moveUp": "Mover {name} para cima",
  "studio.mic.moveDown": "Mover {name} para baixo",
  "studio.mic.forget": "Remover {name} da lista",
  "studio.mic.add": "Adicionar um microfone",
  "studio.mic.add.choose": "Escolher…",
  "studio.mic.virtual": "Dispositivos virtuais",
  "studio.mic.bluetoothHint":
    "Com um fone Bluetooth, gravar piora a qualidade do som que você ouve. Com o microfone do computador, isso não acontece.",
  "native.modelInUse":
    "O modelo de fala está em uso. Tente de novo depois desta gravação.",
  "native.micSettingsNotOpened":
    "Não foi possível abrir as configurações de microfone do sistema.",
  "native.downloadRunning": "O download de um modelo já está em andamento.",
  "native.cannotLoadModel":
    "Não é possível carregar o modelo de fala: {reason}",
  "native.cannotSaveRecording": "Não é possível salvar a gravação: {reason}",
  "native.chooseFormat": "Escolha a saída MP3, WAV ou PCM.",
  "native.localTtsLinux": "A voz local do sistema no Linux exige o espeak-ng.",
  "native.localTtsRate": "Escolha uma velocidade de fala entre 0,5× e 2×.",
  "native.localTtsEmpty": "A voz local gerou um áudio vazio.",
  "native.localTtsVoicesRead":
    "Não foi possível ler as vozes instaladas no sistema.",
  "native.localTtsUnavailable":
    "A voz local do sistema não está disponível nesta plataforma.",
  "native.chooseModel": "Escolha um modelo válido do catálogo.",
  "native.keyDeleteFailed": "Não foi possível excluir a chave salva.",
  "native.deleteFailed": "Não foi possível excluir {name}: {reason}",
  "native.providerInit": "Não foi possível preparar a conexão com o provedor.",
  "native.modelsLoadFailed":
    "Não foi possível carregar os modelos. Verifique a conexão com a internet.",
  "native.credentialRead":
    "Não foi possível ler o armazenamento de credenciais do sistema.",
  "native.credentialSave":
    "Não foi possível salvar a chave no armazenamento de credenciais do sistema.",
  "native.credentialUnavailable":
    "O armazenamento de credenciais do sistema não está disponível.",
  "native.invalidKey":
    "Digite uma chave de API válida, sem espaços nem quebras de linha.",
  "native.ttsLength": "Digite de 1 a 12.000 caracteres para gerar a voz.",
  "native.ttsLengthVoice": "Digite de 1 a 12.000 caracteres e uma voz válida.",
  "native.installModel":
    "Instale primeiro o modelo de fala local nas configurações.",
  "native.invalidPcm":
    "Áudio PCM mono de 16 bits ou taxa de amostragem inválidos.",
  "native.invalidWav": "Áudio WAV inválido: {reason}",
  "native.invalidCatalog": "O JSON do catálogo de modelos é inválido.",
  "native.invalidModelPath": "Caminho do modelo inválido",
  "native.invalidRecordingId": "ID da gravação inválido.",
  "native.invalidRecordingSize": "Tamanho da gravação inválido.",
  "native.invalidTextResponse": "Resposta de texto inválida.",
  "native.invalidTranscription": "Resposta de transcrição inválida.",
  "native.localPcm": "O reconhecimento local exige áudio PCM mono a 16 kHz.",
  "native.checksum":
    "A soma de verificação do modelo não confere. Baixe-o de novo.",
  "native.diskNeeds":
    "Faltam {size} MB de espaço livre no disco para este download.",
  "native.downloadStopped": "O download foi interrompido.",
  "native.recordingFirst": "Termine primeiro a gravação.",
  "native.modelNotDeleted": "Não foi possível excluir o modelo.",
  "native.notWhisper":
    "Este arquivo não é um modelo Whisper ou Parakeet para whisper.cpp (.bin).",
  "native.modelIncomplete": "Este arquivo está danificado ou incompleto.",
  "native.modelDamaged":
    "Este modelo de fala está danificado. Exclua-o e baixe-o novamente.",
  "native.otherLanguage":
    "Este modelo de fala não reconhece o idioma escolhido. Escolha outro modelo nas configurações.",
  "native.discoveryInterrupted": "A busca de modelos foi interrompida.",
  "native.downloadFailed": "O download do modelo falhou: {reason}",
  "native.modelTooLarge": "O modelo passou do tamanho esperado.",
  "native.noAudio": "Nenhum áudio foi gravado.",
  "native.transcriptionInterrupted": "A transcrição online foi interrompida.",
  "native.zenNoSpeech":
    "O OpenCode Zen não indica uma API de fala própria. Use o OpenRouter para fala online, ou o Whisper local para transcrever.",
  "native.processingInterrupted":
    "O processamento foi interrompido. Tente de novo com esta gravação.",
  "native.tooLong": "A gravação passa do limite de três minutos.",
  "native.speechServerAddress":
    "Digite primeiro o endereço do seu servidor de fala em “Modelos e vozes”.",
  "native.speechServerElsewhere":
    "“Somente local” está selecionado. Este servidor de fala funciona em outro computador, por isso nada foi enviado.",
  "native.speechModelMissing":
    "Escolha primeiro um modelo de fala em “Modelos e vozes”.",
  "native.saveKeyFirst":
    "Salve primeiro a chave de API deste provedor em “Modelos e vozes”.",
  "native.speechInterrupted": "A geração da voz foi interrompida.",
  "native.noEditableText": "O modelo não devolveu nenhum texto editável.",
  "native.connectionFailed":
    "A conexão com o provedor falhou ou demorou demais.",
  "native.responseTooLarge": "A resposta do provedor passou do tamanho máximo.",
  "native.responseInterrupted": "A resposta do provedor foi interrompida.",
  "native.providerCatalog":
    "O provedor devolveu um catálogo de modelos inválido.",
  "native.unexpectedAudio":
    "O provedor devolveu um formato de áudio inesperado. Confira as configurações de formato do modelo.",
  "native.emptyAudio": "O provedor devolveu um áudio vazio.",
  "native.noTranscriptField":
    "O provedor devolveu uma resposta sem transcrição.",
  "native.notWhisperModel":
    "O arquivo selecionado não é um modelo de fala que o Sonolect conheça.",
  "native.unknownProvider": "Provedor de modelos desconhecido.",
  "native.unsupportedRate": "Taxa de amostragem PCM não compatível.",
  "native.engineUnavailable": "Mecanismo de fala indisponível",
  "native.engineNotRunning": "O mecanismo de fala não está em execução.",
  "native.engineStopped": "O mecanismo de fala parou: {reason}.",
  "native.modelPathRequired": "Informe o caminho de um modelo de fala",
  "native.keyRejected":
    "O provedor recusou esta chave de API ou o acesso ao modelo.",
  "native.needsCredits": "A conta no provedor está sem créditos.",
  "native.rateLimited":
    "O provedor está limitando as solicitações. Tente de novo mais tarde.",
  "native.modelUnavailable":
    "O modelo ou a voz não está disponível, ou não aceita estas opções. Atualize o catálogo e confira a escolha.",
  "native.requestFailed":
    "A solicitação ao provedor falhou. Verifique a conexão e tente de novo.",
  "studio.segments.viewLabel": "Visualização do editor",
  "studio.segments.viewText": "Texto",
  "studio.segments.viewSegments": "Trechos",
  "studio.segments.listLabel": "Trechos da transcrição",
  "studio.segments.empty": "Grave ou digite algo para ver o texto em trechos.",
  "studio.segments.hint":
    "Marque trechos para juntar, dividir ou identificar quem fala.",
  "studio.segments.hintPlay":
    "Marque trechos para juntar, dividir ou identificar quem fala. Clique em um tempo para ouvir a partir dali.",
  "studio.segments.merge": "Juntar",
  "studio.segments.split": "Dividir",
  "studio.segments.splitTitle":
    "Divide onde está o cursor, ou no meio. Ctrl + Enter também divide enquanto você digita.",
  "studio.segments.selected.one": "{count} trecho selecionado",
  "studio.segments.selected.other": "{count} trechos selecionados",
  "studio.segments.clearSelection": "Limpar a seleção",
  "studio.segments.speakerForSelection": "Falante da seleção",
  "studio.segments.applySpeaker": "Aplicar",
  "studio.segments.speakerPlaceholder": "Falante",
  "studio.segments.select": "Selecionar o trecho {number}",
  "studio.segments.speakerOf": "Falante do trecho {number}",
  "studio.segments.textOf": "Texto do trecho {number}",
  "studio.segments.moveUp": "Mover o trecho {number} para cima",
  "studio.segments.moveDown": "Mover o trecho {number} para baixo",
  "studio.segments.playFrom": "Reproduzir a partir de {time}",
  "studio.segments.pauseAt": "Pausar em {time}",
  "studio.segments.approx": "Tempo estimado",
  "studio.segments.saveToLibrary": "Salvar na biblioteca",
  "studio.segments.saved": "Salvo na sua biblioteca.",
  "studio.segments.savedAsText":
    "Salvo na sua biblioteca como um texto à parte. As gravações ficam como estão.",
  "studio.segments.savedRefined":
    "Salvo na sua biblioteca. O texto revisado continua lá em “Antes”.",
  "studio.segments.learned.one": "{words} agora está no seu dicionário.",
  "studio.segments.learned.other": "Agora no seu dicionário: {words}.",
  "studio.segments.remember": "Adicionar {words} ao seu dicionário?",
  "studio.segments.savedWithCopy":
    "Salvo. Enquanto isso, esta gravação tinha mudado em outro dispositivo: aquela versão fica na sua biblioteca como cópia em conflito.",
  "studio.library.listen": "Ouvir",
  "studio.library.pause": "Pausar",
  "studio.library.synced": "Sincronizada",
  "studio.library.noAudio": "A gravação fica no dispositivo que a fez.",
  "studio.library.conflictOf": "Cópia em conflito da nota de {date}",
  "studio.library.conflictCopy": "Cópia em conflito",
  "studio.library.saveAudio": "Salvar o áudio",
  "native.audioGone": "O áudio desta gravação não está mais neste dispositivo.",
  "native.recordingGone": "Esta gravação não está mais na sua biblioteca.",
  "native.editTooLarge":
    "A transcrição editada é grande demais para ser salva.",
  "native.segmentOrder": "Um trecho termina antes de começar.",
  "native.speakerTooLong":
    "Os nomes dos falantes podem ter no máximo 80 caracteres.",
  "capture.recorderBehind":
    "O gravador não está acompanhando o microfone. A gravação foi parada e salva.",
  "native.fourHourLimit": "A gravação atingiu o limite de quatro horas.",
  "native.notInProgress": "Esta gravação não está mais em andamento.",
  "native.cannotReadRecording": "Não é possível ler a gravação: {reason}",
  "studio.transcribe.progress": "Transcrevendo… {done} de {total}",
  "studio.mic.title": "Microfone",
  "studio.mic.meta": "Qual entrada grava sua voz",
  "studio.mic.choose": "Gravar com",
  "studio.mic.systemDefault": "Padrão do sistema",
  "studio.mic.numbered": "Microfone {position}",
  "studio.mic.notConnected": "Microfone escolhido (não conectado)",
  "studio.mic.notConnectedHint":
    "O microfone que você escolheu não está conectado. Até ele voltar, as gravações usam o padrão do sistema.",
  "studio.mic.namesHint":
    "Os nomes dos microfones aparecem depois que o acesso é permitido. Faça um teste para permitir.",
  "studio.mic.test": "Testar o microfone",
  "studio.mic.stopTest": "Parar o teste",
  "studio.mic.testHint":
    "Fale normalmente: a barra deve se mover com a sua voz. Nada é gravado.",
  "studio.mic.level": "Nível do microfone",
  "studio.mic.fellBack":
    "O microfone escolhido não está conectado, por isso é usado o padrão do sistema.",
  "toast.micFellBack":
    "Microfone escolhido não encontrado. Gravando com o padrão do sistema.",
  "studio.storage.format": "Salvar as gravações como",
  "studio.storage.wav": "Qualidade de fala (WAV, 16 kHz mono)",
  "studio.storage.opus": "Qualidade de fala, comprimida (Opus, 10 vezes menor)",
  "studio.storage.hq":
    "Alta qualidade (Opus, 48 kHz, estéreo quando a fonte tem)",
  "studio.storage.compressNow": "Comprimir as gravações salvas",
  "studio.storage.compressing": "Comprimindo…",
  "studio.storage.compressed.one":
    "{count} gravação comprimida, {size} liberados.",
  "studio.storage.compressed.other":
    "{count} gravações comprimidas, {size} liberados.",
  "studio.storage.nothingToCompress":
    "Todas as gravações salvas já estão comprimidas.",
  "studio.storage.failed.one":
    "Não foi possível comprimir {count} gravação, que fica como está.",
  "studio.storage.failed.other":
    "Não foi possível comprimir {count} gravações, que ficam como estão.",
  "studio.storage.savedOpus":
    "As novas gravações são comprimidas depois da transcrição. Você ainda pode ouvi-las e transcrevê-las de novo.",
  "studio.storage.savedWav":
    "As novas gravações são mantidas em WAV, com qualidade de fala. As que já estão comprimidas continuam assim.",
  "studio.storage.savedHq":
    "As novas gravações são mantidas a 48 kHz, em estéreo quando a fonte tem. Arquivos importados e gravações mais antigas são comprimidos com qualidade de fala.",
  "studio.transcribe.liveLabel": "Ouvido até agora",
  "capture.keptForRetry":
    "{error} A gravação está na sua biblioteca, onde você pode transcrevê-la de novo.",
  "native.invalidCompressed": "Áudio comprimido inválido.",
  "native.cannotCompress": "Não é possível gravar o áudio comprimido: {reason}",
  "native.opusError": "Erro do Opus: {reason}",
  "studio.source.label": "Gravar de",
  "studio.source.microphone": "O microfone",
  "studio.source.system": "O som deste computador",
  "studio.source.systemHint":
    "O botão de gravação grava o que está tocando neste computador, como uma reunião ou um vídeo. O mesmo vale para um atalho de ditado pressionado enquanto o Sonolect está em primeiro plano. O ditado em outros apps e o balão sempre usam o microfone.",
  "studio.dock.recordingSystem": "Gravando o som do computador…",
  "native.noPlaybackDevice":
    "Não há nenhum dispositivo de reprodução para gravar.",
  "native.playbackFormat":
    "Não é possível ler o formato de reprodução: {reason}",
  "native.playbackNoFormat":
    "O dispositivo de reprodução não informa um formato de áudio.",
  "native.playbackUnsupported":
    "Formato de reprodução não compatível: {format}.",
  "native.systemAudioCannotStart":
    "Não é possível começar a gravar o áudio do sistema: {reason}",
  "native.systemAudioCannotRecord":
    "Não é possível gravar o áudio do sistema: {reason}",
  "native.systemAudioStoppedReason": "O áudio do sistema parou: {reason}",
  "native.systemAudioStopped": "O áudio do sistema parou.",
  "native.systemAudioStoppedUnexpectedly":
    "O áudio do sistema parou inesperadamente.",
  "native.systemAudioDidNotStart": "O áudio do sistema não começou.",
  "native.systemAudioUnavailable":
    "A gravação do áudio do sistema não está disponível nesta plataforma.",
  "native.systemRecorderCannotStart":
    "Não é possível iniciar o gravador do áudio do sistema: {reason}",
  "native.systemRecorderCannotRead":
    "Não é possível ler o gravador do áudio do sistema.",
  "native.noMonitorSource":
    "Nenhuma fonte de monitor do PulseAudio foi encontrada.",
  "native.pactlFailed": "O pactl falhou: {reason}",
  "native.systemAudioBusy": "O áudio do sistema não está disponível.",
  "native.ffmpegNeeded":
    "O ffmpeg é necessário para gravar o áudio do sistema.",
  "native.invalidPcmFormat": "Taxa de áudio ou número de canais inválidos.",
  "native.invalidPcmFrames":
    "Áudio PCM de 16 bits ou tamanho de bloco inválidos.",
  "native.pcmFormatChanged": "O formato do áudio mudou durante a gravação.",
  "native.invalidQuality": "Qualidade de gravação inválida.",
  "native.cannotConvert": "Não é possível converter o áudio: {reason}",
  "native.syncNotAvailable":
    "A sincronização não está disponível nesta versão do Sonolect.",
  "native.syncKeychainLinux":
    "A sincronização não está disponível neste sistema: ela guarda sua chave em um chaveiro (Secret Service, como o GNOME Keyring ou o KWallet), e nenhum está em execução.",
  "native.syncKeychainUnavailable":
    "A sincronização não está disponível neste sistema: não foi possível abrir o chaveiro.",
  "native.syncKeychainFailed":
    "Não foi possível ler ou salvar a chave de sincronização no chaveiro.",
  "native.syncInvalidKey": "Esta não é uma chave de sincronização válida.",
  "native.syncKeyExists":
    "A sincronização já está ativada com outra chave. Desative-a primeiro.",
  "native.syncStateFailed":
    "Não foi possível salvar o estado da sincronização.",
  "native.syncInterrupted": "A sincronização foi interrompida.",
  "native.syncInvalidNote": "Nota sincronizada inválida.",
  // Speaker detection
  "studio.speakers.detect": "Detectar falantes",
  "studio.speakers.oneRecording":
    "Os falantes só são detectados em um texto de uma única gravação.",
  "studio.speakers.count": "Falantes",
  "studio.speakers.auto": "Automático",
  "studio.speakers.label": "Falante {number}",
  "studio.speakers.consent":
    "Baixar o modelo de falantes ({size})? Seu áudio fica neste dispositivo.",
  "studio.speakers.download": "Baixar",
  "studio.speakers.notNow": "Agora não",
  "studio.speakers.downloading": "Baixando o modelo de falantes… {progress}%",
  "studio.speakers.keepOrReplace":
    "Alguns trechos já têm nomes. Quer mantê-los ou substituí-los?",
  "studio.speakers.keep": "Manter os nomes",
  "studio.speakers.replace": "Substituir os nomes",
  "studio.speakers.cancel": "Cancelar",
  "studio.speakers.detecting": "Detectando falantes… {progress}%",
  "studio.speakers.found.one": "{count} falante encontrado.",
  "studio.speakers.found.other": "{count} falantes encontrados.",
  "studio.speakers.noSpeech": "Nenhuma fala foi encontrada nesta gravação.",
  "studio.speakers.stale":
    "Outra transcrição foi aberta, por isso nenhum nome mudou.",
  "studio.speakers.legend": "Falantes nesta transcrição",
  "studio.speakers.rename": "Renomear {name} em todo o texto",
  "studio.speakers.segments.one": "{count} trecho",
  "studio.speakers.segments.other": "{count} trechos",
  "studio.settings.speakerModelTitle": "Modelo de falantes",
  "studio.settings.speakerModelMeta": "Detecção de falantes · CPU",
  "studio.settings.speakerModelReady":
    "O modelo de falantes está neste computador.",
  "studio.settings.speakerModelMissing":
    "Baixe-o uma vez para saber quem fala em uma gravação. Seu áudio fica neste dispositivo.",
  "studio.settings.speakerModelInstall": "Baixar o modelo de falantes",
  "studio.settings.speakerModelReinstall": "Reinstalar o modelo de falantes",
  "studio.settings.speakerModelDownloaded":
    "Modelo de falantes baixado e soma de verificação conferida.",
  "native.speakersCancelled": "A detecção de falantes foi cancelada.",
  "native.speakersBusy": "A detecção de falantes já está em andamento.",
  "native.speakerCount": "Escolha de 2 a 8 falantes.",
  "native.speakerModelMissing": "Baixe primeiro o modelo de falantes.",
  "native.speakerModelDamaged":
    "O modelo de falantes estava danificado e foi removido. Baixe-o de novo.",
  "native.speakersStillRecording":
    "Termine a gravação antes de detectar os falantes.",
  "native.speakerModelUnreadable":
    "Não é possível ler o modelo de falantes: {reason}",
  "native.speakerModelLoad":
    "Não é possível carregar o modelo de falantes: {reason}",
  "native.speakerModelFailed": "O modelo de falantes falhou: {reason}",
  "studio.transcribe.new": "Nova",
  "studio.transcribe.newHint":
    "Começa uma transcrição vazia. Desfazer traz esta de volta.",
  "studio.dictationSettings.title": "Em volta do cursor",
  "studio.dictationSettings.learning": "Aprender com você",
  "studio.dictationSettings.spaceAfter":
    "Adicionar um espaço depois de cada ditado",
  "studio.dictationSettings.spaceAfter.effect":
    "Para que o próximo não fique grudado nele. Não depois de um texto pronto dito sozinho, como um endereço de e-mail.",
  "toast.notSaved":
    "Não foi possível salvar esta alteração: o espaço para configurações está cheio. Apague algum texto do estúdio e tente de novo.",
  "studio.common.cancel": "Cancelar",
  "studio.vocab.import": "Importar",
  "studio.vocab.export": "Exportar",
  "studio.vocab.select": "Selecionar",
  "studio.vocab.selectAll.one": "Selecionar {count} item",
  "studio.vocab.selectAll.other": "Selecionar todos os {count}",
  "studio.vocab.deleteSelected.one": "Excluir {count}",
  "studio.vocab.deleteSelected.other": "Excluir {count}",
  "studio.vocab.star": "Colocar {name} em primeiro lugar",
  "studio.vocab.star.effect":
    "O reconhecimento de fala recebe primeiro as palavras com estrela.",
  "studio.vocab.star.order": "As palavras com estrela ficam no topo da lista.",
  "studio.vocab.learned": "Aprendida com uma correção",
  "studio.vocab.onlyLearned": "Aprendidas: {count}",
  "studio.vocab.more": "Mostrar mais (restam {count})",
  "studio.vocab.deleted.one": "{count} item excluído.",
  "studio.vocab.deleted.other": "{count} itens excluídos.",
  "studio.vocab.imported.one": "{count} item importado.",
  "studio.vocab.imported.other": "{count} itens importados.",
  "studio.vocab.file.tooLarge":
    "Este arquivo tem mais de 10 MB. Divida-o em arquivos menores.",
  "studio.vocab.file.nothing":
    "Nenhum item encontrado em {name}. Use uma palavra por linha, ou duas colunas: o que é dito e depois o que deve ser escrito.",
  "studio.vocab.file.unreadable": "Não foi possível ler {name}.",
  "studio.vocab.file.new.one": "{count} novo",
  "studio.vocab.file.new.other": "{count} novos",
  "studio.vocab.file.changed.one": "{count} alterado",
  "studio.vocab.file.changed.other": "{count} alterados",
  "studio.vocab.file.same.one": "{count} já existe",
  "studio.vocab.file.same.other": "{count} já existem",
  "studio.vocab.file.skipped.one": "{count} linha não entendida",
  "studio.vocab.file.skipped.other": "{count} linhas não entendidas",
  "studio.vocab.file.left.one": "{count} ficou de fora, a lista está cheia",
  "studio.vocab.file.left.other": "{count} ficaram de fora, a lista está cheia",
  "studio.vocab.file.take.one": "Adicionar {count} item",
  "studio.vocab.file.take.other": "Adicionar {count} itens",
  "studio.vocab.file.state.new": "Novo",
  "studio.vocab.file.state.changed": "Altera o seu",
  "studio.vocab.file.state.same": "Já existe",
  "studio.vocab.file.state.left": "Lista cheia",
  "studio.vocab.file.tickAll.one": "Usar {count}",
  "studio.vocab.file.tickAll.other": "Usar todos os {count}",
  "studio.vocab.file.search": "Buscar neste arquivo",
  "studio.vocab.file.empty": "Nada encontrado nestas colunas.",
  "studio.vocab.file.plain": "Converter a formatação da web em texto simples",
  "studio.vocab.file.columnNamed": "Coluna {number}: {text}",
  "studio.vocab.file.columnOf": "Coluna {number}, começa com “{text}”",
  "studio.vocab.file.noColumn": "Não está neste arquivo",
  "studio.vocab.file.heading": "A primeira linha dá nome às colunas",
  "studio.snippets.variables": "Preenchimento automático:",
  "studio.snippets.preview": "Se for colado agora, fica assim: {text}",
  "studio.snippets.unknown":
    "É colado como está escrito, porque não corresponde a nada: {names}",
  "studio.snippets.variable.date": "Data",
  "studio.snippets.variable.dateLong": "Data por extenso",
  "studio.snippets.variable.dateIso": "2026-12-31",
  "studio.snippets.variable.time": "Hora",
  "studio.snippets.variable.weekday": "Dia da semana",
  "studio.snippets.variable.name": "Meu nome completo",
  "studio.snippets.variable.firstName": "Meu primeiro nome",
  "studio.snippets.variable.email": "Meu e-mail",
  "studio.snippets.variable.clipboard": "O que copiei por último",
  "studio.snippets.variable.cursor": "O cursor fica aqui",
  "studio.snippets.clipboardHint":
    "O que você copiou só é lido quando você diz o texto pronto, e nunca se veio de um gerenciador de senhas. É colado, mas não guardado: sua biblioteca mostra apenas onde estava.",
  "studio.snippets.cursorHint":
    "Na maioria dos apps, o cursor vai para o lugar dele. Em um terminal, ele fica no fim.",
  "studio.snippets.warnClipboard.one":
    "O texto pronto “{name}” cola o que você copiou por último. Leia-o antes de adicioná-lo: ele pode colocar algo particular em uma mensagem.",
  "studio.snippets.warnClipboard.other":
    "{count} textos prontos colam o que você copiou por último. Leia-os antes de adicioná-los: eles podem colocar algo particular em uma mensagem.",
  "studio.snippets.you": "Sobre você",
  "studio.snippets.you.hint":
    "Para textos prontos com seu nome ou e-mail. Fica neste dispositivo.",
  "studio.snippets.you.name": "Seu nome completo",
  "studio.snippets.you.email": "Seu e-mail",
  "studio.rules.title": "Estilo de escrita",
  "studio.rules.hint":
    "Como suas palavras são escritas. Isso acontece no seu computador, antes de qualquer revisão com IA.",
  "studio.rules.written": "Texto escrito",
  "studio.rules.written.effect": "Maiúsculas, pontos e nenhum “hum”.",
  "studio.rules.chat": "Chat",
  "studio.rules.chat.effect": "Sem ponto final depois de uma única frase.",
  "studio.rules.small": "Minúsculas",
  "studio.rules.small.effect": "Informal: sem maiúsculas, sem ponto final.",
  "studio.rules.asSaid": "Como eu disse",
  "studio.rules.asSaid.effect": "Todas as palavras ficam, até “hum”.",
  "studio.rules.example":
    "Hum, os os relatórios estão prontos. Vírgula, me ligue amanhã às dez.",
  "studio.rules.said": "O que você diz",
  "studio.rules.result": "O que é escrito",
  "studio.rules.more": "Definir cada regra",
  "studio.rules.capitals": "Começar as frases com maiúscula",
  "studio.rules.capitals.effect":
    "Os nomes do seu dicionário sempre mantêm as deles.",
  "studio.rules.fillers": "Tirar “hum” e palavras repetidas",
  "studio.rules.fillers.effect":
    "“Os os relatórios” vira “os relatórios”. “Muito muito” fica.",
  "studio.rules.punctuation": "Escrever a pontuação dita pelo nome",
  "studio.rules.punctuation.effect":
    "Faça uma pausa, diga “ponto de interrogação” ou “vírgula” e continue. “Abre aspas … fecha aspas” funciona sem pausa.",
  "studio.rules.lists": "Escrever listas",
  "studio.rules.lists.effect":
    "Diga “número um …, número dois …” ou “novo tópico” antes de cada item.",
  "studio.rules.digits": "Escrever números com algarismos",
  "studio.rules.digits.effect":
    "A partir de 10, em inglês e francês: “twenty-five percent” vira “25%”.",
  "studio.rules.finalStop": "Ponto final",
  "studio.rules.finalStop.always": "Sempre",
  "studio.rules.finalStop.several": "Só depois de várias frases",
  "studio.rules.finalStop.never": "Nunca",
  "studio.rules.moreFillers": "Tirar também",
  "studio.rules.moreFillers.placeholder": "tipo, sabe",
  "studio.keys.space": "Espaço",
  "studio.keys.enter": "Enter",
  "studio.keys.backspace": "Backspace",
  "studio.keys.delete": "Delete",
  "studio.keys.insert": "Insert",
  "studio.keys.home": "Home",
  "studio.keys.end": "End",
  "studio.keys.pageUp": "Page Up",
  "studio.keys.pageDown": "Page Down",
  "studio.keys.up": "Seta para cima",
  "studio.keys.down": "Seta para baixo",
  "studio.keys.left": "Seta para a esquerda",
  "studio.keys.right": "Seta para a direita",
  "studio.keys.leftCtrl": "Ctrl esquerdo",
  "studio.keys.rightCtrl": "Ctrl direito",
  "studio.keys.leftAlt": "Alt esquerdo",
  "studio.keys.rightAlt": "Alt direito (AltGr)",
  "studio.keys.capsLock": "Caps Lock",
  "studio.keys.middleMouse": "Botão do meio do mouse",
  "studio.keys.mouse": "Botão {button} do mouse",
  "studio.keys.numpad": "Teclado numérico {digit}",
  "studio.keys.ctrl": "Ctrl",
  "studio.shortcuts.holdOrTap":
    "Segure para falar, ou toque para continuar ouvindo",
  "studio.shortcuts.works": "Funciona",
  "studio.shortcuts.taken": "Usado por outro app",
  "studio.shortcuts.impossible": "Não é possível aqui",
  "studio.shortcuts.cancelWhen":
    "Só é tirado dos outros apps enquanto você dita.",
  "studio.shortcuts.navWhen":
    "Funciona enquanto o Sonolect está em primeiro plano.",
  "studio.shortcuts.changeKeys": "Alterar {keys} ({action})",
  "studio.shortcuts.remove": "Remover",
  "studio.shortcuts.removeKeys": "Remover {keys} ({action})",
  "studio.shortcuts.add": "Adicionar outro",
  "studio.shortcuts.addTo": "Adicionar outro atalho ({action})",
  "studio.shortcuts.pressHint":
    "Pressione uma combinação ou uma tecla de função. Esc volta.",
  "studio.shortcuts.pressHintAlone":
    "Pressione uma combinação, uma tecla só, como Ctrl direito, ou um botão lateral do mouse. Esc volta.",
  "studio.shortcuts.trying": "Verificando {keys}…",
  "studio.shortcuts.keptTaken":
    "Outro app já usa {keys}. Seu atalho não mudou.",
  "studio.shortcuts.keptImpossible":
    "{keys} não pode ser usado neste computador. Seu atalho não mudou.",
  "studio.shortcuts.useInstead": "Usar {keys} no lugar",
  "studio.shortcuts.use": "Usar {keys}",
  "studio.shortcuts.useFor": "Usar {keys} ({action})",
  "studio.shortcuts.pasteLast.what":
    "De novo, no app em primeiro plano. Também depois de reiniciar.",
  "studio.shortcuts.copyLast.what": "Para você mesmo colar onde quiser.",
  "studio.shortcuts.retryFailed.what":
    "Transcreve o último que falhou e o cola no app que está na frente.",
  "studio.shortcuts.undoCancel.what":
    "Por alguns segundos depois que você o cancelou. Ele é colado como sempre.",
  "studio.shortcuts.assistant.what":
    "Diga uma pergunta ou uma pequena tarefa. A resposta aparece em uma janela pequena.",
  "studio.shortcuts.refuseKey":
    "Esta tecla não pode ser um atalho aqui. Tente outra.",
  "studio.shortcuts.refuseReserved":
    "O Windows reserva esta combinação para si. Tente outra.",
  "studio.shortcuts.warnApps":
    "Outros apps também usam esta combinação. Eles deixam de recebê-la enquanto o Sonolect está aberto.",
  "studio.shortcuts.warnMouse":
    "Este botão deixa de fazer o que faz normalmente, como voltar uma página, enquanto o Sonolect está aberto.",
  "studio.shortcuts.warnAlone":
    "Você também precisa desta tecla para outros atalhos. Se outra tecla vier em menos de um segundo, nada é ditado.",
  "studio.shortcuts.warnLanguage":
    "O Windows também pode mudar o idioma do teclado com estas teclas.",
  "studio.shortcuts.warnAltGr":
    "Em muitos teclados, estas teclas digitam um caractere, como @ ou €. Elas deixam de fazer isso enquanto o Sonolect está aberto.",
  "studio.shortcuts.tap": "Quando você só toca na tecla de segurar",
  "studio.shortcuts.tap.tap": "Continuar ouvindo até o próximo toque",
  "studio.shortcuts.tap.doubleTap": "Continuar ouvindo depois de dois toques",
  "studio.shortcuts.tap.off": "Não fazer mais nada",
  "studio.shortcuts.holdTime": "Tocar ou segurar",
  "studio.shortcuts.holdTime.from":
    "A partir de {seconds} s, conta como segurar",
  "studio.shortcuts.holdTime.effect":
    "Aumente se um toque encerra o ditado; diminua se ele continua depois de uma palavra curta.",
  "studio.shortcuts.holdTime.try":
    "Experimente: pressione aqui ou use suas teclas",
  "studio.shortcuts.holdTime.tap": "{seconds} s: um toque.",
  "studio.shortcuts.holdTime.hold":
    "{seconds} s: segurado. Ao soltar, o ditado termina.",
  "studio.shortcuts.seeAll": "Ver todos os atalhos",
  "studio.shortcuts.sheetTitle": "Atalhos do teclado",
  "studio.shortcuts.sheetClose": "Fechar",
  "studio.shortcuts.sheetEverywhere": "Ditado, em todos os apps",
  "studio.shortcuts.sheetPreview": "Ditado, só nesta página",
  "studio.shortcuts.sheetSonolect": "No Sonolect",
  "studio.shortcuts.sheetTranscript": "Na transcrição",
  "studio.shortcuts.sheetLibrary": "Na biblioteca",
  "studio.shortcuts.listMove": "Gravação seguinte ou anterior",
  "studio.shortcuts.listOpen": "Abrir",
  "studio.shortcuts.listCopy": "Copiar o texto",
  "studio.shortcuts.listDelete": "Excluir",
  "studio.shortcuts.listUndo": "Desfazer a última exclusão",
  "studio.shortcuts.listSelect": "Selecionar",
  "studio.shortcuts.listSelectAll": "Selecionar tudo",
  "studio.palette.trash": "Abrir a lixeira",
  "studio.palette.trash.words": "excluído, restaurar, recuperar, apagado",
  "studio.palette.tags.words":
    "tag, marcador, pasta, organizar, categoria, renomear",
  "studio.shortcuts.sheetShow": "Mostrar esta lista",
  "studio.shortcuts.undo": "Desfazer",
  "studio.shortcuts.redo": "Refazer",
  "studio.shortcuts.sheetChange": "Alterar nas configurações",
  "toast.shortcutTaken":
    "Outro app já usa {keys}. Escolha outro atalho nas configurações.",
  "toast.shortcutFails":
    "{keys} não funciona neste computador. Escolha outro atalho nas configurações.",
  "bubble.paste.elevated":
    "Copiado. Esta janela está aberta como administrador: pressione {key} você mesmo.",
  "bubble.paste.noField":
    "Copiado. Não havia nenhum campo de texto aberto: clique onde o texto deve ficar e pressione {key}.",
  "bubble.paste.notTaken":
    "Copiado. O app não aceitou o texto: clique onde ele deve ficar e pressione {key}.",
  "bubble.paste.targetGone":
    "Copiado. A janela em que você ditou está fechada. Pressione {key} onde quiser o texto.",
  "bubble.paste.targetRefused":
    "Copiado. A janela em que você ditou ficou atrás. Volte a ela e pressione {key}.",
  "bubble.paste.switched":
    "Copiado. Outra janela veio para a frente. Pressione {key} onde quiser o texto.",
  "bubble.paste.replaced":
    "Enquanto isso, outra coisa foi copiada. Agora seu ditado está na área de transferência: pressione {key}.",
  "bubble.paste.notAllowed":
    "Copiado. O macOS ainda não deixa o Sonolect colar: veja “Colagem” nas configurações. Até lá, pressione {key}.",
  "bubble.paste.lineBreak":
    "Não colado: aqui, uma simples quebra de linha poderia executar um comando.",
  "bubble.paste.enterMissed": "Colado. Pressione Enter você mesmo.",
  "bubble.paste.enterHeldBack":
    "Colado. Em um terminal, quem pressiona Enter é você.",
  "bubble.paste.linesJoined":
    "Colado em uma só linha, para que nada seja executado sozinho.",
  "bubble.paste.enterFailed": "Não foi possível pressionar Enter.",
  "studio.paste.title": "Para onde vão suas palavras",
  "studio.paste.hint":
    "O Sonolect cola um ditado no app em que você está escrevendo.",
  "studio.paste.auto": "Colar automaticamente",
  "studio.paste.auto.effect":
    "Desativado: suas palavras são apenas copiadas, e você as cola onde quiser.",
  "studio.paste.where": "Em qual janela",
  "studio.paste.where.start": "A janela em que comecei",
  "studio.paste.where.start.effect":
    "Você pode olhar outra coisa enquanto fala.",
  "studio.paste.where.current": "A janela que estiver na frente no fim",
  "studio.paste.where.current.effect":
    "Antes de parar, vá até onde o texto deve ficar.",
  "studio.paste.keep": "Deixar o ditado na área de transferência",
  "studio.paste.keep.effect":
    "Desativado: volta o que você tinha copiado antes. Um ditado nunca aparece em Win+V.",
  "studio.paste.keep.effect.text":
    "Desativado: volta o texto que você tinha copiado antes.",
  "studio.macAccess.title": "Permitir que o Sonolect cole",
  "studio.macAccess.hint":
    "Para colar, o Sonolect pressiona ⌘V por você. O macOS permite isso quando você ativa o Sonolect em Privacidade e Segurança, Acessibilidade. Até lá, suas palavras são apenas copiadas.",
  "studio.macAccess.open": "Abrir os ajustes do Mac",
  "studio.macAccess.done": "Agora o Sonolect pode colar.",
  "studio.paste.rules.title": "Apps que precisam de outra coisa",
  "studio.paste.rules.hint":
    "O Sonolect conhece a maioria dos terminais e editores. Adicione um app se não conseguir colar nele, ou para pressionar Enter depois de cada ditado. Em um terminal, Enter nunca é automático.",
  "studio.paste.rules.method": "Colar com",
  "studio.paste.rules.enter": "Depois pressionar",
  "studio.paste.rules.add": "Adicionar o último app que usei",
  "studio.paste.rules.added": "{app} está na lista.",
  "studio.paste.rules.already": "{app} já está na lista.",
  "studio.paste.rules.removed": "A colagem em {app} voltou ao modo normal.",
  "studio.paste.rules.noApp":
    "Ainda não há outro app. Abra o que você quer, volte aqui e tente de novo.",
  "studio.paste.rules.remove": "Remover {app}",
  "studio.paste.method.auto": "O que for melhor para o app",
  "studio.paste.method.ctrlV": "Ctrl+V",
  "studio.paste.method.ctrlShiftV": "Ctrl+Shift+V",
  "studio.paste.method.shiftInsert": "Shift+Insert",
  "studio.paste.method.type": "Digitação, letra por letra",
  "studio.paste.method.copy": "Nada: só copiar",
  "studio.paste.enter.none": "Nada",
  "studio.paste.enter.enter": "Enter",
  "studio.paste.enter.ctrlEnter": "Ctrl+Enter",
  "native.selectionUnreadable": "Não foi possível ler a seleção.",
  "native.selectionWindowsOnly": "A leitura da seleção só funciona no Windows.",
  "native.selectionNoApp": "Nenhum app está em primeiro plano.",
  "native.selectionTerminal":
    "Uma seleção em um terminal não pode ser alterada.",
  "native.selectionElevated":
    "Esta janela tem direitos de administrador, por isso o Sonolect não consegue ler a seleção.",
  "native.selectionSwitched": "Outra janela veio para a frente.",
  "native.clipboardBusy":
    "Outro programa está ocupando a área de transferência.",
  "studio.files.title": "Arquivos para transcrever",
  "studio.files.drop": "Solte arquivos de áudio ou vídeo aqui",
  "studio.files.dropNow": "Solte para transcrever",
  "studio.files.hint":
    "MP3, M4A, WAV, FLAC, OGG, MP4, MOV, MKV e WebM, com até quatro horas cada. Eles ficam onde estão.",
  "studio.files.pick": "Escolher arquivos",
  "studio.files.kind": "Áudio e vídeo",
  "studio.files.count": "{done} de {total} concluídos",
  "studio.files.clear": "Limpar os concluídos",
  "studio.files.waiting": "aguardando",
  "studio.files.working": "Transcrevendo…",
  "studio.files.saved": "salvo na biblioteca",
  "studio.files.cut": "só as primeiras quatro horas, salvo na biblioteca",
  "studio.files.open": "Abrir",
  "studio.files.openNamed": "Abrir o texto de {name}",
  "studio.files.progress": "Progresso de {name}",
  "studio.files.retry": "Tentar de novo com {name}",
  "studio.files.cancel": "Parar de transcrever {name}",
  "studio.files.remove": "Tirar {name} da lista",
  "toast.filesNotMedia": "Só é possível transcrever arquivos de áudio e vídeo.",
  "native.fileUnreadable": "Não é possível ler este arquivo.",
  "native.fileNoSound": "Não há som neste arquivo.",
  "native.fileGone": "Este arquivo não está mais na lista. Adicione-o de novo.",
  "native.fileCancelled": "A transcrição foi cancelada.",
  "native.fileTwice": "Este arquivo já está sendo transcrito.",
  "bubble.phase.learned": "Palavra aprendida",
  "bubble.phase.newWord": "Palavra nova?",
  "bubble.remember": "Lembrar",
  "studio.dictationSettings.fitCursor": "Continuar a partir do texto no cursor",
  "studio.dictationSettings.fitCursor.effect":
    "No meio de uma frase, o ditado começa com minúscula e põe um só espaço. O texto ao redor do cursor é lido neste dispositivo e nunca é salvo. Editores de código e terminais não são consultados.",
  "studio.dictationSettings.learnWords": "As palavras que você corrige",
  "studio.dictationSettings.learnWords.learn": "Aprender",
  "studio.dictationSettings.learnWords.ask": "Perguntar antes",
  "studio.dictationSettings.learnWords.off": "Não fazer nada",
  "studio.dictationSettings.learnWords.effect":
    "Quando você corrige um nome até meio minuto depois de um ditado, ou em uma transcrição que salva na biblioteca, ele pode ir para o seu dicionário. Só a palavra é salva, e você pode tirá-la quando quiser.",
  "studio.dictationSettings.learnWords.transcripts":
    "Quando você corrige um nome em uma transcrição e a salva na biblioteca, ele pode ir para o seu dicionário. Só a palavra é salva, e você pode tirá-la quando quiser.",
  "studio.commands.title": "Terminais e editores de código",
  "studio.commands.terminals": "Escrever comandos nos terminais",
  "studio.commands.terminals.effect":
    "Uma frase sozinha fica sem maiúscula, sem ponto e sem espaço no final: “git status”. Várias frases ficam como estão, para que uma mensagem ao Claude Code ou ao Codex seja fácil de ler.",
  "studio.commands.editors": "Fazer o mesmo nos editores de código",
  "studio.commands.editors.effect":
    "Para o terminal dentro do VS Code ou do Cursor. Comentários e documentos também são escritos assim.",
  "studio.ownProgram.title": "Seus próprios programas",
  "studio.ownProgram.hint":
    "Para quem escreve scripts: cada ditado passa por um programa seu antes de ser colado. Ele roda neste computador com as suas permissões, então escolha só um em que você confie.",
  "studio.ownProgram.hint.windows":
    "Para quem escreve scripts: um programa seu pode alterar cada ditado antes de ser colado. Pelo menu do balão, ele também pode alterar um texto que você selecionou. Ele roda neste computador com as suas permissões, então escolha só um em que você confie.",
  "studio.ownProgram.gone":
    "Este programa não existe mais, então não altera nada.",
  "studio.ownProgram.changed":
    "Este arquivo não é mais o que você escolheu, então não é executado.",
  "studio.ownProgram.accept": "Executar como está agora",
  "studio.ownProgram.each": "Cada ditado passa por ele",
  "studio.ownProgram.kind": "Programas e scripts",
  "studio.ownProgram.choose": "Escolher um programa",
  "studio.ownProgram.another": "Adicionar outro",
  "studio.ownProgram.remove": "Parar de usar",
  "studio.ownProgram.try": "Testar com este texto",
  "studio.ownProgram.which": "Programa",
  "studio.ownProgram.sample": "Envie o relatório ASAP.",
  "studio.ownProgram.run": "Testar",
  "studio.ownProgram.answer": "A resposta:",
  "studio.ownProgram.how": "Como escrever um",
  "studio.ownProgram.how.windows":
    "Um script do PowerShell (.ps1) ou um programa (.exe). Ele recebe o texto como entrada, e o que ele escreve fica no lugar dele. Este script substitui uma palavra:",
  "studio.ownProgram.how.others":
    "Um script ou programa que pode ser executado. Ele recebe o texto como entrada, e o que ele escreve é colado. Este script substitui uma palavra:",
  "studio.ownProgram.how.more":
    "SONOLECT_LANGUAGE contém o idioma falado, e SONOLECT_APP, o app em que você dita. O programa tem 5 segundos. Se demorar mais, falhar ou não escrever nada, o texto é colado como estava. O que ele iniciar termina junto com ele. O programa não é incluído no arquivo de configuração.",
  "bubble.ownProgram.notStarted":
    "Sem alterações: não foi possível iniciar seu programa.",
  "bubble.ownProgram.failed": "Sem alterações: seu programa informou um erro.",
  "bubble.ownProgram.slow":
    "Sem alterações: seu programa demorou mais de 5 segundos.",
  "bubble.ownProgram.unusable":
    "Sem alterações: seu programa não escreveu nenhum texto.",
  "bubble.ownProgram.changed":
    "Sem alterações: seu programa não é mais o arquivo que você escolheu. Confira nas configurações.",
  "bubble.ownProgram.nothing":
    "Selecione primeiro um texto e depois escolha o programa de novo.",
  "studio.words.ownProgram":
    "script, PowerShell, automatizar, comando, substituir",
  "native.ownProgramKind":
    "Escolha um programa (.exe) ou um script do PowerShell (.ps1).",
  "native.ownProgramMost": "Remova primeiro um dos seus programas.",
  "studio.aiTools.title": "Ferramentas de IA",
  "studio.aiTools.hint":
    "Uma ferramenta de IA neste computador, como um assistente de programação, pode consultar sua biblioteca do Sonolect. Ela mesma inicia o leitor do Sonolect: nenhuma porta é aberta, e ela só pode ler.",
  "studio.aiTools.enabled":
    "Permitir que ferramentas de IA leiam minha biblioteca",
  "studio.aiTools.enabled.effect":
    "A ferramenta pode enviar o que lê ao próprio serviço online, mesmo quando o Sonolect trabalha só neste computador.",
  "studio.aiTools.dictations": "Ditados também",
  "studio.aiTools.dictations.effect":
    "O que você ditou em outros apps: mensagens, e-mails, documentos. Gravações mais antigas, transcrições importadas e notas de voz do celular também entram aqui, porque não dizem o que são.",
  "studio.aiTools.configure":
    "Coloque isto na configuração da sua ferramenta de IA:",
  "studio.aiTools.copied": "Configuração copiada.",
  "studio.aiTools.used": "Últimos pedidos",
  "studio.aiTools.neverUsed": "Nenhuma ferramenta pediu nada ainda.",
  "studio.aiTools.unnamed": "Ferramenta sem nome",
  "studio.assistant.title": "Assistente",
  "studio.assistant.hint":
    "Faça uma pergunta ou dê uma pequena tarefa por voz e leia a resposta em uma janela pequena. Quem responde é seu modelo de texto. Nada é guardado, a menos que você salve.",
  "studio.assistant.noModel": "O assistente precisa de um modelo de texto.",
  "studio.assistant.usual":
    "{model} costuma levar cerca de {time} para responder, conforme medido neste computador.",
  "studio.assistant.shortcut": "Atalho para perguntar",
  "studio.assistant.reads": "Permitir que leia minha biblioteca",
  "studio.assistant.reads.effect":
    "Ele consulta suas notas, ditados e gravações quando uma pergunta pode ser sobre eles. Só com um modelo de texto neste computador.",
  "studio.assistant.adds": "Permitir que proponha notas e palavras",
  "studio.assistant.adds.effect":
    "Uma nova nota ou uma palavra para o dicionário. Você vê cada uma antes de ser adicionada e diz sim ou não.",
  "studio.assistant.sees": "Permitir que veja a janela em que estou",
  "studio.assistant.sees.effect":
    "Quando você pergunta por voz e nada está selecionado, uma imagem dessa janela acompanha a pergunta. Só com um modelo de texto neste computador que consiga ver imagens. Ela nunca é salva e some quando você fecha o assistente.",
  "studio.assistant.type": "Digitar uma pergunta",
  "assistant.title": "Assistente",
  "assistant.close": "Fechar",
  "assistant.empty": "Faça uma pergunta ou dê uma pequena tarefa.",
  "assistant.empty.kept":
    "Quando você fecha esta janela, o conteúdo dela some.",
  "assistant.usual":
    "O modelo escolhido costuma levar cerca de {time} para responder.",
  "assistant.usual.short": "Em geral, {time}",
  "assistant.ask.label": "Sua pergunta",
  "assistant.ask.first": "Pergunte algo",
  "assistant.ask.further": "Faça outra pergunta",
  "assistant.ask.send": "Perguntar",
  "assistant.speak": "Perguntar por voz",
  "assistant.speak.taken":
    "O Sonolect está ocupado com outra gravação. Você pode digitar sua pergunta.",
  "assistant.hearing.starting": "Um momento…",
  "assistant.hearing.listening": "Ouvindo. Faça sua pergunta.",
  "assistant.hearing.transcribing": "Transcrevendo sua pergunta…",
  "assistant.hearing.done": "Pronto",
  "assistant.phase.waiting": "Espera seu ditado terminar",
  "assistant.phase.loading": "Carrega o modelo de texto",
  "assistant.phase.reading": "Lê sua pergunta",
  "assistant.phase.thinking": "Pensa",
  "assistant.phase.writing": "Escreve",
  "assistant.phase.searching": "Consulta sua biblioteca",
  "assistant.phase.online": "Espera {name}",
  "assistant.slow":
    "Este computador precisa de um tempo. Um modelo de texto menor responde antes.",
  "assistant.stop": "Parar",
  "assistant.stopped": "Você parou esta resposta.",
  "assistant.again": "Tentar de novo",
  "assistant.edit": "Mudar a pergunta",
  "assistant.askAgain": "Perguntar de novo",
  "assistant.settings": "Abrir as configurações",
  "assistant.noModel.title": "Ainda não há um modelo de texto",
  "assistant.noModel.what":
    "O assistente responde com o modelo de texto que também revisa seus ditados. Escolha um, neste computador ou online.",
  "assistant.noModel.lead": "Escolher um modelo de texto",
  "assistant.onlyLocal.title": "“Somente local” está selecionado",
  "assistant.onlyLocal.what":
    "Seu modelo de texto está online e, neste modo, nenhum texto sai do computador. Escolha um modelo neste computador ou mude o modo.",
  "assistant.fault.tooLong":
    "Esta pergunta é longa demais. Encurte-a ou selecione o texto longo no app dele e pergunte sobre ele.",
  "assistant.fault.tooLong.short": "Esta pergunta é longa demais. Encurte-a.",
  "assistant.fault.empty":
    "O modelo não deu nenhuma resposta. Tente de novo ou escolha outro modelo de texto.",
  "assistant.cut": "A resposta ficou longa demais, por isso falta o final.",
  "assistant.partly": "Uma parte da sua pergunta não foi entendida.",
  "assistant.withoutTools":
    "Este modelo de texto não pode consultar sua biblioteca por conta própria nem propor notas e palavras.",
  "assistant.selection": "Texto selecionado",
  "assistant.selection.in": "Selecionado em {app}",
  "assistant.selection.cut":
    "Só o começo foi lido: ele é longo demais para o assistente.",
  "assistant.selection.notRead":
    "Se houver um texto selecionado lá, o assistente não o viu.",
  "assistant.insert": "Inserir",
  "assistant.replace": "Substituir a seleção",
  "assistant.insert.blocked":
    "Esta resposta cobre só uma parte do texto, por isso não pode substituir a seleção. Você pode copiá-la.",
  "assistant.insert.changed":
    "Copiado, não colado: agora há outra coisa selecionada lá. Pressione {key} onde quiser o texto.",
  "assistant.insert.selected":
    "Copiado, não colado: há um texto selecionado lá, e ele seria substituído. Pressione {key} onde quiser o texto.",
  "assistant.insert.unchecked":
    "Copiado, não colado: o Sonolect não conseguiu ver o que está selecionado lá. Pressione {key} onde quiser o texto.",
  "assistant.insert.failed":
    "Não foi possível colar nem copiar. Salve como nota.",
  "assistant.copied": "Copiado",
  "assistant.save": "Salvar como nota",
  "assistant.saved": "Salvo",
  "assistant.from.here": "Respondido neste computador.",
  "assistant.from.server": "Respondido pelo servidor {name}.",
  "assistant.from.online": "Respondido online por {name}.",
  "assistant.from.read": "Lido para isso: {names}.",
  "assistant.from.unread": "Sua biblioteca não foi lida para isso.",
  "assistant.look": "Procurar na minha biblioteca",
  "assistant.add.note": "Adicionar esta nota?",
  "assistant.add.word": "Adicionar esta palavra ao dicionário?",
  "assistant.add.heardAs": "em vez de “{words}”",
  "assistant.add.instead":
    "“{heard}” agora é escrito “{entry}”. Se você adicionar isto, será escrito “{word}”.",
  "assistant.add.warning":
    "O assistente leu textos que talvez outras pessoas tenham escrito. Adicione isto só se você queria.",
  "assistant.add.failed": "Não foi possível adicionar.",
  "assistant.add.yes": "Sim, adicionar",
  "assistant.add.no": "Não",
  "assistant.add.declined": "Não adicionado.",
  "assistant.added.note": "Nota adicionada.",
  "assistant.added.word": "Adicionada ao dicionário.",
  "assistant.undo": "Desfazer",
  "assistant.undo.done": "Desfeito.",
  "assistant.undo.kept":
    "Foi alterado ou excluído depois disso, por isso nada foi desfeito.",
  "assistant.undo.failed": "Não foi possível desfazer.",
  "assistant.picture.take": "Mostrar uma janela",
  "assistant.picture.take.hint":
    "Mostrar a janela atrás desta. Você vê a imagem antes do envio.",
  "assistant.picture.app": "Imagem de {app}",
  "assistant.picture.window": "Imagem de uma janela",
  "assistant.picture.screen": "Imagem da tela inteira",
  "assistant.picture.stays": "Acompanha sua pergunta e fica neste computador.",
  "assistant.picture.goesTo": "É enviada para {name} com sua pergunta.",
  "assistant.picture.blind":
    "Este modelo de texto não consegue ver imagens. Escolha um que consiga, como Qwen3.5 ou Gemma.",
  "assistant.picture.toScreen": "Mostrar a tela inteira",
  "assistant.picture.toWindow": "Mostrar só a janela",
  "assistant.picture.remove": "Remover a imagem",
  "assistant.picture.ready": "A imagem está pronta. Faça sua pergunta.",
  "assistant.ask.picture": "Pergunte algo sobre a imagem",
  "assistant.unseen.elsewhere":
    "O assistente não viu sua tela: este modelo de texto não roda neste computador.",
  "assistant.unseen.blind":
    "O assistente não viu sua tela: este modelo de texto não consegue ver imagens.",
  "assistant.unseen.tooLong":
    "O assistente não viu sua tela: com uma pergunta tão longa, não há espaço para uma imagem.",
  "assistant.unseen.failed":
    "O assistente não viu sua tela: não foi possível obter uma imagem dela.",
  "assistant.ready": "A resposta está pronta.",
  "assistant.ready.asks": "O assistente quer adicionar algo.",
  "studio.tray.listening": "Sonolect: ouvindo",
  "studio.tray.recording": "Sonolect: gravando",
  "studio.tray.working": "Sonolect: transcrevendo",
  "studio.tray.problem": "Sonolect: {detail}",
  "studio.tray.stopped":
    "Sonolect: parou de responder. Clique para tentar de novo.",
  "studio.tray.shortcutTaken": "Sonolect: outro aplicativo usa {keys}",
  "studio.tray.changeShortcut": "Alterar {keys} (em uso por outro aplicativo)",
  "studio.tray.start": "Começar a ditar",
  "studio.tray.stop": "Parar o ditado",
  "studio.tray.stopRecording": "Parar a gravação",
  "studio.tray.cancel": "Cancelar o ditado",
  "studio.tray.undoCancel": "Recuperar o ditado cancelado",
  "studio.tray.retryFailed": "Tentar de novo o ditado que falhou",
  "studio.tray.notes": "Abrir a janela de notas",
  "studio.tray.ask": "Perguntar ao assistente",
  "studio.tray.pasteLast": "Colar o último ditado",
  "studio.tray.copyLast": "Copiar o último ditado",
  "studio.tray.ownProgram": "Executar {name} na seleção",
  "studio.tray.ownPrograms": "Executar na seleção",
  "studio.tray.copied": "O último ditado foi copiado, não colado.",
  "studio.tray.notCopied": "Não foi possível copiar o último ditado.",
  "studio.tray.microphone": "Microfone",
  "studio.tray.language": "Idioma falado",
  "studio.tray.cleanup": "Revisão",
  "studio.tray.quiet": "Voz baixa",
  "studio.tray.spokenStart": "Começar quando eu disser “{words}”",
  "studio.tray.waits": "Sonolect: à espera de “{words}”",
  "studio.tray.more": "Mais",
  "studio.tray.freeModel": "Tirar o modelo de fala da memória",
  "studio.tray.hideBubble": "Ocultar o balão por uma hora",
  "studio.tray.open": "Abrir o Sonolect",
  "studio.tray.settings": "Configurações",
  "studio.tray.update": "Reiniciar e atualizar para a {version}",
  "studio.tray.quit": "Sair do Sonolect",
  "studio.sounds.title": "Sons e música",
  "studio.sounds.on": "Tocar sons durante o ditado",
  "studio.sounds.on.effect":
    "Quando o microfone ouve, quando um toque o deixa ouvindo, quando ele para, quando você cancela, quando o texto está no lugar e quando algo deu errado. As gravações feitas no Sonolect ficam em silêncio.",
  "studio.sounds.volume": "Volume",
  "studio.sounds.try": "Ouvir",
  "studio.sounds.media": "Música e outros apps enquanto você dita",
  "studio.sounds.media.off": "Deixar como estão",
  "studio.sounds.media.off.effect": "Tudo continua tocando.",
  "studio.sounds.media.pause": "Pausar o que está tocando",
  "studio.sounds.media.pause.effect":
    "Músicas e vídeos continuam depois. Funciona com os players que o Windows conhece.",
  "studio.sounds.media.mute": "Silenciar os outros apps",
  "studio.sounds.media.mute.effect":
    "Eles continuam tocando sem som. As chamadas não são afetadas.",
  "studio.look.title": "Aparência",
  "studio.look.hint":
    "Para esta janela. O balão sobre os outros apps mantém o vidro escuro.",
  "studio.look.theme": "Tema",
  "studio.look.dark": "Escuro",
  "studio.look.light": "Claro",
  "studio.look.system": "Como o sistema",
  "studio.look.size": "Tamanho dos textos",
  "studio.look.size.100": "Normal",
  "studio.look.size.110": "Grande",
  "studio.look.size.125": "Muito grande",
  "studio.look.size.150": "Máximo",
  "studio.bubble.place": "Onde fica o balão",
  "studio.bubble.place.bottom": "Na parte de baixo da tela",
  "studio.bubble.place.top": "Na parte de cima da tela",
  "studio.bubble.place.left": "No lado esquerdo",
  "studio.bubble.place.right": "No lado direito",
  "studio.bubble.place.own": "Onde você o arrastou",
  "studio.bubble.place.hint":
    "Você também pode arrastar o balão. Ele vai para a borda mais próxima e mantém o lugar nessa tela.",
  "studio.bubble.screen": "Em qual tela",
  "studio.bubble.screen.window": "A da janela ativa",
  "studio.bubble.screen.mouse": "A do ponteiro do mouse",
  "studio.bubble.hidden": "O balão está oculto até {time}.",
  "studio.bubble.showAgain": "Mostrar de novo",
  "native.bubblePlaceNotSaved":
    "Não é possível salvar o lugar do balão: {reason}",
  "studio.updates.title": "Atualizações",
  "studio.updates.this": "Este é o Sonolect {version}.",
  "studio.updates.answered": "Última busca: {when}.",
  "studio.updates.daily": "Buscar atualizações todos os dias",
  "studio.updates.daily.effect":
    "Uma vez por dia, o Sonolect pergunta ao GitHub qual é a versão mais recente e a baixa. Ela é instalada quando você sai do Sonolect, nunca enquanto você trabalha. Nada sobre você ou suas gravações é enviado.",
  "studio.updates.look": "Buscar atualizações agora",
  "studio.updates.looking": "Procurando uma versão mais recente…",
  "studio.updates.fetching": "Baixando a nova versão…",
  "studio.updates.newest": "Você tem a versão mais recente.",
  "studio.updates.unknown":
    "No momento, o GitHub não indica uma versão mais recente. Tente de novo mais tarde.",
  "studio.updates.ready": "O Sonolect {version} está pronto",
  "studio.updates.ready.hint":
    "Ele é instalado quando você sai do Sonolect, ou agora, com uma reinicialização rápida.",
  "studio.updates.ready.busy":
    "O Sonolect pode reiniciar quando terminar o que está fazendo: uma gravação, uma transcrição, um resumo ou um audiolivro.",
  "studio.updates.notes": "Novidades",
  "studio.updates.restart": "Reiniciar e atualizar",
  "studio.updates.waits": "Atualizar para a {version}",
  "studio.updates.now": "Atualizar agora",
  "studio.updates.now.hint":
    "O Sonolect fecha, atualiza e abre de novo sozinho.",
  "studio.updates.later": "Mais tarde",
  "studio.updates.restarting":
    "Atualizando. O Sonolect fecha e abre de novo sozinho.",
  "studio.updates.failed": "O Sonolect {version} não foi instalado",
  "studio.updates.failed.hint":
    "A última tentativa não funcionou, e nada se perdeu. Tente de novo ou baixe esta versão em github.com/samhanoun/sonolect/releases.",
  "studio.updates.failed.again": "Tentar de novo",
  "studio.updates.ask": "O Sonolect pode buscar atualizações todos os dias?",
  "studio.updates.ask.yes": "Sim, todos os dias",
  "studio.updates.ask.no": "Não, eu mesmo verifico",
  "studio.report.title": "Relatório de problemas",
  "studio.report.hint":
    "Quando algo dá errado, este relatório ajuda a descobrir o motivo. Ele diz quando o Sonolect foi iniciado, quais modelos carregou, quanto tempo os ditados levaram e quais erros apareceram.",
  "studio.report.private":
    "Ele nunca contém o que você dita, nomes de arquivos, títulos de janelas nem chaves de API. Nada é enviado: leia primeiro e depois entregue a quem ajuda você.",
  "studio.report.show": "Mostrar o relatório",
  "studio.report.hide": "Ocultar o relatório",
  "studio.report.label": "Relatório",
  "studio.report.copy": "Copiar",
  "studio.report.copied": "O relatório foi copiado.",
  "studio.report.notCopied": "Não foi possível copiar o relatório.",
  "studio.report.save": "Salvar como arquivo",
  "studio.report.delete": "Excluir o registro",
  "studio.report.deleted": "O registro foi excluído.",
  "studio.report.folder": "Abrir a pasta do registro",
  "studio.happened.title": "O que aconteceu por último",
  "studio.happened.dictation": "Seu último ditado, {time}",
  "studio.happened.none": "Nada foi ditado desde que o Sonolect foi iniciado.",
  "studio.happened.seconds": "{seconds} s",
  "studio.happened.waited": "Sua espera, da última palavra até o fim",
  "studio.happened.step.microphone": "O microfone foi aberto",
  "studio.happened.step.speaking": "Você falou",
  "studio.happened.step.lastWord": "O Sonolect esperou sua última palavra",
  "studio.happened.step.speechModel": "O modelo de fala escreveu o resto",
  "studio.happened.step.rules": "Suas regras e seu dicionário foram aplicados",
  "studio.happened.step.textModel": "O modelo de texto trabalhou nele",
  "studio.happened.step.program": "Seu próprio programa trabalhou nele",
  "studio.happened.step.paste": "O texto foi colocado no lugar",
  "studio.happened.notices": "Os últimos avisos do balão",
  "studio.happened.notices.none": "Nada que você precise saber.",
  "studio.happened.kept":
    "O Sonolect esquece isso ao ser fechado. O relatório contém os tempos e o tipo de cada aviso.",
  "studio.privacy.problemLog": "Relatório de problemas: {reason}",
  "native.noLog": "Não há registro neste computador.",
  "native.logFolder": "Não foi possível abrir a pasta do registro.",
  "native.logNotDeleted": "Não foi possível excluir o registro: {reason}",
  "studio.startup.title": "O Sonolect no Windows",
  "studio.startup.withWindows": "Iniciar com o Windows",
  "studio.startup.withWindows.effect":
    "O Sonolect fica então na área de notificação, sem a janela.",
  "studio.startup.hideBubble": "Ocultar o balão ao compartilhar a tela",
  "studio.startup.hideBubble.effect":
    "Você continua vendo o balão e a janela pequena de notas, mas eles não aparecem em reuniões, gravações e capturas de tela. Em um Windows 10 mais antigo, aparece um quadro preto no lugar.",
  "studio.startup.words":
    "Controlar o ditado com um script ou outra ferramenta",
  "studio.startup.words.all": "As palavras, com exemplos",
  "studio.startup.words.hint":
    "Inicie o Sonolect de novo com uma destas palavras. O Sonolect que já está aberto faz o resto.",
  "studio.startup.word.toggle": "começa ou para um ditado",
  "studio.startup.word.start": "começa um ditado",
  "studio.startup.word.stop": "para o ditado e escreve o texto",
  "studio.startup.word.cancel": "descarta o ditado",
  "studio.startup.word.pasteLast": "cola o último ditado de novo",
  "studio.startup.word.copyLast": "copia o último ditado",
  "studio.startup.word.transform":
    "reescreve o texto selecionado; também serve o nome de uma transformação sua",
  "studio.startup.word.language":
    "o idioma dos próximos ditados; com “next”, o seguinte dos seus",
  "studio.startup.word.microphone":
    "o microfone, pelo nome ou por uma parte dele",
  "studio.startup.word.notes": "abre a janela de notas",
  "studio.startup.word.show": "mostra esta janela",
  "studio.startup.word.listModels": "lista os modelos de voz deste computador",
  "studio.startup.word.listMicrophones": "lista os microfones",
  "studio.startup.codes":
    "O código de saída é 0 quando está feito, 1 quando não funcionou, 2 para uma palavra ou um nome desconhecidos, 3 quando o Sonolect não está aberto ou não responde, 4 quando não há ditado ou nada para listar.",
  "studio.startup.example.powerShell":
    "Só com | Out-Null o PowerShell espera e conhece o código.",
  "studio.startup.example.autoHotkey":
    "Ctrl+Alt+D começa ou para um ditado, Ctrl+Alt+F muda para o francês.",
  "studio.startup.example.streamDeck":
    "Escolha a ação Sistema, Abrir e cole esta linha em App / Arquivo.",
  "studio.startup.example.copy": "Copiar o exemplo para {name}",
  "studio.startup.example.copied": "O exemplo para {name} foi copiado.",
  "native.startupNotChanged":
    "O Windows não deixou o Sonolect mudar o que é iniciado com ele.",
  "native.startupOnlyWindows":
    "Por enquanto, iniciar com o computador só funciona no Windows.",
  "native.bubbleSharingNotChanged":
    "O Windows não deixou o Sonolect mudar quem vê o balão.",
  "bubble.cleanup.changed": "Não revisado: o modelo mudou o sentido.",
  "bubble.cleanup.failed": "Não revisado: o modelo de texto não respondeu.",
  "bubble.cleanup.loading":
    "Ainda não revisado: o modelo de texto está carregando.",
  "bubble.cleanup.notTranslated": "Não traduzido: isto é o que você disse.",
  "bubble.cleanup.slow": "Não revisado: o modelo demorou demais.",
  "studio.cleanup.title": "Revisão dos ditados",
  "studio.cleanup.hint":
    "Um modelo de texto tira hesitações e repetições e corrige a pontuação antes de o texto ser colado. Ele nunca responde ao que você diz.",
  "studio.cleanup.said": "Você diz:",
  "studio.cleanup.example":
    "então hum acho que que a gente devia se encontrar na segunda, não, na terça, e levar os os desenhos",
  "studio.cleanup.off": "Desativada",
  "studio.cleanup.off.effect": "Só as regras fixas de escrita.",
  "studio.cleanup.off.example":
    "Então acho que a gente devia se encontrar na segunda, não, na terça, e levar os desenhos.",
  "studio.cleanup.light": "Leve",
  "studio.cleanup.light.effect": "Suas palavras, sem os tropeços.",
  "studio.cleanup.light.example":
    "Acho que a gente devia se encontrar na terça, e levar os desenhos.",
  "studio.cleanup.medium": "Média",
  "studio.cleanup.medium.effect":
    "Frases desajeitadas também ficam boas de ler.",
  "studio.cleanup.medium.example":
    "Acho que devíamos nos encontrar na terça e levar os desenhos.",
  "studio.cleanup.strong": "Forte",
  "studio.cleanup.strong.effect": "Reescrito, curto e claro.",
  "studio.cleanup.strong.example":
    "Devíamos nos encontrar na terça com os desenhos.",
  "studio.cleanup.needsModel":
    "Para isso é preciso um modelo de texto, e nenhum foi escolhido ainda. Até lá, seus ditados seguem só as regras de escrita.",
  "studio.cleanup.try": "Experimentar",
  "studio.cleanup.try.said": "O que você diz",
  "studio.cleanup.try.result": "O que é colado",
  "studio.cleanup.try.took": "Feito pelo modelo em {time}.",
  "studio.cleanup.why.skipped":
    "Nada para revisar: para este texto, bastam as regras de escrita.",
  "studio.cleanup.why.loading":
    "O modelo ainda está carregando. Este é o texto das regras de escrita.",
  "studio.cleanup.why.slow":
    "O modelo demorou demais. Este é o texto das regras de escrita.",
  "studio.cleanup.why.cancelled":
    "Cancelado. Este é o texto das regras de escrita.",
  "studio.cleanup.why.failed":
    "O modelo não respondeu. Este é o texto das regras de escrita.",
  "studio.cleanup.why.changed":
    "O modelo mudou o que você disse, por isso o texto dele não foi usado. Este é o texto das regras de escrita.",
  "studio.cleanup.limits": "Tempo e idiomas",
  "studio.cleanup.translation": "Tradução",
  "studio.cleanup.seconds": "Espera máxima para um ditado curto",
  "studio.cleanup.seconds.hint":
    "Quando o tempo acaba, o texto é colado sem revisão. Ditados longos têm um pouco mais de tempo, e os muito curtos não esperam nada.",
  "studio.cleanup.translate": "Traduzir meus ditados para",
  "studio.cleanup.translate.no": "Não traduzir",
  "studio.cleanup.translate.needsModel":
    "Sem um modelo de texto, nada é traduzido.",
  "studio.cleanup.translateWith": "Quem traduz",
  "studio.cleanup.translateWith.text": "O modelo de texto",
  "studio.cleanup.translateWith.speech": "O modelo de fala",
  "studio.cleanup.translateWith.speech.effect":
    "Ele escreve em inglês o que você diz, sem modelo de texto. Erra mais do que um. “Transcrever de novo”, na biblioteca, devolve as suas próprias palavras.",
  "studio.cleanup.translateWith.speech.notKept":
    "Ele escreve em inglês o que você diz, sem modelo de texto. Erra mais do que um. As suas próprias palavras não são guardadas, porque o áudio de um ditado também não é.",
  "studio.cleanup.translateWith.unable":
    "O modelo de fala em uso não consegue traduzir. Estes conseguem: {models}.",
  "studio.cleanup.translateWith.untilThen": "Até lá, o modelo de texto traduz.",
  "studio.cleanup.translateWith.nobody": "Até lá, nada é traduzido.",
  "studio.cleanup.translateWith.service.text":
    "O serviço de fala em uso não traduz. O modelo de texto cuida disso.",
  "studio.cleanup.translateWith.service.nobody":
    "O serviço de fala em uso não traduz. É preciso um modelo de texto ou um modelo de fala neste computador.",
  "studio.cleanup.languages.all": "Idiomas: todos",
  "studio.cleanup.languages.some": "Idiomas: {languages}",
  "studio.cleanup.languages.hint":
    "Revisar só estes idiomas. Se nenhum estiver marcado, valem todos.",
  "studio.textModel.title": "Modelo de texto",
  "studio.textModel.hint":
    "Ele faz a revisão, as transformações e os resumos. Com o Ollama, seu texto fica neste computador, a menos que o modelo esteja marcado como “funciona online”.",
  "studio.textModel.source": "Onde funciona",
  "studio.textModel.source.ollama": "Neste computador, com o Ollama",
  "studio.textModel.source.server":
    "Outro servidor local (LM Studio, llama.cpp)",
  "studio.textModel.source.openrouter": "Online, com o OpenRouter",
  "studio.textModel.source.opencode": "Online, com o OpenCode Zen",
  "studio.textModel.model": "Modelo",
  "studio.textModel.choose": "Escolher um modelo",
  "studio.textModel.runsOnline": "funciona online",
  "studio.textModel.none":
    "Escolha primeiro um modelo de texto nas configurações.",
  "studio.textModel.looking": "Procurando o modelo de texto…",
  "studio.textModel.loading":
    "Carregando o modelo. Na primeira vez, isso pode levar um ou dois minutos.",
  "studio.textModel.running":
    "Funcionando em {address}. O modelo é carregado quando necessário.",
  "studio.textModel.ready": "Pronto: o modelo está na memória.",
  "studio.textModel.partlyOnCard":
    "O modelo está na memória, mas só {percent}% dele cabe na placa de vídeo. Um menor é mais rápido.",
  "studio.textModel.stopped":
    "O Ollama está instalado, mas não está em execução.",
  "studio.textModel.notInstalled":
    "O Ollama não está neste computador. Ele é gratuito: baixe-o em ollama.com, instale-o e verifique de novo.",
  "studio.textModel.noServer": "Nenhum servidor responde neste endereço.",
  "studio.textModel.noAddress": "Digite o endereço do servidor.",
  "studio.textModel.noModels":
    "Ainda não há um modelo de texto. Adicione um abaixo.",
  "studio.textModel.gone":
    "O modelo que você escolheu não existe mais. Escolha outro.",
  "studio.textModel.start": "Iniciar o Ollama",
  "studio.textModel.look": "Verificar de novo",
  "studio.textModel.unload": "Liberar a memória",
  "studio.textModel.keep": "Depois do uso, manter o modelo na memória por",
  "studio.textModel.address": "Endereço",
  "studio.textModel.address.hint":
    "O LM Studio costuma estar em http://127.0.0.1:1234, e o llama.cpp em http://127.0.0.1:8080. Com “Somente local”, só este computador é permitido.",
  "studio.textModel.connect": "Conectar",
  "studio.textModel.online.sends":
    "O texto dos seus ditados é enviado para este serviço.",
  "studio.textModel.online.blocked":
    "“Somente local” está selecionado, por isso nada é enviado e este modelo não é usado.",
  "studio.textModel.unencrypted":
    "A conexão com este servidor não é criptografada: outras pessoas na sua rede poderiam ler o texto.",
  "studio.textModel.loadList": "Carregar a lista",
  "studio.textModel.noKey":
    "Salve primeiro uma chave para {provider} na página “Modelos e vozes”, em “Serviços na internet”.",
  "studio.textModel.more": "Adicionar um modelo pequeno",
  "studio.textModel.more.hint":
    "São gratuitos, inclusive para uso no trabalho, e falam muitos idiomas. Os menores respondem mais rápido e ocupam menos memória.",
  "studio.textModel.download": "Baixar",
  "studio.textModel.download.name": "Baixar {model}",
  "studio.textModel.downloading": "Baixando {model}",
  "studio.styles.title": "Estilos por app",
  "studio.styles.hint":
    "Um chat não se escreve como um e-mail. Escolha onde os ditados são revisados e em que tom.",
  "studio.styles.chat": "Chats",
  "studio.styles.chat.examples": "Slack, WhatsApp, Discord, Teams",
  "studio.styles.email": "E-mail",
  "studio.styles.email.examples": "Outlook, Gmail, Thunderbird",
  "studio.styles.documents": "Documentos",
  "studio.styles.documents.examples": "Word, Notion, Obsidian, Google Docs",
  "studio.styles.code": "Código e terminais",
  "studio.styles.code.examples": "VS Code, Cursor, Windows Terminal",
  "studio.styles.rest": "Todo o resto",
  "studio.styles.rest.examples": "Apps não conhecidos",
  "studio.styles.tone": "Tom",
  "studio.styles.tone.asSpoken": "Inalterado",
  "studio.styles.tone.casual": "Informal",
  "studio.styles.tone.neutral": "Neutro",
  "studio.styles.tone.formal": "Formal",
  "studio.styles.note": "Pedir também",
  "studio.styles.note.placeholder": "Tratar por senhor ou senhora",
  "studio.styles.apps": "Outros apps e sites",
  "studio.styles.apps.hint": "Coloque um app em um dos grupos acima.",
  "studio.styles.apps.kind": "Grupo de {app}",
  "studio.styles.apps.match": "Programa, ou palavras do título da janela",
  "studio.styles.apps.placeholder": "app.exe ou Intranet",
  "studio.styles.apps.add": "Adicionar",
  "studio.styles.apps.last": "Adicionar o app que acabei de usar",
  "studio.styles.apps.none": "Nenhum outro app foi usado ainda.",
  "studio.styles.apps.added": "{app} foi adicionado. Escolha o grupo.",
  "studio.styles.apps.already": "{app} já está na lista.",
  "studio.styles.apps.remove": "Remover {app}",
  "studio.styles.apps.removed": "{app} foi removido.",
  "studio.transforms.hint":
    "Peça para reescrever um texto: mais claro, mais curto, em outro tom ou em outro idioma.",
  "studio.transforms.try": "Reescrever um texto",
  "studio.transforms.which": "O que fazer com o texto",
  "studio.transforms.language": "Traduzir para",
  "studio.transforms.text": "Seu texto",
  "studio.transforms.text.placeholder": "Digite ou cole um texto",
  "studio.transforms.result": "Novo texto",
  "studio.transforms.run": "Reescrever",
  "studio.transforms.again": "Continuar com este texto",
  "studio.transforms.copied": "O novo texto foi copiado.",
  "studio.transforms.part": "Parte {part} de {all}…",
  "studio.transforms.shortcuts": "Atalhos",
  "studio.transforms.shortcuts.hint":
    "Selecione um texto em qualquer app e pressione o atalho: o novo texto entra no lugar dele. Uma resposta, em vez disso, é copiada.",
  "studio.transforms.polish": "Aprimorar",
  "studio.transforms.polish.effect": "Claro e correto, no seu tom.",
  "studio.transforms.shorter": "Encurtar",
  "studio.transforms.shorter.effect": "Cerca da metade do tamanho.",
  "studio.transforms.longer": "Ampliar",
  "studio.transforms.longer.effect": "Anotações viram frases completas.",
  "studio.transforms.formal": "Formal",
  "studio.transforms.formal.effect": "Educado, para o trabalho.",
  "studio.transforms.friendly": "Amigável",
  "studio.transforms.friendly.effect": "Caloroso e informal.",
  "studio.transforms.spelling": "Só ortografia",
  "studio.transforms.spelling.effect": "Corrige erros e mantém suas palavras.",
  "studio.transforms.list": "Lista com tópicos",
  "studio.transforms.list.effect": "Um ponto curto por linha.",
  "studio.transforms.translate": "Traduzir",
  "studio.transforms.translate.effect": "Para o idioma que você escolher.",
  "studio.transforms.reply": "Responder",
  "studio.transforms.reply.effect":
    "Faz o rascunho da resposta a uma mensagem.",
  "studio.transforms.own": "Suas próprias transformações",
  "studio.transforms.own.hint":
    "Diga com suas palavras o que deve acontecer com um texto.",
  "studio.transforms.own.add": "Nova transformação",
  "studio.transforms.own.name": "Nome",
  "studio.transforms.own.prompt": "O que fazer com o texto",
  "studio.transforms.own.prompt.placeholder":
    "Transforme isto em uma mensagem para um cliente que não entende nada de informática.",
  "studio.transforms.own.save": "Salvar",
  "studio.transforms.own.saved": "{name} foi salva.",
  "studio.transforms.own.edit": "Editar {name}",
  "studio.transforms.own.delete": "Excluir {name}",
  "studio.transforms.own.deleted": "{name} foi excluída.",
  "studio.transforms.fault.empty": "Não há texto para reescrever.",
  "studio.transforms.fault.terminal":
    "Os textos em um terminal não são reescritos: o que é colado ali poderia ser executado.",
  "studio.transforms.fault.tooLong":
    "Este texto é longo demais. Tente com uma parte dele.",
  "studio.transforms.fault.unknown": "Esta transformação não existe mais.",
  "studio.transforms.fault.noAnswer":
    "O modelo não devolveu nenhum texto. Tente de novo.",
  "studio.transforms.fault.cut":
    "O modelo não terminou o texto. Tente com um mais curto.",
  "studio.transforms.fault.changed":
    "O modelo escreveu outra coisa, por isso seu texto fica como está.",
  "studio.summary.title": "Resumo",
  "studio.summary.hint":
    "O modelo de texto lê a transcrição e anota o que importa.",
  "studio.summary.template": "Tipo de gravação",
  "studio.summary.template.general": "Geral",
  "studio.summary.template.meeting": "Reunião",
  "studio.summary.template.lecture": "Aula",
  "studio.summary.template.interview": "Entrevista",
  "studio.summary.template.tasks": "Só tarefas",
  "studio.summary.sameLanguage": "O mesmo da transcrição",
  "studio.summary.create": "Resumir",
  "studio.summary.again": "Resumir de novo",
  "studio.summary.part": "Parte {part} de {all}…",
  "studio.translation.title": "Traduzir a transcrição",
  "studio.translation.hint":
    "O modelo de texto traduz parte por parte. Os tempos e os falantes ficam.",
  "studio.translation.done": "Traduzido para o {language}.",
  "studio.translation.failed.one":
    "{count} parte fica como estava: o modelo não conseguiu.",
  "studio.translation.failed.other":
    "{count} partes ficam como estavam: o modelo não conseguiu.",
  "studio.translation.already":
    "Esta transcrição já está nesse idioma: {language}.",
  "studio.translation.stopped": "Interrompido. A transcrição está como estava.",
  "studio.translation.edited":
    "A transcrição mudou nesse meio-tempo, e a tradução não foi inserida. Comece de novo.",
  "studio.translation.original": "Voltar ao original",
  "studio.translation.save": "Salvar ao lado do original",
  "studio.translation.saved":
    "A tradução está na sua biblioteca, ao lado do original.",
  "studio.translation.savedTitle": "{title} ({language})",
  "studio.summary.nothing": "Não há nada para resumir nesta transcrição.",
  "studio.summary.check":
    "Escrito por um modelo de texto. Confira nomes, números e decisões com a transcrição.",
  "studio.summary.tooLong":
    "Só a primeira parte desta transcrição muito longa foi lida.",
  "studio.summary.insert": "Adicionar à transcrição",
  "studio.summary.inserted": "O resumo está na transcrição.",
  "studio.summary.copied": "O resumo foi copiado.",
  "studio.summary.section.summary": "Resumo",
  "studio.summary.section.points": "Pontos principais",
  "studio.summary.section.decisions": "Decisões",
  "studio.summary.section.tasks": "Tarefas",
  "studio.summary.section.questions": "Questões em aberto",
  "studio.summary.older":
    "O texto mudou desde então. Resuma de novo para atualizar.",
  "studio.summary.notKept":
    "Salve o texto na sua biblioteca para manter o resumo.",
  "studio.summary.remove": "Remover",
  "studio.summary.confirmRemove":
    "Remover este resumo? O texto fica, e você pode resumir de novo.",
  "studio.summary.removed": "O resumo foi removido.",
  "studio.summary.listen": "Ouvir a partir de {time}",
  "studio.summary.ask": "Perguntar sobre este texto",
  "studio.summary.own": "Seus próprios modelos",
  "studio.summary.templates": "Seus próprios modelos de resumo",
  "studio.summary.templates.hint":
    "Diga quais títulos um resumo tem e o que importa para você. O modelo é escolhido na hora de resumir.",
  "studio.summary.templates.add": "Novo modelo",
  "studio.summary.templates.headings": "Títulos, um por linha",
  "studio.summary.templates.headings.example":
    "Decisões\nRiscos\nPróximos passos",
  "studio.summary.templates.ready": "Títulos para adicionar",
  "studio.summary.templates.headings.hint":
    "No máximo {most}. O que fica em “Tarefas” pode ser marcado depois.",
  "studio.summary.templates.wish": "O que importa para você",
  "studio.summary.templates.wish.example":
    "Por exemplo: citar primeiro o cliente e ser breve.",
  "studio.words.summaries": "ata, reunião, relatório, títulos, IA",
  "studio.words.sound": "áudio, espaço em disco, excluir, retenção, só texto",
  "assistant.about": "Sobre “{title}”",
  "assistant.about.untitled": "Sobre este texto",
  "assistant.about.cut":
    "Este texto é longo. São lidas as partes mais próximas da sua pergunta.",
  "assistant.ask.about": "Pergunte algo sobre este texto",
  "native.attemptStopped": "Isso foi parado. O texto fica como estava.",
  "native.attemptRunning": "Esta gravação já está sendo transcrita.",
  "native.notInTrash": "Isso não está mais na lixeira.",
  "native.tagNeedsName": "Dê um nome a esta etiqueta.",
  "native.summaryTooLong": "Este resumo é longo demais para salvar.",
  "native.textCancelled": "Cancelado.",
  "native.textTooSlow": "O modelo de texto demorou demais.",
  "native.textNoAnswer":
    "O servidor do modelo de texto não responde. Verifique se ele está em execução.",
  "native.textBadAnswer":
    "O servidor do modelo de texto deu uma resposta que não pode ser lida.",
  "native.textLocalOnly":
    "“Somente local” está selecionado. Este modelo de texto funciona em outro computador, por isso nada foi enviado.",
  "native.textAddress":
    "Digite o endereço do servidor, como http://127.0.0.1:1234.",
  "native.textEncrypted":
    "Use um endereço https: pela internet, outras pessoas poderiam ler o que você envia.",
  "native.textChooseModel": "Escolha primeiro um modelo de texto.",
  "native.textConnection":
    "Não foi possível preparar a conexão com o modelo de texto.",
  "native.textRefusedWhy": "O servidor do modelo de texto recusou: {reason}",
  "native.textRefused": "O servidor do modelo de texto recusou o pedido.",
  "native.textStopped": "O modelo de texto parou no meio da resposta.",
  "native.textStays":
    "Este modelo de texto funciona em outro computador, por isso nada da sua biblioteca foi enviado.",
  "native.notesWindow": "Não foi possível abrir a janela de notas.",
  "native.link": "Não foi possível abrir o link.",
  "native.assistantWindow": "Não foi possível abrir a janela do assistente.",
  "native.textModelGone":
    "Este modelo de texto não está mais instalado. Escolha outro.",
  "native.textTooLong": "Este texto é longo demais para o modelo de texto.",
  "native.textOllamaOnly":
    "Só é possível adicionar modelos ao Ollama deste computador.",
  "native.textNoOllama": "O Ollama não está instalado neste computador.",
  "native.textOllamaStart":
    "Não foi possível iniciar o Ollama. Abra-o você mesmo e verifique de novo.",
  // What the native side says only when something is wrong inside
  "native.localOnly":
    "“Somente local” está selecionado. Escolha o processamento na nuvem antes de enviar áudio ou texto pela internet.",
  "native.invalidRequest": "Solicitação ao provedor inválida.",
  "native.settingsOnly": "Altere isto nas configurações.",
  "native.calendarNotRead": "Não foi possível ler a agenda.",
  "native.calendarGone":
    "O arquivo de agenda não está mais lá. Escolha-o de novo.",
  "native.calendarFormat": "Isto não é uma agenda no formato .ics.",
  "native.calendarTooLarge": "A agenda é grande demais.",
  "native.calendarNoAnswer": "A agenda não respondeu.",
  "native.calendarRefused": "A agenda recusou o endereço (HTTP {status}).",
  "native.calendarAddress":
    "Digite um endereço que comece com https:// ou webcal://.",
  "native.calendarLocalOnly":
    "O endereço de uma agenda é lido online, e “Somente local” está ativado. Escolha um arquivo ou desative “Somente local”.",
  "native.notStarted": "O app ainda não foi iniciado.",
  "native.mainWindowMissing": "A janela principal não existe",
  "native.bubbleMissing": "A janela do balão de ditado não existe",
  "native.bubbleNotMoved": "O Windows não moveu o balão.",
  "native.bubbleNoScreen": "Não há tela para o balão.",
  "native.bubbleNotFound": "Não é possível encontrar o balão.",
  "native.themeNotSaved": "Não é possível salvar o tema: {reason}",
  "native.logInUse": "Não foi possível excluir o registro: ele está em uso",
  "native.audioNotBytes": "A gravação não foi enviada como dados de áudio.",
  "native.audioNotBinary": "Envie a gravação como áudio binário.",
  "native.audioFormat": "Formato de áudio inválido.",
  "native.recordingNotUpdated": "Não é possível atualizar a gravação: {reason}",
  "native.compressedShorter": "O áudio comprimido é mais curto que a gravação.",
  "native.speechLock": "Falha no bloqueio do mecanismo de fala",
  "native.speechSegment": "Falta um trecho de fala",
  "native.dictationOutcome": "Resultado de ditado desconhecido.",
  "native.invalidNoteId": "ID da nota inválido.",
  "studio.transforms.shortcuts.set": "Definir um atalho",
  "studio.transforms.shortcuts.setFor": "Definir um atalho ({name})",
  "studio.shortcuts.sheetRewrite":
    "Reescrever o texto selecionado, em todos os apps",
  "bubble.phase.rewriting": "Reescrevendo",
  "bubble.phase.notRewritten": "Não foi possível reescrever",
  "bubble.rewrite.nothing":
    "Selecione primeiro um texto e depois pressione o atalho.",
  "bubble.rewrite.here":
    "O atalho funciona em outros apps. No Sonolect, use a página Transformações.",
  "bubble.phase.cancelled": "Cancelado",
  "bubble.bringBack": "Recuperar",
  "bubble.last.none": "Ainda não há nenhum ditado para colar.",
  "bubble.preparingCard": "Preparação única da placa de vídeo",
  "bubble.last.here":
    "Coloque o cursor no app em que o texto deve ficar e pressione o atalho de novo.",
  "bubble.tryAgain": "Tentar de novo",
  "bubble.failed.none": "Nenhum ditado falhou.",
  "bubble.cancelled.none": "Não há nenhum ditado cancelado para recuperar.",
  "bubble.snippet.nothingCopied":
    "Não há nada copiado que o texto pronto possa usar.",
  "studio.setup.title": "Sua configuração",
  "studio.setup.hint":
    "Salve em um só arquivo suas palavras, textos prontos, regras de escrita, transformações, atalhos, configurações e a aparência do Sonolect, e carregue-o em outro computador. Gravações, chaves de API, seu nome e o endereço do seu modelo de texto não estão nele.",
  "studio.setup.save": "Salvar minha configuração",
  "studio.setup.load": "Carregar uma configuração",
  "studio.setup.changes": "O que {name} muda aqui",
  "studio.setup.words": "Dicionário",
  "studio.setup.snippets": "Textos prontos",
  "studio.setup.writing": "Regras de escrita e estilos",
  "studio.setup.writing.effect":
    "Pontuação, números, revisão e o tom para cada tipo de app.",
  "studio.setup.transforms": "Transformações",
  "studio.setup.transforms.effect":
    "As suas são adicionadas às que já estão aqui.",
  "studio.setup.shortcuts": "Atalhos",
  "studio.setup.shortcuts.effect": "Substitui os atalhos deste computador.",
  "studio.setup.switches": "Ditado, colagem e sons",
  "studio.setup.look.theme": "Tema: {name}",
  "studio.setup.look.size": "Tamanho dos textos: {name}",
  "studio.setup.switches.effect":
    "Como um ditado começa, para onde vai, regras de apps, sons e idiomas.",
  "studio.setup.warnEnter":
    "Este arquivo faz o Sonolect pressionar Enter depois de alguns ditados. Isso pode enviar uma mensagem ou executar um comando.",
  "studio.setup.prompts.one":
    "{count} instrução para o modelo de texto: leia antes",
  "studio.setup.prompts.other":
    "{count} instruções para o modelo de texto: leia antes",
  "studio.setup.take": "Carregar estes itens",
  "studio.setup.loaded": "Sua configuração foi carregada.",
  "studio.setup.undo": "Desfazer",
  "studio.setup.undone": "Tudo está como antes.",
  "studio.setup.nothing": "Tudo neste arquivo já está aqui.",
  "studio.setup.unknown": "{name} não é uma configuração do Sonolect.",
  "studio.setup.newer":
    "Este arquivo foi salvo por uma versão mais recente do Sonolect. Atualize primeiro o Sonolect aqui.",
  "studio.setup.tooLarge":
    "Este arquivo é grande demais para ser uma configuração.",
  "studio.setup.see": "Ver o que há nele",
  "studio.setup.was": "Antes: {text}",
  "studio.setup.warnMethod":
    "Este arquivo escolhe como o texto entra em alguns apps. Em um editor com terminal, várias linhas podem então ser executadas como comandos.",
  "studio.setup.rule": "Colar com: {method}\nDepois pressionar: {enter}",
  "studio.rules.codeNames": "Escrever nomes para código",
  "studio.rules.codeNames.effect":
    "“Camel case user name” vira userName, e “main ponto tsx” vira main.tsx. Também snake, pascal, kebab e constant case. Em um editor de código, “mencione main ponto tsx” vira @main.tsx.",
  "studio.group.microphone.hint":
    "Qual microfone escuta, quando começa e termina, e o que você ouve enquanto isso.",
  "studio.group.languages": "Idiomas",
  "studio.group.languages.hint":
    "Os idiomas que você fala e aquele em que seu texto é escrito.",
  "studio.group.shortcuts.hint": "As teclas que funcionam em todos os apps.",
  "studio.group.model": "Modelo de fala",
  "studio.group.model.hint": "O que transforma sua voz em texto.",
  "studio.group.writing": "Escrita",
  "studio.group.writing.hint":
    "Maiúsculas, pontuação, listas e números: regras fixas, sem modelo de texto.",
  "studio.group.cleanup": "Revisão por IA",
  "studio.group.cleanup.hint":
    "Um modelo de texto revisa seu ditado antes de colar, se você quiser.",
  "studio.group.paste": "Colagem",
  "studio.group.paste.hint":
    "Como suas palavras chegam ao aplicativo em que você escreve.",
  "studio.group.bubble": "Balão",
  "studio.group.bubble.hint": "O que você vê na tela enquanto fala.",
  "studio.group.calls": "Chamadas e resumos",
  "studio.group.calls.hint":
    "Por quanto tempo uma chamada é gravada, o calendário que dá nome a ela e como fica o resumo.",
  "studio.group.assistant.hint":
    "O que você pode perguntar por voz e o que ele pode ler para responder.",
  "studio.group.connect": "Conexões",
  "studio.group.connect.hint":
    "Outros programas que leem suas notas, alteram seus textos ou iniciam um ditado.",
  "studio.group.look.hint":
    "Claro ou escuro, o tamanho dos textos e o idioma do Sonolect.",
  "studio.group.system": "Sistema",
  "studio.group.system.hint":
    "Como o Sonolect inicia, se mantém atualizado e acompanha você em outro dispositivo.",
  "studio.group.help": "Ajuda",
  "studio.group.help.hint":
    "Os primeiros passos de novo e um relatório para quando algo der errado.",
  "studio.group.privacy": "Privacidade e dados",
  "studio.group.privacy.hint":
    "O que fica neste computador, e o que pode ir para a internet.",
  "studio.group.sonolect": "Sonolect",
  "studio.sidebar.dictate": "Ditar",
  "studio.sidebar.search": "Buscar",
  "studio.sidebar.hideNames": "Mostrar só os ícones",
  "studio.sidebar.showNames": "Mostrar os nomes",
  "studio.words.home": "visão geral, começo",
  "studio.words.speech": "texto em voz, ler, ouvir, livro, documento, PDF",
  "studio.settings.groups": "Partes das configurações",
  "studio.settings.path": "O ditado, passo a passo",
  "studio.settings.tools": "Outras ferramentas",
  "studio.group.microphone": "Microfone e escuta",
  "studio.settings.search": "Buscar nas configurações",
  "studio.settings.search.placeholder": "Buscar…",
  "studio.settings.search.clear": "Limpar a busca",
  "studio.settings.search.none": "Nenhuma configuração para “{query}”.",
  "studio.settings.search.found.one": "{count} configuração",
  "studio.settings.search.found.other": "{count} configurações",
  "studio.settings.onlineTitle": "Neste computador ou online",
  "studio.settings.ownLanguage": "Idioma do Sonolect",
  "studio.words.languages": "multilíngue, português, inglês, falar, automático",
  "studio.words.translate":
    "tradução, idioma estrangeiro, para o inglês, modelo de fala",
  "studio.words.silence": "parada automática, pausa, silêncio, tempo limite",
  "studio.words.script":
    "linha de comando, terminal, PowerShell, AutoHotkey, Stream Deck, código de saída",
  "studio.words.paste":
    "inserir, digitar, área de transferência, copiar, campo de texto",
  "studio.words.appRules": "exceções, terminal, editor, por app",
  "studio.words.bubble": "sobreposição, janela flutuante, bolha, indicador",
  "studio.words.sounds": "bipe, ruído, volume, mudo, sinal",
  "studio.words.microphone":
    "mic, entrada, fone, headset, dispositivo de gravação, nível",
  "studio.words.quiet": "sussurrar, sussurro, falar baixo",
  "studio.words.spokenStart":
    "palavra de ativação, ativação por voz, mãos livres, hey, sem tecla",
  "studio.words.memory":
    "RAM, VRAM, descarregar, liberar a memória, memória de vídeo",
  "studio.words.notesWindow":
    "notas, bloco de notas, janela pequena, anotar, lembrete",
  "studio.words.shortcuts":
    "teclas, teclado, combinação, botão do mouse, segurar",
  "studio.words.holdTime":
    "atraso, duração, milissegundos, sensibilidade, toque longo",
  "studio.words.model":
    "reconhecimento de fala, reconhecimento de voz, transcrição, precisão, velocidade, download, Whisper, Parakeet, NVIDIA",
  "studio.words.graphics":
    "placa de vídeo, placa gráfica, GPU, processador, CPU, velocidade",
  "studio.words.cleanup":
    "IA, reescrever, corrigir, limpar, gramática, hesitações, vícios de linguagem, escrita e revisão",
  "studio.words.textModel": "IA, LLM, Ollama, LM Studio, OpenRouter",
  "studio.words.aiTools":
    "MCP, assistente, Claude, Cursor, acesso, Ferramentas de IA e dispositivos",
  "studio.words.assistant": "perguntar, pergunta, resposta, IA, chat, agente",
  "studio.words.online": "nuvem, internet, offline, local, privacidade",
  "studio.words.recordings":
    "retenção, histórico, armazenamento, espaço em disco, excluir, apagar",
  "studio.words.setup":
    "backup, cópia de segurança, exportar, importar, transferir, outro computador",
  "studio.words.look":
    "aparência, escuro, claro, noite, dia, fonte, zoom, tamanho",
  "studio.words.updates": "versão, novo, novidade, atualizar",
  "studio.words.report":
    "registro, erro, falha, travamento, suporte, diagnóstico, lento, avisos",
  "studio.words.interface": "tradução, português, inglês, idioma de exibição",
  "studio.firstRun.card": "Primeiros passos",
  "studio.firstRun.card.hint":
    "Idioma, modelo de fala, microfone e atalho, um depois do outro, e um primeiro ditado para testar tudo.",
  "studio.firstRun.waits": "Os primeiros passos ainda não terminaram.",
  "studio.palette.last": "Usados por último",
  "studio.palette.actions": "Ações",
  "studio.palette.pages": "Páginas",
  "studio.palette.best": "Melhores resultados",
  "studio.palette.words": "Palavras e textos prontos",
  "studio.palette.recordings": "Gravações",
  "studio.palette.choice": "{name}: {value}",
  "studio.palette.changed": "{name}: {value}",
  "studio.palette.now": "Em uso",
  "studio.palette.quiet.on": "Ativada",
  "studio.palette.quiet.off": "Desativada",
  "studio.palette.moreModels": "Mais modelos",
  "studio.palette.export": "Exportar o texto aberto",
  "studio.palette.export.words": "salvar como arquivo, baixar, transcrição",
  "studio.palette.back": "Voltar",
  "studio.palette.move": "escolher",
  "studio.palette.run": "abrir",
  "studio.palette.esc": "Esc",
  "studio.palette.found.one": "{count} resultado",
  "studio.palette.found.other": "{count} resultados",
  "studio.palette.foundMore": "Os {count} melhores resultados",
  "studio.palette.copied": "O último ditado foi copiado.",
  "studio.palette.dictate.words": "gravar, gravação, começar, parar, voz",
  "studio.palette.ask.words": "pergunta, resposta, voz, IA, chat",
  "studio.palette.askTyping": "Digitar uma pergunta ao assistente",
  "studio.palette.paste.words": "de novo, inserir, área de transferência",
  "studio.palette.paste.where": "no app que você usou antes",
  "studio.palette.undoCancel.words": "desfazer, recuperar, esc",
  "studio.palette.retryFailed.words": "repetir, outra vez, erro",
  "studio.palette.import.words": "Importar palavras",
  "studio.palette.import.snippets": "Importar textos prontos",
  "studio.palette.import.transcripts": "Importar transcrições",
  "studio.palette.import.notes": "Adicionar uma pasta de notas",
  "studio.palette.import.words.also":
    "arquivo abrir csv json srt vtt txt lista Wispr Flow OpenWhispr OpenFlow Otter Obsidian Markdown md",
  "studio.palette.cleanupNeedsModel":
    "A revisão precisa de um modelo de texto. Você pode escolher um aqui.",
  "studio.palette.setting": "Configuração",
  "studio.firstRun.later": "Terminar depois",
  "studio.firstRun.later.toast":
    "Você pode continuar quando quiser nas configurações, em “Ajuda”.",
  "studio.firstRun.done": "feito",
  "studio.firstRun.percent": "{progress}%",
  "studio.firstRun.next": "Continuar",
  "studio.firstRun.skip": "Pular por enquanto",
  "studio.firstRun.finish": "Começar a usar o Sonolect",
  "studio.firstRun.open": "Seguir os primeiros passos",
  "studio.firstRun.again": "Seguir de novo",
  "studio.firstRun.resume": "Continuar ({done} de {all} feitos)",
  "studio.firstRun.language.name": "Idiomas",
  "studio.firstRun.language.title": "Quais idiomas você usa?",
  "studio.firstRun.language.text": "Você pode mudar os dois quando quiser.",
  "studio.firstRun.language.interface": "Idioma do Sonolect",
  "studio.firstRun.language.spoken": "Eu dito em",
  "studio.firstRun.language.single":
    "O Sonolect só reconhece {language}. É o modo mais rápido e mais confiável.",
  "studio.firstRun.language.several":
    "O Sonolect descobre sozinho qual destes idiomas você está falando, também quando você muda depois de uma pausa curta.",
  "studio.firstRun.language.none":
    "Nenhum escolhido: o Sonolect reconhece qualquer idioma. Ele erra menos quando conhece o seu.",
  "studio.firstRun.language.next":
    "Na próxima etapa, o Sonolect sugere um modelo de fala que reconhece os idiomas que você fala.",
  "studio.firstRun.model.name": "Modelo de fala",
  "studio.firstRun.model.title": "Escolha um modelo de fala",
  "studio.firstRun.model.text":
    "Ele transforma sua voz em texto neste computador. É baixado uma vez, e depois o ditado funciona sem internet.",
  "studio.firstRun.model.base": "Rápido",
  "studio.firstRun.model.baseHint":
    "Responde logo em qualquer computador. É o que mais erra.",
  "studio.firstRun.model.small": "Equilibrado",
  "studio.firstRun.model.smallHint":
    "Mais preciso, e ainda vai bem sem placa de vídeo.",
  "studio.firstRun.model.parakeet": "Rápido e preciso",
  "studio.firstRun.model.parakeetHint":
    "A melhor escolha sem placa de vídeo. Reconhece 25 idiomas europeus.",
  "studio.firstRun.model.large": "Preciso",
  "studio.firstRun.model.largeHint":
    "O melhor texto. Rápido com placa de vídeo, lento sem ela.",
  "studio.firstRun.model.best": "Recomendado",
  "studio.firstRun.model.looking":
    "Vendo o que este computador consegue fazer…",
  "studio.firstRun.model.whyMac":
    "Um Mac executa rápido o modelo mais preciso.",
  "studio.firstRun.model.whyCard":
    "Sua placa de vídeo ({card}) executa rápido o modelo mais preciso.",
  "studio.firstRun.model.whyParakeet":
    "Aqui, a fala é reconhecida no processador. O modelo “{model}” é feito para isso.",
  "studio.firstRun.model.whySmall":
    "O Sonolect não encontrou uma placa de vídeo que possa usar. O modelo equilibrado é adequado para o seu processador.",
  "studio.firstRun.model.whyBase":
    "O Sonolect não encontrou uma placa de vídeo que possa usar. O modelo rápido é o mais adequado para o seu processador.",
  "studio.firstRun.model.download": "Baixar ({size})",
  "studio.firstRun.model.meanwhile": "Você pode continuar enquanto isso.",
  "studio.firstRun.model.ready": "O modelo de fala está pronto.",
  "studio.firstRun.model.failed": "O download não funcionou.",
  "studio.firstRun.microphone.title": "O Sonolect ouve você?",
  "studio.firstRun.microphone.text":
    "Escolha seu microfone, comece o teste e diga algumas palavras. Nada é gravado.",
  "studio.firstRun.microphone.speak":
    "Diga algo: a barra deve se mover com a sua voz.",
  "studio.firstRun.microphone.silent":
    "Ainda não se ouve nada. O microfone está no mudo? Se não estiver, escolha outro.",
  "studio.firstRun.microphone.works": "O Sonolect ouve você.",
  "studio.firstRun.shortcut.name": "Atalho",
  "studio.firstRun.shortcut.title": "Teste seu atalho",
  "studio.firstRun.shortcut.text":
    "Segure estas teclas enquanto fala e solte-as quando terminar. Elas funcionam em todos os apps.",
  "studio.firstRun.shortcut.press": "Pressione-as agora. Nada é gravado aqui.",
  "studio.firstRun.shortcut.works": "O atalho funciona.",
  "studio.firstRun.shortcut.taken": "Outro app já usa estas teclas.",
  "studio.firstRun.shortcut.impossible":
    "Estas teclas não podem ser usadas neste computador.",
  "studio.firstRun.shortcut.change": "Usar outras teclas",
  "studio.firstRun.shortcut.tap":
    "Se você só tocar nelas, o Sonolect continua ouvindo até você pressioná-las de novo.",
  "studio.firstRun.shortcut.doubleTap":
    "Se você tocar nelas duas vezes, o Sonolect continua ouvindo até você pressioná-las de novo.",
  "studio.firstRun.practice.name": "Primeiro ditado",
  "studio.firstRun.practice.title": "Seu primeiro ditado",
  "studio.firstRun.practice.text":
    "Segure as teclas, diga a frase abaixo ou qualquer outra coisa e solte.",
  "studio.firstRun.practice.sentence":
    "“Olá, este é o meu primeiro ditado com o Sonolect.”",
  "studio.firstRun.practice.withoutKeys": "Começar sem as teclas",
  "studio.firstRun.practice.field": "O que você disse",
  "studio.firstRun.practice.here": "Suas palavras aparecem aqui.",
  "studio.firstRun.practice.listening":
    "O Sonolect está ouvindo. Quando terminar, solte as teclas ou pare o ditado.",
  "studio.firstRun.practice.works": "Funciona.",
  "studio.firstRun.practice.took":
    "Funciona. O texto ficou pronto {seconds} s depois que você parou.",
  "studio.firstRun.practice.next":
    "Em todos os outros apps, o texto aparece onde está o cursor.",
  "studio.firstRun.practice.kept":
    "Este ditado está na sua biblioteca, como todos os outros.",
  "studio.firstRun.options.name": "Preferências",
  "studio.firstRun.options.title": "Do jeito que você gosta",
  "studio.firstRun.options.text":
    "Não é preciso mudar nada aqui. Tudo também está nas configurações.",
  "studio.firstRun.practice.nothing":
    "Nada foi ouvido. Tente de novo, um pouco mais alto.",
  "studio.firstRun.practice.wait":
    "O modelo de fala ainda está sendo baixado. Você pode testar assim que ele chegar.",
  "studio.firstRun.practice.noModel":
    "Antes de ditar, é preciso ter um modelo de fala.",
  "studio.firstRun.practice.toModel": "Escolher um modelo de fala",
};
