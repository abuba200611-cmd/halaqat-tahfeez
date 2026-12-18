/*
  حساب الصلاحيات الفعّالة — دالة نقية بلا قاعدة بيانات (FR-019، FR-030، قرار D1/D2).

  القاعدة: effective = override ?? baseline
  - baseline: معلّم ← defaultForTeacher (مجموعة التدريس)، طالب ← defaultForStudent (false).
  - override: صف تجاوز صريح فقط في halaqah_permission_grants (غيابه = baseline).
  - المشرف يملك كل صلاحيات التفويض ضمناً بلا صفوف (FR-030)؛ ميزة معطّلة تُفرض بنقطة التحقق (requireFeature) لا هنا.
  - لغير المشرف: صلاحية requiresFeature ميزتها معطّلة ⇒ false بلا مسّ بقيمتها المخزّنة (تعود بإعادة التفعيل).
  - لا تُحتسب إلا صلاحيات تنطبق على نوع الصاحب؛ وأي صف لمفتاح غير معروف أو لا ينطبق عليه يُتجاهل.
  - registry يُحقن في الاختبار فتظهر مدخلات تجريبية بلا أي تعديل آخر (SC-007).
*/

import { PERMISSIONS, type PermissionDef, type PermissionSubject } from "./permissions";

/** صف تجاوز كما يُقرأ من halaqah_permission_grants */
export type GrantRow = { key: string; granted: boolean };

export type EffectivePermissionsInput = {
  subject: PermissionSubject;
  role: "supervisor" | "assistant" | "student";
  rows: readonly GrantRow[];
  /** مفتاح الميزة ← مفعّلة؟ (غياب المفتاح = معطّلة لغرض requiresFeature) */
  features: Readonly<Record<string, boolean>>;
  registry?: readonly PermissionDef[];
};

export function effectivePermissions(input: EffectivePermissionsInput): Record<string, boolean> {
  const { subject, role, rows, features } = input;
  const registry: readonly PermissionDef[] = input.registry ?? PERMISSIONS;

  const overrides = new Map<string, boolean>();
  for (const row of rows) overrides.set(row.key, row.granted);

  const result: Record<string, boolean> = {};
  for (const permission of registry) {
    if (!permission.appliesTo.includes(subject)) continue;

    if (subject === "teacher" && role === "supervisor") {
      result[permission.key] = true;
      continue;
    }

    if (permission.requiresFeature && features[permission.requiresFeature] !== true) {
      result[permission.key] = false;
      continue;
    }

    const baseline = subject === "teacher" ? permission.defaultForTeacher : permission.defaultForStudent;
    result[permission.key] = overrides.get(permission.key) ?? baseline;
  }
  return result;
}
