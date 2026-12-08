"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { EmptyState, ListRow, Pill, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { CheckCircleIcon } from "@/components/icons";
import { Button } from "@/components/ui";
import { TeacherWardForm } from "@/components/teacher-ward-form";
import { WardsTabs } from "@/components/wards-tabs";

type RosterStudent = {
  id: string;
  name: string;
  recordedToday: boolean;
  lastSummary: string | null;
};

/**
 * شاشة «تسجيل الورد» المتتابعة (001 T027، FR-004): قائمة طلاب الابتدائي
 * مع شارة «سُجِّل اليوم»، وبعد حفظ كل طالب ينتقل النموذج تلقائياً للتالي
 * ممن لم يُسجَّل له — بلا عودة للقائمة ولا للرئيسية (SC-001).
 */
export default function TeacherRecordPage() {
  const searchParams = useSearchParams();
  const studentParam = searchParams.get("student");

  const [roster, setRoster] = useState<RosterStudent[] | "error" | "forbidden" | null>(null);
  const [date, setDate] = useState<string>("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/teacher/wards/roster")
      .then(async (res) => {
        if (res.status === 403) return "forbidden" as const;
        if (!res.ok) return "error" as const;
        return (await res.json()) as { date: string; students: RosterStudent[] };
      })
      .then((data) => {
        if (cancelled) return;
        if (data === "error" || data === "forbidden") {
          setRoster(data);
          return;
        }
        setRoster(data.students);
        setDate(data.date);
        // فتح مباشر من رابط صفحة الطالب (T028: record?student=)
        if (studentParam && data.students.some((s) => s.id === studentParam)) {
          setActiveId(studentParam);
        }
      })
      .catch(() => {
        if (!cancelled) setRoster("error");
      });
    return () => {
      cancelled = true;
    };
  }, [studentParam]);

  if (roster === null) {
    return (
      <div className="space-y-5" aria-busy="true" aria-label="جارٍ التحميل">
        <WardsTabs />
        <Skeleton className="h-16" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (roster === "forbidden") {
    return (
      <EmptyState
        title="تسجيل الورد عن الطالب متاح لحلقات الابتدائي فقط."
        action={
          <Link
            href="/settings"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            مستوى الحلقة من الإعدادات
          </Link>
        }
      />
    );
  }
  if (roster === "error") return <EmptyState title="تعذّر تحميل قائمة الطلاب — حاول لاحقاً." />;

  const active = roster.find((s) => s.id === activeId) ?? null;
  const remaining = roster.filter((s) => !s.recordedToday && !justSaved.includes(s.id)).length;

  function markSaved(studentId: string, nextStudentId: string | null) {
    setJustSaved((prev) => [...prev, studentId]);
    // الانتقال التلقائي للتالي دون العودة للقائمة (سيناريو 2) — أو إغلاق
    // النموذج عند نهاية القائمة
    if (nextStudentId) {
      setActiveId(nextStudentId);
    } else {
      setActiveId(null);
    }
  }

  return (
    <div className="space-y-5">
      <WardsTabs />
      <header>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">تسجيل الورد</h1>
          <p className="tabular text-[13px] text-muted-foreground">{date}</p>
        </div>
        <p className="mt-1 text-[13px] text-muted-foreground">
          سمِّع للطالب ثم اضغط اسمه وسجّل ورده — يُحفظ معتمداً باسمك فوراً.
          {remaining > 0 ? ` بقي ${remaining} طالباً لم يُسجَّل له اليوم.` : " سُجِّل للجميع اليوم، الحمد لله."}
        </p>
      </header>

      {active ? (
        <section aria-labelledby="record-active-title" className="lg:max-w-2xl">
          <SurfaceCard padding="md" className="space-y-3">
            <div className="flex min-h-11 items-center justify-between gap-2">
              <h2 id="record-active-title" className="min-w-0 truncate text-lg font-bold text-foreground">
                {active.name}
              </h2>
              <button
                type="button"
                onClick={() => setActiveId(null)}
                className="min-h-11 shrink-0 cursor-pointer px-2 text-sm font-semibold text-muted-foreground underline hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                إغلاق
              </button>
            </div>
            <TeacherWardForm
              key={active.id}
              student={active}
              onSaved={(next) => markSaved(active.id, next)}
            />
          </SurfaceCard>
        </section>
      ) : (
        <section aria-labelledby="record-roster-title">
          <SectionTitle id="record-roster-title">طلاب الحلقة</SectionTitle>
          <SurfaceCard padding="xs">
            <ul>
              {roster.map((s) => {
                const recorded = s.recordedToday || justSaved.includes(s.id);
                return (
                  <li key={s.id}>
                    <ListRow
                      onClick={() => setActiveId(s.id)}
                      done={recorded}
                      icon={recorded ? <CheckCircleIcon size={22} /> : <span className="text-base font-bold">{s.name.trim().charAt(0)}</span>}
                      title={<span className="block truncate">{s.name}</span>}
                      sub={s.recordedToday && s.lastSummary ? <span className="block truncate">{s.lastSummary}</span> : undefined}
                      trailing={
                        recorded ? (
                          <Pill tone="ok">سُجِّل اليوم ✓</Pill>
                        ) : (
                          <span className="shrink-0 text-sm font-semibold text-accent-ink">سجّل ورداً</span>
                        )
                      }
                    />
                  </li>
                );
              })}
            </ul>
          </SurfaceCard>
        </section>
      )}

      {active === null && justSaved.length > 0 && (
        <p role="status" className="rounded-[20px] bg-success-soft p-4 text-sm font-semibold text-success">
          اعتُمدت أوراد {justSaved.length} طالباً هذه الجلسة ✓
        </p>
      )}

      {active === null && roster.every((s) => s.recordedToday || justSaved.includes(s.id)) && (
        <div className="flex justify-center">
          <Button variant="ghost" onClick={() => window.location.reload()} className="min-h-11 rounded-xl px-4">
            تحديث القائمة
          </Button>
        </div>
      )}
    </div>
  );
}
