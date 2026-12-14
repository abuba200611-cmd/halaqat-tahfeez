import "server-only";

import { db } from "./db";

/*
  007 — حالة دخول الطالب لحراسة «حساب واحد لكل طالب» في مساري المشرف (FR-030/O6):
  credentials وlink-code. قراءة فقط بجملة واحدة؛ والحراسة تقع في المسارين لا في db.ts.
*/

export type StudentLoginKind = "none" | "password" | "google" | "link";
export type StudentLoginState = { kind: StudentLoginKind; username: string | null };

const NONE: StudentLoginState = { kind: "none", username: null };

/**
 * `password` ⇔ username وpassword_hash غير فارغين؛ `google` ⇔ صف student_accounts؛ `link` ⇔ صف student_links.
 * الأسبقية: google ثم link ثم password. username بلا كلمة مرور ولا حساب (مقبض هوية Google يتيم)
 * يُعدّ `google`: ليس «بلا دخول» فلا يُمنح دخول ثانٍ فوقه. محذوف/غير موجود ⇒ none.
 */
export async function getStudentLoginState(halaqahId: number, studentId: string): Promise<StudentLoginState> {
  const rows = await db().sql`
    SELECT s.username,
           (s.username IS NOT NULL AND s.password_hash IS NOT NULL AND s.password_hash <> '') AS has_password,
           EXISTS (SELECT 1 FROM student_accounts a WHERE a.halaqah_id = s.teacher_id AND a.student_id = s.id) AS has_google,
           EXISTS (SELECT 1 FROM student_links l WHERE l.teacher_id = s.teacher_id AND l.student_id = s.id) AS has_link
    FROM students s
    WHERE s.teacher_id = ${halaqahId} AND s.id = ${studentId} AND s.deleted_at IS NULL
  `;
  const row = rows[0];
  if (!row) return NONE;
  const username = typeof row.username === "string" && row.username !== "" ? row.username : null;
  if (row.has_google === true) return { kind: "google", username };
  if (row.has_link === true) return { kind: "link", username };
  if (row.has_password === true) return { kind: "password", username };
  if (username !== null) return { kind: "google", username };
  return NONE;
}

/** إعادة تعيين كلمة المرور ممكنة فقط لصاحب username+password بالاسم نفسه (بلا حساسية حالة) */
export function canSetCredentials(state: StudentLoginState, requestedUsername: string): boolean {
  if (state.kind === "none") return true;
  if (state.kind === "password" && state.username !== null) {
    return state.username.toLowerCase() === requestedUsername.toLowerCase();
  }
  return false;
}

/** رمز ربط Google يُصدَر لطالب بلا أي دخول فقط */
export function canIssueLinkCode(state: StudentLoginState): boolean {
  return state.kind === "none";
}

/**
 * هل اسم المستخدم مأخوذ عند طالب آخر (بلا حساسية حالة) في students.username أو student_links.link_username؟
 * يستثني الطالب نفسه فتبقى إعادة تعيين كلمة المرور بالاسم نفسه ممكنة (FR-027: التفرّد عبر الجدولين).
 */
export async function usernameTakenByOther(halaqahId: number, studentId: string, username: string): Promise<boolean> {
  const rows = await db().sql`
    SELECT 1 FROM students
    WHERE lower(username) = lower(${username}) AND NOT (teacher_id = ${halaqahId} AND id = ${studentId})
    UNION ALL
    SELECT 1 FROM student_links
    WHERE lower(link_username) = lower(${username}) AND NOT (teacher_id = ${halaqahId} AND student_id = ${studentId})
    LIMIT 1
  `;
  return rows.length > 0;
}
