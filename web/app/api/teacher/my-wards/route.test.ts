import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  009 T122 — /api/teacher/my-wards (FR-035/039/041/042): الورد الشخصي لصاحبه فقط، الحلقة والمعلّم من الجلسة،
  بلا صلاحية ممنوحة، حلقة الجامع الأصلية 403، لا أثر خارجي. أسماء وهمية فقط.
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
const dbMocks = vi.hoisted(() => ({
  createPersonalWard: vi.fn(),
  listOwnPersonalWards: vi.fn(),
  updateOwnPersonalWard: vi.fn(),
}));
vi.mock("@/lib/personal-ward-db", () => dbMocks);
vi.mock("@/lib/riyadh-date", () => ({ riyadhTodayISO: () => "2026-12-15" }));
// أي مسار آخر قد يلمس أوراد الطلاب أو الأحداث الخارجية يفشل الاختبار فوراً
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
const { GET, POST, PUT } = await import("./route");

const me = { id: 3, halaqahId: 7, role: "assistant", teacherName: "معلّم أ" };
const json = (method: string, body: unknown) =>
  new Request("http://localhost/api/teacher/my-wards", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const GOOD = { hifz: { from: { surah: 112, ayah: 1 }, to: { surah: 112, ayah: 4 } }, note: "ملاحظة" };

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz({ allow: [] }); // لا صلاحية ممنوحة أبداً: الورد الشخصي لا يحتاجها (FR-042)
  authMocks.currentTeacher.mockResolvedValue(me);
  vi.mocked(authz.loadTeacherAccess).mockResolvedValue({ scoped: true, isSupervisor: false, permissions: {}, features: {} });
  rateMocks.checkRateLimit.mockResolvedValue(true);
  impersonation.guardImpersonation.mockResolvedValue(null);
  dbMocks.listOwnPersonalWards.mockResolvedValue([]);
  dbMocks.createPersonalWard.mockResolvedValue(11);
  dbMocks.updateOwnPersonalWard.mockResolvedValue("updated");
});

describe("الوصول", () => {
  it("401 بلا جلسة (كل الطرق)", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect((await POST(json("POST", GOOD))).status).toBe(401);
    expect((await PUT(json("PUT", { id: 1, ...GOOD }))).status).toBe(401);
  });

  it("حلقة الجامع الأصلية ⇒ 403 ولا لمس للقاعدة", async () => {
    vi.mocked(authz.loadTeacherAccess).mockResolvedValue({ scoped: false, isSupervisor: false, permissions: {}, features: {} });
    expect((await GET()).status).toBe(403);
    expect((await POST(json("POST", GOOD))).status).toBe(403);
    expect((await PUT(json("PUT", { id: 1, ...GOOD }))).status).toBe(403);
    expect(dbMocks.listOwnPersonalWards).not.toHaveBeenCalled();
    expect(dbMocks.createPersonalWard).not.toHaveBeenCalled();
    expect(dbMocks.updateOwnPersonalWard).not.toHaveBeenCalled();
  });

  it("المشرف ⇒ 403 TEACHERS_ONLY لكل الطرق ولا لمس للقاعدة (المشرف ماله ورد)", async () => {
    authMocks.currentTeacher.mockResolvedValue({ ...me, role: "supervisor" });
    vi.mocked(authz.loadTeacherAccess).mockResolvedValue({ scoped: true, isSupervisor: true, permissions: {}, features: {} });
    for (const res of [await GET(), await POST(json("POST", GOOD)), await PUT(json("PUT", { id: 1, ...GOOD }))]) {
      expect(res.status).toBe(403);
      expect(((await res.json()) as { code: string }).code).toBe("TEACHERS_ONLY");
    }
    expect(dbMocks.listOwnPersonalWards).not.toHaveBeenCalled();
    expect(dbMocks.createPersonalWard).not.toHaveBeenCalled();
    expect(dbMocks.updateOwnPersonalWard).not.toHaveBeenCalled();
  });

  it("معلّم بلا أي صلاحية ممنوحة يسجّل وردَه (FR-042)", async () => {
    expect((await POST(json("POST", GOOD))).status).toBe(200);
  });
});

