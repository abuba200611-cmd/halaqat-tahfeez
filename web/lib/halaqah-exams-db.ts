import "server-only";

import { db } from "@/lib/db";
import { isMissingSchemaError, SCHEMA_UPDATE_REQUIRED_MESSAGE } from "@/lib/db-missing";
import { issueCertificateForResult, type HalaqahCertificateView } from "@/lib/halaqah-certificates";
import {
  DEFAULT_EXAM_CONFIG,
  DEFAULT_EXAM_TYPES,
  type DeductionRules,
  type ErrorCounts,
  type NominationStatus,
} from "@/lib/mosque/exams";
import { withHalaqahLock } from "@/lib/team/tx";
import { UserError } from "@/lib/user-error";

/*
  الاختبارات للحلقة المستقلة (009 US5، FR-043). جداول موازية halaqah_exam_* بلا جامع ولا جلسات ولا لجنة:
  المشرف (أو من منحه المشرف «الاختبارات والشهادات») هو الممتحِن. كل استعلام مقيَّد بـhalaqah_id من الجلسة.
  النتيجة مسوّدة حتى published_at فتصل للطالب وولي الأمر؛ المنشورة لا تُعدَّل. الشهادة تصدر للناجح عند النشر
  داخل معاملة النتيجة نفسها (قفل الحلقة) فلا شهادة بلا نشر ولا نشر بلا شهادة.
  القراءة تتسامح مع غياب المخطط (قائمة فارغة)، والكتابة ترمي «يلزم تحديث قاعدة البيانات».
*/

export const HALAQAH_EXAMS_FEATURE = "exams";

// ————— الأنواع —————

export type HalaqahExamType = {
  id: number;
  name: string;
  juzCount: number;
  maxScore: number;
  passMark: number;
  errorRules: Partial<DeductionRules>;
  active: boolean;
  sortOrder: number;
};

function rowToType(row: Record<string, unknown>): HalaqahExamType {
  return {
    id: Number(row.id),
    name: String(row.name),
    juzCount: Number(row.juz_count),
    maxScore: Number(row.max_score),
    passMark: Number(row.pass_mark),
    errorRules: (row.error_rules as Partial<DeductionRules> | null) ?? {},
    active: row.active === true,
    sortOrder: Number(row.sort_order),
  };
}

const TYPE_COLUMNS = "id, name, juz_count, max_score, pass_mark, error_rules, active, sort_order";

function schemaToUserError(error: unknown): never {
  if (isMissingSchemaError(error)) throw new UserError(SCHEMA_UPDATE_REQUIRED_MESSAGE);
  throw error;
}

async function readRows(text: string, params: unknown[]): Promise<Record<string, unknown>[]> {
  try {
    const result = await db().pool.query(text, params);
    return result.rows as Record<string, unknown>[];
  } catch (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }
}

/** الأنواع الفعّالة؛ تُبذَر الأربعة الافتراضية عند أول استعمال (التعارض على الاسم يتجاهل) */
export async function listActiveHalaqahExamTypes(halaqahId: number): Promise<HalaqahExamType[]> {
  const select = `SELECT ${TYPE_COLUMNS} FROM halaqah_exam_types WHERE halaqah_id = $1 AND active ORDER BY sort_order, id`;
  let rows = await readRows(select, [halaqahId]);
  if (rows.length > 0) return rows.map(rowToType);

  const any = await readRows("SELECT id FROM halaqah_exam_types WHERE halaqah_id = $1 LIMIT 1", [halaqahId]);
  if (any.length > 0) return []; // له أنواع لكنها كلها معطّلة: لا نبذر فوقها
  try {
    for (const [index, type] of DEFAULT_EXAM_TYPES.entries()) {
      await db().pool.query(
        `INSERT INTO halaqah_exam_types (halaqah_id, name, juz_count, max_score, pass_mark, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (halaqah_id, name) DO NOTHING`,
        [halaqahId, type.name, type.juzCount, DEFAULT_EXAM_CONFIG.maxScore, DEFAULT_EXAM_CONFIG.passMark, index + 1],
      );
    }
  } catch (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }
  rows = await readRows(select, [halaqahId]);
  return rows.map(rowToType);
}

export async function getHalaqahExamType(halaqahId: number, id: number): Promise<HalaqahExamType | null> {
  const rows = await readRows(`SELECT ${TYPE_COLUMNS} FROM halaqah_exam_types WHERE halaqah_id = $1 AND id = $2`, [halaqahId, id]);
  return rows[0] ? rowToType(rows[0]) : null;
}

