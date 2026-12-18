import { describe, expect, it } from "vitest";
import {
  FEATURES,
  FEATURE_REGISTRY,
  STANDALONE_FEATURES,
  getAnyFeature,
  getFeature,
  standaloneFeatureCards,
} from "./features";

/** المفاتيح الثمانية والعشرون كما كانت قبل 009 — بالترتيب نفسه (توافق خلفي للجوامع) */
const MOSQUE_KEYS_IN_ORDER = [
  "halaqat",
  "registration",
  "stats",
  "brain",
  "families",
  "committees",
  "weekly_evaluation",
  "archive",
  "badges",
  "weekly_schedule",
  "reports",
  "honor_board",
  "agent",
  "exams",
  "discipline",
  "permits",
  "teacher_eval",
  "whatsapp",
  "messaging",
  "juz_progress",
  "review_tracks",
  "supervisor_visits",
  "fees",
  "auto_assign",
  "error_grading",
  "student_import",
  "qr_attendance",
  "integrations",
];

describe("السجل الموسَّع للحلقة المستقلة (009)", () => {
  it("FEATURES (الجوامع) ثابت: 28 مدخلاً بالترتيب نفسه وبالحقول الخمسة الأصلية فقط", () => {
    expect(FEATURES.map((feature) => feature.key)).toEqual(MOSQUE_KEYS_IN_ORDER);
    for (const feature of FEATURES) {
      expect(Object.keys(feature).sort(), feature.key).toEqual(
        ["defaultEnabled", "descriptionAr", "key", "nameAr", "status"].sort(),
      );
    }
  });

  it("FEATURE_REGISTRY = الـ28 + الفارس (29)، والمفاتيح فريدة", () => {
    expect(FEATURE_REGISTRY).toHaveLength(29);
    const keys = FEATURE_REGISTRY.map((feature) => feature.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.slice(0, 28)).toEqual(MOSQUE_KEYS_IN_ORDER);
    expect(keys[28]).toBe("knights");
  });

  it("الفارس نطاقه المستقلة فقط: لا يظهر في FEATURES ولا getFeature (الجوامع)", () => {
    expect(getFeature("knights")).toBeUndefined();
    expect(FEATURES.some((feature) => feature.key === "knights")).toBe(false);
    expect(getAnyFeature("knights")?.scope).toBe("standalone");
    expect(getAnyFeature("knights")?.standalone.status).toBe("ready");
  });

  it("كل مدخل له تصنيف مستقلة صالح ونطاق متّسق معه", () => {
    for (const feature of FEATURE_REGISTRY) {
      expect(["ready", "soon", "deferred", "mosque_only"], feature.key).toContain(feature.standalone.status);
      expect(["all", "standalone_only"], feature.key).toContain(feature.standalone.gate);
      if (feature.standalone.status === "mosque_only") expect(feature.scope, feature.key).toBe("mosque");
      else if (feature.key !== "knights") expect(feature.scope, feature.key).toBe("both");
    }
  });

  it("تصنيف المالك (R3 + قراراته 28): الجاهزة، «قريباً»، المؤجَّلة، وللجامع فقط", () => {
    const byStatus = (status: string) =>
      FEATURE_REGISTRY.filter((feature) => feature.standalone.status === status).map((feature) => feature.key);
    expect(byStatus("ready").sort()).toEqual(
      [
        "student_import",
        "qr_attendance",
        "review_tracks",
        "error_grading",
        "discipline",
        "juz_progress",
        "reports",
        "registration",
        "stats",
        "exams",
        "honor_board",
        "knights",
      ].sort(),
    );
    expect(byStatus("soon").sort()).toEqual(["agent", "archive", "badges", "weekly_evaluation", "weekly_schedule"]);
    expect(byStatus("deferred")).toEqual(["messaging"]);
    expect(byStatus("mosque_only").sort()).toEqual(
      [
        "halaqat",
        "committees",
        "families",
        "permits",
        "teacher_eval",
        "brain",
        "auto_assign",
        "whatsapp",
        "integrations",
        "fees",
        "supervisor_visits",
      ].sort(),
    );
  });

  it("المكيَّفة أربع (التسجيل، الإحصائيات، الاختبارات، لوحة الشرف) وgate standalone_only لاثنتين فقط", () => {
    expect(
      FEATURE_REGISTRY.filter((feature) => feature.standalone.adapted).map((feature) => feature.key).sort(),
    ).toEqual(["exams", "honor_board", "registration", "stats"]);
    expect(
      FEATURE_REGISTRY.filter((feature) => feature.standalone.gate === "standalone_only").map((feature) => feature.key),
    ).toEqual(["reports", "juz_progress"]);
  });

  it("STANDALONE_FEATURES = كل ما نطاقه ليس «جامع فقط» (بلا مزايا الجامع الخالصة)", () => {
    expect(STANDALONE_FEATURES.every((feature) => feature.scope !== "mosque")).toBe(true);
    expect(STANDALONE_FEATURES.some((feature) => feature.key === "fees")).toBe(false);
    expect(STANDALONE_FEATURES.some((feature) => feature.key === "knights")).toBe(true);
    expect(STANDALONE_FEATURES).toHaveLength(FEATURE_REGISTRY.length - 11);
  });

  it("getAnyFeature يبحث في السجل الكامل وgetFeature يبقى للجامع فقط", () => {
    expect(getAnyFeature("fees")?.standalone.status).toBe("mosque_only");
    expect(getFeature("fees")?.key).toBe("fees");
    expect(getAnyFeature("nope")).toBeUndefined();
  });
});

describe("بطاقات «مميزات حلقتي» (standaloneFeatureCards)", () => {
  it("بلا أي صف: كل الجاهزة مفعّلة وقابلة للتبديل (قرار 15، SC-028)", () => {
    const cards = standaloneFeatureCards({});
    const ready = cards.filter((card) => card.toggleable);
    expect(ready).toHaveLength(12);
    for (const card of ready) {
      expect(card.enabled, card.feature.key).toBe(true);
      expect(card.feature.standalone.status).toBe("ready");
    }
  });

  it("«قريباً» بطاقة معطّلة لا تُبدَّل حتى لو وُجد صف مفعّل، والمؤجَّلة وللجامع فقط لا تُعرض", () => {
    const cards = standaloneFeatureCards({ badges: true, messaging: true, fees: true });
    const soon = cards.filter((card) => !card.toggleable);
    expect(soon.map((card) => card.feature.key).sort()).toEqual([
      "agent",
      "archive",
      "badges",
      "weekly_evaluation",
      "weekly_schedule",
    ]);
    for (const card of soon) expect(card.enabled, card.feature.key).toBe(false);
    const shown = cards.map((card) => card.feature.key);
    expect(shown).not.toContain("messaging");
    expect(shown).not.toContain("fees");
  });

  it("اختيار المشرف المحفوظ يتقدّم على الافتراض (أطفأ ميزة فتبقى مطفأة)", () => {
    const cards = standaloneFeatureCards({ discipline: false, stats: true });
    expect(cards.find((card) => card.feature.key === "discipline")?.enabled).toBe(false);
    expect(cards.find((card) => card.feature.key === "stats")?.enabled).toBe(true);
    expect(cards.find((card) => card.feature.key === "exams")?.enabled).toBe(true);
  });
});
