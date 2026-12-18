import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  M5 — اختبار الدخول الموحّد /api/login:
  - الترتيب الثابت: معلّم ← مدير جامع ← ولي أمر (الطالب خارج المسار عمداً).
  - لا عدّ للحسابات: كل فشل (غير موجود / كلمة خاطئة / معلّم موقوف بكلمة
    صحيحة) يرجع الرسالة والحالة نفسيهما حرفياً.
*/

vi.mock("@/lib/db", () => ({
  findTeacherByUsername: vi.fn(),
  checkLoginRateLimit: vi.fn(),
  recordFailedLoginAttempt: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({
  verifyPassword: vi.fn((password: string, stored: string) => password === stored),
  setSessionCookie: vi.fn(),
  hasUsablePassword: (stored: string) => stored !== "google-only",
  GOOGLE_ONLY_MESSAGE: "حسابك مربوط بجوجل",
  LOGIN_DUMMY_PASSWORD_HASH: "dummy-hash",
}));
vi.mock("@/lib/parent-db", () => ({
  findParentByIdentifier: vi.fn(),
  needsConsent: vi.fn(),
}));
vi.mock("@/lib/parent-login-session", () => ({
  establishParentSessionAfterLogin: vi.fn(async () => null),
}));
vi.mock("@/lib/parent-auth", () => ({ setParentSessionCookie: vi.fn() }));
vi.mock("@/lib/mosque/db", () => ({ findMosqueAdminByUsername: vi.fn() }));
vi.mock("@/lib/mosque-auth", () => ({ setMosqueAdminSessionCookie: vi.fn() }));
vi.mock("@/lib/mosque-registration-db", () => ({ loginRequestStatus: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/rate-limit", () => ({
  peekRateLimit: vi.fn().mockResolvedValue(true),
  rateLimited: () => Response.json({ error: "محاولات كثيرة" }, { status: 429 }),
  recordRateLimitHit: vi.fn(),
}));
vi.mock("@/lib/privacy-consent", () => ({ recordPrivacyConsent: vi.fn() }));

import { POST as unifiedLogin } from "@/app/api/login/route";
import { setSessionCookie, verifyPassword } from "@/lib/auth";
import { checkLoginRateLimit, findTeacherByUsername } from "@/lib/db";
import { setParentSessionCookie } from "@/lib/parent-auth";
import { findParentByIdentifier } from "@/lib/parent-db";
import { establishParentSessionAfterLogin } from "@/lib/parent-login-session";
import { setMosqueAdminSessionCookie } from "@/lib/mosque-auth";
import { findMosqueAdminByUsername } from "@/lib/mosque/db";
import { loginRequestStatus } from "@/lib/mosque-registration-db";

const TEACHER = {
  id: 7,
  username: "a@x.com",
  passwordHash: "secret",
  teacherName: "أحمد",
  halaqahId: 3,
  halaqahName: "حلقة الفجر",
  role: "supervisor" as const,
  emailVerified: true,
  sessionVersion: 0,
  deactivatedAt: null as string | null,
};

const PARENT = { id: 9, email: "a@x.com", name: "ولي", sessionVersion: 0, passwordHash: "secret" };
const ADMIN = { id: 4, mosqueId: 11, username: "admin11", passwordHash: "secret" };

function call(identifier: string, password: string, extra: Record<string, unknown> = {}) {
  return unifiedLogin(new Request("http://localhost/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password, ...extra }),
  }));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(findTeacherByUsername).mockResolvedValue(null);
  vi.mocked(findMosqueAdminByUsername).mockResolvedValue(null);
  vi.mocked(findParentByIdentifier).mockResolvedValue(null);
  vi.mocked(checkLoginRateLimit).mockResolvedValue(true);
  vi.mocked(loginRequestStatus).mockResolvedValue(null);
  vi.mocked(establishParentSessionAfterLogin).mockResolvedValue(null);
});

