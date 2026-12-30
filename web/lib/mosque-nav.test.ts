import { describe, expect, it } from "vitest";
import {
  MOSQUE_NAV_FEATURE_KEYS,
  allMosquesItem,
  moreGroups,
  navRoutePatterns,
  primaryItems,
  primaryKeyForPath,
  titleForPath,
  type MosqueNavCtx,
} from "./mosque-nav";
import { routePatternsOf } from "./test/nav-routes";

const allFeatures = Object.fromEntries(MOSQUE_NAV_FEATURE_KEYS.map((k) => [k, true]));
const noFeatures = Object.fromEntries(MOSQUE_NAV_FEATURE_KEYS.map((k) => [k, false]));
const full: MosqueNavCtx = { mosqueId: 5, features: allFeatures, isSuper: true };

/** صفحات موجودة بالكود عمداً خارج الخريطة: الدخول، والاختبارات (قرار المالك) */
const ALLOW_LIST = [
  "/mosque-login",
  "/mosque/[id]/exams",
  "/mosque/[id]/exams/certificates/[certId]/print",
];

/** تركيبات كثيرة: كل الميزات، لا شيء، ومفتاح واحد مفعّل، ومفتاح واحد معطّل — مع isSuper */
function combos(): MosqueNavCtx[] {
  const out: MosqueNavCtx[] = [];
  for (const isSuper of [true, false]) {
    out.push({ mosqueId: 5, features: allFeatures, isSuper }, { mosqueId: 5, features: noFeatures, isSuper }, { mosqueId: 5, features: {}, isSuper });
    for (const k of MOSQUE_NAV_FEATURE_KEYS) {
      out.push({ mosqueId: 5, features: { ...noFeatures, [k]: true }, isSuper });
      out.push({ mosqueId: 5, features: { ...allFeatures, [k]: false }, isSuper });
    }
  }
  return out;
}

const labelsOf = (ctx: MosqueNavCtx, key: string) => primaryItems(ctx).find((i) => i.key === key)?.items.map((s) => s.label);

describe("الشريط الأساسي للجامع", () => {
  it("لا يتجاوز خمسة في أي تركيبة، واليوم والحلقات والمزيد دائمة", () => {
    for (const ctx of combos()) {
      const keys = primaryItems(ctx).map((i) => i.key);
      expect(keys.length).toBeLessThanOrEqual(5);
      expect(keys).toEqual(expect.arrayContaining(["today", "halaqat", "more"]));
    }
  });

  it("بكل الميزات: خمس مجموعات بالترتيب المتفق عليه", () => {
    expect(primaryItems(full).map((i) => i.label)).toEqual(["اليوم", "الحلقات", "المتابعة", "التقارير", "المزيد"]);
    expect(primaryItems(full).map((i) => i.href)).toEqual([
      "/mosque/5",
      "/mosque/5/enrollment",
      "/mosque/5/discipline",
      "/mosque/5/reports",
      "/mosque/5/more",
    ]);
  });

  it("المجموعة تختفي حين تُعطَّل كل ميزاتها، والحلقات تبقى بمدخل اللوحة", () => {
    const none: MosqueNavCtx = { mosqueId: 5, features: noFeatures, isSuper: false };
    expect(primaryItems(none).map((i) => i.key)).toEqual(["today", "halaqat", "more"]);
    expect(primaryItems(none)[1].href).toBe("/mosque/5");
    const onlyHonor: MosqueNavCtx = { ...none, features: { ...noFeatures, honor_board: true } };
    expect(labelsOf(onlyHonor, "reports")).toEqual(["لوحة الشرف"]);
    expect(labelsOf(onlyHonor, "followup")).toBeUndefined();
    const onlyImport: MosqueNavCtx = { ...none, features: { ...noFeatures, student_import: true } };
    expect(primaryItems(onlyImport)[1].href).toBe("/mosque/5/import");
  });

  it("المتابعة بعناصرها الأربعة ولا اختبارات في أي مكان", () => {
    expect(labelsOf(full, "followup")).toEqual(["الانضباط", "تصاريح الحلقات", "زيارات المشرف", "تقييم المعلّمين"]);
    for (const ctx of combos()) {
      const followup = primaryItems(ctx).find((i) => i.key === "followup");
      expect(JSON.stringify(followup ?? {})).not.toContain("exams");
      expect(navRoutePatterns(ctx).some((p) => p.includes("exams"))).toBe(false);
      expect(JSON.stringify([primaryItems(ctx), moreGroups(ctx)])).not.toContain("exams");
    }
  });
});

