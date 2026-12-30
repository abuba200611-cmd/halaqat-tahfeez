import { activeSectionHref } from "./nav-path";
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
  visibleFor,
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
    ["/join-halaqah", "more"],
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
    expect(ALL_TEACHER_HREFS).toHaveLength(25);
    expect(new Set(ALL_TEACHER_HREFS).size).toBe(25);
    expect(ALL_TEACHER_HREFS).toContain("/my-ward");
    expect(ALL_TEACHER_HREFS).toContain("/team");
    expect(ALL_TEACHER_HREFS).toContain("/knights");
    expect(ALL_TEACHER_HREFS).toContain("/stats");
    expect(ALL_TEACHER_HREFS).toContain("/honor");
    expect(ALL_TEACHER_HREFS).toContain("/features");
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
            // /features للمشرف في حلقة مستقلة فقط (009): يُختبر في «مميزات حلقتي» أدناه
            if (href === "/features" || href === "/team" || href === "/productivity" || href === "/knights" || href === "/my-ward" || href === "/stats" || href === "/honor") continue;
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
    ["/students/import", "إضافة طلاب دفعة واحدة"],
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
    ["/join-halaqah", "الانضمام لحلقة"],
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

describe("teacher-nav — visibleFor (009، T028)", () => {
  const scoped = (role: "supervisor" | "assistant", features: Record<string, boolean> = {}, permissions: Record<string, boolean> = {}) =>
    ({ permissionScoped: true, role, features, permissions }) as const;

  it("حلقة جامع أصلية (access=null/غائب) أو غير مصنّفة ⇒ كل شيء ظاهر", () => {
    const item = { requires: { feature: "discipline", permission: "followup.manage", supervisorOnly: true } };
    expect(visibleFor(item, null)).toBe(true);
    expect(visibleFor(item, undefined)).toBe(true);
    expect(visibleFor(item, { ...scoped("assistant"), permissionScoped: false })).toBe(true);
  });

  it("بلا requires ⇒ ظاهر دائماً", () => {
    expect(visibleFor({}, scoped("assistant"))).toBe(true);
  });

  it("supervisorOnly يخفي المعلّم ويُظهر المشرف", () => {
    expect(visibleFor({ requires: { supervisorOnly: true } }, scoped("assistant"))).toBe(false);
    expect(visibleFor({ requires: { supervisorOnly: true } }, scoped("supervisor"))).toBe(true);
  });

  it("الميزة المعطّلة تخفي العنصر حتى عن المشرف", () => {
    expect(visibleFor({ requires: { feature: "discipline" } }, scoped("supervisor", { discipline: false }))).toBe(false);
    expect(visibleFor({ requires: { feature: "discipline" } }, scoped("assistant", { discipline: true }))).toBe(true);
    expect(visibleFor({ requires: { feature: "discipline" } }, scoped("assistant"))).toBe(false);
  });

  it("الصلاحية: المعلّم بحسب منحه، والمشرف دائماً", () => {
    const item = { requires: { permission: "wards.review" } };
    expect(visibleFor(item, scoped("assistant", {}, { "wards.review": true }))).toBe(true);
    expect(visibleFor(item, scoped("assistant", {}, { "wards.review": false }))).toBe(false);
    expect(visibleFor(item, scoped("supervisor"))).toBe(true);
  });

  it("القائمة الأساسية والتبويبات لا تحمل requires (لا تغيّر سلوك)", () => {
    const c = ctx(null, true);
    const all = [...primaryItems(c), ...wardsTabsFor(c)] as { requires?: unknown }[];
    expect(all.every((i) => i.requires === undefined)).toBe(true);
  });
});

describe("teacher-nav — مميزات حلقتي والتصفية في المزيد (009، T039)", () => {
  const hrefsOf = (c: TeacherNavCtx) => MORE_GROUPS(c).flatMap((g) => g.items.map((i) => i.href));
  const withAccess = (
    role: "supervisor" | "assistant",
    features: Record<string, boolean> = {},
    over: Partial<TeacherNavCtx> = {},
  ): TeacherNavCtx => ({
    ...ctx(null),
    access: { permissionScoped: true, role, features, permissions: {} },
    ...over,
  });

  it("المشرف في حلقة مستقلة يرى «مميزات حلقتي» في مجموعة «الحلقة»", () => {
    const groups = MORE_GROUPS(withAccess("supervisor", { discipline: true, reports: true }));
    const group = groups.find((g) => g.id === "halaqah");
    expect(group?.items.map((i) => i.href)).toContain("/features");
    expect(group?.items.find((i) => i.href === "/features")?.label).toBe("مميزات حلقتي");
  });

  it("المعلّم لا يراها", () => {
    expect(hrefsOf(withAccess("assistant", { discipline: true, reports: true }))).not.toContain("/features");
  });

  it("حلقة جامع أصلية (access=null) أو حلقة بجامع: لا تظهر", () => {
    expect(hrefsOf(ctx(null))).not.toContain("/features");
    expect(hrefsOf(ctx(null, true))).not.toContain("/features");
    expect(hrefsOf(withAccess("supervisor", {}, { hasMosque: true }))).not.toContain("/features");
  });

  it("تعطيل الانضباط أو التقرير يخفي مدخليهما، وتفعيلهما يعيدهما (FR-024)", () => {
    const off = hrefsOf(withAccess("supervisor", { discipline: false, reports: false }));
    expect(off).not.toContain("/discipline");
    expect(off).not.toContain("/reports");
    const on = hrefsOf(withAccess("supervisor", { discipline: true, reports: true }));
    expect(on).toContain("/discipline");
    expect(on).toContain("/reports");
  });

  it("حلقة الجامع الأصلية تحتفظ بالانضباط والتقرير دائماً", () => {
    expect(hrefsOf(ctx(null, true))).toEqual(expect.arrayContaining(["/discipline", "/reports"]));
  });

  it("المسار /features له عنوان", () => {
    expect(titleForPath("/features").title).toBe("مميزات حلقتي");
  });
});

