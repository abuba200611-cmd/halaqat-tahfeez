import "server-only";

import { randomBytes } from "node:crypto";
import { db, upsertStudent } from "@/lib/db";
import { getPostgresErrorCode, isMissingSchemaError, SCHEMA_UPDATE_REQUIRED_MESSAGE } from "@/lib/db-missing";
import type { Level } from "@/lib/enrollment";
import { assertFreeSeat } from "@/lib/halaqah-capacity";
import { withHalaqahLock } from "@/lib/team/tx";
import { UserError } from "@/lib/user-error";

/*
  التسجيل العام للحلقة المستقلة (009 US5، FR-045، FR-046، FR-106، FR-107، FR-109).
  - الرمز العام غير قابل للتخمين (96 بتاً)، يُولَّد كسولاً، ولا يكشف رقم الحلقة؛ التجديد يُبطل القديم فوراً.
  - الزائر لا يصير طالباً أبداً: يُدرج طلباً «بانتظار» فقط (بإقرار الخصوصية). الطالب يُنشأ عند القبول وحده،
    بنفس معاملة تحديث الطلب (ذرّي: لا طالب بلا قبول، ولا قبول بلا طالب).
  - القرار يُسلسَل بقفل صف الحلقة + FOR UPDATE على الطلب: القراران المتزامنان ينتجان طالباً واحداً.
  - لا بيانات شخصية في أي سجل: هذه الطبقة لا تسجّل شيئاً.
*/

export const REGISTRATION_FEATURE = "registration";
/** سقف الطلبات «بانتظار» للحلقة الواحدة (يمنع إغراق القائمة) */
export const MAX_PENDING_PER_HALAQAH = 300;
export const DUPLICATE_WINDOW_HOURS = 24;
const CODE_RE = /^[A-Za-z0-9_-]{12,40}$/;

export type RegistrationInput = { name: string; phone: string; birthYear: number | null; level: Level | null };
export type RegistrationRequestRow = {
  id: number;
  name: string;
  phone: string;
  birthYear: number | null;
  level: Level | null;
  createdAt: string;
};
export type RequestStatus = "pending" | "accepted" | "rejected";

/** شكل الرمز العام فقط (لا يثبت وجوده) */
export function isRegistrationCode(value: unknown): value is string {
  return typeof value === "string" && CODE_RE.test(value);
}

export function newRegistrationCode(): string {
  return randomBytes(12).toString("base64url");
}

function newStudentId(): string {
  return `s${Date.now().toString(36)}${randomBytes(4).toString("hex")}`;
}

function isUniqueViolation(error: unknown): boolean {
  return getPostgresErrorCode(error) === "23505";
}

function schemaMissingToUserError(error: unknown): never {
  if (isMissingSchemaError(error)) throw new UserError(SCHEMA_UPDATE_REQUIRED_MESSAGE);
  throw error;
}

/** رمز الحلقة المستقلة (يُولَّد عند أول طلب)؛ null لحلقة بجامع أو غير موجودة أو قبل المايقريشن */
export async function getOrCreateRegistrationCode(halaqahId: number): Promise<string | null> {
  let existing: Record<string, unknown>[];
  try {
    existing = (await db().sql`
      SELECT public_registration_code FROM halaqahs WHERE id = ${halaqahId} AND mosque_id IS NULL
    `) as Record<string, unknown>[];
  } catch (error) {
    if (isMissingSchemaError(error)) return null;
    throw error;
  }
  if (existing.length === 0) return null;
  const current = existing[0].public_registration_code;
  if (typeof current === "string" && current) return current;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const rows = (await db().sql`
        UPDATE halaqahs SET public_registration_code = ${newRegistrationCode()}
        WHERE id = ${halaqahId} AND mosque_id IS NULL AND public_registration_code IS NULL
        RETURNING public_registration_code
      `) as Record<string, unknown>[];
      if (rows[0]) return rows[0].public_registration_code as string;
      // سباق: غيرنا ولّد الرمز قبلنا
      const reread = (await db().sql`
        SELECT public_registration_code FROM halaqahs WHERE id = ${halaqahId} AND mosque_id IS NULL
      `) as Record<string, unknown>[];
      const code = reread[0]?.public_registration_code;
      return typeof code === "string" && code ? code : null;
    } catch (error) {
      if (!isUniqueViolation(error)) schemaMissingToUserError(error);
    }
  }
  throw new UserError("تعذّر توليد رابط التسجيل، حاول مرة أخرى");
}