/** قواعد الخصم الفعلية لنوع: قواعده فوق الافتراضيات */
export function halaqahDeductions(typeRules: Partial<DeductionRules> | null): DeductionRules {
  return { ...DEFAULT_EXAM_CONFIG.deductions, ...(typeRules ?? {}) };
}

// ————— الطلاب —————

/** طالب فعّال بالحلقة (للترشيح)؛ null إن لم يكن منها */
export async function findHalaqahStudent(halaqahId: number, studentId: string): Promise<{ id: string; name: string } | null> {
  const rows = await readRows(
    "SELECT id, name FROM students WHERE teacher_id = $1 AND id = $2 AND deleted_at IS NULL AND active",
    [halaqahId, studentId],
  );
  return rows[0] ? { id: String(rows[0].id), name: String(rows[0].name) } : null;
}

// ————— الترشيحات —————

export type HalaqahNominationView = {
  id: number;
  typeId: number;
  typeName: string;
  studentId: string;
  studentName: string;
  juzFrom: number;
  juzTo: number;
  nominatedBy: number;
  nominatedByName: string;
  status: NominationStatus;
  note: string;
  createdAt: string;
};

const NOMINATION_SELECT = `
  SELECT n.id, n.exam_type_id, n.student_id, n.juz_from, n.juz_to, n.nominated_by, n.status, n.note, n.created_at,
         t.name AS type_name, s.name AS student_name,
         COALESCE(NULLIF(te.teacher_name, ''), te.username) AS nominated_by_name
  FROM halaqah_exam_nominations n
  JOIN halaqah_exam_types t ON t.id = n.exam_type_id
  LEFT JOIN students s ON s.teacher_id = n.halaqah_id AND s.id = n.student_id
  LEFT JOIN teachers te ON te.id = n.nominated_by`;

function rowToNomination(row: Record<string, unknown>): HalaqahNominationView {
  return {
    id: Number(row.id),
    typeId: Number(row.exam_type_id),
    typeName: String(row.type_name),
    studentId: String(row.student_id),
    studentName: (row.student_name as string | null) ?? "طالب محذوف",
    juzFrom: Number(row.juz_from),
    juzTo: Number(row.juz_to),
    nominatedBy: Number(row.nominated_by),
    nominatedByName: (row.nominated_by_name as string | null) ?? "",
    status: row.status as NominationStatus,
    note: String(row.note ?? ""),
    createdAt: String(row.created_at),
  };
}

export async function listHalaqahNominations(halaqahId: number, limit = 200): Promise<HalaqahNominationView[]> {
  const rows = await readRows(
    `${NOMINATION_SELECT} WHERE n.halaqah_id = $1 ORDER BY n.created_at DESC, n.id DESC LIMIT $2`,
    [halaqahId, limit],
  );
  return rows.map(rowToNomination);
}

export async function getHalaqahNomination(halaqahId: number, id: number): Promise<HalaqahNominationView | null> {
  const rows = await readRows(`${NOMINATION_SELECT} WHERE n.halaqah_id = $1 AND n.id = $2`, [halaqahId, id]);
  return rows[0] ? rowToNomination(rows[0]) : null;
}

/** ترشيح جديد — "duplicate" إن وُجد «بانتظار» لنفس (الطالب، النوع، النطاق)، و"invalid" إن لم يكن النوع أو الطالب من الحلقة */
export async function createHalaqahNomination(
  halaqahId: number,
  input: { typeId: number; studentId: string; juzFrom: number; juzTo: number; nominatedBy: number; note: string },
): Promise<HalaqahNominationView | "duplicate" | "invalid"> {
  let insertedId: number | null = null;
  try {
    const inserted = await db().pool.query(
      `INSERT INTO halaqah_exam_nominations (halaqah_id, exam_type_id, student_id, juz_from, juz_to, nominated_by, note)
       SELECT $1::int, $2::int, $3::text, $4::int, $5::int, $6::int, $7::text
       WHERE EXISTS (SELECT 1 FROM halaqah_exam_types WHERE id = $2 AND halaqah_id = $1)
         AND EXISTS (SELECT 1 FROM students WHERE teacher_id = $1 AND id = $3)
       ON CONFLICT DO NOTHING
       RETURNING id`,
      [halaqahId, input.typeId, input.studentId, input.juzFrom, input.juzTo, input.nominatedBy, input.note],
    );
    insertedId = inserted.rows?.[0] ? Number(inserted.rows[0].id) : null;
  } catch (error) {
    return schemaToUserError(error);
  }
  if (insertedId === null) {
    const active = await readRows(
      `SELECT id FROM halaqah_exam_nominations
       WHERE halaqah_id = $1 AND student_id = $2 AND exam_type_id = $3 AND juz_from = $4 AND juz_to = $5 AND status = 'pending'`,
      [halaqahId, input.studentId, input.typeId, input.juzFrom, input.juzTo],
    );
    return active.length > 0 ? "duplicate" : "invalid";
  }
  const view = await getHalaqahNomination(halaqahId, insertedId);
  return view ?? "invalid";
}

