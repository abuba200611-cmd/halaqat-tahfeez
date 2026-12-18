import "server-only";

import { db } from "@/lib/db";
import { isMissingSchemaError, SCHEMA_UPDATE_REQUIRED_MESSAGE } from "@/lib/db-missing";
import { UserError } from "@/lib/user-error";
import type { GrantRow } from "./effective-permissions";
import { MAX_ARIFS } from "./limits";
import { getPermission, type PermissionSubject } from "./permissions";
import { withHalaqahLock } from "./tx";

/*
  تجاوزات الصلاحيات الفردية (FR-057، FR-063–066، FR-083). القراءة متسامحة مع غياب المخطط (⇒ بلا تجاوزات)،
  والكتابة ترمي UserError("يلزم تحديث قاعدة البيانات"). صف = تجاوز صريح؛ غيابه = القيمة الأساسية من السجل.
*/

/** «له حساب دخول» كما في فكّ الدخول 008: اسم مستخدم أو حساب Google أو ربط */
export const STUDENT_HAS_LOGIN_SQL = `(s.username IS NOT NULL
  OR EXISTS (SELECT 1 FROM student_accounts a WHERE a.halaqah_id = s.teacher_id AND a.student_id = s.id)
  OR EXISTS (SELECT 1 FROM student_links l WHERE l.teacher_id = s.teacher_id AND l.student_id = s.id))`;

/** عرفاء الحلقة = طلاب غير محذوفين لهم صلاحية ممنوحة (الموقوف يُحسب لأنه يعود بإعادة التفعيل) */
const ARIF_COUNT_SQL = `SELECT count(DISTINCT g.subject_id)::int AS n
  FROM halaqah_permission_grants g
  JOIN students s ON s.teacher_id = g.halaqah_id AND s.id = g.subject_id
  WHERE g.halaqah_id = $1 AND g.subject_kind = 'student' AND g.granted AND s.deleted_at IS NULL`;

export type SetGrantResult =
  | { ok: true }
  | { ok: false; status: 400 | 404 | 409; code: string; error: string };

/** تجاوزات صاحب واحد؛ [] عند غياب المخطط */
export async function listGrants(halaqahId: number, kind: PermissionSubject, subjectId: string): Promise<GrantRow[]> {
  try {
    const rows = (await db().sql`
      SELECT permission_key, granted FROM halaqah_permission_grants
      WHERE halaqah_id = ${halaqahId} AND subject_kind = ${kind} AND subject_id = ${subjectId}
    `) as Record<string, unknown>[];
    return rows.map((row) => ({ key: String(row.permission_key), granted: row.granted === true }));
  } catch (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }
}

/** عدد العرفاء الحاليين؛ 0 عند غياب المخطط */
export async function countArifs(halaqahId: number): Promise<number> {
  try {
    const result = await db().pool.query(ARIF_COUNT_SQL, [halaqahId]);
    return Number(result.rows[0]?.n ?? 0);
  } catch (error) {
    if (isMissingSchemaError(error)) return 0;
    throw error;
  }
}

/** هل الطالب (فعّال، غير محذوف، له دخول) يملك هذه الصلاحية الآن؟ فحص لكل طلب (FR-064، FR-066) */
export async function studentHasGrant(halaqahId: number, studentId: string, key: string): Promise<boolean> {
  try {
    const result = await db().pool.query(
      `SELECT g.granted FROM halaqah_permission_grants g
       JOIN students s ON s.teacher_id = g.halaqah_id AND s.id = g.subject_id
       WHERE g.halaqah_id = $1 AND g.subject_kind = 'student' AND g.subject_id = $2 AND g.permission_key = $3
         AND s.active AND s.deleted_at IS NULL AND ${STUDENT_HAS_LOGIN_SQL}`,
      [halaqahId, studentId, key],
    );
    return result.rows[0]?.granted === true;
  } catch (error) {
    if (isMissingSchemaError(error)) return false;
    throw error;
  }
}