/** رمز جديد يُبطل القديم فوراً (FR-106)؛ null لحلقة بجامع أو غير موجودة */
export async function rotateRegistrationCode(halaqahId: number): Promise<string | null> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const code = newRegistrationCode();
    try {
      const rows = (await db().sql`
        UPDATE halaqahs SET public_registration_code = ${code}
        WHERE id = ${halaqahId} AND mosque_id IS NULL
        RETURNING public_registration_code
      `) as Record<string, unknown>[];
      return rows[0] ? code : null;
    } catch (error) {
      if (!isUniqueViolation(error)) schemaMissingToUserError(error);
    }
  }
  throw new UserError("تعذّر تجديد رابط التسجيل، حاول مرة أخرى");
}

/** الحلقة المستقلة صاحبة الرمز (اسمها فقط يخرج للعامّة)؛ null لرمز مجهول أو حلقة بجامع */
export async function findRegistrationHalaqah(code: string): Promise<{ id: number; name: string } | null> {
  if (!isRegistrationCode(code)) return null;
  try {
    const rows = (await db().sql`
      SELECT id, name FROM halaqahs WHERE public_registration_code = ${code} AND mosque_id IS NULL
    `) as Record<string, unknown>[];
    return rows[0] ? { id: Number(rows[0].id), name: String(rows[0].name) } : null;
  } catch (error) {
    if (isMissingSchemaError(error)) return null;
    throw error;
  }
}

export type CreateRequestResult = { ok: true; id: number | null; duplicate: boolean } | { ok: false; code: "full" };

/**
 * اكتمال عدد الحلقة يرمي HalaqahFullError (رسالته للزائر).
 * يُدرج طلباً «بانتظار». نفس الاسم+الجوال خلال 24 ساعة (بانتظار/مقبول) لا يتكرر: يُردّ كنجاح بلا إدراج.
 * الفحوص والإدراج تحت قفل الحلقة فلا يفلت تكرار متوازٍ ولا يتجاوز أحد السقف.
 */
export async function createRegistrationRequest(halaqahId: number, input: RegistrationInput): Promise<CreateRequestResult> {
  try {
    return await withHalaqahLock(halaqahId, async (client) => {
      const dup = await client.query(
        `SELECT id FROM halaqah_registration_requests
         WHERE halaqah_id = $1 AND student_name = $2 AND phone = $3 AND status IN ('pending', 'accepted')
           AND created_at > now() - make_interval(hours => $4)
         LIMIT 1`,
        [halaqahId, input.name, input.phone, DUPLICATE_WINDOW_HOURS],
      );
      if ((dup.rows?.length ?? 0) > 0) return { ok: true as const, id: null, duplicate: true };

      await assertFreeSeat(client, halaqahId);

      const count = await client.query(
        `SELECT count(*)::int AS n FROM halaqah_registration_requests WHERE halaqah_id = $1 AND status = 'pending'`,
        [halaqahId],
      );
      if (Number(count.rows?.[0]?.n ?? 0) >= MAX_PENDING_PER_HALAQAH) return { ok: false as const, code: "full" as const };

      const inserted = await client.query(
        `INSERT INTO halaqah_registration_requests (halaqah_id, student_name, phone, birth_year, level, status, consent_at)
         VALUES ($1, $2, $3, $4, $5, 'pending', now()) RETURNING id`,
        [halaqahId, input.name, input.phone, input.birthYear, input.level],
      );
      return { ok: true as const, id: Number(inserted.rows[0].id), duplicate: false };
    });
  } catch (error) {
    return schemaMissingToUserError(error);
  }
}

