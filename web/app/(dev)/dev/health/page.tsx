"use client";

import { EmptyState, SectionTitle, SurfaceCard } from "@/components/ds";
import { DevHeader, DevLoadError, DevLoading } from "@/components/dev/parts";
import { useApi } from "@/components/mosque/use-api";

type Health = {
  dbSize: string;
  rateLimits: { key: string; total: number }[];
  tableSizes: { table: string; size: string }[];
  errors: { id: number; at: string; scope: string; message: string }[];
};

export default function DevHealthPage() {
  const { data, loading, status } = useApi<Health>("/api/dev/health");

  if (loading) return <DevLoading />;
  if (!data) {
    return (
      <DevLoadError>{status === 401 ? "الجلسة انتهت — سجّل الدخول من جديد." : "تعذّر التحميل."}</DevLoadError>
    );
  }

  return (
    <div className="space-y-5">
      <DevHeader title="الصحة" sub={
          <>
            حجم القاعدة: <bdi dir="ltr" className="tabular">{data.dbSize}</bdi>
          </>
        } />

      <section aria-labelledby="health-errors">
        <SectionTitle id="health-errors">أحدث أخطاء الخادم (١٠٠)</SectionTitle>
        {data.errors.length === 0 ? (
          <EmptyState title="لا أخطاء مسجّلة — السجل يبدأ من المسرى المزوَّد (أوراد/حضور/تلاوات/توزيع/انضمام)." />
        ) : (
          <SurfaceCard>
            <ul className="divide-y divide-border">
              {data.errors.map((e) => (
                <li key={e.id} className="px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="tabular">{e.at.slice(0, 16).replace("T", " ")}</span>
                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono" dir="ltr">
                      {e.scope}
                    </span>
                  </div>
                  <p className="mt-1 break-words">{e.message}</p>
                </li>
              ))}
            </ul>
          </SurfaceCard>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-labelledby="health-rate">
          <SectionTitle id="health-rate">الأكثر استهلاكاً لحدود المعدل اليوم</SectionTitle>
          {data.rateLimits.length === 0 ? (
            <EmptyState title="لا استهلاك اليوم." />
          ) : (
            <SurfaceCard>
              <ul className="divide-y divide-border text-sm">
                {data.rateLimits.map((r) => (
                  <li key={r.key} className="flex min-h-12 items-center justify-between gap-2 px-4 py-2">
                    <span className="min-w-0 truncate font-mono text-xs" dir="ltr">
                      {r.key}
                    </span>
                    <span className="tabular font-semibold">{r.total}</span>
                  </li>
                ))}
              </ul>
            </SurfaceCard>
          )}
        </section>

        <section aria-labelledby="health-tables">
          <SectionTitle id="health-tables">أكبر الجداول (١٥)</SectionTitle>
          <SurfaceCard>
            <ul className="divide-y divide-border text-sm">
              {data.tableSizes.map((t) => (
                <li key={t.table} className="flex min-h-12 items-center justify-between gap-2 px-4 py-2">
                  <span className="min-w-0 truncate font-mono text-xs" dir="ltr">
                    {t.table}
                  </span>
                  <bdi dir="ltr" className="tabular shrink-0 font-semibold">{t.size}</bdi>
                </li>
              ))}
            </ul>
          </SurfaceCard>
        </section>
      </div>
    </div>
  );
}
