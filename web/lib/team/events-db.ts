import "server-only";

import { db } from "@/lib/db";
import { sanitizeAuditDetails } from "@/lib/audit-log-entry";
import { isMissingSchemaError } from "@/lib/db-missing";

/*
  سجل الفريق الذي يراه المشرف (FR-027، FR-067، FR-076). detail بلا بيانات شخصية: معرّفات ومفاتيح فقط،
  وتمرّ على sanitizeAuditDetails نفسها (تسقط المفاتيح الحسّاسة). الكتابة لا ترمي أبداً.
*/

export const TEAM_EVENT_KINDS = [
  "permission.grant",
  "permission.revoke",
  "supervisor.promote",
  "supervisor.demote",
  "feature.enable",
  "feature.disable",
  "account.parent_create",
  "account.parent_reset",
  "account.parent_link",
  "account.student_create",
  "registration.accept",
  "registration.reject",
] as const;

export type TeamEventKind = (typeof TEAM_EVENT_KINDS)[number];
export type TeamSubjectKind = "teacher" | "student" | "parent" | "feature";

export type TeamEventInput = {
  halaqahId: number;
  actorTeacherId: number | null;
  kind: TeamEventKind;
  subjectKind?: TeamSubjectKind;
  subjectId?: string | number;
  detail?: Record<string, unknown>;
};

export type TeamEventRow = {
  id: string;
  kind: string;
  actorName: string | null;
  subjectLabel: string | null;
  detail: Record<string, unknown>;
  createdAt: string;
};

export async function logTeamEvent(e: TeamEventInput): Promise<void> {
  try {
    const detail = JSON.stringify(sanitizeAuditDetails(e.detail ?? {}));
    await db().sql`
      INSERT INTO halaqah_team_events (halaqah_id, actor_teacher_id, kind, subject_kind, subject_id, detail)
      VALUES (${e.halaqahId}, ${e.actorTeacherId}, ${e.kind}, ${e.subjectKind ?? null},
              ${e.subjectId === undefined ? null : String(e.subjectId)}, ${detail}::jsonb)
    `;
  } catch (error) {
    if (!isMissingSchemaError(error)) console.error("team-events: failed to record", e.kind, error);
  }
}

/** تسمية الهدف: معلّم باسمه، طالب بمعرّف مختصر بلا اسم (FR-052)، غير ذلك بمفتاحه */
function subjectLabel(kind: unknown, id: unknown, teacherName: unknown): string | null {
  if (id === null || id === undefined) return null;
  if (kind === "teacher" && typeof teacherName === "string" && teacherName !== "") return teacherName;
  if (kind === "student") return `طالب ${String(id).slice(0, 6)}`;
  return String(id);
}

export async function listTeamEvents(halaqahId: number, limit = 100): Promise<TeamEventRow[]> {
  const capped = Math.min(Math.max(Math.trunc(limit) || 100, 1), 200);
  try {
    const rows = (await db().sql`
      SELECT e.id, e.kind, e.subject_kind, e.subject_id, e.detail, e.created_at,
             a.teacher_name AS actor_name, st.teacher_name AS subject_teacher_name
      FROM halaqah_team_events e
      LEFT JOIN teachers a ON a.id = e.actor_teacher_id
      LEFT JOIN teachers st ON e.subject_kind = 'teacher' AND st.id::text = e.subject_id
      WHERE e.halaqah_id = ${halaqahId}
      ORDER BY e.created_at DESC, e.id DESC
      LIMIT ${capped}
    `) as Record<string, unknown>[];
    return rows.map((row) => ({
      id: String(row.id),
      kind: String(row.kind),
      actorName: typeof row.actor_name === "string" && row.actor_name !== "" ? row.actor_name : null,
      subjectLabel: subjectLabel(row.subject_kind, row.subject_id, row.subject_teacher_name),
      detail: (row.detail ?? {}) as Record<string, unknown>,
      createdAt: new Date(row.created_at as string).toISOString(),
    }));
  } catch (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }
}
