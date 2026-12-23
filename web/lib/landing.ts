/*
  بوابة الصفحة الترحيبية (/welcome) — منطق صرف بلا أي استيراد من Next،
  على نمط lib/hosts.ts: يُستخدم من proxy.ts (بيئة مستقلة عن الوحدات
  الخادمية) ومن مكوّنات /welcome معاً، فيبقى القرار ومسار العودة الآمن
  متطابقين في الموضعين.
*/

/*
  كوكيات جلسات الأدوار الأربعة (أسماء lib/auth.ts وparent-auth.ts
  وmosque-auth.ts). وجود أيّها = زائر مسجّل دخوله.
  الأسماء منسوخة نصاً لأن proxy لا يستطيع استيراد وحدات server-only.
*/
export const SESSION_COOKIES: readonly string[] = [
  "halaqa_session", // المعلّم
  "halaqa_student", // الطالب
  "halaqa_parent", // وليّ الأمر
  "mosque_admin_session", // مدير الجامع
];

/**
 * كوكيات أدوار أُزيلت من المنصة: لا تُعدّ جلسة دخول (لا تمنع الترحيب)،
 * وتُمسح من المتصفحات القديمة عبر /api/auth/clear-stale.
 */
export const LEGACY_SESSION_COOKIES: readonly string[] = [
  "association_admin_session", // مدير الجمعية (الدور أُزيل)
];

/**
 * هل كوكي جلسة الدور موجود؟ في الإنتاج تُكتب الجلسات ببادئة __Host-
 * (lib/session-cookie.ts) والقديمة تبقى بلا بادئة حتى تنتهي — نفحص الاسمين.
 */
export function hasSessionCookieNamed(get: (name: string) => unknown, base: string): boolean {
  return get(`__Host-${base}`) !== undefined || get(base) !== undefined;
}

/** كوكي «مرّ بالترحيب» — تضبطه صفحة /welcome عند عرضها (٣٠ يوماً) */
export const INTRO_COOKIE = "athar_intro";

/** كوكي «تسليم جوجل» الموقّع — يُضبط من callback جوجل لمن لا حساب له، ويفتح /signup بلا ترحيب */
export const GOOGLE_HANDOFF_COOKIE = "google_handoff";

export const WELCOME_PATH = "/welcome";

/** وجهة الزر الرئيسي «ابدأ تسجيل جامعك» — تسجيل الجامع لا حساب المعلّم (/signup) */
export const REGISTER_MOSQUE_PATH = "/register-mosque";

/**
 * مسارات التسجيل/الانضمام العامة — لا تُفتح إلا بعد المرور بالصفحة
 * الترحيبية (وجود كوكي athar_intro). صفحات الدخول واسترجاع كلمة المرور
 * والتأكيد و/api/* ليست ضمنها عمداً.
 */
export function isRegistrationPath(pathname: string): boolean {
  return (
    pathname === "/signup" ||
    pathname === "/register-mosque" ||
    pathname === "/student-join" ||
    pathname === "/student-link" ||
    pathname === "/parent/join" ||
    pathname === "/j" ||
    pathname.startsWith("/j/")
  );
}

/**
 * وجهة بوابة المعلّم حين لا جلسة معلّم صالحة: رابط دعوة معلّم (?join=) إلى
 * /signup دائماً ولو كان الجهاز مسجَّلاً بدور آخر (وليّ أمر مثلاً)، ثم صفحة
 * دور آخر مسجَّل صالح إن رجعها الخادم (ليست "/" كي لا ندور)، وخطأ جوجل
 * القديم (?googleError=) إلى /signup بمعاملاته، وإلا الصفحة الترحيبية.
 */
export function staleSessionDestination(home: string | null | undefined, search: string): string {
  const params = new URLSearchParams(search);
  if (params.has("join")) return `/signup${search}`;
  if (home && home !== "/" && home.startsWith("/") && !home.startsWith("//")) return home;
  if (params.has("googleError")) return `/signup${search}`;
  return WELCOME_PATH;
}

/**
 * مسار عودة آمن لمعامل ?next=: نسبي لنفس الموقع فقط — يبدأ بـ"/" ولا
 * يبدأ بـ"//" أو "/\" (تحايل بروتوكول-نسبي إلى مستضيج آخر)، وبلا محارف
 * تحكم. أي شيء آخر يُهمَل (يرجع null).
 */
export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/")) return null;
  if (raw.startsWith("//") || raw.startsWith("/\\")) return null;
  if (/[\r\n\t\0]/.test(raw)) return null;
  return raw;
}
