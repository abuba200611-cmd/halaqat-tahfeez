import { beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: vi.fn(async () => null) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => true), rateLimited: vi.fn() }));
const eventMocks = vi.hoisted(() => ({ listTeamEvents: vi.fn() }));
vi.mock("@/lib/team/events-db", () => eventMocks);

const authz = await import("@/lib/team/authz");
const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const { GET } = await import("./route");

const me = { id: 1, halaqahId: 7, role: "supervisor", teacherName: "مشرف أ" };
const get = (query = "") => GET(new Request(`http://localhost/api/team/events${query}`));

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  authMocks.currentTeacher.mockResolvedValue(me);
  eventMocks.listTeamEvents.mockResolvedValue([]);
});

describe("GET /api/team/events", () => {
  it("401 بلا جلسة، 403 لمعلّم، 404 لحلقة جامع أصلية", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
    authMocks.currentTeacher.mockResolvedValue({ ...me, role: "assistant" });
    expect((await get()).status).toBe(403);
    authMocks.currentTeacher.mockResolvedValue(me);
    vi.mocked(authz.loadTeacherAccess).mockResolvedValueOnce({ scoped: false, isSupervisor: true, permissions: {}, features: {} });
    expect((await get()).status).toBe(404);
    expect(eventMocks.listTeamEvents).not.toHaveBeenCalled();
  });

  it("يعيد أحداث حلقة الجلسة فقط، والحدّ الافتراضي 100 أو من الاستعلام", async () => {
    const events = [{ id: "1", kind: "permission.grant", actorName: "مشرف أ", subjectLabel: "طالب abc123", detail: {}, createdAt: "2026-12-14T00:00:00.000Z" }];
    eventMocks.listTeamEvents.mockResolvedValue(events);
    const res = await get();
    expect(await res.json()).toEqual({ events });
    expect(eventMocks.listTeamEvents).toHaveBeenLastCalledWith(7, 100);
    await get("?limit=25");
    expect(eventMocks.listTeamEvents).toHaveBeenLastCalledWith(7, 25);
    await get("?limit=abc");
    expect(eventMocks.listTeamEvents).toHaveBeenLastCalledWith(7, 100);
  });
});
