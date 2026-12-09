import { describe, expect, it } from "vitest";
import { STAGES, type HalaqahStage } from "./halaqah-stage";
import {
  ALL_TEACHER_HREFS,
  MORE_GROUPS,
  PRIMARY_KEYS,
  QUEUE_ROUTE_READY,
  primaryItems,
  primaryKeyForPath,
  titleForPath,
  wardsEntryHref,
  wardsTabsFor,
  type TeacherNavCtx,
} from "./teacher-nav";

const STAGE_CASES: (HalaqahStage | null)[] = [...STAGES, null];

function ctx(stage: HalaqahStage | null, hasMosque = false, queueReady = false): TeacherNavCtx {
  return { stage, hasMosque, queueReady };
}

describe("teacher-nav — القائمة الأساسية", () => {
  it("خمسة عناصر بالضبط وبينها الحضور (FR-006)", () => {
    expect(PRIMARY_KEYS).toEqual(["today", "attendance", "wards", "students", "more"]);
    expect(PRIMARY_KEYS).toContain("attendance");
    expect(primaryItems(ctx(null)).map((i) => i.key)).toEqual([...PRIMARY_KEYS]);
  });

  it("المزيد رابط إلى /more، والأوراد تتبع مدخل الفئة", () => {
    const items = primaryItems(ctx("primary"));
    expect(items.find((i) => i.key === "more")?.href).toBe("/more");
    expect(items.find((i) => i.key === "wards")?.href).toBe("/record");
    expect(items.find((i) => i.key === "today")?.href).toBe("/");
    expect(items.find((i) => i.key === "wards")?.label).toBe("الأوراد");
  });

  it("الطابور مغلق افتراضياً حتى يُدمج 002", () => {
    expect(QUEUE_ROUTE_READY).toBe(false);
  });
});

describe("teacher-nav — الأوراد بحسب مستوى الحلقة", () => {
  it("مدخل الأوراد: /record للابتدائي و/inbox لغيره", () => {
    expect(wardsEntryHref(ctx("primary"))).toBe("/record");
    expect(wardsEntryHref(ctx("intermediate"))).toBe("/inbox");
    expect(wardsEntryHref(ctx("secondary"))).toBe("/inbox");
    expect(wardsEntryHref(ctx("university"))).toBe("/inbox");
    expect(wardsEntryHref(ctx("university", false, true))).toBe("/inbox");
    expect(wardsEntryHref(ctx(null))).toBe("/inbox");
  });

  it("تبويبات كل مستوى حسب جدول الخطة", () => {
    const hrefs = (c: TeacherNavCtx) => wardsTabsFor(c).map((t) => t.href);
    expect(hrefs(ctx("primary"))).toEqual(["/record", "/inbox", "/recitations"]);
    expect(hrefs(ctx("intermediate"))).toEqual(["/inbox", "/recitations"]);
    expect(hrefs(ctx("secondary"))).toEqual(["/inbox", "/recitations"]);
    expect(hrefs(ctx("university"))).toEqual(["/inbox", "/recitations"]);
    expect(hrefs(ctx(null))).toEqual(["/inbox", "/recitations"]);
  });

  it("الطابور يظهر للجامعي فقط وعند queueReady فقط", () => {
    const hrefs = (c: TeacherNavCtx) => wardsTabsFor(c).map((t) => t.href);
    expect(hrefs(ctx("university", false, true))).toEqual(["/inbox", "/recitations", "/queue"]);
    for (const stage of ["primary", "intermediate", "secondary", null] as const) {
      expect(hrefs(ctx(stage, false, true))).not.toContain("/queue");
    }
  });

  it("أسماء التبويبات بالمصطلحات المعتمدة", () => {
    const labels = wardsTabsFor(ctx("primary")).map((t) => t.label);
    expect(labels).toEqual(["تسجيل الورد", "أوراد الطلاب", "التلاوات"]);
  });
});

