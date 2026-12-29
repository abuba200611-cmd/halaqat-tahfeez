import { HalaqahFullError } from "./halaqah-capacity";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseMatchInput, type MatchInput } from "./invite-match-input";
import type { MatchCandidate } from "./invite-match";
import { nameTokens } from "./invite-match-name";

/*
  007 — منسِّق الربط (registerWithInviteMatch) بمحاكاة طبقتَي DB وسجل الأمان.
  المطابِق نفسه حقيقي (نقي). الأسماء والأرقام والسنوات وهمية بالكامل.
*/

const dbMocks = vi.hoisted(() => ({
  findHalaqahByInviteCode: vi.fn(),
  createGoogleStudentAccount: vi.fn(),
  joinHalaqahByInviteCode: vi.fn(),
  checkInviteRateLimit: vi.fn(),
  recordFailedInviteAttempt: vi.fn(),
}));
vi.mock("./db", () => dbMocks);

const matchDb = vi.hoisted(() => ({
  loadMatchCandidates: vi.fn(),
  claimImportedStudent: vi.fn(),
  saveNewStudentContacts: vi.fn(),
  setNewStudentUsername: vi.fn(),
  usernameInUse: vi.fn(),
  halaqahMatchAllowed: vi.fn(),
  recordHalaqahMatchAttempt: vi.fn(),
}));
vi.mock("./invite-match-db", () => matchDb);

const sourceDb = vi.hoisted(() => ({ recordLoginSource: vi.fn() }));
vi.mock("./login-source-db", () => sourceDb);

const auditMocks = vi.hoisted(() => ({ logSecurityEvent: vi.fn() }));
vi.mock("./audit-log", () => auditMocks);

import { registerWithInviteMatch, type RegisterParams } from "./invite-match-register";

const HALAQAH = { id: 7, teacherName: "معلم", halaqahName: "حلقة" };

function matchInput(over: Record<string, unknown> = {}): MatchInput {
  const parsed = parseMatchInput(
    {
      studentName: "طالب اختباري",
      phone: "0500000001",
      phoneOwner: "student",
      username: "test.user",
      ...over,
    },
    2026,
  );
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.input;
}

function cand(over: Partial<MatchCandidate> & { name?: string; id?: string } = {}): MatchCandidate {
  const { name = "طالب اختباري", id = "rec1", ...rest } = over;
  return { studentId: id, displayName: name, nameTokens: nameTokens(name), phoneKeys: ["500000001"], birthYear: null, ...rest };
}

function params(over: Partial<RegisterParams> = {}): RegisterParams {
  return {
    inviteCode: "code123",
    studentName: "طالب اختباري",
    match: matchInput(),
    path: "google",
    ip: "198.51.100.1",
    attach: { kind: "google", providerSubject: "sub-1", providerEmail: "a@example.test" },
    ...over,
  };
}

function linkParams(over: Partial<RegisterParams> = {}): RegisterParams {
  return params({ path: "link", attach: { kind: "link", linkUsername: "test.user" }, ...over });
}

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.INVITE_MATCH_DISABLED;
  dbMocks.findHalaqahByInviteCode.mockResolvedValue(HALAQAH);
  dbMocks.createGoogleStudentAccount.mockResolvedValue({ halaqahId: 7, studentId: "new1" });
  dbMocks.joinHalaqahByInviteCode.mockResolvedValue({ teacherId: 7, studentId: "new1" });
  dbMocks.checkInviteRateLimit.mockResolvedValue(true);
  dbMocks.recordFailedInviteAttempt.mockResolvedValue(undefined);
  matchDb.loadMatchCandidates.mockResolvedValue([]);
  matchDb.claimImportedStudent.mockResolvedValue({ status: "claimed" });
  matchDb.saveNewStudentContacts.mockResolvedValue(undefined);
  matchDb.setNewStudentUsername.mockResolvedValue(undefined);
  matchDb.usernameInUse.mockResolvedValue(false);
  matchDb.halaqahMatchAllowed.mockResolvedValue(true);
  matchDb.recordHalaqahMatchAttempt.mockResolvedValue(undefined);
  sourceDb.recordLoginSource.mockResolvedValue(undefined);
  auditMocks.logSecurityEvent.mockResolvedValue(undefined);
});

