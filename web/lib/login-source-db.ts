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

/** 008 — مصدر الدخول ووقت إنشائه لطالب واحد (لوقت الربط FR-022)؛ null عند الغياب أو أي خطأ (الجدول غير موجود) */
export async function readLoginSourceInfo(
  halaqahId: number,
  studentId: string,
): Promise<{ source: LoginSource | null; createdAt: string | null } | null> {
  try {
    const rows = await db().sql`
      SELECT source, created_at FROM student_login_sources WHERE halaqah_id = ${halaqahId} AND student_id = ${studentId}
    `;
    const row = rows[0];
    if (!row) return null;
    const created = row.created_at === null || row.created_at === undefined ? null : new Date(row.created_at as string).toISOString();
    return { source: isLoginSource(row.source) ? row.source : null, createdAt: created };
  } catch {
    return null;
  }
}

/** 008 — يحذف مصدر دخول الطالب بعد فكّه (بعد COMMIT)؛ لا يرمي أبداً */
export async function deleteLoginSource(halaqahId: number, studentId: string): Promise<void> {
  try {
    await db().sql`DELETE FROM student_login_sources WHERE halaqah_id = ${halaqahId} AND student_id = ${studentId}`;
  } catch {
    // الجدول غير موجود بعد أو عطل عابر
  }
}

/** 008 — ينقل صف المصدر إلى الطالب الهدف بعد النقل (بعد COMMIT)؛ لا يرمي أبداً */
export async function moveLoginSource(halaqahId: number, fromStudentId: string, toStudentId: string): Promise<void> {
  try {
    await db().sql`DELETE FROM student_login_sources WHERE halaqah_id = ${halaqahId} AND student_id = ${toStudentId}`;
    await db().sql`
      UPDATE student_login_sources SET student_id = ${toStudentId}
      WHERE halaqah_id = ${halaqahId} AND student_id = ${fromStudentId}
    `;
  } catch {
    // الجدول غير موجود بعد أو عطل عابر
  }
}
