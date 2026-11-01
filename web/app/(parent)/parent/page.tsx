"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { InView } from "@/components/motion/in-view";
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
import { STATUS_LABEL, statusTone } from "@/lib/student-ward-display";
import { formatScore } from "@/lib/error-grading";

type Child = { halaqahId: number; studentId: string; studentName: string; halaqahName: string };
type ChildDetail = {
  child: { name: string; halaqahName: string };
  summary: ParentChildSummary;
  reviewTrackConfig?: ReviewTrackConfig;
};

const keyOf = (c: { halaqahId: number; studentId: string }) => `${c.halaqahId}:${c.studentId}`;

// منحنى التخفيف المعتاد في الهوية (نفس EASE في InView وبطاقة الأجزاء)
const EASE = [0.22, 1, 0.36, 1] as const;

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
  const reduced = useReducedMotion();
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

  if (checking) return <p className="text-sm text-stone-500">جارٍ التحقق…</p>;

  if (!parent) {
    return (
      <div className="force-light rounded-2xl border border-stone-200 bg-white p-6 text-center">
        <p className="mb-3 text-sm text-stone-600">سجّل دخولك لمتابعة أبنائك.</p>
        <Link
          href="/parent/login"
          className="inline-block rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary"
        >
          تسجيل الدخول
        </Link>
      </div>
    );
  }

  if (children === null) return <p className="text-sm text-stone-500">جارٍ التحميل…</p>;

  if (children.length === 0) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center">
          <p className="mb-1 text-2xl">👪</p>
          <p className="mb-1 font-naskh text-lg font-bold text-stone-800">لا أبناء مرتبطون بعد</p>
          <p className="mb-4 text-sm text-stone-500">
            اطلب رابط الدعوة من معلّم الحلقة أو من ابنك (من لوحته ← «شارك مع ولي أمرك»)، ثم افتحه من هذا الجهاز.
          </p>
          <Link
            href="/parent/help"
            className="inline-block rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary"
          >
            كيف أربط ابني؟
          </Link>
        </div>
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
    <div className="space-y-5">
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
              className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm font-semibold ${
                keyOf(c) === activeKey
                  ? "border-primary bg-primary text-white"
                  : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
              }`}
            >
              {c.studentName}
            </button>
          ))}
        </div>
      )}

      {/* T6: انتقال خفيف عند تبديل الابن — تلاشٍ وصعود ٨px (أسلوب InView
          نفسه) ≤150ms لكل اتجاه، وmode="wait" حتى لا يتراكب لوحان أثناء
          التبديل. مع تفضيل «تقليل الحركة» يُبدَّل فوراً بلا أي حركة.
          دلالات التبويب (role/aria-selected/ترتيب التركيز) كما هي. */}
      {reduced ? (
        <ChildPanel key={activeKey} child={active} />
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeKey}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.15, ease: EASE }}
          >
            <ChildPanel child={active} />
          </motion.div>
        </AnimatePresence>
      )}

      <div className="rounded-2xl border border-stone-200 bg-white p-4">
        <h2 className="mb-2 text-sm font-semibold text-stone-700">الإشعارات</h2>
        <ParentPushToggle />
        <div className="mt-3 border-t border-stone-200 pt-3">
          <ParentWhatsappCard />
        </div>
      </div>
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

  if (detail === null) return <p className="text-sm text-stone-500">جارٍ تحميل بيانات {child.studentName}…</p>;
  if (detail === "error") return <p className="text-sm text-destructive">تعذّر تحميل البيانات.</p>;

  const { summary } = detail;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-xl font-bold text-stone-800">{child.studentName}</h1>
        <p className="text-xs text-stone-500">حلقة «{child.halaqahName}»</p>
      </div>

      <ChildCharts summary={summary} attendance={attendance} />

      <InView>
        <JuzProgressCard
          progress={summary.juzProgress}
          footer={
            summary.lastHifz && (
              <p>آخر ما وصل إليه: سورة {summary.lastHifz.surah} (صفحة {summary.lastHifz.page})</p>
            )
          }
        />
      </InView>

      {detail.reviewTrackConfig?.enabled !== false && (
        <InView>
          <ReviewTrackCountsCard
            days7={summary.trackCounts.days7}
            days30={summary.trackCounts.days30}
            labels={reviewTrackLabels((detail.reviewTrackConfig ?? DEFAULT_REVIEW_TRACK_CONFIG).naming)}
          />
        </InView>
      )}

      <MonthlyPlanCard view={monthlyPlan} title="خطة هذا الشهر" />

      <ParentDisciplineCard child={child} />

      {recitations.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-stone-700">آخر التلاوات</h2>
          <ul className="space-y-2">
            {recitations.map((r) => (
              <RecitationCard key={r.id} item={r} />
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-stone-700">أوراد آخر ١٤ يوماً</h2>
        {summary.wards.length === 0 ? (
          <p className="rounded-2xl border border-stone-200 bg-white p-4 text-sm text-stone-500">
            لا أوراد مسجّلة في آخر ١٤ يوماً.
          </p>
        ) : (
          <ul className="space-y-2">
            {summary.wards.map((w, i) => (
              <li key={`${w.date}-${i}`} className="rounded-2xl border border-stone-200 bg-white p-3.5">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="tabular text-sm font-semibold text-stone-700">{w.date}</span>
                  <span className="flex items-center gap-1.5">
                    {/* 001 T030: شارة «سجّله المعلّم» لورده سجّله المعلّم عن الطالب */}
                    {w.recordedVia === "teacher" && (
                      <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-ink">
                        سجّله المعلّم
                      </span>
                    )}
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusTone(w.status)}`}>
                      {STATUS_LABEL[w.status]}
                    </span>
                  </span>
                </div>
                {w.hifz && <p className="text-sm text-stone-600">حفظ: {w.hifz}</p>}
                {w.review && <p className="text-sm text-stone-600">مراجعة: {w.review}</p>}
                {w.teacherNote && <p className="mt-1 text-sm text-stone-600">ملاحظة المعلّم: {w.teacherNote}</p>}
                {w.score !== undefined && w.band && (
                  <p className="tabular mt-1 text-sm font-semibold text-accent-ink">
                    الدرجة {formatScore(w.score)} · {w.band}
                  </p>
                )}
                {!w.hifz && !w.review && <p className="text-sm text-stone-400">—</p>}
              </li>
            ))}
          </ul>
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
