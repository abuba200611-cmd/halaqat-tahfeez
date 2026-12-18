import { beforeEach, describe, expect, it, vi } from "vitest";

/* لا تسريب لرسائل الأخطاء الخام: UserError → 400 برسالته، وأي خطأ آخر → 500 عام + تسجيل. */

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  unauthorized: () => new Response(null, { status: 401 }),
  hashPassword: (p: string) => `h:${p}`,
}));
vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
vi.mock("@/lib/auth", () => authMocks);
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: async () => null }));
const logMocks = vi.hoisted(() => ({ logServerError: vi.fn(async () => undefined) }));
vi.mock("@/lib/dev-error-log", () => logMocks);
const dbMocks = vi.hoisted(() => ({
  upsertStudent: vi.fn(),
  replaceStudents: vi.fn(),
  listStudents: vi.fn(),
  deleteStudent: vi.fn(),
  setStudentCredentials: vi.fn(),
  studentUsernames: vi.fn(),
  saveSchedule: vi.fn(),
  deleteSchedule: vi.fn(),
  getSchedule: vi.fn(),
  listSchedules: vi.fn(),
  savePushSubscription: vi.fn(),
  deletePushSubscription: vi.fn(),
}));
vi.mock("@/lib/db", () => dbMocks);
vi.mock("@/lib/webhooks-db", () => ({ emitHalaqahEvent: vi.fn() }));
vi.mock("@/lib/mosque/enrollment-db", () => ({ onSeatFreed: vi.fn() }));
vi.mock("@/lib/push", () => ({ getVapidPublicKey: vi.fn() }));

const students = await import("./students/route");
const credentials = await import("./students/credentials/route");
const push = await import("./push/route");
const { UserError } = await import("@/lib/user-error");

const post = (body: unknown) =>
  new Request("http://localhost/x", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const PG_MESSAGE = 'insert or update on table "students" violates foreign key constraint "students_teacher_id_fkey"';

beforeEach(() => {
  vi.clearAllMocks();
  authMocks.currentTeacher.mockResolvedValue({ id: 1, halaqahId: 2, role: "supervisor" });
});

describe("students POST", () => {
  it("خطأ قاعدة بيانات: 500 عام بلا تسريب + تسجيل", async () => {
    dbMocks.upsertStudent.mockRejectedValue(new Error(PG_MESSAGE));
    const res = await students.POST(post({ student: { id: "a", name: "أحمد" } }));
    expect(res.status).toBe(500);
    const text = JSON.stringify(await res.json());
    expect(text).not.toContain("students_teacher_id_fkey");
    expect(logMocks.logServerError).toHaveBeenCalledWith("students:post", expect.any(Error));
  });
  it("تحقق المدخلات: 400 بنفس الرسالة", async () => {
    const res = await students.POST(post({ student: { id: "a", name: "" } }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "اسم الطالب مطلوب" });
  });
  it("UserError من القاعدة (معرّف طالب محذوف): 400 برسالته", async () => {
    dbMocks.upsertStudent.mockRejectedValue(new UserError("هذا المعرّف يخص طالباً محذوفاً"));
    const res = await students.POST(post({ student: { id: "a", name: "أحمد" } }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "هذا المعرّف يخص طالباً محذوفاً" });
  });
});

describe("students/credentials POST", () => {
  it("رسائل التحقق كما هي بـ400", async () => {
    const res = await credentials.POST(post({ studentId: "a", username: "ab", password: "123456" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "اسم المستخدم ٣ أحرف فأكثر" });
  });
  it("خطأ غير متوقع: 500 عام", async () => {
    dbMocks.setStudentCredentials.mockRejectedValue(new Error(PG_MESSAGE));
    const res = await credentials.POST(post({ studentId: "a", username: "abc", password: "123456" }));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("fkey");
  });
});

describe("push POST", () => {
  it("بيانات ناقصة: 400 برسالتها؛ فشل القاعدة: 500 عام", async () => {
    const bad = await push.POST(post({ subscription: {} }));
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "بيانات الاشتراك ناقصة" });

    dbMocks.savePushSubscription.mockRejectedValue(new Error(PG_MESSAGE));
    const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "p", auth: "a" } };
    const res = await push.POST(post({ subscription: sub }));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("fkey");
  });
});
