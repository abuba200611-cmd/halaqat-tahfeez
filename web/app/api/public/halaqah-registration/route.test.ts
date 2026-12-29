import { beforeEach, describe, expect, it, vi } from "vitest";

const rate = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  rateLimited: vi.fn(() => Response.json({ error: "محاولات كثيرة" }, { status: 429 })),
}));
vi.mock("@/lib/rate-limit", () => rate);
const access = vi.hoisted(() => ({ resolveHalaqahFeature: vi.fn() }));
vi.mock("@/lib/halaqah-access-db", () => access);
const reg = vi.hoisted(() => ({ findRegistrationHalaqah: vi.fn(), createRegistrationRequest: vi.fn() }));
vi.mock("@/lib/halaqah-registration-db", () => ({
  REGISTRATION_FEATURE: "registration",
  isRegistrationCode: (v: unknown) => typeof v === "string" && /^[A-Za-z0-9_-]{12,40}$/.test(v),
  findRegistrationHalaqah: reg.findRegistrationHalaqah,
  createRegistrationRequest: reg.createRegistrationRequest,
}));
vi.mock("@/lib/error-response", () => ({
  errorResponse: async () => Response.json({ error: "حدث خطأ غير متوقع، حاول مرة أخرى" }, { status: 500 }),
}));

const seats = vi.hoisted(() => ({ getHalaqahCapacity: vi.fn() }));
vi.mock("@/lib/halaqah-capacity-db", () => seats);

const { GET, POST } = await import("./route");

const CODE = "ABCDEFGHIJKLMNOP";
const get = (code?: string) =>
  GET(new Request(`http://localhost/api/public/halaqah-registration${code ? `?code=${code}` : ""}`, { headers: { "x-real-ip": "1.2.3.4" } }));
const post = (body: unknown, raw?: string) =>
  POST(
    new Request("http://localhost/api/public/halaqah-registration", {
      method: "POST",
      headers: { "x-real-ip": "1.2.3.4" },
      body: raw ?? JSON.stringify(body),
    }),
  );
const valid = { code: CODE, name: "طالب أ", phone: "0500000000", birthYear: 2014, level: "beginner", privacyConsent: true };

beforeEach(() => {
  vi.clearAllMocks();
  rate.checkRateLimit.mockResolvedValue(true);
  access.resolveHalaqahFeature.mockResolvedValue(true);
  reg.findRegistrationHalaqah.mockResolvedValue({ id: 7, name: "حلقة أ" });
  reg.createRegistrationRequest.mockResolvedValue({ ok: true, id: 1, duplicate: false });
  seats.getHalaqahCapacity.mockResolvedValue({ capacity: 10, count: 4, hasMosque: false });
});

describe("GET (اسم الحلقة فقط)", () => {
  it("رمز مفتوح ⇒ اسم الحلقة فقط بلا أي حقل آخر", async () => {
    const res = await get(CODE);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ halaqahName: "حلقة أ" });
  });

  it("رمز مجهول/شكل غير صالح/ميزة مغلقة ⇒ 404 «التسجيل مغلق» (الرد نفسه)", async () => {
    reg.findRegistrationHalaqah.mockResolvedValue(null);
    const unknown = await get(CODE);
    reg.findRegistrationHalaqah.mockResolvedValue({ id: 7, name: "حلقة أ" });
    access.resolveHalaqahFeature.mockResolvedValue(false);
    const closed = await get(CODE);
    const bad = await get("../x");
    for (const res of [unknown, closed, bad]) {
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "التسجيل مغلق" });
    }
  });

  it("حدّ IP ⇒ 429 قبل أي استعلام", async () => {
    rate.checkRateLimit.mockResolvedValue(false);
    expect((await get(CODE)).status).toBe(429);
    expect(reg.findRegistrationHalaqah).not.toHaveBeenCalled();
  });
});

