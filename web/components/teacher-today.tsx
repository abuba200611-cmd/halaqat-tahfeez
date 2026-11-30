"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookIcon, ClipboardIcon, ShuffleIcon } from "@/components/icons";
import { useTeacherNav } from "@/components/teacher-nav-context";
import { useSharedJson } from "@/components/use-shared-json";
import type { AttendanceCounts } from "@/lib/attendance";
import { profileFor, type HalaqahStage } from "@/lib/halaqah-stage";
import { QUEUE_ROUTE_READY, wardsEntryHref, type TeacherNavCtx } from "@/lib/teacher-nav";
import { summarizeToday } from "@/lib/today-progress";

/*
  «اليوم» (003 US1): ثلاثة أزرار يومية بنقرة واحدة + جملة تقدّم اليوم. كل
  البيانات من مسارات قائمة (/api/attendance، /api/wards?new=1) وفشل أيٍّ منها
  لا يكسر الأزرار. الألوان من رموز الهوية فقط فتعمل بالداكن والفاتح وRTL.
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

function totalOf(counts: AttendanceCounts): number {
  return counts.present + counts.late + counts.excused + counts.absent + counts.unmarked;
}

const ACTION_CLASS =
  "flex min-h-16 items-center gap-4 rounded-2xl border border-border bg-surface p-4 text-foreground transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function DailyAction({
  href,
  icon,
  title,
  sub,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  sub: string;
}) {
  return (
    <Link href={href} className={ACTION_CLASS}>
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-bold leading-tight">{title}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{sub}</span>
      </span>
    </Link>
  );
}

export function TeacherToday() {
  const nav = useTeacherNav();
  const me = useSharedJson<{ teacher?: { teacherName?: string } | null }>("/api/auth/me");
  // مستوى الحلقة: قبل ربط TeacherNavProvider بهيكل المعلّم (T023) يُقرأ من الإعدادات القائمة؛
  // وبعد ربطه يتّفق المصدران، فتُحذف هذه القراءة هناك.
  const settings = useSharedJson<{ stage?: HalaqahStage | null }>("/api/teacher/settings");
  const wards = useSharedJson<{ newCount?: number }>("/api/wards?new=1", 30000);
  const attendance = useTodayAttendance();

  const ctx: TeacherNavCtx = {
    stage: settings ? (settings.stage ?? null) : nav.stage,
    hasMosque: nav.hasMosque,
    queueReady: nav.queueReady || QUEUE_ROUTE_READY,
  };
  const recordsByTeacher = profileFor(ctx.stage).teacherRecords;
  // الجامعي مع طابور جاهز: «من يسمّع الآن» يفتح الطابور، وإلا وضع «اليوم» في صفحة الأزواج
  const pairingHref = profileFor(ctx.stage).queueDefault && ctx.queueReady ? "/queue" : "/pairing?today=1";

  const counts = attendance.counts;
  const total = counts ? totalOf(counts) : null;
  const progress = summarizeToday({
    present: counts && total !== null ? total - counts.unmarked : null,
    total,
    pendingWards: wards ? (wards.newCount ?? 0) : null,
  });
  const name = me?.teacher?.teacherName?.trim();
  const noStudents = total === 0;

  return (
    <section aria-labelledby="today-title" className="space-y-4">
      <div>
        <h1 id="today-title" className="font-display text-2xl font-bold">
          اليوم
        </h1>
        {name && <p className="mt-0.5 text-sm text-muted-foreground">مرحباً، أ. {name}</p>}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <DailyAction
          href="/attendance"
          icon={<ClipboardIcon size={26} />}
          title="تسجيل الحضور"
          sub="سجّل حضور طلاب اليوم"
        />
        <DailyAction
          href={wardsEntryHref(ctx)}
          icon={<BookIcon size={26} />}
          title={recordsByTeacher ? "تسجيل الورد" : "أوراد الطلاب"}
          sub={recordsByTeacher ? "سمِّع واعتمد ورد كل طالب" : "راجع أوراد طلابك واعتمدها"}
        />
        <DailyAction
          href={pairingHref}
          icon={<ShuffleIcon size={26} />}
          title="من يسمّع الآن"
          sub="ترتيب أزواج التسميع لليوم"
        />
      </div>

      <div className="rounded-2xl border border-border bg-surface px-4 py-3 text-sm" aria-live="polite">
        {!counts && !attendance.failed && wards === null ? (
          <div className="space-y-2" aria-hidden="true">
            <div className="h-4 w-48 max-w-full animate-pulse rounded bg-muted" />
            <div className="h-4 w-40 max-w-full animate-pulse rounded bg-muted" />
          </div>
        ) : (
          <ul className="space-y-1">
            {progress.attendance && (
              <li className="flex flex-wrap items-center justify-between gap-2">
                <span>{progress.attendance}</span>
                {noStudents && (
                  <Link
                    href="/students"
                    className="font-semibold text-accent-ink underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    أضف أول طالب
                  </Link>
                )}
              </li>
            )}
            {progress.wards && (
              <li className="flex flex-wrap items-center justify-between gap-2">
                <span>{progress.wards}</span>
                {wards && (wards.newCount ?? 0) > 0 && (
                  <Link
                    href="/inbox"
                    className="font-semibold text-accent-ink underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    راجعها الآن
                  </Link>
                )}
              </li>
            )}
            {!progress.attendance && !progress.wards && (
              <li className="text-muted-foreground">تعذّر تحميل ملخص اليوم، لكن الأزرار أعلاه تعمل.</li>
            )}
          </ul>
        )}
      </div>
    </section>
  );
}
