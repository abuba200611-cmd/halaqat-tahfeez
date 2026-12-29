import { UserError } from "./user-error";

/*
  الحد الأعلى لعدد طلاب الحلقة: يحدده مشرف الحلقة المستقلة (أو إدارة الجامع لحلقاتها)، وnull = بلا حد.
  يمنع انضمام الطالب بنفسه فقط (رابط الدعوة والتسجيل العام)؛ المشرف يضيف ويقبل فوقه متى شاء.
  الموقوف والمحذوف لا يشغلان مقعداً (كما في lib/mosque/enrollment-db.ts). بلا استيراد db لتفادي دورة.
*/

export const HALAQAH_FULL_CODE = "HALAQAH_FULL";
export const HALAQAH_FULL_MESSAGE = "اكتمل العدد في هذه الحلقة — تواصل مع مشرف الحلقة";

export class HalaqahFullError extends UserError {
  constructor() {
    super(HALAQAH_FULL_MESSAGE);
    this.name = "HalaqahFullError";
  }
}

export function halaqahFullResponse(): Response {
  return Response.json({ error: HALAQAH_FULL_MESSAGE, code: HALAQAH_FULL_CODE }, { status: 409 });
}

type QueryClient = { query: (text: string, params?: unknown[]) => Promise<{ rows?: Record<string, unknown>[] } | undefined> };

/**
 * يُستدعى داخل ترانزاكشن الانضمام قبل إدراج الطالب: يقفل صف الحلقة ثم يعدّ بجملة مستقلة
 * (بعد القفل، فترى ما ثبّته من سبقنا) — فلا يأخذ اثنان المقعد الأخير معاً.
 */
export async function assertFreeSeat(client: QueryClient, halaqahId: number): Promise<void> {
  const halaqah = await client.query("SELECT capacity FROM halaqahs WHERE id = $1 FOR UPDATE", [halaqahId]);
  const capacity = halaqah?.rows?.[0]?.capacity;
  if (capacity === null || capacity === undefined) return;
  const taken = await client.query(
    "SELECT count(*)::int AS n FROM students WHERE teacher_id = $1 AND deleted_at IS NULL AND active",
    [halaqahId],
  );
  if (Number(taken?.rows?.[0]?.n ?? 0) >= Number(capacity)) throw new HalaqahFullError();
}
