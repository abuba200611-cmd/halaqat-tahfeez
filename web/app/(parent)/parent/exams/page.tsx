"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useParentSession } from "@/components/parent-shell";
import { EmptyState, Pill, Skeleton, SurfaceCard } from "@/components/ds";
import { ERROR_KINDS, ERROR_LABELS, juzRangeLabel, type ErrorKind } from "@/lib/mosque/exams";

/*
  نتائج اختبارات الأبناء — نفس مباخث لوحة ولي الأمر: اختيار الابن ثم
  نتائجه المنشورة حصراً (لا مسوّدات ولا نتائج أبناء غيره).
*/

type Child = { halaqahId: number; studentId: string; studentName: string; halaqahName: string };
type ExamResult = {
  id: number;
  typeName: string;
  juzFrom: number;
  juzTo: number;
  score: number;
  maxScore: number;
  passed: boolean;
  errors: Record<ErrorKind, number>;
  sessionDate: string;
  examinerName: string;
};

const keyOf = (c: { halaqahId: number; studentId: string }) => `${c.halaqahId}:${c.studentId}`;

export default function ParentExamsPage() {
  return (
    <Suspense>
      <Exams />
    </Suspense>
  );
}

function Exams() {
  const { parent } = useParentSession();
  const params = useSearchParams();
  const parentId = parent?.id ?? null;

  const [children, setChildren] = useState<Child[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [results, setResults] = useState<ExamResult[] | null>(null);

  useEffect(() => {
    if (parentId === null) return;
    let cancelled = false;
    fetch("/api/parent/children")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { children?: Child[] } | null) => {
        if (!cancelled) setChildren(data?.children ?? []);
      })
      .catch(() => {
        if (!cancelled) setChildren([]);
      });
    return () => {
      cancelled = true;
    };
  }, [parentId]);

  const selected = picked ?? params.get("child");

  useEffect(() => {
    if (selected === null) return;
    const [halaqah, student] = selected.split(":");
    let cancelled = false;
    fetch(`/api/parent/exams?halaqah=${encodeURIComponent(halaqah)}&student=${encodeURIComponent(student)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { results?: ExamResult[] } | null) => {
        if (!cancelled) setResults(data?.results ?? []);
      })
      .catch(() => {
        if (!cancelled) setResults([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selected]);

  const active = children?.find((child) => keyOf(child) === selected);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">نتائج الاختبارات</h1>
        {active && (
          <p className="mt-1 text-[13px] text-muted-foreground">
            نتائج {active.studentName} — حلقة {active.halaqahName}
          </p>
        )}
      </header>

      {children !== null && children.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {children.map((child) => (
            <button
              key={keyOf(child)}
              type="button"
              onClick={() => {
                setPicked(keyOf(child));
                setResults(null);
              }}
              className={`ink-press min-h-11 cursor-pointer rounded-full border px-5 text-sm font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                keyOf(child) === selected
                  ? "border-primary bg-primary text-on-primary"
                  : "border-border bg-surface text-muted-foreground hover:bg-muted"
              }`}
            >
              {child.studentName}
            </button>
          ))}
        </div>
      )}

      {results === null ? (
        selected === null ? (
          <p className="text-sm text-muted-foreground">اختر الابن أولاً.</p>
        ) : (
          <div role="status" aria-label="جارٍ التحميل">
            <Skeleton className="h-32" />
          </div>
        )
      ) : results.length === 0 ? (
        <EmptyState title="لا نتائج بعد" text="حين تُعلن لجنة الاختبار نتيجةً ستجدها هنا." />
      ) : (
        results.map((result) => (
          <section key={result.id} aria-labelledby={`exam-${result.id}-title`}>
            <SurfaceCard padding="md" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 id={`exam-${result.id}-title`} className="font-display text-lg font-bold">
                    {result.typeName} — {juzRangeLabel(result.juzFrom, result.juzTo)}
                  </h2>
                  <p className="text-xs text-muted-foreground">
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
              <p className="tabular text-sm font-bold">
                الدرجة: {result.score} من {result.maxScore}
              </p>
              <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                {ERROR_KINDS.map((kind) => (
                  <span key={kind} className="rounded-lg bg-muted px-2 py-1">
                    {ERROR_LABELS[kind]}: <span className="tabular font-bold text-foreground">{result.errors[kind] ?? 0}</span>
                  </span>
                ))}
              </div>
            </SurfaceCard>
          </section>
        ))
      )}
    </div>
  );
}
