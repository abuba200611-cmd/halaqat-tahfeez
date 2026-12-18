import { describe, expect, it } from "vitest";
import { eventKindLabel, teamErrorMessage } from "./ui-messages";

describe("teamErrorMessage", () => {
  it("يفضّل رسالة الخادم العربية", () => {
    expect(teamErrorMessage({ error: "وصلت الحلقة للحد الأقصى من المشرفين", code: "SUPERVISOR_CAP" })).toBe(
      "وصلت الحلقة للحد الأقصى من المشرفين",
    );
  });
  it("بلا رسالة: يرجع للرمز المعروف", () => {
    expect(teamErrorMessage({ code: "LAST_SUPERVISOR" })).toContain("آخر مشرف");
    expect(teamErrorMessage({ code: "TARGET_SUSPENDED" })).toContain("موقوف");
  });
  it("مجهول: رسالة عامة", () => {
    expect(teamErrorMessage(null)).toBe("تعذّر تنفيذ الطلب، حاول مرة أخرى");
  });
});

describe("eventKindLabel", () => {
  it("يترجم أنواع السجل المعروفة", () => {
    expect(eventKindLabel("permission.grant")).toBe("منح صلاحية");
    expect(eventKindLabel("permission.revoke")).toBe("سحب صلاحية");
    expect(eventKindLabel("supervisor.promote")).toBe("ترقية لمشرف");
    expect(eventKindLabel("supervisor.demote")).toBe("تخفيض لمعلّم");
  });
  it("نوع غير معروف: يعرض كما هو", () => {
    expect(eventKindLabel("x.y")).toBe("x.y");
  });
});
