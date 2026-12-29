"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { EmptyState, Skeleton, SurfaceCard } from "@/components/ds";
import { ChevronLeftIcon } from "@/components/icons";
import type { Productivity } from "@/lib/productivity";

type Kind = Productivity["kind"];
type Query = { kind: Kind; date: string | null };
const KINDS: { kind: Kind; label: string }[] = [
  { kind: "month", label: "شهر" },
  { kind: "week", label: "أسبوع" },
];

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const ARROW = `ink-press flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border bg-surface disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS}`;
const NUMBER = "tabular px-2 py-3 text-center";

const num = (n: number) => n.toLocaleString("en");

export function ProductivityTable() {
  const [query, setQuery] = useState<Query>({ kind: "month", date: null });
  const [data, setData] = useState<Productivity | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "denied" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ period: query.kind });
    if (query.date) params.set("date", query.date);
    fetch(`/api/halaqah/productivity?${params}`)
      .then(async (res) => {
        const body = res.ok ? ((await res.json()) as Productivity) : null;
        if (cancelled) return;
        if (!body) return setState(res.status === 401 || res.status === 403 ? "denied" : "error");
        setData(body);
        setState("ready");
      })
      .catch(() => {
        if (!cancelled) setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [query]);

  function go(next: Query) {
    setState("loading");
    setQuery(next);
  }

  if (state === "denied") {
    return (
      <EmptyState
        title="الإنتاجية لمشرف الحلقة فقط"
        action={
          <Link href="/more" className="inline-flex min-h-11 items-center text-sm font-medium text-accent-ink">
            العودة إلى «المزيد»
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <div role="group" aria-label="نوع الفترة" className="grid grid-cols-2 gap-2">
        {KINDS.map(({ kind, label }) => (
          <button
            key={kind}
            type="button"
            aria-pressed={query.kind === kind}
            onClick={() => query.kind !== kind && go({ kind, date: null })}
            className={`ink-press min-h-11 cursor-pointer rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors duration-200 ${FOCUS} ${
              query.kind === kind
                ? "border-accent bg-accent-soft text-accent-ink"
                : "border-border bg-surface text-foreground hover:bg-muted"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {data && data.kind === query.kind && (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="الفترة السابقة"
            disabled={state === "loading" || !data.prev}
            onClick={() => go({ kind: query.kind, date: data.prev })}
            className={ARROW}
          >
            <ChevronLeftIcon size={18} aria-hidden="true" className="rotate-180" />
          </button>
          <p aria-live="polite" className="min-w-0 flex-1 text-center text-base font-semibold">
            {data.label}
          </p>
          <button
            type="button"
            aria-label="الفترة التالية"
            disabled={state === "loading" || !data.next}
            onClick={() => go({ kind: query.kind, date: data.next })}
            className={ARROW}
          >
            <ChevronLeftIcon size={18} aria-hidden="true" />
          </button>
        </div>
      )}

      {state === "loading" && <Skeleton className="h-56" />}
      {state === "error" && <EmptyState title="تعذّر تحميل الإنتاجية" text="تحقّق من الاتصال ثم حدّث الصفحة." />}
      {state === "ready" && data && data.rows.length === 0 && <EmptyState title="لا طلاب في الحلقة بعد." />}

      {state === "ready" && data && data.rows.length > 0 && (
        <SurfaceCard className="overflow-hidden">
          <table className="w-full table-fixed text-base">
            <caption className="sr-only">صفحات الحفظ والمراجعة المعتمدة لكل طالب، {data.label}</caption>
            <thead className="border-b border-border text-[13px] text-muted-foreground">
              <tr>
                <th scope="col" className="w-[40%] px-4 py-3 text-start font-medium">الطالب</th>
                <th scope="col" className="px-2 py-3 font-medium">الحفظ</th>
                <th scope="col" className="px-2 py-3 font-medium">المراجعة</th>
                <th scope="col" className="px-2 py-3 font-medium">المجموع</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.studentId} className={`border-b border-border ${row.totalPages === 0 ? "text-muted-foreground" : ""}`}>
                  <th scope="row" className="px-4 py-3 text-start font-semibold break-words">{row.name}</th>
                  <td className={NUMBER}>{num(row.hifzPages)}</td>
                  <td className={NUMBER}>{num(row.reviewPages)}</td>
                  <td className={`${NUMBER} font-bold`}>{num(row.totalPages)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-accent-soft font-bold text-accent-ink">
              <tr>
                <th scope="row" className="px-4 py-3.5 text-start">الحلقة كلها</th>
                <td className={NUMBER}>{num(data.totals.hifzPages)}</td>
                <td className={NUMBER}>{num(data.totals.reviewPages)}</td>
                <td className={NUMBER}>{num(data.totals.totalPages)}</td>
              </tr>
            </tfoot>
          </table>
        </SurfaceCard>
      )}

      <p className="text-[13px] text-muted-foreground">الأرقام بالصفحات، وتشمل الأوراد المعتمدة فقط.</p>
    </div>
  );
}
