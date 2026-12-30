/*
  سجل مزايا النظام — المصدر الوحيد للحقيقة. إضافة ميزة جديدة لاحقاً =
  إضافة مدخل واحد هنا (+ صفحاتها)، وستظهر لكل الجوامع بإعداداتها تلقائياً،
  ولمشرف الحلقة المستقلة في «مميزات حلقتي» بحسب تصنيفها (009).
  "ready" = متاحة الآن للتفعيل/التعطيل لكل جامع، "soon" = قادمة وتظهر
  كبطاقة "قريباً" معطّلة لا يمكن تفعيلها.

  009: كل مدخل يحمل نطاق توفّره (scope) وتصنيفه للحلقة المستقلة (standalone):
  - status: ready (تُفعَّل افتراضياً ويبدّلها المشرف) | soon (بطاقة «قريباً») |
    deferred (مؤجَّلة، لا تُعرض) | mosque_only (للجامع فقط، لا تُعرض).
  - adapted: تحتاج تكييفاً عن نسخة الجامع. gate: "standalone_only" = لا تُفحص لحلقات الجوامع اليوم.
  - مدخل بلا حقل standalone = mosque_only. ومدخل scope "standalone" لا يظهر في FEATURES (الجوامع).
  FEATURES (للجامع) مشتق من FEATURE_REGISTRY بالترتيب نفسه وبالحقول نفسها كما كانت، فلا يتغير شيء عند الجوامع.
*/

export type FeatureStatus = "ready" | "soon";

export type Feature = {
  key: string;
  nameAr: string;
  descriptionAr: string;
  defaultEnabled: boolean;
  status: FeatureStatus;
};

/** تصنيف الميزة للحلقة المستقلة */
export type StandaloneStatus = "ready" | "soon" | "deferred" | "mosque_only";
export type StandaloneGate = "all" | "standalone_only";
export type StandaloneSpec = { status: StandaloneStatus; adapted: boolean; gate: StandaloneGate };

/** نطاق التوفّر: جامع فقط | حلقة مستقلة فقط | الاثنان */
export type FeatureScope = "mosque" | "standalone" | "both";

/** مدخل السجل الكامل (الجامع + المستقلة) */
export type RegistryFeature = Feature & { scope: FeatureScope; standalone: StandaloneSpec };

/** مدخل كما يُكتب: scope وstandalone اختياريان (الافتراضي: للجامع فقط) */
type FeatureEntry = Feature & { scope?: FeatureScope; standalone?: Partial<StandaloneSpec> & Pick<StandaloneSpec, "status"> };

