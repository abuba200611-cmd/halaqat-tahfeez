import { currentTeacher, unauthorized } from "@/lib/auth";
import { requireSupervisorAction } from "@/lib/team/authz";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { listHalaqahStudentParents, unlinkParentFromStudent } from "@/lib/parent-db";

/** "ab***@gmail.com" — يكفي المشرف ليميّز الولي دون كشف بريده كاملاً (اسم الدخول لا يُقنَّع: يضعه المشرف نفسه) */
function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  return `${local.slice(0, 2)}***@${domain}`;
}

/** أولياء أمور طلاب حلقة المعلّم مجمّعين بمعرّف الطالب (الاسم + اسم الدخول أو بريد مقنَّع؛ البريد الوهمي لا يظهر أبداً) */
export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  const grouped = await listHalaqahStudentParents(teacher.halaqahId);
  const parents: Record<string, { parentId: number; name: string; login: string; loginKind: "username" | "email" }[]> = {};
  for (const [studentId, list] of Object.entries(grouped)) {
    parents[studentId] = list.map((p) => ({
      parentId: p.parentId,
      name: p.name,
      login: p.loginKind === "email" ? maskEmail(p.login) : p.login,
      loginKind: p.loginKind,
    }));
  }
  return Response.json({ parents, canUnlink: teacher.role === "supervisor" });
}

/** فكّ ربط ولي بطالب — لمشرف الحلقة فقط، ومحصور بحلقته */
export async function DELETE(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const denied = await requireSupervisorAction(teacher, "accounts.parent_unlink", "فكّ الربط لمشرف الحلقة فقط");
  if (denied) return denied;

  // فكّ ربط ولي = تغيير بيانات — ممنوع أثناء «عرض كـ»
  const impBlocked = await guardImpersonation();
  if (impBlocked) return impBlocked;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const studentId = String(body.studentId ?? "").trim();
  const parentId = Number(body.parentId);
  if (!studentId || !Number.isInteger(parentId)) {
    return Response.json({ error: "بيانات ناقصة" }, { status: 400 });
  }

  const removed = await unlinkParentFromStudent(teacher.halaqahId, studentId, parentId);
  if (!removed) return Response.json({ error: "الربط غير موجود" }, { status: 404 });
  return Response.json({ ok: true });
}
