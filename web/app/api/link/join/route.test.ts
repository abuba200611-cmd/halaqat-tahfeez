import { HalaqahFullError } from "@/lib/halaqah-capacity";
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  007 — POST /api/link/join (T025 + خصوصية T030). المنسِّق والطبقة السفلى محاكاة؛ القيم كلها وهمية.
*/

const registerMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/invite-match-register", () => ({ registerWithInviteMatch: registerMock }));

const dbMocks = vi.hoisted(() => ({ joinHalaqahByInviteCode: vi.fn() }));
vi.mock("@/lib/db", () => dbMocks);

const sourceMocks = vi.hoisted(() => ({ recordLoginSource: vi.fn() }));
vi.mock("@/lib/login-source-db", () => sourceMocks);

const eventMocks = vi.hoisted(() => ({ emitHalaqahEvent: vi.fn() }));
vi.mock("@/lib/webhooks-db", () => eventMocks);

const authMock = vi.hoisted(() => ({ requireLinkSecret: vi.fn() }));
vi.mock("@/lib/link-auth", () => authMock);

const notifyMocks = vi.hoisted(() => ({ notifyInviteLinked: vi.fn(), notifyInviteAmbiguous: vi.fn() }));
vi.mock("@/lib/invite-match-notify", () => notifyMocks);

const { POST } = await import("./route");

const MATCH = { phone: "0500000001", phoneOwner: "parent", secondPhone: "0500000002", birthYear: "2012" };
const BASE = { inviteCode: "code123", studentName: "طالب اختباري", linkUsername: "test.user" };

function req(body: unknown): Request {
  return new Request("http://localhost/api/link/join", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-link-secret": "s" },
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
  delete process.env.INVITE_MATCH_DISABLED;
  authMock.requireLinkSecret.mockResolvedValue(null);
  dbMocks.joinHalaqahByInviteCode.mockResolvedValue({ teacherId: 7, studentId: "old1" });
  sourceMocks.recordLoginSource.mockResolvedValue(undefined);
  registerMock.mockResolvedValue(created());
});

describe("السرّ والحقول الأساسية", () => {
  it("سرّ خاطئ ⇒ ردّ requireLinkSecret كما اليوم (401)", async () => {
    authMock.requireLinkSecret.mockResolvedValue(Response.json({ error: "x" }, { status: 401 }));
    const res = await POST(req({ ...BASE, match: MATCH }));
    expect(res.status).toBe(401);
    expect(registerMock).not.toHaveBeenCalled();
    expect(dbMocks.joinHalaqahByInviteCode).not.toHaveBeenCalled();
  });

  it("حقول أساسية ناقصة ⇒ 400 بيانات ناقصة", async () => {
    const res = await POST(req({ ...BASE, linkUsername: "" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "بيانات ناقصة" });
  });
});

describe("بلا match (السلوك القديم)", () => {
  it("يستدعي joinHalaqahByInviteCode ويسجّل مصدر self ويصدر student.created", async () => {
    const res = await POST(req(BASE));
    expect(await res.json()).toEqual({ ok: true });
    expect(dbMocks.joinHalaqahByInviteCode).toHaveBeenCalledWith("code123", "طالب اختباري", "test.user");
    expect(registerMock).not.toHaveBeenCalled();
    expect(sourceMocks.recordLoginSource).toHaveBeenCalledWith(7, "old1", "self");
    expect(eventMocks.emitHalaqahEvent.mock.calls[0].slice(0, 2)).toEqual([7, "student.created"]);
  });

  it("فشل تسجيل المصدر لا يغيّر الرد", async () => {
    sourceMocks.recordLoginSource.mockRejectedValue(new Error("x"));
    expect((await POST(req(BASE))).status).toBe(200);
  });

  it("حلقة مكتملة ⇒ 409 برسالة التواصل مع المشرف وبلا حدث", async () => {
    dbMocks.joinHalaqahByInviteCode.mockRejectedValue(new HalaqahFullError());
    const res = await POST(req(BASE));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain("تواصل مع مشرف الحلقة");
  });

  it("رمز خاطئ ⇒ 404 كما اليوم", async () => {
    dbMocks.joinHalaqahByInviteCode.mockResolvedValue(null);
    const res = await POST(req(BASE));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "رمز الدعوة غير صحيح" });
  });

  it("اسم مستخدم قديم غير لاتيني يبقى مقبولاً بلا match (لا كسر لـtasjeel القديم)", async () => {
    const res = await POST(req({ ...BASE, linkUsername: "طالب1" }));
    expect(res.status).toBe(200);
  });

  it("علم التعطيل مع match ⇒ المسار القديم", async () => {
    process.env.INVITE_MATCH_DISABLED = "1";
    await POST(req({ ...BASE, match: MATCH }));
    expect(registerMock).not.toHaveBeenCalled();
    expect(dbMocks.joinHalaqahByInviteCode).toHaveBeenCalledTimes(1);
  });
});

