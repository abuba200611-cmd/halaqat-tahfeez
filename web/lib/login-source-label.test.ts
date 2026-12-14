import { describe, expect, it } from "vitest";
import { loginSourceLabel, parseLoginSource } from "./login-source-label";

describe("loginSourceLabel", () => {
  it("النصوص الأربعة بحسب عقد students-accounts", () => {
    expect(loginSourceLabel("self").text).toBe("سجّل بنفسه");
    expect(loginSourceLabel("teacher").text).toBe("أعطاه المعلّم");
    expect(loginSourceLabel("linked").text).toBe("ربط حسابه بسجله");
    expect(loginSourceLabel(null).text).toBe("لديه حساب");
  });

  it("المجهول محايد", () => expect(loginSourceLabel(null).tone).toBe("neutral"));
});

describe("parseLoginSource", () => {
  it("قيم معروفة فقط", () => {
    expect(parseLoginSource("self")).toBe("self");
    expect(parseLoginSource("linked")).toBe("linked");
    expect(parseLoginSource("admin")).toBeNull();
    expect(parseLoginSource(undefined)).toBeNull();
    expect(parseLoginSource(5)).toBeNull();
  });
});
