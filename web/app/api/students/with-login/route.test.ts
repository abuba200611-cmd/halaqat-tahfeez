import { beforeEach, describe, expect, it, vi } from "vitest";

/* 009 US10 — POST /api/students/with-login (FR-096–100، D13). كل القيم وهمية. */

const mocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  guardImpersonation: vi.fn(),
  checkRateLimit: vi.fn(),
  createStudentWithLogin: vi.fn(),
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
vi.mock("@/lib/audit-log", () => ({ logSecurityEvent: mocks.logSecurityEvent }));
vi.mock("@/lib/webhooks-db", () => ({ emitHalaqahEvent: mocks.emitHalaqahEvent }));
vi.mock("@/lib/dev-error-log", () => ({ logServerError: async () => {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

const { POST } = await import("./route");
const { mockAuthz } = await import("@/lib/team/authz.test-utils");

const PASSWORD = "secret1";
const req = (over: Record<string, unknown> = {}) =>
  new Request("http://localhost/api/students/with-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "طالب أ", username: "Talib.A", password: PASSWORD, group: "المجموعة أ", ...over }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  mocks.currentTeacher.mockResolvedValue({ id: 3, halaqahId: 7, role: "supervisor" });
  mocks.guardImpersonation.mockResolvedValue(null);
  mocks.checkRateLimit.mockResolvedValue(true);
  mocks.createStudentWithLogin.mockResolvedValue({ ok: true, studentId: "abcd1234abcd1234" });
  mocks.emitHalaqahEvent.mockResolvedValue(undefined);
});

describe("POST /api/students/with-login", () => {
  it("200 {ok, studentId}؛ الاسم موحَّد والحلقة من الجلسة والكلمة مجزّأة", async () => {
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, studentId: "abcd1234abcd1234" });
    expect(mocks.createStudentWithLogin).toHaveBeenCalledWith({
      halaqahId: 7,
      name: "طالب أ",
      group: "المجموعة أ",
      username: "talib.a",
      passwordHash: `hash:${PASSWORD.length}`,
    });
  });

  it("أرقام عربية في اسم المستخدم تُحوَّل للاتينية (قاعدة 007)", async () => {
    await POST(req({ username: "talib٢٣" }));
    expect(mocks.createStudentWithLogin.mock.calls[0][0].username).toBe("talib23");
  });

  it("الرد لا يحوي كلمة المرور ولا اسم المستخدم", async () => {
    const text = (await (await POST(req())).text()).toLowerCase();
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain("talib.a");
  });

  it("اسم مأخوذ ⇒ 409 بالرسالة الموحّدة", async () => {
    mocks.createStudentWithLogin.mockResolvedValue({ ok: false, code: "USERNAME_TAKEN" });
    const res = await POST(req());
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe("اسم المستخدم مستخدم من قبل");
    expect(mocks.logSecurityEvent).not.toHaveBeenCalled();
  });

  it.each([
    ["اسم فارغ", { name: " " }],
    ["اسم مستخدم عربي", { username: "طالب" }],
    ["اسم مستخدم قصير", { username: "ab" }],
    ["كلمة < 6", { password: "12345" }],
  ])("%s ⇒ 400 بلا إنشاء", async (_l, over) => {
    expect((await POST(req(over))).status).toBe(400);
    expect(mocks.createStudentWithLogin).not.toHaveBeenCalled();
  });

  it("معلّم غير مشرف ⇒ 403؛ بلا جلسة ⇒ 401", async () => {
    mocks.currentTeacher.mockResolvedValue({ id: 4, halaqahId: 7, role: "assistant" });
    expect((await POST(req())).status).toBe(403);
    mocks.currentTeacher.mockResolvedValue(null);
    expect((await POST(req())).status).toBe(401);
    expect(mocks.createStudentWithLogin).not.toHaveBeenCalled();
  });

  it("«عرض كـ» و حدّ المعدّل يمنعان", async () => {
    mocks.guardImpersonation.mockResolvedValue(Response.json({ error: "x" }, { status: 403 }));
    expect((await POST(req())).status).toBe(403);
    mocks.guardImpersonation.mockResolvedValue(null);
    mocks.checkRateLimit.mockResolvedValue(false);
    expect((await POST(req())).status).toBe(429);
    expect(mocks.createStudentWithLogin).not.toHaveBeenCalled();
  });

  it("حدث account.student_create بمعرّفات فقط (SC-026)", async () => {
    await POST(req());
    const entry = mocks.logSecurityEvent.mock.calls[0][0];
    expect(entry).toMatchObject({ event: "account.student_create", actorId: 3, details: { halaqahId: 7, studentId: "abcd1234abcd1234" } });
    const dump = JSON.stringify(entry).toLowerCase();
    expect(dump).not.toContain(PASSWORD);
    expect(dump).not.toContain("talib.a");
  });

  it("فشل حدث الويب هوك لا يُفشل الإنشاء", async () => {
    mocks.emitHalaqahEvent.mockRejectedValue(new Error("hook down"));
    expect((await POST(req())).status).toBe(200);
  });

  it("خطأ غير متوقع ⇒ 500 عام بلا تسريب", async () => {
    mocks.createStudentWithLogin.mockRejectedValue(new Error("secret db detail"));
    const res = await POST(req());
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("secret db detail");
  });
});
