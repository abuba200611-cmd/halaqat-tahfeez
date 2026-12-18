import { describe, expect, it } from "vitest";
import { buildSecurityAuditEntry, identifierFingerprint, sanitizeAuditDetails } from "./audit-log-entry";

describe("audit-log entry", () => {
  it("يبني action ببادئة security. والهدف من الفاعل", () => {
    const entry = buildSecurityAuditEntry({ event: "login.success", actorKind: "teacher", actorId: 7, ip: "1.2.3.4" });
    expect(entry).toEqual({
      action: "security.login.success",
      targetKind: "teacher",
      targetId: "7",
      details: { ip: "1.2.3.4" },
    });
  });

  it("بلا فاعل معروف = '-'", () => {
    expect(buildSecurityAuditEntry({ event: "login.failure", actorKind: "unknown" }).targetId).toBe("-");
    expect(buildSecurityAuditEntry({ event: "login.failure", actorKind: "unknown", actorId: "" }).targetId).toBe("-");
  });

  it("المعرّف المُدخَل يُخزَّن بصمةً لا نصاً", () => {
    const entry = buildSecurityAuditEntry({
      event: "login.failure",
      actorKind: "unknown",
      identifier: "Someone@Example.com",
    });
    expect(JSON.stringify(entry)).not.toContain("someone");
    expect(entry.details.idFp).toBe(identifierFingerprint("someone@example.com"));
    expect(String(entry.details.idFp)).toMatch(/^[0-9a-f]{16}$/);
  });

  it("يُسقط المفاتيح الحسّاسة ويقصّ النصوص", () => {
    const out = sanitizeAuditDetails({
      password: "x",
      newPassword: "y",
      resetCode: "123456",
      token: "t",
      sessionCookie: "c",
      reason: "a".repeat(500),
      count: 3,
      ok: true,
      nested: { a: 1 },
      skip: undefined,
    });
    expect(out).toEqual({ reason: "a".repeat(200), count: 3, ok: true, nested: '{"a":1}' });
  });

  it("أحداث 001 (الفئة والنقاط) تُبنى بالبادئة نفسها وتمرّ التحقق النوعي", () => {
    // halaqah.stage_change: من يغيّر الفئة ومن أي قيمة لأي قيمة (FR-002)
    const stage = buildSecurityAuditEntry({
      event: "halaqah.stage_change",
      actorKind: "teacher",
      actorId: 7,
      details: { halaqahId: 1, from: null, to: "primary" },
    });
    expect(stage.action).toBe("security.halaqah.stage_change");
    expect(stage.details).toEqual({ halaqahId: 1, from: null, to: "primary" });

    // نقاط 001 (US5): استبدال، إلغاء، وتعديل جائزة — كلها بأسمائها الثابتة
    for (const event of ["points.redeem", "points.cancel", "points.reward_edit"] as const) {
      const entry = buildSecurityAuditEntry({ event, actorKind: "student", actorId: "s1" });
      expect(entry.action).toBe(`security.${event}`);
    }
  });

  it("أحداث 007 (ربط الدعوة بالسجل المستورد) تُبنى بالبادئة نفسها ويبقى مفتاح reason", () => {
    for (const event of ["invite_match.linked", "invite_match.ambiguous", "invite_match.failed"] as const) {
      const entry = buildSecurityAuditEntry({
        event,
        actorKind: "unknown",
        details: { halaqahId: 1, path: "google", reason: "near_miss", candidates: 2 },
      });
      expect(entry.action).toBe(`security.${event}`);
      // لا مفتاح تفاصيل يطابق الحسّاس، فلا يسقط شيء
      expect(entry.details).toEqual({ halaqahId: 1, path: "google", reason: "near_miss", candidates: 2 });
    }
  });
});

describe("أحداث الأمان الجديدة 009 (T023)", () => {
  it.each([
    "team.permission_change",
    "team.supervisor_promote",
    "team.supervisor_demote",
    "halaqah.feature_change",
    "account.parent_create",
    "account.parent_reset",
    "account.parent_link",
    "account.student_create",
    "registration.decision",
  ] as const)("%s ببادئة security. وبلا مفاتيح حسّاسة", (event) => {
    const entry = buildSecurityAuditEntry({
      event,
      actorKind: "teacher",
      actorId: 4,
      details: { permissionKey: "wards.review", granted: true, password: "x" },
    });
    expect(entry.action).toBe(`security.${event}`);
    expect(entry.details).toEqual({ permissionKey: "wards.review", granted: true });
  });
});
