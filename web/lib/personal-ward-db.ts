import "server-only";

import { db } from "@/lib/db";
import { isMissingSchemaError, SCHEMA_UPDATE_REQUIRED_MESSAGE } from "@/lib/db-missing";
import { UserError } from "@/lib/user-error";
import {
  isPersonalWardStatus,
  personalHifzLabel,
  personalReviewLabel,
  type PersonalReviewDecision,
  type PersonalWardInput,
  type PersonalWardRowLike,
  type PersonalWardStatus,
} from "@/lib/personal-ward";

/*
  الورد الشخصي للمعلّم (009 US4، FR-035، FR-039–FR-041): الجدول `teacher_ward_logs` يُستعلَم من هذا الملف وحده
  (اختبار الحجر T127 يمسح الباقي). الحلقة والمعلّم من الجلسة حصراً؛ كل استعلام يقيّد halaqah_id، ولاستعلامات المعلّم teacher_id أيضاً.
  القراءة تتسامح مع غياب المخطط (قائمة فارغة)، والكتابة تردّ رسالة عربية واضحة. لا webhooks ولا إشعارات ولا عدّادات هنا أبداً.
*/

export type OwnPersonalWard = {
  id: number;
  date: string;
  hifz: string | null;
  review: string | null;
  note: string;
  status: PersonalWardStatus;
  reviewNote: string | null;
  createdAt: string;
};

export type FollowPersonalWard = OwnPersonalWard & { teacherId: number; teacherName: string };

const COLUMNS = `id, date, hifz_from_surah, hifz_from_ayah, hifz_to_surah, hifz_to_ayah, hifz_from, hifz_to,
  review_segments, review_from, review_to, note, status, review_note, created_at`;

function toRowLike(row: Record<string, unknown>): PersonalWardRowLike {
  return {
    hifzFromSurah: (row.hifz_from_surah as number | null) ?? null,
    hifzFromAyah: (row.hifz_from_ayah as number | null) ?? null,
    hifzToSurah: (row.hifz_to_surah as number | null) ?? null,
    hifzToAyah: (row.hifz_to_ayah as number | null) ?? null,
    hifzFromPage: (row.hifz_from as number | null) ?? null,
    hifzToPage: (row.hifz_to as number | null) ?? null,
    reviewSegments: row.review_segments ?? null,
    reviewFromPage: (row.review_from as number | null) ?? null,
    reviewToPage: (row.review_to as number | null) ?? null,
  };
}

function mapRow(row: Record<string, unknown>): OwnPersonalWard {
  const like = toRowLike(row);
  const status = isPersonalWardStatus(row.status) ? row.status : "new";
  const created = row.created_at;
  return {
    id: Number(row.id),
    date: String(row.date),
    hifz: personalHifzLabel(like),
    review: personalReviewLabel(like),
    note: String(row.note ?? ""),
    status,
    reviewNote: (row.review_note as string | null) ?? null,
    createdAt: created instanceof Date ? created.toISOString() : String(created ?? ""),
  };
}

/** يحوّل غياب المخطط في الكتابة إلى رسالة عربية واضحة، وغيره يُرمى كما هو */
function writeError(error: unknown): never {
  if (isMissingSchemaError(error)) throw new UserError(SCHEMA_UPDATE_REQUIRED_MESSAGE);
  throw error;
}

function valuesOf(input: PersonalWardInput) {
  const { log } = input;
  const segments = log.reviewSegments ? JSON.stringify(log.reviewSegments) : null;
  return [
    input.date,
    log.hifzFrom, log.hifzTo, log.reviewFrom, log.reviewTo,
    log.hifzAyah?.fromSurah ?? null, log.hifzAyah?.fromAyah ?? null,
    log.hifzAyah?.toSurah ?? null, log.hifzAyah?.toAyah ?? null,
    segments,
    log.note,
  ];
}

/** يسجّل ورداً شخصياً جديداً (status = new) ويعيد معرّفه */
export async function createPersonalWard(halaqahId: number, teacherId: number, input: PersonalWardInput): Promise<number> {
  try {
    const result = await db().pool.query(
      `INSERT INTO teacher_ward_logs
        (halaqah_id, teacher_id, date, hifz_from, hifz_to, review_from, review_to,
         hifz_from_surah, hifz_from_ayah, hifz_to_surah, hifz_to_ayah, review_segments, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13)
       RETURNING id`,
      [halaqahId, teacherId, ...valuesOf(input)],
    );
    return Number(result.rows[0].id);
  } catch (error) {
    return writeError(error);
  }
}

/** أوراد المعلّم نفسه فقط، الأحدث أولاً. غياب المخطط ⇒ قائمة فارغة */
export async function listOwnPersonalWards(halaqahId: number, teacherId: number, limit = 100): Promise<OwnPersonalWard[]> {
  try {
    const result = await db().pool.query(
      `SELECT ${COLUMNS} FROM teacher_ward_logs
       WHERE halaqah_id = $1 AND teacher_id = $2
       ORDER BY date DESC, id DESC
       LIMIT $3`,
      [halaqahId, teacherId, Math.min(Math.max(1, Math.floor(limit)), 200)],
    );
    return (result.rows as Record<string, unknown>[]).map(mapRow);
  } catch (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }
}

