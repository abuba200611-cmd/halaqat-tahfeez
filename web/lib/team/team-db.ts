import "server-only";

import { db } from "@/lib/db";
import { isMissingSchemaError } from "@/lib/db-missing";
import { MAX_SUPERVISORS } from "./limits";
import { withHalaqahLock, type TxClient } from "./tx";

/*
  فريق الحلقة: قائمة، ترقية، تخفيض (FR-071–077). كل تغيير بقفل الحلقة (D7). الأحداث (سجل الفريق والأمان)
  يكتبها المسار بعد النجاح (events-db) فلا يُفشل فشلها الطلب.
*/

export type TeamMember = { id: number; name: string; role: "supervisor" | "assistant"; active: boolean };

export type TeamChangeCode =
  | "SUPERVISOR_CAP"
  | "LAST_SUPERVISOR"
  | "NOT_ASSISTANT"
  | "NOT_SUPERVISOR"
  | "TARGET_SUSPENDED"
  | "NOT_FOUND";

export type TeamChange = { ok: true } | { ok: false; status: 404 | 409; code: TeamChangeCode; error: string };

const fail = (status: 404 | 409, code: TeamChangeCode, error: string): TeamChange => ({ ok: false, status, code, error });

/** المشرفون أولاً ثم المعلّمون، كلٌّ بترتيب الإنشاء */
export async function listTeam(halaqahId: number): Promise<TeamMember[]> {
  const rows = (await db().sql`
    SELECT id, teacher_name, role, deactivated_at FROM teachers
    WHERE halaqah_id = ${halaqahId}
    ORDER BY (role = 'supervisor') DESC, id
  `) as Record<string, unknown>[];
  return rows.map((row) => ({
    id: Number(row.id),
    name: String(row.teacher_name ?? ""),
    role: row.role === "supervisor" ? "supervisor" : "assistant",
    active: row.deactivated_at === null || row.deactivated_at === undefined,
  }));
}

async function loadMember(client: TxClient, halaqahId: number, id: number) {
  const res = await client.query("SELECT role, deactivated_at FROM teachers WHERE id = $1 AND halaqah_id = $2", [
    id,
    halaqahId,
  ]);
  return res.rows[0] as { role: string; deactivated_at: unknown } | undefined;
}

async function supervisorCount(client: TxClient, halaqahId: number): Promise<number> {
  const res = await client.query("SELECT count(*)::int AS n FROM teachers WHERE halaqah_id = $1 AND role = 'supervisor'", [
    halaqahId,
  ]);
  return Number(res.rows[0]?.n ?? 0);
}

/** من ينفّذ يجب أن يكون مشرفاً بالحلقة نفسها (دفاع إضافي؛ المسار يفحصه أيضاً) */
async function actorIsSupervisor(client: TxClient, halaqahId: number, actorId: number): Promise<boolean> {
  return (await loadMember(client, halaqahId, actorId))?.role === "supervisor";
}

/** ترقية معلّم فعّال إلى مشرف، تحت سقف المشرفين. لا شيء يُكتب في التجاوزات (المشرف يتجاوز السجل) */
export async function promoteToSupervisor(halaqahId: number, actorId: number, targetId: number): Promise<TeamChange> {
  return withHalaqahLock(halaqahId, async (client) => {
    if (!(await actorIsSupervisor(client, halaqahId, actorId))) return fail(404, "NOT_FOUND", "غير موجود");
    const target = await loadMember(client, halaqahId, targetId);
    if (!target) return fail(404, "NOT_FOUND", "المعلّم غير موجود");
    if (target.role !== "assistant") return fail(409, "NOT_ASSISTANT", "هذا الحساب ليس معلّماً");
    if (target.deactivated_at !== null && target.deactivated_at !== undefined) {
      return fail(409, "TARGET_SUSPENDED", "المعلّم موقوف؛ فعّله أولاً ثم رقّه");
    }
    if ((await supervisorCount(client, halaqahId)) >= MAX_SUPERVISORS) {
      return fail(409, "SUPERVISOR_CAP", "وصلت الحلقة للحد الأقصى من المشرفين");
    }
    await client.query("UPDATE teachers SET role = 'supervisor' WHERE id = $1 AND halaqah_id = $2", [targetId, halaqahId]);
    await client.query("UPDATE memberships SET role = 'supervisor' WHERE legacy_kind = 'teacher' AND legacy_id = $1", [
      String(targetId),
    ]);
    return { ok: true };
  });
}

/**
 * تخفيض مشرف إلى معلّم (ولو النفس) ما دام يبقى مشرف واحد على الأقل. يُبطل جلساته ويمسح تجاوزاته السابقة
 * فيبدأ بمجموعة التدريس الافتراضية (قرار 27). المسح بـSAVEPOINT كي لا يُفسد غياب الجدول الترانزاكشن.
 */
export async function demoteSupervisor(halaqahId: number, actorId: number, targetId: number): Promise<TeamChange> {
  return withHalaqahLock(halaqahId, async (client) => {
    if (!(await actorIsSupervisor(client, halaqahId, actorId))) return fail(404, "NOT_FOUND", "غير موجود");
    const target = await loadMember(client, halaqahId, targetId);
    if (!target) return fail(404, "NOT_FOUND", "المشرف غير موجود");
    if (target.role !== "supervisor") return fail(409, "NOT_SUPERVISOR", "هذا الحساب ليس مشرفاً");
    if ((await supervisorCount(client, halaqahId)) <= 1) return fail(409, "LAST_SUPERVISOR", "لا يمكن تخفيض آخر مشرف");

    await client.query(
      "UPDATE teachers SET role = 'assistant', session_version = session_version + 1 WHERE id = $1 AND halaqah_id = $2",
      [targetId, halaqahId],
    );
    await client.query("SAVEPOINT clear_grants");
    try {
      await client.query(
        "DELETE FROM halaqah_permission_grants WHERE halaqah_id = $1 AND subject_kind = 'teacher' AND subject_id = $2",
        [halaqahId, String(targetId)],
      );
      await client.query("RELEASE SAVEPOINT clear_grants");
    } catch (error) {
      if (!isMissingSchemaError(error)) throw error;
      await client.query("ROLLBACK TO SAVEPOINT clear_grants");
    }
    await client.query("UPDATE memberships SET role = 'assistant' WHERE legacy_kind = 'teacher' AND legacy_id = $1", [
      String(targetId),
    ]);
    return { ok: true };
  });
}
