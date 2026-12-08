"use client";

import { useEffect, useState } from "react";
import { EmptyState, INK_PRESS, Pill, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { CRITERION_SCORE_MAX, VISIT_STATUS_LABELS } from "@/lib/supervisor-visits";
import type { VisitCriterion, VisitScores } from "@/lib/supervisor-visits";

/*
  B4 — زيارات المشرف التربوي بعين معلّم الحلقة: قراءة فقط للزيارات المنجزة
  لحلقته — الملاحظات والتوصيات ودرجات المعايير والدرجة الكلية. الحلقة من
  جلسة المعلّم حصراً، ولا يظهر شيء قبل إنجاز الزيارة.
*/

type TeacherVisit = {
  id: number;
  halaqahName: string;
  visitorName: string;
  scheduledFor: string;
  visitedAt: string | null;
  overallScore: number | null;
  notes: string;
  recommendations: string;
  scores: VisitScores;
};

type VisitsData = {
  enabled: boolean;
  halaqahName: string;
  criteria?: VisitCriterion[];
  visits: TeacherVisit[];
};

export default function TeacherVisitsPage() {
  const [data, setData] = useState<VisitsData | null>(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/teacher/visits")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("load"))))
      .then((d: VisitsData) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed) return <EmptyState title="تعذّر تحميل الزيارات." />;
  if (!data) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="جارٍ التحميل">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    );
  }
  if (!data.enabled) {
    return <EmptyState title="ميزة زيارات المشرف التربوي غير مفعّلة لجامع حلقتك." />;
  }

  const criteria = data.criteria ?? [];

  return (
    <div className="space-y-5">
      <header className="min-w-0">
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">زيارات المشرف التربوي</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          زيارات منجزة لحلقة «{data.halaqahName}» — يظهر منها الملاحظات والتوصيات والدرجات.
        </p>
      </header>

      <section aria-labelledby="visits-list-title">
        <SectionTitle id="visits-list-title">الزيارات المنجزة</SectionTitle>
        {data.visits.length === 0 ? (
          <EmptyState title="لا زيارات منجزة لحلقتك بعد." />
        ) : (
          <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
            {data.visits.map((visit) => (
              <SurfaceCard key={visit.id} padding="md" className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-base font-semibold leading-tight">{visit.visitorName || "مشرف الزيارة"}</p>
                    <p className="tabular mt-0.5 text-[13px] text-muted-foreground">
                      موعد الزيارة: {visit.scheduledFor}
                      {visit.visitedAt ? ` · أُنجزت: ${visit.visitedAt.slice(0, 10)}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                    <Pill>{VISIT_STATUS_LABELS.done}</Pill>
                    {visit.overallScore !== null && <Pill tone="ok">{visit.overallScore} من ١٠٠</Pill>}
                  </div>
                </div>

                {(visit.notes.trim() !== "" || visit.recommendations.trim() !== "") && (
                  <div className="space-y-1.5 text-sm">
                    {visit.notes.trim() !== "" && (
                      <p className="whitespace-pre-wrap">
                        <span className="font-semibold">ملاحظات: </span>
                        {visit.notes}
                      </p>
                    )}
                    {visit.recommendations.trim() !== "" && (
                      <p className="whitespace-pre-wrap">
                        <span className="font-semibold">توصيات: </span>
                        {visit.recommendations}
                      </p>
                    )}
                  </div>
                )}

                {criteria.length > 0 && (
                  <div>
                    <button
                      type="button"
                      aria-expanded={openId === visit.id}
                      className={`${INK_PRESS} min-h-11 cursor-pointer rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-accent-ink transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`}
                      onClick={() => setOpenId((current) => (current === visit.id ? null : visit.id))}
                    >
                      {openId === visit.id ? "إخفاء درجات المعايير" : "درجات المعايير"}
                    </button>
                    {openId === visit.id && (
                      <table className="mt-2 w-full text-sm">
                        <tbody>
                          {criteria.map((criterion) => (
                            <tr key={criterion.key} className="border-t border-border">
                              <td className="py-2.5">{criterion.label}</td>
                              <td className="tabular w-24 py-2.5 text-left font-semibold">
                                {visit.scores[criterion.key]
                                  ? `${visit.scores[criterion.key].score} / ${CRITERION_SCORE_MAX}`
                                  : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </SurfaceCard>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