const fail = (status: 400 | 404 | 409, code: string, error: string): SetGrantResult => ({ ok: false, status, code, error });

/**
 * يمنح/يسحب صلاحية. معلّم: تجاوز صريح (المعلّم يجب أن يكون «معلّماً» بالحلقة). طالب: المنح يتطلب طالباً فعّالاً
 * له دخول وتحت سقف العرفاء؛ والسحب يحذف الصف (الأساس للطالب false). كله بقفل الحلقة.
 */
export async function setGrant(
  halaqahId: number,
  actorTeacherId: number,
  kind: PermissionSubject,
  subjectId: string,
  key: string,
  granted: boolean,
): Promise<SetGrantResult> {
  const def = getPermission(key);
  if (!def || !def.appliesTo.includes(kind)) return fail(400, "INVALID_PERMISSION", "صلاحية غير معروفة");

  try {
    return await withHalaqahLock(halaqahId, async (client): Promise<SetGrantResult> => {
      if (kind === "teacher") {
        const teacher = await client.query(
          "SELECT 1 FROM teachers WHERE id = $1 AND halaqah_id = $2 AND role = 'assistant'",
          [Number(subjectId), halaqahId],
        );
        if ((teacher.rows?.length ?? 0) === 0) return fail(404, "NOT_FOUND", "المعلّم غير موجود");
      } else {
        const student = await client.query(
          `SELECT s.active, ${STUDENT_HAS_LOGIN_SQL} AS has_login FROM students s
           WHERE s.teacher_id = $1 AND s.id = $2 AND s.deleted_at IS NULL`,
          [halaqahId, subjectId],
        );
        const row = student.rows[0];
        if (!row) return fail(404, "NOT_FOUND", "الطالب غير موجود");
        if (granted) {
          if (row.active !== true) return fail(409, "STUDENT_INACTIVE", "الطالب موقوف");
          if (row.has_login !== true) return fail(409, "NO_LOGIN", "يحتاج حساب دخول");
          const existing = await client.query(
            `SELECT 1 FROM halaqah_permission_grants
             WHERE halaqah_id = $1 AND subject_kind = 'student' AND subject_id = $2 AND granted`,
            [halaqahId, subjectId],
          );
          if ((existing.rows?.length ?? 0) === 0) {
            const count = await client.query(ARIF_COUNT_SQL, [halaqahId]);
            if (Number(count.rows[0]?.n ?? 0) >= MAX_ARIFS) {
              return fail(409, "ARIF_CAP", "وصلت الحلقة للحد الأقصى من العرفاء");
            }
          }
        }
      }

      if (kind === "student" && !granted) {
        await client.query(
          `DELETE FROM halaqah_permission_grants
           WHERE halaqah_id = $1 AND subject_kind = 'student' AND subject_id = $2 AND permission_key = $3`,
          [halaqahId, subjectId, key],
        );
      } else {
        await client.query(
          `INSERT INTO halaqah_permission_grants (halaqah_id, subject_kind, subject_id, permission_key, granted, granted_by)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (halaqah_id, subject_kind, subject_id, permission_key)
           DO UPDATE SET granted = EXCLUDED.granted, granted_by = EXCLUDED.granted_by, updated_at = now()`,
          [halaqahId, kind, subjectId, key, granted, actorTeacherId],
        );
      }
      return { ok: true };
    });
  } catch (error) {
    if (isMissingSchemaError(error)) throw new UserError(SCHEMA_UPDATE_REQUIRED_MESSAGE);
    throw error;
  }
}

/** يمسح صلاحيات طالب (عند فكّ دخوله فلا تنتقل لحساب آخر، FR-064). متسامح مع غياب المخطط */
export async function clearStudentGrants(halaqahId: number, studentId: string): Promise<void> {
  try {
    await db().sql`
      DELETE FROM halaqah_permission_grants
      WHERE halaqah_id = ${halaqahId} AND subject_kind = 'student' AND subject_id = ${studentId}
    `;
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
  }
}
