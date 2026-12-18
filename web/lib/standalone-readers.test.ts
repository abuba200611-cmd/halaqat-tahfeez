import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  009 T032–T035: قارئات الميزات الأربعة (الانضباط، تقييم الأخطاء، الحضور بالرمز، تصنيف المراجعة)
  لحلقة بلا جامع تمرّ على الحلّال وإعداد halaqah_features.config؛ وفرع الجامع كما هو بالحرف.
  عملاء وهميون فقط، بلا قاعدة بيانات.
*/

const state = vi.hoisted(() => ({
  mosqueId: null as number | null,
  mosqueFeatureOn: true,
  resolver: new Map<string, boolean>(),
  configs: new Map<string, unknown>(),
  resolverCalls: [] as string[],
}));

vi.mock("@/lib/db", () => ({
  db: () => ({
    sql: async (strings: TemplateStringsArray) => {
      const text = strings.join("?");
      if (text.includes("SELECT mosque_id FROM halaqahs")) return [{ mosque_id: state.mosqueId }];
      return [];
    },
  }),
  sessionSecret: async () => "test-secret",
}));
vi.mock("@/lib/mosque/db", () => ({
  isFeatureEnabled: vi.fn(async () => state.mosqueFeatureOn),
  getMosque: vi.fn(async () => ({ id: 5, name: "جامع تجريبي" })),
}));
vi.mock("@/lib/halaqah-access-db", () => ({
  resolveHalaqahFeature: vi.fn(async (_halaqahId: number, key: string) => {
    state.resolverCalls.push(key);
    return state.resolver.get(key) ?? true;
  }),
  getHalaqahFeatureConfig: vi.fn(async (_halaqahId: number, key: string) => state.configs.get(key) ?? null),
}));

const { disciplineContextForHalaqah } = await import("@/lib/discipline-db");
const { errorGradingContextForHalaqah } = await import("@/lib/error-grading-db");
const { qrAttendanceEnabledForHalaqah } = await import("@/lib/qr-checkin-db");
const { reviewTrackConfigForHalaqah } = await import("@/lib/mosque/review-tracks-db");
const { DEFAULT_DISCIPLINE_CONFIG } = await import("@/lib/discipline");
const { DEFAULT_ERROR_GRADING_CONFIG } = await import("@/lib/error-grading");
const { DEFAULT_REVIEW_TRACK_CONFIG } = await import("@/lib/review-track-config");

beforeEach(() => {
  state.mosqueId = null;
  state.mosqueFeatureOn = true;
  state.resolver = new Map();
  state.configs = new Map();
  state.resolverCalls = [];
});

describe("disciplineContextForHalaqah", () => {
  it("حلقة مستقلة: مفعّلة افتراضياً بالإعداد الافتراضي واسم جامع فارغ", async () => {
    const ctx = await disciplineContextForHalaqah(7);
    expect(ctx).toEqual({ mosqueId: null, config: DEFAULT_DISCIPLINE_CONFIG, mosqueName: "" });
    expect(state.resolverCalls).toEqual(["discipline"]);
  });

  it("حلقة مستقلة عطّلها مشرفها ⇒ null", async () => {
    state.resolver.set("discipline", false);
    expect(await disciplineContextForHalaqah(7)).toBeNull();
  });

  it("حلقة مستقلة تقرأ إعدادها من halaqah_features.config", async () => {
    state.configs.set("discipline", { absence: { enabled: false } });
    const ctx = await disciplineContextForHalaqah(7);
    expect(ctx?.config).not.toBe(DEFAULT_DISCIPLINE_CONFIG);
    expect(ctx?.mosqueId).toBeNull();
  });

  it("حلقة جامع: كما كانت (إعدادات الجامع، لا يُستدعى الحلّال)", async () => {
    state.mosqueId = 5;
    const ctx = await disciplineContextForHalaqah(7);
    expect(ctx).toEqual({ mosqueId: 5, config: DEFAULT_DISCIPLINE_CONFIG, mosqueName: "جامع تجريبي" });
    expect(state.resolverCalls).toEqual([]);
  });

  it("حلقة جامع عطّل الميزة ⇒ null بلا الحلّال", async () => {
    state.mosqueId = 5;
    state.mosqueFeatureOn = false;
    expect(await disciplineContextForHalaqah(7)).toBeNull();
    expect(state.resolverCalls).toEqual([]);
  });
});

describe("errorGradingContextForHalaqah", () => {
  it("حلقة مستقلة: مفعّلة افتراضياً بالإعداد الافتراضي", async () => {
    const ctx = await errorGradingContextForHalaqah(7);
    expect(ctx).toEqual({ mosqueId: null, config: DEFAULT_ERROR_GRADING_CONFIG });
    expect(state.resolverCalls).toEqual(["error_grading"]);
  });

  it("حلقة مستقلة معطّلة ⇒ null", async () => {
    state.resolver.set("error_grading", false);
    expect(await errorGradingContextForHalaqah(7)).toBeNull();
  });

  it("إعداد تالف في halaqah_features يرجع للافتراضي بلا رمي", async () => {
    state.configs.set("error_grading", { junk: true });
    expect((await errorGradingContextForHalaqah(7))?.config).toEqual(DEFAULT_ERROR_GRADING_CONFIG);
  });

  it("حلقة جامع: كما كانت بلا الحلّال", async () => {
    state.mosqueId = 5;
    const ctx = await errorGradingContextForHalaqah(7);
    expect(ctx?.mosqueId).toBe(5);
    expect(state.resolverCalls).toEqual([]);
  });
});

describe("qrAttendanceEnabledForHalaqah", () => {
  it("حلقة مستقلة: من الحلّال (مفعّلة افتراضياً)", async () => {
    expect(await qrAttendanceEnabledForHalaqah(7)).toBe(true);
    state.resolver.set("qr_attendance", false);
    expect(await qrAttendanceEnabledForHalaqah(7)).toBe(false);
  });

  it("حلقة جامع: من إعدادات الجامع فقط", async () => {
    state.mosqueId = 5;
    state.mosqueFeatureOn = false;
    expect(await qrAttendanceEnabledForHalaqah(7)).toBe(false);
    expect(state.resolverCalls).toEqual([]);
  });
});

describe("reviewTrackConfigForHalaqah", () => {
  it("حلقة مستقلة بلا إعداد محفوظ: الافتراضيات مفعّلة", async () => {
    expect(await reviewTrackConfigForHalaqah(7)).toEqual(DEFAULT_REVIEW_TRACK_CONFIG);
  });

  it("الضبط من halaqah_features.config والتفعيل من الحلّال (التعطيل يبقي الضبط)", async () => {
    state.configs.set("review_tracks", { kubraPages: 15, naming: "swapped", enabled: true });
    state.resolver.set("review_tracks", false);
    const config = await reviewTrackConfigForHalaqah(7);
    expect(config.kubraPages).toBe(15);
    expect(config.enabled).toBe(false);
  });
});