afterEach(() => {
  delete process.env.INVITE_MATCH_DISABLED;
});

describe("الحد الأعلى للحلقة", () => {
  it("طالب جديد وحلقة مكتملة ⇒ halaqah_full للمسارين بلا حفظ جوال ولا مصدر", async () => {
    dbMocks.createGoogleStudentAccount.mockRejectedValue(new HalaqahFullError());
    dbMocks.joinHalaqahByInviteCode.mockRejectedValue(new HalaqahFullError());
    expect(await registerWithInviteMatch(params())).toEqual({ status: "halaqah_full" });
    expect(await registerWithInviteMatch(linkParams())).toEqual({ status: "halaqah_full" });
    expect(matchDb.saveNewStudentContacts).not.toHaveBeenCalled();
    expect(sourceDb.recordLoginSource).not.toHaveBeenCalled();
  });

  it("أي خطأ آخر يُرمى كما هو", async () => {
    dbMocks.createGoogleStudentAccount.mockRejectedValue(new Error("db"));
    await expect(registerWithInviteMatch(params())).rejects.toThrow("db");
  });
});

describe("رمز الدعوة", () => {
  it("(أ) رمز غير صحيح ⇒ bad_code ولا مطابقة ولا إنشاء", async () => {
    dbMocks.findHalaqahByInviteCode.mockResolvedValue(null);
    expect(await registerWithInviteMatch(params())).toEqual({ status: "bad_code" });
    expect(matchDb.loadMatchCandidates).not.toHaveBeenCalled();
    expect(dbMocks.createGoogleStudentAccount).not.toHaveBeenCalled();
  });
});

describe("بلا مطابقة أو بعلم التعطيل", () => {
  it("(ب) match: null ⇒ دالة الإنشاء القائمة فقط بلا مرشّحين ولا حدود ولا جوال", async () => {
    const out = await registerWithInviteMatch(params({ match: null }));
    expect(out).toMatchObject({ status: "ok", outcome: "created", ambiguous: false, studentId: "new1" });
    expect(dbMocks.createGoogleStudentAccount).toHaveBeenCalledTimes(1);
    expect(matchDb.loadMatchCandidates).not.toHaveBeenCalled();
    expect(matchDb.halaqahMatchAllowed).not.toHaveBeenCalled();
    expect(matchDb.recordHalaqahMatchAttempt).not.toHaveBeenCalled();
    expect(dbMocks.checkInviteRateLimit).not.toHaveBeenCalled();
    expect(matchDb.saveNewStudentContacts).not.toHaveBeenCalled();
    expect(matchDb.setNewStudentUsername).not.toHaveBeenCalled();
  });

  it("(ب) علم التعطيل ⇒ السلوك القديم حتى مع match", async () => {
    process.env.INVITE_MATCH_DISABLED = "1";
    const out = await registerWithInviteMatch(params());
    expect(out).toMatchObject({ status: "ok", outcome: "created" });
    expect(matchDb.loadMatchCandidates).not.toHaveBeenCalled();
    expect(matchDb.saveNewStudentContacts).not.toHaveBeenCalled();
    expect(matchDb.usernameInUse).not.toHaveBeenCalled();
  });

  it("match: null برمز خاطئ ⇒ bad_code", async () => {
    dbMocks.createGoogleStudentAccount.mockResolvedValue(null);
    expect(await registerWithInviteMatch(params({ match: null }))).toEqual({ status: "bad_code" });
  });

  it("مسار link بلا match ⇒ joinHalaqahByInviteCode", async () => {
    const out = await registerWithInviteMatch(linkParams({ match: null }));
    expect(out).toMatchObject({ status: "ok", outcome: "created" });
    expect(dbMocks.joinHalaqahByInviteCode).toHaveBeenCalledWith("code123", "طالب اختباري", "test.user");
  });
});

