"use client";

import { useEffect, useState } from "react";
import { EmptyState, Skeleton, StatCard } from "@/components/ds";

type StatsData = {
  halaqahName: string;
  stats: { activeStudents: number; totalPages: number; avgPages: number; avgMastery: number };
};

const num = (n: number) => n.toLocaleString("en");

/*
  إحصائيات حلقتي (009، FR-044): أربعة أرقام من طلاب هذه الحلقة وحدها. الميزة المطفأة تُعرض رسالة لا بيانات.
*/
export function HalaqahStats() {
  const [data, setData] = useState<StatsData | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "disabled" | "error">("loading");

  useEffect(() => {
    let alive = true;
    fetch("/api/teacher/stats")
      .then(async (res) => {
        if (!alive) return;
        if (res.status === 403 || res.status === 404) return setState("disabled");
        if (!res.ok) return setState("error");
        setData((await res.json()) as StatsData);
        setState("ready");
      })
      .catch(() => alive && setState("error"));
    return () => {
      alive = false;
    };
  }, []);

  if (state === "loading") {
    return (
      <div className="grid grid-cols-2 gap-3" aria-busy="true" aria-label="جارٍ التحميل">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    );
  }
  if (state === "disabled") return <EmptyState title="إحصائيات الحلقة غير مفعّلة من «مميزات حلقتي»." />;
  if (state === "error" || !data) return <EmptyState title="تعذّر تحميل الإحصائيات، حاول مرة أخرى." />;
  if (data.stats.activeStudents === 0) return <EmptyState title="لا طلاب نشطون في الحلقة بعد." />;

  const { stats } = data;
  return (
    <div className="grid grid-cols-2 gap-3">
      <StatCard label="الطلاب النشطون" value={num(stats.activeStudents)} />
      <StatCard label="مجموع الصفحات المحفوظة" value={num(stats.totalPages)} />
      <StatCard label="متوسط الصفحات لكل طالب" value={num(stats.avgPages)} />
      <StatCard label="متوسط الإتقان" value={`${num(stats.avgMastery)}٪`} meter={stats.avgMastery} />
    </div>
  );
}
