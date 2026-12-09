"use client";

import { useEffect, useState } from "react";
import { ListRow, Pill, PillSkeleton, ProgressRing, SectionTitle, SurfaceCard } from "@/components/ds";
import { BookIcon, ClipboardIcon, ShuffleIcon } from "@/components/icons";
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
  const ringDoneCount = ringDone({ attendanceDone, newWards: newCount, teacherRecords: recordsByTeacher });
  const ringTotalCount = ringTotal(recordsByTeacher);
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
          <h1 id="today-title" className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">
            اليوم
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">{todayDateLabel(riyadhTodayISO())}</p>
          {name && <p className="mt-0.5 text-sm">مرحباً، أ. {name}</p>}
        </div>
        <ProgressRing
          done={ringDoneCount}
          total={ringTotalCount}
          ready={ringReady}
          label={ringReady ? `أنجزت ${ringDoneCount} من ${ringTotalCount} من مهام اليوم` : "جارٍ تحميل تقدّم اليوم"}
          caption="مهام اليوم"
        />
      </header>

      <section aria-labelledby="today-tasks-title">
        <SectionTitle id="today-tasks-title">مهام اليوم</SectionTitle>
        <SurfaceCard padding="xs" aria-live="polite">
          <ListRow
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
            trailing={
              attendanceLoading ? (
                <PillSkeleton />
              ) : attendanceDone ? (
                <Pill tone="ok">تمّ ✓</Pill>
              ) : marked !== null && total ? (
                <Pill>
                  {marked.toLocaleString("en")} من {total.toLocaleString("en")}
                </Pill>
              ) : undefined
            }
          />
          <ListRow
            href={wardsHref}
            icon={<BookIcon size={22} />}
            title={recordsByTeacher ? "تسجيل الورد" : "أوراد الطلاب"}
            done={wardsDone}
            sub={wardsSub}
            trailing={
              wardsLoading ? (
                <PillSkeleton />
              ) : newCount !== null && newCount > 0 ? (
                <Pill>{newCount.toLocaleString("en")} بانتظارك</Pill>
              ) : wardsDone ? (
                <Pill tone="ok">تمّ ✓</Pill>
              ) : undefined
            }
          />
          <ListRow
            href={pairingHref}
            icon={<ShuffleIcon size={22} />}
            title="من يسمّع الآن"
            sub="ترتيب أزواج التسميع لليوم"
          />
        </SurfaceCard>
        {summaryFailed && (
          <p className="mt-2 text-xs text-muted-foreground">تعذّر تحميل ملخص اليوم، لكن الصفوف أعلاه تعمل.</p>
        )}
      </section>
    </div>
  );
}
