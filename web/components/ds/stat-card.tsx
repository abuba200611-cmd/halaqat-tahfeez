import type { ReactNode } from "react";
import { deltaLabel } from "@/lib/today-tasks";
import { SurfaceCard } from "./surface-card";

/** سطر الفرق عن الأسبوع الماضي: يُخفى بلا قيمة، والموجب بلون النجاح */
export function DeltaFoot({ delta }: { delta: number | null | undefined }) {
  const label = deltaLabel(delta);
  if (!label) return <span />;
  return <span className={label.positive ? "font-semibold text-success" : ""}>{label.text}</span>;
}

/** بطاقة إحصائية: عنوان، رقم كبير (value جاهز التنسيق)، شريط تقدّم اختياري (meter 0–100)، وسطر صغير من الطرفين */
export function StatCard({
  label,
  value,
  meter,
  foot,
}: {
  label: string;
  value: ReactNode;
  meter?: number;
  foot?: ReactNode;
}) {
  return (
    <SurfaceCard className="px-4 py-3.5">
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className="tabular mt-1 text-[28px] font-bold leading-tight">{value}</p>
      {meter !== undefined && (
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-md bg-muted" aria-hidden="true">
          <div
            className="h-full rounded-md bg-accent-ink"
            style={{ width: `${Math.max(0, Math.min(100, meter))}%`, transition: "width 600ms ease" }}
          />
        </div>
      )}
      {foot !== undefined && (
        <p className="tabular mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">{foot}</p>
      )}
    </SurfaceCard>
  );
}
