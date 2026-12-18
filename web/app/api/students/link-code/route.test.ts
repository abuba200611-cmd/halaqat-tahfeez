import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  guardImpersonation: vi.fn(),
  createStudentGoogleLinkToken: vi.fn(),
  getStudentLoginState: vi.fn(),
}));

vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
vi.mock("@/lib/auth", () => ({
  currentTeacher: mocks.currentTeacher,
  unauthorized: () => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 }),
}));
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: mocks.guardImpersonation }));
vi.mock("@/lib/db", () => ({ createStudentGoogleLinkToken: mocks.createStudentGoogleLinkToken }));
vi.mock("@/lib/student-login-state-db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/student-login-state-db")>()),
  getStudentLoginState: mocks.getStudentLoginState,
}));

const { POST } = await import("./route");

const req = () =>
  new Request("http://localhost/api/students/link-code", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ studentId: "s1" }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.guardImpersonation.mockResolvedValue(null);
  mocks.createStudentGoogleLinkToken.mockResolvedValue({ token: "t", expiresAt: "x" });
  mocks.getStudentLoginState.mockResolvedValue({ kind: "none", username: null });
});

describe("POST /api/students/link-code", () => {
  it("مساعد (assistant): 403 بنفس نص credentials، بلا إصدار رمز", async () => {
    mocks.currentTeacher.mockResolvedValue({ id: 2, halaqahId: 7, role: "assistant" });
    const res = await POST(req());
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: string }).error).toBe("تعيين حساب الطالب متاح لمشرف الحلقة فقط");
    expect(mocks.createStudentGoogleLinkToken).not.toHaveBeenCalled();
  });

  it("أثناء «عرض كـ»: يُحجب بردّ الحارس قبل الإصدار", async () => {
    mocks.currentTeacher.mockResolvedValue({ id: 1, halaqahId: 7, role: "supervisor" });
    mocks.guardImpersonation.mockResolvedValue(Response.json({ error: "blocked" }, { status: 403 }));
    const res = await POST(req());
    expect(res.status).toBe(403);
    expect(mocks.createStudentGoogleLinkToken).not.toHaveBeenCalled();
  });

  it("مشرف عادي: يُصدر الرمز", async () => {
    mocks.currentTeacher.mockResolvedValue({ id: 1, halaqahId: 7, role: "supervisor" });
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(mocks.createStudentGoogleLinkToken).toHaveBeenCalledWith(
      expect.objectContaining({ halaqahId: 7, studentId: "s1", createdById: 1 }),
    );
  });

  it("بلا جلسة: 401", async () => {
    mocks.currentTeacher.mockResolvedValue(null);
    expect((await POST(req())).status).toBe(401);
  });
});

describe("حراسة حساب واحد (007 T052 / FR-030)", () => {
  beforeEach(() => mocks.currentTeacher.mockResolvedValue({ id: 1, halaqahId: 7, role: "supervisor" }));

  it.each([
    ["google", { kind: "google", username: "g.user" }],
    ["link", { kind: "link", username: null }],
    ["password", { kind: "password", username: "p.user" }],
  ])("طالب له دخول (%s) ⇒ 409 «هذا الطالب لديه حساب» ولا إصدار رمز", async (_label, state) => {
    mocks.getStudentLoginState.mockResolvedValue(state);
    const res = await POST(req());
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "هذا الطالب لديه حساب" });
    expect(mocks.createStudentGoogleLinkToken).not.toHaveBeenCalled();
  });

  it("طالب بلا دخول ⇒ كما اليوم، والحالة تُقرأ بحلقة الجلسة", async () => {
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(mocks.getStudentLoginState).toHaveBeenCalledWith(7, "s1");
    expect(mocks.createStudentGoogleLinkToken).toHaveBeenCalledTimes(1);
  });
});
