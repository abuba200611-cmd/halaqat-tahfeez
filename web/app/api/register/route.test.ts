import { beforeEach, describe, expect, it, vi } from "vitest";

/* منع تكرار التسجيل العام: نفس الهاتف المطبَّع بحالة معلّق/بالانتظار خلال 24 ساعة. */

const dbMocks = vi.hoisted(() => ({
  addMosqueRegistration: vi.fn(),
  findRecentDuplicateRegistration: vi.fn(),
  getMosque: vi.fn(),
  isFeatureEnabled: vi.fn(),
}));
vi.mock("@/lib/mosque/db", () => dbMocks);
const enrollMocks = vi.hoisted(() => ({ autoAssignRegistration: vi.fn() }));
vi.mock("@/lib/mosque/enrollment-db", () => enrollMocks);
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => true, rateLimited: () => new Response(null, { status: 429 }) }));
vi.mock("@/lib/client-ip", () => ({ clientIp: () => "1.1.1.1" }));
vi.mock("@/lib/dev-error-log", () => ({ logServerError: async () => {} }));

const { POST } = await import("./route");

function req(body: unknown): Request {
  return new Request("http://localhost/api/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  dbMocks.getMosque.mockResolvedValue({ id: 5 });
  dbMocks.isFeatureEnabled.mockResolvedValue(true);
  dbMocks.addMosqueRegistration.mockResolvedValue(9);
  enrollMocks.autoAssignRegistration.mockResolvedValue(null);
});

describe("POST /api/register (تكرار)", () => {
  it("تكرار معلّق خلال 24 ساعة: يعيد السجل القائم دون إنشاء جديد", async () => {
    dbMocks.findRecentDuplicateRegistration.mockResolvedValue({ id: 3, status: "pending" });
    const res = await POST(req({ mosqueId: 5, name: "أحمد", phone: "٠٥٠١٢٣٤٥٦٧" }), );
    expect(await res.json()).toEqual({ ok: true, waitlisted: false, duplicate: true });
    expect(dbMocks.findRecentDuplicateRegistration).toHaveBeenCalledWith(5, "٠٥٠١٢٣٤٥٦٧", "أحمد");
    expect(dbMocks.addMosqueRegistration).not.toHaveBeenCalled();
    expect(enrollMocks.autoAssignRegistration).not.toHaveBeenCalled();
  });

  it("تكرار بالانتظار يُرجع waitlisted", async () => {
    dbMocks.findRecentDuplicateRegistration.mockResolvedValue({ id: 3, status: "waitlisted" });
    const res = await POST(req({ mosqueId: 5, name: "أحمد", phone: "0501234567" }));
    expect(await res.json()).toMatchObject({ waitlisted: true, duplicate: true });
  });

  it("بلا تكرار: يسجّل كالمعتاد", async () => {
    dbMocks.findRecentDuplicateRegistration.mockResolvedValue(null);
    const res = await POST(req({ mosqueId: 5, name: "أحمد", phone: "0501234567" }));
    expect(await res.json()).toEqual({ ok: true, waitlisted: false });
    expect(dbMocks.addMosqueRegistration).toHaveBeenCalledOnce();
  });
});
