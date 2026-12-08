import { describe, expect, it } from "vitest";
import { moreItems, navRoutePatterns, primaryItems, primaryKeyForPath, titleForPath } from "./parent-nav";
import { routePatternsOf } from "./test/nav-routes";

const withFees = { feesEnabled: true };
const noFees = { feesEnabled: false };

/** صفحات موجودة بالكود عمداً خارج الخريطة: الدخول، والاختبارات (قرار المالك) */
const ALLOW_LIST = ["/parent/login", "/parent/exams"];

describe("القائمة الأساسية لولي الأمر", () => {
  it("أربعة مع الرسوم وثلاثة بدونها", () => {
    expect(primaryItems(withFees).map((i) => i.label)).toEqual(["أبنائي", "الرسوم", "الرسائل", "المزيد"]);
    expect(primaryItems(noFees).map((i) => i.label)).toEqual(["أبنائي", "الرسائل", "المزيد"]);
    expect(primaryItems(withFees)).toHaveLength(4);
    expect(primaryItems(noFees)).toHaveLength(3);
  });

  it("الرسائل بشارة، والمزيد بترتيبه والإعدادات آخراً", () => {
    expect(primaryItems(noFees).find((i) => i.key === "messages")?.badge).toBe("messages");
    const more = moreItems();
    expect(more.map((m) => m.href)).toEqual(["/parent/join", "/parent/help", "/parent/suggest", "/parent/settings"]);
  });

  it("لا مسار اختبارات في أي مكان", () => {
    for (const ctx of [withFees, noFees]) {
      expect(navRoutePatterns(ctx).some((p) => p.includes("exams"))).toBe(false);
      expect(JSON.stringify([primaryItems(ctx), moreItems()])).not.toContain("exams");
    }
  });
});

describe("المفتاح النشط والعنوان", () => {
  it("الصفحات الفرعية تُحلّ للعنصر الصحيح", () => {
    expect(primaryKeyForPath("/parent")).toBe("children");
    expect(primaryKeyForPath("/parent/fees")).toBe("fees");
    expect(primaryKeyForPath("/parent/fees/receipt")).toBe("fees");
    expect(primaryKeyForPath("/parent/fees/receipt", noFees)).toBe("more");
    expect(primaryKeyForPath("/parent/messages")).toBe("messages");
    expect(primaryKeyForPath("/parent/join")).toBe("more");
    expect(primaryKeyForPath("/parent/settings")).toBe("more");
    expect(primaryKeyForPath("/parent/anything")).toBe("more");
  });

  it("العناوين", () => {
    expect(titleForPath("/parent").title).toBe("أبنائي");
    expect(titleForPath("/parent/fees/receipt").title).toBe("إيصال الدفع");
    expect(titleForPath("/parent/join").title).toBe("ربط ابن");
    expect(titleForPath("/parent/zzz").title).toBe("المزيد");
  });
});

describe("تغطية المسارات الحقيقية (ولي الأمر)", () => {
  const pages = routePatternsOf("(parent)");

  it("كل صفحة لها بيت في الخريطة (الرسوم مفعّلة) أو في قائمة الاستثناء", () => {
    const reachable = new Set(navRoutePatterns(withFees));
    expect(pages.filter((p) => !reachable.has(p) && !ALLOW_LIST.includes(p))).toEqual([]);
  });

  it("الاستثناءات موجودة فعلاً", () => {
    for (const p of ALLOW_LIST) expect(pages).toContain(p);
  });
});

describe("صفحة الاختبارات (عنوان فقط، بلا عنصر)", () => {
  it("العنوان «نتائج الاختبارات» ولا تظهر في الخريطة", () => {
    expect(titleForPath("/parent/exams").title).toBe("نتائج الاختبارات");
    expect(navRoutePatterns({ feesEnabled: true })).not.toContain("/parent/exams");
  });
});
