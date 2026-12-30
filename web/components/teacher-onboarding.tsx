"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { useTeacherNav } from "@/components/teacher-nav-context";
import { profileFor, STAGES, STAGE_LABEL_AR, type HalaqahStage } from "@/lib/halaqah-stage";
import { deriveOnboarding, type OnboardingFacts, type OnboardingStepKey } from "@/lib/onboarding";
import { wardsEntryHref } from "@/lib/teacher-nav";

/*
  البداية الموجّهة (003 US3): بطاقة من ثلاث خطوات مرقّمة أعلى «اليوم»، تُحسب من
  بيانات الحلقة (GET /api/teacher/onboarding) عبر lib/onboarding.ts. زر رئيسي
  واحد للخطوة التالية، وبقية الخطوات روابط ثانوية. «لاحقاً» تفضيل تجميلي في
  المتصفح فقط (try/catch)؛ الشاشة نفسها لا تُخزَّن في أي مكان.
*/

export const ONBOARDING_DISMISS_KEY = "teacher-onboarding-dismissed";

function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDING_DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

const PRIMARY_LINK =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-colors duration-200 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const SECONDARY_LINK =
  "inline-flex min-h-11 items-center rounded-md border border-border bg-surface px-3 py-2 text-sm font-medium text-foreground transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function StepMark({ n, done }: { n: number; done: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`tabular flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
        done ? "bg-success-soft text-success" : "bg-muted text-muted-foreground"
      }`}
    >
      {done ? "✓" : n}
    </span>
  );
}

export function TeacherOnboarding() {
  const nav = useTeacherNav();
  // الحقائق + تفضيل «لاحقاً» + «الآن» تُقرأ معاً عند وصول الاستجابة (لا setState متزامن في التأثير)
  const [view, setView] = useState<{ facts: OnboardingFacts; dismissed: boolean; now: number } | null>(null);
  const [importEnabled, setImportEnabled] = useState(false);
  const [pickedStage, setPickedStage] = useState<HalaqahStage | "">("");
  const [saving, setSaving] = useState(false);
  const [stageError, setStageError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/teacher/onboarding")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: OnboardingFacts | null) => {
        if (!cancelled && data) setView({ facts: data, dismissed: readDismissed(), now: Date.now() });
      })
      .catch(() => {});
    fetch("/api/teacher/import")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { enabled?: boolean } | null) => {
        if (!cancelled && data?.enabled) setImportEnabled(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!view) return null;
  const { facts } = view;
  const state = deriveOnboarding({ ...facts, dismissed: view.dismissed, now: view.now });
  if (!state.show) return null;

  const { steps, next } = state;
  const wardsHref = wardsEntryHref({ stage: facts.stage, hasMosque: nav.hasMosque, queueReady: nav.queueReady });
  const teacherRecords = profileFor(facts.stage).teacherRecords;
  const wardLabel = teacherRecords ? "سجّل أول ورد" : "افتح أوراد الطلاب";

  async function saveStage() {
    if (!pickedStage || saving) return;
    setSaving(true);
    setStageError(false);
    try {
      const res = await fetch("/api/teacher/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: pickedStage }),
      });
      if (!res.ok) throw new Error("failed");
      setView((prev) => (prev ? { ...prev, facts: { ...prev.facts, stage: pickedStage } } : prev));
    } catch {
      setStageError(true);
    } finally {
      setSaving(false);
    }
  }

  function dismiss() {
    try {
      window.localStorage.setItem(ONBOARDING_DISMISS_KEY, "1");
    } catch {
      // التخزين غير متاح: يكفي إخفاؤها في هذه الصفحة
    }
    setView((prev) => (prev ? { ...prev, dismissed: true } : prev));
  }

  const itemClass = (key: OnboardingStepKey | "attendance-ward") =>
    `flex gap-3 rounded-xl p-3 ${
      key === next || (key === "attendance-ward" && (next === "attendance" || next === "ward"))
        ? "border border-border bg-accent-soft"
        : "border border-transparent"
    }`;

  return (
    <section aria-labelledby="onboarding-title" className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="onboarding-title" className="font-display text-xl font-bold">
            ابدأ حلقتك في ثلاث خطوات
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">خطوات قصيرة تجهّز حلقتك. تبقى هنا حتى تكتمل.</p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="min-h-11 shrink-0 cursor-pointer rounded-md px-3 text-sm text-muted-foreground transition-colors duration-200 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          لاحقاً
        </button>
      </div>

      <ol className="mt-3 space-y-2">
        <li className={itemClass("stage")}>
          <StepMark n={1} done={steps.stage} />
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold">
              اختر مستوى الحلقة
              {steps.stage && facts.stage && (
                <span className="ms-2 text-sm font-normal text-muted-foreground">{STAGE_LABEL_AR[facts.stage]}</span>
              )}
            </h3>
            <p className="mt-0.5 text-sm text-muted-foreground">
              المستوى يحدد طريقة تسجيل الورد: في الابتدائي تسجّله أنت عن الطالب، وفي غيره يرسله الطالب وتعتمده أنت.
            </p>
            {!steps.stage && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <select
                  aria-label="مستوى الحلقة"
                  value={pickedStage}
                  onChange={(e) => setPickedStage(e.target.value as HalaqahStage | "")}
                  className="min-h-11 rounded-md border border-border bg-surface px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <option value="">اختر المستوى</option>
                  {STAGES.map((s) => (
                    <option key={s} value={s}>
                      {STAGE_LABEL_AR[s]}
                    </option>
                  ))}
                </select>
                {next === "stage" ? (
                  <Button className="min-h-11 px-4" onClick={saveStage} disabled={!pickedStage || saving}>
                    {saving ? "جارٍ الحفظ…" : "احفظ المستوى"}
                  </Button>
                ) : (
                  <Button variant="ghost" className="min-h-11 px-4" onClick={saveStage} disabled={!pickedStage || saving}>
                    احفظ المستوى
                  </Button>
                )}
              </div>
            )}
            {stageError && (
              <p role="alert" className="mt-1 text-sm text-destructive">
                تعذّر حفظ المستوى. حاول مرة أخرى.
              </p>
            )}
          </div>
        </li>

        <li className={itemClass("students")}>
          <StepMark n={2} done={steps.students} />
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold">أضف طلابك</h3>
            <p className="mt-0.5 text-sm text-muted-foreground">أضف أسماء طلابك لتبدأ تسجيل الحضور والأوراد.</p>
            {!steps.students && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Link href="/students" className={next === "students" ? PRIMARY_LINK : SECONDARY_LINK}>
                  أضف طلابك
                </Link>
                {importEnabled && (
                  <Link href="/students/import" className={SECONDARY_LINK}>
                    استيراد قائمة
                  </Link>
                )}
              </div>
            )}
          </div>
        </li>

        <li className={itemClass("attendance-ward")}>
          <StepMark n={3} done={steps.attendance && steps.ward} />
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold">سجّل أول حضور وأول ورد</h3>
            <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
              <li>
                <span aria-hidden="true">{steps.attendance ? "✓ " : "○ "}</span>
                الحضور
                {steps.attendance && <span className="sr-only"> (تم)</span>}
              </li>
              <li>
                <span aria-hidden="true">{steps.ward ? "✓ " : "○ "}</span>
                الورد
                {steps.ward && <span className="sr-only"> (تم)</span>}
              </li>
            </ul>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {!steps.attendance && (
                <Link href="/attendance" className={next === "attendance" ? PRIMARY_LINK : SECONDARY_LINK}>
                  سجّل أول حضور
                </Link>
              )}
              {!steps.ward && (
                <Link href={wardsHref} className={next === "ward" ? PRIMARY_LINK : SECONDARY_LINK}>
                  {wardLabel}
                </Link>
              )}
            </div>
          </div>
        </li>
      </ol>
    </section>
  );
}

/** زر «أعد فتح البداية» في صفحة المساعدة: يمسح التأجيل ويعيد المعلّم للرئيسية */
export function ReopenOnboardingButton() {
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      className="min-h-11 px-4"
      onClick={() => {
        try {
          window.localStorage.removeItem(ONBOARDING_DISMISS_KEY);
        } catch {
          // لا شيء لمسحه
        }
        router.push("/");
      }}
    >
      عرض خطوات البداية من جديد
    </Button>
  );
}
