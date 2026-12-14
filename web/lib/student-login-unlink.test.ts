import { describe, expect, it } from "vitest";
import {
  attendanceDateOf,
  buildUnlinkAuditDetail,
  isEligibleTarget,
  linkTime,
  loginKinds,
  remapBuddies,
  selectBrokenPreviousAttempts,
  selectMovableAttendance,
  selectMovableWards,
} from "./student-login-unlink";
import { buildSecurityAuditEntry } from "./audit-log-entry";

/*
  008 — المنطق النقي لفكّ دخول الطالب ونقله. كل القيم وهمية.
*/

const NONE = { username: null, hasPassword: false, hasGoogle: false, hasLink: false };

describe("loginKinds", () => {
  it("بلا أي دخول ⇒ فارغ", () => {
    expect(loginKinds(NONE)).toEqual([]);
  });

  it("كل نوع وحده", () => {
    expect(loginKinds({ ...NONE, username: "a.b", hasPassword: true })).toEqual(["password"]);
    expect(loginKinds({ ...NONE, hasGoogle: true })).toEqual(["google"]);
    expect(loginKinds({ ...NONE, hasLink: true })).toEqual(["link"]);
  });

  it("أكثر من نوع (حالات قديمة) بترتيب ثابت", () => {
    expect(loginKinds({ username: "a.b", hasPassword: true, hasGoogle: true, hasLink: true })).toEqual([
      "password",
      "google",
      "link",
    ]);
  });

  it("اسم مستخدم يتيم بلا كلمة مرور ولا حساب (مقبض Google) يُعدّ google", () => {
    expect(loginKinds({ ...NONE, username: "orphan.1" })).toEqual(["google"]);
  });

  it("مقبض Google مع حساب فعلي ⇒ google مرة واحدة", () => {
    expect(loginKinds({ ...NONE, username: "g.user", hasGoogle: true })).toEqual(["google"]);
  });

  it("اسم فارغ لا يُعدّ دخولاً", () => {
    expect(loginKinds({ ...NONE, username: "" })).toEqual([]);
  });
});

describe("isEligibleTarget", () => {
  const source = { id: "s1", halaqahId: 7 };
  const ok = { id: "s2", halaqahId: 7, deleted: false, hasLogin: false };

  it("سجل من الحلقة نفسها، غير محذوف، بلا دخول ⇒ مؤهَّل", () => {
    expect(isEligibleTarget(source, ok)).toBe(true);
  });

  it("المصدر نفسه ⇒ لا", () => {
    expect(isEligibleTarget(source, { ...ok, id: "s1" })).toBe(false);
  });

  it("حلقة أخرى ⇒ لا", () => {
    expect(isEligibleTarget(source, { ...ok, halaqahId: 8 })).toBe(false);
  });

  it("محذوف ⇒ لا", () => {
    expect(isEligibleTarget(source, { ...ok, deleted: true })).toBe(false);
  });

  it("له دخول ⇒ لا", () => {
    expect(isEligibleTarget(source, { ...ok, hasLogin: true })).toBe(false);
  });
});

describe("linkTime (FR-022 / D8)", () => {
  it("لا أيّهما ⇒ null (مجهول)", () => {
    expect(linkTime(null, null)).toBeNull();
    expect(linkTime(undefined, undefined)).toBeNull();
  });

  it("أحدهما فقط ⇒ هو", () => {
    expect(linkTime("2026-12-01T10:00:00.000Z", null)).toBe("2026-12-01T10:00:00.000Z");
    expect(linkTime(null, new Date("2026-12-02T10:00:00.000Z"))).toBe("2026-12-02T10:00:00.000Z");
  });

  it("كلاهما ⇒ الأقدم", () => {
    expect(linkTime("2026-12-05T00:00:00.000Z", "2026-12-03T00:00:00.000Z")).toBe("2026-12-03T00:00:00.000Z");
    expect(linkTime(new Date("2026-12-01T00:00:00.000Z"), new Date("2026-12-09T00:00:00.000Z"))).toBe(
      "2026-12-01T00:00:00.000Z",
    );
  });

  it("قيمة غير صالحة تُتجاهل", () => {
    expect(linkTime("not-a-date", "2026-12-03T00:00:00.000Z")).toBe("2026-12-03T00:00:00.000Z");
    expect(linkTime("not-a-date", null)).toBeNull();
  });
});

