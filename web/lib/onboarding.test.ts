import { describe, expect, it } from "vitest";
import {
  ONBOARDING_CUTOFF,
  ONBOARDING_WINDOW_DAYS,
  deriveOnboarding,
  type OnboardingInput,
} from "./onboarding";

const CUTOFF = Date.parse(ONBOARDING_CUTOFF);
const DAY = 24 * 60 * 60 * 1000;
const iso = (ms: number) => new Date(ms).toISOString();

/** حساب جديد فارغ أُنشئ بعد القطع بيوم واحد، و«الآن» بعده بيومين */
function base(over: Partial<OnboardingInput> = {}): OnboardingInput {
  return {
    stage: null,
    students: 0,
    hasAttendance: false,
    hasWard: false,
    createdAt: iso(CUTOFF + DAY),
    role: "supervisor",
    dismissed: false,
    now: CUTOFF + 3 * DAY,
    ...over,
  };
}

describe("deriveOnboarding", () => {
  it("أ) حساب بلا أي بيانات: تظهر وخطوة المستوى هي التالية", () => {
    const r = deriveOnboarding(base());
    expect(r.show).toBe(true);
    expect(r.next).toBe("stage");
    expect(r.hasAnyData).toBe(false);
  });

  it("ب) أضاف طلاباً: الخطوة 2 مكتملة وتتقدّم الثالثة", () => {
    const r = deriveOnboarding(base({ stage: "primary", students: 4 }));
    expect(r.show).toBe(true);
    expect(r.steps.students).toBe(true);
    expect(r.next).toBe("attendance");
  });

  it("ج) حضور وورد مسجّلان: لا تظهر", () => {
    const r = deriveOnboarding(base({ students: 3, hasAttendance: true, hasWard: true }));
    expect(r.show).toBe(false);
    expect(r.next).toBe("stage");
  });

  it("د) حساب قبل القطع له طلاب بلا حضور: لا تظهر (سيناريو 4)", () => {
    const r = deriveOnboarding(base({ students: 12, createdAt: iso(CUTOFF - 200 * DAY) }));
    expect(r.show).toBe(false);
  });

  it("هـ) حساب قديم بلا بيانات إطلاقاً: تظهر", () => {
    const r = deriveOnboarding(base({ createdAt: iso(CUTOFF - 200 * DAY) }));
    expect(r.show).toBe(true);
  });

  it("و) حساب بعد القطع عمره أكثر من 14 يوماً وله بيانات: لا تظهر", () => {
    const now = CUTOFF + (ONBOARDING_WINDOW_DAYS + 5) * DAY;
    const r = deriveOnboarding(base({ students: 2, now }));
    expect(r.show).toBe(false);
  });

  it("و2) على حافة 14 يوماً تظهر، وبعدها بلحظة لا تظهر", () => {
    const created = CUTOFF + DAY;
    const edge = created + ONBOARDING_WINDOW_DAYS * DAY;
    expect(deriveOnboarding(base({ students: 2, createdAt: iso(created), now: edge })).show).toBe(true);
    expect(deriveOnboarding(base({ students: 2, createdAt: iso(created), now: edge + 1 })).show).toBe(false);
  });

  it("ز) المعلّم المساعد لا يرى البداية دائماً", () => {
    expect(deriveOnboarding(base({ role: "assistant" })).show).toBe(false);
    expect(deriveOnboarding(base({ role: "assistant", students: 1 })).show).toBe(false);
  });

  it("ح) «لاحقاً» تخفيها", () => {
    expect(deriveOnboarding(base({ dismissed: true })).show).toBe(false);
  });

  it("ط) أوراد أو حضور بلا طلاب: hasAnyData صحيح", () => {
    expect(deriveOnboarding(base({ hasWard: true })).hasAnyData).toBe(true);
    expect(deriveOnboarding(base({ hasAttendance: true })).hasAnyData).toBe(true);
  });

  it("ي) createdAt غير صالح: لا تظهر لحساب له بيانات ولا يكسر", () => {
    expect(deriveOnboarding(base({ students: 3, createdAt: "ليس تاريخاً" })).show).toBe(false);
    expect(deriveOnboarding(base({ students: 3, createdAt: null })).show).toBe(false);
    // وبلا بيانات تظهر رغم فساد التاريخ
    expect(deriveOnboarding(base({ createdAt: "x" })).show).toBe(true);
  });

  it("الخطوات كلها مكتملة: next فارغ", () => {
    const r = deriveOnboarding(
      base({ stage: "secondary", students: 1, hasAttendance: true, hasWard: true }),
    );
    expect(r.next).toBeNull();
  });
});
