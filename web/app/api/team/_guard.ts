import { currentTeacher, unauthorized } from "@/lib/auth";
import type { Teacher } from "@/lib/db";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { loadTeacherAccess, requireSupervisorAction } from "@/lib/team/authz";

/*
  مقدّمة مسارات /api/team/** (contracts/team-api.md): جلسة معلّم ← إجراء «للمشرف فقط» غير قابل للتفويض ←
  حلقة permissionScoped فقط (الجامع الأصلي ⇒ 404 موحّد) ← للكتابة: «عرض كـ» محظور + حدّ معدّل team:<teacherId> 120/ساعة.
  CSRF مركزي في الوسيط. الحلقة من الجلسة حصراً.
*/

export type TeamGuard = { teacher: Teacher; denied: null } | { teacher: null; denied: Response };

export async function teamGuard(action: "team.permissions" | "team.manage", write: boolean): Promise<TeamGuard> {
  const teacher = await currentTeacher();
  if (!teacher) return { teacher: null, denied: unauthorized() };

  const refused = await requireSupervisorAction(teacher, action, "إدارة الفريق متاحة لمشرف الحلقة فقط");
  if (refused) return { teacher: null, denied: refused };

  const access = await loadTeacherAccess(teacher);
  if (!access.scoped) return { teacher: null, denied: Response.json({ error: "غير موجود" }, { status: 404 }) };

  if (write) {
    const impBlocked = await guardImpersonation();
    if (impBlocked) return { teacher: null, denied: impBlocked };
    if (!(await checkRateLimit(`team:${teacher.id}`, 120, 3600))) return { teacher: null, denied: rateLimited() };
  }
  return { teacher, denied: null };
}

/** معرّف معلّم من مسار/جسم؛ غير صحيح ⇒ null */
export function parseTeacherId(value: unknown): number | null {
  const n = typeof value === "string" && /^\d{1,9}$/.test(value) ? Number(value) : typeof value === "number" ? value : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
}
