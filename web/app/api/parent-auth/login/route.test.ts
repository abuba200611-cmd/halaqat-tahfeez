import { beforeEach, describe, expect, it, vi } from "vitest";

const dbMocks = vi.hoisted(() => ({
  checkLoginRateLimit: vi.fn(async () => true),
  recordFailedLoginAttempt: vi.fn(),
}));
vi.mock("@/lib/db", () => dbMocks);

const authMocks = vi.hoisted(() => ({
  verifyPassword: vi.fn(),
  LOGIN_DUMMY_PASSWORD_HASH: "dummy-hash",
}));
vi.mock("@/lib/auth", () => authMocks);

const parentAuthMocks = vi.hoisted(() => ({ setParentSessionCookie: vi.fn() }));
vi.mock("@/lib/parent-auth", () => parentAuthMocks);

const parentDbMocks = vi.hoisted(() => ({
  findParentByIdentifier: vi.fn(),
  needsConsent: vi.fn(async () => false),
}));
vi.mock("@/lib/parent-db", () => parentDbMocks);

const consentMocks = vi.hoisted(() => ({ recordPrivacyConsent: vi.fn() }));
vi.mock("@/lib/privacy-consent", () => consentMocks);

vi.mock("@/lib/activity", () => ({ recordLogin: vi.fn() }));
const auditMocks = vi.hoisted(() => ({ logSecurityEvent: vi.fn() }));
vi.mock("@/lib/audit-log", () => auditMocks);

const rl = vi.hoisted(() => ({
  peekRateLimit: vi.fn(),
  rateLimited: vi.fn(() => Response.json({ error: "x" }, { status: 429 })),
  recordRateLimitHit: vi.fn(),
}));
vi.mock("@/lib/rate-limit", () => rl);

const { POST } = await import("./route");

const PARENT = { id: 9, name: "أب", email: "a@b.com", passwordHash: "h", sessionVersion: 0 };
const reqBody = (body: Record<string, unknown>) =>
  new Request("http://localhost/api/parent-auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const req = (email: string, password: string) => reqBody({ email, password });

describe("POST /api/parent-auth/login — حدّ البريد على الفشل فقط", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dbMocks.checkLoginRateLimit.mockResolvedValue(true);
    rl.peekRateLimit.mockResolvedValue(true);
    parentDbMocks.needsConsent.mockResolvedValue(false);
  });

  it("دخول ناجح: لا احتساب على الحدّ، والبريد يُطبَّع", async () => {
    parentDbMocks.findParentByIdentifier.mockResolvedValue(PARENT);
    authMocks.verifyPassword.mockReturnValue(true);
    const res = await POST(req("  A@B.com ", "pw"));
    expect(res.status).toBe(200);
    expect(parentDbMocks.findParentByIdentifier).toHaveBeenCalledWith({ kind: "email", value: "a@b.com" });
    expect(parentAuthMocks.setParentSessionCookie).toHaveBeenCalledWith(9);
    expect(rl.recordRateLimitHit).not.toHaveBeenCalled();
  });

  it("كلمة مرور خاطئة: 401 ويُحتسب على مفتاح البريد", async () => {
    parentDbMocks.findParentByIdentifier.mockResolvedValue(PARENT);
    authMocks.verifyPassword.mockReturnValue(false);
    const res = await POST(req("a@b.com", "bad"));
    expect(res.status).toBe(401);
    expect(rl.recordRateLimitHit).toHaveBeenCalledWith("parent-login:email:unknown:a@b.com", 900);
    expect(parentAuthMocks.setParentSessionCookie).not.toHaveBeenCalled();
  });

  it("بريد غير مسجّل: 404 + no_account (قرار المالك) ونفس الاحتساب", async () => {
    parentDbMocks.findParentByIdentifier.mockResolvedValue(null);
    const res = await POST(req("ghost@b.com", "x"));
    expect(res.status).toBe(404);
    expect(((await res.json()) as { code: string }).code).toBe("no_account");
    expect(rl.recordRateLimitHit).toHaveBeenCalledWith("parent-login:email:unknown:ghost@b.com", 900);
  });

  it("بعد ١٠ محاولات فاشلة: 429 بلا تحقّق ولا احتساب", async () => {
    rl.peekRateLimit.mockResolvedValue(false);
    const res = await POST(req("a@b.com", "pw"));
    expect(res.status).toBe(429);
    expect(rl.peekRateLimit).toHaveBeenCalledWith("parent-login:email:unknown:a@b.com", 10, 900);
    expect(parentDbMocks.findParentByIdentifier).not.toHaveBeenCalled();
    expect(rl.recordRateLimitHit).not.toHaveBeenCalled();
  });
});

