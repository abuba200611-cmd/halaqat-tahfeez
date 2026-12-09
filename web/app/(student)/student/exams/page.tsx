"use client";

import { useEffect, useState } from "react";
import { EmptyState, Pill, Skeleton, SurfaceCard } from "@/components/ds";
import { useStudentSession } from "@/components/student-gate";
import { useStudentNav } from "@/components/student-nav-context";
import { isChildStudent } from "@/lib/student-nav";
import { ERROR_KINDS, ERROR_LABELS, juzRangeLabel, type ErrorKind } from "@/lib/mosque/exams";

/*
  "اختباراتي" — نتائج اختبارات الحفظ المنشورة للطالب (المسوّدات لا تصل
  هنا): النوع والنطاق والدرجة والنجاح وتفصيل الأخطاء واختبارها.
*/

type ExamResult = {
  id: number;
  typeName: string;
  juzFrom: number;
  juzTo: number;
  score: number;
  maxScore: number;
  passMark: number;
  passed: boolean;
  errors: Record<ErrorKind, number>;
  sessionDate: string;
  examinerName: string;
};

export default function StudentExamsPage() {
  const student = useStudentSession();
  const nav = useStudentNav();
  const child = nav ? isChildStudent(nav) : false;
  const studentId = student?.id ?? null;
  const [results, setResults] = useState<ExamResult[] | null>(null);

  useEffect(() => {
    if (studentId === null) return;
    let cancelled = false;
    fetch("/api/student/exams")
      .then((res) => (res.ok ? res.json() : { results: [] }))
      .then((data: { results?: ExamResult[] }) => {
        if (!cancelled) setResults(data.results ?? []);
      })
      .catch(() => {
        if (!cancelled) setResults([]);
      });
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  return (
    <div className="space-y-5">
      <header>
        <h1 className={`font-display font-bold leading-[1.4] pb-[0.3em] ${child ? "text-[38px]" : "text-[34px]"}`}>اختباراتي</h1>
        <p className={`mt-1 text-muted-foreground ${child ? "text-base" : "text-[13px]"}`}>
          نتائج اختبارات الحفظ التي تُعلنها لجنة الاختبار.
        </p>
      </header>

      {results === null ? (
        <div role="status" className="space-y-3">
          <span className="sr-only">جارٍ التحميل…</span>
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : results.length === 0 ? (
        <EmptyState title="لا نتائج بعد" text="حين ترشّحك حلقتك لاختبار وتُعلن نتيجته ستجدها هنا." />
      ) : (
        <div className="grid items-start gap-3 lg:grid-cols-2">
          {results.map((result) => (
            <ResultCard key={result.id} result={result} child={child} />
          ))}
        </div>
      )}
    </div>
  );
}

function ResultCard({ result, child }: { result: ExamResult; child: boolean }) {
  const percent = Math.min(100, Math.round((result.score / result.maxScore) * 100));
  return (
    <SurfaceCard padding="md" className="space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className={`font-display font-bold leading-tight ${child ? "text-xl" : "text-lg"}`}>
            {result.typeName} — {juzRangeLabel(result.juzFrom, result.juzTo)}
          </h2>
          <p className={`mt-1 text-muted-foreground ${child ? "text-sm" : "text-[13px]"}`}>
            بتاريخ {result.sessionDate}
            {result.examinerName ? ` • الممتحن: ${result.examinerName}` : ""}
          </p>
        </div>
        {result.passed ? (
          <Pill tone="ok">ناجح 🎉</Pill>
        ) : (
          <span className="shrink-0 whitespace-nowrap rounded-full bg-destructive-soft px-2.5 py-1 text-xs font-semibold text-destructive">
            لم يُجتز
          </span>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
          <div className={`h-full ${result.passed ? "bg-success" : "bg-destructive"}`} style={{ width: `${percent}%` }} />
        </div>
        <span className={`tabular font-bold text-foreground ${child ? "text-base" : "text-sm"}`}>
          {result.score} من {result.maxScore}
        </span>
      </div>

      <div className={`flex flex-wrap gap-2 text-muted-foreground ${child ? "text-sm" : "text-xs"}`}>
        {ERROR_KINDS.map((kind) => (
          <span key={kind} className="rounded-lg bg-muted px-2.5 py-1.5">
            {ERROR_LABELS[kind]}: <span className="tabular font-bold text-foreground">{result.errors[kind] ?? 0}</span>
          </span>
        ))}
      </div>
    </SurfaceCard>
  );
}
