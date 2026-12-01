import { describe, expect, it } from "vitest";
import { safeGoogleAvatar } from "./google-avatar";

describe("safeGoogleAvatar", () => {
  it("يقبل رابط صورة جوجل https", () => {
    expect(safeGoogleAvatar("https://lh3.googleusercontent.com/a/abc=s96-c")).toBe(
      "https://lh3.googleusercontent.com/a/abc=s96-c",
    );
  });

  it("يرفض http ونطاقات أخرى ومشابهات خادعة", () => {
    expect(safeGoogleAvatar("http://lh3.googleusercontent.com/a")).toBeNull();
    expect(safeGoogleAvatar("https://evil.com/a.png")).toBeNull();
    expect(safeGoogleAvatar("https://googleusercontent.com/a")).toBeNull();
    expect(safeGoogleAvatar("https://evilgoogleusercontent.com/a")).toBeNull();
    expect(safeGoogleAvatar("https://lh3.googleusercontent.com.evil.com/a")).toBeNull();
    expect(safeGoogleAvatar("https://user:pw@lh3.googleusercontent.com/a")).toBeNull();
    expect(safeGoogleAvatar("javascript:alert(1)")).toBeNull();
  });

  it("يرفض القيم غير الصالحة", () => {
    expect(safeGoogleAvatar(undefined)).toBeNull();
    expect(safeGoogleAvatar(null)).toBeNull();
    expect(safeGoogleAvatar(42)).toBeNull();
    expect(safeGoogleAvatar("")).toBeNull();
    expect(safeGoogleAvatar("not a url")).toBeNull();
    expect(safeGoogleAvatar(`https://lh3.googleusercontent.com/${"a".repeat(1100)}`)).toBeNull();
  });
});
