import { describe, expect, it } from "vitest";
import { suggestPassword, suggestUsername, SUGGEST_PASSWORD_LENGTH, type RandomFill } from "./credential-suggest";
import { validateParentPassword, validateParentUsername } from "./parent-accounts";

const seq =
  (values: number[]): RandomFill =>
  (buffer) => {
    buffer[0] = values.shift() ?? 0;
    return buffer;
  };

describe("اقتراح كلمة المرور", () => {
  it("بالطول الافتراضي ومن أحرف غير ملتبسة", () => {
    const pw = suggestPassword();
    expect(pw).toHaveLength(SUGGEST_PASSWORD_LENGTH);
    expect(pw).toMatch(/^[abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789]+$/);
    expect(validateParentPassword(pw)).toBeNull();
  });

  it("يرفض العيّنات الزائدة فلا انحياز (القيمة فوق الحدّ تُعاد)", () => {
    // 0xFFFFFFFF أكبر من الحدّ ⇒ تُرفض، ثم 0 ⇒ أول حرف
    expect(suggestPassword(1, seq([0xffffffff, 0]))).toBe("a");
  });

  it("كل استدعاء مختلف", () => {
    expect(suggestPassword()).not.toBe(suggestPassword());
  });
});

describe("اقتراح اسم الدخول", () => {
  it("لاتيني صالح بقواعد الولي والطالب", () => {
    const u = suggestUsername("parent", seq([42]));
    expect(u).toBe("parent0042");
    expect(validateParentUsername(u)).toBeNull();
    expect(suggestUsername("student", seq([9999]))).toBe("student9999");
  });
});
