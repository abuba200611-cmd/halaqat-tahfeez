import { beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "x" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
const imp = vi.hoisted(() => ({ guardImpersonation: vi.fn() }));
vi.mock("@/lib/dev-impersonation", () => imp);
const rate = vi.hoisted(() => ({ checkRateLimit: vi.fn(), rateLimited: vi.fn(() => Response.json({ error: "x" }, { status: 429 })) }));
vi.mock("@/lib/rate-limit", () => rate);
const notices = vi.hoisted(() => ({ listTeacherNotices: vi.fn(), dismissNotice: vi.fn() }));
vi.mock("@/lib/team/notices", async () => ({
  OPEN_REGISTRATION_NOTICE: "open_registration_v1",
  isNoticeKey: (v: unknown) => v === "open_registration_v1",
  ...notices,
}));
vi.mock("@/lib/error-response", () => ({
  errorResponse: async () => Response.json({ error: "حدث خطأ غير متوقع، حاول مرة أخرى" }, { status: 500 }),
}));

const { GET, POST } = await import("./route");
const me = { id: 3, halaqahId: 7, role: "supervisor" };
const post = (body: unknown) => POST(new Request("http://localhost/api/teacher/notices", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.clearAllMocks();
  authMocks.currentTeacher.mockResolvedValue(me);
  imp.guardImpersonation.mockResolvedValue(null);
  rate.checkRateLimit.mockResolvedValue(true);
  notices.listTeacherNotices.mockResolvedValue(["open_registration_v1"]);
});

describe("/api/teacher/notices", () => {
  it("بلا جلسة ⇒ 401", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect((await post({ key: "open_registration_v1" })).status).toBe(401);
  });

  it("GET: مفاتيح الإشعارات الفعّالة فقط", async () => {
    expect(await (await GET()).json()).toEqual({ notices: [{ key: "open_registration_v1" }] });
    expect(notices.listTeacherNotices).toHaveBeenCalledWith(me);
  });

  it("POST: يغلق الإشعار لصاحب الجلسة وحده (المعرّف من الجلسة لا من الجسم)", async () => {
    const res = await post({ key: "open_registration_v1", teacherId: 99 });
    expect(res.status).toBe(200);
    expect(notices.dismissNotice).toHaveBeenCalledWith(3, "open_registration_v1");
  });

  it("مفتاح مجهول ⇒ 400 بلا كتابة", async () => {
    expect((await post({ key: "x" })).status).toBe(400);
    expect((await post({})).status).toBe(400);
    expect(notices.dismissNotice).not.toHaveBeenCalled();
  });

  it("«عرض كـ» ممنوع الكتابة، وحدّ المعدّل ⇒ 429", async () => {
    imp.guardImpersonation.mockResolvedValue(Response.json({ error: "x" }, { status: 403 }));
    expect((await post({ key: "open_registration_v1" })).status).toBe(403);
    imp.guardImpersonation.mockResolvedValue(null);
    rate.checkRateLimit.mockResolvedValue(false);
    expect((await post({ key: "open_registration_v1" })).status).toBe(429);
    expect(notices.dismissNotice).not.toHaveBeenCalled();
  });
});
