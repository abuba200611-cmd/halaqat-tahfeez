/*
  007 — نص وطابع علامة مصدر الدخول في صفحة الطلاب (عقد students-accounts). آمن للعميل (بلا server-only).
  null = دخول مجهول المصدر (حسابات قديمة أو الجدول غير مفعّل): علامة محايدة بلا ادّعاء مصدر.
*/

export type LoginSourceValue = "self" | "teacher" | "linked";
export type LoginSourceTone = "neutral" | "good" | "warn";

export function loginSourceLabel(source: LoginSourceValue | null): { text: string; tone: LoginSourceTone } {
  switch (source) {
    case "self":
      return { text: "سجّل بنفسه", tone: "good" };
    case "teacher":
      return { text: "أعطاه المعلّم", tone: "neutral" };
    case "linked":
      return { text: "ربط حسابه بسجله", tone: "warn" };
    default:
      return { text: "لديه حساب", tone: "neutral" };
  }
}

/** يقبل أي قيمة قادمة من الشبكة ويُرجع مصدراً معروفاً أو null */
export function parseLoginSource(value: unknown): LoginSourceValue | null {
  return value === "self" || value === "teacher" || value === "linked" ? value : null;
}
