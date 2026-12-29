import { describe, expect, it } from "vitest";
import { buildProductivity, isBrowsableDate, productivityPeriod } from "./productivity";

const TODAY = "2026-12-30";

describe("productivityPeriod", () => {
  it("الشهر هجري: رجب 1448", () => {
    expect(productivityPeriod("month", TODAY, TODAY)).toEqual({
      kind: "month",
      label: "رجب ١٤٤٨ هـ",
      start: "2026-12-10",
      end: "2027-01-08",
      prev: "2026-12-09",
      next: null,
    });
  });

  it("الأسبوع من الأحد إلى السبت بتاريخ هجري", () => {
    expect(productivityPeriod("week", TODAY, TODAY)).toMatchObject({
      label: "18 رجب – 24 رجب",
      start: "2026-12-27",
      end: "2027-01-02",
      next: null,
    });
  });

  it("السابق ثم التالي يرجعان للفترة نفسها بلا فجوة", () => {
    for (const kind of ["week", "month"] as const) {
      const now = productivityPeriod(kind, TODAY, TODAY);
      const before = productivityPeriod(kind, now.prev!, TODAY);
      expect(before.end).toBe(now.prev);
      expect(before.next).toBe(now.start);
    }
  });
});

describe("isBrowsableDate", () => {
  it("يرفض المستقبل والقديم جداً والصيغة الخاطئة", () => {
    expect(isBrowsableDate(TODAY, TODAY)).toBe(true);
    for (const bad of ["2026-12-31", "1999-01-01", "2026-13-01", "abc", ""]) expect(isBrowsableDate(bad, TODAY)).toBe(false);
  });
});

describe("buildProductivity", () => {
  it("يجمع لكل طالب وللحلقة، والأكثر أولاً، ومن لا ورد له يبقى", () => {
    const result = buildProductivity(productivityPeriod("month", TODAY, TODAY), [
      { studentId: "c", name: "عمر", hifzPages: 0, reviewPages: 0 },
      { studentId: "b", name: "سعد", hifzPages: 8, reviewPages: 25 },
      { studentId: "a", name: "خالد", hifzPages: 12, reviewPages: 40 },
    ]);
    expect(result.rows.map((r) => [r.name, r.totalPages])).toEqual([["خالد", 52], ["سعد", 33], ["عمر", 0]]);
    expect(result.totals).toEqual({ hifzPages: 20, reviewPages: 65, totalPages: 85 });
  });
});
