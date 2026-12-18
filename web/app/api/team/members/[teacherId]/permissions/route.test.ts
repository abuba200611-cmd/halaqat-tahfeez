import { beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
const impMocks = vi.hoisted(() => ({ guardImpersonation: vi.fn(async (): Promise<Response | null> => null) }));
vi.mock("@/lib/dev-impersonation", () => impMocks);
const rateMocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(async () => true),
  rateLimited: vi.fn(() => Response.json({ error: "limit" }, { status: 429 })),
}));
vi.mock("@/lib/rate-limit", () => rateMocks);
const grantMocks = vi.hoisted(() => ({ setGrant: vi.fn() }));
vi.mock("@/lib/team/grants-db", () => grantMocks);
const eventMocks = vi.hoisted(() => ({ logTeamEvent: vi.fn(async () => undefined) }));
vi.mock("@/lib/team/events-db", () => eventMocks);
const auditMocks = vi.hoisted(() => ({ logSecurityEvent: vi.fn(async () => undefined) }));
vi.mock("@/lib/audit-log", () => auditMocks);

const authz = await import("@/lib/team/authz");
const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const { PATCH } = await import("./route");

const me = { id: 1, halaqahId: 7, role: "supervisor", teacherName: "مشرف أ" };
const call = (teacherId: string, body: unknown) =>
  PATCH(
    new Request("http://localhost/api/team/members/2/permissions", { method: "PATCH", body: JSON.stringify(body) }),
    { params: Promise.resolve({ teacherId }) },
  );

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  authMocks.currentTeacher.mockResolvedValue(me);
  grantMocks.setGrant.mockResolvedValue({ ok: true });
});

describe("PATCH /api/team/members/[teacherId]/permissions", () => {
  it("بلا جلسة 401، ومعلّم 403 بلا كتابة", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await call("2", { key: "wards.record", granted: false })).status).toBe(401);
    authMocks.currentTeacher.mockResolvedValue({ ...me, role: "assistant" });
    expect((await call("2", { key: "wards.record", granted: false })).status).toBe(403);
    expect(grantMocks.setGrant).not.toHaveBeenCalled();
  });

  it("حلقة جامع أصلية → 404", async () => {
    vi.mocked(authz.loadTeacherAccess).mockResolvedValueOnce({ scoped: false, isSupervisor: true, permissions: {}, features: {} });
    expect((await call("2", { key: "wards.record", granted: false })).status).toBe(404);
    expect(grantMocks.setGrant).not.toHaveBeenCalled();
  });

  it("«عرض كـ» محظور وحدّ المعدّل 429 قبل أي كتابة", async () => {
    impMocks.guardImpersonation.mockResolvedValueOnce(Response.json({ error: "x" }, { status: 403 }));
    expect((await call("2", { key: "wards.record", granted: false })).status).toBe(403);
    rateMocks.checkRateLimit.mockResolvedValueOnce(false);
    expect((await call("2", { key: "wards.record", granted: false })).status).toBe(429);
    expect(rateMocks.checkRateLimit).toHaveBeenCalledWith("team:1", 120, 3600);
    expect(grantMocks.setGrant).not.toHaveBeenCalled();
  });

  it("جسم غير صالح → 400", async () => {
    expect((await call("2", { key: "wards.record", granted: "yes" })).status).toBe(400);
    expect((await call("2", { granted: true })).status).toBe(400);
    expect(grantMocks.setGrant).not.toHaveBeenCalled();
  });

  it("معرّف غير رقمي → 404 موحّد", async () => {
    expect((await call("abc", { key: "wards.record", granted: true })).status).toBe(404);
    expect(grantMocks.setGrant).not.toHaveBeenCalled();
  });

  it("منح: يستدعي setGrant بالحلقة من الجلسة ويسجّل حدث الفريق والأمان بلا بيانات شخصية", async () => {
    const res = await call("2", { key: "attendance.record", granted: true });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, granted: true });
    expect(grantMocks.setGrant).toHaveBeenCalledWith(7, 1, "teacher", "2", "attendance.record", true);
    expect(eventMocks.logTeamEvent).toHaveBeenCalledWith({
      halaqahId: 7,
      actorTeacherId: 1,
      kind: "permission.grant",
      subjectKind: "teacher",
      subjectId: 2,
      detail: { permission: "attendance.record" },
    });
    expect(auditMocks.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ event: "team.permission_change", actorKind: "teacher", actorId: 1 }),
    );
  });

  it("سحب: حدث permission.revoke", async () => {
    await call("2", { key: "wards.review", granted: false });
    expect(eventMocks.logTeamEvent).toHaveBeenCalledWith(expect.objectContaining({ kind: "permission.revoke" }));
  });

  it("رفض setGrant (مفتاح غير قابل للتفويض 400 / ليس معلّماً 404) يمرّ كما هو بلا أحداث", async () => {
    grantMocks.setGrant.mockResolvedValueOnce({ ok: false, status: 400, code: "INVALID_PERMISSION", error: "صلاحية غير معروفة" });
    const bad = await call("2", { key: "team.manage", granted: true });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ code: "INVALID_PERMISSION" });
    grantMocks.setGrant.mockResolvedValueOnce({ ok: false, status: 404, code: "NOT_FOUND", error: "المعلّم غير موجود" });
    expect((await call("1", { key: "wards.record", granted: false })).status).toBe(404);
    expect(eventMocks.logTeamEvent).not.toHaveBeenCalled();
    expect(auditMocks.logSecurityEvent).not.toHaveBeenCalled();
  });
});
