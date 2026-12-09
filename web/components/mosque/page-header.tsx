import type { ReactNode } from "react";

/** رأس صفحة المشرف: h1 بخط العرض + سطر خافت + إجراء رئيسي في النهاية (يُخفى عند الطباعة) */
export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
      <div className="min-w-0">
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">{title}</h1>
        {subtitle && <p className="mt-1 text-[13px] text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}
