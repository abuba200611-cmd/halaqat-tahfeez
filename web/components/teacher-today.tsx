"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookIcon, ChevronLeftIcon, ClipboardIcon, ShuffleIcon } from "@/components/icons";
import { useTeacherNav } from "@/components/teacher-nav-context";
import { sharedJsonSettled, useSharedJson } from "@/components/use-shared-json";
import type { AttendanceCounts } from "@/lib/attendance";
import { profileFor } from "@/lib/halaqah-stage";
import { riyadhTodayISO } from "@/lib/riyadh-date";
import { QUEUE_ROUTE_READY, wardsEntryHref, type TeacherNavCtx } from "@/lib/teacher-nav";
import { summarizeToday } from "@/lib/today-progress";
import { attendanceTotal, isAttendanceDone, ringDone, ringTotal, todayDateLabel, wardsCanComplete } from "@/lib/today-tasks";

/*
  «اليوم» (004 / T121–T122): الرأس بحلقة التقدّم + بطاقة «مهام اليوم» (ثلاثة صفوف
  كاملة الروابط). كل البيانات من مسارات قائمة (/api/attendance، /api/wards?new=1)
  وفشل أيٍّ منها لا يكسر الصفوف. الألوان من رموز الهوية فقط (فاتح/داكن/RTL).
  الجذر contents كي يشارك الرأس والمهام عمود الصفحة مباشرة.
*/

type AttendanceState = { counts: AttendanceCounts | null; failed: boolean };

/** جلب مرة واحدة لحضور اليوم — يفرّق بين «جارٍ التحميل» و«تعذّر» كي لا يبقى الهيكل نابضاً للأبد */
function useTodayAttendance(): AttendanceState {
  const [state, setState] = useState<AttendanceState>({ counts: null, failed: false });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/attendance")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { counts?: AttendanceCounts } | null) => {
        if (!cancelled) setState({ counts: data?.counts ?? null, failed: !data?.counts });
      })
      .catch(() => {
        if (!cancelled) setState({ counts: null, failed: true });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}

const RING_R = 26;
const RING_C = 2 * Math.PI * RING_R;

/** حلقة تقدّم صغيرة (x/2) — مرجع التصميم: Circular Progress */
function ProgressRing({ done, total, ready }: { done: number; total: number; ready: boolean }) {
  const offset = RING_C * (1 - (ready ? done : 0) / total);
  const label = ready ? `أنجزت ${done} من ${total} من مهام اليوم` : "جارٍ تحميل تقدّم اليوم";
  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      <div className="relative h-16 w-16" role="img" aria-label={label}>
        <svg viewBox="0 0 64 64" width="64" height="64" className="-rotate-90" aria-hidden="true">
          <circle cx="32" cy="32" r={RING_R} fill="none" strokeWidth="6" className="stroke-muted" />
          <circle
            cx="32"
            cy="32"
            r={RING_R}
            fill="none"
            strokeWidth="6"
            strokeLinecap="round"
            className="stroke-accent-ink"
            strokeDasharray={RING_C}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)" }}
          />
        </svg>
        <span className="tabular absolute inset-0 grid place-items-center text-[15px] font-bold" aria-hidden="true">
          {ready ? `${done}/${total}` : "–"}
        </span>
      </div>
      <span className="text-[11px] text-muted-foreground" aria-hidden="true">
        مهام اليوم
      </span>
    </div>
  );
}

function Pill({ children, ok = false }: { children: React.ReactNode; ok?: boolean }) {
  return (
    <span
      className={`tabular shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${
        ok ? "bg-success-soft text-success" : "bg-accent-soft text-accent-ink"
      }`}
    >
      {children}
    </span>
  );
}

function PillSkeleton() {
  return <span className="h-6 w-14 shrink-0 animate-pulse rounded-full bg-muted" aria-hidden="true" />;
}