// ————— النتائج —————

export type HalaqahResultView = {
  id: number;
  nominationId: number;
  typeId: number;
  typeName: string;
  halaqahId: number;
  halaqahName: string;
  studentId: string;
  studentName: string;
  /** تاريخ الاختبار — بنفس اسم حقل الجامع كي تعرضه شاشتا الطالب وولي الأمر بلا تفريع */
  sessionDate: string;
  juzFrom: number;
  juzTo: number;
  maxScore: number;
  passMark: number;
  errors: ErrorCounts;
  score: number;
  passed: boolean;
  examinerId: number;
  examinerName: string;
  nominatedBy: number;
  notes: string;
  publishedAt: string | null;
  createdAt: string;
};

const RESULT_SELECT = `
  SELECT r.id, r.nomination_id, r.halaqah_id, r.student_id, r.exam_date::text AS exam_date, r.juz_from, r.juz_to,
         r.max_score, r.pass_mark, r.errors, r.score, r.passed, r.examiner_id, r.notes, r.published_at, r.created_at,
         n.nominated_by, t.id AS type_id, t.name AS type_name, h.name AS halaqah_name, s.name AS student_name,
         COALESCE(NULLIF(te.teacher_name, ''), te.username) AS examiner_name
  FROM halaqah_exam_results r
  JOIN halaqah_exam_nominations n ON n.id = r.nomination_id
  JOIN halaqah_exam_types t ON t.id = n.exam_type_id
  JOIN halaqahs h ON h.id = r.halaqah_id
  LEFT JOIN students s ON s.teacher_id = r.halaqah_id AND s.id = r.student_id
  LEFT JOIN teachers te ON te.id = r.examiner_id`;

function rowToResult(row: Record<string, unknown>): HalaqahResultView {
  return {
    id: Number(row.id),
    nominationId: Number(row.nomination_id),
    typeId: Number(row.type_id),
    typeName: String(row.type_name),
    halaqahId: Number(row.halaqah_id),
    halaqahName: String(row.halaqah_name ?? ""),
    studentId: String(row.student_id),
    studentName: (row.student_name as string | null) ?? "طالب محذوف",
    sessionDate: String(row.exam_date),
    juzFrom: Number(row.juz_from),
    juzTo: Number(row.juz_to),
    maxScore: Number(row.max_score),
    passMark: Number(row.pass_mark),
    errors: (row.errors as ErrorCounts | null) ?? { jali: 0, khafi: 0, taraddud: 0, nisyan: 0 },
    score: Number(row.score),
    passed: row.passed === true,
    examinerId: Number(row.examiner_id),
    examinerName: (row.examiner_name as string | null) ?? "",
    nominatedBy: Number(row.nominated_by),
    notes: String(row.notes ?? ""),
    publishedAt: row.published_at === null || row.published_at === undefined ? null : String(row.published_at),
    createdAt: String(row.created_at),
  };
}

export async function listHalaqahResults(halaqahId: number, limit = 200): Promise<HalaqahResultView[]> {
  const rows = await readRows(
    `${RESULT_SELECT} WHERE r.halaqah_id = $1 ORDER BY r.created_at DESC, r.id DESC LIMIT $2`,
    [halaqahId, limit],
  );
  return rows.map(rowToResult);
}

export async function getHalaqahResult(halaqahId: number, id: number): Promise<HalaqahResultView | null> {
  const rows = await readRows(`${RESULT_SELECT} WHERE r.halaqah_id = $1 AND r.id = $2`, [halaqahId, id]);
  return rows[0] ? rowToResult(rows[0]) : null;
}

/** ما يراه الطالب وولي أمره: بلا ملاحظات الممتحن ولا معرّفات المعلّمين */
export type PublicHalaqahResult = Omit<HalaqahResultView, "notes" | "examinerId" | "nominatedBy">;

export function toPublicResult(result: HalaqahResultView): PublicHalaqahResult {
  return {
    id: result.id,
    nominationId: result.nominationId,
    typeId: result.typeId,
    typeName: result.typeName,
    halaqahId: result.halaqahId,
    halaqahName: result.halaqahName,
    studentId: result.studentId,
    studentName: result.studentName,
    sessionDate: result.sessionDate,
    juzFrom: result.juzFrom,
    juzTo: result.juzTo,
    maxScore: result.maxScore,
    passMark: result.passMark,
    errors: result.errors,
    score: result.score,
    passed: result.passed,
    examinerName: result.examinerName,
    publishedAt: result.publishedAt,
    createdAt: result.createdAt,
  };
}

