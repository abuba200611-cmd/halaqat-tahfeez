import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  007 — مسار إكمال دعوة Google (T021 + خصوصية T030). المنسِّق محاكى؛ الأسماء والأرقام وهمية.
*/

const registerMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/invite-match-register", () => ({ registerWithInviteMatch: registerMock }));

const dbMocks = vi.hoisted(() => ({ checkInviteRateLimit: vi.fn(), recordFailedInviteAttempt: vi.fn() }));
vi.mock("@/lib/db", () => dbMocks);

const authMocks = vi.hoisted(() => ({ setStudentSessionCookie: vi.fn() }));
vi.mock("@/lib/auth", () => authMocks);

const activityMocks = vi.hoisted(() => ({ recordLogin: vi.fn() }));
vi.mock("@/lib/activity", () => activityMocks);

const eventMocks = vi.hoisted(() => ({ emitHalaqahEvent: vi.fn() }));
vi.mock("@/lib/webhooks-db", () => eventMocks);

const consentMocks = vi.hoisted(() => ({ recordPrivacyConsent: vi.fn() }));
vi.mock("@/lib/privacy-consent", () => consentMocks);

const cookieMocks = vi.hoisted(() => ({
  readStudentGooglePendingCookie: vi.fn(),
  clearStudentGooglePendingCookie: vi.fn(),
}));
vi.mock("@/lib/student-google-auth", () => cookieMocks);