describe("teacher-nav — primaryKeyForPath", () => {
  const cases: [string, string][] = [
    ["/", "today"],
    ["/attendance", "attendance"],
    ["/record", "wards"],
    ["/inbox", "wards"],
    ["/recitations", "wards"],
    ["/queue", "wards"],
    ["/students", "students"],
    ["/students/invites", "students"],
    ["/students/import", "students"],
    ["/students/abc", "students"],
    ["/more", "more"],
    ["/messages", "more"],
    ["/pairing", "more"],
    ["/schedule", "more"],
    ["/plans", "more"],
    ["/exams", "more"],
    ["/exams/2", "more"],
    ["/discipline", "more"],
    ["/discipline/sheet", "more"],
    ["/discipline/print", "more"],
    ["/cases", "more"],
    ["/cases/1", "more"],
    ["/visits", "more"],
    ["/reports", "more"],
    ["/settings", "more"],
    ["/help", "more"],
    ["/suggest", "more"],
    ["/join-mosque", "more"],
  ];

  for (const [path, key] of cases) {
    it(`${path} ⇒ ${key}`, () => {
      expect(primaryKeyForPath(path)).toBe(key);
    });
  }

  it("مسار مجهول ⇒ المزيد", () => {
    expect(primaryKeyForPath("/something-new")).toBe("more");
    expect(primaryKeyForPath("")).toBe("more");
  });

  it("المطابقة على حدود المقاطع: /students-x ليس تابعاً للطلاب", () => {
    expect(primaryKeyForPath("/students-x")).toBe("more");
    expect(primaryKeyForPath("/attendancex")).toBe("more");
  });

  it("يتجاهل الشرطة الأخيرة والاستعلام", () => {
    expect(primaryKeyForPath("/students/")).toBe("students");
    expect(primaryKeyForPath("/inbox?x=1")).toBe("wards");
  });
});

describe("teacher-nav — لا مسار يضيع (FR-007/009)", () => {
  it("المسارات القديمة + /record في السجل، بلا الاختبارات (قاعدة المالك 2026-12-08)", () => {
    expect(ALL_TEACHER_HREFS).toHaveLength(18);
    expect(new Set(ALL_TEACHER_HREFS).size).toBe(18);
    expect(ALL_TEACHER_HREFS).toContain("/record");
    expect(ALL_TEACHER_HREFS).not.toContain("/exams");
  });

  for (const stage of STAGE_CASES) {
    for (const hasMosque of [true, false]) {
      for (const queueReady of [true, false]) {
        const c = ctx(stage, hasMosque, queueReady);
        it(`كل مسار يصل إليه المعلّم — ${stage ?? "legacy"} / جامع=${hasMosque} / طابور=${queueReady}`, () => {
          const reachable = new Set<string>([
            ...primaryItems(c).map((i) => i.href),
            ...wardsTabsFor(c).map((t) => t.href),
            ...MORE_GROUPS(c).flatMap((g) => g.items.map((i) => i.href)),
          ]);
          for (const href of ALL_TEACHER_HREFS) {
            // /visits و/messages للمستقل مخفيان عمداً (قرار 2؛ المراسلة مرتبطة بالجامع)، و/record لا يخصّ إلا حلقات الابتدائي (الدستور VII)
            if ((href === "/visits" || href === "/messages") && !hasMosque) continue;
            if (href === "/record" && stage !== "primary") continue;
            expect(reachable.has(href), `${href} ضائع`).toBe(true);
          }
        });
      }
    }
  }

  it("/record للابتدائي أساسي، و/queue تبويب حين queueReady للجامعي (T020)", () => {
    const primary = ctx("primary");
    expect(primaryItems(primary).map((i) => i.href)).toContain("/record");
    expect(wardsTabsFor(primary).map((t) => t.href)).toContain("/record");
    const uni = ctx("university", false, true);
    expect(wardsTabsFor(uni).map((t) => t.href)).toContain("/queue");
    expect(primaryKeyForPath("/queue")).toBe("wards");
    expect(wardsTabsFor(ctx("university")).map((t) => t.href)).not.toContain("/queue");
  });

  it("روابط الدعوة تظهر في المزيد أيضاً (قرار المالك)", () => {
    const hrefs = MORE_GROUPS(ctx(null)).flatMap((g) => g.items.map((i) => i.href));
    expect(hrefs).toContain("/students/invites");
  });

  it("لا رابط مكرر داخل المزيد ولا تعارض مع القائمة الأساسية", () => {
    const c = ctx("university", true, true);
    const moreHrefs = MORE_GROUPS(c).flatMap((g) => g.items.map((i) => i.href));
    expect(new Set(moreHrefs).size).toBe(moreHrefs.length);
    const primary = primaryItems(c).map((i) => i.href);
    for (const href of moreHrefs) expect(primary).not.toContain(href);
  });
});

