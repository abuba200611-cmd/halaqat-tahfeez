import { beforeEach, describe, expect, it, vi } from "vitest";

const sqlMock = vi.fn();
vi.mock("@/lib/db", () => ({ db: () => ({ sql: sqlMock }) }));

import {
  getHalaqahFeatureConfig,
  getHalaqahFeatureStates,
  loadHalaqahScope,
  resolveHalaqahFeature,
  setHalaqahFeature,
  setHalaqahFeatureConfig,
} from "./halaqah-access-db";
import { UserError } from "./user-error";

/*
  T020 — عميل وهمي: نلتقط نص الاستعلام ونردّ بحسب جدوله. نثبت: القرار لكل نوع حلقة، «لا صف = مفعّلة»،
  الجامع يتولّى، التسامح مع 42P01/42703، والكتابة ترمي UserError.
*/

const text = (call: unknown[]) => (call[0] as readonly string[]).join("?").replace(/\s+/g, " ").trim();
const missing = (code: string) => Object.assign(new Error("missing"), { code });
const missingWrapped = (code: string) =>
  Object.assign(new Error("Failed query: SELECT"), { cause: { code } });

type State = {
  halaqah: { mosque_id: number | null; standalone_origin: boolean } | null;
  overrides: { feature_key: string; enabled: boolean }[];
  mosque: { feature_key: string; enabled: boolean }[];
  throwOnJoin?: string;
};
let state: State;

beforeEach(() => {
  state = { halaqah: { mosque_id: null, standalone_origin: false }, overrides: [], mosque: [] };
  sqlMock.mockReset();
  sqlMock.mockImplementation(async (...call: unknown[]) => {
    const t = text(call);
    if (t.includes("FROM halaqahs h LEFT JOIN halaqah_features")) {
      if (state.throwOnJoin === "42703:wrapped") throw missingWrapped("42703");
      if (state.throwOnJoin) throw missing(state.throwOnJoin);
      if (!state.halaqah) return [];
      const base = { mosque_id: state.halaqah.mosque_id, standalone_origin: state.halaqah.standalone_origin };
      const onlyKey = call[1] as string | null;
      const rows = state.overrides.filter((o) => onlyKey === null || o.feature_key === onlyKey);
      return rows.length ? rows.map((o) => ({ ...base, ...o })) : [{ ...base, feature_key: null, enabled: null }];
    }
    if (t.startsWith("SELECT mosque_id FROM halaqahs")) return state.halaqah ? [{ mosque_id: state.halaqah.mosque_id }] : [];
    if (t.includes("FROM mosque_features")) return state.mosque;
    return [];
  });
});

describe("loadHalaqahScope", () => {
  it("يقرأ mosque_id وstandalone_origin", async () => {
    state.halaqah = { mosque_id: 5, standalone_origin: true };
    expect(await loadHalaqahScope(1)).toEqual({ mosqueId: 5, standaloneOrigin: true });
  });

  it("حلقة غير موجودة ⇒ null", async () => {
    state.halaqah = null;
    expect(await loadHalaqahScope(1)).toBeNull();
  });

  it.each(["42P01", "42703"])("خطأ مخطط (%s) ⇒ الجامع كما هو وstandaloneOrigin=false", async (code) => {
    state.throwOnJoin = code;
    state.halaqah = { mosque_id: 8, standalone_origin: true };
    expect(await loadHalaqahScope(1)).toEqual({ mosqueId: 8, standaloneOrigin: false });
  });

  it("خطأ مخطط ملفوف (cause) ⇒ كما الخطأ المباشر", async () => {
    state.throwOnJoin = "42703:wrapped";
    state.halaqah = { mosque_id: 8, standalone_origin: true };
    expect(await loadHalaqahScope(1)).toEqual({ mosqueId: 8, standaloneOrigin: false });
  });

  it("خطأ غير مخطط يُعاد رميه", async () => {
    state.throwOnJoin = "23505";
    await expect(loadHalaqahScope(1)).rejects.toMatchObject({ code: "23505" });
  });
});

