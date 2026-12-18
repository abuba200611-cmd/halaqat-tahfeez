import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { HalaqahCertificateView } from "@/lib/halaqah-certificates";

/*
  009 مهمة 13: مسارات قراءة شهادات الحلقة السابقة بلا بوابة ميزة/جامع.
*/

const root = path.join(process.cwd());

const sampleCert: HalaqahCertificateView = {
  id: 3,
  code: "ATHAR-sample",
  halaqahId: 7,
  studentId: "s1",
  holderName: "طالب أ",
  issuerLine: "حلقة أ — مشرف أ",
  title: "حفظ الجزء 30",
  resultId: 5,
  payload: { halaqahName: "حلقة أ", typeName: "اختبار جزء" },
  issuedAt: "2026-12-15",
  revokedAt: null,
};

const world = vi.hoisted(() => ({
  teacher: { id: 1, halaqahId: 7, role: "supervisor" as const, teacherName: "مشرف أ", halaqahName: "حلقة أ" },
  cert: null as HalaqahCertificateView | null,
  list: [] as HalaqahCertificateView[],
  schemaError: false,
  featureChecked: false,
}));

vi.mock("@/lib/auth", () => ({
  currentTeacher: vi.fn(async () => world.teacher),
  unauthorized: () => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 }),
}));
vi.mock("@/lib/halaqah-certificates", () => ({
  getHalaqahCertificate: vi.fn(async (halaqahId: number, certId: number) => {
    if (world.schemaError) {
      throw Object.assign(new Error("Failed query"), { cause: { code: "42P01" } });
    }
    const c = world.cert;
    if (!c || c.halaqahId !== halaqahId || c.id !== certId) return null;
    return c;
  }),
  listHalaqahCertificates: vi.fn(async (halaqahId: number) => (halaqahId === 7 ? world.list : [])),
}));
vi.mock("@/lib/team/authz", () => ({
  requireFeature: vi.fn(async () => {
    world.featureChecked = true;
    return Response.json({ error: "FEATURE_DISABLED" }, { status: 403 });
  }),
}));

const listRoute = await import("@/app/api/halaqah-certificates/route");
const certRoute = await import("@/app/api/halaqah-certificates/[certId]/route");

const certGet = (id: string) =>
  certRoute.GET(new Request("http://localhost/api/halaqah-certificates/x"), { params: Promise.resolve({ certId: id }) });

beforeEach(() => {
  vi.clearAllMocks();
  world.teacher = { id: 1, halaqahId: 7, role: "supervisor", teacherName: "مشرف أ", halaqahName: "حلقة أ" };
  world.cert = { ...sampleCert };
  world.list = [];
  world.schemaError = false;
  world.featureChecked = false;
});

describe("GET /api/halaqah-certificates/[certId]", () => {
  it("شهادة حلقتي ترجع 200 بنفس الشكل", async () => {
    const res = await certGet("3");
    expect(res.status).toBe(200);
    expect((await res.json()).certificate).toEqual(sampleCert);
    expect(world.featureChecked).toBe(false);
  });

  it("شهادة حلقة ثانية (أو غير موجودة) ⇒ 404", async () => {
    world.cert = { ...sampleCert, halaqahId: 8 };
    expect((await certGet("3")).status).toBe(404);
    world.cert = { ...sampleCert };
    expect((await certGet("99")).status).toBe(404);
  });

  it("بلا جلسة ⇒ 401", async () => {
    world.teacher = null as never;
    expect((await certGet("3")).status).toBe(401);
  });

  it("حلقة منضمة لجامع وميزة الاختبارات مطفأة: الشهادة القديمة 200 بلا فحص ميزة", async () => {
    const res = await certGet("3");
    expect(res.status).toBe(200);
    expect(world.featureChecked).toBe(false);
  });

  it("المخطط الناقص (Failed query + cause 42P01) ⇒ 404", async () => {
    world.schemaError = true;
    expect((await certGet("3")).status).toBe(404);
  });

  it("معرّف غير صالح ⇒ 400", async () => {
    expect((await certGet("abc")).status).toBe(400);
  });
});

describe("GET /api/halaqah-certificates", () => {
  it("قائمة شهادات حلقتي", async () => {
    world.list = [{ ...sampleCert }];
    const res = await listRoute.GET();
    expect(res.status).toBe(200);
    expect((await res.json()).certificates).toHaveLength(1);
  });

  it("بلا جلسة ⇒ 401", async () => {
    world.teacher = null as never;
    expect((await listRoute.GET()).status).toBe(401);
  });
});

describe("واجهة المعلّم", () => {
  it("صفحة الطباعة تطلب المسار الجديد", () => {
    const source = readFileSync(
      path.join(root, "app/(teacher)/exams/certificates/[certId]/print/page.tsx"),
      "utf8",
    );
    expect(source).toContain("/api/halaqah-certificates/");
    expect(source).not.toContain("/api/exam-nominations");
  });

  it("قسم «شهادات الحلقة السابقة» يظهر عند وجود شهادات فقط", () => {
    const source = readFileSync(path.join(root, "app/(teacher)/exams/page.tsx"), "utf8");
    expect(source).toContain("شهادات الحلقة السابقة");
    expect(source).toContain("/api/halaqah-certificates");
    expect(source).toContain("hasMosque && legacyCerts.length > 0");
    expect(source).toContain("LegacyHalaqahCertificatesCard");
  });

  it("اختبارات الجامع مطفأة (404) لا تخفي شهادات الحلقة السابقة", () => {
    const source = readFileSync(path.join(root, "app/(teacher)/exams/page.tsx"), "utf8");
    const disabledBlock = source.match(/if \(data\.status === 404\)[\s\S]*?if \(!data\.data\)/)?.[0] ?? "";
    expect(disabledBlock).toContain('Empty title="الاختبارات غير مفعّلة لجامع حلقتك."');
    expect(disabledBlock).toContain("legacyCerts.length > 0");
    expect(disabledBlock).toContain("LegacyHalaqahCertificatesCard");
  });
});