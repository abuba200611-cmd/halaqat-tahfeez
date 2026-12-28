import { currentTeacher, unauthorized } from "@/lib/auth";
import { countNewWards } from "@/lib/db";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { errorResponse } from "@/lib/error-response";
import { requirePermission } from "@/lib/team/authz";
import { countUncheckedOfficerWards, markOfficerWardChecked } from "@/lib/ward-officer-db";

/** «راجعته» على ورد سجّله مسؤول الأوراد. طلب الإعادة يبقى على PATCH /api/wards كأي ورد معتمد */
export async function PATCH(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const denied = await requirePermission(teacher, "wards.review");
  if (denied) return denied;
  const blocked = await guardImpersonation();
  if (blocked) return blocked;
  try {
    const body = (await request.json().catch(() => ({}))) as { id?: unknown };
    const id = Number(body.id);
    if (!Number.isInteger(id) || id < 1) return Response.json({ error: "معرّف الورد مفقود" }, { status: 400 });
    if (!(await markOfficerWardChecked(teacher.halaqahId, id, teacher.id))) {
      return Response.json({ error: "الورد غير موجود" }, { status: 404 });
    }
    const [fresh, officer] = await Promise.all([countNewWards(teacher.halaqahId), countUncheckedOfficerWards(teacher.halaqahId)]);
    return Response.json({ ok: true, newCount: fresh + officer });
  } catch (error) {
    return errorResponse("wards-officer:patch", error);
  }
}