function rowToRequest(r: Record<string, unknown>): RegistrationRequestRow {
  return {
    id: Number(r.id),
    name: String(r.student_name),
    phone: String(r.phone ?? ""),
    birthYear: r.birth_year === null || r.birth_year === undefined ? null : Number(r.birth_year),
    level: (r.level as Level | null) ?? null,
    createdAt: new Date(r.created_at as string).toISOString(),
  };
}

/** طلبات الحلقة بحالة معيّنة، الأحدث أولاً (حدّ 300 يطابق سقف «بانتظار») */
export async function listRegistrationRequests(
  halaqahId: number,
  status: RequestStatus = "pending",
): Promise<RegistrationRequestRow[]> {
  try {
    const result = await db().pool.query(
      `SELECT id, student_name, phone, birth_year, level, created_at
       FROM halaqah_registration_requests
       WHERE halaqah_id = $1 AND status = $2
       ORDER BY created_at DESC, id DESC LIMIT ${MAX_PENDING_PER_HALAQAH}`,
      [halaqahId, status],
    );
    return result.rows.map(rowToRequest);
  } catch (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }
}

/** عدد الطلبات بانتظار القرار (للعدّاد)؛ صفر قبل المايقريشن */
export async function countPendingRegistrationRequests(halaqahId: number): Promise<number> {
  try {
    const rows = (await db().sql`
      SELECT count(*)::int AS n FROM halaqah_registration_requests WHERE halaqah_id = ${halaqahId} AND status = 'pending'
    `) as Record<string, unknown>[];
    return Number(rows[0]?.n ?? 0);
  } catch (error) {
    if (isMissingSchemaError(error)) return 0;
    throw error;
  }
}

export type DecideResult =
  | { ok: true; studentId: string | null; name: string }
  | { ok: false; code: "not_found" | "already_decided" };

/**
 * قبول (ينشئ الطالب بمسار الإضافة نفسه upsertStudent داخل المعاملة) أو رفض. الطلب من حلقة أخرى = not_found.
 * مرة واحدة فقط: القرار الثاني (أو المتزامن) already_decided ولا ينشئ شيئاً.
 */
export async function decideRegistrationRequest(args: {
  halaqahId: number;
  requestId: number;
  decision: "accept" | "reject";
  teacherId: number;
}): Promise<DecideResult> {
  const { halaqahId, requestId, decision, teacherId } = args;
  try {
    return await withHalaqahLock(halaqahId, async (client) => {
      const halaqah = await client.query(`SELECT mosque_id FROM halaqahs WHERE id = $1`, [halaqahId]);
      const halaqahRow = halaqah.rows?.[0];
      if (!halaqahRow || halaqahRow.mosque_id != null) return { ok: false as const, code: "not_found" as const };

      const found = await client.query(
        `SELECT id, student_name, status FROM halaqah_registration_requests WHERE id = $1 AND halaqah_id = $2 FOR UPDATE`,
        [requestId, halaqahId],
      );
      const row = found.rows?.[0];
      if (!row) return { ok: false as const, code: "not_found" as const };
      if (row.status !== "pending") return { ok: false as const, code: "already_decided" as const };

      const name = String(row.student_name);
      let studentId: string | null = null;
      if (decision === "accept") {
        studentId = newStudentId();
        await upsertStudent(
          halaqahId,
          { id: studentId, name, group: "", ranges: [], mastery: {}, active: true, rating: 0 },
          0,
          client,
        );
      }
      await client.query(
        `UPDATE halaqah_registration_requests
         SET status = $1, decided_by = $2, decided_at = now(), student_id = $3
         WHERE id = $4`,
        [decision === "accept" ? "accepted" : "rejected", teacherId, studentId, requestId],
      );
      return { ok: true as const, studentId, name };
    });
  } catch (error) {
    return schemaMissingToUserError(error);
  }
}
