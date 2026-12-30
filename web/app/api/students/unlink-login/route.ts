import { currentTeacher, unauthorized } from "@/lib/auth";
import { requireSupervisorAction } from "@/lib/team/authz";
import { handleUnlinkExecute, handleUnlinkPreview, type UnlinkScope } from "@/lib/student-login-unlink-route";

/*
  008 — فكّ دخول الطالب ونقله: مشرف الحلقة فقط (المساعد 403). النطاق من الجلسة حصراً.
  GET معاينة قبل التأكيد، POST تنفيذ.
*/

async function scopeOrResponse(): Promise<UnlinkScope | Response> {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const denied = await requireSupervisorAction(teacher, "accounts.student_unlink", "إلغاء دخول الطالب متاح لمشرف الحلقة فقط");
  if (denied) return denied;
  return { halaqahId: teacher.halaqahId, mosqueId: null, actor: { kind: "teacher", id: teacher.id } };
}

export async function GET(request: Request) {
  const scope = await scopeOrResponse();
  if (scope instanceof Response) return scope;
  return handleUnlinkPreview(scope, request);
}

export async function POST(request: Request) {
  const scope = await scopeOrResponse();
  if (scope instanceof Response) return scope;
  return handleUnlinkExecute(scope, request);
}
