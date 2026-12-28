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

const featureMocks = vi.hoisted(() => ({ resolveHalaqahFeature: vi.fn() }));
vi.mock("@/lib/halaqah-access-db", () => featureMocks);

vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());

const authz = await import("@/lib/team/authz");
const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const { GET } = await import("./route");

describe("GET /api/student/nav-context", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthz({ deny: ["attendance.record", "wards.record"] });
    authMocks.currentStudent.mockResolvedValue({ teacherId: 3, id: "s1", name: "طالب", halaqahName: "ح" });
    featureMocks.resolveHalaqahFeature.mockResolvedValue(true);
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
    expect(await res.json()).toEqual({
      stage: "primary",
      classmatesEnabled: true,
      features: { juz_progress: true },
      arifAttendance: false,
      arifWards: false,
    });
  });

  it("حلقة مستقلة أطفأ مشرفها تقدّم الأجزاء ⇒ features.juz_progress=false (R18)", async () => {
    stageDbMocks.getHalaqahStage.mockResolvedValue("primary");
    dbMocks.halaqahClassmatesVisible.mockResolvedValue(false);
    featureMocks.resolveHalaqahFeature.mockResolvedValue(false);

    const body = await (await GET()).json();
    expect(featureMocks.resolveHalaqahFeature).toHaveBeenCalledWith(3, "juz_progress");
    expect(body.features).toEqual({ juz_progress: false });
  });

  it("عريف ممنوح ⇒ arifAttendance=true، والفحص حيّ لكل طلب بحسب جلسة الطالب (009 US8)", async () => {
    stageDbMocks.getHalaqahStage.mockResolvedValue("secondary");
    dbMocks.halaqahClassmatesVisible.mockResolvedValue(false);
    mockAuthz({ allow: ["attendance.record"] });
    const body = await (await GET()).json();
    expect(body.arifAttendance).toBe(true);
    expect(body.arifWards).toBe(false); // الحضور لا يفتح الأوراد
    expect(authz.requireStudentPermission).toHaveBeenCalledWith(expect.objectContaining({ id: "s1", teacherId: 3 }), "attendance.record");
    // سُحبت الصلاحية: الطلب التالي يعيد false فوراً
    mockAuthz({ deny: ["attendance.record"] });
    expect((await (await GET()).json()).arifAttendance).toBe(false);
  });

  it("فشل فحص الصلاحية لا يكسر السياق: القسم مخفي فقط", async () => {
    stageDbMocks.getHalaqahStage.mockResolvedValue("secondary");
    dbMocks.halaqahClassmatesVisible.mockResolvedValue(true);
    vi.mocked(authz.requireStudentPermission).mockRejectedValueOnce(new Error("db down"));
    const res = await GET();
    expect(res.status).toBe(200);
    expect((await res.json()).arifAttendance).toBe(false);
  });
});