describe("الربط", () => {
  it("(ج) linked ⇒ claim مع خطة الحفظ واسم مستخدم Google، بلا إنشاء، ثم مصدر linked بعد الربط", async () => {
    matchDb.loadMatchCandidates.mockResolvedValue([cand({ phoneKeys: [] , birthYear: 2012 })]);
    const order: string[] = [];
    matchDb.claimImportedStudent.mockImplementation(async () => {
      order.push("claim");
      return { status: "claimed" };
    });
    sourceDb.recordLoginSource.mockImplementation(async () => {
      order.push("source");
    });
    const out = await registerWithInviteMatch(params({ match: matchInput({ birthYear: "2012", secondPhone: "0500000002" }) }));
    expect(out).toEqual({
      status: "ok",
      halaqahId: 7,
      studentId: "rec1",
      outcome: "linked",
      ambiguous: false,
      recordName: "طالب اختباري",
    });
    expect(dbMocks.createGoogleStudentAccount).not.toHaveBeenCalled();
    expect(dbMocks.joinHalaqahByInviteCode).not.toHaveBeenCalled();
    expect(matchDb.claimImportedStudent).toHaveBeenCalledWith(
      7,
      "rec1",
      { kind: "google", providerSubject: "sub-1", providerEmail: "a@example.test" },
      { phone: "0500000001", parentPhone: "0500000002", birthYear: null },
      "test.user",
    );
    expect(sourceDb.recordLoginSource).toHaveBeenCalledWith(7, "rec1", "linked");
    expect(order).toEqual(["claim", "source"]);
    expect(auditMocks.logSecurityEvent).toHaveBeenCalledWith(expect.objectContaining({ event: "invite_match.linked" }));
  });

  it("(ج) الجوال المطابق لا يُعاد حفظه: خطة بلا كتابة حين يطابق السجل", async () => {
    matchDb.loadMatchCandidates.mockResolvedValue([cand()]);
    await registerWithInviteMatch(params());
    expect(matchDb.claimImportedStudent.mock.calls[0][3]).toEqual({ phone: null, parentPhone: null, birthYear: null });
  });

  it("مسار link: claim بمرفق الربط وبلا اسم مستخدم منفصل", async () => {
    matchDb.loadMatchCandidates.mockResolvedValue([cand()]);
    const out = await registerWithInviteMatch(linkParams());
    expect(out).toMatchObject({ status: "ok", outcome: "linked" });
    expect(matchDb.claimImportedStudent).toHaveBeenCalledWith(7, "rec1", { kind: "link", linkUsername: "test.user" }, expect.anything(), null);
  });

  it("(و) الموقوف يُربط: لا استدعاء لأي دالة تغيّر الحالة (الواجهات المحاكاة لا تحوي واحدة)", async () => {
    matchDb.loadMatchCandidates.mockResolvedValue([cand()]);
    const out = await registerWithInviteMatch(params());
    expect(out).toMatchObject({ status: "ok", outcome: "linked" });
    for (const name of Object.keys({ ...dbMocks, ...matchDb })) {
      expect(name).not.toMatch(/active|suspend|pause/i);
    }
  });

  it("(ز) سجل بلا جوال بسنة مساوية ⇒ يُربط مع خطة جوال حسب phoneOwner", async () => {
    matchDb.loadMatchCandidates.mockResolvedValue([cand({ phoneKeys: [], birthYear: 2012 })]);
    const out = await registerWithInviteMatch(params({ match: matchInput({ birthYear: "2012", phoneOwner: "parent" }) }));
    expect(out).toMatchObject({ outcome: "linked" });
    expect(matchDb.claimImportedStudent.mock.calls[0][3]).toEqual({ phone: null, parentPhone: "0500000001", birthYear: null });
  });

  it("(ز) سجل بلا جوال وبلا سنة مكتوبة ⇒ طالب جديد", async () => {
    matchDb.loadMatchCandidates.mockResolvedValue([cand({ phoneKeys: [], birthYear: 2012 })]);
    const out = await registerWithInviteMatch(params());
    expect(out).toMatchObject({ outcome: "created" });
    expect(matchDb.claimImportedStudent).not.toHaveBeenCalled();
  });

  it("خسر الصراع (lost) ⇒ طالب جديد مرة واحدة، بلا حدث ربط ولا مصدر linked ولا احتساب فشل", async () => {
    matchDb.loadMatchCandidates.mockResolvedValue([cand()]);
    matchDb.claimImportedStudent.mockResolvedValue({ status: "lost" });
    const out = await registerWithInviteMatch(params());
    expect(out).toMatchObject({ status: "ok", outcome: "created", studentId: "new1" });
    expect(dbMocks.createGoogleStudentAccount).toHaveBeenCalledTimes(1);
    expect(sourceDb.recordLoginSource).not.toHaveBeenCalledWith(7, expect.anything(), "linked");
    expect(auditMocks.logSecurityEvent).not.toHaveBeenCalledWith(expect.objectContaining({ event: "invite_match.linked" }));
    expect(matchDb.recordHalaqahMatchAttempt).not.toHaveBeenCalled();
  });

  it("lost ⇒ لا يُحتسب فشلاً على الـIP، ويُسجَّل المصدر self للطالب الجديد (T044)", async () => {
    matchDb.loadMatchCandidates.mockResolvedValue([cand()]);
    matchDb.claimImportedStudent.mockResolvedValue({ status: "lost" });
    await registerWithInviteMatch(params());
    expect(dbMocks.recordFailedInviteAttempt).not.toHaveBeenCalled();
    expect(auditMocks.logSecurityEvent).not.toHaveBeenCalledWith(expect.objectContaining({ event: "invite_match.failed" }));
    expect(sourceDb.recordLoginSource).toHaveBeenCalledWith(7, "new1", "self");
  });

  it("username_taken من الربط ⇒ username_taken بلا إنشاء", async () => {
    matchDb.loadMatchCandidates.mockResolvedValue([cand()]);
    matchDb.claimImportedStudent.mockResolvedValue({ status: "username_taken" });
    expect(await registerWithInviteMatch(params())).toEqual({ status: "username_taken" });
    expect(dbMocks.createGoogleStudentAccount).not.toHaveBeenCalled();
  });
});

