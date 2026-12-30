/*
  إجراءات «للمشرف فقط» غير القابلة للتفويض أبداً — مصدر واحد (FR-017، قرار المالك 9).
  لا يملكها معلّم ولا طالب مهما مُنح من صلاحيات.

  legacySupervisorOnly: هل هي محصورة بالمشرف **اليوم** في الكود (فحص role === "supervisor")؟
  - حلقة جامع لم تبدأ مستقلة: يُنفَّذ فقط ما علامته true، فيبقى سلوكها بالحرف (FR-033).
  - حلقة بصلاحيات فردية (مستقلة أو بدأت مستقلة): تُنفَّذ كلها (isEnforcedFor).
  استثناء صريح: accounts.parent_link كان متاحاً لأي معلّم، وحسم المالك (قرار 18/22) أنه للمشرف وحده.
*/

export type SupervisorActionDef = {
  key: string;
  labelAr: string;
  legacySupervisorOnly: boolean;
};

export const SUPERVISOR_ACTIONS = [
  { key: "team.permissions", labelAr: "منح الصلاحيات وسحبها", legacySupervisorOnly: false },
  { key: "team.manage", labelAr: "إدارة الفريق (ترقية، تخفيض، إيقاف، تفعيل)", legacySupervisorOnly: true },
  { key: "halaqah.features", labelAr: "تفعيل مميزات الحلقة", legacySupervisorOnly: false },
  { key: "halaqah.settings", labelAr: "إعدادات الحلقة", legacySupervisorOnly: true },
  { key: "halaqah.productivity", labelAr: "إنتاجية الحلقة", legacySupervisorOnly: true },
  { key: "halaqah.invites", labelAr: "روابط الدعوة وتجديدها", legacySupervisorOnly: true },
  { key: "halaqah.join_mosque", labelAr: "الانضمام لجامع", legacySupervisorOnly: true },
  { key: "accounts.student_credentials", labelAr: "بيانات دخول الطالب وإعادة كلمة مروره", legacySupervisorOnly: true },
  { key: "accounts.student_create", labelAr: "إنشاء طالب بحساب دخول", legacySupervisorOnly: false },
  { key: "accounts.student_unlink", labelAr: "إلغاء دخول الطالب", legacySupervisorOnly: true },
  { key: "accounts.student_link_code", labelAr: "رمز ربط حساب الطالب", legacySupervisorOnly: true },
  { key: "accounts.parent_create", labelAr: "إنشاء حساب ولي أمر وإعادة إصداره", legacySupervisorOnly: false },
  { key: "accounts.parent_link", labelAr: "ربط ولي أمر بطالب", legacySupervisorOnly: false },
  { key: "accounts.parent_unlink", labelAr: "إلغاء ربط ولي الأمر", legacySupervisorOnly: true },
  { key: "students.rename", labelAr: "تعديل اسم الطالب", legacySupervisorOnly: true },
  { key: "students.delete", labelAr: "حذف طالب", legacySupervisorOnly: true },
  { key: "students.clear", labelAr: "مسح قائمة الطلاب", legacySupervisorOnly: true },
  { key: "wards.personal_review", labelAr: "اعتماد الأوراد الشخصية للمعلّمين", legacySupervisorOnly: false },
  { key: "danger_zone", labelAr: "منطقة الخطر في الإعدادات", legacySupervisorOnly: true },
] as const satisfies readonly SupervisorActionDef[];

export type SupervisorActionKey = (typeof SUPERVISOR_ACTIONS)[number]["key"];

/** إجراء بمفتاحه، أو undefined إن كان المفتاح غير معروف */
export function getSupervisorAction(key: string): SupervisorActionDef | undefined {
  return (SUPERVISOR_ACTIONS as readonly SupervisorActionDef[]).find((action) => action.key === key);
}

/**
 * هل يُفرض «للمشرف فقط» على هذا الإجراء في هذه الحلقة؟
 * permissionScoped = حلقة مستقلة أو بدأت مستقلة ← تُفرض كلها.
 * غير ذلك (حلقة جامع أصلية) ← فقط ما كان محصوراً بالمشرف قبل الإطلاق.
 */
export function isEnforcedFor(action: SupervisorActionDef, permissionScoped: boolean): boolean {
  return permissionScoped || action.legacySupervisorOnly;
}
