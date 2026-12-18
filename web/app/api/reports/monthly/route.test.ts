import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  009 R18: تقرير الحلقة الشهري خلف «التقارير» للمستقلة فقط. المعطّلة ⇒ 403 بلا قراءة بيانات؛
  حلقة الجامع تمرّ كما كانت (requireFeature تمرّر الحلقات الأصلية).
*/

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
const dbMocks = vi.hoisted(() => ({ listApprovedWardLogs: vi.fn(), listStudentLinks: vi.fn() }));
vi.mock("@/lib/db", () => dbMocks);
vi.mock("@/lib/tasjeel-db", () => ({ listWardsForUsernames: vi.fn(async () => []) }));
vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());

const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const authz = await import("@/lib/team/authz");
const { GET } = await import("./route");

describe("GET /api/reports/monthly", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthz();
    authMocks.currentTeacher.mockResolvedValue({ id: 3, halaqahId: 7, role: "supervisor" });
    dbMocks.listStudentLinks.mockResolvedValue({});
    dbMocks.listApprovedWardLogs.mockResolvedValue([]);
  });

  it("بلا جلسة ⇒ 401", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });

  it("الميزة معطّلة للحلقة المستقلة ⇒ 403 بلا قراءة أي بيانات", async () => {
    mockAuthz({ deny: ["reports"] });
    const res = await GET();
    expect(res.status).toBe(403);
    expect(authz.requireFeature).toHaveBeenCalledWith(7, "reports");
    expect(dbMocks.listStudentLinks).not.toHaveBeenCalled();
  });

  it("الميزة مفعّلة ⇒ 200", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ months: [] });
  });
});
