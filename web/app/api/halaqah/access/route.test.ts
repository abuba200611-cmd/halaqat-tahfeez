import { beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
const authzMocks = vi.hoisted(() => ({ loadTeacherAccess: vi.fn() }));
vi.mock("@/lib/team/authz", () => authzMocks);
const mosqueMocks = vi.hoisted(() => ({ findHalaqahMosque: vi.fn() }));
vi.mock("@/lib/mosque/db", () => mosqueMocks);
vi.mock("@/lib/error-response", () => ({
  errorResponse: async () => Response.json({ error: "حدث خطأ غير متوقع، حاول مرة أخرى" }, { status: 500 }),
}));

const { GET } = await import("./route");

const TEACHER = { id: 3, halaqahId: 7, role: "assistant" as const, teacherName: "معلّم تجريبي" };

describe("GET /api/halaqah/access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMocks.currentTeacher.mockResolvedValue(TEACHER);
    mosqueMocks.findHalaqahMosque.mockResolvedValue(null);
  });

  it("بلا جلسة ⇒ 401", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect(authzMocks.loadTeacherAccess).not.toHaveBeenCalled();
  });

  it("حلقة مستقلة: الدور والصلاحيات والميزات بلا بيانات شخصية", async () => {
    authzMocks.loadTeacherAccess.mockResolvedValue({
      scoped: true,
      isSupervisor: false,
      permissions: { "wards.record": true, "wards.review": false },
      features: { discipline: true, knights: false },
    });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      role: "assistant",
      permissionScoped: true,
      features: { discipline: true, knights: false },
      permissions: { "wards.record": true, "wards.review": false },
      mosque: null,
    });
  });

  it("حلقة جامع أصلية: permissionScoped=false وقوائم فارغة والجامع معروف", async () => {
    authzMocks.loadTeacherAccess.mockResolvedValue({ scoped: false, isSupervisor: false, permissions: {}, features: {} });
    mosqueMocks.findHalaqahMosque.mockResolvedValue({ id: 5, name: "جامع تجريبي", city: "مدينة" });
    const body = await (await GET()).json();
    expect(body).toEqual({
      role: "assistant",
      permissionScoped: false,
      features: {},
      permissions: {},
      mosque: { id: 5, name: "جامع تجريبي" },
    });
  });

  it("خطأ غير متوقع ⇒ 500 عام", async () => {
    authzMocks.loadTeacherAccess.mockRejectedValue(new Error("boom"));
    expect((await GET()).status).toBe(500);
  });
});
