import "server-only";

import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { isMissingSchemaError } from "@/lib/db-missing";
import type { TxClient } from "@/lib/team/tx";

/*
  انتقال صاحب حساب قائم إلى حلقة برمز دعوة المعلّمين: لمن انفتحت له حلقة جديدة بالغلط.
  الشرط: مشرف وحده في حلقة مستقلة فارغة (لا طلاب، لا فريق، لا طلبات تسجيل). غير ذلك يُرفض
  فلا تبقى حلقة فيها طلاب بلا مشرف. الحلقة الفارغة لا تُحذف: يُبطَل رابطاها فقط.
*/

export type MoveBlock = "assistant" | "mosque" | "team" | "students" | "requests";
export type MoveState = "ready" | "already" | MoveBlock;

export const MOVE_BLOCK_MESSAGE: Record<MoveBlock, string> = {
  assistant: "أنت معلّم في حلقة أخرى. اطلب من مشرفها إيقاف حسابك فيها، أو سجّل بهذا الرابط ببريد آخر.",
  mosque: "حلقتك الحالية تابعة لجامع، فلا يمكن تركها من هنا. سجّل بهذا الرابط ببريد آخر.",
  team: "في حلقتك الحالية معلّمون آخرون، فلا يمكن تركها. سجّل بهذا الرابط ببريد آخر.",
  students: "في حلقتك الحالية طلاب، فلا يمكن تركها. سجّل بهذا الرابط ببريد آخر.",
  requests: "على حلقتك الحالية طلبات تسجيل، فلا يمكن تركها. سجّل بهذا الرابط ببريد آخر.",
};

type Queryable = Pick<TxClient, "query">;

/** الجدول قد يغيب قبل مايقريشن 009؛ SAVEPOINT كي لا يُفسد غيابه الترانزاكشن */
async function hasRegistrationRequests(client: Queryable, halaqahId: number, inTx: boolean): Promise<boolean> {
  if (inTx) await client.query("SAVEPOINT move_requests");
  try {
    const res = await client.query("SELECT 1 FROM halaqah_registration_requests WHERE halaqah_id = $1 LIMIT 1", [halaqahId]);
    return res.rows.length > 0;
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    if (inTx) await client.query("ROLLBACK TO SAVEPOINT move_requests");
    return false;
  }
}

async function moveState(client: Queryable, teacherId: number, targetId: number, inTx: boolean): Promise<{ state: MoveState; fromId: number }> {
  const res = await client.query(
    `SELECT t.halaqah_id, t.role, h.mosque_id,
            EXISTS (SELECT 1 FROM teachers x WHERE x.halaqah_id = t.halaqah_id AND x.id <> t.id) AS has_team,
            EXISTS (SELECT 1 FROM students s WHERE s.teacher_id = t.halaqah_id) AS has_students
     FROM teachers t JOIN halaqahs h ON h.id = t.halaqah_id
     WHERE t.id = $1`,
    [teacherId],
  );
  const row = res.rows[0] as Record<string, unknown> | undefined;
  if (!row) throw new Error("teacher-move: teacher not found");
  const fromId = Number(row.halaqah_id);
  const state = (s: MoveState) => ({ state: s, fromId });
  if (fromId === targetId) return state("already");
  if (row.role !== "supervisor") return state("assistant");
  if (row.mosque_id !== null && row.mosque_id !== undefined) return state("mosque");
  if (row.has_team === true) return state("team");
  if (row.has_students === true) return state("students");
  if (await hasRegistrationRequests(client, fromId, inTx)) return state("requests");
  return state("ready");
}

export type InviteTarget = { id: number; name: string };

export async function findHalaqahByTeacherInvite(code: string): Promise<InviteTarget | null> {
  const rows = await db().sql`SELECT id, name FROM halaqahs WHERE teacher_invite_code = ${code}`;
  return rows[0] ? { id: Number(rows[0].id), name: String(rows[0].name ?? "") } : null;
}

/** معاينة بلا كتابة — القرار النهائي داخل moveTeacherToHalaqah تحت القفل */
export async function previewMove(teacherId: number, targetId: number): Promise<MoveState> {
  return (await moveState(db().pool as unknown as Queryable, teacherId, targetId, false)).state;
}

export async function moveTeacherToHalaqah(
  teacherId: number,
  code: string,
): Promise<{ state: "invalid" } | { state: MoveState; halaqahName: string }> {
  const client = await db().pool.connect();
  try {
    await client.query("BEGIN");
    // قفل الحلقتين بترتيب ثابت: إضافة طالب أو معلّم للحلقة القديمة تنتظر حتى ينتهي الانتقال
    await client.query(
      `SELECT id FROM halaqahs
       WHERE teacher_invite_code = $2 OR id = (SELECT halaqah_id FROM teachers WHERE id = $1)
       ORDER BY id FOR UPDATE`,
      [teacherId, code],
    );
    const found = await client.query("SELECT id, name FROM halaqahs WHERE teacher_invite_code = $1", [code]);
    const target = found.rows[0] as { id: unknown; name: unknown } | undefined;
    if (!target) {
      await client.query("ROLLBACK");
      return { state: "invalid" };
    }
    const targetId = Number(target.id);
    const halaqahName = String(target.name ?? "");
    const { state, fromId } = await moveState(client, teacherId, targetId, true);
    if (state !== "ready") {
      await client.query("ROLLBACK");
      return { state, halaqahName };
    }

    // halaqah_id = المصدر المفحوص: انتقالان متزامنان لا يكتب ثانيهما فوق الأول
    const moved = await client.query(
      "UPDATE teachers SET halaqah_id = $1, role = 'assistant' WHERE id = $2 AND halaqah_id = $3 RETURNING id",
      [targetId, teacherId, fromId],
    );
    if (moved.rows.length === 0) throw new Error("teacher-move: teacher changed halaqah concurrently");
    await client.query(
      "UPDATE memberships SET role = 'assistant', halaqah_id = $1 WHERE legacy_kind = 'teacher' AND legacy_id = $2",
      [targetId, String(teacherId)],
    );
    // رابطا الحلقة المتروكة لا يُدخلان أحداً لحلقة بلا مشرف
    await client.query("UPDATE halaqahs SET invite_code = $1, teacher_invite_code = $2 WHERE id = $3", [
      randomBytes(5).toString("hex"),
      randomBytes(5).toString("hex"),
      fromId,
    ]);
    await client.query("COMMIT");
    return { state: "ready", halaqahName };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
