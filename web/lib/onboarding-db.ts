import "server-only";

import { db } from "./db";
import { getHalaqahStage } from "./halaqah-stage-db";
import type { OnboardingFacts } from "./onboarding";

/*
  حقائق البداية الموجّهة (003 US3) — قراءة فقط (SELECT)، لا كتابة ولا مايقريشن.
  الأعمدة المؤكَّدة من netlify/database/migrations:
    teachers(id, created_at TEXT NOT NULL)            — 20260727000000_initial
    students(teacher_id = معرّف الحلقة, id TEXT, deleted_at TIMESTAMPTZ NULL)
                                                     — initial + 20260820060000_soft_delete_student
    attendance(halaqah_id, student_id, date TEXT, status) — 20261020000000_attendance
    ward_logs(teacher_id = معرّف الحلقة, student_id, date TEXT, ...) — initial
  الطلاب المحذوفون مؤقتاً (deleted_at) لا يُحسبون. لا أسماء ولا معرّفات تخرج من هنا.
*/

export async function getOnboardingFacts(
  halaqahId: number,
  teacherId: number,
  role: "supervisor" | "assistant",
): Promise<OnboardingFacts> {
  const d = db();
  const [stage, studentRows, attendanceRows, wardRows, teacherRows] = await Promise.all([
    getHalaqahStage(halaqahId),
    d.sql`SELECT COUNT(*)::int AS n FROM students WHERE teacher_id = ${halaqahId} AND deleted_at IS NULL`,
    d.sql`SELECT EXISTS (SELECT 1 FROM attendance WHERE halaqah_id = ${halaqahId}) AS ok`,
    d.sql`SELECT EXISTS (SELECT 1 FROM ward_logs WHERE teacher_id = ${halaqahId}) AS ok`,
    d.sql`SELECT created_at FROM teachers WHERE id = ${teacherId}`,
  ]);

  const createdAt = teacherRows[0]?.created_at;
  return {
    stage,
    students: Number(studentRows[0]?.n ?? 0),
    hasAttendance: attendanceRows[0]?.ok === true,
    hasWard: wardRows[0]?.ok === true,
    createdAt: typeof createdAt === "string" ? createdAt : null,
    role,
  };
}
