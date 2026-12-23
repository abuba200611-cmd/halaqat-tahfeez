import { describe, expect, it } from "vitest";
import { cleanTeacherJoinCode, googleStartHref, joinCodeFromParam, joinHalaqahPath, signupPath } from "./teacher-invite";

describe("رمز دعوة المعلّم عبر المسارات", () => {
  it("زر جوجل يحمل الرمز", () => {
    expect(googleStartHref("deadbeef01")).toBe("/api/auth/google/start?join=deadbeef01");
    expect(googleStartHref("")).toBe("/api/auth/google/start");
  });

  it("الرابط المشوّه يبقى دعوة غير صحيحة ولا يصير تسجيل حلقة جديدة", () => {
    expect(joinCodeFromParam("  deadbeef01 ")).toBe("deadbeef01");
    expect(joinCodeFromParam("dead beef")).toBe("invalid");
    expect(joinCodeFromParam(["abc", "x"])).toBe("abc");
    expect(joinCodeFromParam(undefined)).toBe("");
    expect(joinCodeFromParam("")).toBe("");
  });

  it("المسارات لا تقبل نصاً حراً", () => {
    expect(cleanTeacherJoinCode("a&b=c")).toBe("");
    expect(signupPath("a&b=c")).toBe("/signup");
    expect(signupPath("abc", { google: "1" })).toBe("/signup?google=1&join=abc");
    expect(joinHalaqahPath("abc")).toBe("/join-halaqah?join=abc");
  });
});
