"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ListRow, Pill, PillSkeleton, ProgressRing, SectionTitle, SurfaceCard, EmptyState } from "@/components/ds";
import { BellIcon, BookIcon, CalendarIcon, MessageIcon, MicIcon } from "@/components/icons";
import { Button } from "@/components/ui";
import { useIsChildStudent } from "@/components/use-is-child-student";
import { todayDateLabel } from "@/lib/today-tasks";
import { WardListItem } from "@/components/ward-list";
import { useStudentWards } from "@/components/use-student-wards";
import { useStudentSession } from "@/components/student-gate";
import { ParentInviteLink } from "@/components/parent-invite-link";
import { AttendanceSummaryCard } from "@/components/attendance-summary";
import { AreaChart, BarChart, Panel, TONES } from "@/components/charts";
import { monthlyBars, type MonthlySummary } from "@/lib/monthly-report";
import type { AttendanceSummary } from "@/lib/attendance";
import { MonthlyPlanCard } from "@/components/monthly-plan-card";
import type { PlanView } from "@/lib/monthly-plan";
import type { DailyPoint } from "@/lib/chart-series";
import { canEditWard } from "@/lib/ward-ayah";
import { riyadhTodayISO } from "@/lib/riyadh-date";
import { surahName } from "@/lib/quran-surahs";
import { latestHifzProgress } from "@/lib/student-ward-display";
import { JuzProgressCard } from "@/components/juz-progress";
import { ReviewTrackCountsCard } from "@/components/review-track-bits";
import type { JuzProgress } from "@/lib/juz-progress";
import type { ReviewTrackCounts } from "@/lib/review-tracks";
import { reviewTrackLabels, type ReviewTrackConfig } from "@/lib/review-track-config";
import type { BuddyRequest } from "@/lib/types";

const MOTIVATIONS = [
  "كل صفحة تحفظها اليوم خطوة أقرب لختم القرآن.",
  "المراجعة اليوم تثبّت حفظ الأمس — استمر.",
  "«خيركم من تعلّم القرآن وعلّمه» — واصل وردك.",
];

/** يختار عبارة تحفيزية ثابتة ليوم واحد (لا تتغيّر عند كل إعادة عرض) — بذرة من تاريخ اليوم نفسه */
function motivationForToday(): string {
  const day = Number(riyadhTodayISO().replaceAll("-", ""));
  return MOTIVATIONS[day % MOTIVATIONS.length];
}

/** هل إشعارات المتصفّح مفعّلة فعلياً على هذا الجهاز؟ فحص فقط، بلا أي زرّ (الزرّ الكامل بصفحة الإعدادات) */
function useReminderEnabled(): boolean | null {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    async function check() {
      if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) {
        if (!cancelled) setEnabled(false);
        return;
      }
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        if (!cancelled) setEnabled(!!sub);
      } catch {
        if (!cancelled) setEnabled(false);
      }
    }
    check();
    return () => {
      cancelled = true;
    };
  }, []);
  return enabled;
}

/**
 * بطاقة "فلان قال إنه راجع معك" — تأكيد خفيف لطلب واحد محدَّد، لا علاقة
 * مستمرة (STEP 56). لا تكشف أي شيء من ورد الطالب الآخر غير الاسم
 * والتاريخ (نفس ما يرجعه /api/wards/buddy-requests بالضبط).
 */