describe("teacher-nav — فريق الحلقة (009، T073)", () => {
  const hrefsOf = (c: TeacherNavCtx) => MORE_GROUPS(c).flatMap((g) => g.items.map((i) => i.href));
  const withAccess = (role: "supervisor" | "assistant", over: Partial<TeacherNavCtx> = {}): TeacherNavCtx => ({
    ...ctx(null),
    access: { permissionScoped: true, role, features: {}, permissions: {} },
    ...over,
  });

  it("المشرف في حلقة بصلاحيات فردية يرى «فريق الحلقة» في مجموعة «الحلقة»", () => {
    const group = MORE_GROUPS(withAccess("supervisor")).find((g) => g.id === "halaqah");
    const item = group?.items.find((i) => i.href === "/team");
    expect(item?.label).toBe("فريق الحلقة");
  });

  it("تظهر أيضاً لحلقة بدأت مستقلة ثم انضمّت لجامع", () => {
    expect(hrefsOf(withAccess("supervisor", { hasMosque: true }))).toContain("/team");
  });

  it("المعلّم لا يراها", () => {
    expect(hrefsOf(withAccess("assistant"))).not.toContain("/team");
  });

  it("حلقة الجامع الأصلية (access=null): لا تظهر", () => {
    expect(hrefsOf(ctx(null))).not.toContain("/team");
    expect(hrefsOf(ctx(null, true))).not.toContain("/team");
  });

  it("المسار /team له عنوان", () => {
    expect(titleForPath("/team").title).toBe("فريق الحلقة");
  });
});

describe("teacher-nav — قائمة اللابتوب بلا «المزيد»", () => {
  const groups = MORE_GROUPS(ctx(null, true));

  it("الصفحة الداخلية تميّز عنصرها، والأطول أولاً", () => {
    expect(activeSectionHref("/plans", groups)).toBe("/plans");
    expect(activeSectionHref("/cases/12", groups)).toBe("/cases");
    expect(activeSectionHref("/students/invites", groups)).toBe("/students/invites");
  });

  it("الصفحات الأساسية لا تطابق شيئاً", () => {
    for (const path of ["/", "/attendance", "/students", "/students/s1", "/inbox"]) expect(activeSectionHref(path, groups)).toBeNull();
  });
});

describe("teacher-nav — لوحة المتميزين (009، T116)", () => {
  const hrefsOf = (c: TeacherNavCtx) => MORE_GROUPS(c).flatMap((g) => g.items.map((i) => i.href));
  const withAccess = (
    role: "supervisor" | "assistant",
    features: Record<string, boolean> = { knights: true },
    over: Partial<TeacherNavCtx> = {},
  ): TeacherNavCtx => ({
    ...ctx(null),
    access: { permissionScoped: true, role, features, permissions: {} },
    ...over,
  });

  it("المشرف والمعلّم يريانها في «المتابعة» حين الميزة مفعّلة", () => {
    for (const role of ["supervisor", "assistant"] as const) {
      const item = MORE_GROUPS(withAccess(role))
        .find((g) => g.id === "followup")
        ?.items.find((i) => i.href === "/knights");
      expect(item?.label).toBe("لوحة المتميزين");
    }
  });

  it("إطفاء الميزة يخفيها (FR-125)", () => {
    expect(hrefsOf(withAccess("supervisor", { knights: false }))).not.toContain("/knights");
    expect(hrefsOf(withAccess("assistant", {}))).not.toContain("/knights");
  });

  it("حلقة الجامع الأصلية (access=null): لا تظهر", () => {
    expect(hrefsOf(ctx(null))).not.toContain("/knights");
    expect(hrefsOf(ctx(null, true))).not.toContain("/knights");
  });

  it("«الإنتاجية» للمشرف وحده، ولا تظهر لحلقة الجامع الأصلية", () => {
    expect(hrefsOf(withAccess("supervisor"))).toContain("/productivity");
    expect(hrefsOf(withAccess("assistant"))).not.toContain("/productivity");
    expect(hrefsOf(ctx(null, true))).not.toContain("/productivity");
    expect(titleForPath("/productivity").title).toBe("الإنتاجية");
  });

  it("المسار /knights له عنوان", () => {
    expect(titleForPath("/knights").title).toBe("لوحة المتميزين");
  });
});

