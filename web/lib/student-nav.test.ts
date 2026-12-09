import { describe, expect, it } from "vitest";
import { STAGES, type HalaqahStage } from "./halaqah-stage";
import {
  moreItems,
  navRoutePatterns,
  primaryItems,
  primaryKeyForPath,
  titleForPath,
  wardsTabsFor,
  type StudentNavCtx,
} from "./student-nav";
import { routePatternsOf } from "./test/nav-routes";

const stages: (HalaqahStage | null)[] = [null, ...STAGES];
const ctxs: StudentNavCtx[] = stages.flatMap((stage) => [
  { stage, classmatesEnabled: true },
  { stage, classmatesEnabled: false },
]);
const adult: StudentNavCtx = { stage: "secondary", classmatesEnabled: true };
const child: StudentNavCtx = { stage: "primary", classmatesEnabled: true };

/** صفحات موجودة بالكود عمداً خارج الخريطة: الدخول، والاختبارات (قرار المالك) */
const ALLOW_LIST = ["/student/exams"];

describe("القائمة الأساسية للطالب", () => {
  it("لا تتجاوز خمسة عناصر في أي تركيبة", () => {
    for (const ctx of ctxs) expect(primaryItems(ctx).length).toBeLessThanOrEqual(5);
  });

  it("الكبير خمسة بالترتيب المتفق عليه", () => {
    const items = primaryItems(adult);
    expect(items.map((i) => i.label)).toEqual(["اليوم", "وردي", "تلاواتي", "تقدّمي", "المزيد"]);
    expect(items.map((i) => i.href)).toEqual(["/student", "/student/log", "/student/recitations", "/student/monthly", "/student/more"]);
  });

  it("الطفل أربعة: أورادي بلا «سجّل» وتلاواتي في المزيد", () => {
    const items = primaryItems(child);
    expect(items).toHaveLength(4);
    expect(items.map((i) => i.label)).toEqual(["اليوم", "أورادي", "تقدّمي", "المزيد"]);
    expect(items[1].href).toBe("/student/wards");
    expect(wardsTabsFor(child)).toEqual([]);
    expect(moreItems(child).some((m) => m.href === "/student/recitations")).toBe(true);
    expect(moreItems(adult).some((m) => m.href === "/student/recitations")).toBe(false);
  });

  it("تبويبات وردي للكبير: سجّل ثم أورادي", () => {
    expect(wardsTabsFor(adult).map((t) => [t.label, t.href])).toEqual([
      ["سجّل", "/student/log"],
      ["أورادي", "/student/wards"],
    ]);
  });

  it("المزيد: الرسائل أولاً بشارة، والإعدادات آخراً، وزملائي حسب التفعيل", () => {
    const on = moreItems({ stage: null, classmatesEnabled: true });
    expect(on[0]).toMatchObject({ href: "/student/messages", badge: "messages" });
    expect(on[on.length - 1].href).toBe("/student/settings");
    expect(on.map((m) => m.href)).toContain("/student/classmates");
    const off = moreItems({ stage: null, classmatesEnabled: false });
    expect(off.map((m) => m.href)).not.toContain("/student/classmates");
    for (const ctx of ctxs) {
      const items = moreItems(ctx);
      expect(items[items.length - 1].href).toBe("/student/settings");
      expect(items.map((m) => m.href)).toEqual(expect.arrayContaining(["/student/checkin", "/student/help", "/student/suggest"]));
    }
  });

  it("لا مسار اختبارات في أي مكان", () => {
    for (const ctx of ctxs) {
      expect(navRoutePatterns(ctx).some((p) => p.includes("exams"))).toBe(false);
      expect(JSON.stringify([primaryItems(ctx), moreItems(ctx), wardsTabsFor(ctx)])).not.toContain("exams");
    }
  });
});

describe("المفتاح النشط والعنوان", () => {
  it("الصفحات الفرعية تُحلّ للعنصر الصحيح", () => {
    expect(primaryKeyForPath("/student")).toBe("today");
    expect(primaryKeyForPath("/student/")).toBe("today");
    expect(primaryKeyForPath("/student/wards")).toBe("wards");
    expect(primaryKeyForPath("/student/log")).toBe("wards");
    expect(primaryKeyForPath("/student/log", child)).toBe("wards");
    expect(primaryKeyForPath("/student/recitations", adult)).toBe("recitations");
    expect(primaryKeyForPath("/student/recitations", child)).toBe("more");
    expect(primaryKeyForPath("/student/monthly")).toBe("progress");
    expect(primaryKeyForPath("/student/settings")).toBe("more");
    expect(primaryKeyForPath("/student/unknown")).toBe("more");
  });

  it("كل مفتاح نشط يطابق عنصراً موجوداً في الشريط", () => {
    for (const ctx of ctxs) {
      const keys = new Set(primaryItems(ctx).map((i) => i.key));
      for (const path of navRoutePatterns(ctx)) expect(keys.has(primaryKeyForPath(path, ctx))).toBe(true);
    }
  });

  it("العناوين", () => {
    expect(titleForPath("/student").title).toBe("اليوم");
    expect(titleForPath("/student/wards").title).toBe("أورادي");
    expect(titleForPath("/student/monthly").title).toBe("تقدّمي");
    expect(titleForPath("/student/whatever").title).toBe("المزيد");
  });
});

describe("تغطية المسارات الحقيقية (الطالب)", () => {
  const pages = routePatternsOf("(student)");

  it("وُجدت صفحات فعلاً", () => {
    expect(pages.length).toBeGreaterThan(5);
  });

  it("كل صفحة لها بيت في الخريطة أو في قائمة الاستثناء", () => {
    const reachable = new Set(navRoutePatterns(adult));
    const orphans = pages.filter((p) => !reachable.has(p) && !ALLOW_LIST.includes(p));
    expect(orphans).toEqual([]);
  });

  it("للطفل: كل الصفحات الممكنة تصل (و/student/log تتبع أورادي)", () => {
    const reachable = new Set(navRoutePatterns(child));
    const orphans = pages.filter((p) => !reachable.has(p) && !ALLOW_LIST.includes(p) && p !== "/student/log");
    expect(orphans).toEqual([]);
    expect(primaryKeyForPath("/student/log", child)).toBe("wards");
  });

  it("الاستثناءات موجودة فعلاً (لا قائمة بيضاء قديمة)", () => {
    for (const p of ALLOW_LIST) expect(pages).toContain(p);
  });
});

describe("صفحة الاختبارات (عنوان فقط، بلا عنصر)", () => {
  it("العنوان «اختباراتي» ولا تظهر في الخريطة", () => {
    expect(titleForPath("/student/exams").title).toBe("اختباراتي");
    expect(navRoutePatterns({ stage: "secondary", classmatesEnabled: true })).not.toContain("/student/exams");
  });
});
