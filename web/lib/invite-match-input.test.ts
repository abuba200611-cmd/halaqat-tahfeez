import { describe, expect, it } from "vitest";
import { parseMatchInput, parseUsername, type RawMatchInput } from "./invite-match-input";

/*
  007 — التحقق من مدخلات المطابقة (نقي). كل الأرقام والأسماء وهمية.
  الرسائل عامة: لا تذكر سجلات ولا مطابقة.
*/

const YEAR = 2026;

function raw(over: Partial<RawMatchInput> = {}): RawMatchInput {
  return { studentName: "طالب تجريبي", phone: "0500000001", phoneOwner: "student", ...over };
}

function ok(over: Partial<RawMatchInput> = {}) {
  const result = parseMatchInput(raw(over), YEAR);
  if (!result.ok) throw new Error(`متوقَّع نجاح: ${result.error}`);
  return result.input;
}

function fail(over: Partial<RawMatchInput> = {}) {
  const result = parseMatchInput(raw(over), YEAR);
  if (result.ok) throw new Error("متوقَّع فشل");
  return result.error;
}

describe("الجوال الإلزامي", () => {
  it("الفارغ أو الغائب أو غير النص ⇒ خطأ", () => {
    expect(fail({ phone: "" })).toBeTruthy();
    expect(fail({ phone: "   " })).toBeTruthy();
    expect(fail({ phone: undefined })).toBeTruthy();
    expect(fail({ phone: 500000001 })).toBeTruthy();
  });

  it("الأرقام العربية والفارسية تتحوّل لاتينية", () => {
    expect(ok({ phone: "٠٥٠٠٠٠٠٠٠١" }).phoneDigits).toBe("0500000001");
    expect(ok({ phone: "۰۵۰۰۰۰۰۰۰۱" }).phoneDigits).toBe("0500000001");
  });

  it("الحدّان: 7 أرقام تُقبل و6 تُرفض؛ 15 تُقبل و16 تُرفض", () => {
    expect(ok({ phone: "1234567" }).phoneDigits).toBe("1234567");
    expect(fail({ phone: "123456" })).toBeTruthy();
    expect(ok({ phone: "1".repeat(15) }).phoneDigits).toHaveLength(15);
    expect(fail({ phone: "1".repeat(16) })).toBeTruthy();
  });

  it("+966 والصفر البادئ يعطيان المفتاح نفسه (آخر 9 أرقام)", () => {
    const local = ok({ phone: "0500000001" });
    const intl = ok({ phone: "+966 500 000 001" });
    expect(local.phoneKey).toBe("500000001");
    expect(intl.phoneKey).toBe(local.phoneKey);
    expect(intl.phoneDigits).toBe("966500000001");
  });

  it("المُخرَج يحمل phoneKey وphoneDigits وphoneOwner وsecondPhoneDigits", () => {
    const input = ok({ phone: "0500000001", phoneOwner: "parent", secondPhone: "0500000002" });
    expect(input).toMatchObject({
      phoneKey: "500000001",
      phoneDigits: "0500000001",
      phoneOwner: "parent",
      secondPhoneKey: "500000002",
      secondPhoneDigits: "0500000002",
    });
  });
});

describe("صاحب الرقم (phoneOwner) إلزامي", () => {
  it("student وparent يُقبلان", () => {
    expect(ok({ phoneOwner: "student" }).phoneOwner).toBe("student");
    expect(ok({ phoneOwner: "parent" }).phoneOwner).toBe("parent");
  });

  it("الغائب أو أي قيمة أخرى ⇒ خطأ عام", () => {
    expect(fail({ phoneOwner: undefined })).toBeTruthy();
    expect(fail({ phoneOwner: "" })).toBeTruthy();
    expect(fail({ phoneOwner: "teacher" })).toBeTruthy();
    expect(fail({ phoneOwner: "STUDENT" })).toBeTruthy();
    expect(fail({ phoneOwner: 1 })).toBeTruthy();
  });
});

describe("الجوال الثاني الاختياري", () => {
  it("الفارغ أو الغائب ⇒ null", () => {
    expect(ok({ secondPhone: "" }).secondPhoneDigits).toBeNull();
    expect(ok({ secondPhone: "  " }).secondPhoneKey).toBeNull();
    expect(ok({}).secondPhoneDigits).toBeNull();
  });

  it("المطابق للأول بالمفتاح ⇒ null (بصيغة مختلفة أيضاً)", () => {
    expect(ok({ phone: "0500000001", secondPhone: "0500000001" }).secondPhoneDigits).toBeNull();
    expect(ok({ phone: "0500000001", secondPhone: "+966500000001" }).secondPhoneKey).toBeNull();
  });

  it("غير الصالح شكلاً ⇒ خطأ", () => {
    expect(fail({ secondPhone: "12" })).toBeTruthy();
  });
});