describe("الترتيب الثابت للأنواع", () => {
  it("معلّم متطابق أولاً: كوكي المعلّم ووجهة القشرة", async () => {
    vi.mocked(findTeacherByUsername).mockResolvedValue({ ...TEACHER });
    const res = await call("A@X.COM", "secret");
    const data = (await res.json()) as { kind?: string; redirect?: string };

    expect(res.status).toBe(200);
    expect(data.kind).toBe("teacher");
    expect(data.redirect).toBe("/");
    expect(setSessionCookie).toHaveBeenCalledWith(7);
    expect(findTeacherByUsername).toHaveBeenCalledWith("a@x.com");
  });

  it("كلمة المعلّم خاطئة والولي متطابق بنفس البريد: تُضبط جلسة الولي", async () => {
    vi.mocked(findTeacherByUsername).mockResolvedValue({ ...TEACHER, passwordHash: "غيره" });
    vi.mocked(findParentByIdentifier).mockResolvedValue({ ...PARENT });
    const res = await call("a@x.com", "secret");
    const data = (await res.json()) as { kind?: string };

    expect(res.status).toBe(200);
    expect(data.kind).toBe("parent");
    expect(establishParentSessionAfterLogin).toHaveBeenCalledWith(
      expect.objectContaining({ parentId: 9, via: "unified" }),
    );
    expect(setSessionCookie).not.toHaveBeenCalled();
  });

  it("مدير الجامع يُطابق قبل الولي عندما لا يوجد معلّم", async () => {
    vi.mocked(findMosqueAdminByUsername).mockResolvedValue({ ...ADMIN });
    const res = await call("admin11", "secret");
    const data = (await res.json()) as { kind?: string; redirect?: string };

    expect(res.status).toBe(200);
    expect(data.kind).toBe("mosque_admin");
    expect(data.redirect).toBe("/mosque/11");
    expect(setMosqueAdminSessionCookie).toHaveBeenCalledWith(4);
  });

  it("معرّف ليس بريداً: يُبحث عن ولي باسم الدخول", async () => {
    await call("someuser", "secret");
    expect(findParentByIdentifier).toHaveBeenCalledWith({ kind: "username", value: "someuser" });
  });

  it("اسم دخول غير موجود وكلمة خاطئة لولي موجود: نفس الحالة والجسم", async () => {
    vi.mocked(findParentByIdentifier).mockResolvedValue(null);
    const unknown = await call("unknownuser", "wrong-pass");

    vi.mocked(findParentByIdentifier).mockResolvedValue({
      id: 19,
      email: "abu.talib@parent.invalid",
      name: "ولي",
      sessionVersion: 0,
      passwordHash: "not-the-password",
    });
    const wrong = await call("abu.talib", "wrong-pass");

    expect(unknown.status).toBe(wrong.status);
    expect(await unknown.json()).toEqual(await wrong.json());
    expect(verifyPassword).toHaveBeenCalledWith("wrong-pass", "dummy-hash");
  });
});

describe("لا حساب بالمعرّف — رسالة صريحة (قرار المالك) تحوّل لإنشاء حساب", () => {
  it("لا معلّم ولا مدير جامع ولا ولي: 404 + no_account", async () => {
    const res = await call("nobody@x.com", "secret");
    const data = (await res.json()) as { error: string; code: string; email: string };

    expect(res.status).toBe(404);
    expect(data.code).toBe("no_account");
    expect(data.error).toBe("ما عندك حساب بهذا البريد");
    expect(data.email).toBe("nobody@x.com");
    expect(setSessionCookie).not.toHaveBeenCalled();
  });
});

