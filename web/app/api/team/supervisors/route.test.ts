import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeWorld } from "@/tests/team/world";

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: vi.fn(async () => null) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => true), rateLimited: vi.fn() }));
const eventMocks = vi.hoisted(() => ({ logTeamEvent: vi.fn(async () => undefined) }));
vi.mock("@/lib/team/events-db", () => eventMocks);
const auditMocks = vi.hoisted(() => ({ logSecurityEvent: vi.fn(async () => undefined) }));
vi.mock("@/lib/audit-log", () => auditMocks);
const dbState = vi.hoisted(() => ({ pool: null as unknown }));
vi.mock("@/lib/db", () => ({ db: () => ({ pool: dbState.pool, sql: vi.fn() }) }));

const authz = await import("@/lib/team/authz");
const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const { POST } = await import("./route");

const post = (body: unknown) => POST(new Request("http://localhost/api/team/supervisors", { method: "POST", body: JSON.stringify(body) }));
const as = (id: number, role: "supervisor" | "assistant" = "supervisor") => ({ id, halaqahId: 1, role, teacherName: `معلّم ${id}` });
const A = { deactivated: false, sessionVersion: 0 };

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  authMocks.currentTeacher.mockResolvedValue(as(1));
});

describe("POST /api/team/supervisors — ترقية", () => {
  it("401 / 403 لمعلّم / 404 لحلقة جامع أصلية، بلا أي ترانزاكشن", async () => {
    const world = makeWorld({ 1: { role: "supervisor", ...A }, 2: { role: "assistant", ...A } });
    dbState.pool = world.pool;
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await post({ teacherId: 2 })).status).toBe(401);
    authMocks.currentTeacher.mockResolvedValue(as(2, "assistant"));
    expect((await post({ teacherId: 2 })).status).toBe(403);
    authMocks.currentTeacher.mockResolvedValue(as(1));
    vi.mocked(authz.loadTeacherAccess).mockResolvedValueOnce({ scoped: false, isSupervisor: true, permissions: {}, features: {} });
    expect((await post({ teacherId: 2 })).status).toBe(404);
    expect(world.pool.connect).not.toHaveBeenCalled();
  });

  it("جسم غير صالح → 400", async () => {
    dbState.pool = makeWorld({ 1: { role: "supervisor", ...A } }).pool;
    expect((await post({ teacherId: "x" })).status).toBe(400);
    expect((await post({})).status).toBe(400);
  });

  it("ينجح: الدور يتزامن في teachers وmemberships ويُسجَّل حدث الفريق والأمان", async () => {
    const world = makeWorld({ 1: { role: "supervisor", ...A }, 2: { role: "assistant", ...A } });
    dbState.pool = world.pool;
    const res = await post({ teacherId: 2 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(world.teachers.get(2)?.role).toBe("supervisor");
    expect(world.memberships.get("2")).toBe("supervisor");
    expect(eventMocks.logTeamEvent).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "supervisor.promote", actorTeacherId: 1, subjectKind: "teacher", subjectId: 2 }),
    );
    expect(auditMocks.logSecurityEvent).toHaveBeenCalledWith(expect.objectContaining({ event: "team.supervisor_promote" }));
  });

  it("السقف: عند 3 مشرفين → 409 SUPERVISOR_CAP بنص واضح، بلا أحداث", async () => {
    const world = makeWorld({
      1: { role: "supervisor", ...A },
      2: { role: "supervisor", ...A },
      3: { role: "supervisor", ...A },
      4: { role: "assistant", ...A },
    });
    dbState.pool = world.pool;
    const res = await post({ teacherId: 4 });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "وصلت الحلقة للحد الأقصى من المشرفين", code: "SUPERVISOR_CAP" });
    expect(world.teachers.get(4)?.role).toBe("assistant");
    expect(eventMocks.logTeamEvent).not.toHaveBeenCalled();
  });

  it("أكواد الرفض: NOT_ASSISTANT وTARGET_SUSPENDED (409) وغير الموجود 404", async () => {
    const world = makeWorld({
      1: { role: "supervisor", ...A },
      2: { role: "supervisor", ...A },
      3: { role: "assistant", deactivated: true, sessionVersion: 0 },
    });
    dbState.pool = world.pool;
    const r1 = await post({ teacherId: 2 });
    expect([r1.status, ((await r1.json()) as { code: string }).code]).toEqual([409, "NOT_ASSISTANT"]);
    const r2 = await post({ teacherId: 3 });
    expect([r2.status, ((await r2.json()) as { code: string }).code]).toEqual([409, "TARGET_SUSPENDED"]);
    expect((await post({ teacherId: 99 })).status).toBe(404);
  });

  it("SC-019: ترقيتان متزامنتان وهناك مكان لمشرف واحد فقط ⇒ واحدة تنجح والأخرى 409", async () => {
    const world = makeWorld({
      1: { role: "supervisor", ...A },
      2: { role: "supervisor", ...A },
      3: { role: "assistant", ...A },
      4: { role: "assistant", ...A },
    });
    dbState.pool = world.pool;
    const [a, b] = await Promise.all([post({ teacherId: 3 }), post({ teacherId: 4 })]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect([...world.teachers.values()].filter((t) => t.role === "supervisor")).toHaveLength(3);
    expect(eventMocks.logTeamEvent).toHaveBeenCalledTimes(1);
  });
});