const ENTRIES: readonly FeatureEntry[] = [
  {
    key: "halaqat",
    nameAr: "الحلقات",
    descriptionAr: "ربط حلقات الجامع بمعلّميها عبر رمز الدعوة، ومتابعة طلاب كل حلقة.",
    defaultEnabled: true,
    status: "ready",
  },
  {
    key: "registration",
    nameAr: "التسجيل العام",
    descriptionAr: "رابط عام يستقبل رغبات الطلاب الجدد، وتوزّعهم أنت على الحلقات.",
    defaultEnabled: true,
    status: "ready",
    standalone: { status: "ready", adapted: true },
  },
  {
    key: "stats",
    nameAr: "الإحصائيات",
    descriptionAr: "لوحة أرقام حية لكل حلقة وللجامع كله، من قاعدة الحلقات مباشرة.",
    defaultEnabled: true,
    status: "ready",
    standalone: { status: "ready", adapted: true },
  },
  {
    key: "brain",
    nameAr: "خريطة الجامع",
    descriptionAr: "خريطة شبكية حية تُبنى تلقائياً من بيانات الجامع: حلقات ومعلّمون وطلاب وتسجيل.",
    defaultEnabled: true,
    status: "ready",
  },
  {
    key: "families",
    nameAr: "الأسر",
    descriptionAr: "تنظيم أسر الجامع ومتابعة أفرادها من الطلاب وأولياء الأمور.",
    defaultEnabled: false,
    status: "ready",
  },
  {
    key: "committees",
    nameAr: "اللجان",
    descriptionAr: "لجان الجامع وأعضاؤها ومهامها بلوحة متابعة بسيطة.",
    defaultEnabled: false,
    status: "ready",
  },
  {
    key: "weekly_evaluation",
    nameAr: "التقييم الأسبوعي",
    descriptionAr: "تقييم أسبوعي للطلاب والأسر بمعايير يحددها الجامع، مع ترتيب النتائج.",
    defaultEnabled: false,
    status: "ready",
    standalone: { status: "soon", adapted: false },
  },
  {
    key: "archive",
    nameAr: "أرشيف الأنشطة",
    descriptionAr: "صور وروابط فيديو لأنشطة الجامع، مرتبة بالتاريخ وموسومة بالحلقة أو الأسرة أو اللجنة.",
    defaultEnabled: false,
    status: "ready",
    standalone: { status: "soon", adapted: false },
  },
  {
    key: "badges",
    nameAr: "الأوسمة",
    descriptionAr: "أوسمة إنجاز وتحفيز تمنحها للطلاب والأسر والأعضاء، وتظهر في خريطة الجامع.",
    defaultEnabled: false,
    status: "ready",
    standalone: { status: "soon", adapted: false },
  },
  {
    key: "weekly_schedule",
    nameAr: "الجدول الأسبوعي",
    descriptionAr: "جدول الجامع الأسبوعي بالفترات والأوقات، مع رابط عام لمشاركته.",
    defaultEnabled: false,
    status: "ready",
    standalone: { status: "soon", adapted: false },
  },
  {
    key: "reports",
    nameAr: "التقارير",
    descriptionAr: "تقارير دورية بأرقام الجامع، قابلة للطباعة والتصدير.",
    defaultEnabled: false,
    status: "ready",
    standalone: { status: "ready", adapted: false, gate: "standalone_only" },
  },
  {
    key: "honor_board",
    nameAr: "لوحة الشرف",
    descriptionAr: "ترتيب الحلقات والطلاب بدرجات التفاعل في الحلقات وبرامج الجامع، مع منصّة المتصدّرين.",
    defaultEnabled: true,
    status: "ready",
    standalone: { status: "ready", adapted: true },
  },
  {
    key: "agent",
    nameAr: "المساعد الذكي",
    descriptionAr: "مساعد أثر: يجيب عن بيانات الجامع من أقسامها، ويقترح إجراءات لا تُنفَّذ إلا بموافقتك.",
    defaultEnabled: false,
    status: "ready",
    standalone: { status: "soon", adapted: false },
  },
  {
    key: "exams",
    nameAr: "الاختبارات والشهادات",
    descriptionAr: "ترشيح الطلاب لاختبارات الحفظ، وجلسات بلجان ممتحنة، ونتائج تصل للطالب وولي الأمر، وشهادات قابلة للتحقق.",
    defaultEnabled: false,
    status: "ready",
    standalone: { status: "ready", adapted: true },
  },
  {
    key: "discipline",
    nameAr: "الانضباط والمتابعة",
    descriptionAr:
      "سُلّم غياب ومخالفات متدرّج بإشعار الأولياء، وخطابات وتعهّدات قابلة للطباعة، وكشف متابعة شهري لكل حلقة.",
    defaultEnabled: false,
    status: "ready",
    standalone: { status: "ready", adapted: false },
  },
  {
    key: "permits",
    nameAr: "تصاريح الحلقات",
    descriptionAr:
      "تصريح لكل حلقة بالعام الدراسي: إصدار وتجديد وإيقاف وسحب يدوي مسجَّل، مع اقتراحات تلقائية (قلة الطلاب، موعد التجديد، الترقية إلى مجمع).",
    defaultEnabled: false,
    status: "ready",
  },
  {
    key: "teacher_eval",
    nameAr: "تقييم المعلّمين والحوافز",
    descriptionAr:
      "نموذج تقييم سنوي/فصلي لكل معلّم بمعايير وأوزان يضبطها الجامع، ومؤشرات تُملأ تلقائياً، وتوصية بالتجديد، وتقرير حوافز للعرض والطباعة.",
    defaultEnabled: false,
    status: "ready",
  },
  {
    key: "whatsapp",
    nameAr: "إشعارات واتساب",
    descriptionAr:
      "رسائل واتساب بأرقام معتمدة (قوالب) لأولياء الأمور عند اعتماد الأوراد وإنذارات الغياب ونتائج الاختبارات وإصدار الشهادات — بموافقة صريحة من ولي الأمر وسقف يومي لكل جامع وكل رقم.",
    defaultEnabled: false,
    status: "ready",
  },
  {
    key: "messaging",
    nameAr: "المراسلة الداخلية",
    descriptionAr:
      "محادثات داخل التطبيق بين المعلّم وأولياء الأمور والطلاب، وبين إدارة الجامع والمعلّمين — نص فقط بلا HTML، مع عدّاد غير مقروء وإشعارات فورية.",
    defaultEnabled: false,
    status: "ready",
    standalone: { status: "deferred", adapted: false },
  },
  {
    key: "juz_progress",
    nameAr: "تقدّم الأجزاء وتصنيف المراجعة",
    descriptionAr:
      "شريط تقدّم الحفظ بالأجزاء (شبكة ٣٠ جزءاً) في لوحات الطالب وولي الأمر والمعلّم، مع تصنيف المراجعة اليومية: حفظ جديد والكبرى والصغرى، وعدّادات لآخر ٧ و٣٠ يوماً. عرض قراءة فقط.",
    defaultEnabled: true,
    status: "ready",
    standalone: { status: "ready", adapted: false, gate: "standalone_only" },
  },
  {
    key: "review_tracks",
    nameAr: "تصنيف المراجعة",
    descriptionAr:
      "تصنيف مراجعة الطالب اليومية إلى الكبرى (المجاورة للحفظ الجديد) والصغرى (ما بعدها) في سجل الطالب ووارد المعلّم، مع ضبط عدد الصفحات المجاورة والتسمية لكل جامع.",
    defaultEnabled: true,
    status: "ready",
    standalone: { status: "ready", adapted: false },
  },
  {
    key: "supervisor_visits",
    nameAr: "زيارات المشرف التربوي",
    descriptionAr:
      "جدولة زيارات المشرفين لحلقات الجامع وتسجيلها: تقييم بمعايير يضبطها الجامع، درجة كلية، ملاحظات وتوصيات، وتقرير قابل للطباعة يراه معلّم الحلقة.",
    defaultEnabled: false,
    status: "ready",
  },
  {
    key: "fees",
    nameAr: "الرسوم والاشتراكات",
    descriptionAr:
      "تسجيل الرسوم والاشتراكات (خطط، مستحقات لكل فترة، دفعات وإيصالات قابلة للطباعة، إعفاءات، تصدير CSV) — سجل يدوي فقط بلا بوابة دفع، ويراه ولي الأمر قراءةً فقط والمعلّم كحالة.",
    defaultEnabled: false,
    status: "ready",
  },
  {
    key: "auto_assign",
    nameAr: "التوزيع الآلي وقائمة الانتظار",
    descriptionAr:
      "توزيع التسجيلات الجديدة آلياً على أنسب حلقة فيها مقاعد حسب السعة ومعايير العمر والمستوى، وقائمة انتظار مرتّبة تُرقّي أول مطابق عند خلوّ مقعد — مع بقاء التوزيع اليدوي متاحاً دائماً.",
    defaultEnabled: false,
    status: "ready",
  },
  {
    key: "error_grading",
    nameAr: "تقييم الورد بنقاط الأخطاء",
    descriptionAr:
      "المعلّم يعدّ أخطاء الورد بأنواعها (حفظ، تردد/تلقين، تجويد، تشكيل) فتُحسب الدرجة والتقدير فورياً من خصومات يضبطها الجامع، وتظهر للطالب وولي الأمر ومتوسطها في تقرير الحلقة الشهري.",
    defaultEnabled: false,
    status: "ready",
    standalone: { status: "ready", adapted: false },
  },
  {
    key: "student_import",
    nameAr: "استيراد الطلاب من Excel/CSV",
    descriptionAr:
      "رفع ملف .xlsx أو .csv لإضافة طلاب دفعة واحدة: معاينة بأخطاء كل صف، كشف التكرار، ثم تأكيد. لمدير الجامع ولمعلّم حلقته.",
    defaultEnabled: true,
    status: "ready",
    standalone: { status: "ready", adapted: false },
  },
  {
    key: "qr_attendance",
    nameAr: "الحضور بالرمز",
    descriptionAr:
      "المعلّم يعرض رمز QR دوّاراً (يتجدد كل ٣٠ ثانية) والطلاب يمسحونه من جوالهم لتسجيل حضورهم في سجل الحضور نفسه — بلا تحديد موقع، ويبقى التعديل اليدوي متاحاً.",
    defaultEnabled: false,
    status: "ready",
    standalone: { status: "ready", adapted: false },
  },
  {
    key: "integrations",
    nameAr: "ربط الأنظمة",
    descriptionAr:
      "ربط بيانات جامعك بأنظمتك الأخرى: مفاتيح وصول للقراءة فقط (طلاب، حلقات، حضور، تقدّم)، وإشعارات تلقائية موقَّعة بأحداث الجامع، وتصدير ملفات CSV — كلها مقيّدة بجامعك وبلا أي بيانات حساسة.",
    defaultEnabled: false,
    status: "ready",
  },
  {
    key: "knights",
    nameAr: "فارس الأسبوع والشهر",
    descriptionAr:
      "يُعلَن تلقائياً فارس كل أسبوع وشهر بدرجة تجمع الحفظ والمراجعة المعتمدين، مع لوحة المتميزين (الدرجة، انضباط الحضور، انتظام التسميع). للمشرف والمعلّم فقط، ولا يراها الطلاب ولا أولياء الأمور.",
    defaultEnabled: true,
    status: "ready",
    scope: "standalone",
    standalone: { status: "ready", adapted: false },
  },
];

