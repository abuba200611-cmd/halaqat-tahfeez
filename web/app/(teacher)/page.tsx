"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { TeacherOnboarding } from "@/components/teacher-onboarding";
import { TeacherToday } from "@/components/teacher-today";
import { useStudents } from "@/lib/store";
import { riyadhTodayISO } from "@/lib/riyadh-date";
import type { SavedScheduleInfo, SavedScheduleRecord } from "@/lib/schedule";
import { dayMonthLabel, deltaLabel, weekStripDays, type WeekStripDay } from "@/lib/today-tasks";
import type { WardLog } from "@/lib/types";

/* ————— تواريخ وأسابيع — كل الحسابات بتوقيت UTC لتطابق date المخزَّنة (YYYY-MM-DD UTC) ————— */

function todayUTC(): Date {
  // «اليوم» بتوقيت الرياض (كالحضور والخطط)، مُمثَّل كمنتصف ليل UTC لنفس التاريخ
  return new Date(`${riyadhTodayISO()}T00:00:00Z`);
}
function isoUTC(d: Date): string {
  return d.toISOString().slice(0, 10);
}
function addDaysUTC(d: Date, n: number): Date {
  const c = new Date(d);
  c.setUTCDate(c.getUTCDate() + n);
  return c;
}
/** بداية الأسبوع (الأحد) بتوقيت UTC لليوم المعطى */
function startOfWeekUTC(d: Date): Date {
  const c = new Date(d);
  c.setUTCDate(c.getUTCDate() - c.getUTCDay());
  return c;
}
/** أيام أسبوع كامل (٧ نصوص YYYY-MM-DD) بدءاً من الأحد */
function weekDates(startSunday: Date): Set<string> {
  return new Set(Array.from({ length: 7 }, (_, i) => isoUTC(addDaysUTC(startSunday, i))));
}

function pagesInRange(range: { from: number; to: number } | null): number {
  return range ? range.to - range.from + 1 : 0;
}

/** أيام متتالية (بالحلقة كلها) فيها ورد واحد على الأقل، بدءاً من اليوم أو أمس لو اليوم لسه بلا ورد */
function computeStreak(activeDates: Set<string>): number {
  let cursor = todayUTC();
  if (!activeDates.has(isoUTC(cursor))) cursor = addDaysUTC(cursor, -1);
  let streak = 0;
  while (activeDates.has(isoUTC(cursor))) {
    streak++;
    cursor = addDaysUTC(cursor, -1);
  }
  return streak;
}

/** عدّاد متحرك خفيف (~600ms)، يحترم تفضيل تقليل الحركة */
function useCountUp(target: number, durationMs = 600): number {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!Number.isFinite(target)) return;

    const reduced =
      typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const effectiveDuration = reduced ? 0 : durationMs;

    let raf = 0;
    const start = performance.now();
    // كل تحديث للحالة يقع داخل هذا الاستدعاء (مُشغَّل عبر requestAnimationFrame)
    // لا مباشرة بجسم الأثر — بلا حركة، الإطار الأول يصل t=1 فوراً فيقفز للقيمة.
    function tick(now: number) {
      const t = effectiveDuration === 0 ? 1 : Math.min(1, (now - start) / effectiveDuration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);

    // شبكة أمان: rAF قد لا يُشغَّل بمعدّل موثوق ببعض السياقات (تبويب غير
    // نشط، أدوات معاينة آلية) — بلا هذا، الرقم يبقى عالقاً على ٠ للأبد.
    // نضمن الوصول للقيمة الصحيحة نهائياً بصرف النظر عن سلوك rAF.
    const settle = window.setTimeout(() => setValue(target), effectiveDuration + 50);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(settle);
    };
  }, [target, durationMs]);

  return value;
}

