import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  إجراءات إدارية حصرية للمشرف: رمز دعوة المعلّمين (عرض/تجديد) وحساب الطالب.
  المساعد: 403 (أو بلا الرمز في GET) والمشرف ينجح.
*/

const mocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  rotateHalaqahTeacherInviteCode: vi.fn(),
  halaqahTeacherInviteCode: vi.fn(),
  listHalaqahTeachers: vi.fn(),
  setStudentCredentials: vi.fn(),
  studentUsernames: vi.fn(),
  guardImpersonation: vi.fn(),
}));

vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
vi.mock("@/lib/auth", () => ({
  currentTeacher: mocks.currentTeacher,
  unauthorized: () => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 }),
  hashPassword: (p: string) => `hash:${p}`,
}));
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: mocks.guardImpersonation }));
// 007: حراسة «حساب واحد» وتسجيل المصدر في credentials — طالب بلا دخول، والتسجيل محاكى
vi.mock("@/lib/student-login-state-db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/student-login-state-db")>()),
  usernameTakenByOther: async () => false,
  getStudentLoginState: async () => ({ kind: "none", username: null }),
}));
vi.mock("@/lib/login-source-db", () => ({ recordLoginSource: async () => {} }));
vi.mock("@/lib/db", () => ({
  rotateHalaqahTeacherInviteCode: mocks.rotateHalaqahTeacherInviteCode,
  halaqahTeacherInviteCode: mocks.halaqahTeacherInviteCode,
  listHalaqahTeachers: mocks.listHalaqahTeachers,
  setStudentCredentials: mocks.setStudentCredentials,
  studentUsernames: mocks.studentUsernames,
}));

const { POST: rotatePOST } = await import("@/app/api/teacher/invite-colleague/rotate/route");
const { GET: colleagueGET } = await import("@/app/api/teacher/invite-colleague/route");
const { POST: credentialsPOST } = await import("@/app/api/students/credentials/route");

const SUPERVISOR = { id: 1, halaqahId: 7, role: "supervisor" as const };
const ASSISTANT = { id: 2, halaqahId: 7, role: "assistant" as const };
const TEAM = [{ id: 1, teacherName: "المشرف", username: "sup@example.com", role: "supervisor", deactivatedAt: null }];
const TEAM_ASSISTANT_VIEW = TEAM.map((m) => {
  const { username, ...rest } = m;
  void username;
  return rest;
});

function credentialsRequest() {
  return new Request("http://localhost/api/students/credentials", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ studentId: "s1", username: "ahmad", password: "secret1" }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.guardImpersonation.mockResolvedValue(null);
  mocks.rotateHalaqahTeacherInviteCode.mockResolvedValue("NEWCODE");
  mocks.halaqahTeacherInviteCode.mockResolvedValue("CODE123");
  mocks.listHalaqahTeachers.mockResolvedValue(TEAM);
  mocks.setStudentCredentials.mockResolvedValue(undefined);
});

describe("POST /api/teacher/invite-colleague/rotate", () => {
  it("المساعد: 403 ولا تدوير", async () => {
    mocks.currentTeacher.mockResolvedValue(ASSISTANT);
    const res = await rotatePOST();
    expect(res.status).toBe(403);
    expect(mocks.rotateHalaqahTeacherInviteCode).not.toHaveBeenCalled();
  });

  it("المشرف: ينجح", async () => {
    mocks.currentTeacher.mockResolvedValue(SUPERVISOR);
    const res = await rotatePOST();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ inviteCode: "NEWCODE" });
    expect(mocks.rotateHalaqahTeacherInviteCode).toHaveBeenCalledWith(7);
  });
});

describe("GET /api/teacher/invite-colleague", () => {
  const req = () => new Request("http://localhost/api/teacher/invite-colleague");

  it("المساعد: قائمة الفريق بلا الرمز ولا الرابط ولا username", async () => {
    mocks.currentTeacher.mockResolvedValue(ASSISTANT);
    const res = await colleagueGET(req());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ code: null, link: null, team: TEAM_ASSISTANT_VIEW });
    expect(body.team[0]).not.toHaveProperty("username");
    expect(JSON.stringify(body)).not.toContain("sup@example.com");
    expect(mocks.halaqahTeacherInviteCode).not.toHaveBeenCalled();
  });

  it("المشرف: يحصل على الرمز والرابط والفريق", async () => {
    mocks.currentTeacher.mockResolvedValue(SUPERVISOR);
    const res = await colleagueGET(req());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.code).toBe("CODE123");
    expect(body.link).toBe("http://localhost/?join=CODE123");
    expect(body.team).toEqual(TEAM);
  });
});

describe("POST /api/students/credentials", () => {
  it("المساعد: 403 ولا كتابة", async () => {
    mocks.currentTeacher.mockResolvedValue(ASSISTANT);
    const res = await credentialsPOST(credentialsRequest());
    expect(res.status).toBe(403);
    expect(mocks.setStudentCredentials).not.toHaveBeenCalled();
  });

  it("المشرف: ينجح", async () => {
    mocks.currentTeacher.mockResolvedValue(SUPERVISOR);
    const res = await credentialsPOST(credentialsRequest());
    expect(res.status).toBe(200);
    expect(mocks.setStudentCredentials).toHaveBeenCalledWith(7, "s1", "ahmad", "hash:secret1");
  });
});
