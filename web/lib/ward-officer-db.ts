import "server-only";

import { createApprovedWardLog, db, type NewWardLog } from "@/lib/db";
import { isMissingSchemaError, SCHEMA_UPDATE_REQUIRED_MESSAGE } from "@/lib/db-missing";
import { UserError } from "@/lib/user-error";

/*
  «مسؤول الأوراد» (009، قرار المالك 2026-12-28): طالب ممنوح wards.record يسجّل ورد زميل نسيه، فيُحفظ معتمداً
  فوراً ثم يراجعه المعلّم (راجعته / طلب إعادة). لا يرى محتوى أوراد زملائه: «سُجّل أو لا» فقط (FR-062).
  recorded_via يبقى 'teacher' بلا معلّم (ليس من حساب الطالب نفسه)، والمسؤول في ward_officer_records.
*/

export type DutyStudent = { id: string; name: string; state: "none" | "recorded" | "redo" };

/** زملاء المسؤول الفعّالون وهل لهم ورد في اليوم — بلا أي محتوى */
export async function listStudentsForWardDuty(halaqahId: number, officerId: string, date: string): Promise<DutyStudent[]> {
  const rows = (await db().sql`
    SELECT s.id, s.name,
           EXISTS (SELECT 1 FROM ward_logs w WHERE w.teacher_id = s.teacher_id AND w.student_id = s.id
                   AND w.date = ${date} AND w.status <> 'needs_revision') AS recorded,
           EXISTS (SELECT 1 FROM ward_logs w WHERE w.teacher_id = s.teacher_id AND w.student_id = s.id
                   AND w.date = ${date} AND w.status = 'needs_revision') AS redo
    FROM students s
    WHERE s.teacher_id = ${halaqahId} AND s.id <> ${officerId} AND s.active AND s.deleted_at IS NULL
    ORDER BY s.sort_order, s.name
  `) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name ?? ""),
    state: r.recorded === true ? "recorded" : r.redo === true ? "redo" : "none",
  }));
}

export type OfficerRecordResult = { ok: true; wardId: number } | { ok: false; reason: "not_found" | "duplicate" | "redo" };

/**
 * يسجّل ورداً معتمداً لزميل. ورد قائم في اليوم نفسه يمنع (لا تأكيد يتجاوزه)، وورد طلب المعلّم إعادته يمنع أيضاً:
 * إعادته على صاحبه، وإلا أُلغي قرار المعلّم باعتماد فوري. قفل صف الطالب يمنع تسجيلين متزامنين لليوم نفسه.
 */
export async function recordWardAsOfficer(
  halaqahId: number,
  officer: { id: string; name: string },
  studentId: string,
  log: NewWardLog,
): Promise<OfficerRecordResult> {
  const client = await db().pool.connect();
  try {
    await client.query("BEGIN");
    const student = await client.query(
      "SELECT id FROM students WHERE teacher_id = $1 AND id = $2 AND active AND deleted_at IS NULL FOR UPDATE",
      [halaqahId, studentId],
    );
    const stop = async (reason: "not_found" | "duplicate" | "redo"): Promise<OfficerRecordResult> => {
      await client.query("ROLLBACK");
      return { ok: false, reason };
    };
    if (student.rows.length === 0) return await stop("not_found");

    const sameDay = await client.query("SELECT status FROM ward_logs WHERE teacher_id = $1 AND student_id = $2 AND date = $3", [
      halaqahId,
      studentId,
      log.date,
    ]);
    const statuses: unknown[] = sameDay.rows.map((r: Record<string, unknown>) => r.status);
    if (statuses.some((s) => s !== "needs_revision")) return await stop("duplicate");
    if (statuses.length > 0) return await stop("redo");

    const { id } = await createApprovedWardLog(
      halaqahId,
      studentId,
      log,
      { recordedVia: "teacher", recordedByTeacherId: null, linkOpenRevision: false },
      client,
    );
    await client.query(
      `INSERT INTO ward_officer_records (ward_log_id, halaqah_id, officer_student_id, officer_name) VALUES ($1, $2, $3, $4)`,
      [id, halaqahId, officer.id, officer.name],
    );
    await client.query("COMMIT");
    return { ok: true, wardId: id };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (isMissingSchemaError(error)) throw new UserError(SCHEMA_UPDATE_REQUIRED_MESSAGE);
    throw error;
  } finally {
    client.release();
  }
}

export type OfficerWard = { wardId: number; officerName: string; checked: boolean };

/** أوراد سجّلها مسؤولون — تُدمج مع قائمة الوارد في الواجهة. [] عند غياب المخطط */
export async function listOfficerWards(halaqahId: number): Promise<OfficerWard[]> {
  try {
    const rows = (await db().sql`
      SELECT ward_log_id, officer_name, checked_at FROM ward_officer_records WHERE halaqah_id = ${halaqahId}
    `) as Record<string, unknown>[];
    return rows.map((r) => ({
      wardId: Number(r.ward_log_id),
      officerName: String(r.officer_name ?? ""),
      checked: r.checked_at !== null && r.checked_at !== undefined,
    }));
  } catch (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }
}

/** ما ينتظر مراجعة المعلّم؛ المطلوب إعادته خرج منها لأن قراره صدر */
export async function countUncheckedOfficerWards(halaqahId: number): Promise<number> {
  try {
    const rows = (await db().sql`
      SELECT count(*)::int AS n FROM ward_officer_records o JOIN ward_logs w ON w.id = o.ward_log_id
      WHERE o.halaqah_id = ${halaqahId} AND o.checked_at IS NULL AND w.status = 'approved'
    `) as Record<string, unknown>[];
    return Number(rows[0]?.n ?? 0);
  } catch (error) {
    if (isMissingSchemaError(error)) return 0;
    throw error;
  }
}

/** «راجعته» (أو أي قرار للمعلّم على الورد): أول مراجعة تُحفظ ولا تُستبدل. false = ليس ورد مسؤول في هذه الحلقة */
export async function markOfficerWardChecked(halaqahId: number, wardId: number, teacherId: number): Promise<boolean> {
  try {
    const rows = (await db().sql`
      UPDATE ward_officer_records
      SET checked_by = COALESCE(checked_by, ${teacherId}), checked_at = COALESCE(checked_at, now())
      WHERE ward_log_id = ${wardId} AND halaqah_id = ${halaqahId}
      RETURNING ward_log_id
    `) as unknown[];
    return rows.length > 0;
  } catch (error) {
    if (isMissingSchemaError(error)) return false;
    throw error;
  }
}
