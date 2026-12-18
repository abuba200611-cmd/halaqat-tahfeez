import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  009 T123 — /api/team/personal-wards (FR-037/038/053): المشرف وحده يتابع ويعتمد، حلقة الجلسة فقط،
  المعلّم لا يعتمد (403)، والمشرف لا يعتمد وردَه، ولا أثر خارجي. أسماء وهمية فقط.
*/

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
const impersonation = vi.hoisted(() => ({ guardImpersonation: vi.fn(async (): Promise<Response | null> => null) }));
vi.mock("@/lib/dev-impersonation", () => impersonation);
const rateMocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(async () => true),
  rateLimited: vi.fn(() => Response.json({ error: "محاولات كثيرة" }, { status: 429 })),
}));
vi.mock("@/lib/rate-limit", () => rateMocks);
const dbMocks = vi.hoisted(() => ({ listFollowPersonalWards: vi.fn(), reviewPersonalWard: vi.fn() }));
vi.mock("@/lib/personal-ward-db", () => dbMocks);
vi.mock("@/lib/ward-notify", () => ({
  emitApprovedWardEvents: vi.fn(() => {
    throw new Error("لا webhook للورد الشخصي");
  }),
  notifyWardDecision: vi.fn(() => {
    throw new Error("لا إشعار للورد الشخصي");
  }),
}));

const authz = await import("@/lib/team/authz");
const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const wardNotify = await import("@/lib/ward-notify");
const { GET, PATCH } = await import("./route");

const me = { id: 1, halaqahId: 7, role: "supervisor", teacherName: "مشرف أ" };
const get = (query = "") => GET(new Request(`http://localhost/api/team/personal-wards${query}`));
const patch = (body: unknown) =>
  PATCH(new Request("http://localhost/api/team/personal-wards", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  authMocks.currentTeacher.mockResolvedValue(me);
  vi.mocked(authz.loadTeacherAccess).mockResolvedValue({ scoped: true, isSupervisor: true, permissions: {}, features: {} });
  rateMocks.checkRateLimit.mockResolvedValue(true);
  impersonation.guardImpersonation.mockResolvedValue(null);
  dbMocks.listFollowPersonalWards.mockResolvedValue([]);
  dbMocks.reviewPersonalWard.mockResolvedValue({ kind: "ok" });
});

describe("الوصول (FR-053)", () => {
  it("401 بلا جلسة، 403 SUPERVISOR_ONLY لمعلّم (قراءة وكتابة)، 404 لحلقة جامع أصلية", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
    expect((await patch({ id: 1, status: "approved" })).status).toBe(401);

    authMocks.currentTeacher.mockResolvedValue({ ...me, role: "assistant" });
    const read = await get();
    expect(read.status).toBe(403);
    expect(((await read.json()) as { code: string }).code).toBe("SUPERVISOR_ONLY");
    expect((await patch({ id: 1, status: "approved" })).status).toBe(403);
    expect(dbMocks.listFollowPersonalWards).not.toHaveBeenCalled();
    expect(dbMocks.reviewPersonalWard).not.toHaveBeenCalled();

    authMocks.currentTeacher.mockResolvedValue(me);
    vi.mocked(authz.loadTeacherAccess).mockResolvedValue({ scoped: false, isSupervisor: true, permissions: {}, features: {} });
    expect((await get()).status).toBe(404);
    expect((await patch({ id: 1, status: "approved" })).status).toBe(404);
  });

  it("الإجراء المفحوص هو wards.personal_review", async () => {
    await get();
    expect(authz.requireSupervisorAction).toHaveBeenCalledWith(me, "wards.personal_review", expect.any(String));
  });
});

describe("GET", () => {
  it("يعيد أوراد حلقة الجلسة فقط، والحالة اختيارية", async () => {
    const wards = [{ id: 1, teacherId: 3, teacherName: "معلّم أ", date: "2026-12-15", hifz: null, review: null, note: "", status: "new", reviewNote: null, createdAt: "x" }];
    dbMocks.listFollowPersonalWards.mockResolvedValue(wards);
    expect(await (await get("?status=new")).json()).toEqual({ wards });
    expect(dbMocks.listFollowPersonalWards).toHaveBeenLastCalledWith(7, "new");
    await get();
    expect(dbMocks.listFollowPersonalWards).toHaveBeenLastCalledWith(7, undefined);
  });

  it("حالة غير معروفة ⇒ 400", async () => {
    expect((await get("?status=seen")).status).toBe(400);
    expect(dbMocks.listFollowPersonalWards).not.toHaveBeenCalled();
  });
});

describe("PATCH", () => {
  it("اعتماد ⇒ 200 بحلقة ومشرف الجلسة، بلا إشعار ولا webhook", async () => {
    const res = await patch({ id: 5, status: "approved", halaqahId: 99 });
    expect(res.status).toBe(200);
    expect(dbMocks.reviewPersonalWard).toHaveBeenCalledWith(7, 1, 5, { status: "approved", note: null });
    expect(wardNotify.emitApprovedWardEvents).not.toHaveBeenCalled();
    expect(wardNotify.notifyWardDecision).not.toHaveBeenCalled();
  });

  it("إعادة بلا ملاحظة ⇒ 400، ومعها ⇒ 200", async () => {
    expect((await patch({ id: 5, status: "needs_revision" })).status).toBe(400);
    expect(dbMocks.reviewPersonalWard).not.toHaveBeenCalled();
    expect((await patch({ id: 5, status: "needs_revision", note: "أعد الآيات" })).status).toBe(200);
    expect(dbMocks.reviewPersonalWard).toHaveBeenCalledWith(7, 1, 5, { status: "needs_revision", note: "أعد الآيات" });
  });

  it("404 لورد حلقة أخرى، 409 لمعتمد سابقاً، 403 لوردي أنا", async () => {
    dbMocks.reviewPersonalWard.mockResolvedValue({ kind: "not_found" });
    expect((await patch({ id: 5, status: "approved" })).status).toBe(404);
    dbMocks.reviewPersonalWard.mockResolvedValue({ kind: "conflict", current: "approved" });
    const conflict = await patch({ id: 5, status: "approved" });
    expect(conflict.status).toBe(409);
    expect(((await conflict.json()) as { error: string }).error).toBe("الورد معتمد سابقاً");
    dbMocks.reviewPersonalWard.mockResolvedValue({ kind: "self" });
    const self = await patch({ id: 5, status: "approved" });
    expect(self.status).toBe(403);
    expect(((await self.json()) as { code: string }).code).toBe("SELF_REVIEW");
  });

  it("معرّف سيئ ⇒ 400، حدّ معدّل ⇒ 429، «عرض كـ» ⇒ منع", async () => {
    expect((await patch({ id: "x", status: "approved" })).status).toBe(400);
    rateMocks.checkRateLimit.mockResolvedValue(false);
    expect((await patch({ id: 5, status: "approved" })).status).toBe(429);
    rateMocks.checkRateLimit.mockResolvedValue(true);
    impersonation.guardImpersonation.mockResolvedValue(Response.json({ error: "x" }, { status: 403 }));
    expect((await patch({ id: 5, status: "approved" })).status).toBe(403);
    expect(dbMocks.reviewPersonalWard).not.toHaveBeenCalled();
  });
});