describe("مع match", () => {
  it("صالح ⇒ المنسِّق بمسار link ومرفق الربط والـIP المقصوص", async () => {
    const longIp = "203.0.113.7" + "x".repeat(100);
    const res = await POST(req({ ...BASE, match: MATCH, clientIp: `  ${longIp}  ` }));
    expect(await res.json()).toEqual({ ok: true });
    const arg = registerMock.mock.calls[0][0];
    expect(arg).toMatchObject({
      inviteCode: "code123",
      studentName: "طالب اختباري",
      path: "link",
      attach: { kind: "link", linkUsername: "test.user" },
    });
    expect(arg.ip).toBe(longIp.slice(0, 64));
    expect(arg.match).toMatchObject({ phoneDigits: "0500000001", phoneOwner: "parent", secondPhoneDigits: "0500000002", birthYear: 2012 });
    expect(dbMocks.joinHalaqahByInviteCode).not.toHaveBeenCalled();
  });

  it("بلا clientIp ⇒ ip:null", async () => {
    await POST(req({ ...BASE, match: MATCH }));
    expect(registerMock.mock.calls[0][0].ip).toBeNull();
  });

  it.each([
    ["phoneOwner ناقص", { ...MATCH, phoneOwner: undefined }],
    ["جوال ناقص", { ...MATCH, phone: "" }],
    ["سنة غير صالحة", { ...MATCH, birthYear: "xx" }],
    ["match ليس كائناً", "text"],
  ])("match غير صالح (%s) ⇒ 400 ولا منسِّق", async (_l, match) => {
    const res = await POST(req({ ...BASE, match }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "بيانات المطابقة غير صحيحة" });
    expect(registerMock).not.toHaveBeenCalled();
  });

  it.each([["Test.User"], ["طالب123"], ["ab"], ["a".repeat(41)], [" test.user"], ["٣٣٣abc"]])(
    "linkUsername %j غير صالح ⇒ 400 برسالة الاسم، بلا تحويل",
    async (name) => {
      const res = await POST(req({ ...BASE, linkUsername: name, match: MATCH }));
      expect(res.status).toBe(400);
      expect((await res.json()).error).toContain("اسم المستخدم");
      expect(registerMock).not.toHaveBeenCalled();
    },
  );

  it("اسم مكرر (يعيده المنسِّق) ⇒ 409", async () => {
    registerMock.mockResolvedValue({ status: "username_taken" });
    const res = await POST(req({ ...BASE, match: MATCH }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "اسم المستخدم مستخدم من قبل" });
    expect(eventMocks.emitHalaqahEvent).not.toHaveBeenCalled();
  });

  it("rate_limited ⇒ 429 + Retry-After", async () => {
    registerMock.mockResolvedValue({ status: "rate_limited" });
    const res = await POST(req({ ...BASE, match: MATCH }));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("3600");
  });

  it("bad_code ⇒ 404", async () => {
    registerMock.mockResolvedValue({ status: "bad_code" });
    expect((await POST(req({ ...BASE, match: MATCH }))).status).toBe(404);
  });

  it("إشعار المعلّم: ربط ⇒ notifyInviteLinked باسم السجل، التباس ⇒ notifyInviteAmbiguous، إنشاء عادي ⇒ لا إشعار (T036)", async () => {
    registerMock.mockResolvedValue(linked());
    await POST(req({ ...BASE, match: MATCH }));
    expect(notifyMocks.notifyInviteLinked).toHaveBeenCalledWith(7, "سجل اختباري");
    expect(notifyMocks.notifyInviteAmbiguous).not.toHaveBeenCalled();

    vi.clearAllMocks();
    registerMock.mockResolvedValue(created({ ambiguous: true }));
    await POST(req({ ...BASE, match: MATCH }));
    expect(notifyMocks.notifyInviteAmbiguous).toHaveBeenCalledWith(7);
    expect(notifyMocks.notifyInviteLinked).not.toHaveBeenCalled();

    vi.clearAllMocks();
    registerMock.mockResolvedValue(created());
    await POST(req({ ...BASE, match: MATCH }));
    expect(notifyMocks.notifyInviteLinked).not.toHaveBeenCalled();
    expect(notifyMocks.notifyInviteAmbiguous).not.toHaveBeenCalled();
  });

  it("student.created عند الإنشاء فقط", async () => {
    await POST(req({ ...BASE, match: MATCH }));
    expect(eventMocks.emitHalaqahEvent).toHaveBeenCalledTimes(1);
    eventMocks.emitHalaqahEvent.mockClear();
    registerMock.mockResolvedValue(linked());
    await POST(req({ ...BASE, match: MATCH }));
    expect(eventMocks.emitHalaqahEvent).not.toHaveBeenCalled();
  });
});

describe("الخصوصية: ردود متطابقة (FR-013/FR-014، SC-003)", () => {
  async function snapshot(result: unknown) {
    registerMock.mockResolvedValue(result);
    const res = await POST(req({ ...BASE, match: MATCH }));
    return { status: res.status, body: await res.text(), headers: Object.fromEntries(res.headers.entries()) };
  }

  it("ربط وإنشاء وبلا تطابق والتباس ⇒ متطابقة تماماً ولا تحوي بيانات", async () => {
    const shots = [];
    for (const r of [linked(), created(), created({ ambiguous: true })]) shots.push(await snapshot(r));
    for (const shot of shots) expect(shot).toEqual(shots[0]);
    expect(shots[0].body).toBe(JSON.stringify({ ok: true }));
    const text = shots[0].body + JSON.stringify(shots[0].headers);
    for (const secret of ["rec1", "new1", "سجل اختباري", "0500000001", "2012", "candidates", "studentId"]) {
      expect(text).not.toContain(secret);
    }
  });
});
