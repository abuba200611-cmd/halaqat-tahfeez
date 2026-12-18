import "server-only";

import { db } from "./db";
import { isMissingSchemaError } from "./db-missing";
import {
  daysBeforeISO,
  ATTENDANCE_SUMMARY_DAYS,
  summarizeAttendance,
  type AttendanceStatus,
  type AttendanceSummary,
  type StoredAttendance,
} from "./attendance";

/*
  STEP 62 — الوصول لجدول attendance. ملف مستقل حتى لا يتضخّم lib/db.ts.
  halaqahId يطابق students.teacher_id (الحلقة). لا استعلام هنا يقبل
  معرّف حلقة من العميل — المسارات تمرّره من الجلسة فقط.
*/

export type DayData = {
  students: { id: string; name: string }[];
  stored: StoredAttendance[];
  wardStudentIds: string[];
};

/**
 * صفوف اليوم المخزَّنة مع وسم العريف (009 US8). العمود recorded_by_student قد لا يوجد قبل المايقريشن (R1):
 * غيابه ⇒ الاستعلام القديم بلا وسم، لا عطل في صفحة الحضور.
 */
async function readStoredDay(halaqahId: number, date: string): Promise<Record<string, unknown>[]> {
  try {
    return (await db().sql`
      SELECT student_id, status, note, checkin_source, recorded_by_student, updated_at
      FROM attendance WHERE halaqah_id = ${halaqahId} AND date = ${date}
    `) as Record<string, unknown>[];
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    return (await db().sql`SELECT student_id, status, note, checkin_source, updated_at FROM attendance WHERE halaqah_id = ${halaqahId} AND date = ${date}`) as Record<string, unknown>[];
  }
}

/** طلاب الحلقة الفعّالون غير المحذوفين مع قرارات اليوم المخزَّنة والطلاب الذين أرسلوا ورداً بذلك اليوم */
export async function getDayAttendanceData(halaqahId: number, date: string): Promise<DayData> {
  const [students, stored, wards] = await Promise.all([
    db().sql`
      SELECT id, name FROM students
      WHERE teacher_id = ${halaqahId} AND active AND deleted_at IS NULL
      ORDER BY sort_order, name
    `,
    readStoredDay(halaqahId, date),
    db().sql`SELECT DISTINCT student_id FROM ward_logs WHERE teacher_id = ${halaqahId} AND date = ${date}`,
  ]);
  return {
    students: students.map((r) => ({ id: r.id as string, name: r.name as string })),
    stored: stored.map((r) => ({
      studentId: r.student_id as string,
      status: r.status as AttendanceStatus,
      note: (r.note as string | null) ?? null,
      source: (r.checkin_source as string | null) ?? null,
      at: r.updated_at ? new Date(r.updated_at as string | Date).toISOString() : null,
      recordedByStudent: (r.recorded_by_student as string | null | undefined) ?? null,
    })),
    wardStudentIds: wards.map((r) => r.student_id as string),
  };
}

export type SetAttendanceResult = { found: false } | { found: true; previous: AttendanceStatus | null };

/**
 * يخزّن/يحدّث قرار طالب ليوم. الشرط (الطالب بنفس الحلقة، فعّال، غير محذوف)
 * داخل الاستعلام نفسه — طالب من حلقة أخرى أو محذوف يرجع found:false بلا أي كتابة.
 * `note === undefined` يُبقي الملاحظة القائمة (ضغط زر الحالة لا يمسح الملاحظة).
 */
export async function setAttendance(
  halaqahId: number,
  studentId: string,
  date: string,
  status: AttendanceStatus,
  note: string | undefined,
  recordedBy: number,
): Promise<SetAttendanceResult> {
  const keepNote = note === undefined;
  let rows: Record<string, unknown>[];
  try {
    rows = (await db().sql`
      WITH prev AS (
        SELECT status FROM attendance
        WHERE halaqah_id = ${halaqahId} AND student_id = ${studentId} AND date = ${date}
      ),
      ins AS (
        INSERT INTO attendance (halaqah_id, student_id, date, status, note, recorded_by, updated_at)
        SELECT s.teacher_id, s.id, ${date}::text, ${status}::text, ${note ?? null}::text, ${recordedBy}::int, now()
        FROM students s
        WHERE s.teacher_id = ${halaqahId} AND s.id = ${studentId} AND s.active AND s.deleted_at IS NULL
        ON CONFLICT (halaqah_id, student_id, date) DO UPDATE SET
          checkin_source = CASE
            WHEN excluded.status = attendance.status AND attendance.checkin_source IS DISTINCT FROM 'arif' THEN attendance.checkin_source
            ELSE NULL
          END,
          status = excluded.status,
          note = CASE WHEN ${keepNote}::boolean THEN attendance.note ELSE excluded.note END,
          recorded_by = excluded.recorded_by,
          recorded_by_student = NULL,
          updated_at = now()
        RETURNING student_id
      )
      SELECT (SELECT count(*) FROM ins) AS written, (SELECT status FROM prev) AS previous
    `) as Record<string, unknown>[];
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    rows = (await db().sql`
      WITH prev AS (
        SELECT status FROM attendance
        WHERE halaqah_id = ${halaqahId} AND student_id = ${studentId} AND date = ${date}
      ),
      ins AS (
        INSERT INTO attendance (halaqah_id, student_id, date, status, note, recorded_by, updated_at)
        SELECT s.teacher_id, s.id, ${date}::text, ${status}::text, ${note ?? null}::text, ${recordedBy}::int, now()
        FROM students s
        WHERE s.teacher_id = ${halaqahId} AND s.id = ${studentId} AND s.active AND s.deleted_at IS NULL
        ON CONFLICT (halaqah_id, student_id, date) DO UPDATE SET
          checkin_source = CASE WHEN excluded.status = attendance.status THEN attendance.checkin_source ELSE NULL END,
          status = excluded.status,
          note = CASE WHEN ${keepNote}::boolean THEN attendance.note ELSE excluded.note END,
          recorded_by = excluded.recorded_by,
          updated_at = now()
        RETURNING student_id
      )
      SELECT (SELECT count(*) FROM ins) AS written, (SELECT status FROM prev) AS previous
    `) as Record<string, unknown>[];
  }
  if (Number(rows[0]?.written ?? 0) === 0) return { found: false };
  return { found: true, previous: (rows[0]?.previous as AttendanceStatus | null) ?? null };
}

