import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Teacher } from "@/lib/db";
import { FEATURE_REGISTRY } from "@/lib/mosque/features";
import { PERMISSIONS } from "@/lib/team/permissions";
import { ROUTE_POLICY, type Rule } from "@/lib/team/route-policy";

/*
  T063 (SC-003، SC-018، FR-082): مصفوفة الصلاحيات الفعلية على authz الحقيقي (قاعدة البيانات محاكاة).
  - لكل صلاحية × كل مسار يحكمها (من ROUTE_POLICY): معلّم بلا الصلاحية ⇒ 403 PERMISSION_DENIED، ومعه وحدها لا يُرفض بالصلاحية.
  - معلّم بكل الصلاحيات ⇒ يُرفض (SUPERVISOR_ONLY) في كل إجراء «للمشرف فقط».
  حلقة مستقلة (mosqueId = null) وكل الميزات مفعّلة، فلا يتدخّل إلا فحص الصلاحية. أسماء وهمية فقط.
*/

const access = vi.hoisted(() => ({
  loadHalaqahScope: vi.fn(),
  getHalaqahFeatureStates: vi.fn(),
  resolveHalaqahFeature: vi.fn(),
}));
vi.mock("@/lib/halaqah-access-db", () => access);
const grants = vi.hoisted(() => ({ listGrants: vi.fn(), studentHasGrant: vi.fn() }));
vi.mock("@/lib/team/grants-db", () => grants);

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  currentStudent: vi.fn(async () => null),
  unauthorized: vi.fn(() => Response.json({ error: "x" }, { status: 401 })),
  studentUnauthorized: vi.fn(() => Response.json({ error: "x" }, { status: 401 })),
  hashPassword: (p: string) => `hash:${p}`,
}));
vi.mock("@/lib/auth", () => authMocks);
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: vi.fn(async () => null) }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => true),
  rateLimited: vi.fn(() => Response.json({ error: "limit" }, { status: 429 })),
}));
// أي وصول فعلي لقاعدة البيانات بعد نجاح الصلاحية يفشل فوراً (لا اتصال حقيقي أبداً)
vi.mock("@netlify/database", () => ({
  getDatabase: () => {
    throw new Error("no database in tests");
  },
}));

