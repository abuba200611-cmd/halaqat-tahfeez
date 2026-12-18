import { beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
const dbMocks = vi.hoisted(() => ({
  applyLinkSummary: vi.fn(),
  getStudentById: vi.fn(),
  getStudentLink: vi.fn(),
  listStudentLinkSummaries: vi.fn(),
  listStudentLinks: vi.fn(),
  saveStudentLink: vi.fn(),
}));
vi.mock("@/lib/db", () => dbMocks);

const authz = await import("@/lib/team/authz");
const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const { POST } = await import("./route");

const teacher = { id: 5, halaqahId: 7, role: "assistant", teacherName: "معلّم أ" };
const post = (body: unknown = { studentId: "s1" }) =>
  POST(new Request("http://localhost/api/students/link", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  authMocks.currentTeacher.mockResolvedValue(teacher);
  dbMocks.getStudentById.mockResolvedValue({ id: "s1" });
  dbMocks.getStudentLink.mockResolvedValue(null);
});

describe("POST /api/students/link — تحديث الورد من رابط محفوظ", () => {
  it("بلا جلسة → 401", async () => {
    authMocks.currentTeacher.mockResolvedValue(null);
    expect((await post()).status).toBe(401);
  });

  it("معلّم بلا «إدارة الطلاب» → 403 PERMISSION_DENIED قبل أي قراءة", async () => {
    mockAuthz({ deny: ["students.manage"] });
    const res = await post();
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "PERMISSION_DENIED" });
    expect(authz.requirePermission).toHaveBeenCalledWith(teacher, "students.manage");
    expect(dbMocks.getStudentById).not.toHaveBeenCalled();
  });

  it("معه الصلاحية (أو معلّم قديم/حلقة جامع: تمرير) → يكمل: بلا رابط محفوظ 400", async () => {
    const res = await post();
    expect(res.status).toBe(400);
    expect(dbMocks.getStudentById).toHaveBeenCalledWith(7, "s1");
  });
});
