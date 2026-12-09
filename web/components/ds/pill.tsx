import type { ReactNode } from "react";

export type PillTone = "default" | "ok";

/** رقاقة حالة صغيرة: default = لون التمييز، ok = نجاح */
export function Pill({ children, tone = "default" }: { children: ReactNode; tone?: PillTone }) {
  return (
    <span
      className={`tabular shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${
        tone === "ok" ? "bg-success-soft text-success" : "bg-accent-soft text-accent-ink"
      }`}
    >
      {children}
    </span>
  );
}

/** هيكل تحميل بحجم الرقاقة */
export function PillSkeleton() {
  return <span className="h-6 w-14 shrink-0 animate-pulse rounded-full bg-muted" aria-hidden="true" />;
}
