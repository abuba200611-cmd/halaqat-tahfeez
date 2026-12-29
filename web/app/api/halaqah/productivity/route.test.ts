import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ currentTeacher: vi.fn(), unauthorized: () => new Response(null, { status: 401 }) }));
vi.mock("@/lib/auth", () => auth);
const authz = vi.hoisted(() => ({ requireSupervisorAction: vi.fn() }));
vi.mock("@/lib/team/authz", () => authz);
const store = vi.hoisted(() => ({ loadWardStats: vi.fn() }));
vi.mock("@/lib/knights/knights-db", () => store);
vi.mock("@/lib/riyadh-date", () => ({ riyadhTodayISO: () => "2026-12-30" }));

const { GET } = await import("./route");
const get = (query = "") => GET(new Request(`http://localhost/api/halaqah/productivity${query}`));

beforeEach(() => {
  vi.clearAllMocks();
  auth.currentTeacher.mockResolvedValue({ id: 5, halaqahId: 7, role: "supervisor" });
  authz.requireSupervisorAction.mockResolvedValue(null);
  store.loadWardStats.mockResolvedValue([
    { studentId: "s1", name: "خالد", hifzPages: 12, reviewPages: 40, activeDays: 3 },
  ]);
});

describe("GET /api/halaqah/productivity", () => {
  it("بلا جلسة ⇒ 401، ولغير المشرف ⇒ 403 بلا قراءة", async () => {
    auth.currentTeacher.mockResolvedValueOnce(null);
    expect((await get()).status).toBe(401);
    authz.requireSupervisorAction.mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect((await get()).status).toBe(403);
    expect(store.loadWardStats).not.toHaveBeenCalled();
  });

  it("الافتراضي الشهر الهجري الحالي لحلقة الجلسة، لا المرسلة", async () => {
    const body = await (await get("?halaqahId=99")).json();
    expect(store.loadWardStats).toHaveBeenCalledWith(7, expect.objectContaining({ start: "2026-12-10", end: "2027-01-08" }));
    expect(body).toMatchObject({ kind: "month", totals: { hifzPages: 12, reviewPages: 40, totalPages: 52 } });
  });

  it("أسبوع سابق", async () => {
    expect((await get("?period=week&date=2026-12-26")).status).toBe(200);
    expect(store.loadWardStats).toHaveBeenCalledWith(7, expect.objectContaining({ start: "2026-12-20", end: "2026-12-26" }));
  });

  it("فترة أو تاريخ غير صحيح ⇒ 400", async () => {
    for (const q of ["?period=year", "?date=2027-05-01", "?date=x"]) expect((await get(q)).status).toBe(400);
    expect(store.loadWardStats).not.toHaveBeenCalled();
  });
});
