import "server-only";

import { db } from "@/lib/db";
import { isMissingSchemaError } from "@/lib/db-missing";
import { STUDENT_HAS_LOGIN_SQL } from "./grants-db";

/*
  قوائم «العرفاء» لصفحة الفريق (009 US8، contracts/team-api.md). قراءة فقط، بأسماء طلاب الحلقة ومفاتيح الصلاحيات:
  بلا اسم مستخدم/جوال/ولي أمر. الحلقة من الجلسة. غياب المخطط ⇒ قوائم فارغة (R1).
*/

export type ArifRow = { studentId: string; name: string; active: boolean; permissions: string[] };
export type ArifCandidateRow = { studentId: string; name: string; eligible: boolean; reason: string | null };

/** سبب عدم الأهلية الظاهر للمشرف (نفس رسالة 409 NO_LOGIN) */
export const NO_LOGIN_REASON = "يحتاج حساب دخول";

/** العرفاء = طلاب غير محذوفين لهم صلاحية ممنوحة (الموقوف يظهر لأنه يُحسب بالسقف ويعود بإعادة التفعيل) */
export async function listArifs(halaqahId: number): Promise<ArifRow[]> {
  try {
    const result = await db().pool.query(
      `SELECT s.id AS student_id, s.name, s.active, array_agg(g.permission_key ORDER BY g.permission_key) AS keys
       FROM halaqah_permission_grants g
       JOIN students s ON s.teacher_id = g.halaqah_id AND s.id = g.subject_id
       WHERE g.halaqah_id = $1 AND g.subject_kind = 'student' AND g.granted AND s.deleted_at IS NULL
       GROUP BY s.id, s.name, s.active, s.sort_order
       ORDER BY s.sort_order, s.name`,
      [halaqahId],
    );
    return result.rows.map((row: Record<string, unknown>) => ({
      studentId: String(row.student_id),
      name: String(row.name ?? ""),
      active: row.active === true,
      permissions: Array.isArray(row.keys) ? (row.keys as unknown[]).map(String) : [],
    }));
  } catch (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }
}

/** مرشّحو العريف: طلاب الحلقة الفعّالون غير العرفاء؛ مؤهَّل من له حساب دخول، وغيره بسبب «يحتاج حساب دخول» */
export async function listArifCandidates(halaqahId: number): Promise<ArifCandidateRow[]> {
  try {
    const result = await db().pool.query(
      `SELECT s.id, s.name, ${STUDENT_HAS_LOGIN_SQL} AS has_login
       FROM students s
       WHERE s.teacher_id = $1 AND s.active AND s.deleted_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM halaqah_permission_grants g
           WHERE g.halaqah_id = s.teacher_id AND g.subject_kind = 'student' AND g.subject_id = s.id AND g.granted
         )
       ORDER BY s.sort_order, s.name`,
      [halaqahId],
    );
    return result.rows.map((row: Record<string, unknown>) => {
      const eligible = row.has_login === true;
      return { studentId: String(row.id), name: String(row.name ?? ""), eligible, reason: eligible ? null : NO_LOGIN_REASON };
    });
  } catch (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }
}
