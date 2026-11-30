import { describe, expect, it } from "vitest";
import { summarizeToday } from "./today-progress";

describe("summarizeToday — جملة تقدّم اليوم", () => {
  it("حضور مسجّل جزئياً: «سجّلت حضور 8 من 12»", () => {
    expect(summarizeToday({ present: 8, total: 12, pendingWards: 0 }).attendance).toBe("سجّلت حضور 8 من 12");
  });

  it("طلاب بلا أي تسجيل ⇒ «لم تسجّل حضور اليوم بعد»", () => {
    expect(summarizeToday({ present: 0, total: 12, pendingWards: 0 }).attendance).toBe("لم تسجّل حضور اليوم بعد");
  });

  it("بلا طلاب ⇒ «لا طلاب بعد»", () => {
    expect(summarizeToday({ present: 0, total: 0, pendingWards: 0 }).attendance).toBe("لا طلاب بعد");
  });

  it("الأرقام لاتينية كما في الواجهة الحالية ولا يتجاوز المسجَّل العدد الكلي", () => {
    expect(summarizeToday({ present: 15, total: 12, pendingWards: 0 }).attendance).toBe("سجّلت حضور 12 من 12");
    expect(summarizeToday({ present: 1234, total: 1234, pendingWards: 0 }).attendance).toBe("سجّلت حضور 1,234 من 1,234");
  });

  it("أوراد تنتظر الاعتماد بصيغة عربية صحيحة", () => {
    const wards = (n: number) => summarizeToday({ present: 0, total: 5, pendingWards: n }).wards;
    expect(wards(1)).toBe("ورد واحد ينتظر اعتمادك");
    expect(wards(2)).toBe("وردان ينتظران اعتمادك");
    expect(wards(3)).toBe("3 أوراد تنتظر اعتمادك");
    expect(wards(10)).toBe("10 أوراد تنتظر اعتمادك");
    expect(wards(11)).toBe("11 ورداً ينتظر اعتمادك");
  });

  it("صفر أوراد ⇒ «لا أوراد تنتظرك»", () => {
    expect(summarizeToday({ present: 3, total: 5, pendingWards: 0 }).wards).toBe("لا أوراد تنتظرك");
  });

  it("قيم مجهولة (null) ⇒ لا جملة بدل رقم مخترَع", () => {
    const s = summarizeToday({ present: null, total: null, pendingWards: null });
    expect(s.attendance).toBeNull();
    expect(s.wards).toBeNull();
  });

  it("مدخلات غير صالحة (سالب/NaN/لانهائي/كسر) لا تكسر", () => {
    expect(() => summarizeToday({ present: -3, total: 12, pendingWards: -1 })).not.toThrow();
    expect(summarizeToday({ present: -3, total: 12, pendingWards: -1 })).toEqual({
      attendance: "لم تسجّل حضور اليوم بعد",
      wards: "لا أوراد تنتظرك",
    });
    expect(summarizeToday({ present: Number.NaN, total: Number.NaN, pendingWards: Number.NaN })).toEqual({
      attendance: "لا طلاب بعد",
      wards: "لا أوراد تنتظرك",
    });
    expect(summarizeToday({ present: 2, total: Number.POSITIVE_INFINITY, pendingWards: Number.POSITIVE_INFINITY })).toEqual({
      attendance: "لا طلاب بعد",
      wards: "لا أوراد تنتظرك",
    });
    expect(summarizeToday({ present: 2.9, total: 5.2, pendingWards: 3.7 })).toEqual({
      attendance: "سجّلت حضور 2 من 5",
      wards: "3 أوراد تنتظر اعتمادك",
    });
  });
});
