import "server-only";

import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { isMissingSchemaError } from "@/lib/db-missing";
import { achievementText, DEFAULT_EXAM_CONFIG } from "@/lib/mosque/exams";
import { supervisorNamesLine } from "@/lib/team/supervisor-names";
import type { TxClient } from "@/lib/team/tx";

/*
  شهادات الحلقة المستقلة (009 US5، FR-043، قرار T002-ب). جدول موازٍ halaqah_certificates بلا جامع.
  - الاسم الرئيسي في الشهادة هو الطالب (holder_name لقطة وقت الإصدار).
  - سطر الجهة = «اسم الحلقة — أسماء المشرفين» (لقطة وقت الإصدار، المشرفون بترتيب المعرّف عبر supervisorNamesLine).
  - تُصدَر للناجح عند نشر نتيجته فقط، ومرة واحدة لكل نتيجة (إعادة النشر لا تكرّر الشهادة).
  - التحقق العام لا يكشف درجات ولا معرّفات: الاسم والإنجاز والتاريخ وسطر الجهة وصلاحية الرمز.
*/

export type HalaqahCertificateView = {
  id: number;
  code: string;
  halaqahId: number;
  studentId: string | null;
  holderName: string;
  issuerLine: string;
  title: string;
  resultId: number | null;
  payload: Record<string, string>;
  issuedAt: string;
  revokedAt: string | null;
};

export type HalaqahCertificateVerifyView = {
  valid: boolean;
  halaqahId: number;
  issuerLine: string;
  holderName: string;
  title: string;
  issuedAt: string;
};

/** «اسم الحلقة — أسماء المشرفين»؛ بلا مشرفين مسمّين يبقى اسم الحلقة وحده */
export function issuerLineFor(halaqahName: string, supervisorNames: ReadonlyArray<string | null | undefined>): string {
  const name = halaqahName.trim();
  const supervisors = supervisorNamesLine(supervisorNames);
  if (!supervisors) return name;
  return name ? `${name} — ${supervisors}` : supervisors;
}

export function newHalaqahCertificateCode(): string {
  return `${DEFAULT_EXAM_CONFIG.certificatePrefix}-${randomBytes(12).toString("base64url")}`;
}

const CERT_COLUMNS =
  "id, code, halaqah_id, student_id, holder_name, issuer_line, title, result_id, payload, issued_at::text AS issued_at, revoked_at";

function rowToCertificate(row: Record<string, unknown>): HalaqahCertificateView {
  return {
    id: Number(row.id),
    code: String(row.code),
    halaqahId: Number(row.halaqah_id),
    studentId: (row.student_id as string | null) ?? null,
    holderName: String(row.holder_name),
    issuerLine: String(row.issuer_line),
    title: String(row.title ?? ""),
    resultId: row.result_id === null || row.result_id === undefined ? null : Number(row.result_id),
    payload: (row.payload as Record<string, string> | null) ?? {},
    issuedAt: String(row.issued_at),
    revokedAt: row.revoked_at === null || row.revoked_at === undefined ? null : String(row.revoked_at),
  };
}

/**
 * يصدر شهادة لنتيجة ناجحة منشورة داخل معاملة قائمة. تُرجع القائمة إن وُجدت شهادة للنتيجة (لا تكرار)،
 * و null إن لم تصلح النتيجة (غير موجودة بهذه الحلقة، أو راسبة، أو غير منشورة).
 */