describe("selectMovableWards (FR-021 أ)", () => {
  const T = "2026-12-05T10:00:00.000Z";
  const rows = [
    { id: 1, recordedVia: null, createdAt: "2026-12-06T09:00:00.000Z" }, // ورد طالب قديم الصيغة ⇒ ينتقل
    { id: 2, recordedVia: "student", createdAt: "2026-12-05T10:00:00.000Z" }, // لحظة الربط نفسها ⇒ ينتقل (>=)
    { id: 3, recordedVia: "teacher", createdAt: "2026-12-07T09:00:00.000Z" }, // سجّله المعلّم ⇒ يبقى
    { id: 4, recordedVia: "queue", createdAt: "2026-12-07T09:00:00.000Z" }, // طابور ⇒ يبقى
    { id: 5, recordedVia: null, createdAt: "2026-12-05T09:59:59.999Z" }, // قبل الربط ⇒ يبقى
    { id: 6, recordedVia: "student", createdAt: "garbage" }, // وقت غير صالح ⇒ يبقى
  ];

  it("يختار ما أرسله الطالب بعد الربط فقط", () => {
    expect(selectMovableWards(rows, T).map((r) => r.id)).toEqual([1, 2]);
  });

  it("وقت الربط مجهول ⇒ لا شيء", () => {
    expect(selectMovableWards(rows, null)).toEqual([]);
  });
});

describe("attendanceDateOf / selectMovableAttendance (FR-021 ب)", () => {
  it("تاريخ الربط بتوقيت الرياض (UTC+3)", () => {
    // 22:30 UTC = 01:30 اليوم التالي بالرياض
    expect(attendanceDateOf("2026-12-05T22:30:00.000Z")).toBe("2026-12-06");
    expect(attendanceDateOf("2026-12-05T10:00:00.000Z")).toBe("2026-12-05");
  });

  const T = "2026-12-05T10:00:00.000Z";
  const rows = [
    { date: "2026-12-04", checkinSource: "qr" }, // قبل الربط
    { date: "2026-12-05", checkinSource: "qr" }, // يوم الربط ⇒ ينتقل
    { date: "2026-12-06", checkinSource: null }, // يدوي ⇒ يبقى
    { date: "2026-12-07", checkinSource: "qr" }, // ينتقل
    { date: "2026-12-08", checkinSource: "qr" }, // تعارض يوم مع الهدف ⇒ يبقى
  ];

  it("QR فقط، من يوم الربط، بلا تعارض يوم", () => {
    expect(selectMovableAttendance(rows, ["2026-12-08"], T).map((r) => r.date)).toEqual(["2026-12-05", "2026-12-07"]);
  });

  it("يقبل مجموعة تواريخ، ووقت الربط المجهول ⇒ لا شيء", () => {
    expect(selectMovableAttendance(rows, new Set<string>(), T)).toHaveLength(3);
    expect(selectMovableAttendance(rows, [], null)).toEqual([]);
  });
});

