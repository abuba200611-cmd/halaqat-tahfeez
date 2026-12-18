import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  009 US1 (T041، SC-001، SC-009، SC-028): تدفّق «مميزات حلقتي» كاملاً بلا قاعدة بيانات حقيقية.
  المسار الحقيقي /api/halaqah/features + الحلّال والحارس الحقيقيان (lib/halaqah-access-db، lib/team/authz)
  + قارئات الميزات الخمسة، فوق قاعدة وهمية في الذاكرة تحاكي halaqahs وhalaqah_features وmosque_features.
  تُسجَّل كل جملة SQL لإثبات أن التعطيل لا يمسّ بيانات الميزة. أسماء وهمية فقط.
*/

type FeatureRow = { enabled: boolean; config: unknown };
const world = vi.hoisted(() => ({
  halaqahs: new Map<number, { mosqueId: number | null; standaloneOrigin: boolean }>(),
  features: new Map<string, FeatureRow>(),
  mosqueFeatures: new Map<string, boolean>(),
  statements: [] as string[],
  teamEvents: [] as { kind: string; halaqahId: number }[],
  teacher: null as { id: number; halaqahId: number; role: "supervisor" | "assistant"; teacherName: string } | null,
}));
const fkey = (halaqahId: number, key: string) => `${halaqahId}:${key}`;

vi.mock("@/lib/db", () => ({
  sessionSecret: async () => "test-secret",
  db: () => ({
    sql: async (strings: TemplateStringsArray, ...v: unknown[]) => {
      const text = strings.join("?").replace(/\s+/g, " ").trim();
      world.statements.push(text);

      if (text.includes("FROM halaqahs h LEFT JOIN halaqah_features f")) {
        const [onlyKey, , halaqahId] = v as [string | null, string | null, number];
        const h = world.halaqahs.get(halaqahId);
        if (!h) return [];
        const base = { mosque_id: h.mosqueId, standalone_origin: h.standaloneOrigin };
        const rows = [...world.features]
          .filter(([k]) => k.startsWith(`${halaqahId}:`))
          .map(([k, row]) => ({ ...base, feature_key: k.split(":")[1], enabled: row.enabled }))
          .filter((row) => onlyKey === null || row.feature_key === onlyKey);
        return rows.length > 0 ? rows : [{ ...base, feature_key: null, enabled: null }];
      }
      if (text.startsWith("SELECT mosque_id FROM halaqahs")) {
        const h = world.halaqahs.get(v[0] as number);
        return h ? [{ mosque_id: h.mosqueId }] : [];
      }
      if (text.startsWith("SELECT feature_key, enabled FROM mosque_features")) {
        return [...world.mosqueFeatures].map(([k, enabled]) => ({ feature_key: k.split(":")[1], enabled }));
      }
      if (text.startsWith("SELECT config FROM halaqah_features")) {
        const row = world.features.get(fkey(v[0] as number, v[1] as string));
        return row ? [{ config: row.config }] : [];
      }
      if (text.startsWith("INSERT INTO halaqah_features")) {
        // الجملة الحقيقية لا تلمس config عند التعارض — نحاكي ذلك بالضبط
        const [halaqahId, key, enabled] = v as [number, string, boolean];
        const existing = world.features.get(fkey(halaqahId, key));
        world.features.set(fkey(halaqahId, key), { enabled, config: existing?.config ?? {} });
        return [];
      }
      if (text.startsWith("INSERT INTO halaqah_team_events")) {
        world.teamEvents.push({ halaqahId: v[0] as number, kind: v[2] as string });
        return [];
      }
      return [];
    },
  }),
}));
vi.mock("@/lib/mosque/db", () => ({
  isFeatureEnabled: async (mosqueId: number, key: string) => world.mosqueFeatures.get(`${mosqueId}:${key}`) ?? true,
  getMosque: async () => ({ id: 5, name: "جامع تجريبي" }),
}));
vi.mock("@/lib/auth", () => ({
  currentTeacher: async () => (world.teacher ? { ...world.teacher } : null), // كائن جديد لكل طلب (لا تخزين عبر الطلبات)
  unauthorized: () => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 }),
}));
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: async () => null }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => true,
  rateLimited: () => Response.json({ error: "محاولات كثيرة" }, { status: 429 }),
}));
vi.mock("@/lib/webhooks-db", () => ({ emitMosqueEvent: async () => {} }));
vi.mock("@/lib/identity", () => ({ ensureStudentIdentity: async () => {} }));

const { GET, PATCH } = await import("@/app/api/halaqah/features/route");
const { requireFeature } = await import("@/lib/team/authz");
const { resolveHalaqahFeature } = await import("@/lib/halaqah-access-db");
const { disciplineContextForHalaqah } = await import("@/lib/discipline-db");
const { errorGradingContextForHalaqah } = await import("@/lib/error-grading-db");
const { qrAttendanceEnabledForHalaqah } = await import("@/lib/qr-checkin-db");
const { reviewTrackConfigForHalaqah } = await import("@/lib/mosque/review-tracks-db");
const { teacherImportAccess } = await import("@/lib/mosque/enrollment-db");