describe("حساب موجود — كل فشل بكلمة خاطئة/إيقاف ردٌّ واحد", () => {
  it("معلّم حسابه بجوجل فقط: رسالة توجّهه لزر جوجل بدل «غير صحيحة»", async () => {
    vi.mocked(findTeacherByUsername).mockResolvedValue({ ...TEACHER, passwordHash: "google-only" });
    const res = await call("a@x.com", "anything");
    const data = (await res.json()) as { code?: string };
    expect(res.status).toBe(401);
    expect(data.code).toBe("google_only");
    expect(setSessionCookie).not.toHaveBeenCalled();
  });

  it("نفس الرسالة والحالة للفشل بأي سبب", async () => {
    vi.mocked(findTeacherByUsername).mockResolvedValue({ ...TEACHER, passwordHash: "غيره" });
    const wrongPassword = await call("a@x.com", "wrong");

    vi.mocked(findTeacherByUsername).mockResolvedValue(null);
    vi.mocked(findParentByIdentifier).mockResolvedValue({ ...PARENT, passwordHash: "غيره" });
    const wrongParent = await call("a@x.com", "wrong");

    vi.mocked(findParentByIdentifier).mockResolvedValue(null);
    vi.mocked(findTeacherByUsername).mockResolvedValue({ ...TEACHER, deactivatedAt: "2026-10-01" });
    const deactivated = await call("a@x.com", "secret");

    for (const res of [wrongPassword, wrongParent, deactivated]) {
      expect(res.status).toBe(401);
    }
    const [b1, b2, b3] = await Promise.all([wrongPassword.json(), wrongParent.json(), deactivated.json()]);
    expect(b1).toEqual(b2);
    expect(b1).toEqual(b3);
    expect(setSessionCookie).not.toHaveBeenCalled();
  });

  it("تجاوز حدّ المحاولات بالـIP = 429 قبل أي بحث", async () => {
    vi.mocked(checkLoginRateLimit).mockResolvedValue(false);
    const res = await call("a@x.com", "secret");
    expect(res.status).toBe(429);
    expect(findTeacherByUsername).not.toHaveBeenCalled();
  });
});

describe("طلب تسجيل جامع معلّق أو مرفوض", () => {
  it("معلّق: 403 برسالة «قيد المراجعة» لا الخطأ العام", async () => {
    vi.mocked(loginRequestStatus).mockResolvedValue({ status: "pending", reason: null });
    const res = await call("noor", "secret123");
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("registration_pending");
    expect(body.error).toBe("طلب تسجيل جامعك قيد المراجعة");
  });

  it("مرفوض: الرسالة تحمل السبب", async () => {
    vi.mocked(loginRequestStatus).mockResolvedValue({ status: "rejected", reason: "بيانات ناقصة" });
    const body = await (await call("noor", "secret123")).json();
    expect(body.code).toBe("registration_rejected");
    expect(body.error).toContain("بيانات ناقصة");
  });
});

describe("ولي الأمر — إقرار الخصوصية والبريد الوهمي (009)", () => {
  const USER_PARENT = { ...PARENT, email: "abu.talib@parent.invalid" };

  it("409 consent_required بلا كوكي؛ ثم قبول عبر privacyConsent", async () => {
    vi.mocked(findParentByIdentifier).mockResolvedValue(USER_PARENT);
    vi.mocked(establishParentSessionAfterLogin)
      .mockResolvedValueOnce(Response.json({ code: "consent_required" }, { status: 409 }))
      .mockResolvedValueOnce(null);

    const blocked = await call("abu.talib", "secret");
    expect(blocked.status).toBe(409);
    expect(((await blocked.json()) as { code: string }).code).toBe("consent_required");
    expect(setParentSessionCookie).not.toHaveBeenCalled();

    const ok = await call("abu.talib", "secret", { privacyConsent: true });
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { kind: string }).kind).toBe("parent");
  });

  it("ولي سجّل بنفسه: لا يمرّ على إقرار إضافي في المساعد المشترك", async () => {
    vi.mocked(findParentByIdentifier).mockResolvedValue(PARENT);
    const res = await call("a@x.com", "secret");
    expect(res.status).toBe(200);
    expect(establishParentSessionAfterLogin).toHaveBeenCalled();
  });

  it("بريد وهمي: نفس الرد مع أو بلا حساب (لا no_account)", async () => {
    const ghost = await call("ghost@parent.invalid", "x");
    vi.mocked(findParentByIdentifier).mockResolvedValue(USER_PARENT);
    const existing = await call("abu.talib@parent.invalid", "wrong");
    expect(ghost.status).toBe(401);
    expect(existing.status).toBe(401);
    expect(await ghost.json()).toEqual(await existing.json());
    expect(findParentByIdentifier).not.toHaveBeenCalled();
  });
});