describe("teacher-nav — مجموعة الجامع", () => {
  it("غائبة كلياً حين hasMosque=false (لا عنوان فارغ ولا زيارات)", () => {
    const groups = MORE_GROUPS(ctx(null, false));
    expect(groups.some((g) => g.id === "mosque")).toBe(false);
    expect(groups.flatMap((g) => g.items.map((i) => i.href))).not.toContain("/visits");
    expect(groups.every((g) => g.items.length > 0)).toBe(true);
  });

  it("حاضرة بزيارات المشرف حين hasMosque=true", () => {
    const groups = MORE_GROUPS(ctx(null, true));
    const mosque = groups.find((g) => g.id === "mosque");
    expect(mosque?.items.map((i) => i.href)).toEqual(["/visits"]);
  });

  it("الرسائل وشارتها للجامعي فقط (المراسلة مرتبطة بالجامع على الخادم)", () => {
    const standalone = MORE_GROUPS(ctx(null, false));
    expect(standalone.some((g) => g.id === "contact")).toBe(false);
    expect(standalone.flatMap((g) => g.items.map((i) => i.href))).not.toContain("/messages");
    expect(standalone.flatMap((g) => g.items).some((i) => i.badge === "messages")).toBe(false);
    expect(primaryItems(ctx(null, false)).find((i) => i.key === "more")?.badge).toBeUndefined();

    const joined = MORE_GROUPS(ctx(null, true));
    expect(joined.find((g) => g.id === "contact")?.items.map((i) => i.href)).toEqual(["/messages"]);
    expect(primaryItems(ctx(null, true)).find((i) => i.key === "more")?.badge).toBe("messages");
  });

  it("ثلاث مجموعات ثابتة على الأقل بعناوين ومعرّفات فريدة", () => {
    const groups = MORE_GROUPS(ctx(null, true));
    expect(groups.map((g) => g.id)).toEqual(["tasmee", "followup", "halaqah", "contact", "mosque", "account"]);
    expect(MORE_GROUPS(ctx(null, false)).map((g) => g.id)).toEqual(["tasmee", "followup", "halaqah", "account"]);
    expect(new Set(groups.map((g) => g.title)).size).toBe(groups.length);
  });
});

describe("teacher-nav — titleForPath", () => {
  const titles: [string, string][] = [
    ["/", "اليوم"],
    ["/attendance", "الحضور"],
    ["/inbox", "أوراد الطلاب"],
    ["/record", "تسجيل الورد"],
    ["/recitations", "التلاوات"],
    ["/queue", "الطابور"],
    ["/students", "الطلاب"],
    ["/students/invites", "روابط الدعوة"],
    ["/students/import", "استيراد الطلاب"],
    ["/students/abc", "الطلاب"],
    ["/messages", "الرسائل"],
    ["/pairing", "من يسمّع مع من"],
    ["/schedule", "جدول الشهر"],
    ["/plans", "الخطة الشهرية"],
    ["/exams", "الاختبارات"],
    ["/exams/2", "الاختبارات"],
    ["/discipline", "الانضباط"],
    ["/discipline/sheet", "الانضباط"],
    ["/cases", "طلاب يحتاجون متابعة"],
    ["/cases/1", "طلاب يحتاجون متابعة"],
    ["/visits", "زيارات المشرف"],
    ["/reports", "تقرير الحلقة"],
    ["/settings", "الإعدادات"],
    ["/help", "كيف أستخدم المنصة؟"],
    ["/suggest", "اقتراح / بلاغ"],
    ["/more", "المزيد"],
    ["/join-mosque", "الانضمام لجامع"],
  ];

  for (const [path, title] of titles) {
    it(`${path} ⇒ ${title}`, () => {
      expect(titleForPath(path).title).toBe(title);
    });
  }

  it("الأطول مطابقة أولاً: /students/invites لا يأخذ عنوان /students", () => {
    expect(titleForPath("/students/invites").title).not.toBe(titleForPath("/students").title);
  });

  it("مسار مجهول ⇒ عنوان المزيد دون كسر", () => {
    expect(titleForPath("/zzz").title).toBe("المزيد");
    expect(typeof titleForPath("/zzz").desc).toBe("string");
  });

  it("لا عنوان يحوي مصطلحاً ممنوعاً في الواجهة الجديدة", () => {
    const banned = ["الوارد", "مطابقة", "ثنائيات", "دراسة الحالة", "الفئة"];
    for (const [path] of titles) {
      const { title, desc } = titleForPath(path);
      for (const word of banned) {
        expect(title.includes(word), `${path}: ${title}`).toBe(false);
        expect(desc.includes(word), `${path}: ${desc}`).toBe(false);
      }
    }
  });
});