function TaskRow({
  href,
  icon,
  title,
  sub,
  pill,
  done = false,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  sub: React.ReactNode;
  pill?: React.ReactNode;
  done?: boolean;
}) {
  return (
    <Link
      href={href}
      className="ink-row flex min-h-16 items-center gap-3.5 rounded-2xl px-3 py-2.5 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] ${
          done ? "bg-success-soft text-success" : "bg-accent-soft text-accent-ink"
        }`}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold leading-tight">{title}</span>
        <span className="mt-0.5 block text-[13px] text-muted-foreground">{sub}</span>
      </span>
      {pill}
      <span className="shrink-0 text-muted-foreground">
        <ChevronLeftIcon size={18} />
      </span>
    </Link>
  );
}

export function TeacherToday() {
  const nav = useTeacherNav();
  const me = useSharedJson<{ teacher?: { teacherName?: string } | null }>("/api/auth/me");
  const wards = useSharedJson<{ newCount?: number }>("/api/wards?new=1", 30000);
  const wardsSettled = sharedJsonSettled("/api/wards?new=1");
  const attendance = useTodayAttendance();

  const ctx: TeacherNavCtx = {
    stage: nav.stage,
    hasMosque: nav.hasMosque,
    queueReady: nav.queueReady || QUEUE_ROUTE_READY,
  };
  const recordsByTeacher = profileFor(ctx.stage).teacherRecords;
  // الجامعي مع طابور جاهز: «من يسمّع الآن» يفتح الطابور، وإلا وضع «اليوم» في صفحة الأزواج
  const pairingHref = profileFor(ctx.stage).queueDefault && ctx.queueReady ? "/queue" : "/pairing?today=1";

  const counts = attendance.counts;
  const total = counts ? attendanceTotal(counts) : null;
  const marked = counts && total !== null ? total - counts.unmarked : null;
  const newCount = wards ? (wards.newCount ?? 0) : null;
  const progress = summarizeToday({ present: marked, total, pendingWards: newCount });
  const name = me?.teacher?.teacherName?.trim();
  const noStudents = total === 0;
  const attendanceDone = isAttendanceDone(counts);
  const wardsCompletable = wardsCanComplete(recordsByTeacher);
  const wardsDone = wardsCompletable && newCount === 0;
  const attendanceLoading = !counts && !attendance.failed;
  // null قبل أول اكتمال = تحميل؛ null بعده = تعذّر (فلا تبقى الشارة والحلقة نابضتين للأبد)
  const wardsLoading = wards === null && !wardsSettled;
  const ringReady = !attendanceLoading && (!wardsCompletable || !wardsLoading);
  const summaryFailed = !attendanceLoading && !progress.attendance && !progress.wards;

  // «الورد»: عند وجود أوراد جديدة تُراجَع من /inbox كما كانت بطاقة المراجعة المعلّقة
  const wardsHref = newCount !== null && newCount > 0 ? "/inbox" : wardsEntryHref(ctx);
  const wardsSub =
    newCount !== null && newCount > 0
      ? (progress.wards ?? "أوراد تنتظر اعتمادك")
      : wardsDone
        ? (progress.wards ?? "")
        : recordsByTeacher
          ? "سمِّع واعتمد ورد كل طالب"
          : "راجع أوراد طلابك واعتمدها";

  return (
    <div className="contents">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 id="today-title" className="font-display text-[34px] font-bold leading-[1.1]">
            اليوم
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">{todayDateLabel(riyadhTodayISO())}</p>
          {name && <p className="mt-0.5 text-sm">مرحباً، أ. {name}</p>}
        </div>
        <ProgressRing
          done={ringDone({ attendanceDone, newWards: newCount, teacherRecords: recordsByTeacher })}
          total={ringTotal(recordsByTeacher)}
          ready={ringReady}
        />
      </header>

      <section aria-labelledby="today-tasks-title">
        <h2 id="today-tasks-title" className="mb-2.5 text-[15px] font-semibold text-muted-foreground">
          مهام اليوم
        </h2>
        <div className="rounded-[20px] border border-border bg-surface p-1.5" aria-live="polite">
          <TaskRow
            href={noStudents ? "/students" : "/attendance"}
            icon={<ClipboardIcon size={22} />}
            title="تسجيل الحضور"
            done={attendanceDone}
            sub={
              noStudents ? (
                <span className="font-semibold text-accent-ink underline">أضف أول طالب</span>
              ) : attendanceDone && total !== null ? (
                `سجّلت حضور ${total.toLocaleString("en")} طالب`
              ) : (
                (progress.attendance ?? "سجّل حضور طلاب اليوم")
              )
            }
            pill={
              attendanceLoading ? (
                <PillSkeleton />
              ) : attendanceDone ? (
                <Pill ok>تمّ ✓</Pill>
              ) : marked !== null && total ? (
                <Pill>
                  {marked.toLocaleString("en")} من {total.toLocaleString("en")}
                </Pill>
              ) : undefined
            }
          />
          <TaskRow
            href={wardsHref}
            icon={<BookIcon size={22} />}
            title={recordsByTeacher ? "تسجيل الورد" : "أوراد الطلاب"}
            done={wardsDone}
            sub={wardsSub}
            pill={
              wardsLoading ? (
                <PillSkeleton />
              ) : newCount !== null && newCount > 0 ? (
                <Pill>{newCount.toLocaleString("en")} بانتظارك</Pill>
              ) : wardsDone ? (
                <Pill ok>تمّ ✓</Pill>
              ) : undefined
            }
          />
          <TaskRow
            href={pairingHref}
            icon={<ShuffleIcon size={22} />}
            title="من يسمّع الآن"
            sub="ترتيب أزواج التسميع لليوم"
          />
        </div>
        {summaryFailed && (
          <p className="mt-2 text-xs text-muted-foreground">تعذّر تحميل ملخص اليوم، لكن الصفوف أعلاه تعمل.</p>
        )}
      </section>
    </div>
  );
}
