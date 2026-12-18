import "server-only";

import { getHalaqahFeatureStates, loadHalaqahScope, resolveHalaqahFeature } from "@/lib/halaqah-access-db";
import { permissionScoped } from "@/lib/halaqah-scope";
import type { Teacher } from "@/lib/db";
import type { StudentAccount } from "@/lib/types";
import { effectivePermissions } from "./effective-permissions";
import { listGrants, studentHasGrant } from "./grants-db";
import { getPermission } from "./permissions";
import { getSupervisorAction, isEnforcedFor } from "./supervisor-actions";

/*
  نقطة التحقق المركزية (FR-015، FR-023، FR-033، research R6). كل دالة ترجع Response (رفض) أو null (مسموح).
  حلقة الجامع الأصلية (!scoped): تمرير بلا أي تصفية، ولا يُفحص إلا ما كان «للمشرف فقط» اليوم — فلا يتغير سلوكها.
  النطاق والميزات والصلاحيات تُحمَّل مرة لكل كائن معلّم (لكل طلب) ولا تُخزَّن عبر الطلبات (FR-007، FR-066).
  الحلقة تؤخذ من كائن الجلسة حصراً.
*/

export type TeacherAccess = {
  scoped: boolean;
  isSupervisor: boolean;
  permissions: Record<string, boolean>;
  features: Record<string, boolean>;
};

const scopedCache = new WeakMap<object, Promise<boolean>>();
const accessCache = new WeakMap<object, Promise<TeacherAccess>>();

function isScoped(teacher: Teacher): Promise<boolean> {
  let pending = scopedCache.get(teacher);
  if (!pending) {
    pending = loadHalaqahScope(teacher.halaqahId).then((scope) => (scope ? permissionScoped(scope) : false));
    scopedCache.set(teacher, pending);
  }
  return pending;
}

async function buildAccess(teacher: Teacher): Promise<TeacherAccess> {
  const isSupervisor = teacher.role === "supervisor";
  if (!(await isScoped(teacher))) return { scoped: false, isSupervisor, permissions: {}, features: {} };

  const features = await getHalaqahFeatureStates(teacher.halaqahId);
  // المشرف يتجاوز السجل بلا صفوف (FR-030): لا استعلام تجاوزات له
  const rows = isSupervisor ? [] : await listGrants(teacher.halaqahId, "teacher", String(teacher.id));
  const permissions = effectivePermissions({
    subject: "teacher",
    role: isSupervisor ? "supervisor" : "assistant",
    rows,
    features,
  });
  return { scoped: true, isSupervisor, permissions, features };
}

/** صلاحيات المعلّم وميزات حلقته الفعّالة (مخزَّنة لكل كائن معلّم) */
export function loadTeacherAccess(teacher: Teacher): Promise<TeacherAccess> {
  let pending = accessCache.get(teacher);
  if (!pending) {
    pending = buildAccess(teacher);
    accessCache.set(teacher, pending);
  }
  return pending;
}

function deny(error: string, code: string, extra: Record<string, unknown> = {}): Response {
  return Response.json({ error, code, ...extra }, { status: 403 });
}

/** صلاحية معلّم فردية. غير ممنوحة أو مفتاح مجهول ⇒ 403 */
export async function requirePermission(teacher: Teacher, key: string): Promise<Response | null> {
  const access = await loadTeacherAccess(teacher);
  if (!access.scoped) return null;
  if (access.permissions[key] === true) return null;
  const label = getPermission(key)?.labelAr ?? key;
  return deny(`ليست لديك صلاحية «${label}» — اطلبها من مشرف الحلقة`, "PERMISSION_DENIED", { permission: key });
}

/** إجراء «للمشرف فقط» غير القابل للتفويض. `message` يحفظ رسالة المسار الحالية */
export async function requireSupervisorAction(
  teacher: Teacher,
  actionKey: string,
  message = "هذا الإجراء للمشرف فقط",
): Promise<Response | null> {
  const action = getSupervisorAction(actionKey);
  if (!action) return deny(message, "SUPERVISOR_ONLY", { action: actionKey });
  const scoped = await isScoped(teacher);
  if (!isEnforcedFor(action, scoped)) return null;
  if (teacher.role === "supervisor") return null;
  return deny(message, "SUPERVISOR_ONLY", { action: actionKey });
}

/** ميزة الحلقة معطّلة ⇒ 403. حلقة الجامع الأصلية: تمرير (بوابات الجامع القائمة تبقى كما هي) */
export async function requireFeature(halaqahId: number, key: string): Promise<Response | null> {
  const scope = await loadHalaqahScope(halaqahId);
  if (!scope || !permissionScoped(scope)) return null;
  if (await resolveHalaqahFeature(halaqahId, key)) return null;
  return deny("هذه الميزة غير مفعّلة", "FEATURE_DISABLED", { feature: key });
}

/** صلاحية طالب («عريف»): فعّال، غير محذوف، له دخول، وممنوحة الآن — تُفحص عند كل طلب. حلقة الجامع الأصلية ⇒ 403 */
export async function requireStudentPermission(student: StudentAccount, key: string): Promise<Response | null> {
  const def = getPermission(key);
  const scope = await loadHalaqahScope(student.teacherId);
  if (def?.appliesTo.includes("student") && scope && permissionScoped(scope)) {
    if (await studentHasGrant(student.teacherId, student.id, key)) return null;
  }
  return deny("ليست لديك صلاحية لهذا الإجراء", "PERMISSION_DENIED", { permission: key });
}
