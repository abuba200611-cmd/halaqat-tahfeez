import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { RegistryFeature } from "@/lib/mosque/features";
import type { PermissionDef } from "@/lib/team/permissions";

/*
  009 US7 (T173، SC-007، FR-016): إضافة صلاحية وميزة تجريبيتين بحقن السجل (مدخل واحد لكل منهما، بلا أي تعديل
  في موضع ثانٍ) فتظهران في كل مكان وتُفرضان على الخادم. الحقن يدفع المدخل في مصفوفتي السجل ويُزيله بعد الملف.
  قاعدة وهمية في الذاكرة؛ أسماء وهمية فقط.
*/

type FeatureRow = { enabled: boolean };
const world = vi.hoisted(() => ({
  halaqahs: new Map<number, { mosqueId: number | null; standaloneOrigin: boolean }>(),
  features: new Map<string, FeatureRow>(),
  mosqueFeatures: new Map<string, boolean>(),
  grants: [] as { halaqahId: number; kind: string; subjectId: string; key: string; granted: boolean }[],
  teacher: null as { id: number; halaqahId: number; role: "supervisor" | "assistant"; teacherName: string } | null,
}));
const fkey = (halaqahId: number, key: string) => `${halaqahId}:${key}`;

vi.mock("@/lib/db", () => ({
  sessionSecret: async () => "test-secret",
  db: () => ({
    pool: {
      query: async (_text: string, params: unknown[]) => {
        const [halaqahId, studentId, key] = params as [number, string, string];
        const row = world.grants.find(
          (g) => g.halaqahId === halaqahId && g.kind === "student" && g.subjectId === studentId && g.key === key,
        );
        return { rows: row ? [{ granted: row.granted }] : [] };
      },
    },
    sql: async (strings: TemplateStringsArray, ...v: unknown[]) => {
      const text = strings.join("?").replace(/\s+/g, " ").trim();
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
      if (text.startsWith("SELECT feature_key, enabled FROM mosque_features")) {
        return [...world.mosqueFeatures]
          .filter(([k]) => k.startsWith(`${v[0]}:`))
          .map(([k, enabled]) => ({ feature_key: k.split(":")[1], enabled }));
      }
      if (text.startsWith("SELECT permission_key, granted FROM halaqah_permission_grants")) {
        const [halaqahId, kind, subjectId] = v as [number, string, string];
        return world.grants
          .filter((g) => g.halaqahId === halaqahId && g.kind === kind && g.subjectId === subjectId)
          .map((g) => ({ permission_key: g.key, granted: g.granted }));
      }
      if (text.startsWith("INSERT INTO halaqah_features")) {
        const [halaqahId, key, enabled] = v as [number, string, boolean];
        world.features.set(fkey(halaqahId, key), { enabled });
        return [];
      }
      return [];
    },
  }),
}));
vi.mock("@/lib/auth", () => ({
  currentTeacher: async () => (world.teacher ? { ...world.teacher } : null),
  unauthorized: () => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 }),
}));
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: async () => null }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => true,
  rateLimited: () => Response.json({ error: "محاولات كثيرة" }, { status: 429 }),
}));
vi.mock("@/lib/webhooks-db", () => ({ emitMosqueEvent: async () => {} }));
vi.mock("@/lib/identity", () => ({ ensureStudentIdentity: async () => {} }));

const permissionsModule = await import("@/lib/team/permissions");
const featuresModule = await import("@/lib/mosque/features");
const { effectivePermissions } = await import("@/lib/team/effective-permissions");
const { loadTeacherAccess, requirePermission, requireFeature, requireStudentPermission } = await import("@/lib/team/authz");
const { resolveHalaqahFeature, getHalaqahFeatureStates } = await import("@/lib/halaqah-access-db");
const { GET, PATCH } = await import("@/app/api/halaqah/features/route");

/* ————— المدخلان التجريبيان: سطر واحد لكل سجل ————— */
const TEST_FEATURE = "demo_feature_x";
const TEST_PERMISSION = "demo.perm_x";
const TEST_STUDENT_PERMISSION = "demo.student_perm_x";

const testFeature: RegistryFeature = {
  key: TEST_FEATURE,
  nameAr: "ميزة تجريبية",
  descriptionAr: "ميزة تجريبية للاختبار",
  defaultEnabled: false,
  status: "ready",
  scope: "both",
  standalone: { status: "ready", adapted: false, gate: "all" },
};
const testPermission: PermissionDef = {
  key: TEST_PERMISSION,
  labelAr: "صلاحية تجريبية",
  descAr: "صلاحية تجريبية للاختبار",
  group: "تجريبي",
  appliesTo: ["teacher"],
  defaultForTeacher: false,
  defaultForStudent: false,
  legacy: false,
  requiresFeature: TEST_FEATURE,
};
const testStudentPermission: PermissionDef = {
  key: TEST_STUDENT_PERMISSION,
  labelAr: "صلاحية عريف تجريبية",
  descAr: "تجريبية",
  group: "تجريبي",
  appliesTo: ["student"],
  defaultForTeacher: false,
  defaultForStudent: false,
  legacy: false,
};