describe("طالب جديد", () => {
  it("(د) none ⇒ إنشاء مرة واحدة ثم حفظ الجوال/السنة/الثاني ثم اسم المستخدم ثم مصدر self", async () => {
    const order: string[] = [];
    dbMocks.createGoogleStudentAccount.mockImplementation(async () => {
      order.push("create");
      return { halaqahId: 7, studentId: "new1" };
    });
    matchDb.saveNewStudentContacts.mockImplementation(async () => {
      order.push("contacts");
    });
    matchDb.setNewStudentUsername.mockImplementation(async () => {
      order.push("username");
    });
    sourceDb.recordLoginSource.mockImplementation(async () => {
      order.push("source");
    });
    const out = await registerWithInviteMatch(
      params({ match: matchInput({ phoneOwner: "parent", secondPhone: "0500000002", birthYear: "2012" }) }),
    );
    expect(out).toMatchObject({ status: "ok", outcome: "created", ambiguous: false, studentId: "new1", halaqahId: 7 });
    expect(order).toEqual(["create", "contacts", "username", "source"]);
    expect(dbMocks.createGoogleStudentAccount).toHaveBeenCalledWith({
      inviteCode: "code123",
      studentName: "طالب اختباري",
      providerSubject: "sub-1",
      providerEmail: "a@example.test",
    });
    expect(matchDb.saveNewStudentContacts).toHaveBeenCalledWith(7, "new1", {
      phone: "0500000002",
      parentPhone: "0500000001",
      birthYear: 2012,
    });
    expect(matchDb.setNewStudentUsername).toHaveBeenCalledWith(7, "new1", "test.user");
    expect(sourceDb.recordLoginSource).toHaveBeenCalledWith(7, "new1", "self");
  });

  it("مسار link: joinHalaqahByInviteCode ثم حفظ الجوال؛ بلا setNewStudentUsername", async () => {
    const out = await registerWithInviteMatch(linkParams());
    expect(out).toMatchObject({ outcome: "created", studentId: "new1" });
    expect(dbMocks.joinHalaqahByInviteCode).toHaveBeenCalledTimes(1);
    expect(matchDb.saveNewStudentContacts).toHaveBeenCalledWith(7, "new1", { phone: "0500000001", parentPhone: null, birthYear: null });
    expect(matchDb.setNewStudentUsername).not.toHaveBeenCalled();
    expect(sourceDb.recordLoginSource).toHaveBeenCalledWith(7, "new1", "self");
  });

  it("ambiguous ⇒ إنشاء + علم ambiguous + حدث ambiguous", async () => {
    matchDb.loadMatchCandidates.mockResolvedValue([cand({ id: "a" }), cand({ id: "b" })]);
    const out = await registerWithInviteMatch(params());
    expect(out).toMatchObject({ status: "ok", outcome: "created", ambiguous: true });
    expect(dbMocks.createGoogleStudentAccount).toHaveBeenCalledTimes(1);
    expect(matchDb.claimImportedStudent).not.toHaveBeenCalled();
    expect(auditMocks.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ event: "invite_match.ambiguous", details: expect.objectContaining({ candidates: 2 }) }),
    );
  });

  it("(هـ) فشل saveNewStudentContacts أو setNewStudentUsername أو recordLoginSource لا يُفشل التسجيل", async () => {
    matchDb.saveNewStudentContacts.mockRejectedValue(new Error("x"));
    matchDb.setNewStudentUsername.mockRejectedValue(new Error("x"));
    sourceDb.recordLoginSource.mockRejectedValue(new Error("x"));
    const out = await registerWithInviteMatch(params());
    expect(out).toMatchObject({ status: "ok", outcome: "created" });
  });

  it("(هـ) فشل recordLoginSource بعد الربط لا يُفشل التسجيل", async () => {
    matchDb.loadMatchCandidates.mockResolvedValue([cand()]);
    sourceDb.recordLoginSource.mockRejectedValue(new Error("x"));
    expect(await registerWithInviteMatch(params())).toMatchObject({ outcome: "linked" });
  });

  it("إنشاء يعيد null (سباق على الرمز) ⇒ bad_code", async () => {
    dbMocks.createGoogleStudentAccount.mockResolvedValue(null);
    expect(await registerWithInviteMatch(params())).toEqual({ status: "bad_code" });
  });
});