function BuddyRequestsCard() {
  const [requests, setRequests] = useState<BuddyRequest[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = () => {
    fetch("/api/wards/buddy-requests")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { requests?: BuddyRequest[] } | null) => setRequests(data?.requests ?? []))
      .catch(() => {});
  };

  useEffect(load, []);

  async function respond(wardLogId: number, action: "confirm" | "decline") {
    setBusyId(wardLogId);
    try {
      await fetch("/api/wards/buddy-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wardLogId, action }),
      });
      setRequests((prev) => prev.filter((r) => r.wardLogId !== wardLogId));
    } catch {
      load();
    } finally {
      setBusyId(null);
    }
  }

  if (requests.length === 0) return null;

  return (
    <div className="space-y-2">
      {requests.map((r) => (
        <SurfaceCard key={r.wardLogId} className="border-accent/60 bg-accent-soft px-4 py-3">
          <p className="text-sm text-foreground">
            🤝 <span className="font-semibold">{r.requesterName}</span> قال إنه راجع معك يوم {r.date}
          </p>
          <div className="mt-3 flex gap-2">
            <Button
              disabled={busyId === r.wardLogId}
              onClick={() => respond(r.wardLogId, "confirm")}
              className="min-h-11 flex-1"
            >
              نعم، راجعنا معاً
            </Button>
            <Button
              variant="ghost"
              disabled={busyId === r.wardLogId}
              onClick={() => respond(r.wardLogId, "decline")}
              className="min-h-11 flex-1"
            >
              لا، ما راجعنا
            </Button>
          </div>
        </SurfaceCard>
      ))}
    </div>
  );
}

/** حضور الطالب نفسه (آخر ٣٠ يوماً) — صامتة عند أي فشل، لا تؤثر على بقية اللوحة */
function useMyAttendance(): AttendanceSummary | null {
  const [summary, setSummary] = useState<AttendanceSummary | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/student/attendance")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { summary?: AttendanceSummary | null } | null) => {
        if (!cancelled) setSummary(data?.summary ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return summary;
}

/** خطة الطالب لهذا الشهر الهجري — صامتة عند أي فشل، لا تؤثر على بقية اللوحة */
function useMyPlan(): PlanView | null {
  const [plan, setPlan] = useState<PlanView | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/student/plan")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { plan?: PlanView | null } | null) => {
        if (!cancelled) setPlan(data?.plan ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return plan;
}

/**
 * B3 — تقدّم الأجزاء وعدّادات المسارات من التاريخ الكامل (لا آخر ٣٠
 * ورداً) — صامتة عند أي فشل، فتختفي البطاقتان فقط ولا تتعطل اللوحة.
 * الإعدادات معها: تعطيل التصنيف بجامع الحلقة يخفي عدّادات المسارات.
 */
function useMyProgress(): {
  progress: JuzProgress;
  trackCounts: { days7: ReviewTrackCounts; days30: ReviewTrackCounts };
  reviewTrackConfig: ReviewTrackConfig | null;
} | null {
  const [data, setData] = useState<{
    progress: JuzProgress;
    trackCounts: { days7: ReviewTrackCounts; days30: ReviewTrackCounts };
    reviewTrackConfig: ReviewTrackConfig | null;
  } | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/student/progress")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          json: {
            progress?: JuzProgress;
            trackCounts?: { days7: ReviewTrackCounts; days30: ReviewTrackCounts };
            reviewTrackConfig?: ReviewTrackConfig;
          } | null,
        ) => {
          if (!cancelled && json?.progress && json.trackCounts) {
            setData({ progress: json.progress, trackCounts: json.trackCounts, reviewTrackConfig: json.reviewTrackConfig ?? null });
          }
        },
      )
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return data;
}

/**
 * 009 (R18): هل تُعرض شبكة الأجزاء؟ من nav-context. null = لم يصل بعد (لا تُرسم لحظةً)،
 * وفشل الطلب = تُعرض (حلقة الجامع كما اليوم).
 */