type Handler = (request: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const loaders = import.meta.glob("../../app/api/**/route.ts") as Record<string, () => Promise<Record<string, Handler>>>;

function loaderFor(routePath: string): (() => Promise<Record<string, Handler>>) | undefined {
  const rel = `../../app${routePath}/route.ts`;
  return loaders[rel];
}

const ALL_FEATURES = Object.fromEntries(FEATURE_REGISTRY.map((f) => [f.key, true]));
const PERM_KEYS = PERMISSIONS.filter((p) => p.appliesTo.includes("teacher")).map((p) => p.key);
const assistant = { id: 7, halaqahId: 3, role: "assistant", teacherName: "معلّم أ", halaqahName: "حلقة أ" } as unknown as Teacher;

const params = new Proxy({}, { get: () => "1" }) as Record<string, string>;
async function call(route: string): Promise<Response | null> {
  const [method, path] = route.split(" ");
  const load = loaderFor(path);
  if (!load) throw new Error(`لا ملف route لـ ${route}`);
  const handler = (await load())[method];
  const request = new Request(`http://localhost${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(BODIES[route] ?? {}),
  });
  try {
    return await handler(request, { params: Promise.resolve(params) });
  } catch {
    return null; // تجاوز فحص الصلاحية ثم فشل لاحقاً بلا قاعدة بيانات
  }
}

const codeOf = async (res: Response | null) => (res && res.status === 403 ? ((await res.clone().json()) as { code?: string }).code : undefined);

function grantRows(granted: Record<string, boolean>) {
  return Object.entries(granted).map(([key, value]) => ({ key, granted: value }));
}

beforeEach(() => {
  vi.clearAllMocks();
  access.loadHalaqahScope.mockResolvedValue({ mosqueId: null, standaloneOrigin: false });
  access.getHalaqahFeatureStates.mockResolvedValue(ALL_FEATURES);
  access.resolveHalaqahFeature.mockResolvedValue(true);
  authMocks.currentTeacher.mockImplementation(async () => ({ ...assistant }));
});

/**
 * مسارات صلاحية خارج المصفوفة عمداً: PATCH جلسات الجامع (لا PATCH في الملف أصلاً، والجلسات للجامع فقط
 * بلجنة الجلسة؛ الحلقة المستقلة بلا جلسات). ترشيح الاختبارات ونتائجها (T151) تدخل المصفوفة الآن.
 */
const PENDING = new Set(["PATCH /api/exam-sessions/[sessionId]"]);
/** أجسام تلزم لتبلغ المسارات فحص الصلاحية (التحقق من الجسم يسبقه في بعضها) */
const BODIES: Record<string, unknown> = { "PUT /api/students": { students: [{ id: "s1", name: "طالب أ" }] } };

const permRoutes = Object.entries(ROUTE_POLICY).filter(
  (e): e is [string, Extract<Rule, { kind: "perm" }>] => e[1].kind === "perm" && !PENDING.has(e[0]),
);

describe("مصفوفة الصلاحيات (SC-003)", () => {
  it("كل مسار صلاحية في السياسة له ملف route فعلي", () => {
    const missing = permRoutes.filter(([route]) => !loaderFor(route.split(" ")[1])).map(([route]) => route);
    expect(missing).toEqual([]);
  });

  it("POST /api/students/link (تحديث الورد من رابط محفوظ) تحكمه «إدارة الطلاب» (قرار المراجع، B7)", () => {
    expect(ROUTE_POLICY["POST /api/students/link"]).toEqual({ kind: "perm", key: "students.manage" });
    expect(permRoutes.map(([route]) => route)).toContain("POST /api/students/link");
  });

  for (const key of PERM_KEYS) {
    const routes = permRoutes.filter(([, rule]) => rule.key === key).map(([route]) => route);
    if (routes.length === 0) continue; // صلاحية بلا مسار بعد (مثل messaging.parents قبل دفعتها)

    describe(key, () => {
      for (const route of routes) {
        it(`${route}: بلا الصلاحية ⇒ 403 PERMISSION_DENIED`, async () => {
          grants.listGrants.mockResolvedValue(grantRows({ [key]: false }));
          const res = await call(route);
          expect(res?.status).toBe(403);
          expect(await codeOf(res)).toBe("PERMISSION_DENIED");
        });

        it(`${route}: معها وحدها لا يُرفض بالصلاحية`, async () => {
          grants.listGrants.mockResolvedValue(grantRows({ ...Object.fromEntries(PERM_KEYS.map((k) => [k, false])), [key]: true }));
          const res = await call(route);
          expect(await codeOf(res)).not.toBe("PERMISSION_DENIED");
        });
      }
    });
  }
});

/** مسارات «للمشرف فقط» المنفَّذة فعلاً بـrequireSupervisorAction (GET دعوة الزميل يعيد الفريق للمساعد بلا الرمز، فلا يُرفض) */
const NOT_A_REJECTION = new Set(["GET /api/teacher/invite-colleague"]);
const supRoutes = Object.entries(ROUTE_POLICY).filter(([route, rule]) => rule.kind === "supervisor" && !NOT_A_REJECTION.has(route) && loaderFor(route.split(" ")[1]));

describe("«للمشرف فقط» لا يُفوَّض أبداً (SC-018، FR-082)", () => {
  it("المسح يجد مسارات مشرف فعلية", () => {
    expect(supRoutes.length).toBeGreaterThan(10);
  });

  for (const [route] of supRoutes) {
    it(`${route}: معلّم بكل الصلاحيات ⇒ 403 SUPERVISOR_ONLY`, async () => {
      grants.listGrants.mockResolvedValue(grantRows(Object.fromEntries(PERM_KEYS.map((k) => [k, true]))));
      const res = await call(route);
      expect(res?.status).toBe(403);
      expect(await codeOf(res)).toBe("SUPERVISOR_ONLY");
    });
  }
});
