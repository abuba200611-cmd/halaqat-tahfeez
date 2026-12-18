import "server-only";

import { currentTeacher, unauthorized } from "@/lib/auth";
import type { Teacher } from "@/lib/db";
import { loadHalaqahScope } from "@/lib/halaqah-access-db";
import { permissionScoped } from "@/lib/halaqah-scope";
import { requireFeature } from "@/lib/team/authz";

/*
  حارس مسارات الفارس واللوحة (FR-119، FR-125، FR-127): جلسة معلّم/مشرف فقط (الطالب وولي الأمر ليس لهما
  جلسة معلّم ⇒ 401، ولا مسار لهما أصلاً)، الحلقة من الجلسة، حلقة permissionScoped فقط (ميزة مستقلة)،
  وميزة `knights` مفعّلة (requireFeature ⇒ 403 FEATURE_DISABLED).
*/
export async function guardKnights(): Promise<{ teacher: Teacher } | { denied: Response }> {
  const teacher = await currentTeacher();
  if (!teacher) return { denied: unauthorized() };

  const scope = await loadHalaqahScope(teacher.halaqahId);
  if (!scope || !permissionScoped(scope)) {
    return { denied: Response.json({ error: "الميزة غير متاحة لهذه الحلقة", code: "NOT_AVAILABLE" }, { status: 404 }) };
  }
  const disabled = await requireFeature(teacher.halaqahId, "knights");
  if (disabled) return { denied: disabled };
  return { teacher };
}
