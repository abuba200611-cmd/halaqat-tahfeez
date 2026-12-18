/*
  نطاق الحلقة — دوال نقية (FR-002، FR-081، قرار D4/D5/D6). لا قاعدة بيانات هنا؛
  الصف يُقرأ في lib/halaqah-access-db.ts لحظة الطلب لا من الجلسة.

  permissionScoped = حلقة بلا جامع (مستقلة) أو «بدأت مستقلة»: انضمت لجامع بعد نشاط حقيقي
  (أوراد معتمدة، صلاحيات، ميزات حلقة، أحداث فريق، أوراد شخصية) فتُوسَم standalone_origin عند
  الربط. حلقة جامع أصلية (أُنشئت بلا ذلك النشاط ثم انضمت) لا تمرّ ويبقى سلوكها بالحرف (FR-033).
*/

import type { RegistryFeature } from "@/lib/mosque/features";

export type HalaqahScopeRow = { mosqueId: number | null; standaloneOrigin: boolean };

/** هل تُفرض على هذه الحلقة الصلاحيات الفردية؟ */
export function permissionScoped(row: HalaqahScopeRow): boolean {
  return row.mosqueId === null || row.standaloneOrigin;
}

/**
 * من أين تُقرأ حالة الميزة لهذه الحلقة؟
 * - "halaqah": من halaqah_features (لا صف = مفعّلة للجاهزة).
 * - "mosque": من إعدادات الجامع كما هي اليوم (الجامع يتولّى، FR-047).
 * - "always": ميزة لا تُفحص لحلقات الجوامع اليوم (gate: standalone_only) فلا حجب.
 * - "off": غير متاحة لهذه الحلقة (soon/deferred/mosque_only لحلقة بلا جامع، أو ميزة مستقلة-فقط لحلقة جامع أصلية).
 */
export type FeatureSource = "halaqah" | "mosque" | "always" | "off";

export function featureSource(row: HalaqahScopeRow, feature: RegistryFeature): FeatureSource {
  if (feature.scope === "standalone") return permissionScoped(row) ? "halaqah" : "off";
  if (row.mosqueId !== null) return feature.standalone.gate === "standalone_only" ? "always" : "mosque";
  return feature.standalone.status === "ready" ? "halaqah" : "off";
}

/**
 * التسمية العربية للدور (FR-081، قرار المالك 30).
 * حلقة ذات صلاحيات فردية: مشرف / معلّم. حلقة جامع أصلية: تحتفظ بتسمياتها الحالية
 * (المشرف «معلّم» والمساعد «معلّم مساعد»). العريف ليس دوراً في teachers.role (يُمنح لطالب).
 */
export function roleLabelAr(role: "supervisor" | "assistant", scoped: boolean, plural = false): string {
  if (scoped) {
    if (role === "supervisor") return plural ? "المشرفون" : "مشرف";
    return plural ? "المعلّمون" : "معلّم";
  }
  if (role === "supervisor") return plural ? "المعلّمون" : "معلّم";
  return plural ? "المعلّمون المساعدون" : "معلّم مساعد";
}
