"use client";

import type { ReactNode } from "react";
import { useTeacherNav } from "@/components/teacher-nav-context";
import { visibleFor } from "@/lib/teacher-nav";

/*
  يُظهر أبناءه فقط إن كانت ميزة الحلقة مفعّلة لهذا المعلّم (FR-024، research R20).
  حلقة الجامع الأصلية (access=null) ⇒ يظهر دائماً كما اليوم. الإخفاء للعرض فقط؛
  الخادم يرفض الاستدعاء المباشر للميزة المعطّلة بنفسه (requireFeature / الحلّال).
*/
export function FeatureGate({ feature, children, fallback = null }: { feature: string; children: ReactNode; fallback?: ReactNode }) {
  const { access } = useTeacherNav();
  return <>{visibleFor({ requires: { feature } }, access) ? children : fallback}</>;
}
