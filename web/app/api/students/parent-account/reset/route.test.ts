import { beforeEach, describe, expect, it, vi } from "vitest";

/* 009 US9 — POST /api/students/parent-account/reset (FR-091). كل القيم وهمية. */

const mocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  guardImpersonation: vi.fn(),
  checkRateLimit: vi.fn(),
  resetParentPassword: vi.fn(),
  logSecurityEvent: vi.fn(),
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
vi.mock("@/lib/parent-db", () => ({ resetParentPassword: mocks.resetParentPassword }));
vi.mock("@/lib/audit-log", () => ({ logSecurityEvent: mocks.logSecurityEvent }));
vi.mock("@/lib/dev-error-log", () => ({ logServerError: async () => {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

const { POST } = await import("./route");
const { mockAuthz } = await import("@/lib/team/authz.test-utils");

const PASSWORD = "N3w-secret-pass";
const req = (over: Record<string, unknown> = {}) =>
  new Request("http://localhost/api/students/parent-account/reset", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ parentId: 41, password: PASSWORD, ...over }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  mocks.currentTeacher.mockResolvedValue({ id: 3, halaqahId: 7, role: "supervisor" });
  mocks.guardImpersonation.mockResolvedValue(null);
  mocks.checkRateLimit.mockResolvedValue(true);
  mocks.resetParentPassword.mockResolvedValue({ ok: true });
});

describe("POST /api/students/parent-account/reset", () => {
  it("ينجح: الحلقة من الجلسة والكلمة تُجزَّأ والرد بلا كلمة", async () => {
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(mocks.resetParentPassword).toHaveBeenCalledWith({
      halaqahId: 7,
      parentId: 41,
      passwordHash: `hash:${PASSWORD.length}`,
      username: undefined,
    });
  });

  it("تغيير اسم الدخول اختياري ويُوحَّد", async () => {
    await POST(req({ username: " New.Name " }));
    expect(mocks.resetParentPassword.mock.calls[0][0].username).toBe("new.name");
  });

  it("ولي غير مرتبط بحلقتك ⇒ 404", async () => {
    mocks.resetParentPassword.mockResolvedValue({ ok: false, code: "not_found" });
    expect((await POST(req())).status).toBe(404);
    expect(mocks.logSecurityEvent).not.toHaveBeenCalled();
  });

  it("اسم دخول جديد مأخوذ ⇒ 409", async () => {
    mocks.resetParentPassword.mockResolvedValue({ ok: false, code: "username_taken" });
    const res = await POST(req({ username: "taken.one" }));
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe("USERNAME_TAKEN");
  });

  it.each([
    ["كلمة < 8", { password: "short" }],
    ["معرّف غير صالح", { parentId: "abc" }],
    ["معرّف سالب", { parentId: -1 }],
    ["اسم دخول عربي", { username: "أبو" }],
  ])("%s ⇒ 400 بلا تعديل", async (_l, over) => {
    expect((await POST(req(over))).status).toBe(400);
    expect(mocks.resetParentPassword).not.toHaveBeenCalled();
  });

  it("معلّم غير مشرف ⇒ 403", async () => {
    mocks.currentTeacher.mockResolvedValue({ id: 4, halaqahId: 7, role: "assistant" });
    expect((await POST(req())).status).toBe(403);
    expect(mocks.resetParentPassword).not.toHaveBeenCalled();
  });

  it("«عرض كـ» و حدّ المعدّل يمنعان", async () => {
    mocks.guardImpersonation.mockResolvedValue(Response.json({ error: "x" }, { status: 403 }));
    expect((await POST(req())).status).toBe(403);
    mocks.guardImpersonation.mockResolvedValue(null);
    mocks.checkRateLimit.mockResolvedValue(false);
    expect((await POST(req())).status).toBe(429);
    expect(mocks.resetParentPassword).not.toHaveBeenCalled();
  });

  it("حدث account.parent_reset بمعرّفات فقط (SC-026)", async () => {
    await POST(req({ username: "new.name" }));
    const entry = mocks.logSecurityEvent.mock.calls[0][0];
    expect(entry).toMatchObject({ event: "account.parent_reset", actorId: 3, details: { halaqahId: 7, targetId: 41 } });
    const dump = JSON.stringify(entry).toLowerCase();
    expect(dump).not.toContain(PASSWORD.toLowerCase());
    expect(dump).not.toContain("new.name");
  });
});