describe("اسم المستخدم", () => {
  it("(هـ) اسم Google مكرر ⇒ username_taken قبل أي إنشاء أو مطابقة", async () => {
    matchDb.usernameInUse.mockResolvedValue(true);
    expect(await registerWithInviteMatch(params())).toEqual({ status: "username_taken" });
    expect(dbMocks.createGoogleStudentAccount).not.toHaveBeenCalled();
    expect(matchDb.loadMatchCandidates).not.toHaveBeenCalled();
    expect(matchDb.recordHalaqahMatchAttempt).not.toHaveBeenCalled();
  });

  it("(ح) اسم مسار link مكرر ⇒ username_taken ولا يُحتسب محاولة", async () => {
    matchDb.usernameInUse.mockResolvedValue(true);
    expect(await registerWithInviteMatch(linkParams())).toEqual({ status: "username_taken" });
    expect(dbMocks.recordFailedInviteAttempt).not.toHaveBeenCalled();
    expect(matchDb.recordHalaqahMatchAttempt).not.toHaveBeenCalled();
  });

  it("(ح) اسم link غير صالح (حرف كبير) ⇒ invalid_username ولا يُحتسب ولا يُصغَّر", async () => {
    const out = await registerWithInviteMatch(linkParams({ attach: { kind: "link", linkUsername: "Test.User" } }));
    expect(out).toEqual({ status: "invalid_username" });
    expect(matchDb.usernameInUse).not.toHaveBeenCalled();
    expect(dbMocks.recordFailedInviteAttempt).not.toHaveBeenCalled();
  });
});