describe("remapBuddies (FR-023)", () => {
  const rows = [
    { wardLogId: 10, buddyStudentId: "s9", status: "pending", createdAt: "2026-12-06T00:00:00.000Z", respondedAt: null },
    { wardLogId: 11, buddyStudentId: "s2", status: "confirmed", createdAt: "2026-12-06T00:00:00.000Z", respondedAt: "2026-12-07T00:00:00.000Z" },
    { wardLogId: 12, buddyStudentId: "s8", status: "declined", createdAt: "2026-12-06T00:00:00.000Z", respondedAt: "2026-12-07T00:00:00.000Z" },
  ];

  it("يعيد المقدِّم الجديد ويُسقط ما صار فيه الطالب شريك نفسه", () => {
    const out = remapBuddies(rows, "s2");
    expect(out.map((r) => r.wardLogId)).toEqual([10, 12]);
    expect(out.every((r) => r.requesterStudentId === "s2")).toBe(true);
    expect(out[0]).toMatchObject({ buddyStudentId: "s9", status: "pending", respondedAt: null });
    expect(out[1]).toMatchObject({ status: "declined", respondedAt: "2026-12-07T00:00:00.000Z" });
  });

  it("فارغ ⇒ فارغ", () => {
    expect(remapBuddies([], "s2")).toEqual([]);
  });
});

describe("selectBrokenPreviousAttempts (FR-023)", () => {
  it("يرجع الأوراد المنقولة التي تشير لمحاولة بقيت في المصدر فقط", () => {
    const moved = [
      { id: 20, previousAttemptId: null }, // لا محاولة
      { id: 21, previousAttemptId: 20 }, // المحاولة السابقة تنتقل أيضاً ⇒ تبقى
      { id: 22, previousAttemptId: 5 }, // المحاولة بقيت في المصدر ⇒ تُفكّ
    ];
    expect(selectBrokenPreviousAttempts(moved)).toEqual([22]);
  });

  it("لا منقول ⇒ فارغ", () => {
    expect(selectBrokenPreviousAttempts([])).toEqual([]);
  });
});

describe("buildUnlinkAuditDetail (FR-011/FR-024)", () => {
  it("فكّ فقط: بلا هدف وبلا أعداد نقل", () => {
    const d = buildUnlinkAuditDetail({
      halaqahId: 7,
      studentId: "s1",
      mode: "unlink",
      kinds: ["password"],
      previousSource: "teacher",
      movedWards: 0,
      movedAttendance: 0,
    });
    expect(d).toEqual({
      halaqahId: 7,
      studentId: "s1",
      mode: "unlink",
      kinds: ["password"],
      previousSource: "teacher",
      movedWards: 0,
      movedAttendance: 0,
    });
  });

  it("نقل: يحمل الهدف والعددين ومصدراً مجهولاً null", () => {
    const d = buildUnlinkAuditDetail({
      halaqahId: 7,
      mosqueId: 3,
      studentId: "s1",
      mode: "move",
      targetStudentId: "s2",
      kinds: ["google", "link"],
      previousSource: null,
      movedWards: 4,
      movedAttendance: 2,
    });
    expect(d).toMatchObject({ mosqueId: 3, mode: "move", targetStudentId: "s2", previousSource: null, movedWards: 4, movedAttendance: 2 });
  });

  it("لا يحمل أي بيان شخصي حتى بعد تعقيم سجل الأمان", () => {
    const detail = buildUnlinkAuditDetail({
      halaqahId: 7,
      studentId: "s1",
      mode: "move",
      targetStudentId: "s2",
      kinds: ["password", "google", "link"],
      previousSource: "linked",
      movedWards: 1,
      movedAttendance: 1,
    });
    const entry = buildSecurityAuditEntry({
      event: "student_login.unlink",
      actorKind: "teacher",
      actorId: 5,
      details: detail,
    });
    expect(entry.action).toBe("security.student_login.unlink");
    const text = JSON.stringify(entry);
    for (const forbidden of ["username", "email", "provider_subject", "link_username", "password_hash"]) {
      expect(text.toLowerCase()).not.toContain(forbidden);
    }
    // لا مفتاح من مفاتيح الحدث أُسقط بالتعقيم (يبقى كل ما يلزم للتدقيق)
    expect(Object.keys(entry.details).sort()).toEqual(
      ["halaqahId", "kinds", "mode", "movedAttendance", "movedWards", "previousSource", "studentId", "targetStudentId"].sort(),
    );
  });
});