/** النتائج المنشورة فقط لطالب واحد — المسوّدات لا تظهر أبداً */
export async function listPublishedHalaqahResultsForStudent(halaqahId: number, studentId: string): Promise<PublicHalaqahResult[]> {
  const rows = await readRows(
    `${RESULT_SELECT} WHERE r.halaqah_id = $1 AND r.student_id = $2 AND r.published_at IS NOT NULL
     ORDER BY r.exam_date DESC, r.id DESC`,
    [halaqahId, studentId],
  );
  return rows.map((row) => toPublicResult(rowToResult(row)));
}

export type RecordResultInput = {
  nominationId: number;
  maxScore: number;
  passMark: number;
  errors: ErrorCounts;
  score: number;
  passed: boolean;
  examinerId: number;
  notes: string;
};

export type RecordResultOutcome = {
  result: HalaqahResultView;
  /** أول نشر لهذه النتيجة (يحدد الإشعار) */
  firstPublish: boolean;
  /** الشهادة الصادرة (ناجح + منشور) أو null */
  certificate: HalaqahCertificateView | null;
};

/**
 * يسجّل نتيجة ترشيح (مسوّدة، أو منشورة فوراً publish=true) ويصدر الشهادة للناجح المنشور.
 * قفل صف الحلقة يسلسل التسجيلين المتزامنين. null = الترشيح ليس من الحلقة، "closed" = مسحوب،
 * "published" = النتيجة منشورة سابقاً ولا تُعدَّل.
 */
export async function recordHalaqahResult(
  halaqahId: number,
  input: RecordResultInput,
  publish: boolean,
): Promise<RecordResultOutcome | "published" | "closed" | null> {
  let outcome: { resultId: number; certificate: HalaqahCertificateView | null } | "published" | "closed" | null;
  try {
    outcome = await withHalaqahLock(halaqahId, async (client) => {
      const nomination = await client.query(
        `SELECT id, student_id, juz_from, juz_to, status FROM halaqah_exam_nominations
         WHERE id = $1 AND halaqah_id = $2 FOR UPDATE`,
        [input.nominationId, halaqahId],
      );
      const nom = nomination.rows?.[0] as Record<string, unknown> | undefined;
      if (!nom) return null;
      if (nom.status === "withdrawn") return "closed" as const;

      const existing = await client.query(
        "SELECT id, published_at FROM halaqah_exam_results WHERE nomination_id = $1",
        [input.nominationId],
      );
      const prior = existing.rows?.[0] as Record<string, unknown> | undefined;
      if (prior && prior.published_at !== null && prior.published_at !== undefined) return "published" as const;

      const saved = await client.query(
        `INSERT INTO halaqah_exam_results (nomination_id, halaqah_id, student_id, juz_from, juz_to, max_score, pass_mark,
           errors, score, passed, examiner_id, notes, published_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12, CASE WHEN $13::boolean THEN now() ELSE NULL END)
         ON CONFLICT (nomination_id) DO UPDATE SET
           max_score = excluded.max_score, pass_mark = excluded.pass_mark, errors = excluded.errors,
           score = excluded.score, passed = excluded.passed, examiner_id = excluded.examiner_id, notes = excluded.notes,
           published_at = COALESCE(halaqah_exam_results.published_at, excluded.published_at), updated_at = now()
         WHERE halaqah_exam_results.published_at IS NULL
         RETURNING id`,
        [
          input.nominationId,
          halaqahId,
          nom.student_id,
          nom.juz_from,
          nom.juz_to,
          input.maxScore,
          input.passMark,
          JSON.stringify(input.errors),
          input.score,
          input.passed,
          input.examinerId,
          input.notes,
          publish,
        ],
      );
      const resultId = saved.rows?.[0] ? Number(saved.rows[0].id) : null;
      if (resultId === null) return "published" as const;

      await client.query("UPDATE halaqah_exam_nominations SET status = 'done' WHERE id = $1", [input.nominationId]);
      const certificate = publish && input.passed ? await issueCertificateForResult(client, halaqahId, resultId) : null;
      return { resultId, certificate };
    });
  } catch (error) {
    return schemaToUserError(error);
  }

  if (outcome === null || outcome === "published" || outcome === "closed") return outcome;
  const result = await getHalaqahResult(halaqahId, outcome.resultId);
  if (!result) return null;
  return { result, firstPublish: publish, certificate: outcome.certificate };
}
