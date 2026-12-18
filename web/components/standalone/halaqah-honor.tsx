"use client";

import { useEffect, useState } from "react";
import { EmptyState, SurfaceCard, Skeleton } from "@/components/ds";
import { PERIOD_CHOICES, periodLabel } from "@/lib/mosque/report-periods";
import type { StandaloneHonor } from "@/lib/standalone-honor";

const MEDALS = ["🥇", "🥈", "🥉"];
const CHOICES = PERIOD_CHOICES.filter((choice) => choice.value !== "custom");
const num = (n: number) => n.toLocaleString("en");

/*
  لوحة الشرف لحلقتي (009، US5): ترتيب طلاب هذه الحلقة فقط، بقائمة بطاقات تناسب الجوال (بلا تمرير أفقي).
  بلا معلّمين ولا فارس ولا لوحة المتميزين. الميزة المطفأة تُعرض رسالة لا بيانات.
*/
export function HalaqahHonor() {
  const [period, setPeriod] = useState("this_week");
  const [data, setData] = useState<StandaloneHonor | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "disabled" | "error">("loading");

  useEffect(() => {
    let alive = true;
    fetch(`/api/teacher/honor?period=${period}`)
      .then(async (res) => {
        if (!alive) return;
        if (res.status === 403 || res.status === 404) return setState("disabled");
        if (!res.ok) return setState("error");
        setData((await res.json()) as StandaloneHonor);
        setState("ready");
      })
      .catch(() => alive && setState("error"));
    return () => {
      alive = false;
    };
  }, [period]);

  return (
    <div className="space-y-4">
      <label className="block text-[13px] font-medium text-muted-foreground">
        الفترة
        <select
          value={period}
          onChange={(e) => {
            setState("loading");
            setPeriod(e.target.value);
          }}
          className="mt-1 block min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground sm:w-56"
        >
          {CHOICES.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
      </label>

      {state === "loading" ? (
        <div className="space-y-2" aria-busy="true" aria-label="جارٍ التحميل">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : state === "disabled" ? (
        <EmptyState title="لوحة الشرف غير مفعّلة من «مميزات حلقتي»." />
      ) : state === "error" || !data ? (
        <EmptyState title="تعذّر تحميل اللوحة، حاول مرة أخرى." />
      ) : data.students.length === 0 ? (
        <EmptyState title="لا طلاب نشطون لترتيبهم في هذه الفترة." />
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {periodLabel(data.period)} · أفضل {num(data.students.length)} من {num(data.rankedStudents)} طالب
          </p>
          <ol className="space-y-2">
            {data.students.map((row) => (
              <li key={`${row.rank}-${row.name}`}>
                <SurfaceCard className="flex items-center gap-3 px-4 py-3">
                  <span className="tabular w-8 shrink-0 text-center text-lg font-bold" aria-label={`الترتيب ${row.rank}`}>
                    {row.rank <= 3 ? MEDALS[row.rank - 1] : row.rank}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{row.name}</p>
                    <p className="tabular text-xs text-muted-foreground">
                      حضور {row.attendanceRate === null ? "لا بيانات" : `${num(Math.round(row.attendanceRate))}٪`} · تتابع {num(row.streak)} يوم
                    </p>
                  </div>
                  <span className="tabular shrink-0 text-xl font-bold text-accent-ink">{num(row.score)}</span>
                </SurfaceCard>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
