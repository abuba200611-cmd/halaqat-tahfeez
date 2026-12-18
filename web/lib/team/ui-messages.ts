/*
  نصوص واجهة فريق الحلقة (009): رسائل الأخطاء وأسماء أنواع السجل بالعربية البسيطة.
  الخادم يردّ برسالة عربية عادة؛ الرمز احتياط حين تغيب. دالتان نقيتان بلا React.
*/

const CODE_MESSAGES: Record<string, string> = {
  SUPERVISOR_CAP: "وصلت الحلقة للحد الأقصى من المشرفين",
  LAST_SUPERVISOR: "لا يمكن تخفيض آخر مشرف في الحلقة",
  NOT_ASSISTANT: "هذا الحساب ليس معلّماً",
  NOT_SUPERVISOR: "هذا الحساب ليس مشرفاً",
  TARGET_SUSPENDED: "هذا الحساب موقوف، فعّله أولاً",
};

export function teamErrorMessage(body: { error?: unknown; code?: unknown } | null | undefined): string {
  if (typeof body?.error === "string" && body.error !== "") return body.error;
  if (typeof body?.code === "string" && CODE_MESSAGES[body.code]) return CODE_MESSAGES[body.code];
  return "تعذّر تنفيذ الطلب، حاول مرة أخرى";
}

const KIND_LABELS: Record<string, string> = {
  "permission.grant": "منح صلاحية",
  "permission.revoke": "سحب صلاحية",
  "supervisor.promote": "ترقية لمشرف",
  "supervisor.demote": "تخفيض لمعلّم",
  "feature.enable": "تفعيل ميزة",
  "feature.disable": "إيقاف ميزة",
  "account.parent_create": "إنشاء حساب ولي أمر",
  "account.parent_reset": "إعادة إصدار حساب ولي أمر",
  "account.parent_link": "ربط ولي أمر بطالب",
  "account.student_create": "إنشاء حساب طالب",
  "registration.accept": "قبول طلب تسجيل",
  "registration.reject": "رفض طلب تسجيل",
};

export function eventKindLabel(kind: string): string {
  return KIND_LABELS[kind] ?? kind;
}
