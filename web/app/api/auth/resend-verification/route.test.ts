import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(),
  createEmailVerification: vi.fn(),
  sendMail: vi.fn(),
  checkRateLimit: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  currentTeacher: mocks.currentTeacher,
  unauthorized: () => Response.json({ error: "غير مصرّح" }, { status: 401 }),
}));
vi.mock("@/lib/db", () => ({ createEmailVerification: mocks.createEmailVerification }));
vi.mock("@/lib/mail", () => ({ sendMail: mocks.sendMail }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: mocks.checkRateLimit,
  rateLimited: () => Response.json({ error: "محاولات كثيرة، حاول لاحقاً" }, { status: 429 }),
}));

const { POST } = await import("./route");
const req = () => new Request("http://localhost/api/auth/resend-verification", { method: "POST" });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.currentTeacher.mockResolvedValue({ id: 9, username: "t@x.com", emailVerified: false });
  mocks.createEmailVerification.mockResolvedValue("tok");
  mocks.checkRateLimit.mockResolvedValue(true);
});

describe("POST /api/auth/resend-verification", () => {
  it("يحسب الحدّ لكل معلّم: ٣ بالساعة ويرسل البريد", async () => {
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(mocks.checkRateLimit).toHaveBeenCalledWith("resend-verification:9", 3, 3600);
    expect(mocks.sendMail).toHaveBeenCalledTimes(1);
  });

  it("تجاوز الحدّ: 429 بلا إنشاء رمز ولا بريد", async () => {
    mocks.checkRateLimit.mockResolvedValue(false);
    const res = await POST(req());
    expect(res.status).toBe(429);
    expect(mocks.createEmailVerification).not.toHaveBeenCalled();
    expect(mocks.sendMail).not.toHaveBeenCalled();
  });

  it("بريد مؤكَّد سلفاً: ok بلا استهلاك حدّ", async () => {
    mocks.currentTeacher.mockResolvedValue({ id: 9, username: "t@x.com", emailVerified: true });
    expect((await POST(req())).status).toBe(200);
    expect(mocks.checkRateLimit).not.toHaveBeenCalled();
  });

  it("بلا جلسة: 401", async () => {
    mocks.currentTeacher.mockResolvedValue(null);
    expect((await POST(req())).status).toBe(401);
  });
});
