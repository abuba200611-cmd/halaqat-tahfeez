import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  009 — مسارات إنشاء الحسابات (accountsGuard): حلقة الجامع الأصلية ⇒ 404 موحّد،
  المشرف في الحلقة المستقلة يمرّ، المعلّم غير المشرف ⇒ 403.
*/

const mocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  guardImpersonation: vi.fn(),
  checkRateLimit: vi.fn(),
  createStudentWithLogin: vi.fn(),
  createParentWithUsername: vi.fn(),
  resetParentPassword: vi.fn(),
  loadTeacherAccess: vi.fn(),
  requireSupervisorAction: vi.fn(),
}));

vi.mock("@/lib/team/authz", async () => {
  const base = (await import("@/lib/team/authz.test-utils")).authzModuleMock();
  return { ...base, loadTeacherAccess: mocks.loadTeacherAccess, requireSupervisorAction: mocks.requireSupervisorAction };
});
vi.mock("@/lib/auth", () => ({
  currentTeacher: mocks.currentTeacher,
  hashPassword: (p: string) => `hash:${p.length}`,
  unauthorized: () => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 }),
}));
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: mocks.guardImpersonation }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: mocks.checkRateLimit,
  rateLimited: () => Response.json({ error: "محاولات كثيرة" }, { status: 429 }),
}));
vi.mock("@/lib/student-create-with-login-db", () => ({ createStudentWithLogin: mocks.createStudentWithLogin }));
vi.mock("@/lib/parent-db", () => ({
  createParentWithUsername: mocks.createParentWithUsername,
  resetParentPassword: mocks.resetParentPassword,
  isValidParentEmail: () => true,
  normalizeParentEmail: (e: string) => e.trim().toLowerCase(),
}));
vi.mock("@/lib/audit-log", () => ({ logSecurityEvent: vi.fn() }));
vi.mock("@/lib/webhooks-db", () => ({ emitHalaqahEvent: vi.fn() }));
vi.mock("@/lib/dev-error-log", () => ({ logServerError: async () => {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const withLogin = (await import("@/app/api/students/with-login/route")).POST;
const parentCreate = (await import("@/app/api/students/parent-account/route")).POST;
const parentReset = (await import("@/app/api/students/parent-account/reset/route")).POST;

const post = (url: string, body: unknown) =>
  new Request(`http://localhost${url}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const ROUTES = [
  {
    name: "with-login",
    run: () => withLogin(post("/api/students/with-login", { name: "ط", username: "u.name", password: "12345678" })),
    db: () => mocks.createStudentWithLogin,
  },
  {
    name: "parent-account",
    run: () =>
      parentCreate(post("/api/students/parent-account", { studentId: "s1", name: "أ", username: "u.name", password: "12345678" })),
    db: () => mocks.createParentWithUsername,
  },
  {
    name: "parent-account/reset",
    run: () => parentReset(post("/api/students/parent-account/reset", { parentId: 1, password: "12345678" })),
    db: () => mocks.resetParentPassword,
  },
] as const;

function wireSupervisorGate() {
  mocks.requireSupervisorAction.mockImplementation(async (teacher: { role?: string } | null) => {
    if (teacher?.role !== "supervisor") {
      return Response.json({ error: "للمشرف فقط", code: "SUPERVISOR_ONLY" }, { status: 403 });
    }
    return null;
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  wireSupervisorGate();
  mocks.guardImpersonation.mockResolvedValue(null);
  mocks.checkRateLimit.mockResolvedValue(true);
  mocks.createStudentWithLogin.mockResolvedValue({ ok: true, studentId: "abcd1234abcd1234" });
  mocks.createParentWithUsername.mockResolvedValue({ ok: true, parentId: 41 });
  mocks.resetParentPassword.mockResolvedValue({ ok: true });
  mocks.loadTeacherAccess.mockResolvedValue({ scoped: true, isSupervisor: false, permissions: {}, features: {} });
});

describe("accountsGuard — نطاق الحلقة", () => {
  it.each(["supervisor", "assistant"] as const)("حلقة جامع أصلية (%s): 404 غير موجود بلا كتابة", async (role) => {
    mocks.requireSupervisorAction.mockResolvedValue(null);
    mocks.loadTeacherAccess.mockResolvedValue({ scoped: false, isSupervisor: role === "supervisor", permissions: {}, features: {} });
    mocks.currentTeacher.mockResolvedValue({ id: 3, halaqahId: 7, role });
    for (const route of ROUTES) {
      const res = await route.run();
      expect(res.status, route.name).toBe(404);
      expect(await res.json()).toEqual({ error: "غير موجود" });
      expect(route.db()).not.toHaveBeenCalled();
    }
  });

  it("مشرف حلقة مستقلة: المسارات تعمل", async () => {
    mocks.currentTeacher.mockResolvedValue({ id: 3, halaqahId: 7, role: "supervisor" });
    for (const route of ROUTES) {
      expect((await route.run()).status, route.name).toBe(200);
    }
  });

  it("معلّم غير مشرف في حلقة مستقلة: 403", async () => {
    mocks.currentTeacher.mockResolvedValue({ id: 4, halaqahId: 7, role: "assistant" });
    for (const route of ROUTES) {
      const res = await route.run();
      expect(res.status, route.name).toBe(403);
      expect(route.db()).not.toHaveBeenCalled();
    }
  });
});