function useJuzProgressEnabled(): boolean | null {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/student/nav-context")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { features?: { juz_progress?: boolean } } | null) => {
        if (!cancelled) setEnabled(json?.features?.juz_progress !== false);
      })
      .catch(() => {
        if (!cancelled) setEnabled(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return enabled;
}

export default function StudentDashboardPage() {
  const router = useRouter();
  const student = useStudentSession();
  const child = useIsChildStudent();
  const { logs, loadingLogs, months, loadingMonths, reviewTrackConfig, unit, wardsDaily } = useStudentWards();
  const reminderEnabled = useReminderEnabled();
  const attendance = useMyAttendance();
  const monthlyPlan = useMyPlan();

  const today = riyadhTodayISO();
  const myProgress = useMyProgress();
  const juzEnabled = useJuzProgressEnabled();

  const loggedToday = logs.some((l) => l.date === today);
  const lastHifz = useMemo(() => latestHifzProgress(logs), [logs]);
  const editableLastLogs = logs.slice(0, 5);

  const loading = loadingLogs || loadingMonths;
  const isNewStudent = !loading && logs.length === 0;

  // وضع الطفل: خط أكبر، أهداف ≥56px، نصوص أقصر في السطر
  const subText = child ? "text-base" : "text-[13px]";

  return (
    <div className={child ? "space-y-7" : "space-y-6"}>
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1
            className={`font-display font-bold leading-[1.4] pb-[0.3em] ${child ? "text-[40px]" : "text-[34px]"}`}
          >
            اليوم
          </h1>
          <p className={`mt-1 text-muted-foreground ${subText}`}>{todayDateLabel(today)}</p>
          <p className={`mt-0.5 ${child ? "text-lg font-semibold" : "text-sm"}`}>
            {student ? `السلام عليكم يا ${student.name}` : "أهلاً بك"}
          </p>
          <p className={`mt-0.5 text-muted-foreground ${subText}`}>{motivationForToday()}</p>
        </div>
        <ProgressRing
          done={loggedToday ? 1 : 0}
          total={1}
          ready={!loading}
          label={!loading ? `أنجزت ${loggedToday ? 1 : 0} من 1 من مهام اليوم` : "جارٍ تحميل تقدّم اليوم"}
          caption="مهام اليوم"
        />
      </header>

      <BuddyRequestsCard />

      <section aria-labelledby="student-tasks-title">
        <SectionTitle id="student-tasks-title">مهام اليوم</SectionTitle>
        {isNewStudent ? (
          <EmptyState
            icon={<BookIcon size={child ? 32 : 28} />}
            title="لم ترسل أي ورد بعد"
            text="سجّل حفظك ومراجعتك الأولى، ويصل معلّمك مباشرة أنك بدأت."
            action={
              <Link
                href="/student/log"
                className={`ink-press inline-flex items-center justify-center rounded-md bg-primary px-5 font-semibold text-on-primary transition-colors duration-200 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  child ? "min-h-14 text-base" : "min-h-11 text-sm"
                }`}
              >
                سجّل أول وردي
              </Link>
            }
          />
        ) : (
          <SurfaceCard padding="xs" aria-live="polite">
            <ListRow
              href="/student/log"
              icon={<BookIcon size={22} />}
              title="سجّل وردك"
              done={loggedToday}
              sub={loggedToday ? "سجّلت وردك اليوم" : "ما سجّلت وردك اليوم بعد"}
              trailing={loading ? <PillSkeleton /> : loggedToday ? <Pill tone="ok">تمّ ✓</Pill> : undefined}
            />
            {!child && (
              <ListRow
                href="/student/recitations"
                icon={<MicIcon size={22} />}
                title="سمّع"
                sub="سجّل تلاوتك وأرسلها لمعلّمك"
              />
            )}
            <ListRow
              href="/student/monthly"
              icon={<CalendarIcon size={22} />}
              title="التقرير الشهري"
              sub="أرقام حفظك ومراجعتك لكل شهر"
            />
            <ListRow
              href="/student/suggest"
              icon={<MessageIcon size={22} />}
              title="اقتراح أو بلاغ"
              sub="شاركنا ملاحظتك لتحسين التطبيق"
            />
            {reminderEnabled === false && (
              <ListRow
                href="/student/settings"
                icon={<BellIcon size={22} />}
                title="فعّل التذكير اليومي"
                sub="حتى لا يفوتك ورد"
              />
            )}
          </SurfaceCard>
        )}
      </section>

      {!isNewStudent && (
        <>
          <section aria-labelledby="student-stats-title">
            <SectionTitle id="student-stats-title">إحصاءاتي</SectionTitle>
            <StudentCharts wardsDaily={wardsDaily} months={months} attendance={attendance} />
          </section>

          {myProgress && (
            <section aria-labelledby="student-progress-title" className="space-y-3">
              <SectionTitle id="student-progress-title">تقدّمك</SectionTitle>
              {juzEnabled === true && (
                <JuzProgressCard
                  progress={myProgress.progress}
                  footer={
                    lastHifz && (
                      <p>
                        آخر ما وصلت: سورة {surahName(lastHifz.surah)} (صفحة {lastHifz.page})
                      </p>
                    )
                  }
                />
              )}
              {myProgress.reviewTrackConfig?.enabled !== false && (
                <ReviewTrackCountsCard
                  days7={myProgress.trackCounts.days7}
                  days30={myProgress.trackCounts.days30}
                  labels={reviewTrackLabels((myProgress.reviewTrackConfig ?? reviewTrackConfig).naming)}
                />
              )}
            </section>
          )}

          <section aria-labelledby="student-last-title">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h2 id="student-last-title" className="text-[15px] font-semibold text-muted-foreground">
                آخر أوراد
              </h2>
              <Link
                href="/student/wards"
                className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                كل أورادي
              </Link>
            </div>
            <ul className="space-y-2">
              {editableLastLogs.map((log) => (
                <WardListItem
                  key={log.id}
                  log={log}
                  onEdit={canEditWard(log.status) ? () => router.push(`/student/log?edit=${log.id}`) : undefined}
                  trackConfig={reviewTrackConfig}
                  unit={unit}
                />
              ))}
            </ul>
          </section>
        </>
      )}

      <MonthlyPlanCard view={monthlyPlan} />

      <section aria-labelledby="student-parent-title">
        <SectionTitle id="student-parent-title">👪 شارك مع ولي أمرك</SectionTitle>
        <SurfaceCard padding="md">
          <p className="mb-3 text-sm text-muted-foreground">أنشئ رابطاً يفتحه ولي أمرك ليتابع تقدّمك (قراءة فقط).</p>
          <ParentInviteLink
            endpoint="/api/student/parent-link"
            shareText={`رابط متابعة حفظي في الحلقة:\n١) افتح الرابط أدناه\n٢) أنشئ حسابك كولي أمر\n٣) أدخل رمز الربط (مضمن في الرابط) ليُربط حسابك بي تلقائياً`}
          />
        </SurfaceCard>
      </section>
    </div>
  );
}

/*
  رسوم لوحة الطالب (مواصفة 003) — أوراده اليومية بعرض كامل أولاً، ثم
  الحضور وصفحاته الشهرية جنباً إلى جنب، كلها من مسارات الصفحة نفسها
  (wards/mine + wards/monthly + student/attendance) بلا أي طلب إضافي.
*/
function StudentCharts({
  wardsDaily,
  months,
  attendance,
}: {
  wardsDaily: DailyPoint[];
  months: MonthlySummary[];
  attendance: AttendanceSummary | null;
}) {
  const wardsTotal = wardsDaily.reduce((sum, p) => sum + p.value, 0);
  const hifzBars = monthlyBars(months, (m) => m.hifzPages);
  const reviewBars = monthlyBars(months, (m) => m.reviewPages);

  return (
    <div className="space-y-3 sm:space-y-4">
      <Panel title="أورادي اليومية (٣٠ يوماً)">
        <AreaChart
          points={wardsDaily}
          ariaLabel={`أورادي يومياً خلال آخر ٣٠ يوماً، الإجمالي ${wardsTotal} ورداً`}
        />
      </Panel>

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        <AttendanceSummaryCard summary={attendance} />

        <Panel title="صفحات حفظي شهرياً">
          <BarChart
            ariaLabel={`صفحات الحفظ شهرياً: ${hifzBars.map((b) => `${b.label} ${b.value}`).join("، ")}`}
            bars={hifzBars.map((b) => ({ label: b.label, value: b.value, tone: TONES.accent100 }))}
          />
        </Panel>

        <Panel title="صفحات مراجعتي شهرياً">
          <BarChart
            ariaLabel={`صفحات المراجعة شهرياً: ${reviewBars.map((b) => `${b.label} ${b.value}`).join("، ")}`}
            bars={reviewBars.map((b) => ({ label: b.label, value: b.value, tone: TONES.accent70 }))}
          />
        </Panel>
      </div>
    </div>
  );
}
