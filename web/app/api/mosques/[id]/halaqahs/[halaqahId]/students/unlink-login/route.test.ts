import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  008 T033 — مسار مدير الجامع: بوابة الجامع، الحلقة من الجامع (404 موحّدة)، «عرض كـ»، حدّ المعدّل،
  وقائمة /logins بلا اسم مستخدم. كل القيم وهمية.
*/

const mocks = vi.hoisted(() => ({
  canAccessMosque: vi.fn(),
  getMosque: vi.fn(),
  getHalaqah: vi.fn(),
  currentMosqueActor: vi.fn(),
  guardImpersonation: vi.fn(),
  checkRateLimit: vi.fn(),
  unlinkStudentLogin: vi.fn(),
  previewUnlink: vi.fn(),
  listStudentLogins: vi.fn(),
  readLoginSources: vi.fn(),
  logSecurityEvent: vi.fn(),
}));

vi.mock("@/lib/mosque/access", () => ({ canAccessMosque: mocks.canAccessMosque }));
vi.mock("@/lib/mosque/admin-auth", () => ({
  unauthorized: () => Response.json({ error: "غير مصرّح" }, { status: 401 }),
}));
vi.mock("@/lib/mosque/db", () => ({ getMosque: mocks.getMosque, getHalaqah: mocks.getHalaqah }));
vi.mock("@/lib/mosque/actor", () => ({ currentMosqueActor: mocks.currentMosqueActor }));
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: mocks.guardImpersonation }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: mocks.checkRateLimit,
  rateLimited: () => Response.json({ error: "محاولات كثيرة، حاول لاحقاً" }, { status: 429 }),
}));
vi.mock("@/lib/student-login-unlink-db", () => ({
  unlinkStudentLogin: mocks.unlinkStudentLogin,
  previewUnlink: mocks.previewUnlink,
  listStudentLogins: mocks.listStudentLogins,
}));
vi.mock("@/lib/login-source-db", () => ({ readLoginSources: mocks.readLoginSources }));
vi.mock("@/lib/audit-log", () => ({ logSecurityEvent: mocks.logSecurityEvent }));
vi.mock("@/lib/dev-error-log", () => ({ logServerError: async () => {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

const unlink = await import("./route");
const logins = await import("../logins/route");

const PARAMS = (id = "5", halaqahId = "9") => ({ params: Promise.resolve({ id, halaqahId }) });
function post(body: unknown): Request {
  return new Request("http://localhost/x", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.canAccessMosque.mockResolvedValue(true);
  mocks.getMosque.mockResolvedValue({ id: 5 });
  mocks.getHalaqah.mockResolvedValue({ id: 9, mosqueId: 5 });
  mocks.currentMosqueActor.mockResolvedValue({ kind: "mosque_admin", id: 11, label: "مدير الجامع" });
  mocks.guardImpersonation.mockResolvedValue(null);
  mocks.checkRateLimit.mockResolvedValue(true);
  mocks.unlinkStudentLogin.mockResolvedValue({ ok: true, mode: "unlink", kinds: ["google"], previousSource: null, movedWards: 0, movedAttendance: 0 });
  mocks.previewUnlink.mockResolvedValue({ ok: true, kinds: ["google"], linkTimeKnown: true, targets: [] });
  mocks.listStudentLogins.mockResolvedValue([{ id: "s1", name: "طالب", kinds: ["password"], source: null }]);
  mocks.readLoginSources.mockResolvedValue(new Map([["s1", "teacher"]]));
});

describe("POST unlink-login (مدير الجامع)", () => {
  it("بلا صلاحية على الجامع ⇒ 401", async () => {
    mocks.canAccessMosque.mockResolvedValue(false);
    expect((await unlink.POST(post({ studentId: "s1", mode: "unlink" }), PARAMS())).status).toBe(401);
    expect(mocks.unlinkStudentLogin).not.toHaveBeenCalled();
  });

  it("مدير جامع آخر (canAccess=false) أو معامل غير رقمي ⇒ لا تنفيذ", async () => {
    expect((await unlink.POST(post({ studentId: "s1", mode: "unlink" }), PARAMS("abc"))).status).toBe(404);
    expect(mocks.unlinkStudentLogin).not.toHaveBeenCalled();
  });

  it("حلقة من جامع آخر أو غير موجودة ⇒ 404 متطابقة", async () => {
    mocks.getHalaqah.mockResolvedValue({ id: 9, mosqueId: 6 });
    const a = await unlink.POST(post({ studentId: "s1", mode: "unlink" }), PARAMS());
    mocks.getHalaqah.mockResolvedValue(null);
    const b = await unlink.POST(post({ studentId: "s1", mode: "unlink" }), PARAMS());
    expect([a.status, b.status]).toEqual([404, 404]);
    expect(await a.json()).toEqual(await b.json());
    expect(mocks.unlinkStudentLogin).not.toHaveBeenCalled();
  });

  it("«عرض كـ» ⇒ مرفوض", async () => {
    mocks.guardImpersonation.mockResolvedValue(Response.json({ error: "no" }, { status: 403 }));
    expect((await unlink.POST(post({ studentId: "s1", mode: "unlink" }), PARAMS())).status).toBe(403);
    expect(mocks.unlinkStudentLogin).not.toHaveBeenCalled();
  });

  it("حدّ المعدّل ⇒ 429", async () => {
    mocks.checkRateLimit.mockResolvedValue(false);
    expect((await unlink.POST(post({ studentId: "s1", mode: "unlink" }), PARAMS())).status).toBe(429);
    expect(mocks.checkRateLimit).toHaveBeenCalledWith("unlink-login:mosque_admin:11", 20, 3600);
  });

  it("نجاح ⇒ {ok:true}، والجامع يُمرَّر للدالة، والحدث بنوع المنفّذ", async () => {
    const res = await unlink.POST(post({ studentId: "s1", mode: "unlink" }), PARAMS());
    expect(await res.json()).toEqual({ ok: true });
    expect(mocks.unlinkStudentLogin).toHaveBeenCalledWith({ halaqahId: 9, studentId: "s1", mosqueId: 5, target: undefined });
    const evt = mocks.logSecurityEvent.mock.calls[0][0];
    expect(evt).toMatchObject({ event: "student_login.unlink", actorKind: "mosque_admin", actorId: 11 });
    expect(evt.details).toMatchObject({ mosqueId: 5, halaqahId: 9 });
  });

  it("المشرف العام (developer) بلا معرّف ⇒ مفتاح حدّ dev", async () => {
    mocks.currentMosqueActor.mockResolvedValue({ kind: "developer", id: null, label: "المشرف العام" });
    await unlink.POST(post({ studentId: "s1", mode: "unlink" }), PARAMS());
    expect(mocks.checkRateLimit).toHaveBeenCalledWith("unlink-login:developer:dev", 20, 3600);
  });

  it("no_login ⇒ 409", async () => {
    mocks.unlinkStudentLogin.mockResolvedValue({ ok: false, reason: "no_login" });
    expect((await unlink.POST(post({ studentId: "s1", mode: "unlink" }), PARAMS())).status).toBe(409);
  });

  it("GET معاينة بنطاق الجامع", async () => {
    const res = await unlink.GET(new Request("http://localhost/x?studentId=s1"), PARAMS());
    expect(res.status).toBe(200);
    expect(mocks.previewUnlink).toHaveBeenCalledWith(9, "s1", null, 5);
  });
});

describe("GET logins", () => {
  it("يعيد من له دخول مع المصدر وبلا اسم مستخدم", async () => {
    const res = await logins.GET(new Request("http://localhost/x"), PARAMS());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ students: [{ id: "s1", name: "طالب", kinds: ["password"], source: "teacher" }] });
  });

  it("فشل قراءة المصدر ⇒ source: null", async () => {
    mocks.readLoginSources.mockRejectedValue(new Error("x"));
    const body = (await (await logins.GET(new Request("http://localhost/x"), PARAMS())).json()) as { students: { source: unknown }[] };
    expect(body.students[0].source).toBeNull();
  });

  it("401 بلا صلاحية، و404 لحلقة جامع آخر", async () => {
    mocks.canAccessMosque.mockResolvedValue(false);
    expect((await logins.GET(new Request("http://localhost/x"), PARAMS())).status).toBe(401);
    mocks.canAccessMosque.mockResolvedValue(true);
    mocks.getHalaqah.mockResolvedValue({ id: 9, mosqueId: 6 });
    expect((await logins.GET(new Request("http://localhost/x"), PARAMS())).status).toBe(404);
    expect(mocks.listStudentLogins).not.toHaveBeenCalled();
  });
});
