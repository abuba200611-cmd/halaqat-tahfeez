import { beforeEach, describe, expect, it, vi } from "vitest";

/* 009 US9 — POST /api/students/parent-account (FR-086–095، SC-023–024). كل القيم وهمية. */

const mocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  guardImpersonation: vi.fn(),
  checkRateLimit: vi.fn(),
  createParentWithUsername: vi.fn(),
  linkExistingParent: vi.fn(),
  logSecurityEvent: vi.fn(),
}));

vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
vi.mock("@/lib/auth", () => ({
  currentTeacher: mocks.currentTeacher,
  hashPassword: (p: string) => `hash:${p.length}`,
  unauthorized: () => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 }),
}));
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: mocks.guardImpersonation }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: mocks.checkRateLimit,
  rateLimited: () => Response.json({ error: "محاولات كثيرة" }, { status: 429 }),
}));
vi.mock("@/lib/parent-db", () => ({
  createParentWithUsername: mocks.createParentWithUsername,
  linkExistingParent: mocks.linkExistingParent,
  isValidParentEmail: (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e),
  normalizeParentEmail: (e: string) => e.trim().toLowerCase(),
}));
vi.mock("@/lib/audit-log", () => ({ logSecurityEvent: mocks.logSecurityEvent }));
vi.mock("@/lib/dev-error-log", () => ({ logServerError: async () => {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

const { POST } = await import("./route");
const { mockAuthz } = await import("@/lib/team/authz.test-utils");

const PASSWORD = "Sup3r-secret-pw";
function req(over: Record<string, unknown> = {}): Request {
  return new Request("http://localhost/api/students/parent-account", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ studentId: "s1", name: "أبو طالب أ", username: "Abu.Talib", password: PASSWORD, ...over }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  mocks.currentTeacher.mockResolvedValue({ id: 3, halaqahId: 7, role: "supervisor" });
  mocks.guardImpersonation.mockResolvedValue(null);
  mocks.checkRateLimit.mockResolvedValue(true);
  mocks.createParentWithUsername.mockResolvedValue({ ok: true, parentId: 41 });
  mocks.linkExistingParent.mockResolvedValue({ ok: true, parentId: 41 });
});

describe("الحراسة", () => {
  it("بلا جلسة ⇒ 401", async () => {
    mocks.currentTeacher.mockResolvedValue(null);
    expect((await POST(req())).status).toBe(401);
  });

  it("معلّم غير مشرف (حتى بكل الصلاحيات) ⇒ 403 بلا إنشاء", async () => {
    mocks.currentTeacher.mockResolvedValue({ id: 4, halaqahId: 7, role: "assistant" });
    const res = await POST(req());
    expect(res.status).toBe(403);
    expect(mocks.createParentWithUsername).not.toHaveBeenCalled();
  });

  it("«عرض كـ» ⇒ مرفوض بلا إنشاء", async () => {
    mocks.guardImpersonation.mockResolvedValue(Response.json({ error: "ممنوع" }, { status: 403 }));
    expect((await POST(req())).status).toBe(403);
    expect(mocks.createParentWithUsername).not.toHaveBeenCalled();
  });

  it("حدّ المعدّل accounts:<teacherId> ‏60/ساعة ⇒ 429", async () => {
    mocks.checkRateLimit.mockResolvedValue(false);
    expect((await POST(req())).status).toBe(429);
    expect(mocks.checkRateLimit).toHaveBeenCalledWith("accounts:3", 60, 3600);
    expect(mocks.createParentWithUsername).not.toHaveBeenCalled();
  });
});

describe("إنشاء حساب ولي بلا بريد (SC-023)", () => {
  it("200 {ok, parentId}، والحلقة من الجلسة، واسم الدخول موحَّد، والكلمة تُجزَّأ", async () => {
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, parentId: 41 });
    expect(mocks.createParentWithUsername).toHaveBeenCalledWith({
      halaqahId: 7,
      teacherId: 3,
      studentId: "s1",
      name: "أبو طالب أ",
      username: "abu.talib",
      email: null,
      passwordHash: `hash:${PASSWORD.length}`,
    });
  });

  it("حلقة تُمرَّر من الجلسة لا من الجسم", async () => {
    await POST(req({ halaqahId: 999, teacherId: 999 }));
    expect(mocks.createParentWithUsername.mock.calls[0][0]).toMatchObject({ halaqahId: 7, teacherId: 3 });
  });

  it("الرد لا يحوي كلمة المرور ولا اسم الدخول", async () => {
    const text = await (await POST(req())).text();
    expect(text).not.toContain(PASSWORD);
    expect(text.toLowerCase()).not.toContain("abu.talib");
  });

  it("ببريد حقيقي موحَّد", async () => {
    await POST(req({ email: " Abu@Example.com " }));
    expect(mocks.createParentWithUsername.mock.calls[0][0].email).toBe("abu@example.com");
  });
});

describe("التحقق", () => {
  it.each([
    ["اسم فارغ", { name: "  " }],
    ["اسم دخول عربي", { username: "أبو" }],
    ["اسم دخول قصير", { username: "ab" }],
    ["اسم دخول فيه @", { username: "abu@x" }],
    ["كلمة < 8", { password: "1234567" }],
    ["بريد غير صحيح", { email: "not-an-email" }],
    ["طالب مفقود", { studentId: " " }],
  ])("%s ⇒ 400 بلا إنشاء", async (_label, over) => {
    const res = await POST(req(over));
    expect(res.status).toBe(400);
    expect(mocks.createParentWithUsername).not.toHaveBeenCalled();
  });
});

describe("التكرار والأخطاء", () => {
  it("اسم دخول مكرّر ⇒ 409 USERNAME_TAKEN", async () => {
    mocks.createParentWithUsername.mockResolvedValue({ ok: false, code: "USERNAME_TAKEN" });
    const res = await POST(req());
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe("USERNAME_TAKEN");
  });

  it("بريد موجود ⇒ 409 EMAIL_EXISTS بلا أي بيان عن الحساب (FR-090، SC-024)", async () => {
    mocks.createParentWithUsername.mockResolvedValue({ ok: false, code: "EMAIL_EXISTS" });
    const res = await POST(req({ email: "abu@example.com" }));
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("EMAIL_EXISTS");
    expect(Object.keys(body).sort()).toEqual(["code", "error"]);
    expect(JSON.stringify(body)).not.toContain("abu@example.com");
  });

  it("طالب خارج الحلقة ⇒ 404", async () => {
    mocks.createParentWithUsername.mockResolvedValue({ ok: false, code: "STUDENT_NOT_FOUND" });
    expect((await POST(req())).status).toBe(404);
  });

  it("خطأ المخطط (UserError) ⇒ 400 برسالة واضحة", async () => {
    const { UserError } = await import("@/lib/user-error");
    mocks.createParentWithUsername.mockRejectedValue(new UserError("يلزم تحديث قاعدة البيانات"));
    const res = await POST(req());
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("يلزم تحديث قاعدة البيانات");
  });
});

describe("سجل الأمان (SC-026)", () => {
  it("account.parent_create بمعرّفات فقط: بلا كلمة ولا اسم دخول ولا بريد", async () => {
    await POST(req({ email: "abu@example.com" }));
    expect(mocks.logSecurityEvent).toHaveBeenCalledTimes(1);
    const entry = mocks.logSecurityEvent.mock.calls[0][0];
    expect(entry).toMatchObject({
      event: "account.parent_create",
      actorKind: "teacher",
      actorId: 3,
      details: { halaqahId: 7, studentId: "s1", targetId: 41 },
    });
    const dump = JSON.stringify(entry.details).toLowerCase();
    for (const secret of [PASSWORD.toLowerCase(), "abu.talib", "abu@example.com"]) expect(dump).not.toContain(secret);
  });

  it("لا حدث عند الفشل", async () => {
    mocks.createParentWithUsername.mockResolvedValue({ ok: false, code: "USERNAME_TAKEN" });
    await POST(req());
    expect(mocks.logSecurityEvent).not.toHaveBeenCalled();
  });
});

describe("ربط ولي قائم بابن آخر (link.parentId) — ولي بعدة أبناء (FR-087)", () => {
  const linkReq = (parentId: unknown) => req({ name: undefined, username: undefined, password: undefined, link: { parentId } });

  it("200 {ok, linked} + حدث account.parent_link", async () => {
    const res = await POST(linkReq(41));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, linked: true });
    expect(mocks.linkExistingParent).toHaveBeenCalledWith({ halaqahId: 7, studentId: "s1", parentId: 41 });
    expect(mocks.logSecurityEvent.mock.calls[0][0]).toMatchObject({
      event: "account.parent_link",
      details: { halaqahId: 7, studentId: "s1", targetId: 41 },
    });
    expect(mocks.createParentWithUsername).not.toHaveBeenCalled();
  });

  it("معرّف غير صالح ⇒ 400", async () => {
    expect((await POST(linkReq("x"))).status).toBe(400);
  });

  it("ولي لا يخص حلقتك ⇒ 404", async () => {
    mocks.linkExistingParent.mockResolvedValue({ ok: false, code: "parent_not_found" });
    expect((await POST(linkReq(500))).status).toBe(404);
  });
});
