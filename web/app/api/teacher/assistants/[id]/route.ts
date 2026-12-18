import { currentTeacher, unauthorized } from "@/lib/auth";
import { requireSupervisorAction } from "@/lib/team/authz";
import { setAssistantActive } from "@/lib/db";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { logDevAction } from "@/lib/dev-audit";

/**
 * إيقاف مساعد/إعادة تفعيله — مشرف الحلقة فقط، بنمط /api/teacher/settings.
 * الهدف يجب أن يكون مساعداً بنفس حلقة المستدعي حصراً (الحلقة من الجلسة لا
 * من أي مدخل): مشرف آخر — أو المستدعي نفسه — أو معرّف حلقة أخرى كلها 404،
 * فلا يكشف المسار هل المعرّف موجود أصلاً أم لا.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const denied = await requireSupervisorAction(teacher, "team.manage", "إيقاف المساعدين وتفعيلهم متاح لمشرف الحلقة فقط");
  if (denied) return denied;
  // إيقاف حساب هدّام — ممنوع أثناء «عرض كـ»
  const impBlocked = await guardImpersonation();
  if (impBlocked) return impBlocked;

  const { id } = await params;
  const assistantId = Number(id);
  if (!Number.isInteger(assistantId)) {
    return Response.json({ error: "معرّف غير صحيح" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as { active?: unknown };
  if (typeof body.active !== "boolean") {
    return Response.json({ error: "قيمة غير صحيحة" }, { status: 400 });
  }

  const updated = await setAssistantActive(teacher.halaqahId, assistantId, body.active);
  if (!updated) {
    return Response.json({ error: "لا يوجد مساعد بهذا المعرّف في حلقتك" }, { status: 404 });
  }
  await logDevAction(body.active ? "assistant_reactivate" : "assistant_deactivate", "teacher", assistantId, {
    halaqahId: teacher.halaqahId,
    by: `teacher:${teacher.id}`,
  });
  return Response.json({ ok: true });
}
