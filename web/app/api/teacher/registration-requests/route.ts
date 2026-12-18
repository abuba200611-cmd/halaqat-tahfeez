import { currentTeacher, unauthorized } from "@/lib/auth";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { errorResponse } from "@/lib/error-response";
import { loadHalaqahScope } from "@/lib/halaqah-access-db";
import {
  decideRegistrationRequest,
  listRegistrationRequests,
} from "@/lib/halaqah-registration-db";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { requirePermission } from "@/lib/team/authz";
import { logTeamEvent } from "@/lib/team/events-db";
import { emitHalaqahEvent } from "@/lib/webhooks-db";
import { studentCreatedPayload } from "@/lib/webhooks";

/*
  طلبات التسجيل العام (009 US5، FR-045/107): لمن لديه «إدارة الطلاب» (المشرف دائماً). تعمل حتى والتسجيل العام مغلق (الطلبات المعلّقة تبقى قابلة للمعالجة، FR-106).
  القبول ينشئ الطالب بمسار الإضافة نفسه داخل معاملة واحدة (lib/halaqah-registration-db)، ومرة واحدة فقط:
  المعالَج سابقاً ⇒ 409 ALREADY_DECIDED. الحلقة من الجلسة حصراً؛ الحلقة التابعة لجامع ⇒ 404.
  الأقسام: الصلاحية أولاً قبل أي قراءة أو جسم.
*/

async function guard(teacher: NonNullable<Awaited<ReturnType<typeof currentTeacher>>>): Promise<Response | null> {
  const denied = await requirePermission(teacher, "students.manage");
  if (denied) return denied;
  const scope = await loadHalaqahScope(teacher.halaqahId);
  if (!scope) return Response.json({ error: "الحلقة غير موجودة" }, { status: 404 });
  if (scope.mosqueId !== null) return Response.json({ error: "التسجيل العام يتولاه الجامع" }, { status: 404 });
  return null;
}

export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  try {
    const denied = await guard(teacher);
    if (denied) return denied;
    return Response.json({ requests: await listRegistrationRequests(teacher.halaqahId, "pending") });
  } catch (error) {
    return errorResponse("teacher.registration-requests.get", error);
  }
}

export async function PATCH(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const blocked = await guardImpersonation();
  if (blocked) return blocked;
  try {
    const denied = await guard(teacher);
    if (denied) return denied;
    if (!(await checkRateLimit(`registration-decide:${teacher.id}`, 300, 3600))) return rateLimited();

    const body = (await request.json().catch(() => ({}))) as { id?: unknown; decision?: unknown };
    const id = typeof body.id === "number" && Number.isInteger(body.id) && body.id > 0 ? body.id : null;
    const decision = body.decision === "accept" || body.decision === "reject" ? body.decision : null;
    if (id === null || decision === null) return Response.json({ error: "طلب غير صحيح" }, { status: 400 });

    const result = await decideRegistrationRequest({ halaqahId: teacher.halaqahId, requestId: id, decision, teacherId: teacher.id });
    if (!result.ok) {
      if (result.code === "already_decided") {
        return Response.json({ error: "عولج سابقاً", code: "ALREADY_DECIDED" }, { status: 409 });
      }
      return Response.json({ error: "الطلب غير موجود" }, { status: 404 });
    }

    // الآثار الجانبية لا تُفشل الطلب بعد نجاح المعاملة (التسجيلان يبتلعان أخطاءهما)
    await logTeamEvent({
      halaqahId: teacher.halaqahId,
      actorTeacherId: teacher.id,
      kind: decision === "accept" ? "registration.accept" : "registration.reject",
      ...(result.studentId ? { subjectKind: "student" as const, subjectId: result.studentId } : {}),
      detail: { requestId: id },
    });
    if (result.studentId) {
      await emitHalaqahEvent(
        teacher.halaqahId,
        "student.created",
        studentCreatedPayload(teacher.halaqahId, result.studentId, result.name),
      ).catch(() => undefined);
      return Response.json({ ok: true, studentId: result.studentId });
    }
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse("teacher.registration-requests.patch", error);
  }
}
