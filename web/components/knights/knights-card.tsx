"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";

/*
  بطاقة «فارس الأسبوع والشهر» في رئيسية المعلّم (FR-114) بجانب «نجوم الأسبوع».
  تجلب /api/halaqah/knights؛ أي رفض (الميزة مطفأة، حلقة جامع، بلا صلاحية) ⇒ لا تُرسم شيئاً.
  للمشرف والمعلّم فقط: الواجهة لا تصل للطالب/الولي أصلاً (لا مسار لهما).
*/

type Knight = { studentName: string; score: number; hifzPages: number; reviewPages: number; activeDays: number };
type KnightPeriod = { periodStart: string; periodEnd: string; knights: Knight[]; closed: boolean };
type Overview = { current: { week: KnightPeriod | null; month: KnightPeriod | null } };

const num = (n: number) => n.toLocaleString("en");

export function KnightLine({ label, period }: { label: string; period: KnightPeriod | null }) {
  return (
    <li className="border-border py-3 not-first:border-t">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span>{label}</span>
        {period && !period.closed ? (
          <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">مؤقت</span>
            <span className="text-[11px] text-muted-foreground/90">يثبت بعد ٣ أيام من نهاية الفترة</span>
          </span>
        ) : null}
      </p>
      {period && period.knights.length > 0 ? (
        <ul className="mt-1 space-y-1.5">
          {period.knights.map((k) => (
            <li key={k.studentName} className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate font-medium">{k.studentName}</span>
              <span className="tabular font-bold">{num(k.score)}</span>
              <small className="tabular shrink-0 text-xs text-muted-foreground">
                حفظ {num(k.hifzPages)} · مراجعة {num(k.reviewPages)}
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">لا فارس بعد — لا ورد معتمد في هذه الفترة.</p>
      )}
    </li>
  );
}

export function KnightsCard() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "hidden">("loading");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/halaqah/knights")
      .then((r) => (r.ok ? (r.json() as Promise<Overview>) : null))
      .catch(() => null)
      .then((data) => {
        if (cancelled) return;
        setOverview(data);
        setState(data ? "ready" : "hidden");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === "hidden") return null;
  if (state === "loading" || !overview) return <Skeleton className="h-44" />;

  return (
    <section aria-labelledby="knights-title">
      <SectionTitle id="knights-title">فارس الأسبوع والشهر</SectionTitle>
      <SurfaceCard className="px-4 py-1">
        <ul>
          <KnightLine label="فارس الأسبوع الماضي" period={overview.current.week} />
          <KnightLine label="فارس الشهر الماضي" period={overview.current.month} />
        </ul>
        <div className="border-t border-border py-3 text-center">
          <Link href="/knights" className="text-sm font-medium text-accent-ink">
            لوحة المتميزين والسجل
          </Link>
        </div>
      </SurfaceCard>
    </section>
  );
}
