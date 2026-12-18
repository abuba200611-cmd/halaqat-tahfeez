import { describe, expect, it } from "vitest";
import {
  addDays,
  isClosed,
  isFinal,
  isIsoDate,
  KNIGHT_GRACE_DAYS,
  lastClosedPeriod,
  monthPeriod,
  periodContaining,
  periodLengthDays,
  previousPeriod,
  recentFinalPeriods,
  weekPeriod,
} from "./periods";

describe("weekPeriod — أسبوع الأحد إلى السبت", () => {
  it("يوم الأحد يبدأ أسبوعه", () => {
    // 2026-12-13 أحد
    expect(weekPeriod("2026-12-13")).toEqual({ kind: "week", start: "2026-12-13", end: "2026-12-19" });
  });
  it("السبت يغلق أسبوعه", () => {
    expect(weekPeriod("2026-12-19")).toEqual({ kind: "week", start: "2026-12-13", end: "2026-12-19" });
  });
  it("وسط الأسبوع", () => {
    expect(weekPeriod("2026-12-16").start).toBe("2026-12-13");
  });
  it("يعبر الشهر والسنة", () => {
    expect(weekPeriod("2026-01-01")).toEqual({ kind: "week", start: "2025-12-28", end: "2026-01-03" });
  });
  it("طوله سبعة أيام دائماً", () => {
    expect(periodLengthDays(weekPeriod("2026-03-01"))).toBe(7);
  });
});

describe("monthPeriod — شهر ميلادي", () => {
  it("يناير ٣١ يوماً", () => {
    expect(monthPeriod("2026-01-15")).toEqual({ kind: "month", start: "2026-01-01", end: "2026-01-31" });
  });
  it("فبراير في سنة عادية وكبيسة", () => {
    expect(monthPeriod("2026-02-10").end).toBe("2026-02-28");
    expect(monthPeriod("2028-02-10").end).toBe("2028-02-29");
  });
  it("ديسمبر", () => {
    expect(monthPeriod("2026-12-31")).toEqual({ kind: "month", start: "2026-12-01", end: "2026-12-31" });
  });
});

describe("الفترة السابقة والمغلقة", () => {
  it("السابقة للأسبوع", () => {
    expect(previousPeriod(weekPeriod("2026-12-15"))).toEqual({ kind: "week", start: "2026-12-06", end: "2026-12-12" });
  });
  it("السابقة للشهر تعبر السنة", () => {
    expect(previousPeriod(monthPeriod("2026-01-20"))).toEqual({ kind: "month", start: "2025-12-01", end: "2025-12-31" });
  });
  it("آخر أسبوع مغلق بالنسبة ليوم الأحد هو الأسبوع المنتهي أمس", () => {
    expect(lastClosedPeriod("week", "2026-12-13")).toEqual({ kind: "week", start: "2026-12-06", end: "2026-12-12" });
  });
  it("آخر شهر مغلق في أول الشهر", () => {
    expect(lastClosedPeriod("month", "2026-12-01")).toEqual({ kind: "month", start: "2026-11-01", end: "2026-11-30" });
  });
  it("الفترة تُغلق حين end < today فقط", () => {
    const w = weekPeriod("2026-12-15");
    expect(isClosed(w, "2026-12-19")).toBe(false);
    expect(isClosed(w, "2026-12-20")).toBe(true);
  });
  it("التثبيت بعد مهلة السماح — الحد عند end+٣ وend+٤", () => {
    const ended = { kind: "week" as const, start: "2026-12-06", end: "2026-12-12" };
    const graceEnd = addDays(ended.end, KNIGHT_GRACE_DAYS);
    expect(isFinal(ended, graceEnd)).toBe(false);
    expect(isFinal(ended, addDays(graceEnd, 1))).toBe(true);
  });
  it("recentFinalPeriods يعيد ١٢ أسبوعاً نهائياً كحد أقصى", () => {
    const finals = recentFinalPeriods("week", "2027-06-01", 12);
    expect(finals).toHaveLength(12);
    expect(finals.every((p) => isFinal(p, "2027-06-01"))).toBe(true);
  });
  it("أسبوع يعبر الشهر والسنة ضمن الحدود", () => {
    expect(weekPeriod("2026-01-01")).toEqual({ kind: "week", start: "2025-12-28", end: "2026-01-03" });
    expect(previousPeriod(weekPeriod("2026-01-01")).end).toBe("2025-12-27");
  });
  it("periodContaining يفرّق النوع", () => {
    expect(periodContaining("month", "2026-12-15").start).toBe("2026-12-01");
    expect(periodContaining("week", "2026-12-15").start).toBe("2026-12-13");
  });
});

describe("isIsoDate / addDays", () => {
  it("صارم", () => {
    expect(isIsoDate("2026-02-31")).toBe(false);
    expect(isIsoDate("2026-2-3")).toBe(false);
    expect(isIsoDate("2026-12-15")).toBe(true);
    expect(isIsoDate(20261215)).toBe(false);
  });
  it("addDays", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});
