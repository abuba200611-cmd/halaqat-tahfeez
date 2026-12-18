import { logSecurityEvent } from "@/lib/audit-log";
import { errorResponse } from "@/lib/error-response";
import { logTeamEvent } from "@/lib/team/events-db";
import { setGrant } from "@/lib/team/grants-db";
import { parseTeacherId, teamGuard } from "../../../_guard";

/** منح/سحب صلاحية فردية لمعلّم (FR-019، FR-022، FR-027). المشرف/حلقة أخرى/غير موجود ⇒ 404 موحّد */
export async function PATCH(request: Request, ctx: { params: Promise<{ teacherId: string }> }) {
  const guard = await teamGuard("team.permissions", true);
  if (guard.denied) return guard.denied;
  const { teacher } = guard;

  try {
    const teacherId = parseTeacherId((await ctx.params).teacherId);
    const body = (await request.json()) as { key?: unknown; granted?: unknown };
    if (typeof body.key !== "string" || typeof body.granted !== "boolean") {
      return Response.json({ error: "طلب غير صحيح" }, { status: 400 });
    }
    if (teacherId === null) return Response.json({ error: "المعلّم غير موجود" }, { status: 404 });

    const result = await setGrant(teacher.halaqahId, teacher.id, "teacher", String(teacherId), body.key, body.granted);
    if (!result.ok) return Response.json({ error: result.error, code: result.code }, { status: result.status });

    // الأحداث بعد النجاح؛ لا تُفشل الطلب. معرّفات ومفاتيح فقط (FR-027)
    await logTeamEvent({
      halaqahId: teacher.halaqahId,
      actorTeacherId: teacher.id,
      kind: body.granted ? "permission.grant" : "permission.revoke",
      subjectKind: "teacher",
      subjectId: teacherId,
      detail: { permission: body.key },
    });
    await logSecurityEvent({
      event: "team.permission_change",
      actorKind: "teacher",
      actorId: teacher.id,
      details: { halaqahId: teacher.halaqahId, teacherId, permission: body.key, granted: body.granted },
    });
    return Response.json({ ok: true, granted: body.granted });
  } catch (error) {
    return errorResponse("team:permissions", error);
  }
}