describe("حدود المعدّل (T032)", () => {
  const nearMissInput = () => matchInput({ phone: "0500000999" }); // اسم متوافق بجوال خاطئ ⇒ شبه تطابق

  it("(أ) تجاوز حدّ الـIP ⇒ rate_limited ولا إنشاء ولا ربط", async () => {
    dbMocks.checkInviteRateLimit.mockResolvedValue(false);
    matchDb.loadMatchCandidates.mockResolvedValue([cand()]);
    expect(await registerWithInviteMatch(params())).toEqual({ status: "rate_limited" });
    expect(dbMocks.createGoogleStudentAccount).not.toHaveBeenCalled();
    expect(matchDb.claimImportedStudent).not.toHaveBeenCalled();
    expect(matchDb.loadMatchCandidates).not.toHaveBeenCalled();
  });

  it("(أ) 30 شبه تطابق من IP واحد ثم التالية rate_limited (محاكاة عدّاد)", async () => {
    let count = 0;
    dbMocks.checkInviteRateLimit.mockImplementation(async () => count < 30);
    dbMocks.recordFailedInviteAttempt.mockImplementation(async () => {
      count += 1;
    });
    matchDb.loadMatchCandidates.mockResolvedValue([cand()]);
    for (let i = 0; i < 30; i += 1) {
      const out = await registerWithInviteMatch(params({ match: nearMissInput() }));
      expect(out).toMatchObject({ status: "ok", outcome: "created" });
    }
    expect(count).toBe(30);
    dbMocks.createGoogleStudentAccount.mockClear();
    expect(await registerWithInviteMatch(params({ match: nearMissInput() }))).toEqual({ status: "rate_limited" });
    expect(dbMocks.createGoogleStudentAccount).not.toHaveBeenCalled();
    expect(matchDb.claimImportedStudent).not.toHaveBeenCalled();
  });

  it("(ب) لا سجل له أصلاً لا يُحتسب", async () => {
    matchDb.loadMatchCandidates.mockResolvedValue([cand({ name: "فهد سعد", phoneKeys: ["500000555"] })]);
    const out = await registerWithInviteMatch(params());
    expect(out).toMatchObject({ outcome: "created" });
    expect(dbMocks.recordFailedInviteAttempt).not.toHaveBeenCalled();
    expect(matchDb.recordHalaqahMatchAttempt).not.toHaveBeenCalled();
    expect(auditMocks.logSecurityEvent).not.toHaveBeenCalled();
  });

  it("(ج) تجاوز حدّ الحلقة (من عناوين مختلفة) ⇒ rate_limited", async () => {
    matchDb.halaqahMatchAllowed.mockResolvedValue(false);
    expect(await registerWithInviteMatch(params({ ip: "203.0.113.9" }))).toEqual({ status: "rate_limited" });
    expect(dbMocks.createGoogleStudentAccount).not.toHaveBeenCalled();
    expect(matchDb.loadMatchCandidates).not.toHaveBeenCalled();
  });

  it("(د) ip:null ⇒ حدّ الحلقة وحده (لا فحص ولا تسجيل للـIP)", async () => {
    matchDb.loadMatchCandidates.mockResolvedValue([cand()]);
    await registerWithInviteMatch(params({ ip: null, match: nearMissInput() }));
    expect(dbMocks.checkInviteRateLimit).not.toHaveBeenCalled();
    expect(dbMocks.recordFailedInviteAttempt).not.toHaveBeenCalled();
    expect(matchDb.halaqahMatchAllowed).toHaveBeenCalledWith(7);
    expect(matchDb.recordHalaqahMatchAttempt).toHaveBeenCalledWith(7);
  });

  it("(هـ) التحقق من الرمز ثم الحدّ ثم المطابقة", async () => {
    const order: string[] = [];
    dbMocks.findHalaqahByInviteCode.mockImplementation(async () => {
      order.push("code");
      return HALAQAH;
    });
    dbMocks.checkInviteRateLimit.mockImplementation(async () => {
      order.push("limit");
      return true;
    });
    matchDb.loadMatchCandidates.mockImplementation(async () => {
      order.push("load");
      return [];
    });
    await registerWithInviteMatch(params());
    expect(order).toEqual(["code", "limit", "load"]);
  });

  it("(و) الربط الناجح لا يُحتسب فشلاً", async () => {
    matchDb.loadMatchCandidates.mockResolvedValue([cand()]);
    await registerWithInviteMatch(params());
    expect(dbMocks.recordFailedInviteAttempt).not.toHaveBeenCalled();
    expect(matchDb.recordHalaqahMatchAttempt).not.toHaveBeenCalled();
  });

  it("(ز) اسم متوافق لسجل بلا جوال مع سنة خاطئة يُحتسب شبه تطابق", async () => {
    matchDb.loadMatchCandidates.mockResolvedValue([cand({ phoneKeys: [], birthYear: 2012 })]);
    const out = await registerWithInviteMatch(params({ match: matchInput({ birthYear: "2011" }) }));
    expect(out).toMatchObject({ outcome: "created" });
    expect(dbMocks.recordFailedInviteAttempt).toHaveBeenCalledWith("198.51.100.1", "invite-match");
    expect(matchDb.recordHalaqahMatchAttempt).toHaveBeenCalledWith(7);
    expect(auditMocks.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ event: "invite_match.failed", details: expect.objectContaining({ reason: "near_miss" }) }),
    );
  });
});

