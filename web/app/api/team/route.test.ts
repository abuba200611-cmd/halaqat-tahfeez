import { beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: vi.fn(async () => null) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => true), rateLimited: vi.fn() }));
const featureMocks = vi.hoisted(() => ({ getHalaqahFeatureStates: vi.fn() }));
vi.mock("@/lib/halaqah-access-db", () => featureMocks);
const teamMocks = vi.hoisted(() => ({ listTeam: vi.fn() }));
vi.mock("@/lib/team/team-db", () => teamMocks);
const grantMocks = vi.hoisted(() => ({ listGrants: vi.fn() }));
vi.mock("@/lib/team/grants-db", () => grantMocks);
const arifMocks = vi.hoisted(() => ({ listArifs: vi.fn(), listArifCandidates: vi.fn() }));
vi.mock("@/lib/team/arif-db", () => arifMocks);
const regMocks = vi.hoisted(() => ({ countPendingRegistrationRequests: vi.fn() }));
vi.mock("@/lib/halaqah-registration-db", () => regMocks);

const authz = await import("@/lib/team/authz");
const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const { GET } = await import("./route");

const me = { id: 1, halaqahId: 7, role: "supervisor", teacherName: "مشرف أ", username: "secret-user", halaqahName: "حلقة أ" };

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  authMocks.currentTeacher.mockResolvedValue(me);
  featureMocks.getHalaqahFeatureStates.mockResolvedValue({});
  teamMocks.listTeam.mockResolvedValue([
    { id: 1, name: "مشرف أ", role: "supervisor", active: true },
    { id: 2, name: "معلّم أ", role: "assistant", active: true },
    { id: 3, name: "معلّم ب", role: "assistant", active: false },
  ]);
  grantMocks.listGrants.mockResolvedValue([]);
  arifMocks.listArifs.mockResolvedValue([]);
  arifMocks.listArifCandidates.mockResolvedValue([]);
  regMocks.countPendingRegistrationRequests.mockResolvedValue(0);
});

describe("GET /api/team", () => {
  it("بلا جلسة → 401", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });

  it("معلّم (غير مشرف) → 403 بلا استعلام", async () => {
    authMocks.currentTeacher.mockResolvedValue({ ...me, role: "assistant" });
    expect((await GET()).status).toBe(403);
    expect(teamMocks.listTeam).not.toHaveBeenCalled();
  });

  it("حلقة جامع أصلية → 404", async () => {
    vi.mocked(authz.loadTeacherAccess).mockResolvedValueOnce({ scoped: false, isSupervisor: true, permissions: {}, features: {} });
    expect((await GET()).status).toBe(404);
    expect(teamMocks.listTeam).not.toHaveBeenCalled();
  });

  it("المشرف: الحدود والمشرفون (isMe) والمعلّمون بصلاحياتهم، بلا اسم مستخدم", async () => {
    grantMocks.listGrants.mockImplementation(async (_h: number, _k: string, id: string) =>
      id === "2" ? [{ key: "attendance.record", granted: false }] : [],
    );
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      limits: unknown;
      supervisors: { id: number; isMe: boolean }[];
      teachers: { id: number; active: boolean; permissions: { key: string; granted: boolean; overridden: boolean; labelAr: string }[] }[];
    };
    expect(body.limits).toEqual({ maxSupervisors: 3, maxArifs: 3 });
    expect(body.supervisors).toEqual([{ id: 1, name: "مشرف أ", isMe: true }]);
    expect(body.teachers.map((t) => [t.id, t.active])).toEqual([[2, true], [3, false]]);
    const att = body.teachers[0].permissions.find((p) => p.key === "attendance.record");
    expect(att).toMatchObject({ granted: false, overridden: true });
    const wards = body.teachers[0].permissions.find((p) => p.key === "wards.record");
    expect(wards).toMatchObject({ granted: true, overridden: false });
    expect(JSON.stringify(body)).not.toContain("secret-user");
  });

  it("العرفاء والمرشّحون من حلقة الجلسة، بالأسماء والأهلية فقط (009 US8)", async () => {
    arifMocks.listArifs.mockResolvedValue([{ studentId: "s1", name: "طالب أ", active: true, permissions: ["attendance.record"] }]);
    arifMocks.listArifCandidates.mockResolvedValue([
      { studentId: "s2", name: "طالب ب", eligible: true, reason: null },
      { studentId: "s3", name: "طالب ج", eligible: false, reason: "يحتاج حساب دخول" },
    ]);
    const body = (await (await GET()).json()) as { arifs: unknown[]; arifCandidates: unknown[] };
    expect(arifMocks.listArifs).toHaveBeenCalledWith(7);
    expect(arifMocks.listArifCandidates).toHaveBeenCalledWith(7);
    expect(body.arifs).toEqual([{ studentId: "s1", name: "طالب أ", active: true, permissions: ["attendance.record"] }]);
    expect(body.arifCandidates).toEqual([
      { studentId: "s2", name: "طالب ب", eligible: true, reason: null },
      { studentId: "s3", name: "طالب ج", eligible: false, reason: "يحتاج حساب دخول" },
    ]);
  });
  it("عدّاد طلبات التسجيل: عدد بانتظار الحلقة، وصفر إن كان التسجيل العام مطفأً (T133)", async () => {
    regMocks.countPendingRegistrationRequests.mockResolvedValue(4);
    featureMocks.getHalaqahFeatureStates.mockResolvedValue({ registration: true });
    expect(((await (await GET()).json()) as { pendingRegistrations: number }).pendingRegistrations).toBe(4);
    expect(regMocks.countPendingRegistrationRequests).toHaveBeenCalledWith(7);
    featureMocks.getHalaqahFeatureStates.mockResolvedValue({ registration: false });
    expect(((await (await GET()).json()) as { pendingRegistrations: number }).pendingRegistrations).toBe(0);
  });
});