export type SetAttendanceAsStudentResult =
  | { ok: true; previous: AttendanceStatus | null }
  | { ok: false; reason: "not_found" | "locked" };

/**
 * تسجيل العريف (009 US8، قرار 31): الحالات الأربع، لليوم الذي يمرّره المسار (يوم الرياض من الخادم).
 * الشرط داخل الاستعلام نفسه: الطالب بنفس الحلقة فعّال غير محذوف، ولا يُحدَّث صفّ سجّله معلّم (recorded_by) أو QR.
 * الأثر: checkin_source='arif'، recorded_by_student=<العريف>، recorded_by=NULL، بلا ملاحظة (الملاحظة للمعلّم).
 * halaqahId/arifId من جلسة الطالب فقط. غير موجود ⇒ not_found، صفّ مقفول ⇒ locked، بلا أي كتابة.
 */
export async function setAttendanceAsStudent(
  halaqahId: number,
  arifId: string,
  targetStudentId: string,
  date: string,
  status: AttendanceStatus,
): Promise<SetAttendanceAsStudentResult> {
  const rows = await db().sql`
    WITH target AS (
      SELECT s.teacher_id, s.id FROM students s
      WHERE s.teacher_id = ${halaqahId} AND s.id = ${targetStudentId} AND s.active AND s.deleted_at IS NULL
    ),
    prev AS (
      SELECT status FROM attendance
      WHERE halaqah_id = ${halaqahId} AND student_id = ${targetStudentId} AND date = ${date}
    ),
    ins AS (
      INSERT INTO attendance (halaqah_id, student_id, date, status, checkin_source, recorded_by, recorded_by_student, updated_at)
      SELECT t.teacher_id, t.id, ${date}::text, ${status}::text, 'arif', NULL, ${arifId}::text, now()
      FROM target t
      ON CONFLICT (halaqah_id, student_id, date) DO UPDATE SET
        status = excluded.status,
        checkin_source = 'arif',
        recorded_by_student = excluded.recorded_by_student,
        updated_at = now()
      WHERE attendance.recorded_by IS NULL AND attendance.checkin_source IS DISTINCT FROM 'qr'
      RETURNING student_id
    )
    SELECT (SELECT count(*) FROM target) AS found, (SELECT count(*) FROM ins) AS written, (SELECT status FROM prev) AS previous
  `;
  if (Number(rows[0]?.found ?? 0) === 0) return { ok: false, reason: "not_found" };
  if (Number(rows[0]?.written ?? 0) === 0) return { ok: false, reason: "locked" };
  return { ok: true, previous: (rows[0]?.previous as AttendanceStatus | null) ?? null };
}

export type StudentDutyRow = { id: string; name: string; status: AttendanceStatus | null; locked: boolean };

/**
 * قائمة العريف (FR-060): أسماء الطلاب الفعّالين وحالة اليوم وهل هي مقفولة (معلّم أو QR) فقط.
 * لا جوال ولا أوراد ولا ملاحظات ولا ولي أمر.
 */
export async function listDayForStudentDuty(halaqahId: number, date: string): Promise<StudentDutyRow[]> {
  const rows = await db().sql`
    SELECT s.id, s.name, a.status,
           COALESCE(a.recorded_by IS NOT NULL OR a.checkin_source = 'qr', false) AS locked
    FROM students s
    LEFT JOIN attendance a ON a.halaqah_id = s.teacher_id AND a.student_id = s.id AND a.date = ${date}
    WHERE s.teacher_id = ${halaqahId} AND s.active AND s.deleted_at IS NULL
    ORDER BY s.sort_order, s.name
  `;
  return rows.map((r) => ({
    id: r.id as string,
    name: r.name as string,
    status: (r.status as AttendanceStatus | null) ?? null,
    locked: r.locked === true,
  }));
}

