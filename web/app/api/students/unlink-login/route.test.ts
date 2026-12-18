import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  008 T033 — /api/students/unlink-login (مشرف الحلقة): 401/403/404/409/429، المساعد، «عرض كـ»،
  moveActivity بوقت مجهول، رد {ok:true} فقط، وحدث الأمان بلا بيان شخصي. كل القيم وهمية.
*/

const mocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  guardImpersonation: vi.fn(),
  checkRateLimit: vi.fn(),
  unlinkStudentLogin: vi.fn(),
  previewUnlink: vi.fn(),
  logSecurityEvent: vi.fn(),
}));

vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());
vi.mock("@/lib/auth", () => ({
  currentTeacher: mocks.currentTeacher,
  unauthorized: () => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 }),
}));
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: mocks.guardImpersonation }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: mocks.checkRateLimit,
  rateLimited: () => Response.json({ error: "محاولات كثيرة، حاول لاحقاً" }, { status: 429 }),
}));
vi.mock("@/lib/student-login-unlink-db", () => ({
  unlinkStudentLogin: mocks.unlinkStudentLogin,
  previewUnlink: mocks.previewUnlink,
}));
vi.mock("@/lib/audit-log", () => ({ logSecurityEvent: mocks.logSecurityEvent }));
vi.mock("@/lib/dev-error-log", () => ({ logServerError: async () => {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

const { GET, POST } = await import("./route");

function post(body: unknown): Request {
  return new Request("http://localhost/api/students/unlink-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
function get(query: string): Request {
  return new Request(`http://localhost/api/students/unlink-login?${query}`);
}

const OK_RESULT = { ok: true, mode: "unlink", kinds: ["password"], previousSource: "teacher", movedWards: 0, movedAttendance: 0 };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.currentTeacher.mockResolvedValue({ id: 1, halaqahId: 7, role: "supervisor" });
  mocks.guardImpersonation.mockResolvedValue(null);
  mocks.checkRateLimit.mockResolvedValue(true);
  mocks.unlinkStudentLogin.mockResolvedValue(OK_RESULT);
  mocks.previewUnlink.mockResolvedValue({ ok: true, kinds: ["password"], linkTimeKnown: false, targets: [{ id: "s2", name: "زميل" }] });
});

describe("الصلاحيات", () => {
  it("بلا جلسة ⇒ 401", async () => {
    mocks.currentTeacher.mockResolvedValue(null);
    expect((await POST(post({ studentId: "s1", mode: "unlink" }))).status).toBe(401);
    expect((await GET(get("studentId=s1"))).status).toBe(401);
    expect(mocks.unlinkStudentLogin).not.toHaveBeenCalled();
  });

  it("المساعد ⇒ 403 للمسارين ولا تنفيذ", async () => {
    mocks.currentTeacher.mockResolvedValue({ id: 2, halaqahId: 7, role: "assistant" });
    expect((await POST(post({ studentId: "s1", mode: "unlink" }))).status).toBe(403);
    expect((await GET(get("studentId=s1"))).status).toBe(403);
    expect(mocks.unlinkStudentLogin).not.toHaveBeenCalled();
    expect(mocks.previewUnlink).not.toHaveBeenCalled();
  });

  it("«عرض كـ» ⇒ مرفوض ولا تنفيذ", async () => {
    mocks.guardImpersonation.mockResolvedValue(Response.json({ error: "no" }, { status: 403 }));
    expect((await POST(post({ studentId: "s1", mode: "unlink" }))).status).toBe(403);
    expect(mocks.unlinkStudentLogin).not.toHaveBeenCalled();
  });

  it("تجاوز حدّ المعدّل ⇒ 429 بمفتاح المنفّذ", async () => {
    mocks.checkRateLimit.mockResolvedValue(false);
    expect((await POST(post({ studentId: "s1", mode: "unlink" }))).status).toBe(429);
    expect(mocks.checkRateLimit).toHaveBeenCalledWith("unlink-login:teacher:1", 20, 3600);
    expect(mocks.unlinkStudentLogin).not.toHaveBeenCalled();
  });
});

describe("POST — النجاح", () => {
  it("فكّ فقط ⇒ {ok:true} فقط، والنطاق من الجلسة، وحدث أمان واحد بلا بيان شخصي", async () => {
    const res = await POST(post({ studentId: "s1", mode: "unlink", halaqahId: 999, username: "x" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(mocks.unlinkStudentLogin).toHaveBeenCalledWith({ halaqahId: 7, studentId: "s1", mosqueId: null, target: undefined });
    expect(mocks.logSecurityEvent).toHaveBeenCalledTimes(1);
    const evt = mocks.logSecurityEvent.mock.calls[0][0];
    expect(evt).toMatchObject({ event: "student_login.unlink", actorKind: "teacher", actorId: 1 });
    expect(evt.details).toMatchObject({ halaqahId: 7, studentId: "s1", mode: "unlink", kinds: ["password"], previousSource: "teacher" });
    const text = JSON.stringify(evt).toLowerCase();
    for (const f of ["username", "email", "provider_subject", "link_username"]) expect(text).not.toContain(f);
  });

  it("فكّ ونقل مع الأوراد ⇒ يمرّر الهدف والخيار", async () => {
    mocks.unlinkStudentLogin.mockResolvedValue({ ...OK_RESULT, mode: "move", movedWards: 3, movedAttendance: 1 });
    const res = await POST(post({ studentId: "s1", mode: "move", targetStudentId: "s2", moveActivity: true }));
    expect(await res.json()).toEqual({ ok: true });
    expect(mocks.unlinkStudentLogin).toHaveBeenCalledWith({
      halaqahId: 7,
      studentId: "s1",
      mosqueId: null,
      target: { studentId: "s2", moveActivity: true },
    });
    expect(mocks.logSecurityEvent.mock.calls[0][0].details).toMatchObject({ mode: "move", targetStudentId: "s2", movedWards: 3, movedAttendance: 1 });
  });
});

describe("POST — الأخطاء", () => {
  it.each([
    ["جسم ليس JSON", "not json"],
    ["بلا studentId", { mode: "unlink" }],
    ["mode غير صالح", { studentId: "s1", mode: "x" }],
    ["move بلا هدف", { studentId: "s1", mode: "move" }],
    ["unlink مع هدف", { studentId: "s1", mode: "unlink", targetStudentId: "s2" }],
    ["unlink مع moveActivity", { studentId: "s1", mode: "unlink", moveActivity: true }],
    ["moveActivity ليس منطقياً", { studentId: "s1", mode: "move", targetStudentId: "s2", moveActivity: "yes" }],
  ])("%s ⇒ 400 ولا تنفيذ", async (_l, body) => {
    const req = typeof body === "string"
      ? new Request("http://localhost/x", { method: "POST", body })
      : post(body);
    expect((await POST(req)).status).toBe(400);
    expect(mocks.unlinkStudentLogin).not.toHaveBeenCalled();
  });

  it.each([
    ["not_found", 404, "الطالب غير موجود"],
    ["no_login", 409, "هذا الطالب ليس له حساب"],
    ["target_ineligible", 409, null],
    ["link_time_unknown", 400, null],
  ])("%s ⇒ %i بلا حدث أمان", async (reason, status, message) => {
    mocks.unlinkStudentLogin.mockResolvedValue({ ok: false, reason });
    const res = await POST(post({ studentId: "s1", mode: "move", targetStudentId: "s2", moveActivity: true }));
    expect(res.status).toBe(status);
    if (message) expect(((await res.json()) as { error: string }).error).toBe(message);
    expect(mocks.logSecurityEvent).not.toHaveBeenCalled();
  });

  it("خطأ غير متوقع ⇒ 500 عامة بلا تسريب", async () => {
    mocks.unlinkStudentLogin.mockRejectedValue(new Error("pg: secret detail"));
    const res = await POST(post({ studentId: "s1", mode: "unlink" }));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret detail");
    expect(mocks.logSecurityEvent).not.toHaveBeenCalled();
  });
});

describe("GET — المعاينة", () => {
  it("يعيد الأنواع والأهداف بنطاق الجلسة", async () => {
    const res = await GET(get("studentId=s1&target=s2"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ kinds: ["password"], linkTimeKnown: false, targets: [{ id: "s2", name: "زميل" }] });
    expect(mocks.previewUnlink).toHaveBeenCalledWith(7, "s1", "s2", null);
  });

  it("بلا studentId ⇒ 400", async () => {
    expect((await GET(get("target=s2"))).status).toBe(400);
  });

  it("not_found ⇒ 404، no_login ⇒ 409", async () => {
    mocks.previewUnlink.mockResolvedValue({ ok: false, reason: "not_found" });
    expect((await GET(get("studentId=zz"))).status).toBe(404);
    mocks.previewUnlink.mockResolvedValue({ ok: false, reason: "no_login" });
    const res = await GET(get("studentId=s1"));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "هذا الطالب ليس له حساب" });
  });
});
