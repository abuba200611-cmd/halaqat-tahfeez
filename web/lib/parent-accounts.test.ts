import { describe, expect, it } from "vitest";
import {
  PARENT_PASSWORD_MIN,
  PARENT_PLACEHOLDER_DOMAIN,
  displayParentLogin,
  isPlaceholderParentEmail,
  normalizeParentUsername,
  parseLoginIdentifier,
  placeholderParentEmail,
  publicParentEmail,
  validateParentPassword,
  validateParentUsername,
} from "./parent-accounts";

describe("اسم دخول الولي", () => {
  it("يوحّد الأرقام العربية والحروف الكبيرة والمسافات", () => {
    expect(normalizeParentUsername("  Abu.Fulan٢٠ ")).toBe("abu.fulan20");
  });

  it("يقبل اللاتيني ٣–٤٠", () => {
    expect(validateParentUsername("abu_fulan-1")).toBeNull();
    expect(validateParentUsername("abc")).toBeNull();
    expect(validateParentUsername("a".repeat(40))).toBeNull();
  });

  it("يرفض القصير والطويل والعربي والمسافة وعلامة @", () => {
    expect(validateParentUsername("ab")).not.toBeNull();
    expect(validateParentUsername("a".repeat(41))).not.toBeNull();
    expect(validateParentUsername("أبو_فلان")).not.toBeNull();
    expect(validateParentUsername("abu fulan")).not.toBeNull();
    expect(validateParentUsername("abu@fulan")).not.toBeNull();
  });
});

describe("كلمة مرور الولي", () => {
  it(`الحد الأدنى ${PARENT_PASSWORD_MIN} أحرف`, () => {
    expect(PARENT_PASSWORD_MIN).toBe(8);
    expect(validateParentPassword("1234567")).not.toBeNull();
    expect(validateParentPassword("12345678")).toBeNull();
  });

  it("سقف ٢٠٠ حرف", () => {
    expect(validateParentPassword("x".repeat(201))).not.toBeNull();
    expect(validateParentPassword("x".repeat(200))).toBeNull();
  });
});

describe("البريد الوهمي", () => {
  it("يُبنى من اسم الدخول على نطاق .invalid", () => {
    expect(placeholderParentEmail("abu.fulan")).toBe(`abu.fulan@${PARENT_PLACEHOLDER_DOMAIN}`);
    expect(PARENT_PLACEHOLDER_DOMAIN.endsWith(".invalid")).toBe(true);
  });

  it("يُعرَف الوهمي دون غيره", () => {
    expect(isPlaceholderParentEmail("abu@parent.invalid")).toBe(true);
    expect(isPlaceholderParentEmail("ABU@Parent.Invalid")).toBe(true);
    expect(isPlaceholderParentEmail("abu@example.com")).toBe(false);
  });

  it("publicParentEmail لا يُظهر الوهمي أبداً", () => {
    expect(publicParentEmail("abu@parent.invalid")).toBe("");
    expect(publicParentEmail("abu@example.com")).toBe("abu@example.com");
  });
});

describe("displayParentLogin", () => {
  it("حساب بلا بريد حقيقي ⇒ اسم الدخول", () => {
    expect(displayParentLogin({ username: "abu.fulan", email: "abu.fulan@parent.invalid" })).toBe("abu.fulan");
  });

  it("حساب ببريد حقيقي ⇒ البريد", () => {
    expect(displayParentLogin({ username: "abu.fulan", email: "abu@example.com" })).toBe("abu@example.com");
  });

  it("حساب قديم بلا اسم دخول ⇒ البريد", () => {
    expect(displayParentLogin({ username: null, email: "abu@example.com" })).toBe("abu@example.com");
  });
});

describe("parseLoginIdentifier", () => {
  it("ما فيه @ ⇒ اسم دخول موحَّد", () => {
    expect(parseLoginIdentifier(" Abu.Fulan٢ ")).toEqual({ kind: "username", value: "abu.fulan2" });
  });

  it("فيه @ ⇒ بريد بحروف صغيرة", () => {
    expect(parseLoginIdentifier(" Abu@Example.com ")).toEqual({ kind: "email", value: "abu@example.com" });
  });

  it("بريد وهمي ⇒ null (لا يُستخدم للدخول)", () => {
    expect(parseLoginIdentifier("abu.talib@parent.invalid")).toBeNull();
  });

  it("فارغ ⇒ null", () => {
    expect(parseLoginIdentifier("   ")).toBeNull();
  });
});