describe("مجموعات «المزيد»", () => {
  it("بكل الميزات: كل المجموعات بالترتيب والعناصر المتفق عليها", () => {
    const groups = moreGroups(full);
    expect(groups.map((g) => g.title)).toEqual(["المشرف العام", "المجتمع", "الإدارة", "عام"]);
    expect(groups[0].items[0]).toMatchObject({ href: "/mosque", label: "كل الجوامع" });
    expect(groups[1].items.map((i) => i.label)).toEqual(["الأسر", "اللجان", "الأوسمة", "أرشيف الأنشطة", "الجدول الأسبوعي"]);
    expect(groups[2].items.map((i) => i.label)).toEqual(["الرسوم والاشتراكات", "تقييم الورد بالنقاط", "ربط الأنظمة", "خريطة الجامع"]);
    expect(groups[3].items.map((i) => i.label)).toEqual(["الرسائل", "كيف أستخدم المنصة؟", "اقتراح / بلاغ", "الإعدادات"]);
  });

  it("«كل الجوامع» للمشرف العام فقط وأولاً", () => {
    expect(allMosquesItem(full)).not.toBeNull();
    expect(allMosquesItem({ ...full, isSuper: false })).toBeNull();
    for (const ctx of combos()) {
      const first = moreGroups(ctx)[0];
      if (ctx.isSuper) expect(first.items[0].href).toBe("/mosque");
      else expect(moreGroups(ctx).flatMap((g) => g.items).some((i) => i.href === "/mosque")).toBe(false);
    }
  });

  it("المجموعات الفارغة تغيب، و«عام» تبقى بالمساعدة والاقتراح والإعدادات (آخراً)", () => {
    const none: MosqueNavCtx = { mosqueId: 5, features: noFeatures, isSuper: false };
    const groups = moreGroups(none);
    expect(groups.map((g) => g.id)).toEqual(["general"]);
    expect(groups[0].items.map((i) => i.label)).toEqual(["كيف أستخدم المنصة؟", "اقتراح / بلاغ", "الإعدادات"]);
    for (const ctx of combos()) {
      for (const g of moreGroups(ctx)) expect(g.items.length).toBeGreaterThan(0);
      const general = moreGroups(ctx).find((g) => g.id === "general")!;
      expect(general.items[general.items.length - 1].href).toBe("/mosque/5/settings");
    }
  });

  it("شارة الرسائل لمدير الجامع لا للمشرف العام", () => {
    const msg = (ctx: MosqueNavCtx) => moreGroups(ctx).flatMap((g) => g.items).find((i) => i.href.endsWith("/messages"));
    expect(msg({ ...full, isSuper: false })?.badge).toBe("messages");
    expect(msg(full)?.badge).toBeUndefined();
  });
});

describe("المفتاح النشط والعنوان", () => {
  it("الصفحات الفرعية تُحلّ للمجموعة الصحيحة", () => {
    expect(primaryKeyForPath("/mosque/5")).toBe("today");
    expect(primaryKeyForPath("/mosque/5/halaqah/12")).toBe("halaqat");
    expect(primaryKeyForPath("/mosque/5/enrollment")).toBe("halaqat");
    expect(primaryKeyForPath("/mosque/5/teacher-eval/3/print")).toBe("followup");
    expect(primaryKeyForPath("/mosque/5/discipline/sheets")).toBe("followup");
    expect(primaryKeyForPath("/mosque/5/supervisor-visits/2/print")).toBe("followup");
    expect(primaryKeyForPath("/mosque/5/evaluation/criteria")).toBe("reports");
    expect(primaryKeyForPath("/mosque/5/honor-board")).toBe("reports");
    expect(primaryKeyForPath("/mosque/5/families/7")).toBe("more");
    expect(primaryKeyForPath("/mosque/5/fees/1/receipt/2")).toBe("more");
    expect(primaryKeyForPath("/mosque")).toBe("more");
    expect(primaryKeyForPath("/mosque/settings")).toBe("more");
  });

  it("العناوين", () => {
    expect(titleForPath("/mosque/5").title).toBe("اليوم");
    expect(titleForPath("/mosque/5/teacher-eval/3/print").title).toBe("تقييم المعلّمين");
    expect(titleForPath("/mosque").title).toBe("كل الجوامع");
    expect(titleForPath("/mosque/settings").title).toBe("الإعدادات العامة");
    expect(titleForPath("/mosque/5/zzz").title).toBe("المزيد");
  });
});

describe("تغطية المسارات الحقيقية (الجامع)", () => {
  const pages = routePatternsOf("(mosque)");

  it("كل صفحة لها بيت في الخريطة (كل الميزات + مشرف عام) أو في قائمة الاستثناء", () => {
    const reachable = new Set(navRoutePatterns(full));
    expect(pages.filter((p) => !reachable.has(p) && !ALLOW_LIST.includes(p))).toEqual([]);
  });

  it("الاستثناءات موجودة فعلاً", () => {
    for (const p of ALLOW_LIST) expect(pages).toContain(p);
  });

  it("المسارات الموثّقة كلها صفحات حقيقية (لا غطاء لصفحة غير موجودة إلا /more المستقبلية)", () => {
    const real = new Set(pages);
    const ghosts = navRoutePatterns(full).filter((p) => !real.has(p));
    expect(ghosts).toEqual(["/mosque/[id]/more"]);
  });
});

describe("صفحة الاختبارات (عنوان فقط، بلا عنصر)", () => {
  it("العنوان «الاختبارات والشهادات» ولا تظهر في الخريطة", () => {
    expect(titleForPath("/mosque/5/exams").title).toBe("الاختبارات والشهادات");
    expect(titleForPath("/mosque/5/exams/certificates/9/print").title).toBe("الاختبارات والشهادات");
  });
});