describe("resolveHalaqahFeature", () => {
  it("حلقة مستقلة: لا صف ⇒ مفعّلة للجاهزة", async () => {
    expect(await resolveHalaqahFeature(1, "discipline")).toBe(true);
  });

  it("الصف المحفوظ يكسر الافتراض", async () => {
    state.overrides = [{ feature_key: "discipline", enabled: false }];
    expect(await resolveHalaqahFeature(1, "discipline")).toBe(false);
    expect(await resolveHalaqahFeature(1, "reports")).toBe(true);
  });

  it("soon/mosque_only/مجهول ⇒ false لحلقة مستقلة", async () => {
    expect(await resolveHalaqahFeature(1, "badges")).toBe(false);
    expect(await resolveHalaqahFeature(1, "committees")).toBe(false);
    expect(await resolveHalaqahFeature(1, "no_such_feature")).toBe(false);
  });

  it("ميزة scope=standalone (knights): مفعّلة للمستقلة، ومغلقة لحلقة جامع أصلية", async () => {
    expect(await resolveHalaqahFeature(1, "knights")).toBe(true);
    state.halaqah = { mosque_id: 5, standalone_origin: false };
    expect(await resolveHalaqahFeature(1, "knights")).toBe(false);
  });

  it("حلقة جامع أصلية: تتبع إعدادات الجامع كما اليوم", async () => {
    state.halaqah = { mosque_id: 5, standalone_origin: false };
    state.mosque = [{ feature_key: "discipline", enabled: false }];
    expect(await resolveHalaqahFeature(1, "discipline")).toBe(false);
    state.mosque = [{ feature_key: "discipline", enabled: true }];
    expect(await resolveHalaqahFeature(1, "discipline")).toBe(true);
  });

  it("بدأت مستقلة وانضمّت لجامع: الجامع يتولّى ويُتجاهل صفّ halaqah_features (FR-047)", async () => {
    state.halaqah = { mosque_id: 5, standalone_origin: true };
    state.overrides = [{ feature_key: "discipline", enabled: false }];
    state.mosque = [{ feature_key: "discipline", enabled: true }];
    expect(await resolveHalaqahFeature(1, "discipline")).toBe(true);
  });

  it("حلقة غير موجودة ⇒ false", async () => {
    state.halaqah = null;
    expect(await resolveHalaqahFeature(1, "discipline")).toBe(false);
  });

  it("المخطط غائب ⇒ الافتراضي كما اليوم (مفعّلة)", async () => {
    state.throwOnJoin = "42P01";
    expect(await resolveHalaqahFeature(1, "discipline")).toBe(true);
  });
});

describe("getHalaqahFeatureStates", () => {
  it("المستقلة: الجاهزة فقط، وغير الجاهزة (soon/deferred/mosque_only) غائبة", async () => {
    state.overrides = [{ feature_key: "discipline", enabled: false }];
    const states = await getHalaqahFeatureStates(1);
    expect(states.discipline).toBe(false);
    expect(states.reports).toBe(true);
    expect(states.knights).toBe(true);
    expect("badges" in states).toBe(false); // soon: بطاقتها من standaloneFeatureCards لا من الحالات
    expect("committees" in states).toBe(false); // mosque_only
    expect("messaging" in states).toBe(false); // deferred
  });

  it("حلقة غير موجودة ⇒ {}", async () => {
    state.halaqah = null;
    expect(await getHalaqahFeatureStates(1)).toEqual({});
  });
});

describe("الكتابة", () => {
  it("setHalaqahFeature: upsert بمعاملاته", async () => {
    await setHalaqahFeature(3, "discipline", false, 9);
    const call = sqlMock.mock.calls[0];
    expect(text(call)).toContain("INSERT INTO halaqah_features");
    expect(text(call)).toContain("ON CONFLICT (halaqah_id, feature_key) DO UPDATE");
    expect(call.slice(1)).toEqual([3, "discipline", false, 9]);
  });

  it("غياب المخطط ⇒ UserError «يلزم تحديث قاعدة البيانات»", async () => {
    sqlMock.mockRejectedValueOnce(missing("42P01"));
    const err = await setHalaqahFeature(3, "discipline", true, 9).catch((e) => e);
    expect(err).toBeInstanceOf(UserError);
    expect((err as Error).message).toBe("يلزم تحديث قاعدة البيانات");
  });

  it("الإعداد: يُقرأ null بلا صف/بلا مخطط، ويُكتب دون لمس enabled في التحديث", async () => {
    sqlMock.mockResolvedValueOnce([]);
    expect(await getHalaqahFeatureConfig(3, "discipline")).toBeNull();
    sqlMock.mockResolvedValueOnce([{ config: { a: 1 } }]);
    expect(await getHalaqahFeatureConfig(3, "discipline")).toEqual({ a: 1 });
    sqlMock.mockRejectedValueOnce(missing("42P01"));
    expect(await getHalaqahFeatureConfig(3, "discipline")).toBeNull();

    sqlMock.mockResolvedValueOnce([]);
    await setHalaqahFeatureConfig(3, "discipline", { weight: 2 });
    const t = text(sqlMock.mock.calls.at(-1)!);
    expect(t).toContain("DO UPDATE SET config = EXCLUDED.config");
    expect(t).not.toContain("enabled = EXCLUDED.enabled");
  });
});
