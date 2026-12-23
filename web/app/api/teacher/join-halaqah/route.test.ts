import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  guardImpersonation: vi.fn(),
  checkRateLimit: vi.fn(),
  find: vi.fn(),
  preview: vi.fn(),
  move: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ currentTeacher: mocks.currentTeacher, unauthorized: () => Response.json({}, { status: 401 }) }));
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: mocks.guardImpersonation }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: mocks.checkRateLimit, rateLimited: () => Response.json({}, { status: 429 }) }));
vi.mock("@/lib/teacher-move-db", () => ({
  MOVE_BLOCK_MESSAGE: { students: "فيها طلاب" },
  findHalaqahByTeacherInvite: mocks.find,
  previewMove: mocks.preview,
  moveTeacherToHalaqah: mocks.move,
}));

const { GET, POST } = await import("./route");
const get = (code: string) => GET(new Request(`http://localhost/api/teacher/join-halaqah?code=${encodeURIComponent(code)}`));
const post = (body: unknown) => POST(new Request("http://localhost/api/teacher/join-halaqah", { method: "POST", body: JSON.stringify(body) }));

describe("/api/teacher/join-halaqah", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.currentTeacher.mockResolvedValue({ id: 5, halaqahId: 62, halaqahName: "حلقتي", role: "supervisor" });
    mocks.guardImpersonation.mockResolvedValue(null);
    mocks.checkRateLimit.mockResolvedValue(true);
    mocks.find.mockResolvedValue({ id: 7, name: "حلقة الفجر" });
  });

  it("بلا جلسة 401، وفوق الحد 429، بلا أي استعلام عن الرمز", async () => {
    mocks.currentTeacher.mockResolvedValueOnce(null);
    expect((await post({ code: "abc" })).status).toBe(401);
    mocks.checkRateLimit.mockResolvedValue(false);
    expect((await get("abc")).status).toBe(429);
    expect((await post({ code: "abc" })).status).toBe(429);
    expect(mocks.find).not.toHaveBeenCalled();
    expect(mocks.move).not.toHaveBeenCalled();
  });

  it("المعاينة تعرض الحالة ولا تنقل", async () => {
    mocks.preview.mockResolvedValue("students");
    expect(await (await get("abc")).json()).toMatchObject({ state: "students", message: "فيها طلاب", halaqahName: "حلقة الفجر" });
    expect(mocks.move).not.toHaveBeenCalled();
  });

  it("الانضمام للمعلّم صاحب الجلسة حصراً، ومعرّف من الجسم يُهمَل", async () => {
    mocks.move.mockResolvedValue({ state: "ready", halaqahName: "حلقة الفجر" });
    const res = await post({ code: "abc", teacherId: 99 });
    expect(await res.json()).toEqual({ ok: true, halaqahName: "حلقة الفجر" });
    expect(mocks.move).toHaveBeenCalledWith(5, "abc");
  });

  it("ممنوع 409 برسالة، ورمز غلط 404، ومشوّه 400، والعرض المنتحَل لا يكتب", async () => {
    mocks.move.mockResolvedValueOnce({ state: "students", halaqahName: "حلقة الفجر" });
    const blocked = await post({ code: "abc" });
    expect(blocked.status).toBe(409);
    expect((await blocked.json()).error).toBe("فيها طلاب");
    mocks.move.mockResolvedValueOnce({ state: "invalid" });
    expect((await post({ code: "abc" })).status).toBe(404);
    expect((await post({ code: "a b" })).status).toBe(400);
    mocks.move.mockClear();
    mocks.guardImpersonation.mockResolvedValue(Response.json({}, { status: 403 }));
    expect((await post({ code: "abc" })).status).toBe(403);
    expect(mocks.move).not.toHaveBeenCalled();
  });
});
