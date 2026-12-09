import type { ReactNode } from "react";
import { Skeleton, SurfaceCard } from "@/components/ds";

/** ترويسة صفحات لوحة المطوّر: h1 بخط العرض + سطر خافت + إجراء رئيسي اختياري في الطرف (مثل صفحات المعلّم) */
export function DevHeader({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">{title}</h1>
        {sub && <p className="mt-1 text-[13px] text-muted-foreground">{sub}</p>}
      </div>
      {action}
    </header>
  );
}

/** هيكل تحميل لصفحة كاملة: ترويسة + بطاقتان */
export function DevLoading() {
  return (
    <div className="space-y-5" role="status" aria-label="جارٍ التحميل…">
      <Skeleton className="h-16 w-2/3" />
      <Skeleton className="h-28" />
      <Skeleton className="h-40" />
    </div>
  );
}

/** رسالة فشل تحميل بسطح الهوية (alert) */
export function DevLoadError({ children }: { children: ReactNode }) {
  return (
    <SurfaceCard role="alert" className="bg-destructive-soft p-4 text-sm text-destructive">
      {children}
    </SurfaceCard>
  );
}

/** تنبيه خطأ نموذج/إجراء بسطح destructive-soft */
export function DevAlert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-xl bg-destructive-soft px-3 py-2 text-sm text-destructive">
      {children}
    </p>
  );
}