describe("POST /api/parent-auth/login — identifier واسم الدخول (009)", () => {
  const USER_PARENT = { ...PARENT, email: "abu.talib@parent.invalid" };

  beforeEach(() => {
    vi.clearAllMocks();
    dbMocks.checkLoginRateLimit.mockResolvedValue(true);
    rl.peekRateLimit.mockResolvedValue(true);
    parentDbMocks.needsConsent.mockResolvedValue(false);
  });

  it("identifier بلا @ ⇒ بحث باسم الدخول موحَّداً، ولا يُرجَع البريد الوهمي", async () => {
    parentDbMocks.findParentByIdentifier.mockResolvedValue(USER_PARENT);
    authMocks.verifyPassword.mockReturnValue(true);
    const res = await POST(reqBody({ identifier: " Abu.Talib ", password: "pw" }));
    expect(res.status).toBe(200);
    expect(parentDbMocks.findParentByIdentifier).toHaveBeenCalledWith({ kind: "username", value: "abu.talib" });
    expect(((await res.json()) as { parent: { email: string } }).parent.email).toBe("");
    expect(parentAuthMocks.setParentSessionCookie).toHaveBeenCalledWith(9);
  });

  it("identifier فيه @ ⇒ بريد (الدخول بالبريد باقٍ)", async () => {
    parentDbMocks.findParentByIdentifier.mockResolvedValue(PARENT);
    authMocks.verifyPassword.mockReturnValue(true);
    const res = await POST(reqBody({ identifier: "A@B.com", password: "pw" }));
    expect(res.status).toBe(200);
    expect(parentDbMocks.findParentByIdentifier).toHaveBeenCalledWith({ kind: "email", value: "a@b.com" });
  });

  it("اسم دخول غير موجود وكلمة خاطئة ⇒ 401 بالرسالة نفسها (لا كشف للاسم)", async () => {
    authMocks.verifyPassword.mockReturnValue(false);
    parentDbMocks.findParentByIdentifier.mockResolvedValue(null);
    const ghost = await POST(reqBody({ identifier: "ghost.user", password: "x" }));
    parentDbMocks.findParentByIdentifier.mockResolvedValue(USER_PARENT);
    const wrong = await POST(reqBody({ identifier: "abu.talib", password: "x" }));
    expect(ghost.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(await ghost.json()).toEqual(await wrong.json());
    expect(rl.recordRateLimitHit).toHaveBeenCalledWith("parent-login:username:unknown:ghost.user", 900);
    expect(rl.recordRateLimitHit).toHaveBeenCalledWith("parent-login:username:unknown:abu.talib", 900);
  });

  it("حدّ المحاولات لاسم الدخول: 429 بلا بحث", async () => {
    rl.peekRateLimit.mockResolvedValue(false);
    const res = await POST(reqBody({ identifier: "abu.talib", password: "pw" }));
    expect(res.status).toBe(429);
    expect(rl.peekRateLimit).toHaveBeenCalledWith("parent-login:username:unknown:abu.talib", 10, 900);
    expect(parentDbMocks.findParentByIdentifier).not.toHaveBeenCalled();
  });

  it("لا تُسجَّل كلمة المرور في سجل الأمان", async () => {
    parentDbMocks.findParentByIdentifier.mockResolvedValue(null);
    await POST(reqBody({ identifier: "abu.talib", password: "Sup3r-secret-pw" }));
    expect(JSON.stringify(auditMocks.logSecurityEvent.mock.calls)).not.toContain("Sup3r-secret-pw");
  });

  describe("إقرار الخصوصية عند أول دخول (FR-089، D11)", () => {
    beforeEach(() => {
      parentDbMocks.findParentByIdentifier.mockResolvedValue(USER_PARENT);
      authMocks.verifyPassword.mockReturnValue(true);
      parentDbMocks.needsConsent.mockResolvedValue(true);
    });

    it("بلا إقرار ⇒ 409 consent_required وبلا كوكي ولا تسجيل إقرار", async () => {
      const res = await POST(reqBody({ identifier: "abu.talib", password: "pw" }));
      expect(res.status).toBe(409);
      expect(((await res.json()) as { code: string }).code).toBe("consent_required");
      expect(parentAuthMocks.setParentSessionCookie).not.toHaveBeenCalled();
      expect(consentMocks.recordPrivacyConsent).not.toHaveBeenCalled();
      expect(rl.recordRateLimitHit).not.toHaveBeenCalled();
    });

    it("privacyConsent غير true حرفياً ⇒ 409", async () => {
      const res = await POST(reqBody({ identifier: "abu.talib", password: "pw", privacyConsent: "true" }));
      expect(res.status).toBe(409);
      expect(parentAuthMocks.setParentSessionCookie).not.toHaveBeenCalled();
    });

    it("كلمة خاطئة ⇒ 401 لا 409 (لا يُكشف أن الحساب ينتظر إقراراً)", async () => {
      authMocks.verifyPassword.mockReturnValue(false);
      const res = await POST(reqBody({ identifier: "abu.talib", password: "bad" }));
      expect(res.status).toBe(401);
      expect(parentDbMocks.needsConsent).not.toHaveBeenCalled();
    });

    it("مع privacyConsent:true ⇒ يُسجَّل الإقرار ثم الكوكي", async () => {
      const res = await POST(reqBody({ identifier: "abu.talib", password: "pw", privacyConsent: true }));
      expect(res.status).toBe(200);
      expect(consentMocks.recordPrivacyConsent).toHaveBeenCalledWith("parent", 9, expect.any(String));
      expect(parentAuthMocks.setParentSessionCookie).toHaveBeenCalledWith(9);
    });

    it("لا حاجة للإقرار ⇒ لا يُسجَّل شيء (من سجّل بنفسه)", async () => {
      parentDbMocks.needsConsent.mockResolvedValue(false);
      const res = await POST(reqBody({ identifier: "abu.talib", password: "pw" }));
      expect(res.status).toBe(200);
      expect(consentMocks.recordPrivacyConsent).not.toHaveBeenCalled();
    });
  });

  describe("البريد الوهمي", () => {
    const PLACEHOLDER = "ghost@parent.invalid";

    it("لا no_account؛ نفس الرد مع أو بلا حساب", async () => {
      parentDbMocks.findParentByIdentifier.mockResolvedValue(null);
      const ghost = await POST(reqBody({ identifier: PLACEHOLDER, password: "x" }));
      parentDbMocks.findParentByIdentifier.mockResolvedValue(USER_PARENT);
      const existingWrong = await POST(reqBody({ identifier: "abu.talib@parent.invalid", password: "x" }));
      expect(ghost.status).toBe(401);
      expect(existingWrong.status).toBe(401);
      const ghostBody = (await ghost.json()) as { code?: string };
      expect(ghostBody).toEqual(await existingWrong.json());
      expect(ghostBody.code).not.toBe("no_account");
      expect(parentDbMocks.findParentByIdentifier).not.toHaveBeenCalled();
    });
  });
});
