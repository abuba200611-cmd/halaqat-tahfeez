import { beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: vi.fn(async () => null) }));
vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
const rate = vi.hoisted(() => ({ checkRateLimit: vi.fn(), rateLimited: vi.fn(() => Response.json({ error: "x" }, { status: 429 })) }));
vi.mock("@/lib/rate-limit", () => rate);
const access = vi.hoisted(() => ({ loadHalaqahScope: vi.fn() }));
vi.mock("@/lib/halaqah-access-db", () => access);
const reg = vi.hoisted(() => ({ listRegistrationRequests: vi.fn(), decideRegistrationRequest: vi.fn() }));
vi.mock("@/lib/halaqah-registration-db", () => ({ REGISTRATION_FEATURE: "registration", ...reg }));
const events = vi.hoisted(() => ({ logTeamEvent: vi.fn() }));
vi.mock("@/lib/team/events-db", () => events);
const hooks = vi.hoisted(() => ({ emitHalaqahEvent: vi.fn() }));
vi.mock("@/lib/webhooks-db", () => hooks);
vi.mock("@/lib/error-response", () => ({
  errorResponse: async () => Response.json({ error: "حدث خطأ غير متوقع، حاول مرة أخرى" }, { status: 500 }),
}));

const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const { GET, PATCH } = await import("./route");

const teacher = { id: 3, halaqahId: 7, role: "assistant", teacherName: "معلّم أ" };
const patch = (body: unknown) =>
  PATCH(new Request("http://localhost/api/teacher/registration-requests", { method: "PATCH", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  authMocks.currentTeacher.mockResolvedValue(teacher);
  access.loadHalaqahScope.mockResolvedValue({ mosqueId: null, standaloneOrigin: false });
  rate.checkRateLimit.mockResolvedValue(true);
  reg.listRegistrationRequests.mockResolvedValue([{ id: 1, name: "طالب أ", phone: "0500000000", birthYear: 2014, level: null, createdAt: "2026-12-15T00:00:00.000Z" }]);
  reg.decideRegistrationRequest.mockResolvedValue({ ok: true, studentId: "s1", name: "طالب أ" });
  hooks.emitHalaqahEvent.mockResolvedValue(undefined);
});

describe("/api/teacher/registration-requests", () => {
  it("بلا جلسة ⇒ 401", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect((await patch({ id: 1, decision: "accept" })).status).toBe(401);
  });

  it("بلا «إدارة الطلاب» ⇒ 403 PERMISSION_DENIED بلا قراءة ولا قرار", async () => {
    mockAuthz({ deny: ["students.manage"] });
    const get = await GET();
    expect(get.status).toBe(403);
    expect(((await get.json()) as { code: string }).code).toBe("PERMISSION_DENIED");
    expect((await patch({ id: 1, decision: "accept" })).status).toBe(403);
    expect(reg.listRegistrationRequests).not.toHaveBeenCalled();
    expect(reg.decideRegistrationRequest).not.toHaveBeenCalled();
  });

  it("التسجيل العام مغلق (ميزة مطفأة) ⇒ القائمة والقبول والرفض تعمل (FR-106)", async () => {
    mockAuthz({ deny: ["registration"] });
    expect((await GET()).status).toBe(200);
    expect((await patch({ id: 1, decision: "accept" })).status).toBe(200);
    expect((await patch({ id: 1, decision: "reject" })).status).toBe(200);
    expect(reg.decideRegistrationRequest).toHaveBeenCalledTimes(2);
  });

  it("حلقة بجامع ⇒ 404", async () => {
    access.loadHalaqahScope.mockResolvedValue({ mosqueId: 2, standaloneOrigin: false });
    expect((await GET()).status).toBe(404);
    expect((await patch({ id: 1, decision: "accept" })).status).toBe(404);
  });

  it("GET: بانتظار الحلقة من الجلسة", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(reg.listRegistrationRequests).toHaveBeenCalledWith(7, "pending");
    expect(((await res.json()) as { requests: unknown[] }).requests).toHaveLength(1);
  });

  it("قبول: يرجع studentId ويسجّل حدث الفريق ويُصدر حدث الطالب", async () => {
    const res = await patch({ id: 1, decision: "accept" });
    expect(await res.json()).toEqual({ ok: true, studentId: "s1" });
    expect(reg.decideRegistrationRequest).toHaveBeenCalledWith({ halaqahId: 7, requestId: 1, decision: "accept", teacherId: 3 });
    expect(events.logTeamEvent).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "registration.accept", subjectKind: "student", subjectId: "s1", detail: { requestId: 1 } }),
    );
    expect(hooks.emitHalaqahEvent).toHaveBeenCalledWith(7, "student.created", expect.objectContaining({ id: "s1" }));
  });

  it("رفض: بلا studentId وبلا حدث طالب، والحدث لا يحمل اسماً أو جوالاً", async () => {
    reg.decideRegistrationRequest.mockResolvedValue({ ok: true, studentId: null, name: "طالب أ" });
    expect(await (await patch({ id: 1, decision: "reject" })).json()).toEqual({ ok: true });
    expect(hooks.emitHalaqahEvent).not.toHaveBeenCalled();
    expect(JSON.stringify(events.logTeamEvent.mock.calls[0][0])).not.toMatch(/طالب أ|0500/);
  });

  it("معالَج سابقاً ⇒ 409 ALREADY_DECIDED بلا حدث", async () => {
    reg.decideRegistrationRequest.mockResolvedValue({ ok: false, code: "already_decided" });
    const res = await patch({ id: 1, decision: "accept" });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe("ALREADY_DECIDED");
    expect(events.logTeamEvent).not.toHaveBeenCalled();
  });

  it("طلب غير موجود/من حلقة أخرى ⇒ 404", async () => {
    reg.decideRegistrationRequest.mockResolvedValue({ ok: false, code: "not_found" });
    expect((await patch({ id: 99, decision: "accept" })).status).toBe(404);
  });

  it("مدخلات سيئة ⇒ 400 بلا قرار", async () => {
    for (const body of [{}, { id: "1", decision: "accept" }, { id: 1.5, decision: "accept" }, { id: 0, decision: "accept" }, { id: 1, decision: "x" }]) {
      expect((await patch(body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(reg.decideRegistrationRequest).not.toHaveBeenCalled();
  });

  it("حدّ المعدّل ⇒ 429", async () => {
    rate.checkRateLimit.mockResolvedValue(false);
    expect((await patch({ id: 1, decision: "accept" })).status).toBe(429);
    expect(reg.decideRegistrationRequest).not.toHaveBeenCalled();
  });
});
