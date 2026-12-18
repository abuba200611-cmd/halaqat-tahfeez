import { beforeEach, describe, expect, it, vi } from "vitest";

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
const { GET } = await import("./route");

const board = {
  periodStart: "2026-12-13",
  periodEnd: "2026-12-19",
  classDays: 2,
  rows: [],
  empty: false,
};
const call = (qs = "") => GET(new Request(`http://localhost/api/halaqah/knights/board${qs}`));

describe("GET /api/halaqah/knights/board", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthz();
    authMocks.currentTeacher.mockResolvedValue({ id: 3, halaqahId: 7, role: "assistant" });
    scopeMocks.loadHalaqahScope.mockResolvedValue({ mosqueId: null, standaloneOrigin: true });
    dbMocks.loadBoard.mockResolvedValue(board);
  });

  it("بلا جلسة معلّم ⇒ 401", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await call()).status).toBe(401);
    expect(dbMocks.loadBoard).not.toHaveBeenCalled();
  });

  it("حلقة جامع أصلية ⇒ 404", async () => {
    scopeMocks.loadHalaqahScope.mockResolvedValue({ mosqueId: 5, standaloneOrigin: false });
    expect((await call()).status).toBe(404);
  });

  it("الميزة معطّلة ⇒ 403", async () => {
    mockAuthz({ deny: ["knights"] });
    const res = await call();
    expect(res.status).toBe(403);
    expect(dbMocks.loadBoard).not.toHaveBeenCalled();
  });

  it("الافتراضي: أسبوع اليوم الحالي (الأحد–السبت بتقويم الرياض)", async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(board);
    expect(dbMocks.loadBoard).toHaveBeenCalledWith(7, { kind: "week", start: "2026-12-13", end: "2026-12-19" });
  });

  it("period=month&start يُحمَل على الشهر الذي يحوي التاريخ", async () => {
    await call("?period=month&start=2026-11-20");
    expect(dbMocks.loadBoard).toHaveBeenCalledWith(7, { kind: "month", start: "2026-11-01", end: "2026-11-30" });
  });

  it("تنسيق start صارم ⇒ 400", async () => {
    for (const bad of ["2026-2-3", "2026-02-31", "abc", "20261215", ""]) {
      const res = await call(`?start=${bad}`);
      expect(res.status).toBe(400);
    }
    expect(dbMocks.loadBoard).not.toHaveBeenCalled();
  });

  it("period غير صحيحة ⇒ 400", async () => {
    expect((await call("?period=year")).status).toBe(400);
  });

  it("الحلقة من الجلسة حصراً (معاملات الطلب لا تغيّرها)", async () => {
    await call("?halaqahId=99&teacherId=99");
    expect(dbMocks.loadBoard.mock.calls[0][0]).toBe(7);
  });
});
