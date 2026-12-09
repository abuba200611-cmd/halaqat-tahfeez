import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  004 T105 — GET /api/student/nav-context: فئة الحلقة وتفعيل الزملاء للطالب
  نفسه فقط — معرّف الحلقة من الجلسة حصراً.
*/

const authMocks = vi.hoisted(() => ({
  currentStudent: vi.fn(),
  studentUnauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);

const dbMocks = vi.hoisted(() => ({ halaqahClassmatesVisible: vi.fn() }));
vi.mock("@/lib/db", () => dbMocks);

const stageDbMocks = vi.hoisted(() => ({ getHalaqahStage: vi.fn() }));
vi.mock("@/lib/halaqah-stage-db", () => stageDbMocks);

const { GET } = await import("./route");

describe("GET /api/student/nav-context", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMocks.currentStudent.mockResolvedValue({ teacherId: 3, id: "s1", name: "طالب", halaqahName: "ح" });
  });

  it("بلا جلسة: 401 ولا قراءة من القاعدة", async () => {
    authMocks.currentStudent.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
    expect(stageDbMocks.getHalaqahStage).not.toHaveBeenCalled();
    expect(dbMocks.halaqahClassmatesVisible).not.toHaveBeenCalled();
  });

  it("يرجع الفئة وتفعيل الزملاء لحلقة الطالب من الجلسة", async () => {
    stageDbMocks.getHalaqahStage.mockResolvedValue("primary");
    dbMocks.halaqahClassmatesVisible.mockResolvedValue(true);

    const res = await GET();
    expect(res.status).toBe(200);
    expect(stageDbMocks.getHalaqahStage).toHaveBeenCalledWith(3);
    expect(dbMocks.halaqahClassmatesVisible).toHaveBeenCalledWith(3);
    expect(await res.json()).toEqual({ stage: "primary", classmatesEnabled: true });
  });
});
