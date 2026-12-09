"use client";

import { refreshSharedJson, useSharedJson } from "./use-shared-json";

const NEW_WARDS_URL = "/api/wards?new=1";

/** يحدّث الوسم فوراً بعد تغيير حالة ورد (اعتماد/إعادة) بدل انتظار نصف دقيقة */
export function refreshNewWardBadge(): void {
  refreshSharedJson(NEW_WARDS_URL);
}

/**
 * وسم عدد الأوراد الجديدة بجانب رابط «الوارد». نسخ الوسم المركّبة بنفس
 * الصفحة (السايدبار + الشريط العلوي) تتشارك جلباً و Refresh واحداً كل
 * نصف دقيقة عبر useSharedJson — فلا تتضاعف الطلبات بعدد النسخ.
 */
export function NewWardBadge() {
  const data = useSharedJson<{ newCount?: number }>(NEW_WARDS_URL, 30000);
  const count = data?.newCount ?? 0;

  if (count === 0) return null;
  return (
    <span className="tabular inline-flex min-w-5 items-center justify-center rounded-full bg-accent px-1.5 py-0.5 text-xs font-semibold text-on-primary">
      {count}
    </span>
  );
}
