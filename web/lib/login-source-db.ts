import "server-only";

import { db } from "./db";

/*
  007 — مصدر الدخول: من أنشأ أول دخول للطالب (FR-028). الجدول `student_login_sources` يُضاف بمايقريشن
  يُطبَّق يدوياً بموافقة المالك، وقد يُنشر الكود قبله؛ لذلك كل قراءة/كتابة هنا استعلام صغير منفصل
  بـtry/catch ولا يُستدعى أبداً داخل ترانزاكشن (خطأ «الجدول غير موجود» يُفسد الترانزاكشن كلها).
  الغياب يعني «لا مصدر معروف» فقط، ولا يتعطل تسجيل ولا ربط.
*/

export type LoginSource = "self" | "teacher" | "linked";

const SOURCES: readonly string[] = ["self", "teacher", "linked"];

function isLoginSource(value: unknown): value is LoginSource {
  return typeof value === "string" && SOURCES.includes(value);
}

/** يسجّل مصدر أول دخول (أول مصدر يبقى) — لا يرمي أبداً */
export async function recordLoginSource(halaqahId: number, studentId: string, source: LoginSource): Promise<void> {
  if (!isLoginSource(source)) return;
  try {
    await db().sql`
      INSERT INTO student_login_sources (halaqah_id, student_id, source)
      VALUES (${halaqahId}, ${studentId}, ${source})
      ON CONFLICT (halaqah_id, student_id) DO NOTHING
    `;
  } catch {
    // الجدول غير موجود بعد (المايقريشن لم يُطبَّق) أو عطل عابر — لا أثر على التسجيل
  }
}

/** مصدر الدخول لكل طالب في الحلقة؛ خريطة فارغة عند أي خطأ (علامة «لديه حساب» المحايدة) */
export async function readLoginSources(halaqahId: number): Promise<Map<string, LoginSource>> {
  const out = new Map<string, LoginSource>();
  try {
    const rows = await db().sql`SELECT student_id, source FROM student_login_sources WHERE halaqah_id = ${halaqahId}`;
    for (const row of rows) {
      if (isLoginSource(row.source)) out.set(String(row.student_id), row.source);
    }
  } catch {
    return new Map();
  }
  return out;
}