const SUPERVISOR = { id: 1, halaqahId: 7, role: "supervisor" as const, teacherName: "مشرف تجريبي" };
const ASSISTANT = { id: 2, halaqahId: 7, role: "assistant" as const, teacherName: "معلّم تجريبي" };

const patch = (key: string, enabled: unknown) =>
  PATCH(new Request("http://localhost/api/halaqah/features", { method: "PATCH", body: JSON.stringify({ key, enabled }) }));
type CardJson = { key: string; status: string; enabled: boolean; toggleable: boolean };
const cards = async (): Promise<CardJson[]> => (await (await GET()).json()).cards;
const card = async (key: string) => (await cards()).find((c) => c.key === key);

beforeEach(() => {
  world.halaqahs.clear();
  world.features.clear();
  world.mosqueFeatures.clear();
  world.statements.length = 0;
  world.teamEvents.length = 0;
  world.halaqahs.set(7, { mosqueId: null, standaloneOrigin: false }); // مستقلة قائمة بلا صفوف ميزات
  world.halaqahs.set(8, { mosqueId: null, standaloneOrigin: false }); // مستقلة أخرى
  world.halaqahs.set(9, { mosqueId: 5, standaloneOrigin: false }); // جامع أصلية
  world.halaqahs.set(10, { mosqueId: 5, standaloneOrigin: true }); // بدأت مستقلة ثم انضمّت لجامع
  world.teacher = { ...SUPERVISOR };
});

describe("الافتراضي (SC-028): حلقة قائمة بلا صفوف", () => {
  it("كل الجاهزة مفعّلة وقابلة للتبديل، و«قريباً» معطّلة غير قابلة، ولا يظهر للجامع فقط", async () => {
    const list = await cards();
    const ready = list.filter((c) => c.status === "ready");
    expect(ready.length).toBeGreaterThan(0);
    expect(ready.every((c) => c.enabled && c.toggleable)).toBe(true);
    const soon = list.filter((c) => c.status === "soon");
    expect(soon.length).toBeGreaterThan(0);
    expect(soon.every((c) => !c.enabled && !c.toggleable)).toBe(true);
    expect(list.find((c) => c.key === "fees")).toBeUndefined();
  });

  it("القارئات كلها تعمل بلا أي صف في halaqah_features", async () => {
    expect(await disciplineContextForHalaqah(7)).not.toBeNull();
    expect(await errorGradingContextForHalaqah(7)).not.toBeNull();
    expect(await qrAttendanceEnabledForHalaqah(7)).toBe(true);
    expect((await reviewTrackConfigForHalaqah(7)).enabled).toBe(true);
    expect(await teacherImportAccess(7)).toEqual({ mosqueId: null });
  });
});

describe("التبديل (SC-001): بتبديل واحد يسري عند الطلب التالي", () => {
  it("إيقاف ثم تفعيل: البطاقة والحلّال والقارئات والحارس كلها تتبع", async () => {
    const off = await patch("discipline", false);
    expect(off.status).toBe(200);
    expect(await off.json()).toEqual({ ok: true, enabled: false });

    expect((await card("discipline"))?.enabled).toBe(false);
    expect(await resolveHalaqahFeature(7, "discipline")).toBe(false);
    expect(await disciplineContextForHalaqah(7)).toBeNull();
    const denied = await requireFeature(7, "discipline");
    expect(denied?.status).toBe(403);
    expect((await denied?.json())?.code).toBe("FEATURE_DISABLED");

    expect((await patch("discipline", true)).status).toBe(200);
    expect((await card("discipline"))?.enabled).toBe(true);
    expect(await disciplineContextForHalaqah(7)).not.toBeNull();
    expect(await requireFeature(7, "discipline")).toBeNull();
  });

  it("بقية القارئات الأربعة تتبع التعطيل أيضاً", async () => {
    for (const key of ["error_grading", "qr_attendance", "review_tracks", "student_import"]) {
      expect((await patch(key, false)).status).toBe(200);
    }
    expect(await errorGradingContextForHalaqah(7)).toBeNull();
    expect(await qrAttendanceEnabledForHalaqah(7)).toBe(false);
    expect((await reviewTrackConfigForHalaqah(7)).enabled).toBe(false);
    expect(await teacherImportAccess(7)).toBeNull();

    for (const key of ["error_grading", "qr_attendance", "review_tracks", "student_import"]) {
      expect((await patch(key, true)).status).toBe(200);
    }
    expect(await errorGradingContextForHalaqah(7)).not.toBeNull();
    expect(await qrAttendanceEnabledForHalaqah(7)).toBe(true);
    expect(await teacherImportAccess(7)).toEqual({ mosqueId: null });
  });

  it("يسجَّل حدث فريق لكل تبديل", async () => {
    await patch("discipline", false);
    await patch("discipline", true);
    expect(world.teamEvents).toEqual([
      { halaqahId: 7, kind: "feature.disable" },
      { halaqahId: 7, kind: "feature.enable" },
    ]);
  });
});