describe("سنة الميلاد الاختيارية", () => {
  it("الفارغة ⇒ null", () => {
    expect(ok({ birthYear: "" }).birthYear).toBeNull();
    expect(ok({ birthYear: undefined }).birthYear).toBeNull();
    expect(ok({ birthYear: null }).birthYear).toBeNull();
  });

  it("«٢٠١٢» العربية ⇒ 2012، والنص اللاتيني والرقم يُقبلان", () => {
    expect(ok({ birthYear: "٢٠١٢" }).birthYear).toBe(2012);
    expect(ok({ birthYear: "2012" }).birthYear).toBe(2012);
    expect(ok({ birthYear: 2012 }).birthYear).toBe(2012);
  });

  it("خارج المدى أو نص ⇒ خطأ", () => {
    expect(fail({ birthYear: "1800" })).toBeTruthy();
    expect(fail({ birthYear: String(YEAR + 1) })).toBeTruthy();
    expect(fail({ birthYear: "abcd" })).toBeTruthy();
    expect(fail({ birthYear: "20" })).toBeTruthy();
  });
});

describe("الاسم", () => {
  it("يُحوَّل إلى كلمات (≥ 1)", () => {
    expect(ok({ studentName: "  أحمد   عبد الله " }).nameTokens).toEqual(["احمد", "عبدالله"]);
  });

  it("بلا كلمات ⇒ خطأ", () => {
    expect(fail({ studentName: "" })).toBeTruthy();
    expect(fail({ studentName: "   " })).toBeTruthy();
    expect(fail({ studentName: undefined })).toBeTruthy();
    expect(fail({ studentName: 12 })).toBeTruthy();
  });
});

describe("اسم المستخدم داخل parseMatchInput", () => {
  it("يُتحقَّق منه حين يرد ويُعاد في المُخرَج", () => {
    expect(ok({ username: "student.one" }).username).toBe("student.one");
  });

  it("الوارد غير الصالح ⇒ خطأ، والغائب لا يُفحص (يعيد فارغاً)", () => {
    expect(fail({ username: "ab" })).toBeTruthy();
    expect(ok({}).username).toBe("");
  });
});

describe("رسائل الخطأ عامة", () => {
  it("لا تذكر سجلاً ولا مطابقة ولا قيم الإدخال", () => {
    const messages = [
      fail({ phone: "" }),
      fail({ phoneOwner: "x" }),
      fail({ birthYear: "1800" }),
      fail({ studentName: "" }),
      fail({ phone: "123" }),
    ];
    for (const message of messages) {
      expect(message).not.toMatch(/سجل|مطابق|مستورد|لا يوجد/);
      expect(message).not.toContain("123");
    }
  });
});

describe("parseUsername", () => {
  function name(value: unknown, strict = false) {
    return parseUsername(value, strict ? { strictCase: true } : undefined);
  }

  it("الصالح يُقبل كما هو", () => {
    expect(name("ali_2012")).toEqual({ ok: true, username: "ali_2012" });
    expect(name("a.b-c")).toEqual({ ok: true, username: "a.b-c" });
  });

  it("الأرقام العربية ⇒ لاتينية، والحروف الكبيرة تُصغَّر (قاعدة مسار المشرف)", () => {
    expect(name("Ali١٢")).toEqual({ ok: true, username: "ali12" });
  });

  it("الوضع الصارم (مسار tasjeel): الحروف الكبيرة والأرقام العربية ⇒ خطأ ولا تحويل", () => {
    expect(name("Ali12", true)).toMatchObject({ ok: false });
    expect(name("ali١٢", true)).toMatchObject({ ok: false });
    expect(name("ali12", true)).toEqual({ ok: true, username: "ali12" });
  });

  it("العربية والمسافات ⇒ خطأ", () => {
    expect(name("علي123")).toMatchObject({ ok: false });
    expect(name("ali 123")).toMatchObject({ ok: false });
  });

  it("الحدّان 3 و40", () => {
    expect(name("abc")).toMatchObject({ ok: true });
    expect(name("ab")).toMatchObject({ ok: false });
    expect(name("a".repeat(40))).toMatchObject({ ok: true });
    expect(name("a".repeat(41))).toMatchObject({ ok: false });
  });

  it("غير النص أو الفارغ ⇒ خطأ برسالة اسم المستخدم", () => {
    for (const value of [undefined, null, 12, "", "   "]) {
      const result = name(value);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toMatch(/اسم المستخدم/);
    }
  });
});