/** "تحديد الكل حاضر": يخزّن حاضر لمن ليس له قرار صريح فقط — لا يمسّ غائباً/مستأذناً حدّده المعلّم */
export async function markAllPresent(halaqahId: number, date: string, recordedBy: number): Promise<string[]> {
  const rows = await db().sql`
    INSERT INTO attendance (halaqah_id, student_id, date, status, recorded_by, updated_at)
    SELECT s.teacher_id, s.id, ${date}::text, 'present', ${recordedBy}::int, now()
    FROM students s
    WHERE s.teacher_id = ${halaqahId} AND s.active AND s.deleted_at IS NULL
    ON CONFLICT (halaqah_id, student_id, date) DO NOTHING
    RETURNING student_id
  `;
  return rows.map((r) => r.student_id as string);
}

/** ملخّصات آخر ٣٠ يوماً — لطالب واحد (studentId) أو لكل طلاب الحلقة غير المحذوفين */
export async function getAttendanceSummaries(
  halaqahId: number,
  today: string,
  studentId?: string,
): Promise<Record<string, AttendanceSummary>> {
  const since = daysBeforeISO(today, ATTENDANCE_SUMMARY_DAYS - 1);
  const only = studentId ?? null;
  const [students, stored, wards] = await Promise.all([
    db().sql`
      SELECT id FROM students
      WHERE teacher_id = ${halaqahId} AND deleted_at IS NULL AND (${only}::text IS NULL OR id = ${only})
    `,
    db().sql`
      SELECT student_id, date, status FROM attendance
      WHERE halaqah_id = ${halaqahId} AND date >= ${since} AND date <= ${today}
        AND (${only}::text IS NULL OR student_id = ${only})
    `,
    db().sql`
      SELECT DISTINCT student_id, date FROM ward_logs
      WHERE teacher_id = ${halaqahId} AND date >= ${since} AND date <= ${today}
        AND (${only}::text IS NULL OR student_id = ${only})
    `,
  ]);

  const storedBy = new Map<string, { date: string; status: AttendanceStatus }[]>();
  for (const r of stored) {
    const list = storedBy.get(r.student_id as string) ?? [];
    list.push({ date: r.date as string, status: r.status as AttendanceStatus });
    storedBy.set(r.student_id as string, list);
  }
  const wardsBy = new Map<string, string[]>();
  for (const r of wards) {
    const list = wardsBy.get(r.student_id as string) ?? [];
    list.push(r.date as string);
    wardsBy.set(r.student_id as string, list);
  }

  const result: Record<string, AttendanceSummary> = {};
  for (const s of students) {
    const id = s.id as string;
    result[id] = summarizeAttendance(storedBy.get(id) ?? [], wardsBy.get(id) ?? [], today);
  }
  return result;
}

export type QrCheckinResult =
  | { found: false }
  | { found: true; alreadyRecorded: boolean; status: AttendanceStatus };

/**
 * تسجيل حضور طالب بمسح الرمز — نفس جدول الحضور القائم. الإدراج بـ
 * ON CONFLICT DO NOTHING: لا يمسّ أبداً قراراً سبق تسجيله (يدوياً أو بمسح
 * سابق)، فالعملية متكررة الأمان (idempotent) ولا تطغى على قرار المعلّم.
 * شرط الطالب (بنفس الحلقة، فعّال، غير محذوف) داخل الاستعلام نفسه.
 * halaqahId/studentId من جلسة الطالب فقط.
 */
export async function recordQrCheckin(halaqahId: number, studentId: string, date: string): Promise<QrCheckinResult> {
  const inserted = await db().sql`
    INSERT INTO attendance (halaqah_id, student_id, date, status, checkin_source, recorded_by, updated_at)
    SELECT s.teacher_id, s.id, ${date}::text, 'present', 'qr', NULL, now()
    FROM students s
    WHERE s.teacher_id = ${halaqahId} AND s.id = ${studentId} AND s.active AND s.deleted_at IS NULL
    ON CONFLICT (halaqah_id, student_id, date) DO NOTHING
    RETURNING status
  `;
  if (inserted.length > 0) return { found: true, alreadyRecorded: false, status: "present" };

  const existing = await db().sql`
    SELECT a.status FROM attendance a
    JOIN students s ON s.teacher_id = a.halaqah_id AND s.id = a.student_id
    WHERE a.halaqah_id = ${halaqahId} AND a.student_id = ${studentId} AND a.date = ${date}
      AND s.active AND s.deleted_at IS NULL
  `;
  if (existing.length === 0) return { found: false };
  return { found: true, alreadyRecorded: true, status: existing[0].status as AttendanceStatus };
}
