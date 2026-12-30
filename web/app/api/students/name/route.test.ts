import { beforeEach, describe, expect, it, vi } from "vitest";

/* تعديل اسم الطالب: المشرف فقط، والحلقة من الجلسة، والاسم يُنظَّف. كل القيم وهمية. */

const mocks = vi.hoisted(() => ({ currentTeacher: vi.fn(), guardImpersonation: vi.fn(), renameStudent: vi.fn() }));

vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
vi.mock("@/lib/auth", () => ({
  currentTeacher: mocks.currentTeacher,
  unauthorized: () => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 }),
}));
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: mocks.guardImpersonation }));
vi.mock("@/lib/db", () => ({ renameStudent: mocks.renameStudent }));
vi.mock("@/lib/dev-error-log", () => ({ logServerError: async () => {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

const { PATCH } = await import("./route");
const patch = (body: unknown) =>
  PATCH(new Request("http://localhost/api/students/name", { method: "PATCH", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.currentTeacher.mockResolvedValue({ id: 1, halaqahId: 7, role: "supervisor" });
  mocks.guardImpersonation.mockResolvedValue(null);
  mocks.renameStudent.mockResolvedValue(true);
});

describe("PATCH /api/students/name", () => {
  it("بلا جلسة 401، والمساعد 403، و«عرض كـ» مرفوض — بلا أي تعديل", async () => {
    mocks.currentTeacher.mockResolvedValueOnce(null);
    expect((await patch({ studentId: "s1", name: "طالب أ" })).status).toBe(401);
    mocks.currentTeacher.mockResolvedValueOnce({ id: 2, halaqahId: 7, role: "assistant" });
    expect((await patch({ studentId: "s1", name: "طالب أ" })).status).toBe(403);
    mocks.guardImpersonation.mockResolvedValueOnce(Response.json({ error: "x" }, { status: 403 }));
    expect((await patch({ studentId: "s1", name: "طالب أ" })).status).toBe(403);
    expect(mocks.renameStudent).not.toHaveBeenCalled();
  });

  it("المشرف: الحلقة من الجلسة لا من الجسم، والمسافات تُطوى", async () => {
    const res = await patch({ studentId: "s1", name: "  طالب   ب ", halaqahId: 99 });
    expect(await res.json()).toEqual({ ok: true, name: "طالب ب" });
    expect(mocks.renameStudent).toHaveBeenCalledWith(7, "s1", "طالب ب");
  });

  it("اسم فارغ أو طويل أو بلا معرّف ⇒ 400، وطالب من حلقة أخرى ⇒ 404", async () => {
    for (const body of [{ studentId: "s1", name: " " }, { studentId: "s1", name: "ا".repeat(61) }, { studentId: "s1" }, { name: "طالب أ" }, null]) {
      expect((await patch(body)).status).toBe(400);
    }
    expect(mocks.renameStudent).not.toHaveBeenCalled();
    mocks.renameStudent.mockResolvedValue(false);
    expect((await patch({ studentId: "s9", name: "طالب أ" })).status).toBe(404);
  });
});