const ipMock = vi.hoisted(() => ({ value: "198.51.100.5" }));
vi.mock("@/lib/client-ip", () => ({ clientIp: () => ipMock.value }));
vi.mock("@/lib/dev-error-log", () => ({ logServerError: async () => {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

const notifyMocks = vi.hoisted(() => ({ notifyInviteLinked: vi.fn(), notifyInviteAmbiguous: vi.fn() }));
vi.mock("@/lib/invite-match-notify", () => notifyMocks);

const { POST } = await import("./route");

const GOOD = {
  studentName: "طالب اختباري",
  inviteCode: "code123",
  privacyConsent: true,
  username: "test.user",
  phone: "0500000001",
  phoneOwner: "parent",
  secondPhone: "0500000002",
  birthYear: "2012",
};

function req(body: unknown): Request {
  return new Request("http://localhost/api/student-auth/google/complete-invite", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function created(over: Record<string, unknown> = {}) {
  return { status: "ok", halaqahId: 7, studentId: "new1", outcome: "created", ambiguous: false, ...over };
}
function linked() {
  return { status: "ok", halaqahId: 7, studentId: "rec1", outcome: "linked", ambiguous: false, recordName: "سجل اختباري" };
}

beforeEach(() => {
  vi.clearAllMocks();
  ipMock.value = "198.51.100.5";
  cookieMocks.readStudentGooglePendingCookie.mockResolvedValue({ sub: "sub-1", email: "a@example.test" });
  cookieMocks.clearStudentGooglePendingCookie.mockResolvedValue(undefined);
  dbMocks.checkInviteRateLimit.mockResolvedValue(true);
  registerMock.mockResolvedValue(created());
});

describe("التحقق من المدخلات", () => {
  it.each([
    ["الجوال ناقص", { phone: "" }],
    ["الجوال غير صالح", { phone: "12" }],
    ["phoneOwner ناقص", { phoneOwner: undefined }],
    ["اسم المستخدم غير لاتيني", { username: "طالب" }],
    ["اسم المستخدم ناقص", { username: undefined }],
    ["سنة غير صالحة", { birthYear: "abcd" }],
  ])("%s ⇒ 400 ولا تسجيل", async (_label, over) => {
    const res = await POST(req({ ...GOOD, ...over }));
    expect(res.status).toBe(400);
    expect(registerMock).not.toHaveBeenCalled();
    expect(dbMocks.recordFailedInviteAttempt).not.toHaveBeenCalled();
  });

  it("الكوكي المعلّقة تُمسَح قبل أي تفرّع (حتى عند 400)", async () => {
    await POST(req({ ...GOOD, phone: "" }));
    expect(cookieMocks.clearStudentGooglePendingCookie).toHaveBeenCalledTimes(1);
  });
});

describe("النتائج", () => {
  it("اسم مستخدم مكرر ⇒ 409", async () => {
    registerMock.mockResolvedValue({ status: "username_taken" });
    const res = await POST(req({ ...GOOD, username: "Test.User" }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "اسم المستخدم مستخدم من قبل" });
    expect(sessionCalls()).toBe(0);
  });

  it("ربط ⇒ ok + جلسة على معرّف السجل المربوط + إقرار بالمعرّف نفسه + لا student.created", async () => {
    registerMock.mockResolvedValue(linked());
    const res = await POST(req(GOOD));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(authMocks.setStudentSessionCookie).toHaveBeenCalledWith(7, "rec1");
    expect(consentMocks.recordPrivacyConsent).toHaveBeenCalledWith("student", "7:rec1", "198.51.100.5");
    expect(activityMocks.recordLogin).toHaveBeenCalledWith({ role: "student", halaqahId: 7, studentId: "rec1" });
    expect(eventMocks.emitHalaqahEvent).not.toHaveBeenCalled();
  });

  it("إشعار المعلّم: ربط ⇒ notifyInviteLinked باسم السجل فقط، التباس ⇒ notifyInviteAmbiguous، إنشاء عادي ⇒ لا إشعار (T036)", async () => {
    registerMock.mockResolvedValue(linked());
    await POST(req(GOOD));
    expect(notifyMocks.notifyInviteLinked).toHaveBeenCalledWith(7, "سجل اختباري");
    expect(notifyMocks.notifyInviteAmbiguous).not.toHaveBeenCalled();

    vi.clearAllMocks();
    registerMock.mockResolvedValue(created({ ambiguous: true }));
    await POST(req(GOOD));
    expect(notifyMocks.notifyInviteAmbiguous).toHaveBeenCalledWith(7);
    expect(notifyMocks.notifyInviteLinked).not.toHaveBeenCalled();

    vi.clearAllMocks();
    registerMock.mockResolvedValue(created());
    await POST(req(GOOD));
    expect(notifyMocks.notifyInviteLinked).not.toHaveBeenCalled();
    expect(notifyMocks.notifyInviteAmbiguous).not.toHaveBeenCalled();
  });

  it("إنشاء ⇒ ok + student.created مرة واحدة", async () => {
    const res = await POST(req(GOOD));
    expect(await res.json()).toEqual({ ok: true });
    expect(eventMocks.emitHalaqahEvent).toHaveBeenCalledTimes(1);
    expect(eventMocks.emitHalaqahEvent.mock.calls[0].slice(0, 2)).toEqual([7, "student.created"]);
    expect(authMocks.setStudentSessionCookie).toHaveBeenCalledWith(7, "new1");
    expect(consentMocks.recordPrivacyConsent).toHaveBeenCalledWith("student", "7:new1", "198.51.100.5");
  });

  it("يمرّر للمنسِّق: المدخلات المحلّلة ومسار google والـIP والمرفق", async () => {
    await POST(req(GOOD));
    const arg = registerMock.mock.calls[0][0];
    expect(arg).toMatchObject({
      inviteCode: "code123",
      studentName: "طالب اختباري",
      path: "google",
      ip: "198.51.100.5",
      attach: { kind: "google", providerSubject: "sub-1", providerEmail: "a@example.test" },
    });
    expect(arg.match).toMatchObject({ phoneDigits: "0500000001", phoneOwner: "parent", birthYear: 2012, username: "test.user" });
  });

  it("بلا عنوان معروف (unknown) ⇒ ip:null", async () => {
    ipMock.value = "unknown";
    await POST(req(GOOD));
    expect(registerMock.mock.calls[0][0].ip).toBeNull();
  });

  it("rate_limited ⇒ 429 + Retry-After ولا جلسة", async () => {
    registerMock.mockResolvedValue({ status: "rate_limited" });
    const res = await POST(req(GOOD));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("3600");
    expect(sessionCalls()).toBe(0);
  });

  it("bad_code ⇒ 404 ويُحتسب على حدّ رمز الدعوة كما اليوم", async () => {
    registerMock.mockResolvedValue({ status: "bad_code" });
    const res = await POST(req(GOOD));
    expect(res.status).toBe(404);
    expect(dbMocks.recordFailedInviteAttempt).toHaveBeenCalledWith("198.51.100.5", "student-auth/google/complete-invite");
  });

  it("bad_code بعد تجاوز الحدّ ⇒ 429", async () => {
    registerMock.mockResolvedValue({ status: "bad_code" });
    dbMocks.checkInviteRateLimit.mockResolvedValue(false);
    expect((await POST(req(GOOD))).status).toBe(429);
  });

  it("خطأ غير متوقع ⇒ 500 عام (errorResponse) ويُحتسب على الحدّ", async () => {
    registerMock.mockRejectedValue(new Error("db down"));
    const res = await POST(req(GOOD));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("db down");
    expect(dbMocks.recordFailedInviteAttempt).toHaveBeenCalled();
  });

  it("بلا كوكي معلّقة ⇒ 401، وبلا إقرار ⇒ 400", async () => {
    cookieMocks.readStudentGooglePendingCookie.mockResolvedValue(null);
    expect((await POST(req(GOOD))).status).toBe(401);
    cookieMocks.readStudentGooglePendingCookie.mockResolvedValue({ sub: "s", email: "e@example.test" });
    expect((await POST(req({ ...GOOD, privacyConsent: false }))).status).toBe(400);
  });
});

describe("الخصوصية: ردود متطابقة (FR-013/FR-014، SC-003)", () => {
  async function snapshot(result: unknown) {
    registerMock.mockResolvedValue(result);
    const res = await POST(req(GOOD));
    return { status: res.status, body: await res.text(), headers: Object.fromEntries(res.headers.entries()) };
  }

  it("ربط وإنشاء وبلا تطابق والتباس ⇒ جسم وترويسات متطابقة تماماً", async () => {
    const results = [linked(), created(), created({ ambiguous: false }), created({ ambiguous: true })];
    const shots = [];
    for (const r of results) shots.push(await snapshot(r));
    for (const shot of shots) expect(shot).toEqual(shots[0]);
    expect(shots[0].body).toBe(JSON.stringify({ ok: true }));
  });

  it("الرد لا يحوي studentId ولا اسماً ولا جوالاً ولا سنة ولا عدداً", async () => {
    const shot = await snapshot(linked());
    const text = shot.body + JSON.stringify(shot.headers);
    for (const secret of ["rec1", "new1", "سجل اختباري", "طالب اختباري", "0500000001", "2012", "candidates", "studentId"]) {
      expect(text).not.toContain(secret);
    }
  });
});

function sessionCalls(): number {
  return authMocks.setStudentSessionCookie.mock.calls.length;
}
