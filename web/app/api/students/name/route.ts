import { normalizeDisplayName } from "@/lib/account-settings";
import { currentTeacher, unauthorized } from "@/lib/auth";
import { renameStudent } from "@/lib/db";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { errorResponse } from "@/lib/error-response";
import { requireSupervisorAction } from "@/lib/team/authz";

/** تعديل اسم طالب — مشرف الحلقة فقط، والحلقة من جلسته حصراً. الشهادات الصادرة تبقى بالاسم الذي صدرت به */
export async function PATCH(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const denied = await requireSupervisorAction(teacher, "students.rename", "تعديل اسم الطالب متاح لمشرف الحلقة فقط");
  if (denied) return denied;

  const impBlocked = await guardImpersonation();
  if (impBlocked) return impBlocked;

  try {
    const body = (await request.json().catch(() => null)) as { studentId?: unknown; name?: unknown } | null;
    const studentId = typeof body?.studentId === "string" ? body.studentId.trim() : "";
    if (!studentId) return Response.json({ error: "معرّف الطالب مفقود" }, { status: 400 });
    const checked = normalizeDisplayName(body?.name);
    if (!checked.ok) return Response.json({ error: checked.error }, { status: 400 });

    const name = checked.name.replace(/\s+/g, " ");
    if (!(await renameStudent(teacher.halaqahId, studentId, name))) {
      return Response.json({ error: "لم نجد هذا الطالب في حلقتك" }, { status: 404 });
    }
    return Response.json({ ok: true, name });
  } catch (error) {
    return errorResponse("students-name:patch", error);
  }
}
