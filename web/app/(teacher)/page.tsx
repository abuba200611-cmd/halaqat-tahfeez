"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { TeacherOnboarding } from "@/components/teacher-onboarding";
import { TeacherToday } from "@/components/teacher-today";
import { KnightsCard } from "@/components/knights/knights-card";
import { AreaChart, BarChart, Donut, Panel, PanelEmpty, TONES, type Tone } from "@/components/charts";
import type { DailyPoint } from "@/lib/chart-series";
import { attendanceTotals, masteryDistribution, type MasteryBucketKey } from "@/lib/students-stats";
import { useStudents } from "@/lib/store";
import { riyadhTodayISO } from "@/lib/riyadh-date";
import type { SavedScheduleInfo, SavedScheduleRecord } from "@/lib/schedule";
import { dayMonthLabel, weekStripDays, type WeekStripDay } from "@/lib/today-tasks";
import type { AttendanceSummary } from "@/lib/attendance";
import type { Student, WardLog } from "@/lib/types";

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

/** يجمع بيانات لوحة المعلّم من مساراته القائمة (wards/schedules/attendance-summary) — بلا أي endpoint جديد */
function useDashboardData() {
  const [wards, setWards] = useState<WardLog[] | null>(null);
  const [scheduleDays, setScheduleDays] = useState<SavedScheduleRecord["schedule"]["days"] | null>(null);
  // ملخصات الحضور والأوراد اليومية (مواصفة 003) — سلاسل رسوم اللوحة
  const [attendance, setAttendance] = useState<Record<string, AttendanceSummary>>({});
  const [wardsDaily, setWardsDaily] = useState<DailyPoint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const [wardsRes, schedulesRes, summaryRes] = await Promise.all([
        fetch("/api/wards").then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch("/api/schedules").then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch("/api/attendance/summary").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      if (cancelled) return;

      setWards((wardsRes?.wards as WardLog[]) ?? []);
      setAttendance((summaryRes?.summaries as Record<string, AttendanceSummary>) ?? {});
      setWardsDaily((summaryRes?.wardsDaily as DailyPoint[]) ?? []);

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

  return { wards, scheduleDays, attendance, wardsDaily, loading };
}

export default function DashboardPage() {
  const { students, loading: studentsLoading } = useStudents();
  const { scheduleDays, wards, attendance, wardsDaily, loading: dataLoading } = useDashboardData();

  const loading = studentsLoading || dataLoading;

  const stats = useMemo(() => {
    const now = todayUTC();
    const thisWeek = weekDates(startOfWeekUTC(now));

    const approved = (wards ?? []).filter((w) => w.status === "approved");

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

    return { todayIso, starsOfWeek, todaySession, nextSession };
  }, [wards, scheduleDays]);

  const weekDays = useMemo(
    () => weekStripDays(stats.todayIso, new Set((scheduleDays ?? []).map((d) => d.date))),
    [stats.todayIso, scheduleDays],
  );

  // «اليوم» تظهر فوراً (رأس + مهام) حتى قبل اكتمال بقية اللوحة؛ الباقي هيكل بنفس الأماكن.
  // الجوال: عمود واحد بترتيب الكود نفسه (رأس، مهام، حلقة، نظرة عامة، نجوم) فيقرأه قارئ الشاشة
  // كما يُرى؛ من 1024px: عمود رئيسي + جانبي 360px. «الحلقة» تُرسم مرتين (lg:hidden / hidden lg:block)
  // لأن مكانها يختلف بين العمودين، والنسخة المخفية خارج شجرة الوصول.
  const session = (where: "main" | "side") =>
    loading ? (
      <Skeleton className={where === "main" ? "h-52 lg:hidden" : "hidden h-52 lg:block"} />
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
            <div className="space-y-3" aria-hidden="true">
              <Skeleton className="h-64" />
              <div className="grid gap-3 lg:grid-cols-2">
                <Skeleton className="h-48" />
                <Skeleton className="h-48" />
              </div>
            </div>
          ) : (
            <section aria-labelledby="overview-title">
              <SectionTitle id="overview-title">نظرة عامة</SectionTitle>
              <DashboardCharts students={students} attendance={attendance} wardsDaily={wardsDaily} />
            </section>
          )}
        </div>

        <div className="contents lg:col-start-2 lg:row-start-1 lg:grid lg:gap-6">
          {loading ? (
            <>
              {session("side")}
              <Skeleton className="h-44" />
            </>
          ) : (
            <>
              {session("side")}

              <section aria-labelledby="stars-title">
                <SectionTitle id="stars-title">نجوم الأسبوع</SectionTitle>
                <StarsOfWeek stars={stats.starsOfWeek} />
              </section>

              <KnightsCard />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ————— رسوم اللوحة (مواصفة 003) — نفس مكوّنات صفحة الطلاب المشتركة ومسارها الجاهز ————— */

/** ألوان شرائح الإتقان — نفس خريطة لوحة الطلاب في students-dashboard/panels */
const MASTERY_TONES: Record<MasteryBucketKey, Tone> = {
  excellent: TONES.success,
  veryGood: TONES.accent100,
  good: TONES.accent70,
  needsFollowUp: TONES.destructive,
};

/** المساحي بعرض كامل ثم الإتقان والحضور جنباً إلى جنب من lg، عموديان على الجوّال */
function DashboardCharts({
  students,
  attendance,
  wardsDaily,
}: {
  students: Student[];
  attendance: Record<string, AttendanceSummary>;
  wardsDaily: DailyPoint[];
}) {
  const wardsTotal = wardsDaily.reduce((sum, p) => sum + p.value, 0);
  const mastery = masteryDistribution(students);
  const totals = attendanceTotals(attendance);
  const totalMarks = totals.present + totals.late + totals.excused + totals.absent;

  return (
    <div className="space-y-4">
      <Panel title="أوراد الحلقة اليومية (٣٠ يوماً)">
        <AreaChart
          points={wardsDaily}
          ariaLabel={`أوراد الحلقة يومياً خلال آخر ٣٠ يوماً، الإجمالي ${wardsTotal} ورداً`}
        />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="توزيع الإتقان">
          <Donut
            total={mastery.total}
            centerLabel="طالب"
            ariaLabel={`توزيع الإتقان: ${mastery.buckets.map((b) => `${b.label} ${b.count}`).join("، ")}`}
            slices={mastery.buckets.map((b) => ({
              label: b.label,
              value: b.count,
              pct: b.pct,
              tone: MASTERY_TONES[b.key],
            }))}
          />
        </Panel>

        <Panel title="الحضور (٣٠ يوماً)">
          {totalMarks === 0 ? (
            <PanelEmpty />
          ) : (
            <BarChart
              ariaLabel={`الحضور خلال ٣٠ يوماً: حاضر ${totals.present}، متأخر ${totals.late}، مستأذن ${totals.excused}، غائب ${totals.absent}`}
              bars={[
                { label: "حاضر", value: totals.present, tone: TONES.success },
                { label: "متأخر", value: totals.late, tone: TONES.accent100 },
                { label: "مستأذن", value: totals.excused, tone: TONES.accent45 },
                { label: "غائب", value: totals.absent, tone: TONES.destructive },
              ]}
            />
          )}
        </Panel>
      </div>
    </div>
  );
}

/* ————— نجوم الأسبوع: قائمة مرتّبة 1–3 ————— */

function pagesWord(n: number): string {
  return n >= 3 && n <= 10 ? "صفحات" : "صفحة";
}

function StarsOfWeek({ stars }: { stars: { id: string; name: string; pages: number }[] }) {
  return (
    <SurfaceCard className="px-4 py-1">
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
    </SurfaceCard>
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
    <SurfaceCard padding="md">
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
    </SurfaceCard>
  );
}