// المصفوفات مصدّرة للقراءة فقط في النوع؛ الحقن يتم على نسخ قابلة للتعديل ويُعاد بعد الاختبار
const mutable = {
  registry: featuresModule.FEATURE_REGISTRY as unknown as RegistryFeature[],
  standalone: featuresModule.STANDALONE_FEATURES as unknown as RegistryFeature[],
  permissions: permissionsModule.PERMISSIONS as unknown as PermissionDef[],
};

function removeFrom<T extends { key: string }>(list: T[], key: string) {
  const index = list.findIndex((entry) => entry.key === key);
  if (index >= 0) list.splice(index, 1);
}

beforeAll(() => {
  mutable.registry.push(testFeature);
  mutable.standalone.push(testFeature);
  mutable.permissions.push(testPermission, testStudentPermission);
});
afterAll(() => {
  removeFrom(mutable.registry, TEST_FEATURE);
  removeFrom(mutable.standalone, TEST_FEATURE);
  removeFrom(mutable.permissions, TEST_PERMISSION);
  removeFrom(mutable.permissions, TEST_STUDENT_PERMISSION);
});

const SUPERVISOR = { id: 1, halaqahId: 7, role: "supervisor" as const, teacherName: "مشرف أ" };
const ASSISTANT = { id: 2, halaqahId: 7, role: "assistant" as const, teacherName: "معلّم أ" };
const asTeacher = (t: object) => ({ ...t }) as never;

beforeEach(() => {
  world.halaqahs.clear();
  world.features.clear();
  world.mosqueFeatures.clear();
  world.grants.length = 0;
  world.halaqahs.set(7, { mosqueId: null, standaloneOrigin: false });
  world.halaqahs.set(9, { mosqueId: 5, standaloneOrigin: false });
  world.teacher = { ...SUPERVISOR };
});

describe("الميزة المحقونة بمدخل واحد (SC-007)", () => {
  it("تظهر في السجل وفي بطاقات «مميزات حلقتي»", () => {
    expect(featuresModule.getAnyFeature(TEST_FEATURE)?.nameAr).toBe("ميزة تجريبية");
    const cards = featuresModule.standaloneFeatureCards({});
    const card = cards.find((c) => c.feature.key === TEST_FEATURE);
    expect(card).toMatchObject({ enabled: true, toggleable: true });
  });

  it("الحلّال: مفعّلة افتراضياً لحلقة مستقلة، ويعطّلها صف الحلقة ويعيدها التفعيل", async () => {
    expect(await resolveHalaqahFeature(7, TEST_FEATURE)).toBe(true);
    expect((await getHalaqahFeatureStates(7))[TEST_FEATURE]).toBe(true);

    world.features.set(fkey(7, TEST_FEATURE), { enabled: false });
    expect(await resolveHalaqahFeature(7, TEST_FEATURE)).toBe(false);
    expect((await getHalaqahFeatureStates(7))[TEST_FEATURE]).toBe(false);

    world.features.set(fkey(7, TEST_FEATURE), { enabled: true });
    expect(await resolveHalaqahFeature(7, TEST_FEATURE)).toBe(true);
  });

  it("الحارس يفرضها: معطّلة ⇒ 403 FEATURE_DISABLED، ومفعّلة ⇒ مسموح", async () => {
    world.features.set(fkey(7, TEST_FEATURE), { enabled: false });
    const denied = await requireFeature(7, TEST_FEATURE);
    expect(denied?.status).toBe(403);
    expect((await denied?.json())?.code).toBe("FEATURE_DISABLED");
    world.features.set(fkey(7, TEST_FEATURE), { enabled: true });
    expect(await requireFeature(7, TEST_FEATURE)).toBeNull();
  });

  it("حلقة الجامع تتبع إعداد الجامع (الغياب = defaultEnabled للمدخل)", async () => {
    expect(await resolveHalaqahFeature(9, TEST_FEATURE)).toBe(false); // defaultEnabled=false
    world.mosqueFeatures.set(`5:${TEST_FEATURE}`, true);
    expect(await resolveHalaqahFeature(9, TEST_FEATURE)).toBe(true);
  });

  it("شاشة «مميزات حلقتي»: تظهر البطاقة ويعمل التبديل عبر المسار نفسه بلا تعديل", async () => {
    const list = (await (await GET()).json()).cards as { key: string; enabled: boolean; toggleable: boolean }[];
    expect(list.find((c) => c.key === TEST_FEATURE)).toMatchObject({ enabled: true, toggleable: true });

    const res = await PATCH(
      new Request("http://localhost/api/halaqah/features", {
        method: "PATCH",
        body: JSON.stringify({ key: TEST_FEATURE, enabled: false }),
      }),
    );
    expect(res.status).toBe(200);
    expect(world.features.get(fkey(7, TEST_FEATURE))).toEqual({ enabled: false });
    const after = (await (await GET()).json()).cards as { key: string; enabled: boolean }[];
    expect(after.find((c) => c.key === TEST_FEATURE)?.enabled).toBe(false);
  });
});

