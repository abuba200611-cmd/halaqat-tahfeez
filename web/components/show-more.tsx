"use client";

import { useState } from "react";

/** حجم الدفعة الافتراضي للقوائم الطويلة (تقسيم من جهة العميل فقط — البيانات كاملة في الذاكرة) */
export const SHOW_MORE_STEP = 30;

/**
 * تقسيم قائمة على دفعات: يُطبَّق بعد البحث/الفلترة، فيبقى البحث شاملاً لكل الصفوف
 * ولا يتحوّل النموذج الطويل إلى صفحة بآلاف البكسلات.
 */
export function useShowMore(total: number, step: number = SHOW_MORE_STEP) {
  const [limit, setLimit] = useState(step);
  return {
    /** عدد الصفوف المعروضة الآن */
    visible: Math.min(limit, total),
    hasMore: total > limit,
    remaining: Math.max(0, total - limit),
    more: () => setLimit((n) => n + step),
  };
}

/** زر «عرض المزيد» — منطقة ضغط ≥44px، يُخفى في الطباعة */
export function ShowMoreButton({
  remaining,
  onClick,
}: {
  remaining: number;
  onClick: () => void;
}) {
  if (remaining <= 0) return null;
  return (
    <div className="no-print border-t border-border p-2">
      <button
        type="button"
        onClick={onClick}
        className="ink-press flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-foreground transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        عرض المزيد <span className="tabular ms-1 text-muted-foreground">(متبقٍّ {remaining.toLocaleString("ar-EG")})</span>
      </button>
    </div>
  );
}