describe("teacher-nav — الإحصائيات ولوحة الشرف (009، T142)", () => {
  const hrefsOf = (c: TeacherNavCtx) => MORE_GROUPS(c).flatMap((g) => g.items.map((i) => i.href));
  const withAccess = (
    role: "supervisor" | "assistant",
    features: Record<string, boolean> = { stats: true, honor_board: true },
    over: Partial<TeacherNavCtx> = {},
  ): TeacherNavCtx => ({
    ...ctx(null),
    access: { permissionScoped: true, role, features, permissions: {} },
    ...over,
  });

  it("المشرف والمعلّم يريانهما في «المتابعة» حين الميزتان مفعّلتان", () => {
    for (const role of ["supervisor", "assistant"] as const) {
      const items = MORE_GROUPS(withAccess(role)).find((g) => g.id === "followup")?.items ?? [];
      expect(items.find((i) => i.href === "/stats")?.label).toBe("إحصائيات الحلقة");
      expect(items.find((i) => i.href === "/honor")?.label).toBe("لوحة الشرف");
    }
  });

  it("إطفاء كل ميزة يخفي عنصرها وحده", () => {
    const noStats = hrefsOf(withAccess("supervisor", { stats: false, honor_board: true }));
    expect(noStats).not.toContain("/stats");
    expect(noStats).toContain("/honor");
    const noHonor = hrefsOf(withAccess("assistant", { stats: true, honor_board: false }));
    expect(noHonor).toContain("/stats");
    expect(noHonor).not.toContain("/honor");
    expect(hrefsOf(withAccess("assistant", {}))).not.toContain("/stats");
  });

  it("حلقة الجامع الأصلية (access=null): لا تظهر", () => {
    expect(hrefsOf(ctx(null))).not.toContain("/stats");
    expect(hrefsOf(ctx(null, true))).not.toContain("/honor");
  });

  it("للمسارين عنوان", () => {
    expect(titleForPath("/stats").title).toBe("إحصائيات الحلقة");
    expect(titleForPath("/honor").title).toBe("لوحة الشرف");
  });
});

describe("teacher-nav — «وردي» (009، T126، FR-035/042)", () => {
  const hrefsOf = (c: TeacherNavCtx) => MORE_GROUPS(c).flatMap((g) => g.items.map((i) => i.href));
  const withAccess = (role: "supervisor" | "assistant", over: Partial<TeacherNavCtx> = {}): TeacherNavCtx => ({
    ...ctx(null),
    access: { permissionScoped: true, role, features: {}, permissions: {} },
    ...over,
  });

  it("المعلّم يراه في «التسميع والخطة» بلا أي صلاحية ولا ميزة", () => {
    const item = MORE_GROUPS(withAccess("assistant"))
      .find((g) => g.id === "tasmee")
      ?.items.find((i) => i.href === "/my-ward");
    expect(item?.label).toBe("وردي");
    expect(item?.requires).toBeUndefined();
  });

  it("المشرف لا يراه: «المشرف ماله ورد» (قرار المالك 2026-12-15)", () => {
    expect(hrefsOf(withAccess("supervisor"))).not.toContain("/my-ward");
    expect(hrefsOf(withAccess("supervisor", { hasMosque: true }))).not.toContain("/my-ward");
  });

  it("يبقى بعد انضمام الحلقة لجامع (FR-042)", () => {
    expect(hrefsOf(withAccess("assistant", { hasMosque: true }))).toContain("/my-ward");
  });

  it("حلقة الجامع الأصلية (access=null أو غير permissionScoped): لا يظهر", () => {
    expect(hrefsOf(ctx(null))).not.toContain("/my-ward");
    expect(hrefsOf(ctx(null, true))).not.toContain("/my-ward");
    const notScoped: TeacherNavCtx = { ...ctx(null, true), access: { permissionScoped: false, role: "assistant", features: {}, permissions: {} } };
    expect(hrefsOf(notScoped)).not.toContain("/my-ward");
  });

  it("المسار /my-ward له عنوان ولا يخطف عنصراً أساسياً", () => {
    expect(titleForPath("/my-ward").title).toBe("وردي");
    expect(primaryKeyForPath("/my-ward")).toBe("more");
  });
});
