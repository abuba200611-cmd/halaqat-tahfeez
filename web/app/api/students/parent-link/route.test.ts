import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  T060 (قرار 18): ربط وليّ الأمر للمشرف وحده في الحلقة ذات الصلاحيات الفردية؛ حلقة الجامع الأصلية كما هي (أي معلّم).
  authz الحقيقي، وقاعدة البيانات محاكاة.
*/

const access = vi.hoisted(() => ({ loadHalaqahScope: vi.fn(), getHalaqahFeatureStates: vi.fn(), resolveHalaqahFeature: vi.fn() }));
vi.mock("@/lib/halaqah-access-db", () => access);
vi.mock("@/lib/team/grants-db", () => ({ listGrants: vi.fn(async () => []), studentHasGrant: vi.fn() }));
const mocks = vi.hoisted(() => ({ currentTeacher: vi.fn(), createParentLinkToken: vi.fn() }));
vi.mock("@/lib/auth", () => ({
  currentTeacher: mocks.currentTeacher,
  unauthorized: () => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 }),
}));
vi.mock("@/lib/parent-db", () => ({ createParentLinkToken: mocks.createParentLinkToken }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => true, rateLimited: () => Response.json({ error: "limit" }, { status: 429 }) }));

const { POST } = await import("./route");

const teacher = (role: "supervisor" | "assistant") => ({ id: 7, halaqahId: 3, role, teacherName: "معلّم أ", halaqahName: "حلقة أ" });
const post = () =>
  POST(new Request("http://localhost/api/students/parent-link", { method: "POST", body: JSON.stringify({ studentId: "s1" }) }));

beforeEach(() => {
  vi.clearAllMocks();
  access.getHalaqahFeatureStates.mockResolvedValue({});
  mocks.createParentLinkToken.mockResolvedValue({ token: "tok", expiresAt: "2030-01-01" });
});

describe("POST /api/students/parent-link", () => {
  it("حلقة مستقلة: مساعد ⇒ 403 SUPERVISOR_ONLY بلا إصدار رمز", async () => {
    access.loadHalaqahScope.mockResolvedValue({ mosqueId: null, standaloneOrigin: false });
    mocks.currentTeacher.mockResolvedValue(teacher("assistant"));
    const res = await post();
    expect(res.status).toBe(403);
    expect(((await res.json()) as { code: string }).code).toBe("SUPERVISOR_ONLY");
    expect(mocks.createParentLinkToken).not.toHaveBeenCalled();
  });

  it("حلقة مستقلة: المشرف ينجح", async () => {
    access.loadHalaqahScope.mockResolvedValue({ mosqueId: null, standaloneOrigin: false });
    mocks.currentTeacher.mockResolvedValue(teacher("supervisor"));
    expect((await post()).status).toBe(200);
  });

  it("حلقة بدأت مستقلة ثم انضمّت لجامع: مساعد ⇒ 403", async () => {
    access.loadHalaqahScope.mockResolvedValue({ mosqueId: 5, standaloneOrigin: true });
    mocks.currentTeacher.mockResolvedValue(teacher("assistant"));
    expect((await post()).status).toBe(403);
  });

  it("حلقة جامع أصلية: المساعد ينجح كما اليوم", async () => {
    access.loadHalaqahScope.mockResolvedValue({ mosqueId: 5, standaloneOrigin: false });
    mocks.currentTeacher.mockResolvedValue(teacher("assistant"));
    const res = await post();
    expect(res.status).toBe(200);
    expect(mocks.createParentLinkToken).toHaveBeenCalled();
  });
});