describe("الرفض (SC-009)", () => {
  it("المعلّم العادي ⇒ 403 على القراءة والتبديل بلا أي كتابة", async () => {
    world.teacher = { ...ASSISTANT };
    expect((await GET()).status).toBe(403);
    expect((await patch("discipline", false)).status).toBe(403);
    expect(world.features.size).toBe(0);
    expect(world.teamEvents).toHaveLength(0);
  });

  it("الطالب أو الولي (بلا جلسة معلّم) ⇒ 401 بلا أي كتابة", async () => {
    world.teacher = null;
    expect((await GET()).status).toBe(401);
    expect((await patch("discipline", false)).status).toBe(401);
    expect(world.features.size).toBe(0);
  });

  it("ميزة «قريباً» لا تُفعَّل: 409 والحالة كما هي", async () => {
    const res = await patch("badges", true);
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("FEATURE_SOON");
    expect(world.features.size).toBe(0);
  });

  it("مفتاح مجهول ⇒ 400، وميزة للجامع فقط ⇒ 404", async () => {
    expect((await patch("nope", true)).status).toBe(400);
    expect((await patch("fees", true)).status).toBe(404);
    expect(world.features.size).toBe(0);
  });

  it("حلقة جامع أصلية أو انضمّت لجامع ⇒ 404 على القراءة والتبديل", async () => {
    for (const halaqahId of [9, 10]) {
      world.teacher = { ...SUPERVISOR, halaqahId };
      expect((await GET()).status).toBe(404);
      const res = await patch("discipline", false);
      expect(res.status).toBe(404);
      expect((await res.json()).error).toBe("إعدادات الميزات تتولاها إعدادات الجامع");
    }
    expect(world.features.size).toBe(0);
  });

  it("الحلقة تؤخذ من الجلسة لا من الجسم", async () => {
    await PATCH(
      new Request("http://localhost/api/halaqah/features", {
        method: "PATCH",
        body: JSON.stringify({ key: "discipline", enabled: false, halaqahId: 8 }),
      }),
    );
    expect(world.features.has(fkey(7, "discipline"))).toBe(true);
    expect(world.features.has(fkey(8, "discipline"))).toBe(false);
  });
});

describe("التعطيل يحفظ البيانات (FR-008)", () => {
  it("إعداد الميزة المخزَّن يبقى بعد الإيقاف ويعود بعد التفعيل", async () => {
    const config = { absence: { enabled: false } };
    world.features.set(fkey(7, "discipline"), { enabled: true, config });

    await patch("discipline", false);
    expect(world.features.get(fkey(7, "discipline"))).toEqual({ enabled: false, config });

    await patch("discipline", true);
    expect(world.features.get(fkey(7, "discipline"))).toEqual({ enabled: true, config });
    const ctx = await disciplineContextForHalaqah(7);
    expect(ctx?.config).not.toBeUndefined();
  });

  it("التبديل لا يحذف ولا يعدّل أي جدول بيانات: الجمل المنفّذة تخصّ ميزات الحلقة وسجلاتها فقط", async () => {
    await patch("reports", false);
    await patch("reports", true);
    const writes = world.statements.filter((s) => /^(INSERT|UPDATE|DELETE|TRUNCATE|ALTER|DROP)/i.test(s));
    expect(writes.length).toBeGreaterThan(0);
    for (const s of writes) {
      expect(s).not.toMatch(/^(DELETE|TRUNCATE|ALTER|DROP)/i);
      expect(s).toMatch(/^INSERT INTO (halaqah_features|halaqah_team_events|dev_audit_log)/);
    }
    // جملة الميزات لا تعدّل config
    const upsert = writes.find((s) => s.startsWith("INSERT INTO halaqah_features")) ?? "";
    expect(upsert).not.toMatch(/SET[^;]*config/i);
  });
});

describe("حلقة أخرى لا تتأثر", () => {
  it("إيقاف ميزة في حلقة لا يغيّر حلقة مستقلة ثانية ولا حلقة جامع", async () => {
    await patch("discipline", false);
    await patch("honor_board", false);

    expect(await resolveHalaqahFeature(8, "discipline")).toBe(true);
    expect(await resolveHalaqahFeature(8, "honor_board")).toBe(true);
    // حلقة جامع أصلية: تتبع إعدادات الجامع لا halaqah_features (FR-047)
    world.mosqueFeatures.set("5:discipline", true);
    expect(await resolveHalaqahFeature(9, "discipline")).toBe(true);
    world.mosqueFeatures.set("5:discipline", false);
    expect(await resolveHalaqahFeature(9, "discipline")).toBe(false);
    expect(await resolveHalaqahFeature(8, "discipline")).toBe(true);

    world.teacher = { ...SUPERVISOR, id: 3, halaqahId: 8 };
    expect((await card("discipline"))?.enabled).toBe(true);
    expect((await card("honor_board"))?.enabled).toBe(true);
  });

  it("الحارس لا يعترض حلقة الجامع الأصلية (بوابات الجامع القائمة تتولّى)", async () => {
    await patch("discipline", false);
    expect(await requireFeature(9, "discipline")).toBeNull();
  });
});
