import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  GET /api/halaqah/knights: معلّم/مشرف فقط، ميزة knights مفعّلة، حلقة permissionScoped، والحلقة من الجلسة.
*/

vi.mock("server-only", () => ({}));
const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
const scopeMocks = vi.hoisted(() => ({ loadHalaqahScope: vi.fn() }));
vi.mock("@/lib/halaqah-access-db", () => scopeMocks);
vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
const dbMocks = vi.hoisted(() => ({ getKnightsOverview: vi.fn(), loadBoard: vi.fn() }));
vi.mock("@/lib/knights/knights-db", () => dbMocks);
vi.mock("@/lib/riyadh-date", () => ({ riyadhTodayISO: () => "2026-12-15" }));
vi.mock("@/lib/error-response", () => ({
  errorResponse: vi.fn(async () => Response.json({ error: "حدث خطأ غير متوقع، حاول مرة أخرى" }, { status: 500 })),
}));

const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const authz = await import("@/lib/team/authz");
const { GET } = await import("./route");

const overview = {
  current: { week: null, month: null },
  history: { week: [], month: [] },
};

describe("GET /api/halaqah/knights", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthz();
    authMocks.currentTeacher.mockResolvedValue({ id: 3, halaqahId: 7, role: "assistant" });
    scopeMocks.loadHalaqahScope.mockResolvedValue({ mosqueId: null, standaloneOrigin: true });
    dbMocks.getKnightsOverview.mockResolvedValue(overview);
  });

  it("بلا جلسة معلّم (طالب/ولي أمر) ⇒ 401 بلا قراءة", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect(dbMocks.getKnightsOverview).not.toHaveBeenCalled();
  });

  it("حلقة جامع أصلية ⇒ 404", async () => {
    scopeMocks.loadHalaqahScope.mockResolvedValue({ mosqueId: 5, standaloneOrigin: false });
    const res = await GET();
    expect(res.status).toBe(404);
    expect(dbMocks.getKnightsOverview).not.toHaveBeenCalled();
  });

  it("الميزة معطّلة ⇒ 403 FEATURE_DISABLED", async () => {
    mockAuthz({ deny: ["knights"] });
    const res = await GET();
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("FEATURE_DISABLED");
    expect(authz.requireFeature).toHaveBeenCalledWith(7, "knights");
    expect(dbMocks.getKnightsOverview).not.toHaveBeenCalled();
  });

  it("المعلّم المساعد والمشرف يقرآن؛ الحلقة من الجلسة لا من الطلب", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(overview);
    expect(dbMocks.getKnightsOverview).toHaveBeenCalledWith(7, "2026-12-15");
    authMocks.currentTeacher.mockResolvedValue({ id: 1, halaqahId: 9, role: "supervisor" });
    await GET();
    expect(dbMocks.getKnightsOverview).toHaveBeenLastCalledWith(9, "2026-12-15");
  });

  it("خطأ قاعدة غير متوقع ⇒ 500 عام بلا تسريب", async () => {
    dbMocks.getKnightsOverview.mockRejectedValue(new Error("connection refused"));
    const res = await GET();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("connection");
  });
});
