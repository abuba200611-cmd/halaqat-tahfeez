import "server-only";

import { currentTeacher, unauthorized } from "@/lib/auth";
import type { Teacher } from "@/lib/db";
import { loadHalaqahScope } from "@/lib/halaqah-access-db";
import { permissionScoped } from "@/lib/halaqah-scope";
import { requireFeature } from "@/lib/team/authz";

/*
  حارس مسارات الميزات المكيَّفة للحلقة المستقلة (009، US5: الإحصائيات ولوحة الشرف): جلسة معلّم/مشرف فقط،
  الحلقة من الجلسة، حلقة بصلاحيات فردية فقط (حلقة الجامع الأصلية تبقى على مسارات الجامع بلا تغيير ⇒ 404)،
  وميزة الحلقة مفعّلة (requireFeature ⇒ 403 FEATURE_DISABLED).
*/
export async function guardStandaloneFeature(featureKey: string): Promise<{ teacher: Teacher } | { denied: Response }> {
  const teacher = await currentTeacher();
  if (!teacher) return { denied: unauthorized() };

  const scope = await loadHalaqahScope(teacher.halaqahId);
  if (!scope || !permissionScoped(scope)) {
    return { denied: Response.json({ error: "الميزة غير متاحة لهذه الحلقة", code: "NOT_AVAILABLE" }, { status: 404 }) };
  }
  const disabled = await requireFeature(teacher.halaqahId, featureKey);
  if (disabled) return { denied: disabled };
  return { teacher };
}
