import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  007 — POST /api/student-account-link/complete: تسجيل المصدر «teacher» عند نجاح استهلاك رمز المعلّم (T039/T040)
  ورسالة «لديه حساب» عند وجود أي دخول (T047). القيم وهمية.
*/

const mocks = vi.hoisted(() => ({
  consumeStudentGoogleLinkToken: vi.fn(),
  checkStudentLinkRateLimit: vi.fn(),
  setStudentSessionCookie: vi.fn(),
  recordLogin: vi.fn(),
  readPending: vi.fn(),
  clearPending: vi.fn(),
  recordLoginSource: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  consumeStudentGoogleLinkToken: mocks.consumeStudentGoogleLinkToken,
  checkStudentLinkRateLimit: mocks.checkStudentLinkRateLimit,
}));
vi.mock("@/lib/auth", () => ({ setStudentSessionCookie: mocks.setStudentSessionCookie }));
vi.mock("@/lib/activity", () => ({ recordLogin: mocks.recordLogin }));
vi.mock("@/lib/student-google-auth", () => ({
  readStudentGoogleLinkPendingCookie: mocks.readPending,
  clearStudentGoogleLinkPendingCookie: mocks.clearPending,
}));
vi.mock("@/lib/login-source-db", () => ({ recordLoginSource: mocks.recordLoginSource }));

const { POST } = await import("./route");

function req(body: unknown = { linkCode: "raw-code" }): Request {
  return new Request("http://localhost/api/student-account-link/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.9" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.checkStudentLinkRateLimit.mockResolvedValue(true);
  mocks.readPending.mockResolvedValue({ sub: "sub-1", email: "a@example.test" });
  mocks.consumeStudentGoogleLinkToken.mockResolvedValue({ ok: true, halaqahId: 7, studentId: "s1" });
  mocks.recordLoginSource.mockResolvedValue(undefined);
});

describe("نجاح الاستهلاك", () => {
  it("يسجّل المصدر teacher ثم يفتح الجلسة", async () => {
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(mocks.recordLoginSource).toHaveBeenCalledWith(7, "s1", "teacher");
    expect(mocks.setStudentSessionCookie).toHaveBeenCalledWith(7, "s1");
  });

  it("فشل تسجيل المصدر لا يغيّر الرد ولا يمنع الجلسة", async () => {
    mocks.recordLoginSource.mockRejectedValue(new Error("boom"));
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(mocks.setStudentSessionCookie).toHaveBeenCalledWith(7, "s1");
  });
});

describe("فشل الاستهلاك", () => {
  it("لا تسجيل مصدر ولا جلسة", async () => {
    mocks.consumeStudentGoogleLinkToken.mockResolvedValue({ ok: false, reason: "invalid_token" });
    const res = await POST(req());
    expect(res.status).toBe(400);
    expect(mocks.recordLoginSource).not.toHaveBeenCalled();
    expect(mocks.setStudentSessionCookie).not.toHaveBeenCalled();
  });

  it("student_already_linked ⇒ رسالة «لهذا الطالب حساب دخول بالفعل»", async () => {
    mocks.consumeStudentGoogleLinkToken.mockResolvedValue({ ok: false, reason: "student_already_linked" });
    const res = await POST(req());
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe(
      "لهذا الطالب حساب دخول بالفعل — اطلب من معلّمك المشرف إعادة التعيين",
    );
    expect(mocks.recordLoginSource).not.toHaveBeenCalled();
  });

  it("sub_already_linked: الرسالة كما هي", async () => {
    mocks.consumeStudentGoogleLinkToken.mockResolvedValue({ ok: false, reason: "sub_already_linked" });
    const res = await POST(req());
    expect(((await res.json()) as { error: string }).error).toBe("حساب جوجل هذا مرتبط بطالب آخر بالفعل");
  });
});
