import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  007 — POST /api/students/credentials: تسجيل المصدر «teacher» (T039)، انحدار قاعدة الاسم (T048-أ)،
  وحراسة «حساب واحد» (T048-ب / FR-030). كل القيم وهمية.
*/

const mocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  guardImpersonation: vi.fn(),
  setStudentCredentials: vi.fn(),
  recordLoginSource: vi.fn(),
  getStudentLoginState: vi.fn(),
  usernameTakenByOther: vi.fn(),
}));

vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
vi.mock("@/lib/auth", () => ({
  currentTeacher: mocks.currentTeacher,
  hashPassword: (p: string) => `hash:${p}`,
  unauthorized: () => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 }),
}));
vi.mock("@/lib/db", () => ({ setStudentCredentials: mocks.setStudentCredentials, studentUsernames: vi.fn() }));
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: mocks.guardImpersonation }));
vi.mock("@/lib/login-source-db", () => ({ recordLoginSource: mocks.recordLoginSource }));
vi.mock("@/lib/student-login-state-db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/student-login-state-db")>()),
  usernameTakenByOther: mocks.usernameTakenByOther,
  getStudentLoginState: mocks.getStudentLoginState,
}));
vi.mock("@/lib/dev-error-log", () => ({ logServerError: async () => {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

const { POST } = await import("./route");
const { UserError } = await import("@/lib/user-error");

function req(over: Record<string, unknown> = {}): Request {
  return new Request("http://localhost/api/students/credentials", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ studentId: "s1", username: "ali.test", password: "secret1", ...over }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.currentTeacher.mockResolvedValue({ id: 1, halaqahId: 7, role: "supervisor" });
  mocks.guardImpersonation.mockResolvedValue(null);
  mocks.setStudentCredentials.mockResolvedValue(undefined);
  mocks.recordLoginSource.mockResolvedValue(undefined);
  mocks.getStudentLoginState.mockResolvedValue({ kind: "none", username: null });
  mocks.usernameTakenByOther.mockResolvedValue(false);
});

describe("تسجيل مصدر الدخول (T039)", () => {
  it("بعد نجاح الحفظ ⇒ recordLoginSource(halaqah, student, 'teacher')", async () => {
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(mocks.recordLoginSource).toHaveBeenCalledWith(7, "s1", "teacher");
  });

  it("فشل التسجيل لا يغيّر الرد", async () => {
    mocks.recordLoginSource.mockRejectedValue(new Error("boom"));
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, username: "ali.test" });
  });

  it("لا يُستدعى عند فشل الحفظ", async () => {
    mocks.setStudentCredentials.mockRejectedValue(new UserError("الطالب غير موجود"));
    const res = await POST(req());
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(mocks.recordLoginSource).not.toHaveBeenCalled();
  });
});

describe("انحدار قاعدة الاسم (T048-أ)", () => {
  it("اسم عربي ⇒ 400 ولا حفظ", async () => {
    const res = await POST(req({ username: "طالب" }));
    expect(res.status).toBe(400);
    expect(mocks.setStudentCredentials).not.toHaveBeenCalled();
  });

  it("الأرقام العربية تُحوَّل إلى لاتينية", async () => {
    const res = await POST(req({ username: "ali٢٣٤" }));
    expect(res.status).toBe(200);
    expect(mocks.setStudentCredentials).toHaveBeenCalledWith(7, "s1", "ali234", expect.any(String));
  });

  it("«Ali1» يُصغَّر", async () => {
    await POST(req({ username: "Ali1" }));
    expect(mocks.setStudentCredentials).toHaveBeenCalledWith(7, "s1", "ali1", expect.any(String));
  });

  it("أقل من 3 أو أكثر من 40 ⇒ 400", async () => {
    expect((await POST(req({ username: "ab" }))).status).toBe(400);
    expect((await POST(req({ username: "a".repeat(41) }))).status).toBe(400);
    expect(mocks.setStudentCredentials).not.toHaveBeenCalled();
  });

  it("تكرار الاسم بحالة أحرف مختلفة ⇒ «مستخدم من قبل»", async () => {
    mocks.setStudentCredentials.mockRejectedValue(new UserError("اسم المستخدم مستخدم من قبل"));
    const res = await POST(req({ username: "ALI.TEST" }));
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(((await res.json()) as { error: string }).error).toBe("اسم المستخدم مستخدم من قبل");
  });

  it("غير المشرف ⇒ 403 ولا حفظ", async () => {
    mocks.currentTeacher.mockResolvedValue({ id: 2, halaqahId: 7, role: "assistant" });
    expect((await POST(req())).status).toBe(403);
    expect(mocks.setStudentCredentials).not.toHaveBeenCalled();
  });
});

describe("حراسة حساب واحد (T048-ب / FR-030)", () => {
  it("طالب بلا أي دخول ⇒ يُسمح، والحالة تُقرأ بحلقة الجلسة", async () => {
    expect((await POST(req())).status).toBe(200);
    expect(mocks.getStudentLoginState).toHaveBeenCalledWith(7, "s1");
    expect(mocks.setStudentCredentials).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["حساب Google", { kind: "google", username: "g.user" }],
    ["ربط tasjeel", { kind: "link", username: null }],
    ["username بلا كلمة مرور", { kind: "google", username: "orphan.1" }],
  ])("%s ⇒ 409 «هذا الطالب لديه حساب» ولا setStudentCredentials", async (_label, state) => {
    mocks.getStudentLoginState.mockResolvedValue(state);
    const res = await POST(req({ username: "g.user" }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "هذا الطالب لديه حساب" });
    expect(mocks.setStudentCredentials).not.toHaveBeenCalled();
    expect(mocks.recordLoginSource).not.toHaveBeenCalled();
  });

  it("username+password: يُسمح بالاسم نفسه فقط (إعادة تعيين كلمة المرور)", async () => {
    mocks.getStudentLoginState.mockResolvedValue({ kind: "password", username: "ali.test" });
    expect((await POST(req({ username: "ALI.test" }))).status).toBe(200);
    expect(mocks.setStudentCredentials).toHaveBeenCalledTimes(1);
  });

  it("username+password باسم آخر ⇒ 409", async () => {
    mocks.getStudentLoginState.mockResolvedValue({ kind: "password", username: "ali.test" });
    const res = await POST(req({ username: "different.name" }));
    expect(res.status).toBe(409);
    expect(mocks.setStudentCredentials).not.toHaveBeenCalled();
  });

  it("الاسم مستعمل عند طالب آخر (أو في نظام تسجيل الطلاب) ⇒ 400 «مستخدم من قبل» ولا حفظ (FR-027)", async () => {
    mocks.usernameTakenByOther.mockResolvedValue(true);
    const res = await POST(req());
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "اسم المستخدم مستخدم من قبل" });
    expect(mocks.usernameTakenByOther).toHaveBeenCalledWith(7, "s1", "ali.test");
    expect(mocks.setStudentCredentials).not.toHaveBeenCalled();
  });
});