const MOSQUE_ONLY: StandaloneSpec = { status: "mosque_only", adapted: false, gate: "all" };

function toRegistryFeature(entry: FeatureEntry): RegistryFeature {
  const standalone: StandaloneSpec = entry.standalone
    ? { status: entry.standalone.status, adapted: entry.standalone.adapted ?? false, gate: entry.standalone.gate ?? "all" }
    : MOSQUE_ONLY;
  const scope: FeatureScope = entry.scope ?? (standalone.status === "mosque_only" ? "mosque" : "both");
  return {
    key: entry.key,
    nameAr: entry.nameAr,
    descriptionAr: entry.descriptionAr,
    defaultEnabled: entry.defaultEnabled,
    status: entry.status,
    scope,
    standalone,
  };
}

/** السجل الكامل (الجامع + المستقلة) — المصدر الذي تُشتق منه كل القوائم */
export const FEATURE_REGISTRY: readonly RegistryFeature[] = ENTRIES.map(toRegistryFeature);

/** مزايا الجامع: scope !== "standalone" بالترتيب نفسه وبالحقول الأصلية الخمسة فقط (لا يتغير شيء عند الجوامع) */
export const FEATURES: readonly Feature[] = FEATURE_REGISTRY.filter((feature) => feature.scope !== "standalone").map(
  ({ key, nameAr, descriptionAr, defaultEnabled, status }) => ({ key, nameAr, descriptionAr, defaultEnabled, status }),
);

