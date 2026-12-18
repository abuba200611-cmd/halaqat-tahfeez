import { logSecurityEvent } from "@/lib/audit-log";
import { errorResponse } from "@/lib/error-response";
import { logTeamEvent } from "@/lib/team/events-db";
import { setGrant } from "@/lib/team/grants-db";
import { teamGuard } from "../../../_guard";

/** معرّف طالب من المسار: نص غير فارغ بطول معقول (معرّفات الطلاب نصوص مولَّدة)؛ غير ذلك ⇒ null */
function parseStudentId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim();
  return id !== "" && id.length <= 64 ? id : null;
}

/**
 * منح/سحب صلاحية «عريف» لطالب (FR-057، FR-063، FR-083). المفاتيح غير المنطبقة على الطالب (اعتماد الأوراد، رؤيتها…) ⇒ 400
 * من سجل الصلاحيات (FR-061/062). السقف ٣ ووجود دخول والإيقاف تُفحص كلها داخل setGrant بقفل الحلقة.
 */
export async function PATCH(request: Request, ctx: { params: Promise<{ studentId: string }> }) {
  const guard = await teamGuard("team.permissions", true);
  if (guard.denied) return guard.denied;
  const { teacher } = guard;

  try {
    const studentId = parseStudentId((await ctx.params).studentId);
    const body = (await request.json().catch(() => null)) as { key?: unknown; granted?: unknown } | null;
    if (!body || typeof body.key !== "string" || typeof body.granted !== "boolean") {
      return Response.json({ error: "طلب غير صحيح" }, { status: 400 });
    }
    if (studentId === null) return Response.json({ error: "الطالب غير موجود" }, { status: 404 });

    const result = await setGrant(teacher.halaqahId, teacher.id, "student", studentId, body.key, body.granted);
    if (!result.ok) return Response.json({ error: result.error, code: result.code }, { status: result.status });

    // الأحداث بعد النجاح؛ لا تُفشل الطلب. معرّفات ومفاتيح فقط — بلا اسم الطالب (FR-052)
    await logTeamEvent({
      halaqahId: teacher.halaqahId,
      actorTeacherId: teacher.id,
      kind: body.granted ? "permission.grant" : "permission.revoke",
      subjectKind: "student",
      subjectId: studentId,
      detail: { permission: body.key },
    });
    await logSecurityEvent({
      event: "team.permission_change",
      actorKind: "teacher",
      actorId: teacher.id,
      details: { halaqahId: teacher.halaqahId, studentId, permission: body.key, granted: body.granted },
    });
    return Response.json({ ok: true, granted: body.granted });
  } catch (error) {
    return errorResponse("team:student-permissions", error);
  }
}
