import "server-only";

/**
 * عنوان IP العميل — مصدر وحيد مشترك (STEP 33) لمسارات المصادقة وحدود المعدّل.
 * الأولوية لترويسات المنصّة التي يضبطها الحافّة ولا يستطيع العميل تزويرها:
 * x-vercel-forwarded-for (أول عنوان) ثم x-real-ip؛ وأخيراً أول عنوان بـx-forwarded-for
 * (قد يُلحقه العميل بنفسه خارج Vercel). بلا أيٍّ منها: "unknown" (محلياً بلا بروكسي).
 * lib/link-auth.ts يبقى مسؤولاً عن مسارات /api/link تحديداً.
 */
function first(value: string | null): string {
  return value?.split(",")[0]?.trim() ?? "";
}

export function clientIp(request: Request): string {
  const h = request.headers;
  return first(h.get("x-vercel-forwarded-for")) || first(h.get("x-real-ip")) || first(h.get("x-forwarded-for")) || "unknown";
}