describe("GET", () => {
  it("يقرأ بحلقة ومعلّم الجلسة فقط", async () => {
    const wards = [{ id: 1, date: "2026-12-15", hifz: "الإخلاص", review: null, note: "", status: "new", reviewNote: null, createdAt: "x" }];
    dbMocks.listOwnPersonalWards.mockResolvedValue(wards);
    const res = await GET();
    expect(await res.json()).toEqual({ wards });
    expect(dbMocks.listOwnPersonalWards).toHaveBeenCalledWith(7, 3);
  });
});

describe("POST", () => {
  it("يحفظ بحلقة ومعلّم الجلسة، ويتجاهل أي studentId/halaqahId/teacherId في الجسم", async () => {
    const res = await POST(json("POST", { ...GOOD, studentId: "s1", halaqahId: 99, teacherId: 99 }));
    expect(await res.json()).toEqual({ ok: true, id: 11 });
    const [halaqahId, teacherId, input] = dbMocks.createPersonalWard.mock.calls[0];
    expect([halaqahId, teacherId]).toEqual([7, 3]);
    expect(input.date).toBe("2026-12-15");
    expect(JSON.stringify(input)).not.toContain("s1");
  });

  it("لا webhook ولا إشعار ولا حدث خارجي", async () => {
    await POST(json("POST", GOOD));
    expect(wardNotify.emitApprovedWardEvents).not.toHaveBeenCalled();
    expect(wardNotify.notifyWardDecision).not.toHaveBeenCalled();
  });

  it("400 برسالة عربية: جسم فارغ، سورة خاطئة، تاريخ مستقبلي", async () => {
    for (const body of [{}, { wholeSurah: 200 }, { ...GOOD, date: "2026-12-30" }]) {
      const res = await POST(json("POST", body));
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toMatch(/[؀-ۿ]/);
    }
    expect(dbMocks.createPersonalWard).not.toHaveBeenCalled();
  });

  it("429 بمفتاح my-ward:<teacherId> 120/ساعة", async () => {
    rateMocks.checkRateLimit.mockResolvedValue(false);
    expect((await POST(json("POST", GOOD))).status).toBe(429);
    expect(rateMocks.checkRateLimit).toHaveBeenCalledWith("my-ward:3", 120, 3600);
    expect(dbMocks.createPersonalWard).not.toHaveBeenCalled();
  });

  it("«عرض كـ» يمنع الكتابة", async () => {
    impersonation.guardImpersonation.mockResolvedValue(Response.json({ error: "x" }, { status: 403 }));
    expect((await POST(json("POST", GOOD))).status).toBe(403);
    expect(dbMocks.createPersonalWard).not.toHaveBeenCalled();
  });

  it("غياب المخطط ⇒ رسالة عربية واضحة (400)", async () => {
    const { UserError } = await import("@/lib/user-error");
    dbMocks.createPersonalWard.mockRejectedValue(new UserError("يلزم تحديث قاعدة البيانات"));
    const res = await POST(json("POST", GOOD));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "يلزم تحديث قاعدة البيانات" });
  });
});

describe("PUT", () => {
  it("يعدّل ورده بحلقته ومعلّمه من الجلسة", async () => {
    const res = await PUT(json("PUT", { id: 5, ...GOOD }));
    expect(await res.json()).toEqual({ ok: true, id: 5 });
    expect(dbMocks.updateOwnPersonalWard.mock.calls[0].slice(0, 3)).toEqual([7, 3, 5]);
  });

  it("معتمد ⇒ 409، غير موجود/لغيره ⇒ 404، معرّف سيئ ⇒ 400", async () => {
    dbMocks.updateOwnPersonalWard.mockResolvedValue("locked");
    expect((await PUT(json("PUT", { id: 5, ...GOOD }))).status).toBe(409);
    dbMocks.updateOwnPersonalWard.mockResolvedValue("not_found");
    expect((await PUT(json("PUT", { id: 6, ...GOOD }))).status).toBe(404);
    expect((await PUT(json("PUT", { id: "x", ...GOOD }))).status).toBe(400);
  });
});
