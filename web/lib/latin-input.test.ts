import { describe, expect, it } from "vitest";
import { hasArabicLetters, sanitizeUsername, toLatinDigits } from "./latin-input";

describe("latin-input", () => {
  it("converts Arabic-Indic and Persian digits", () => {
    expect(toLatinDigits("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    expect(toLatinDigits("۰۱۲۳۴۵۶۷۸۹")).toBe("0123456789");
    expect(toLatinDigits("ab12")).toBe("ab12");
  });
  it("detects Arabic letters", () => {
    expect(hasArabicLetters("abc")).toBe(false);
    expect(hasArabicLetters("abcأ")).toBe(true);
    expect(hasArabicLetters("ﻻ")).toBe(true);
    expect(hasArabicLetters("123")).toBe(false);
  });
  it("sanitizes usernames", () => {
    expect(sanitizeUsername("ali١٢٣")).toBe("ali123");
    expect(sanitizeUsername("علي ali_1")).toBe("ali_1");
    expect(sanitizeUsername(" a b\t")).toBe("ab");
    expect(sanitizeUsername("Ali.User-9")).toBe("Ali.User-9");
  });
});
