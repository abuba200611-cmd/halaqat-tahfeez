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
const access = vi.hoisted(() => ({ loadHalaqahScope: vi.fn(), resolveHalaqahFeature: vi.fn() }));
vi.mock("@/lib/halaqah-access-db", () => access);
const reg = vi.hoisted(() => ({
  getOrCreateRegistrationCode: vi.fn(),
  rotateRegistrationCode: vi.fn(),
  countPendingRegistrationRequests: vi.fn(),
}));
vi.mock("@/lib/halaqah-registration-db", () => ({ REGISTRATION_FEATURE: "registration", ...reg }));
vi.mock("@/lib/error-response", () => ({
  errorResponse: async () => Response.json({ error: "حدث خطأ غير متوقع، حاول مرة أخرى" }, { status: 500 }),
}));

const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const { GET, POST } = await import("./route");

const supervisor = { id: 3, halaqahId: 7, role: "supervisor", teacherName: "مشرف أ" };
const call = (method: "GET" | "POST", body?: unknown) =>
  (method === "GET" ? GET : POST)(
    new Request("https://athar.example/api/halaqah/registration-link", { method, body: body === undefined ? undefined : JSON.stringify(body) }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  authMocks.currentTeacher.mockResolvedValue(supervisor);
  access.loadHalaqahScope.mockResolvedValue({ mosqueId: null, standaloneOrigin: false });
  access.resolveHalaqahFeature.mockResolvedValue(true);
  rate.checkRateLimit.mockResolvedValue(true);
  reg.getOrCreateRegistrationCode.mockResolvedValue("CODE123456789ABC");
  reg.rotateRegistrationCode.mockResolvedValue("NEWCODE1234567890");
  reg.countPendingRegistrationRequests.mockResolvedValue(3);
});

describe("/api/halaqah/registration-link", () => {
  it("بلا جلسة ⇒ 401", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await call("GET")).status).toBe(401);
    expect((await call("POST", {})).status).toBe(401);
  });

  it("غير المشرف ⇒ 403 بلا لمس الرمز", async () => {
    authMocks.currentTeacher.mockResolvedValue({ ...supervisor, role: "assistant" });
    expect((await call("GET")).status).toBe(403);
    expect((await call("POST", { rotate: true })).status).toBe(403);
    expect(reg.getOrCreateRegistrationCode).not.toHaveBeenCalled();
    expect(reg.rotateRegistrationCode).not.toHaveBeenCalled();
  });

  it("حلقة بجامع ⇒ 404", async () => {
    access.loadHalaqahScope.mockResolvedValue({ mosqueId: 2, standaloneOrigin: false });
    expect((await call("GET")).status).toBe(404);
    expect((await call("POST", {})).status).toBe(404);
    expect(reg.getOrCreateRegistrationCode).not.toHaveBeenCalled();
  });

  it("GET: الرابط الكامل وحالة الفتح وعدد المنتظرين، والحلقة من الجلسة", async () => {
    const res = await call("GET");
    expect(await res.json()).toEqual({ link: "https://athar.example/r/CODE123456789ABC", open: true, pending: 3 });
    expect(reg.getOrCreateRegistrationCode).toHaveBeenCalledWith(7);
  });

  it("GET: مغلق ⇒ open=false (الرابط يبقى للمشرف)", async () => {
    access.resolveHalaqahFeature.mockResolvedValue(false);
    expect(((await (await call("GET")).json()) as { open: boolean }).open).toBe(false);
  });

  it("POST بلا rotate يعيد الرمز القائم، ومع rotate يجدّد (يبطل القديم)", async () => {
    await call("POST", {});
    expect(reg.rotateRegistrationCode).not.toHaveBeenCalled();
    const res = await call("POST", { rotate: true });
    expect(reg.rotateRegistrationCode).toHaveBeenCalledWith(7);
    expect(((await res.json()) as { link: string }).link).toBe("https://athar.example/r/NEWCODE1234567890");
  });

  it("حدّ المعدّل ⇒ 429", async () => {
    rate.checkRateLimit.mockResolvedValue(false);
    expect((await call("POST", { rotate: true })).status).toBe(429);
    expect(reg.rotateRegistrationCode).not.toHaveBeenCalled();
  });
});
