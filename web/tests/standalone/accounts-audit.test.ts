import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  009 US9/US10 (T098، SC-026، FR-093، FR-100): لا كلمة مرور ولا اسم دخول ولا بريد في سجل الأمان ولا في ردود
  مسارات إنشاء الحسابات الثلاثة. فحص تشغيلي (مسارات حقيقية فوق مكتبات مُحاكاة) + فحص ساكن لمصدر المسارات.
  كل القيم وهمية.
*/

const mocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  guardImpersonation: vi.fn(),
  checkRateLimit: vi.fn(),
  createStudentWithLogin: vi.fn(),
  createParentWithUsername: vi.fn(),
  resetParentPassword: vi.fn(),
  logSecurityEvent: vi.fn(),
  emitHalaqahEvent: vi.fn(),
}));

vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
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
  isValidParentEmail: (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && !e.endsWith("@parent.invalid"),
  normalizeParentEmail: (e: string) => e.trim().toLowerCase(),
}));
vi.mock("@/lib/audit-log", () => ({ logSecurityEvent: mocks.logSecurityEvent }));
vi.mock("@/lib/webhooks-db", () => ({ emitHalaqahEvent: mocks.emitHalaqahEvent }));
vi.mock("@/lib/dev-error-log", () => ({ logServerError: async () => {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

const withLogin = (await import("@/app/api/students/with-login/route")).POST;
const parentCreate = (await import("@/app/api/students/parent-account/route")).POST;
const parentReset = (await import("@/app/api/students/parent-account/reset/route")).POST;
const { mockAuthz } = await import("@/lib/team/authz.test-utils");

const SECRET_PASSWORD = "Zq9-unique-secret-pw";
const SECRET_USERNAME = "uniq.user.9x";
const SECRET_EMAIL = "uniq.parent9x@example.com";

const post = (url: string, body: unknown) =>
  new Request(`http://localhost${url}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  mocks.currentTeacher.mockResolvedValue({ id: 3, halaqahId: 7, role: "supervisor" });
  mocks.guardImpersonation.mockResolvedValue(null);
  mocks.checkRateLimit.mockResolvedValue(true);
  mocks.createStudentWithLogin.mockResolvedValue({ ok: true, studentId: "abcd1234abcd1234" });
  mocks.createParentWithUsername.mockResolvedValue({ ok: true, parentId: 41 });
  mocks.resetParentPassword.mockResolvedValue({ ok: true });
  mocks.emitHalaqahEvent.mockResolvedValue(undefined);
});

function assertClean(text: string) {
  for (const secret of [SECRET_PASSWORD, SECRET_USERNAME, SECRET_EMAIL, "hash:"]) {
    expect(text, `يجب ألا يظهر «${secret}»`).not.toContain(secret);
  }
}

describe("وقت التشغيل: السجل والردود نظيفة (SC-026)", () => {
  const cases: { name: string; run: () => Promise<Response>; event: string }[] = [
    {
      name: "طالب بدخول",
      event: "account.student_create",
      run: () => withLogin(post("/api/students/with-login", { name: "طالب أ", username: SECRET_USERNAME, password: SECRET_PASSWORD })),
    },
    {
      name: "ولي: إنشاء (باسم دخول وبريد)",
      event: "account.parent_create",
      run: () =>
        parentCreate(
          post("/api/students/parent-account", { studentId: "s1", name: "أب أ", username: SECRET_USERNAME, password: SECRET_PASSWORD, email: SECRET_EMAIL }),
        ),
    },
    {
      name: "ولي: إعادة تعيين (بكلمة واسم دخول جديد)",
      event: "account.parent_reset",
      run: () => parentReset(post("/api/students/parent-account/reset", { parentId: 41, password: SECRET_PASSWORD, username: SECRET_USERNAME })),
    },
  ];

  for (const c of cases) {
    it(`${c.name}: سجل الأمان بمعرّفات فقط والرد بلا كلمة/اسم دخول/بريد`, async () => {
      const res = await c.run();
      expect(res.status).toBe(200);
      assertClean(JSON.stringify(await res.json()));

      expect(mocks.logSecurityEvent).toHaveBeenCalledTimes(1);
      const logged = mocks.logSecurityEvent.mock.calls[0][0] as { event: string; details: Record<string, unknown> };
      expect(logged.event).toBe(c.event);
      assertClean(JSON.stringify(logged));
      expect(Object.keys(logged.details).every((k) => ["halaqahId", "studentId", "targetId"].includes(k))).toBe(true);
    });
  }

  it("ردود الأخطاء (409 بريد/اسم مكرّر) لا تعيد المدخلات ولا تكشف الحساب الموجود", async () => {
    mocks.createParentWithUsername.mockResolvedValueOnce({ ok: false, code: "EMAIL_EXISTS" });
    const dupEmail = await parentCreate(
      post("/api/students/parent-account", { studentId: "s1", name: "أب أ", username: SECRET_USERNAME, password: SECRET_PASSWORD, email: SECRET_EMAIL }),
    );
    expect(dupEmail.status).toBe(409);
    assertClean(JSON.stringify(await dupEmail.json()));

    mocks.createStudentWithLogin.mockResolvedValueOnce({ ok: false });
    const dupUser = await withLogin(post("/api/students/with-login", { name: "طالب أ", username: SECRET_USERNAME, password: SECRET_PASSWORD }));
    expect(dupUser.status).toBe(409);
    assertClean(JSON.stringify(await dupUser.json()));

    expect(mocks.logSecurityEvent).not.toHaveBeenCalled();
  });
});

describe("ساكن: لا ربط ولي بالبريد", () => {
  const root = path.resolve(__dirname, "../..");

  it("لا مسار parent-account/link ولا استدعاء linkExistingParent بالبريد", () => {
    expect(() => readFileSync(path.join(root, "app/api/students/parent-account/link/route.ts"), "utf8")).toThrow();
    const sources = [
      "app/api/students/parent-account/route.ts",
      "components/accounts/parent-account-dialog.tsx",
      "lib/parent-db.ts",
    ];
    for (const file of sources) {
      const source = readFileSync(path.join(root, file), "utf8");
      expect(source, file).not.toMatch(/parent-account\/link/);
      expect(source, file).not.toMatch(/linkExistingParent\s*\([^)]*email/);
    }
  });
});

describe("ساكن: مصدر المسارات", () => {
  const files = [
    "app/api/students/with-login/route.ts",
    "app/api/students/parent-account/route.ts",
    "app/api/students/parent-account/reset/route.ts",
  ];
  const root = path.resolve(__dirname, "../..");

  for (const file of files) {
    it(`${file}: details المسجّلة معرّفات فقط ولا تُطبع المدخلات`, () => {
      const source = readFileSync(path.join(root, file), "utf8");
      const detailsBlocks = [...source.matchAll(/details:\s*\{([^}]*)\}/g)].map((m) => m[1]);
      expect(detailsBlocks.length).toBeGreaterThan(0);
      for (const block of detailsBlocks) {
        expect(block).not.toMatch(/password|username|email|name\b/i);
      }
      expect(source).not.toMatch(/console\.(log|info|warn|error)\(/);
      for (const m of source.matchAll(/Response\.json\(([^)]*)\)/g)) {
        expect(m[1]).not.toMatch(/\bpassword\b|\busername\b|\bemail\b|\brawEmail\b/);
      }
    });
  }
});
