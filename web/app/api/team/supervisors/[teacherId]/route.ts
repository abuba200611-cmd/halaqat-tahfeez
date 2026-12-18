import { logSecurityEvent } from "@/lib/audit-log";
import { errorResponse } from "@/lib/error-response";
import { logTeamEvent } from "@/lib/team/events-db";
import { demoteSupervisor } from "@/lib/team/team-db";
import { parseTeacherId, teamGuard } from "../../_guard";

/**
 * تخفيض مشرف إلى معلّم (FR-074–076). آخر مشرف مرفوض. داخل demoteSupervisor وفي ترانزاكشن واحدة: الدور في teachers
 * وmemberships، session_version+1 (يُبطل جلساته)، ومسح تجاوزاته فيبدأ بمجموعة التدريس الافتراضية (قرار 27).
 */
export async function DELETE(_request: Request, ctx: { params: Promise<{ teacherId: string }> }) {
  const guard = await teamGuard("team.manage", true);
  if (guard.denied) return guard.denied;
  const { teacher } = guard;

  try {
    const targetId = parseTeacherId((await ctx.params).teacherId);
    if (targetId === null) return Response.json({ error: "المشرف غير موجود" }, { status: 404 });

    const result = await demoteSupervisor(teacher.halaqahId, teacher.id, targetId);
    if (!result.ok) return Response.json({ error: result.error, code: result.code }, { status: result.status });

    await logTeamEvent({
      halaqahId: teacher.halaqahId,
      actorTeacherId: teacher.id,
      kind: "supervisor.demote",
      subjectKind: "teacher",
      subjectId: targetId,
    });
    await logSecurityEvent({
      event: "team.supervisor_demote",
      actorKind: "teacher",
      actorId: teacher.id,
      details: { halaqahId: teacher.halaqahId, teacherId: targetId },
    });
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse("team:demote", error);
  }
}