describe("الخصوصية: لا قيم في السجلات والعدّادات (T019-ح، T031)", () => {
  const SECRETS = ["0500000001", "500000001", "0500000002", "500000002", "2012", "طالب اختباري", "اختباري"];
  const ALLOWED_DETAIL_KEYS = new Set(["halaqahId", "path", "reason", "candidates"]);

  function auditAndCounterCalls(): unknown[] {
    return [
      ...auditMocks.logSecurityEvent.mock.calls,
      ...dbMocks.recordFailedInviteAttempt.mock.calls,
      ...matchDb.recordHalaqahMatchAttempt.mock.calls,
      ...dbMocks.checkInviteRateLimit.mock.calls,
      ...matchDb.halaqahMatchAllowed.mock.calls,
      ...sourceDb.recordLoginSource.mock.calls,
    ];
  }

  async function runScenarios() {
    const full = () => matchInput({ secondPhone: "0500000002", birthYear: "2012" });
    // ربط
    matchDb.loadMatchCandidates.mockResolvedValue([cand({ phoneKeys: [], birthYear: 2012 })]);
    await registerWithInviteMatch(params({ match: full() }));
    // التباس
    matchDb.loadMatchCandidates.mockResolvedValue([cand({ id: "a" }), cand({ id: "b" })]);
    await registerWithInviteMatch(params({ match: full() }));
    // شبه تطابق (فشل)
    matchDb.loadMatchCandidates.mockResolvedValue([cand({ phoneKeys: [], birthYear: 2011 })]);
    await registerWithInviteMatch(params({ match: full(), path: "link", attach: { kind: "link", linkUsername: "test.user" } }));
  }

  it("لا قيمة جوال/سنة/اسم في أي استدعاء تدقيق أو عدّاد", async () => {
    await runScenarios();
    const text = JSON.stringify(auditAndCounterCalls());
    for (const secret of SECRETS) expect(text).not.toContain(secret);
  });

  it("مفاتيح تفاصيل التدقيق ضمن {halaqahId, path, reason, candidates} فقط", async () => {
    await runScenarios();
    expect(auditMocks.logSecurityEvent.mock.calls.length).toBeGreaterThan(0);
    for (const [entry] of auditMocks.logSecurityEvent.mock.calls) {
      for (const key of Object.keys((entry as { details?: object }).details ?? {})) {
        expect(ALLOWED_DETAIL_KEYS.has(key)).toBe(true);
      }
    }
  });

  it("مفاتيح العدّادات: عنوان الـIP ومفتاح النقطة فقط", async () => {
    await runScenarios();
    for (const call of dbMocks.recordFailedInviteAttempt.mock.calls) expect(call).toEqual(["198.51.100.1", "invite-match"]);
    for (const call of matchDb.recordHalaqahMatchAttempt.mock.calls) expect(call).toEqual([7]);
  });
});
