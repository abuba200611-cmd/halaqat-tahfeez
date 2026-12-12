import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  currentStudent: vi.fn(),
  isStudentActive: vi.fn(),
  createParentLinkToken: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  currentStudent: mocks.currentStudent,
  studentUnauthorized: () => Response.json({ error: "يجب على الطالب تسجيل الدخول أولاً" }, { status: 401 }),
}));
vi.mock("@/lib/db", () => ({
  isStudentActive: mocks.isStudentActive,
  STUDENT_INACTIVE_MESSAGE: "حسابك موقوف حالياً، تواصل مع معلّمك",
}));
vi.mock("@/lib/parent-db", () => ({ createParentLinkToken: mocks.createParentLinkToken }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => true), rateLimited: vi.fn() }));

const { POST } = await import("./route");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.currentStudent.mockResolvedValue({ teacherId: 1, id: "s1", name: "ط" });
  mocks.createParentLinkToken.mockResolvedValue({ token: "t", expiresAt: "x" });
});

describe("POST /api/student/parent-link", () => {
  it("طالب موقوف: 403 برسالة الإيقاف بلا إصدار رابط", async () => {
    mocks.isStudentActive.mockResolvedValue(false);
    const res = await POST();
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: string }).error).toBe("حسابك موقوف حالياً، تواصل مع معلّمك");
    expect(mocks.createParentLinkToken).not.toHaveBeenCalled();
  });

  it("طالب نشط: يُصدر الرابط", async () => {
    mocks.isStudentActive.mockResolvedValue(true);
    expect((await POST()).status).toBe(200);
  });
});
