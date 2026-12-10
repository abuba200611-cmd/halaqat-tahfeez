import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  مسار /api/mosques/[id]/logo — الصلاحيات والتحقق: غير المصرّح 401، جامع آخر 401،
  رفع بلا ملف 400، ملف غير صورة 400 بلا تخزين، رفع سليم يُخزَّن، والـGET يخدم WebP بكاش صحيح.
*/

vi.mock("@/lib/mosque/access", () => ({ canAccessMosque: vi.fn() }));
vi.mock("@/lib/mosque/db", () => ({ getMosque: vi.fn() }));
vi.mock("@/lib/mosque-logo-db", () => ({
  readMosqueLogo: vi.fn(),
  readMosqueLogoVersion: vi.fn(),
  saveMosqueLogo: vi.fn(),
  removeMosqueLogo: vi.fn(),
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => true),
  rateLimited: () => Response.json({ error: "محاولات كثيرة" }, { status: 429 }),
}));
vi.mock("@/lib/dev-audit", () => ({ logDevAction: vi.fn(async () => undefined) }));
vi.mock("@/lib/image-processing", async () => {
  const actual = await vi.importActual<typeof import("@/lib/image-processing")>("@/lib/image-processing");
  return { ...actual, readAndProcessLogo: vi.fn() };
});

import { DELETE, GET, PUT } from "@/app/api/mosques/[id]/logo/route";
import { canAccessMosque } from "@/lib/mosque/access";
import { getMosque } from "@/lib/mosque/db";
import { readAndProcessLogo } from "@/lib/image-processing";
import { readMosqueLogo, readMosqueLogoVersion, removeMosqueLogo, saveMosqueLogo } from "@/lib/mosque-logo-db";

const ctx = (id = "1") => ({ params: Promise.resolve({ id }) });
const put = () => {
  const form = new FormData();
  form.append("logo", new File([new Uint8Array([1])], "a.png", { type: "image/png" }));
  return new Request("http://localhost/api/mosques/1/logo", { method: "PUT", body: form });
};
const IMAGE = { bytes: Buffer.from("webp"), mime: "image/webp" as const, sizeBytes: 4, width: 1, height: 1 };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(canAccessMosque).mockResolvedValue(true);
  vi.mocked(getMosque).mockResolvedValue({ id: 1, name: "جامع النور", city: "", createdAt: "" });
  vi.mocked(saveMosqueLogo).mockResolvedValue(true);
  vi.mocked(removeMosqueLogo).mockResolvedValue(true);
  vi.mocked(readAndProcessLogo).mockResolvedValue(IMAGE);
});

describe("صلاحيات مسار الشعار", () => {
  it("بلا صلاحية (أو جامع آخر): كل الأفعال 401 بلا لمس القاعدة", async () => {
    vi.mocked(canAccessMosque).mockResolvedValue(false);
    expect((await GET(new Request("http://localhost/x"), ctx())).status).toBe(401);
    expect((await PUT(put(), ctx())).status).toBe(401);
    expect((await DELETE(new Request("http://localhost/x", { method: "DELETE" }), ctx())).status).toBe(401);
    expect(saveMosqueLogo).not.toHaveBeenCalled();
    expect(removeMosqueLogo).not.toHaveBeenCalled();
  });

  it("معرّف غير صالح: 404", async () => {
    expect((await PUT(put(), ctx("abc"))).status).toBe(404);
  });
});

describe("PUT — الرفع", () => {
  it("رفع سليم: يُخزَّن ويرجع ok مع نسخة", async () => {
    const res = await PUT(put(), ctx());
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(true);
    expect(saveMosqueLogo).toHaveBeenCalledWith(1, IMAGE);
  });

  it("بلا ملف: 400 بلا تخزين", async () => {
    vi.mocked(readAndProcessLogo).mockResolvedValue(null);
    const res = await PUT(put(), ctx());
    expect(res.status).toBe(400);
    expect(saveMosqueLogo).not.toHaveBeenCalled();
  });

  it("ملف مرفوض (صيغة/حجم): 400 برسالة المعالجة بلا تخزين", async () => {
    vi.mocked(readAndProcessLogo).mockRejectedValue(new Error("صيغة الصورة غير مدعومة — JPEG أو PNG أو WebP فقط"));
    const res = await PUT(put(), ctx());
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("غير مدعومة");
    expect(saveMosqueLogo).not.toHaveBeenCalled();
  });

  it("طلب أكبر من ٤ ميغابايت بالترويسة: 413", async () => {
    const req = new Request("http://localhost/x", { method: "PUT", headers: { "content-length": String(5 * 1024 * 1024) }, body: "x" });
    expect((await PUT(req, ctx())).status).toBe(413);
  });

  it("فشل التخزين: 500", async () => {
    vi.mocked(saveMosqueLogo).mockResolvedValue(false);
    expect((await PUT(put(), ctx())).status).toBe(500);
  });

  it("جامع غير موجود: 404", async () => {
    vi.mocked(getMosque).mockResolvedValue(null);
    expect((await PUT(put(), ctx())).status).toBe(404);
  });
});

describe("DELETE — الإزالة", () => {
  it("يزيل الشعار", async () => {
    const res = await DELETE(new Request("http://localhost/x", { method: "DELETE" }), ctx());
    expect(res.status).toBe(200);
    expect(removeMosqueLogo).toHaveBeenCalledWith(1);
  });
});

describe("GET — العرض", () => {
  it("لا شعار: 404", async () => {
    vi.mocked(readMosqueLogoVersion).mockResolvedValue(null);
    expect((await GET(new Request("http://localhost/x"), ctx())).status).toBe(404);
  });

  it("يخدم WebP بترويسات آمنة وكاش يعيد التحقق بلا ?v=", async () => {
    vi.mocked(readMosqueLogoVersion).mockResolvedValue(123);
    vi.mocked(readMosqueLogo).mockResolvedValue({ bytes: Buffer.from("abc"), mime: "image/webp", version: 123 });
    const res = await GET(new Request("http://localhost/x"), ctx());
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/webp");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Cache-Control")).toBe("private, no-cache");
    expect(res.headers.get("ETag")).toBe('"logo-123"');
  });

  it("مع ?v=: كاش طويل غير قابل للتغيير", async () => {
    vi.mocked(readMosqueLogoVersion).mockResolvedValue(123);
    vi.mocked(readMosqueLogo).mockResolvedValue({ bytes: Buffer.from("abc"), mime: "image/webp", version: 123 });
    const res = await GET(new Request("http://localhost/x?v=123"), ctx());
    expect(res.headers.get("Cache-Control")).toContain("immutable");
  });

  it("If-None-Match مطابق: 304 بلا قراءة البايتات", async () => {
    vi.mocked(readMosqueLogoVersion).mockResolvedValue(123);
    const res = await GET(new Request("http://localhost/x", { headers: { "if-none-match": '"logo-123"' } }), ctx());
    expect(res.status).toBe(304);
    expect(readMosqueLogo).not.toHaveBeenCalled();
  });
});
