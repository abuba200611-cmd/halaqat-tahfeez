/*
  سجل صلاحيات فريق الحلقة المستقلة — المصدر الوحيد (FR-014، قرار المالك 7).
  إضافة صلاحية جديدة لاحقاً = إضافة مدخل واحد هنا؛ تظهر في بطاقة المعلّم/الطالب
  وتُفرض على الخادم عبر نقطة التحقق المركزية بلا أي قائمة أخرى.

  - appliesTo: على من تنطبق (معلّم، طالب «عريف»، أو كلاهما — سجل واحد بنوعين).
  - defaultForTeacher: ضمن «مجموعة التدريس الافتراضية» التي يبدأ بها كل معلّم جديد (قرار 11، FR-082).
  - defaultForStudent: دائماً false (الطالب بلا صلاحيات حتى يمنحه المشرف، FR-069).
  - legacy: ضمن قدرات المعلّم القائمة اليوم قبل الإطلاق (FR-014)؛ يضمن اختبارٌ أنها كلها في
    مجموعة التدريس فلا يفقد معلّم قائم شيئاً (SC-005).
  - requiresFeature: ميزة يجب أن تكون مفعّلة كي تُنفَّذ الصلاحية (قيمتها المخزّنة لا تُمسّ).

  الإجراءات غير القابلة للتفويض (للمشرف وحده) في supervisor-actions.ts، لا هنا.
*/

export type PermissionSubject = "teacher" | "student";

export type PermissionDef = {
  key: string;
  labelAr: string;
  descAr: string;
  group: string;
  appliesTo: readonly PermissionSubject[];
  defaultForTeacher: boolean;
  defaultForStudent: boolean;
  legacy: boolean;
  requiresFeature?: string;
  /** تسمية ووصف الصلاحية حين يحملها طالب (صفحة الفريق) */
  student?: { labelAr: string; descAr: string };
};

export const PERMISSIONS = [
  {
    key: "wards.record",
    labelAr: "تسجيل أوراد الطلاب",
    descAr: "يسجّل حفظ الطالب ومراجعته نيابةً عنه.",
    group: "الأوراد",
    // الطالب «مسؤول الأوراد» (قرار المالك 2026-12-28): يسجّل لزميله معتمداً ثم يراجعه المعلّم
    appliesTo: ["teacher", "student"],
    defaultForTeacher: true,
    defaultForStudent: false,
    legacy: true,
    student: {
      labelAr: "مسؤول الأوراد",
      descAr: "يسجّل ورد زميله إذا نسيه. يُعتمد فوراً، ثم تراجعه أنت أو المعلّم.",
    },
  },
  {
    key: "wards.review",
    labelAr: "اعتماد الأوراد",
    descAr: "يعتمد أوراد الطلاب أو يطلب إعادتها ويقيّمها.",
    group: "الأوراد",
    appliesTo: ["teacher"],
    defaultForTeacher: true,
    defaultForStudent: false,
    legacy: true,
  },
  {
    key: "attendance.record",
    labelAr: "تسجيل الحضور والغياب",
    descAr: "يسجّل حضور طلاب الحلقة وغيابهم.",
    group: "الحضور",
    appliesTo: ["teacher", "student"],
    defaultForTeacher: true,
    defaultForStudent: false,
    legacy: true,
    student: { labelAr: "مسؤول الحضور", descAr: "يسجّل حضور زملائه وغيابهم اليوم." },
  },
  {
    key: "students.manage",
    labelAr: "إدارة الطلاب",
    descAr: "يضيف الطلاب ويعدّل بياناتهم ويوقفهم ويستعيدهم، ويعالج طلبات التسجيل (بلا حسابات دخول).",
    group: "الطلاب",
    appliesTo: ["teacher"],
    defaultForTeacher: true,
    defaultForStudent: false,
    legacy: true,
  },
  {
    key: "students.import",
    labelAr: "استيراد الطلاب",
    descAr: "يضيف طلاباً دفعة واحدة من ملف Excel أو CSV.",
    group: "الطلاب",
    appliesTo: ["teacher"],
    defaultForTeacher: true,
    defaultForStudent: false,
    legacy: true,
    requiresFeature: "student_import",
  },
  {
    key: "followup.manage",
    labelAr: "متابعة الطلاب",
    descAr: "يدير الحالات والخطط والانضباط وجداول المتابعة.",
    group: "المتابعة",
    appliesTo: ["teacher"],
    defaultForTeacher: true,
    defaultForStudent: false,
    legacy: true,
  },
  {
    key: "exams.manage",
    labelAr: "الاختبارات والشهادات",
    descAr: "يرشّح الطلاب للاختبار ويسجّل النتائج ويصدر الشهادات (المشرف هو الممتحِن افتراضياً).",
    group: "الاختبارات",
    appliesTo: ["teacher"],
    defaultForTeacher: false,
    defaultForStudent: false,
    legacy: false,
    requiresFeature: "exams",
  },
  {
    key: "messaging.parents",
    labelAr: "مراسلة أولياء الأمور",
    descAr: "يراسل أولياء أمور الطلاب. لا تُسلَّم في هذه النسخة وتظهر حين تتوفر ميزة المراسلة للحلقة المستقلة.",
    group: "التواصل",
    appliesTo: ["teacher"],
    defaultForTeacher: true,
    defaultForStudent: false,
    legacy: false,
    requiresFeature: "messaging",
  },
] as const satisfies readonly PermissionDef[];

/** مفتاح صلاحية معروف من السجل */
export type PermissionKey = (typeof PERMISSIONS)[number]["key"];

/** صلاحية بمفتاحها، أو undefined إن كان المفتاح غير معروف */
export function getPermission(key: string): PermissionDef | undefined {
  return (PERMISSIONS as readonly PermissionDef[]).find((permission) => permission.key === key);
}

/** صلاحيات تنطبق على نوع الصاحب (بترتيب السجل) */
export function permissionsFor(subject: PermissionSubject): PermissionDef[] {
  return (PERMISSIONS as readonly PermissionDef[]).filter((permission) => permission.appliesTo.includes(subject));
}