export type UpdateOutcome = "updated" | "not_found" | "locked";

/**
 * تعديل المعلّم لوردِه (new أو needs_revision فقط) ويعود new بلا قرار سابق. الشرط كله داخل جملة UPDATE
 * (الحالة وصاحب الورد والحلقة) فلا سباق مع اعتماد المشرف.
 */
export async function updateOwnPersonalWard(
  halaqahId: number,
  teacherId: number,
  id: number,
  input: PersonalWardInput,
): Promise<UpdateOutcome> {
  try {
    const updated = await db().pool.query(
      `UPDATE teacher_ward_logs SET
         date = $4, hifz_from = $5, hifz_to = $6, review_from = $7, review_to = $8,
         hifz_from_surah = $9, hifz_from_ayah = $10, hifz_to_surah = $11, hifz_to_ayah = $12,
         review_segments = $13::jsonb, note = $14,
         status = 'new', review_note = NULL, reviewed_by = NULL, reviewed_at = NULL
       WHERE id = $1 AND halaqah_id = $2 AND teacher_id = $3 AND status IN ('new', 'needs_revision')
       RETURNING id`,
      [id, halaqahId, teacherId, ...valuesOf(input)],
    );
    if ((updated.rows?.length ?? 0) > 0) return "updated";
    const existing = await db().pool.query(
      `SELECT id FROM teacher_ward_logs WHERE id = $1 AND halaqah_id = $2 AND teacher_id = $3`,
      [id, halaqahId, teacherId],
    );
    return (existing.rows?.length ?? 0) > 0 ? "locked" : "not_found";
  } catch (error) {
    return writeError(error);
  }
}

/** متابعة المشرف: أوراد كل معلّمي حلقته بالاسم، اختيارياً بحالة. غياب المخطط ⇒ فارغة */
export async function listFollowPersonalWards(
  halaqahId: number,
  status?: PersonalWardStatus,
  limit = 200,
): Promise<FollowPersonalWard[]> {
  try {
    const params: unknown[] = [halaqahId];
    let where = "w.halaqah_id = $1";
    if (status) {
      params.push(status);
      where += ` AND w.status = $${params.length}`;
    }
    params.push(Math.min(Math.max(1, Math.floor(limit)), 500));
    const result = await db().pool.query(
      `SELECT w.id, w.date, w.hifz_from_surah, w.hifz_from_ayah, w.hifz_to_surah, w.hifz_to_ayah, w.hifz_from, w.hifz_to,
              w.review_segments, w.review_from, w.review_to, w.note, w.status, w.review_note, w.created_at,
              w.teacher_id, t.teacher_name
       FROM teacher_ward_logs w
       JOIN teachers t ON t.id = w.teacher_id
       WHERE ${where}
       ORDER BY w.created_at DESC, w.id DESC
       LIMIT $${params.length}`,
      params,
    );
    return (result.rows as Record<string, unknown>[]).map((row) => ({
      ...mapRow(row),
      teacherId: Number(row.teacher_id),
      teacherName: String(row.teacher_name ?? ""),
    }));
  } catch (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }
}

export type ReviewOutcome =
  | { kind: "ok" }
  | { kind: "not_found" }
  | { kind: "self" }
  | { kind: "conflict"; current: PersonalWardStatus };

/**
 * قرار المشرف (اعتماد/إعادة) على ورد حلقته. التحديث شرطي ذرّي: status = 'new' وصاحب الورد ≠ المشرف.
 * ورد حلقة أخرى ⇒ not_found (لا يُكشف وجوده).
 */
export async function reviewPersonalWard(
  halaqahId: number,
  reviewerId: number,
  id: number,
  decision: PersonalReviewDecision,
): Promise<ReviewOutcome> {
  try {
    const updated = await db().pool.query(
      `UPDATE teacher_ward_logs SET status = $4, review_note = $5, reviewed_by = $3, reviewed_at = now()
       WHERE id = $1 AND halaqah_id = $2 AND status = 'new' AND teacher_id <> $3
       RETURNING id`,
      [id, halaqahId, reviewerId, decision.status, decision.note],
    );
    if ((updated.rows?.length ?? 0) > 0) return { kind: "ok" };
    const existing = await db().pool.query(
      `SELECT status, teacher_id FROM teacher_ward_logs WHERE id = $1 AND halaqah_id = $2`,
      [id, halaqahId],
    );
    const row = existing.rows?.[0] as { status?: unknown; teacher_id?: unknown } | undefined;
    if (!row) return { kind: "not_found" };
    const current = isPersonalWardStatus(row.status) ? row.status : "new";
    if (current === "new" && Number(row.teacher_id) === reviewerId) return { kind: "self" };
    return { kind: "conflict", current };
  } catch (error) {
    return writeError(error);
  }
}