/** مزايا الحلقة المستقلة (كل ما نطاقه ليس «جامع فقط»؛ العرض يصفّيها بـstandalone.status) */
export const STANDALONE_FEATURES: readonly RegistryFeature[] = FEATURE_REGISTRY.filter(
  (feature) => feature.scope !== "mosque",
);

/** ميزة من السجل بمفتاحها، أو undefined إن كان المفتاح غير معروف */
export function getFeature(key: string): Feature | undefined {
  return FEATURES.find((feature) => feature.key === key);
}

/** ميزة من السجل الكامل (الجامع + المستقلة) بمفتاحها، أو undefined */
export function getAnyFeature(key: string): RegistryFeature | undefined {
  return FEATURE_REGISTRY.find((feature) => feature.key === key);
}

export type StandaloneFeatureCard = { feature: RegistryFeature; enabled: boolean; toggleable: boolean };

/**
 * بطاقات «مميزات حلقتي»: الجاهزة (ready) قابلة للتبديل — لا صف = مفعّلة (قرار 15) —
 * و«قريباً» (soon) بطاقة معطّلة غير قابلة للتبديل؛ والمؤجَّلة وللجامع فقط لا تُعرض (FR-005).
 * states: مفتاح ← مفعّلة؟ لما سجّله المشرف فقط (غياب المفتاح = الافتراضي).
 */
export function standaloneFeatureCards(states: Readonly<Record<string, boolean>>): StandaloneFeatureCard[] {
  const cards: StandaloneFeatureCard[] = [];
  for (const feature of STANDALONE_FEATURES) {
    if (feature.standalone.status === "ready") {
      cards.push({ feature, enabled: states[feature.key] ?? true, toggleable: true });
    } else if (feature.standalone.status === "soon") {
      cards.push({ feature, enabled: false, toggleable: false });
    }
  }
  return cards;
}

/** حوّل حالات المزايا إلى خريطة {مفتاح: مفعّل؟} — "قريباً" دائماً غير مفعّلة */
export function effectiveFeatures(
  states: readonly { key: string; status: FeatureStatus; enabled: boolean }[],
): Record<string, boolean> {
  return Object.fromEntries(states.map((state) => [state.key, state.enabled && state.status === "ready"]));
}