describe("الصلاحية المحقونة بمدخل واحد (FR-016)", () => {
  it("تظهر في سجل المعلّم لا الطالب، وفي الحساب الفعّال بقيمتها الافتراضية", () => {
    expect(permissionsModule.getPermission(TEST_PERMISSION)?.labelAr).toBe("صلاحية تجريبية");
    expect(permissionsModule.permissionsFor("teacher").map((p) => p.key)).toContain(TEST_PERMISSION);
    expect(permissionsModule.permissionsFor("student").map((p) => p.key)).not.toContain(TEST_PERMISSION);
    expect(permissionsModule.permissionsFor("student").map((p) => p.key)).toContain(TEST_STUDENT_PERMISSION);

    const effective = effectivePermissions({ subject: "teacher", role: "assistant", rows: [], features: { [TEST_FEATURE]: true } });
    expect(effective[TEST_PERMISSION]).toBe(false); // الافتراضي false
    expect(effective[TEST_STUDENT_PERMISSION]).toBeUndefined(); // لا تنطبق على المعلّم
  });

  it("تُفرض على الخادم: غير ممنوحة ⇒ 403 PERMISSION_DENIED باسمها، وممنوحة ⇒ مسموح", async () => {
    const denied = await requirePermission(asTeacher(ASSISTANT), TEST_PERMISSION);
    expect(denied?.status).toBe(403);
    const body = await denied?.json();
    expect(body.code).toBe("PERMISSION_DENIED");
    expect(body.error).toContain("صلاحية تجريبية");

    world.grants.push({ halaqahId: 7, kind: "teacher", subjectId: "2", key: TEST_PERMISSION, granted: true });
    expect(await requirePermission(asTeacher(ASSISTANT), TEST_PERMISSION)).toBeNull();
  });

  it("المشرف يملكها ضمناً، وتعطيل الميزة المرتبطة تعطّلها لغيره بلا مسّ بالمنح المخزّن", async () => {
    expect(await requirePermission(asTeacher(SUPERVISOR), TEST_PERMISSION)).toBeNull();
    expect((await loadTeacherAccess(asTeacher(SUPERVISOR))).permissions[TEST_PERMISSION]).toBe(true);

    world.grants.push({ halaqahId: 7, kind: "teacher", subjectId: "2", key: TEST_PERMISSION, granted: true });
    world.features.set(fkey(7, TEST_FEATURE), { enabled: false });
    expect((await requirePermission(asTeacher(ASSISTANT), TEST_PERMISSION))?.status).toBe(403);
    expect(world.grants).toHaveLength(1);

    world.features.set(fkey(7, TEST_FEATURE), { enabled: true });
    expect(await requirePermission(asTeacher(ASSISTANT), TEST_PERMISSION)).toBeNull();
  });

  it("صلاحية الطالب المحقونة تُفرض عبر requireStudentPermission", async () => {
    const student = { id: "s1", teacherId: 7 } as never;
    expect((await requireStudentPermission(student, TEST_STUDENT_PERMISSION))?.status).toBe(403);
    world.grants.push({ halaqahId: 7, kind: "student", subjectId: "s1", key: TEST_STUDENT_PERMISSION, granted: true });
    expect(await requireStudentPermission(student, TEST_STUDENT_PERMISSION)).toBeNull();
    // صلاحية لا تنطبق على الطالب لا تُمنح حتى لو وُجد صف
    world.grants.push({ halaqahId: 7, kind: "student", subjectId: "s1", key: TEST_PERMISSION, granted: true });
    expect((await requireStudentPermission(student, TEST_PERMISSION))?.status).toBe(403);
  });
});

describe("الحقن لا يتسرّب", () => {
  it("حقن السجل عبر المعامل (registry) يعمل أيضاً بلا لمس السجل الحقيقي", () => {
    const injected: PermissionDef[] = [{ ...testPermission, key: "demo.local", requiresFeature: undefined, defaultForTeacher: true }];
    const effective = effectivePermissions({ subject: "teacher", role: "assistant", rows: [], features: {}, registry: injected });
    expect(effective).toEqual({ "demo.local": true });
  });
});
