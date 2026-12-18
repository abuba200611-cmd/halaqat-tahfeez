import { beforeEach, describe, expect, it, vi } from "vitest";

/* 009 US11 (T101، FR-101): تجديد رابط المعلّمين — المشرف فقط، رمز جديد، ولا يمسّ رمز الطلاب. */

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 })),
}));
vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
vi.mock("@/lib/auth", () => authMocks);

const dbMocks = vi.hoisted(() => ({
  rotateHalaqahTeacherInviteCode: vi.fn(),
  rotateHalaqahInviteCode: vi.fn(),
}));
vi.mock("@/lib/db", () => dbMocks);

const { POST } = await import("./route");
const { mockAuthz } = await import("@/lib/team/authz.test-utils");

const teacherWith = (role: "supervisor" | "assistant") => ({ id: 42, halaqahId: 7, role });

describe("POST /api/teacher/invite-colleague/rotate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthz();
  });

  it("بلا جلسة ⇒ 401", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await POST()).status).toBe(401);
    expect(dbMocks.rotateHalaqahTeacherInviteCode).not.toHaveBeenCalled();
  });

  it("معلّم (غير مشرف) ⇒ 403 بلا تدوير", async () => {
    authMocks.currentTeacher.mockResolvedValue(teacherWith("assistant"));
    expect((await POST()).status).toBe(403);
    expect(dbMocks.rotateHalaqahTeacherInviteCode).not.toHaveBeenCalled();
  });

  it("المشرف ⇒ رمز جديد لحلقته من الجلسة، ورمز الطلاب لا يُمَسّ", async () => {
    authMocks.currentTeacher.mockResolvedValue(teacherWith("supervisor"));
    dbMocks.rotateHalaqahTeacherInviteCode.mockResolvedValue("abcdef1234");
    const res = await POST();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ inviteCode: "abcdef1234" });
    expect(dbMocks.rotateHalaqahTeacherInviteCode).toHaveBeenCalledExactlyOnceWith(7);
    expect(dbMocks.rotateHalaqahInviteCode).not.toHaveBeenCalled();
  });
});
