"use client";

import { useCallback, useEffect, useState } from "react";
import { EmptyState, INK_PRESS, Pill, SectionTitle, Skeleton, StatCard, SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { juzLabel } from "@/lib/quran";
import {
  DEFAULT_WEEKDAYS,
  MONTH_NAMES,
  WEEKDAY_NAMES,
  generateMonthlySchedule,
  toSavedSchedule,
} from "@/lib/schedule";
import { useStudents } from "@/lib/store";
import type { SavedSchedule, SavedScheduleInfo } from "@/lib/schedule";

/**
 * "تنزيل PDF" الفعلي هو طباعة المتصفح باختيار "Save as PDF" كطابعة —
 * أدق وأوضح لنصّ عربي RTL من أي مكتبة PDF تُصيّر الصفحة كصورة. الحيلة
 * هنا فقط اسم ملف مقترح ذكي: نغيّر عنوان الصفحة مؤقتاً لاسم الجدول قبل
 * الطباعة (أغلب المتصفحات تقترحه اسم ملف افتراضياً)، ونرجعه بعدها.
 */
function downloadSchedulePdf(year: number, month: number): void {
  const originalTitle = document.title;
  document.title = `جدول-${MONTH_NAMES[month - 1]}-${year}`;
  const restore = () => {
    document.title = originalTitle;
    window.removeEventListener("afterprint", restore);
  };
  window.addEventListener("afterprint", restore);
  window.print();
}

/** الجدول المعروض: مولّد الآن (غير محفوظ) أو مفتوح من المحفوظات */
type View = {
  schedule: SavedSchedule;
  source: "generated" | "saved";
};

const FIELD =
  "tabular mt-1.5 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const ACTION = "min-h-11 rounded-xl px-4";
const ROW_ACTION =
  "min-h-11 cursor-pointer rounded-xl px-3 text-sm font-semibold transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export default function SchedulePage() {
  const { students, loading } = useStudents();
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [weekdays, setWeekdays] = useState<number[]>(DEFAULT_WEEKDAYS);
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [saved, setSaved] = useState<SavedScheduleInfo[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refreshSaved = useCallback(async () => {
    try {
      const res = await fetch("/api/schedules");
      if (!res.ok) return;
      const data = (await res.json()) as { schedules?: SavedScheduleInfo[] };
      setSaved(data.schedules ?? []);
    } catch {
      // قائمة المحفوظات ثانوية — لا نُظهر خطأ إن تعذّر جلبها
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/schedules")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { schedules?: SavedScheduleInfo[] } | null) => {
        if (active && data) setSaved(data.schedules ?? []);
      })
      .catch(() => {
        // قائمة المحفوظات ثانوية — لا نُظهر خطأ إن تعذّر جلبها
      });
    return () => {
      active = false;
    };
  }, []);

  const active = students.filter((s) => s.active);

  if (loading) {
    return (
      <div className="space-y-5" aria-busy="true" aria-label="جارٍ تحميل الطلاب">
        <Skeleton className="h-16" />
        <Skeleton className="h-56" />
      </div>
    );
  }

  if (students.length === 0) {
    return <EmptyState title="أضف الطلاب أولاً، ثم عُد لتوليد جدول الشهر." />;
  }

  function toggleWeekday(day: number) {
    setWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  }

  function run() {
    try {
      setError(null);
      setSaveError(null);
      setNotice(null);
      const generated = generateMonthlySchedule(students, year, month, weekdays);
      setView({ schedule: toSavedSchedule(generated), source: "generated" });
    } catch (err) {
      setView(null);
      setError(err instanceof Error ? err.message : "تعذّر إنشاء الجدول");
    }
  }

  async function save() {
    if (!view) return;
    setSaving(true);
    setSaveError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schedule: view.schedule }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSaveError(data.error ?? "تعذّر حفظ الجدول");
        return;
      }
      setView({ schedule: view.schedule, source: "saved" });
      setNotice("اعتُمد الجدول وحُفظ.");
      await refreshSaved();
    } catch {
      setSaveError("تعذّر الاتصال بالخادم");
    } finally {
      setSaving(false);
    }
  }

  async function openSaved(id: number) {
    setError(null);
    setSaveError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/schedules?id=${id}`);
      if (!res.ok) {
        setError("تعذّر فتح الجدول المحفوظ");
        return;
      }
      const data = (await res.json()) as { schedule?: { schedule: SavedSchedule } };
      const record = data.schedule;
      if (!record) return;
      setYear(record.schedule.year);
      setMonth(record.schedule.month);
      setWeekdays(record.schedule.weekdays);
      setView({ schedule: record.schedule, source: "saved" });
    } catch {
      setError("تعذّر الاتصال بالخادم");
    }
  }

  async function deleteSaved(id: number) {
    try {
      const res = await fetch("/api/schedules", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (res.ok) await refreshSaved();
    } catch {
      // لا شيء — القائمة ستبقى كما هي
    }
  }

  const schedule = view?.schedule ?? null;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">جدول الشهر</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">أزواج التسميع لكل لقاء في الشهر، من طلابك النشطين.</p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          {view?.source === "generated" && (
            <Button variant="ghost" onClick={save} disabled={saving} className={ACTION}>
              {saving ? "يُحفظ…" : "حفظ الجدول واعتماده"}
            </Button>
          )}
          {schedule && (
            <Button variant="ghost" onClick={() => downloadSchedulePdf(year, month)} className={ACTION}>
              تنزيل PDF
            </Button>
          )}
          <Button onClick={run} className={ACTION}>
            إنشاء جدول الشهر
          </Button>
        </div>
      </header>

      <section aria-labelledby="schedule-settings-title" className="no-print">
        <SectionTitle id="schedule-settings-title">إعدادات الجدول</SectionTitle>
        <SurfaceCard className="p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-[13px] text-muted-foreground">الشهر</span>
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className={`${FIELD} cursor-pointer`}
              >
                {MONTH_NAMES.map((name, index) => (
                  <option key={name} value={index + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-[13px] text-muted-foreground">السنة</span>
              <input
                type="number"
                min={2000}
                max={2100}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className={FIELD}
              />
            </label>
          </div>

          <div className="mt-4">
            <span className="text-[13px] text-muted-foreground">أيام الحلقة في الأسبوع</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {WEEKDAY_NAMES.map((name, day) => {
                const on = weekdays.includes(day);
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleWeekday(day)}
                    className={`${INK_PRESS} min-h-11 cursor-pointer rounded-full border px-4 text-sm font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                      on
                        ? "border-accent bg-accent-soft text-accent-ink"
                        : "border-border bg-surface text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </div>
        </SurfaceCard>
      </section>

      {saved.length > 0 && (
        <section aria-labelledby="schedule-saved-title" className="no-print">
          <SectionTitle id="schedule-saved-title">الجداول المحفوظة</SectionTitle>
          <SurfaceCard padding="xs">
            <ul>
              {saved.map((row) => {
                const isOpen =
                  view?.source === "saved" &&
                  schedule?.year === row.year &&
                  schedule?.month === row.month;
                return (
                  <li
                    key={row.id}
                    className="flex min-h-16 flex-wrap items-center justify-between gap-2 border-border px-3 py-2 not-first:border-t"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <span className="text-base font-semibold">
                        {MONTH_NAMES[row.month - 1]} {row.year}
                      </span>
                      {isOpen && <Pill tone="ok">مفتوح</Pill>}
                      <span className="tabular text-[13px] text-muted-foreground">
                        اعتُمد {row.createdAt.slice(0, 10)}
                      </span>
                    </div>
                    <div className="flex gap-1">
                      <button onClick={() => openSaved(row.id)} className={`${ROW_ACTION} text-accent-ink`}>
                        عرض الجدول
                      </button>
                      <button onClick={() => deleteSaved(row.id)} className={`${ROW_ACTION} text-destructive`}>
                        حذف
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </SurfaceCard>
        </section>
      )}

      {notice && (
        <p role="status" className="no-print rounded-xl bg-accent-soft px-3 py-2.5 text-sm text-accent-ink">
          {notice}
        </p>
      )}

      {saveError && (
        <p role="alert" className="no-print rounded-xl bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
          {saveError}
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
          {error}
        </p>
      )}

      {!schedule ? (
        !error && (
          <EmptyState
            title={`جاهز — ${active.length} طالباً نشطاً. اختر الشهر وأيام الحلقة، ثم اضغط «إنشاء جدول الشهر».`}
          />
        )
      ) : (
        <>
          {view?.source === "saved" && (
            <p className="no-print text-[13px] text-muted-foreground">
              جدول محفوظ لِـ {schedule.monthName} {schedule.year} — الأسماء وأزواج التسميع كما
              اعتُمدت، لا كما تغيّرت بيانات الطلاب بعدها.
            </p>
          )}

          <section aria-labelledby="schedule-summary-title">
            <SectionTitle id="schedule-summary-title">ملخّص الجدول</SectionTitle>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="لقاءات الشهر" value={schedule.sessionCount} foot={`${schedule.monthName} ${schedule.year}`} />
              <StatCard
                label="أزواج مختلفة"
                value={schedule.uniquePairs.toLocaleString("en")}
                foot={`أكثر تكرار لزوج: ${schedule.maxRepeat}`}
              />
              <StatCard label="الطلاب النشطون" value={schedule.studentCount} />
              <StatCard
                label="زمن التوليد"
                value={`${schedule.elapsedMs} م.ث`}
                foot={`أزواج ممكنة: ${schedule.candidateCount.toLocaleString("en")}`}
              />
            </div>
          </section>

          {schedule.teacherTurns.length > 0 && (
            <section aria-labelledby="schedule-turns-title">
              <SectionTitle id="schedule-turns-title">التسميع للمعلّم</SectionTitle>
              <SurfaceCard className="p-4">
                <p className="mb-3 text-[13px] text-muted-foreground">
                  من لم يجد شريكاً في بعض الأيام. البرنامج يوزّع الدور بالتناوب، فيُفترض
                  تقارب الأعداد — وتباعُدها يعني أن مقرر أحدهم لا يشاركه فيه أحد.
                </p>
                <div className="flex flex-wrap gap-2">
                  {schedule.teacherTurns.map(({ student, times }) => (
                    <span
                      key={student.id}
                      className={`tabular rounded-full px-3 py-1.5 text-sm font-semibold ${
                        times > schedule.sessionCount / 2
                          ? "bg-accent-soft text-accent-ink"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {student.name} · {times}
                    </span>
                  ))}
                </div>
              </SurfaceCard>
            </section>
          )}

          <section aria-labelledby="schedule-days-title">
            <SectionTitle id="schedule-days-title">لقاءات الشهر</SectionTitle>
            <div className="space-y-3">
              {schedule.days.map((day) => (
                <SurfaceCard key={day.date} className="print-block overflow-hidden">
                  <div className="flex items-baseline justify-between border-b border-border bg-muted/50 px-4 py-2.5">
                    <h3 className="font-display text-base font-bold">{day.weekdayName}</h3>
                    <span className="tabular text-[13px] text-muted-foreground">{day.date}</span>
                  </div>

                  <ol className="grid gap-x-6 gap-y-1.5 px-4 py-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                    {day.pairs.map((pair, index) => (
                      <li key={`${pair.a.id}-${pair.b.id}`} className="flex items-baseline gap-2">
                        <span className="tabular w-6 shrink-0 text-xs text-muted-foreground">{index + 1}</span>
                        <span className="min-w-0 flex-1">
                          {pair.a.name} ↔ {pair.b.name}
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">{juzLabel(pair.overlapJuz)}</span>
                      </li>
                    ))}
                  </ol>

                  {day.unmatched.length > 0 && (
                    <p className="border-t border-border px-4 py-2.5 text-[13px] text-muted-foreground">
                      يسمّع للمعلّم: {day.unmatched.map((s) => s.name).join("، ")}
                    </p>
                  )}
                </SurfaceCard>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
