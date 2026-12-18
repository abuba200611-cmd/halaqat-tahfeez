import { logSecurityEvent } from "@/lib/audit-log";
import { errorResponse } from "@/lib/error-response";
import { logTeamEvent } from "@/lib/team/events-db";
import { promoteToSupervisor } from "@/lib/team/team-db";
import { parseTeacherId, teamGuard } from "../_guard";

/** ترقية معلّم إلى مشرف (FR-071–072): السقف والتزامن بقفل الحلقة داخل promoteToSupervisor، والدور يتزامن في teachers وmemberships */
export async function POST(request: Request) {
  const guard = await teamGuard("team.manage", true);
  if (guard.denied) return guard.denied;
  const { teacher } = guard;

  try {
    const body = (await request.json()) as { teacherId?: unknown };
    const targetId = parseTeacherId(body.teacherId);
    if (targetId === null) return Response.json({ error: "طلب غير صحيح" }, { status: 400 });

    const result = await promoteToSupervisor(teacher.halaqahId, teacher.id, targetId);
    if (!result.ok) return Response.json({ error: result.error, code: result.code }, { status: result.status });

    await logTeamEvent({
      halaqahId: teacher.halaqahId,
      actorTeacherId: teacher.id,
      kind: "supervisor.promote",
      subjectKind: "teacher",
      subjectId: targetId,
    });
    await logSecurityEvent({
      event: "team.supervisor_promote",
      actorKind: "teacher",
      actorId: teacher.id,
      details: { halaqahId: teacher.halaqahId, teacherId: targetId },
    });
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse("team:promote", error);
  }
}
