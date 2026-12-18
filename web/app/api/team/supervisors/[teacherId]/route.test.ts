import { beforeEach, describe, expect, it, vi } from "vitest";
import { effectivePermissions } from "@/lib/team/effective-permissions";
import { PERMISSIONS, type PermissionDef } from "@/lib/team/permissions";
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
const { DELETE } = await import("./route");

const del = (id: string) =>
  DELETE(new Request(`http://localhost/api/team/supervisors/${id}`, { method: "DELETE" }), { params: Promise.resolve({ teacherId: id }) });
const as = (id: number, role: "supervisor" | "assistant" = "supervisor") => ({ id, halaqahId: 1, role, teacherName: `معلّم ${id}` });
const A = { deactivated: false, sessionVersion: 0 };

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  authMocks.currentTeacher.mockResolvedValue(as(1));
});

describe("DELETE /api/team/supervisors/[teacherId] — تخفيض", () => {
  it("401 / 403 لمعلّم / 404 لحلقة جامع أصلية، بلا أي ترانزاكشن", async () => {
    const world = makeWorld({ 1: { role: "supervisor", ...A }, 2: { role: "supervisor", ...A } });
    dbState.pool = world.pool;
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await del("2")).status).toBe(401);
    authMocks.currentTeacher.mockResolvedValue(as(3, "assistant"));
    expect((await del("2")).status).toBe(403);
    authMocks.currentTeacher.mockResolvedValue(as(1));
    vi.mocked(authz.loadTeacherAccess).mockResolvedValueOnce({ scoped: false, isSupervisor: true, permissions: {}, features: {} });
    expect((await del("2")).status).toBe(404);
    expect(world.pool.connect).not.toHaveBeenCalled();
  });

  it("ينجح (FR-074/075، قرار 27): الدور يتزامن، الجلسات تُبطل، التجاوزات تُمسح فيبدأ بمجموعة التدريس الافتراضية", async () => {
    const world = makeWorld({ 1: { role: "supervisor", ...A }, 2: { role: "supervisor", ...A } });
    world.grants.push({ teacherId: "2" }, { teacherId: "9" });
    dbState.pool = world.pool;

    const res = await del("2");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(world.teachers.get(2)).toMatchObject({ role: "assistant", sessionVersion: 1 });
    expect(world.memberships.get("2")).toBe("assistant");
    expect(world.grants).toEqual([{ teacherId: "9" }]);
    expect(world.teachers.get(1)?.sessionVersion).toBe(0);

    const effective = effectivePermissions({ subject: "teacher", role: "assistant", rows: [], features: {} });
    for (const p of (PERMISSIONS as readonly PermissionDef[]).filter((x) => x.appliesTo.includes("teacher") && x.defaultForTeacher && !x.requiresFeature)) {
      expect(effective[p.key]).toBe(true);
    }
    expect(eventMocks.logTeamEvent).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "supervisor.demote", actorTeacherId: 1, subjectId: 2 }),
    );
    expect(auditMocks.logSecurityEvent).toHaveBeenCalledWith(expect.objectContaining({ event: "team.supervisor_demote" }));
  });

  it("SC-020: آخر مشرف ⇒ 409 LAST_SUPERVISOR ولا يتغيّر شيء", async () => {
    const world = makeWorld({ 1: { role: "supervisor", ...A }, 2: { role: "assistant", ...A } });
    dbState.pool = world.pool;
    const res = await del("1");
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: "LAST_SUPERVISOR" });
    expect(world.teachers.get(1)).toMatchObject({ role: "supervisor", sessionVersion: 0 });
    expect(eventMocks.logTeamEvent).not.toHaveBeenCalled();
  });

  it("تخفيضان متزامنان وفيهما مشرفان فقط ⇒ واحد ينجح ويبقى مشرف (الآخر يُرفض)", async () => {
    const world = makeWorld({ 1: { role: "supervisor", ...A }, 2: { role: "supervisor", ...A } });
    dbState.pool = world.pool;
    const [a, b] = await Promise.all([del("1"), del("2")]);
    expect([a.status, b.status].filter((s) => s === 200)).toHaveLength(1);
    expect([...world.teachers.values()].filter((t) => t.role === "supervisor")).toHaveLength(1);
  });

  it("ليس مشرفاً ⇒ 409 NOT_SUPERVISOR؛ غير موجود أو معرّف رديء ⇒ 404", async () => {
    const world = makeWorld({ 1: { role: "supervisor", ...A }, 2: { role: "assistant", ...A } });
    dbState.pool = world.pool;
    const r = await del("2");
    expect([r.status, ((await r.json()) as { code: string }).code]).toEqual([409, "NOT_SUPERVISOR"]);
    expect((await del("99")).status).toBe(404);
    expect((await del("abc")).status).toBe(404);
  });
});
