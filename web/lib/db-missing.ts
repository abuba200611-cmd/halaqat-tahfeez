/*
  009 — تسامح القراءة مع مخطط لم يُطبَّق بعد. الكود قد يُنشر قبل المايقريشن (research R1)،
  فخطأ «الجدول/العمود غير موجود» في قراءة 009 يعني «الافتراضي كما اليوم» لا عطلاً.
  42P01 = undefined_table، 42703 = undefined_column. دالة نقية بلا قاعدة بيانات.
*/

const MISSING_SCHEMA_CODES: ReadonlySet<string> = new Set(["42P01", "42703"]);
const MAX_CAUSE_DEPTH = 5;

/**
 * رمز خطأ Postgres (مثل 23505) من الخطأ أو من سلسلة .cause.
 * db().sql من @netlify/database يغلّف الخطأ الحقيقي في cause؛ عميل pool يرمي الخام.
 */
export function getPostgresErrorCode(error: unknown): string | undefined {
  const seen = new Set<unknown>();
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH && current != null; depth++) {
    if (typeof current !== "object") return undefined;
    if (seen.has(current)) return undefined;
    seen.add(current);
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && code.length > 0) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

/** هل الخطأ «جدول أو عمود غير موجود» من Postgres؟ */
export function isMissingSchemaError(error: unknown): boolean {
  const seen = new Set<unknown>();
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH && current != null; depth++) {
    if (typeof current !== "object") return false;
    if (seen.has(current)) return false;
    seen.add(current);
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && MISSING_SCHEMA_CODES.has(code)) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/** رسالة الكتابة حين يغيب المخطط (القراءة تتسامح، الكتابة لا) */
export const SCHEMA_UPDATE_REQUIRED_MESSAGE = "يلزم تحديث قاعدة البيانات";