export async function issueCertificateForResult(
  client: TxClient,
  halaqahId: number,
  resultId: number,
): Promise<HalaqahCertificateView | null> {
  const found = await client.query(
    `SELECT r.id, r.student_id, r.passed, r.published_at, r.juz_from, r.juz_to, r.score, r.max_score,
            r.exam_date::text AS exam_date, t.name AS type_name, h.name AS halaqah_name, s.name AS student_name
     FROM halaqah_exam_results r
     JOIN halaqah_exam_nominations n ON n.id = r.nomination_id
     JOIN halaqah_exam_types t ON t.id = n.exam_type_id
     JOIN halaqahs h ON h.id = r.halaqah_id
     LEFT JOIN students s ON s.teacher_id = r.halaqah_id AND s.id = r.student_id
     WHERE r.id = $1 AND r.halaqah_id = $2`,
    [resultId, halaqahId],
  );
  const result = found.rows?.[0] as Record<string, unknown> | undefined;
  if (!result || result.passed !== true || result.published_at === null || result.published_at === undefined) return null;

  const existing = await client.query(
    `SELECT ${CERT_COLUMNS} FROM halaqah_certificates WHERE result_id = $1 ORDER BY id LIMIT 1`,
    [resultId],
  );
  if (existing.rows?.[0]) return rowToCertificate(existing.rows[0] as Record<string, unknown>);

  const supervisors = await client.query(
    `SELECT teacher_name FROM teachers WHERE halaqah_id = $1 AND role = 'supervisor' ORDER BY id`,
    [halaqahId],
  );
  const issuerLine = issuerLineFor(
    String(result.halaqah_name ?? ""),
    (supervisors.rows ?? []).map((row: Record<string, unknown>) => row.teacher_name as string | null),
  );
  const holderName = String(result.student_name ?? "").trim() || "طالب";
  const payload = {
    typeName: String(result.type_name),
    score: String(result.score),
    maxScore: String(result.max_score),
    examDate: String(result.exam_date),
    halaqahName: String(result.halaqah_name ?? ""),
  };

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const inserted = await client.query(
      `INSERT INTO halaqah_certificates (code, halaqah_id, student_id, holder_name, issuer_line, title, result_id, payload)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
       ON CONFLICT (code) DO NOTHING
       RETURNING ${CERT_COLUMNS}`,
      [
        newHalaqahCertificateCode(),
        halaqahId,
        result.student_id,
        holderName,
        issuerLine,
        achievementText(Number(result.juz_from), Number(result.juz_to)),
        resultId,
        JSON.stringify(payload),
      ],
    );
    if (inserted.rows?.[0]) return rowToCertificate(inserted.rows[0] as Record<string, unknown>);
  }
  throw new Error("certificate code collision");
}

/** شهادة واحدة لحلقة محددة؛ null إن لم تُوجد. خطأ «مخطط ناقص» يُمرَّر للمستدعي (مسار القراءة يعيد 404). */
export async function getHalaqahCertificate(halaqahId: number, certId: number): Promise<HalaqahCertificateView | null> {
  try {
    const result = await db().pool.query(
      `SELECT ${CERT_COLUMNS} FROM halaqah_certificates WHERE halaqah_id = $1 AND id = $2`,
      [halaqahId, certId],
    );
    const row = result.rows?.[0] as Record<string, unknown> | undefined;
    if (!row) return null;
    return rowToCertificate(row);
  } catch (error) {
    if (isMissingSchemaError(error)) throw error;
    throw error;
  }
}

/** شهادات الحلقة (الأحدث أولاً) — قبل المايقريشن قائمة فارغة */
export async function listHalaqahCertificates(halaqahId: number, limit = 200): Promise<HalaqahCertificateView[]> {
  try {
    const result = await db().pool.query(
      `SELECT ${CERT_COLUMNS} FROM halaqah_certificates WHERE halaqah_id = $1 ORDER BY id DESC LIMIT $2`,
      [halaqahId, limit],
    );
    return (result.rows as Record<string, unknown>[]).map(rowToCertificate);
  } catch (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }
}

/** بيانات التحقق العام بالرمز؛ null لرمز مجهول أو قبل المايقريشن */
export async function findHalaqahCertificateForVerification(code: string): Promise<HalaqahCertificateVerifyView | null> {
  try {
    const result = await db().pool.query(
      `SELECT halaqah_id, holder_name, issuer_line, title, issued_at::text AS issued_at, revoked_at
       FROM halaqah_certificates WHERE code = $1`,
      [code],
    );
    const row = result.rows?.[0] as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      valid: row.revoked_at === null || row.revoked_at === undefined,
      halaqahId: Number(row.halaqah_id),
      issuerLine: String(row.issuer_line),
      holderName: String(row.holder_name),
      title: String(row.title ?? ""),
      issuedAt: String(row.issued_at),
    };
  } catch (error) {
    if (isMissingSchemaError(error)) return null;
    throw error;
  }
}