describe("POST", () => {
  it("إرسال صحيح ⇒ ok ويُنشأ طلب (لا طالب) بالقيم المنظّفة", async () => {
    const res = await post({ ...valid, name: "  طالب   أ  " });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(reg.createRegistrationRequest).toHaveBeenCalledWith(7, { name: "طالب أ", phone: "0500000000", birthYear: 2014, level: "beginner" });
    expect(rate.checkRateLimit).toHaveBeenCalledWith("halaqah-register:1.2.3.4", 20, 3600);
  });

  it("المكرَّر يعيد ok نفسه (لا كشف)", async () => {
    reg.createRegistrationRequest.mockResolvedValue({ ok: true, id: null, duplicate: true });
    const res = await post(valid);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("حدّ IP ⇒ 429 بلا قراءة الرمز", async () => {
    rate.checkRateLimit.mockResolvedValue(false);
    expect((await post(valid)).status).toBe(429);
    expect(reg.findRegistrationHalaqah).not.toHaveBeenCalled();
    expect(reg.createRegistrationRequest).not.toHaveBeenCalled();
  });

  it("حدّ الحلقة الكلي ⇒ 429 بلا إدراج", async () => {
    rate.checkRateLimit.mockImplementation(async (key: string) => !key.startsWith("halaqah-register-h:"));
    expect((await post(valid)).status).toBe(429);
    expect(reg.createRegistrationRequest).not.toHaveBeenCalled();
  });

  it("سقف الطلبات بانتظار ⇒ 429", async () => {
    reg.createRegistrationRequest.mockResolvedValue({ ok: false, code: "full" });
    expect((await post(valid)).status).toBe(429);
  });

  it("مغلق/مجهول ⇒ 404 ولا إدراج", async () => {
    access.resolveHalaqahFeature.mockResolvedValue(false);
    expect((await post(valid)).status).toBe(404);
    reg.findRegistrationHalaqah.mockResolvedValue(null);
    expect((await post(valid)).status).toBe(404);
    expect(reg.createRegistrationRequest).not.toHaveBeenCalled();
  });

  it("بلا إقرار الخصوصية ⇒ 400 ولا إدراج", async () => {
    for (const privacyConsent of [undefined, false, "true", 1]) {
      expect((await post({ ...valid, privacyConsent })).status).toBe(400);
    }
    expect(reg.createRegistrationRequest).not.toHaveBeenCalled();
  });

  it("مدخلات غير صالحة ⇒ 400", async () => {
    for (const patch of [{ name: "" }, { name: "أ" }, { name: "س".repeat(101) }, { name: 5 }, { phone: "abc" }, { phone: "0".repeat(31) }, { birthYear: 1800 }, { birthYear: "x" }]) {
      expect((await post({ ...valid, ...patch })).status, JSON.stringify(patch)).toBe(400);
    }
    expect(reg.createRegistrationRequest).not.toHaveBeenCalled();
  });

  it("مستوى مجهول يُهمَل (null) ولا يُرفض الطلب", async () => {
    await post({ ...valid, level: "expert" });
    expect(reg.createRegistrationRequest).toHaveBeenCalledWith(7, expect.objectContaining({ level: null }));
  });

  it("جسم تالف أو ضخم أو غير كائن ⇒ 400", async () => {
    expect((await post(null, "{not json")).status).toBe(400);
    expect((await post(null, "[1,2]")).status).toBe(400);
    expect((await post(null, JSON.stringify({ ...valid, name: "x".repeat(5000) }))).status).toBe(400);
    expect(reg.createRegistrationRequest).not.toHaveBeenCalled();
  });

  it("الحقل الفخّ المملوء ⇒ نجاح صوري بلا تخزين ولا بحث", async () => {
    const res = await post({ ...valid, website: "http://spam.example" });
    expect(res.status).toBe(200);
    expect(reg.createRegistrationRequest).not.toHaveBeenCalled();
    expect(reg.findRegistrationHalaqah).not.toHaveBeenCalled();
  });

  it("لا تسريب: الرد لا يحوي رقم الحلقة ولا بيانات", async () => {
    const text = JSON.stringify(await (await post(valid)).json());
    expect(text).not.toMatch(/"id"|halaqahId|name|phone/);
  });
});
