/*
  رمز دعوة المعلّم (?join=) عبر مسارات التسجيل — منطق صرف بلا استيراد من Next.
  الرمز يجب أن ينجو من كل قفزة (جوجل ذهاباً وإياباً، خطأ ثم تحديث الصفحة، حساب
  موجود)؛ ضياعه يعني إنشاء حلقة جديدة بدل الانضمام لحلقة المشرف.
*/

/** كوكي قصير يحمل رمز الدعوة خلال رحلة جوجل (بجانب google_oauth_state) */
export const GOOGLE_JOIN_COOKIE = "google_oauth_join";

/** رمز بشكل صالح، أو "" — لا يُمرَّر أي نص حر إلى كوكي أو رابط */
export function cleanTeacherJoinCode(raw: unknown): string {
  const code = typeof raw === "string" ? raw.trim() : "";
  return /^[A-Za-z0-9_-]{1,64}$/.test(code) ? code : "";
}

/**
 * رمز ?join= من رابط الصفحة. رمز موجود لكنه مشوّه (نُسخ ناقصاً أو بحرف زائد) يصير رمزاً لا يطابق
 * أي حلقة، فتظهر «رابط الدعوة غير صحيح» بدل أن تتجاهله الصفحة وتعرض إنشاء حلقة.
 */
export function joinCodeFromParam(raw: string | string[] | undefined): string {
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? "";
  return value ? cleanTeacherJoinCode(value) || "invalid" : "";
}

/** بداية دخول جوجل مع حمل رمز الدعوة إن وُجد */
export function googleStartHref(joinCode: string): string {
  const code = cleanTeacherJoinCode(joinCode);
  return code ? `/api/auth/google/start?join=${encodeURIComponent(code)}` : "/api/auth/google/start";
}

/** صفحة التسجيل برمز الدعوة إن وُجد — مع معاملات إضافية (google، googleError) */
export function signupPath(joinCode: string, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams(extra);
  const code = cleanTeacherJoinCode(joinCode);
  if (code) params.set("join", code);
  const query = params.toString();
  return query ? `/signup?${query}` : "/signup";
}

/** صفحة انضمام صاحب حساب قائم بالرمز نفسه */
export function joinHalaqahPath(joinCode: string): string {
  return `/join-halaqah?join=${encodeURIComponent(joinCode)}`;
}