/** يجمع بيانات لوحة المعلّم من مسارين قائمين أصلاً (wards/schedules) — بلا أي endpoint جديد */
function useDashboardData() {
  const [wards, setWards] = useState<WardLog[] | null>(null);
  const [scheduleDays, setScheduleDays] = useState<SavedScheduleRecord["schedule"]["days"] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const [wardsRes, schedulesRes] = await Promise.all([
        fetch("/api/wards").then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch("/api/schedules").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      if (cancelled) return;

      setWards((wardsRes?.wards as WardLog[]) ?? []);

      // الجدول المحفوظ لشهرنا الحالي فقط — إن وُجد، نجلب محتواه الكامل (نداء ثانٍ لنفس /api/schedules)
      const now = todayUTC();
      const infos = (schedulesRes?.schedules as SavedScheduleInfo[]) ?? [];
      const current = infos.find((s) => s.year === now.getUTCFullYear() && s.month === now.getUTCMonth() + 1);
      if (current) {
        const full = await fetch(`/api/schedules?id=${current.id}`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        if (!cancelled) setScheduleDays((full?.schedule as SavedScheduleRecord)?.schedule?.days ?? null);
      } else if (!cancelled) {
        setScheduleDays(null);
      }

      if (!cancelled) setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return { wards, scheduleDays, loading };
}

export default function DashboardPage() {
  const { students, loading: studentsLoading } = useStudents();
  const { scheduleDays, wards, loading: dataLoading } = useDashboardData();
  const active = students.filter((s) => s.active);

  const loading = studentsLoading || dataLoading;

  const stats = useMemo(() => {
    const now = todayUTC();
    const thisWeekStart = startOfWeekUTC(now);
    const lastWeekStart = addDaysUTC(thisWeekStart, -7);
    const thisWeek = weekDates(thisWeekStart);
    const lastWeek = weekDates(lastWeekStart);

    const list = wards ?? [];
    const approved = list.filter((w) => w.status === "approved");

    const sumHifzPages = (dates: Set<string>) =>
      approved.filter((w) => dates.has(w.date)).reduce((sum, w) => sum + pagesInRange(w.hifz), 0);

    const pagesThisWeek = sumHifzPages(thisWeek);
    const pagesLastWeek = sumHifzPages(lastWeek);

    const activeDates = new Set(list.map((w) => w.date));
    const streak = computeStreak(activeDates);

    const sessionsInWeek = (dates: Set<string>) =>
      scheduleDays ? scheduleDays.filter((d) => dates.has(d.date)).length : null;
    const sessionsThisWeek = sessionsInWeek(thisWeek);
    const sessionsLastWeek = sessionsInWeek(lastWeek);

    // نجوم الأسبوع: أعلى ٣ طلاب بمجموع صفحات الحفظ المعتمدة هذا الأسبوع
    const perStudent = new Map<string, { name: string; pages: number }>();
    for (const w of approved) {
      if (!thisWeek.has(w.date)) continue;
      const p = pagesInRange(w.hifz);
      if (p <= 0) continue;
      const entry = perStudent.get(w.studentId) ?? { name: w.studentName, pages: 0 };
      entry.pages += p;
      perStudent.set(w.studentId, entry);
    }
    const starsOfWeek = [...perStudent.entries()]
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.pages - a.pages)
      .slice(0, 3);

    // حلقة اليوم / القادمة من نفس جدول الشهر المحفوظ (إن وُجد)
    const todayIso = isoUTC(now);
    const todaySession = scheduleDays?.find((d) => d.date === todayIso) ?? null;
    const nextSession = scheduleDays
      ?.filter((d) => d.date > todayIso)
      .sort((a, b) => (a.date < b.date ? -1 : 1))[0] ?? null;

    return {
      todayIso,
      pagesThisWeek,
      pagesLastWeek,
      pagesDelta: wards ? pagesThisWeek - pagesLastWeek : null,
      streak,
      sessionsThisWeek,
      sessionsDelta: sessionsThisWeek !== null && sessionsLastWeek !== null ? sessionsThisWeek - sessionsLastWeek : null,
      starsOfWeek,
      todaySession,
      nextSession,
    };
  }, [wards, scheduleDays]);

  const weekDays = useMemo(
    () => weekStripDays(stats.todayIso, new Set((scheduleDays ?? []).map((d) => d.date))),
    [stats.todayIso, scheduleDays],
  );

  // «اليوم» تظهر فوراً (رأس + مهام) حتى قبل اكتمال بقية اللوحة؛ الباقي هيكل بنفس الأماكن.
  // الجوال: عمود واحد بترتيب الكود نفسه (رأس، مهام، حلقة، أسبوع، نجوم) فيقرأه قارئ الشاشة
  // كما يُرى؛ من 1024px: عمود رئيسي + جانبي 360px. «الحلقة» تُرسم مرتين (lg:hidden / hidden lg:block)
  // لأن مكانها يختلف بين العمودين، والنسخة المخفية خارج شجرة الوصول.
  const session = (where: "main" | "side") =>
    loading ? (
      <SkeletonBlock className={where === "main" ? "h-52 lg:hidden" : "hidden h-52 lg:block"} />
    ) : (
      <section className={where === "main" ? "lg:hidden" : "hidden lg:block"} aria-labelledby={`session-title-${where}`}>
        <SectionTitle id={`session-title-${where}`}>الحلقة</SectionTitle>
        <SessionCard days={weekDays} hasSchedule={scheduleDays !== null} today={stats.todaySession} next={stats.nextSession} />
      </section>
    );

  return (
    <div className="space-y-5">
      <TeacherOnboarding />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6">
        <div className="contents lg:col-start-1 lg:row-start-1 lg:grid lg:gap-6">
          <TeacherToday key="today" />

          {session("main")}

          {loading ? (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-hidden="true">
              {Array.from({ length: 4 }).map((_, i) => (
                <SkeletonBlock key={i} className="h-32" />
              ))}
            </div>
          ) : (
            <section aria-labelledby="week-title">
              <SectionTitle id="week-title">هذا الأسبوع</SectionTitle>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard
                  label="الطلاب النشطون"
                  value={active.length}
                  progress={students.length > 0 ? Math.round((active.length / students.length) * 100) : 0}
                  foot={
                    students.length > 0 ? (
                      <>
                        <span>
                          {active.length.toLocaleString("en")} من {students.length.toLocaleString("en")}
                        </span>
                        <span>{Math.round((active.length / students.length) * 100)}%</span>
                      </>
                    ) : (
                      <span>لا طلاب بعد</span>
                    )
                  }
                />
                <StatCard
                  label="صفحات محفوظة"
                  value={stats.pagesThisWeek}
                  progress={
                    stats.pagesLastWeek > 0
                      ? (stats.pagesThisWeek / stats.pagesLastWeek) * 100
                      : stats.pagesThisWeek > 0
                        ? 100
                        : 0
                  }
                  foot={<DeltaFoot delta={stats.pagesDelta} />}
                />
                <StatCard
                  label="الحلقات"
                  value={stats.sessionsThisWeek}
                  progress={stats.sessionsThisWeek !== null ? (stats.sessionsThisWeek / 5) * 100 : 0}
                  foot={
                    <>
                      <span>
                        {stats.sessionsThisWeek === null
                          ? "لا جدول معتمَد"
                          : `${stats.sessionsThisWeek.toLocaleString("en")} من 5 أيام`}
                      </span>
                      <DeltaFoot delta={stats.sessionsDelta} />
                    </>
                  }
                />
                <StatCard
                  label="أيام متتالية"
                  value={stats.streak}
                  progress={(stats.streak / 7) * 100}
                  foot={<span>{stats.streak > 0 ? "بلا انقطاع" : "ابدأ بورد اليوم"}</span>}
                />
              </div>
            </section>
          )}
        </div>

        <div className="contents lg:col-start-2 lg:row-start-1 lg:grid lg:gap-6">
          {loading ? (
            <>
              {session("side")}
              <SkeletonBlock className="h-44" />
            </>
          ) : (
            <>
              {session("side")}

              <section aria-labelledby="stars-title">
                <SectionTitle id="stars-title">نجوم الأسبوع</SectionTitle>
                <StarsOfWeek stars={stats.starsOfWeek} />
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="mb-2.5 text-[15px] font-semibold text-muted-foreground">
      {children}
    </h2>
  );
}

/* ————— بطاقة إحصائية: رقم كبير، شريط تقدّم، سطر صغير من الطرفين ————— */

function DeltaFoot({ delta }: { delta: number | null | undefined }) {
  const label = deltaLabel(delta);
  if (!label) return <span />;
  return <span className={label.positive ? "font-semibold text-success" : ""}>{label.text}</span>;
}

function StatCard({
  label,
  value,
  progress,
  foot,
}: {
  label: string;
  value: number | null;
  progress: number;
  foot: React.ReactNode;
}) {
  const animated = useCountUp(value ?? 0);

  return (
    <div className="rounded-[20px] border border-border bg-surface px-4 py-3.5">
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className="tabular mt-1 text-[28px] font-bold leading-tight">
        {value === null ? "—" : animated.toLocaleString("en")}
      </p>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-md bg-muted" aria-hidden="true">
        <div
          className="h-full rounded-md bg-accent-ink"
          style={{ width: `${Math.max(0, Math.min(100, progress))}%`, transition: "width 600ms ease" }}
        />
      </div>
      <p className="tabular mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">{foot}</p>
    </div>
  );
}

/* ————— نجوم الأسبوع: قائمة مرتّبة 1–3 ————— */

function pagesWord(n: number): string {
  return n >= 3 && n <= 10 ? "صفحات" : "صفحة";
}

function StarsOfWeek({ stars }: { stars: { id: string; name: string; pages: number }[] }) {
  return (
    <div className="rounded-[20px] border border-border bg-surface px-4 py-1">
      {stars.length === 0 ? (
        <p className="py-5 text-center text-sm text-muted-foreground">
          ما فيه ورد محفوظ مُعتمَد هذا الأسبوع بعد — أول من يسمّع يظهر هنا.
        </p>
      ) : (
        <ol>
          {stars.map((s, i) => (
            <li key={s.id} className="flex items-center gap-3 border-border py-3 not-first:border-t">
              <span
                className={`tabular grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-bold ${
                  i === 0 ? "bg-accent-ink text-background" : "bg-muted text-muted-foreground"
                }`}
              >
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
              <span className="tabular font-bold">
                {s.pages.toLocaleString("en")}{" "}
                <small className="text-xs font-normal text-muted-foreground">{pagesWord(s.pages)}</small>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/* ————— الحلقة: شريط الأسبوع + بطاقة حلقة اليوم أو الجاية ————— */

export type SessionDay = SavedScheduleRecord["schedule"]["days"][number];

function WeekStrip({ days }: { days: WeekStripDay[] }) {
  return (
    <div className="mb-3.5 grid grid-cols-5 gap-1.5" role="list">
      {days.map((d) => (
        <div
          key={d.iso}
          role="listitem"
          aria-current={d.isToday ? "date" : undefined}
          className="ink-day grid min-h-14 justify-items-center gap-0.5 rounded-[14px] pb-1.5 pt-2 text-xs text-muted-foreground aria-[current=date]:text-accent-ink"
        >
          <span>{d.weekdayName}</span>
          <b className={`tabular text-lg font-semibold ${d.isToday ? "text-accent-ink" : "text-foreground"}`}>
            {d.dayNumber}
          </b>
          <i
            aria-hidden="true"
            className={`h-[5px] w-[5px] rounded-full ${
              d.isToday ? "bg-accent-ink" : d.hasSession ? "bg-secondary" : "bg-transparent"
            }`}
          />
          {d.hasSession && <span className="sr-only">فيه حلقة</span>}
        </div>
      ))}
    </div>
  );
}

function SessionCard({
  days,
  hasSchedule,
  today,
  next,
}: {
  days: WeekStripDay[];
  hasSchedule: boolean;
  today: SessionDay | null;
  next: SessionDay | null;
}) {
  return (
    <div className="rounded-[20px] border border-border bg-surface p-4">
      <WeekStrip days={days} />

      {!hasSchedule ? (
        <div className="flex min-h-11 items-center justify-between gap-3 rounded-[14px] bg-accent-soft p-3">
          <span className="text-sm text-muted-foreground">لا جدول معتمَد لهذا الشهر بعد.</span>
          <Link
            href="/schedule"
            className="shrink-0 py-2 text-sm font-semibold text-accent-ink underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            جدول الشهر
          </Link>
        </div>
      ) : (
        <>
          <div className="flex items-stretch gap-3 rounded-[14px] bg-accent-soft p-3">
            <span className="w-1 rounded bg-accent-ink" aria-hidden="true" />
            <div>
              <b className="block text-[15px]">{today ? `حلقة اليوم · ${today.weekdayName}` : "لا حلقة اليوم"}</b>
              {today && (
                <span className="mt-0.5 block text-[13px] text-muted-foreground">
                  أزواج التسميع: {today.pairs.length.toLocaleString("en")}
                  {today.unmatched.length > 0 ? ` · ${today.unmatched.length.toLocaleString("en")} بلا شريك` : ""}
                </span>
              )}
            </div>
          </div>
          {next && (
            <p className="mt-2.5 text-[13px] text-muted-foreground">
              الحلقة الجاية: {next.weekdayName} {dayMonthLabel(next.date)}
            </p>
          )}
        </>
      )}
    </div>
  );
}

/* ————— هيكل تحميل (Skeleton) ————— */

function SkeletonBlock({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-[20px] bg-muted ${className}`} aria-hidden="true" />;
}
