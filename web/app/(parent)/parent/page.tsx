"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useParentSession } from "@/components/parent-shell";
import { ParentHowToCard } from "@/components/parent-how-to";
import { ParentPushToggle } from "@/components/parent-push-toggle";
import { ParentWhatsappCard } from "@/components/parent-whatsapp-card";
import { AttendanceSummaryCard } from "@/components/attendance-summary";
import { AreaChart, Donut, Panel, TONES, type Tone } from "@/components/charts";
import { safePct } from "@/lib/chart-series";
import type { AttendanceSummary } from "@/lib/attendance";
import { MonthlyPlanCard } from "@/components/monthly-plan-card";
import { RecitationCard } from "@/components/recitation-card";
import { ParentDisciplineCard } from "@/components/parent-discipline-card";
import type { RecitationView } from "@/lib/recitations";
import type { PlanView } from "@/lib/monthly-plan";
import { wardStatusCounts, type ParentChildSummary } from "@/lib/parent-summary";
import { JuzProgressCard } from "@/components/juz-progress";
import { ReviewTrackCountsCard } from "@/components/review-track-bits";
import { reviewTrackLabels, DEFAULT_REVIEW_TRACK_CONFIG, type ReviewTrackConfig } from "@/lib/review-track-config";
import { STATUS_LABEL } from "@/lib/student-ward-display";
import { formatScore } from "@/lib/error-grading";
import { riyadhTodayISO } from "@/lib/riyadh-date";
import { EmptyState, Pill, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { UsersIcon } from "@/components/icons";
import type { WardStatus } from "@/lib/types";

type Child = { halaqahId: number; studentId: string; studentName: string; halaqahName: string };
type ChildDetail = {
  child: { name: string; halaqahName: string };
  summary: ParentChildSummary;
  reviewTrackConfig?: ReviewTrackConfig;
  /** 009: غياب الحقل = ظاهرة (حلقة الجامع كما اليوم) */
  features?: { juz_progress?: boolean };
};

/** ألوان رقاقة حالة الورد بالرموز فقط (محلية: STATUS_STYLE المشتركة فيها لون ثابت) */
const WARD_TONE: Record<WardStatus, string> = {
  new: "bg-accent-soft text-accent-ink",
  seen: "bg-muted text-muted-foreground",
  approved: "bg-success-soft text-success",
  needs_revision: "bg-destructive-soft text-destructive",
};

const LINK_BUTTON =
  "ink-press inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-5 text-sm font-semibold text-on-primary transition-colors duration-200 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

const keyOf = (c: { halaqahId: number; studentId: string }) => `${c.halaqahId}:${c.studentId}`;

export default function ParentDashboardPage() {
  return (
    <Suspense>
      <Dashboard />
    </Suspense>
  );
}

function Dashboard() {
  const { parent, checking } = useParentSession();
  const router = useRouter();
  const params = useSearchParams();
  const parentId = parent?.id ?? null;

  const [children, setChildren] = useState<Child[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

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

  if (checking) return <p className="text-sm text-muted-foreground">جارٍ التحقق…</p>;

  if (!parent) {
    return (
      <div className="space-y-6">
        <header>
          <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">أبنائي</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">متابعة الحفظ والمراجعة والحضور</p>
        </header>
        <EmptyState
          icon={<UsersIcon size={28} />}
          title="سجّل دخولك لمتابعة أبنائك."
          action={
            <Link href="/parent/login" className={LINK_BUTTON}>
              تسجيل الدخول
            </Link>
          }
        />
      </div>
    );
  }

  if (children === null) {
    return (
      <div className="space-y-4" role="status" aria-label="جارٍ التحميل">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-28" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  if (children.length === 0) {
    return (
      <div className="space-y-6">
        <header>
          <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">أبنائي</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">متابعة الحفظ والمراجعة والحضور</p>
        </header>
        <EmptyState
          icon={<UsersIcon size={28} />}
          title="لا أبناء مرتبطون بعد"
          text="اطلب رابط الدعوة من معلّم الحلقة أو من ابنك (من لوحته ← «شارك مع ولي أمرك»)، ثم افتحه من هذا الجهاز."
          action={
            <Link href="/parent/help" className={LINK_BUTTON}>
              كيف أربط ابني؟
            </Link>
          }
        />
        <ParentHowToCard />
      </div>
    );
  }

  const fromUrl = `${params.get("halaqah")}:${params.get("student")}`;
  const activeKey =
    selected && children.some((c) => keyOf(c) === selected)
      ? selected
      : children.some((c) => keyOf(c) === fromUrl)
        ? fromUrl
        : keyOf(children[0]);
  const active = children.find((c) => keyOf(c) === activeKey)!;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">أبنائي</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">متابعة الحفظ والمراجعة والحضور</p>
      </header>

      {children.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="الأبناء">
          {children.map((c) => (
            <button
              key={keyOf(c)}
              type="button"
              role="tab"
              aria-selected={keyOf(c) === activeKey}
              onClick={() => {
                setSelected(keyOf(c));
                router.replace("/parent");
              }}
              className={`ink-press min-h-11 cursor-pointer rounded-full border px-5 text-sm font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                keyOf(c) === activeKey
                  ? "border-primary bg-primary text-on-primary"
                  : "border-border bg-surface text-muted-foreground hover:bg-muted"
              }`}
            >
              {c.studentName}
            </button>
          ))}
        </div>
      )}

      <ChildPanel key={activeKey} child={active} />

      <section aria-labelledby="parent-notify-title">
        <SectionTitle id="parent-notify-title">الإشعارات</SectionTitle>
        <SurfaceCard padding="md">
          <ParentPushToggle />
          <div className="mt-3 border-t border-border pt-3">
            <ParentWhatsappCard />
          </div>
        </SurfaceCard>
      </section>
    </div>
  );
}

/** حضور الابن (آخر ٣٠ يوماً) — صامتة عند الفشل ولا تعطّل بقية اللوحة */
function useChildAttendance(child: Child): AttendanceSummary | null {
  const [summary, setSummary] = useState<AttendanceSummary | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/parent/attendance?halaqah=${child.halaqahId}&student=${encodeURIComponent(child.studentId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { summary?: AttendanceSummary | null } | null) => {
        if (!cancelled) setSummary(data?.summary ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [child.halaqahId, child.studentId]);
  return summary;
}

/** خطة الابن لهذا الشهر الهجري — صامتة عند الفشل ولا تعطّل بقية اللوحة */
function useChildPlan(child: Child): PlanView | null {
  const [plan, setPlan] = useState<PlanView | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/parent/plan?halaqahId=${child.halaqahId}&studentId=${encodeURIComponent(child.studentId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { plan?: PlanView | null } | null) => {
        if (!cancelled) setPlan(data?.plan ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [child.halaqahId, child.studentId]);
  return plan;
}

/** آخر تلاوات الابن — صامتة عند الفشل ولا تعطّل بقية اللوحة */
function useChildRecitations(child: Child): RecitationView[] {
  const [items, setItems] = useState<RecitationView[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/parent/recitations?halaqah=${child.halaqahId}&student=${encodeURIComponent(child.studentId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { recitations?: RecitationView[] } | null) => {
        if (!cancelled) setItems(data?.recitations ?? []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [child.halaqahId, child.studentId]);
  return items;
}

function ChildPanel({ child }: { child: Child }) {
  // null = لم يُجلب بعد، "error" = تعذّر، وإلا البيانات
  const [detail, setDetail] = useState<ChildDetail | "error" | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/parent/child?halaqah=${child.halaqahId}&student=${encodeURIComponent(child.studentId)}`)
      .then((res): Promise<ChildDetail | "error"> => (res.ok ? res.json() : Promise.resolve("error")))
      .then((data) => {
        if (!cancelled) setDetail(data);
      })
      .catch(() => {
        if (!cancelled) setDetail("error");
      });
    return () => {
      cancelled = true;
    };
  }, [child.halaqahId, child.studentId]);

  const attendance = useChildAttendance(child);
  const monthlyPlan = useChildPlan(child);
  const recitations = useChildRecitations(child);

  if (detail === null) {
    return (
      <div className="space-y-4" role="status" aria-label={`جارٍ تحميل بيانات ${child.studentName}`}>
        <Skeleton className="h-24" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      </div>
    );
  }
  if (detail === "error") {
    return (
      <SurfaceCard padding="md">
        <p className="text-sm text-destructive">تعذّر تحميل البيانات.</p>
      </SurfaceCard>
    );
  }

  const { summary } = detail;
  const today = riyadhTodayISO();
  const loggedToday = summary.wards.some((w) => w.date === today);

  return (
    <div className="space-y-6">
      <SurfaceCard padding="md">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold">{child.studentName}</h2>
            <p className="mt-0.5 text-[13px] text-muted-foreground">حلقة «{child.halaqahName}»</p>
          </div>
          {loggedToday ? <Pill tone="ok">سجّل وردَه اليوم ✓</Pill> : <Pill>لم يسجّل اليوم</Pill>}
        </div>
      </SurfaceCard>

      <section aria-labelledby="parent-stats-title">
        <SectionTitle id="parent-stats-title">إحصاءات</SectionTitle>
        <ChildCharts summary={summary} attendance={attendance} />
      </section>

      {detail.features?.juz_progress !== false && (
        <JuzProgressCard
          progress={summary.juzProgress}
          footer={
            summary.lastHifz && (
              <p>آخر ما وصل إليه: سورة {summary.lastHifz.surah} (صفحة {summary.lastHifz.page})</p>
            )
          }
        />
      )}

      {detail.reviewTrackConfig?.enabled !== false && (
        <ReviewTrackCountsCard
          days7={summary.trackCounts.days7}
          days30={summary.trackCounts.days30}
          labels={reviewTrackLabels((detail.reviewTrackConfig ?? DEFAULT_REVIEW_TRACK_CONFIG).naming)}
        />
      )}

      <MonthlyPlanCard view={monthlyPlan} title="خطة هذا الشهر" />

      <ParentDisciplineCard child={child} />

      {recitations.length > 0 && (
        <section aria-labelledby="parent-recitations-title">
          <SectionTitle id="parent-recitations-title">آخر التلاوات</SectionTitle>
          <ul className="space-y-2">
            {recitations.map((r) => (
              <RecitationCard key={r.id} item={r} />
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="parent-wards-title">
        <SectionTitle id="parent-wards-title">أوراد آخر ١٤ يوماً</SectionTitle>
        {summary.wards.length === 0 ? (
          <EmptyState title="لا أوراد مسجّلة في آخر ١٤ يوماً." />
        ) : (
          <SurfaceCard padding="xs">
            <ul className="divide-y divide-border">
              {summary.wards.map((w, i) => (
                <li key={`${w.date}-${i}`} className="px-3 py-3">
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <span className="tabular text-sm font-semibold">{w.date}</span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      {/* 001 T030: شارة «سجّله المعلّم» لورده سجّله المعلّم عن الطالب */}
                      {w.recordedVia === "teacher" && <Pill>سجّله المعلّم</Pill>}
                      <span
                        className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${WARD_TONE[w.status]}`}
                      >
                        {STATUS_LABEL[w.status]}
                      </span>
                    </span>
                  </div>
                  {w.hifz && <p className="text-sm text-muted-foreground">حفظ: {w.hifz}</p>}
                  {w.review && <p className="text-sm text-muted-foreground">مراجعة: {w.review}</p>}
                  {w.teacherNote && <p className="mt-1 text-sm text-muted-foreground">ملاحظة المعلّم: {w.teacherNote}</p>}
                  {w.score !== undefined && w.band && (
                    <p className="tabular mt-1 text-sm font-semibold text-accent-ink">
                      الدرجة {formatScore(w.score)} · {w.band}
                    </p>
                  )}
                  {!w.hifz && !w.review && <p className="text-sm text-muted-foreground">—</p>}
                </li>
              ))}
            </ul>
          </SurfaceCard>
        )}
      </section>
    </div>
  );
}

/*
  رسوم متابعة الابن (مواصفة 003) — أوراده اليومية بعرض كامل أولاً، ثم
  حضوره وحالات أوراده الأخيرة جنباً إلى جنب، كلها من مسارات الصفحة
  نفسها (parent/child + parent/attendance) بلا أي طلب إضافي.
*/

/** ألوان حالات الورد — نفس دلالات القائمة أدناه (معتمد أخضر، الإعادة أحمر) */
const WARD_STATUS_TONES: Record<keyof typeof STATUS_LABEL, Tone> = {
  new: TONES.accent45,
  seen: TONES.accent100,
  approved: TONES.success,
  needs_revision: TONES.destructive,
};

function ChildCharts({
  summary,
  attendance,
}: {
  summary: ParentChildSummary;
  attendance: AttendanceSummary | null;
}) {
  const wardsTotal = summary.wardsDaily.reduce((sum, p) => sum + p.value, 0);
  const statusCounts = wardStatusCounts(summary.wards);
  const wardsCounted = statusCounts.reduce((sum, s) => sum + s.count, 0);

  return (
    <div className="space-y-3 sm:space-y-4">
      <Panel title="أوراد الابن اليومية (٣٠ يوماً)">
        <AreaChart
          points={summary.wardsDaily}
          ariaLabel={`أوراد الابن يومياً خلال آخر ٣٠ يوماً، الإجمالي ${wardsTotal} ورداً`}
        />
      </Panel>

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        <AttendanceSummaryCard summary={attendance} />

        <Panel title="حالات أوراد آخر ١٤ يوماً">
          <Donut
            total={wardsCounted}
            centerLabel="ورد"
            ariaLabel={`حالات أوراد آخر ١٤ يوماً: ${statusCounts.map((s) => `${STATUS_LABEL[s.status]} ${s.count}`).join("، ")}`}
            slices={statusCounts.map((s) => ({
              label: STATUS_LABEL[s.status],
              value: s.count,
              pct: safePct(s.count, wardsCounted),
              tone: WARD_STATUS_TONES[s.status],
            }))}
          />
        </Panel>
      </div>
    </div>
  );
}
