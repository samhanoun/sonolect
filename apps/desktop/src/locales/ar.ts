import type { LocaleKeys } from "./en";

export const ar: Partial<Record<LocaleKeys, string>> = {
  "nav.transforms": "التحويلات",

  "error.micUnavailable": "التقاط الميكروفون غير متاح في هذه البيئة.",
  "error.mediaRecorderUnsupported":
    "MediaRecorder غير مدعوم في بيئة سطح المكتب هذه.",
  "error.recordingError": "خطأ أثناء التسجيل الصوتي.",
  "error.sendFailed": "تعذر إرسال التسجيل إلى الخادم.",
  "error.micPermissionDenied": "تم رفض إذن الميكروفون أو أنه غير متاح.",

  // Note sync between devices
  "studio.sync.title": "المزامنة بين الأجهزة",
  "studio.sync.subtitle":
    "ملاحظاتك على كل أجهزتك، مشفّرة من طرف إلى طرف: يحتفظ بها خادم المزامنة لكنه لا يستطيع قراءتها.",
  "studio.sync.server": "خادم المزامنة: {server}",
  "studio.sync.audioStays":
    "تبقى التسجيلات على الجهاز الذي سجّلها. تُزامَن الملاحظات فقط.",
  "studio.sync.offState": "المزامنة متوقفة.",
  "studio.sync.onState": "المزامنة مفعّلة.",
  "studio.sync.turnOn": "تفعيل المزامنة",
  "studio.sync.turningOn": "جارٍ التفعيل…",
  "studio.sync.join": "الانضمام برمز",
  "studio.sync.joinLabel": "رمز المزامنة من جهازك الآخر",
  "studio.sync.joinSubmit": "انضمام",
  "studio.sync.joining": "جارٍ الانضمام…",
  "studio.sync.cancel": "إلغاء",
  "studio.sync.warning": "الانضمام يشارك كل ملاحظة مع كل من يملك هذا الرمز.",
  "studio.sync.lastSync": "آخر مزامنة: {time}.",
  "studio.sync.neverSynced": "لم تتم المزامنة بعد.",
  "studio.sync.syncing": "جارٍ المزامنة…",
  "studio.sync.syncNow": "زامِن الآن",
  "studio.sync.showCode": "إظهار الرمز",
  "studio.sync.hideCode": "إخفاء الرمز",
  "studio.sync.codeHint":
    "على هاتفك، امسح رمز QR هذا باستخدام Sonolect (Settings، Sync، Scan code)، وليس بتطبيق الكاميرا. على حاسوب آخر، اختر «الانضمام برمز» واكتب الرمز.",
  "studio.sync.codeLabel": "رمز المزامنة",
  "studio.sync.qrLabel": "رمز QR للانضمام إلى هذه المزامنة",
  "studio.sync.turnOff": "إيقاف المزامنة",
  "studio.sync.turnOffQuestion": "هل تريد إيقاف المزامنة على هذا الجهاز؟",
  "studio.sync.keepServer": "الاحتفاظ بنسخة الخادم",
  "studio.sync.keepServerHint":
    "تواصل أجهزتك الأخرى المزامنة. ويمكن لهذا الجهاز الانضمام مجددًا بالرمز.",
  "studio.sync.deleteServer": "حذف نسخة الخادم",
  "studio.sync.deleteServerHint":
    "سترى أجهزتك الأخرى «تم حذف هذه المزامنة» وستوقف المزامنة. يحتفظ كل جهاز بملاحظاته.",
  "studio.sync.turningOff": "جارٍ الإيقاف…",
  "studio.sync.notesKept": "تبقى ملاحظاتك على هذا الجهاز.",
  "studio.sync.error.unauthorized": "لا يقبل الخادم مفتاح المزامنة هذا.",
  "studio.sync.error.deleted": "تم حذف هذه المزامنة.",
  "studio.sync.error.tooLarge": "إحدى الملاحظات أكبر من أن تُزامَن.",
  "studio.sync.error.server": "المزامنة غير متاحة حاليًا.",
  "studio.sync.error.offline":
    "غير متصل. ستُزامَن الملاحظات عند عودتك إلى الاتصال.",
  "studio.sync.notice.quota":
    "مساحة المزامنة ممتلئة. احذف بعض الملاحظات لمزامنة الجديدة.",
  "studio.sync.notice.newerSchema": "حدّث Sonolect لمزامنة كل الملاحظات.",
  "studio.sync.pairing.invalid": "هذا ليس رمز مزامنة من Sonolect.",
  "studio.sync.pairing.version": "حدّث Sonolect لاستخدام هذا الرمز.",
  "studio.sync.pairing.length": "تحقّق من الرمز: يتكوّن من 56 حرفًا.",
  "studio.sync.pairing.typo": "أحد الأحرف خاطئ.",
  "studio.sync.preview": "تعمل المزامنة في التطبيق المثبّت.",
  "studio.sync.deleteAllHint": "تتوقف المزامنة على هذا الجهاز أيضًا.",
  "studio.sync.deleteAllServer":
    "المزامنة مفعّلة. هل تريد أيضًا حذف نسخة ملاحظاتك على الخادم؟ «موافق» يحذفها: ستوقف أجهزتك الأخرى المزامنة وتحتفظ بملاحظاتها. «إلغاء» يُبقيها لها.",
  "studio.privacy.problemSync": "المزامنة: {reason}",
  "studio.library.synced": "متزامنة",
  "studio.library.noAudio": "يبقى التسجيل على الجهاز الذي سجّله.",
  "studio.library.conflictOf": "نسخة تعارض من ملاحظة {date}",
  "studio.library.conflictCopy": "نسخة تعارض",
  "native.syncNotAvailable": "المزامنة غير متاحة في هذا الإصدار من Sonolect.",
  "native.syncKeychainLinux":
    "المزامنة غير متاحة على هذا النظام: فهي تحفظ مفتاحها في سلسلة مفاتيح (Secret Service، مثل GNOME Keyring أو KWallet)، ولا تعمل أي واحدة منها.",
  "native.syncKeychainUnavailable":
    "المزامنة غير متاحة على هذا النظام: تعذّر فتح سلسلة المفاتيح.",
  "native.syncKeychainFailed":
    "تعذّرت قراءة مفتاح المزامنة أو حفظه في سلسلة المفاتيح.",
  "native.syncInvalidKey": "هذا ليس مفتاح مزامنة صالحًا.",
  "native.syncKeyExists": "المزامنة مفعّلة بالفعل بمفتاح آخر. أوقفها أولًا.",
  "native.syncStateFailed": "تعذّر حفظ حالة المزامنة.",
  "native.syncInterrupted": "انقطعت المزامنة.",
  "native.syncInvalidNote": "ملاحظة متزامنة غير صالحة.",
  // Speaker detection
  "studio.speakers.detect": "اكتشاف المتحدثين",
  "studio.speakers.oneRecording":
    "لا يمكن التعرّف على المتحدثين إلا في نص من تسجيل واحد.",
  "studio.speakers.count": "المتحدثون",
  "studio.speakers.auto": "تلقائي",
  "studio.speakers.label": "المتحدث {number}",
  "studio.speakers.consent":
    "هل تريد تنزيل نموذج المتحدثين بحجم {size}؟ يبقى صوتك على هذا الجهاز.",
  "studio.speakers.download": "تنزيل",
  "studio.speakers.notNow": "ليس الآن",
  "studio.speakers.downloading": "جارٍ تنزيل نموذج المتحدثين… {progress}%",
  "studio.speakers.keepOrReplace":
    "بعض المقاطع لها أسماء بالفعل. هل تريد الاحتفاظ بها أم استبدالها؟",
  "studio.speakers.keep": "الاحتفاظ بالأسماء",
  "studio.speakers.replace": "استبدال الأسماء",
  "studio.speakers.cancel": "إلغاء",
  "studio.speakers.detecting": "جارٍ اكتشاف المتحدثين… {progress}%",
  "studio.speakers.found.one": "تم العثور على متحدث واحد.",
  "studio.speakers.found.other":
    "عدد المتحدثين الذين تم العثور عليهم: {count}.",
  "studio.speakers.noSpeech": "لم يُعثر على كلام في هذا التسجيل.",
  "studio.speakers.stale": "فُتح تفريغ آخر، لذلك لم يتغير أي اسم.",
  "studio.speakers.legend": "المتحدثون في هذا التفريغ",
  "studio.speakers.rename": "إعادة تسمية {name} في كل مكان",
  "studio.speakers.segments.one": "مقطع واحد",
  "studio.speakers.segments.other": "عدد المقاطع: {count}",
  "studio.settings.speakerModelTitle": "نموذج المتحدثين",
  "studio.settings.speakerModelMeta": "اكتشاف المتحدثين · المعالج",
  "studio.settings.speakerModelReady":
    "نموذج المتحدثين موجود على هذا الكمبيوتر.",
  "studio.settings.speakerModelMissing":
    "نزّله مرة واحدة لمعرفة من يتحدث في التسجيل. يبقى صوتك على هذا الجهاز.",
  "studio.settings.speakerModelInstall": "تنزيل نموذج المتحدثين",
  "studio.settings.speakerModelReinstall": "إعادة تثبيت نموذج المتحدثين",
  "studio.settings.speakerModelDownloaded":
    "تم تنزيل نموذج المتحدثين والتحقق من المجموع الاختباري.",
  "native.speakersCancelled": "أُلغي اكتشاف المتحدثين.",
  "native.speakersBusy": "اكتشاف المتحدثين قيد التشغيل بالفعل.",
  "native.speakerCount": "اختر عددًا من المتحدثين بين 2 و8.",
  "native.speakerModelMissing": "نزّل نموذج المتحدثين أولًا.",
  "native.speakerModelDamaged":
    "كان نموذج المتحدثين تالفًا وتمت إزالته. نزّله مرة أخرى.",
  "native.speakersStillRecording": "أنهِ التسجيل قبل اكتشاف المتحدثين.",
  "native.speakerModelUnreadable": "تعذّرت قراءة نموذج المتحدثين: {reason}",
  "native.speakerModelLoad": "تعذّر تحميل نموذج المتحدثين: {reason}",
  "native.speakerModelFailed": "فشل نموذج المتحدثين: {reason}",
  // High-quality recording
  "studio.storage.format": "حفظ التسجيلات بصيغة",
  "studio.storage.wav": "جودة الكلام (WAV، 16 كيلوهرتز أحادي)",
  "studio.storage.opus": "جودة الكلام، مضغوط (Opus، أصغر بعشر مرات)",
  "studio.storage.hq":
    "جودة عالية (Opus، 48 كيلوهرتز، ستيريو إذا كان المصدر ستيريو)",
  "studio.storage.savedWav":
    "تُحفظ التسجيلات الجديدة بصيغة WAV بجودة الكلام. وتبقى التسجيلات المضغوطة مضغوطة.",
  "studio.storage.savedHq":
    "تُحفظ التسجيلات الجديدة بتردد 48 كيلوهرتز، وبالستيريو إذا كان المصدر ستيريو. وتُضغط الملفات المستوردة والتسجيلات الأقدم بجودة الكلام.",
  "studio.signal.meta": "16 كيلوهرتز · أحادي · على الجهاز",
  "studio.signal.metaHigh": "48 كيلوهرتز · ستيريو عند توفره · على الجهاز",
  "studio.library.saveAudio": "حفظ الصوت",
  "studio.source.systemHint":
    "يسجّل زر التسجيل ما يُشغَّل على هذا الكمبيوتر، مثل اجتماع أو فيديو. وكذلك اختصار الإملاء إذا ضُغط وSonolect في المقدمة. أما الإملاء في التطبيقات الأخرى والفقاعة فيستخدمان الميكروفون دائمًا.",
  "native.invalidPcmFormat": "معدل العينات أو عدد القنوات غير صالح.",
  "native.invalidPcmFrames": "صوت PCM بدقة 16 بت أو حجم إطار غير صالح.",
  "native.pcmFormatChanged": "تغيّر تنسيق الصوت أثناء التسجيل.",
  "native.invalidQuality": "جودة التسجيل غير صالحة.",
  "native.cannotConvert": "تعذّر تحويل الصوت: {reason}",
};
