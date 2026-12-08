"use client";

import { useCallback, useEffect, useState } from "react";
import { EmptyState, SectionTitle, Skeleton, StatCard } from "@/components/ds";
import { MONTH_NAMES } from "@/lib/schedule";
import { formatScore } from "@/lib/error-grading";

type MonthlyReport = {
  key: string;
  hifzPages: number;
  reviewPages: number;
  activeStudents: number;
  avgScore?: number | null;
};

function monthLabel(key: string): string {
  const [year, month] = key.split("-").map(Number);
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

export default function ReportsPage() {
  const [months, setMonths] = useState<MonthlyReport[] | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/reports/monthly");
      if (res.ok) {
        const data = (await res.json()) as { months?: MonthlyReport[] };
        setMonths(data.months ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <div className="space-y-5">
      <header className="min-w-0">
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">أداء الحلقة الشهري</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          مجموع صفحات الحفظ والمراجعة كل شهر، من كل الطلاب المرتبطين + وارد النظام الداخلي.
        </p>
      </header>

      {loading || !months ? (
        <div className="space-y-3" aria-busy="true" aria-label="جارٍ التحميل">
          <Skeleton className="h-16" />
          <Skeleton className="h-40" />
        </div>
      ) : months.length === 0 ? (
        <EmptyState title="ما فيه ورد مسجّل بعد لعرض تقرير شهري. اربط طلابك بتسجيل الطلاب أولاً." />
      ) : (
        months.map((m) => (
          <section key={m.key} aria-labelledby={`report-${m.key}`}>
            <SectionTitle id={`report-${m.key}`}>{monthLabel(m.key)}</SectionTitle>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <StatCard label="صفحات الحفظ" value={m.hifzPages} />
              <StatCard label="صفحات المراجعة" value={m.reviewPages} />
              <StatCard label="مجموع الصفحات" value={m.hifzPages + m.reviewPages} />
              <StatCard label="طلاب نشطون" value={m.activeStudents} />
              {m.avgScore != null && <StatCard label="متوسط الدرجة" value={formatScore(m.avgScore)} foot="تقييم نقاط الأخطاء" />}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
