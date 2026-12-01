/*
  البداية الموجّهة للمعلّم (003 US3): دالة نقية تحسب من بيانات الحلقة وحدها
  هل تظهر شاشة البداية وأي خطوة هي التالية. بلا React ولا DOM ولا قاعدة بيانات
  حتى تُختبر مباشرة. لا عمود جديد: الحالة كلها مشتقّة من بيانات قائمة، و«لاحقاً»
  تفضيل تجميلي في المتصفح فقط.
*/

import type { HalaqahStage } from "./halaqah-stage";

/** مدة بقاء البداية لحساب جديد (بالأيام) إن بقيت خطواته غير مكتملة */
export const ONBOARDING_WINDOW_DAYS = 14;

/**
 * تاريخ إطلاق الميزة: الحسابات المنشأة قبله لا ترى البداية إلا إن كانت بلا
 * أي بيانات إطلاقاً (حساب قائم لم يُستعمل). حماية المعلّمين القائمين (FR-013).
 * قيمة مؤقتة صريحة — تُضبط عند الإطلاق (T058) إلى يوم الدمج الفعلي.
 */
export const ONBOARDING_CUTOFF = "2026-12-01T00:00:00Z";

export type OnboardingFacts = {
  stage: HalaqahStage | null;
  students: number;
  hasAttendance: boolean;
  hasWard: boolean;
  /** وقت إنشاء حساب المعلّم (نص كما في القاعدة) — قد يكون غير صالح */
  createdAt: string | null;
  role: "supervisor" | "assistant" | null;
};

export type OnboardingInput = OnboardingFacts & {
  /** ضغط المعلّم «لاحقاً» (من المتصفح) */
  dismissed: boolean;
  now: Date | number;
};

export type OnboardingStepKey = "stage" | "students" | "attendance" | "ward";

export type OnboardingState = {
  show: boolean;
  hasAnyData: boolean;
  /** إكمال كل خطوة: الخطوة الثالثة تُعرض كخطوتين فرعيتين (attendance، ward) */
  steps: Record<OnboardingStepKey, boolean>;
  /** الخطوة التالية بالترتيب، أو null إن اكتملت كلها */
  next: OnboardingStepKey | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const STEP_ORDER: OnboardingStepKey[] = ["stage", "students", "attendance", "ward"];

function toMs(value: Date | number): number {
  return value instanceof Date ? value.getTime() : value;
}

export function deriveOnboarding(input: OnboardingInput): OnboardingState {
  const steps: Record<OnboardingStepKey, boolean> = {
    stage: input.stage !== null,
    students: input.students > 0,
    attendance: input.hasAttendance,
    ward: input.hasWard,
  };
  const next = STEP_ORDER.find((key) => !steps[key]) ?? null;
  const hasAnyData = input.students > 0 || input.hasAttendance || input.hasWard;
  const state = (show: boolean): OnboardingState => ({ show, hasAnyData, steps, next });

  if (input.role === "assistant") return state(false);
  if (input.dismissed) return state(false);
  if (input.hasAttendance && input.hasWard) return state(false);

  // لا بيانات إطلاقاً: حساب جديد فعلاً (أو قائم لم يُستعمل) فتظهر
  if (!hasAnyData) return state(true);

  // حساب له بيانات: يرى البداية فقط إن كان جديداً بعد الإطلاق وضمن النافذة
  const created = input.createdAt ? Date.parse(input.createdAt) : Number.NaN;
  if (Number.isNaN(created)) return state(false);
  if (created < Date.parse(ONBOARDING_CUTOFF)) return state(false);
  const ageDays = (toMs(input.now) - created) / DAY_MS;
  return state(ageDays <= ONBOARDING_WINDOW_DAYS);
}
