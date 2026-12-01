import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  003 T035 — GET /api/teacher/onboarding: 401 بلا جلسة، شكل الاستجابة بلا أسماء
  ولا معرّفات، والحلقة من الجلسة حصراً (معامل الاستعلام يُهمل).
*/

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "غير مصرّح" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);

const dbMocks = vi.hoisted(() => ({ getOnboardingFacts: vi.fn() }));
vi.mock("@/lib/onboarding-db", () => dbMocks);

const rateLimitMocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(async () => true),
  rateLimited: vi.fn(() => Response.json({ error: "محاولات كثيرة، حاول لاحقاً" }, { status: 429 })),
}));
vi.mock("@/lib/rate-limit", () => rateLimitMocks);

const { GET } = await import("./route");

const TEACHER = { id: 2, halaqahId: 7, role: "supervisor" as const };
const FACTS = {
  stage: "primary",
  students: 4,
  hasAttendance: true,
  hasWard: false,
  createdAt: "2026-12-02T08:00:00.000Z",
  role: "supervisor",
};

beforeEach(() => {
  vi.clearAllMocks();
  authMocks.currentTeacher.mockResolvedValue(TEACHER);
  dbMocks.getOnboardingFacts.mockResolvedValue(FACTS);
  rateLimitMocks.checkRateLimit.mockResolvedValue(true);
});

describe("GET /api/teacher/onboarding", () => {
  it("بلا جلسة: 401 ولا استعلام", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
    expect(dbMocks.getOnboardingFacts).not.toHaveBeenCalled();
  });

  it("الاستجابة بالشكل المطلوب بلا أسماء ولا معرّفات", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual(FACTS);
    expect(Object.keys(body).sort()).toEqual(
      ["createdAt", "hasAttendance", "hasWard", "role", "stage", "students"].sort(),
    );
  });

  it("الحلقة من الجلسة حصراً (لا معامل استعلام)", async () => {
    // GET لا يقرأ الطلب أصلاً: لا يمكن لمعامل halaqah أن يؤثر
    expect(GET.length).toBe(0);
    await GET();
    expect(dbMocks.getOnboardingFacts).toHaveBeenCalledWith(7, 2, "supervisor");
  });

  it("سقف المعدّل بمفتاح المعلّم", async () => {
    await GET();
    expect(rateLimitMocks.checkRateLimit).toHaveBeenCalledWith("onboarding:2", expect.any(Number), expect.any(Number));
    rateLimitMocks.checkRateLimit.mockResolvedValue(false);
    expect((await GET()).status).toBe(429);
  });
});
