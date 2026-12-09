import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  أمان: مدير الجامع لا يربط حلقة بجامعه برمز دعوة الطلاب (يتداوله الطلاب وأولياؤهم)
  — الانضمام يتم فقط بفعل مشرف الحلقة نفسه عبر /api/teacher/join-mosque.
*/

const accessMocks = vi.hoisted(() => ({ canAccessMosque: vi.fn() }));
vi.mock("@/lib/mosque/access", () => accessMocks);

const adminAuthMocks = vi.hoisted(() => ({
  unauthorized: vi.fn(() => Response.json({ error: "غير مصرّح" }, { status: 401 })),
}));
vi.mock("@/lib/mosque/admin-auth", () => adminAuthMocks);

// أي استدعاء لطبقة الجامع هنا يعني أن المسار ما زال يلمس القاعدة — الاختبار يمنعه
const dbMocks = vi.hoisted(() => ({
  attachHalaqahToMosque: vi.fn(),
  getMosque: vi.fn(),
  isFeatureEnabled: vi.fn(),
  listHalaqahs: vi.fn(),
}));
vi.mock("@/lib/mosque/db", () => dbMocks);

const { POST, GET } = await import("./route");

function req(body: unknown): Request {
  return new Request("http://localhost/api/mosques/5/halaqahs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
const ctx = { params: Promise.resolve({ id: "5" }) };

beforeEach(() => {
  vi.clearAllMocks();
  accessMocks.canAccessMosque.mockResolvedValue(true);
});

describe("POST /api/mosques/[id]/halaqahs (ربط بالرمز معطّل)", () => {
  it("المدير لا يستطيع ربط حلقة برمز دعوة الطلاب ويُوجَّه لرابط المعلّمين", async () => {
    const res = await POST(req({ inviteCode: "STUDENT-CODE" }), ctx);
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain("رابط انضمام المعلّمين");
    expect(dbMocks.attachHalaqahToMosque).not.toHaveBeenCalled();
  });

  it("بلا صلاحية على الجامع: 401", async () => {
    accessMocks.canAccessMosque.mockResolvedValue(false);
    const res = await POST(req({ inviteCode: "x" }), ctx);
    expect(res.status).toBe(401);
    expect(dbMocks.attachHalaqahToMosque).not.toHaveBeenCalled();
  });
});

describe("GET /api/mosques/[id]/halaqahs", () => {
  it("يعيد حلقات الجامع المطلوب فقط", async () => {
    dbMocks.listHalaqahs.mockResolvedValue([{ id: 1, halaqahName: "أ" }]);
    const res = await GET(new Request("http://localhost/api/mosques/5/halaqahs"), ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ halaqahs: [{ id: 1, halaqahName: "أ" }] });
    expect(dbMocks.listHalaqahs).toHaveBeenCalledWith(5);
  });

  it("بلا صلاحية على الجامع: 401 ولا يقرأ القاعدة", async () => {
    accessMocks.canAccessMosque.mockResolvedValue(false);
    const res = await GET(new Request("http://localhost/api/mosques/5/halaqahs"), ctx);
    expect(res.status).toBe(401);
    expect(dbMocks.listHalaqahs).not.toHaveBeenCalled();
  });
});
