import { currentTeacher, unauthorized } from "@/lib/auth";
import type { Teacher } from "@/lib/db";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { loadTeacherAccess, requireSupervisorAction } from "@/lib/team/authz";

/*
  مقدّمة مسارات إنشاء الحسابات (contracts/accounts-api.md): جلسة معلّم ← «للمشرف فقط» (في الحلقة المستقلة)
  ← «عرض كـ» محظور ← حدّ معدّل accounts:<teacherId> ‏60/ساعة. CSRF مركزي في الوسيط، والحلقة من الجلسة حصراً.
*/

export type AccountsGuard = { teacher: Teacher; denied: null } | { teacher: null; denied: Response };

export async function accountsGuard(
  action: "accounts.parent_create" | "accounts.student_create",
  message: string,
): Promise<AccountsGuard> {
  const teacher = await currentTeacher();
  if (!teacher) return { teacher: null, denied: unauthorized() };

  const refused = await requireSupervisorAction(teacher, action, message);
  if (refused) return { teacher: null, denied: refused };

  const access = await loadTeacherAccess(teacher);
  if (!access.scoped) return { teacher: null, denied: Response.json({ error: "غير موجود" }, { status: 404 }) };

  const impBlocked = await guardImpersonation();
  if (impBlocked) return { teacher: null, denied: impBlocked };

  if (!(await checkRateLimit(`accounts:${teacher.id}`, 60, 3600))) return { teacher: null, denied: rateLimited() };
  return { teacher, denied: null };
}

/** حقل نصي من الجسم (غير النص ⇒ فارغ) */
export function bodyString(body: Record<string, unknown>, key: string): string {
  return typeof body[key] === "string" ? (body[key] as string) : "";
}
