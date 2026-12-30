/*
  سجل تنقّل الطالب (004 / T103): مصدر الحقيقة الواحد للقائمة الأساسية
  (خمسة عناصر للكبير، أربعة للطفل)، وتبويبات «وردي»، وصفحة «المزيد»،
  وعناوين الصفحات، وأي عنصر «نشط». بلا React ولا DOM حتى يُختبر مباشرة —
  الأيقونات والشارات مفاتيح نصية تربطها الواجهة بمكوّناتها (الدستور VI).
  هذا الملف بيانات واختبارات فقط: لا يتصل بأي واجهة بعد، ولا مسار يُحذف.
  لا اختبارات (exams) هنا عمداً بقرار المالك: /student/exams تبقى في الكود
  لكنها غير قابلة للوصول من هذه الخريطة.
  الطفل = حلقة بمرحلة "primary" (المعلّم يسجّل عنه، فلا تبويب «سجّل»).
*/

import { profileFor, type HalaqahStage } from "./halaqah-stage";
import { longestMatch, normalizePath } from "./nav-path";

export type StudentNavCtx = {
  stage: HalaqahStage | null;
  classmatesEnabled: boolean;
  /** 009 US8: الطالب «عريف» ممنوح attendance.record الآن — يظهر قسم «حضور الحلقة» له فقط (الدستور VII) */
  arifAttendance?: boolean;
  /** 009: الطالب «مسؤول الأوراد» ممنوح wards.record الآن — يظهر قسم «أوراد الحلقة» له فقط */
  arifWards?: boolean;
};

/** مفاتيح الأيقونات — تربطها الواجهة بـcomponents/icons */
export type StudentIconKey =
  | "home"
  | "book"
  | "clipboard"
  | "mic"
  | "chart"
  | "menu"
  | "message"
  | "users"
  | "check"
  | "help"
  | "settings";

/** شارات تُركَّب بجانب العنصر من مكوّنات قائمة (عدّاد الرسائل…) */
export type StudentBadgeKey = "messages";

/** هل الطالب «طفل»؟ (مرحلة ابتدائي: المعلّم يسجّل الورد عنه) */
export function isChildStudent(ctx: StudentNavCtx): boolean {
  return profileFor(ctx.stage).teacherRecords;
}

/* ————— القائمة الأساسية ————— */

export const PRIMARY_KEYS = ["today", "wards", "recitations", "progress", "more"] as const;
export type PrimaryKey = (typeof PRIMARY_KEYS)[number];

export type PrimaryItem = {
  key: PrimaryKey;
  href: string;
  label: string;
  desc: string;
  icon: StudentIconKey;
  badge?: StudentBadgeKey;
};

/**
 * مسار «المزيد». ملاحظة: الصفحة /student/more غير موجودة بعد في الكود،
 * وتُنشأ في T105؛ هذا الملف يعرّف المسار فقط.
 */
export const STUDENT_MORE_HREF = "/student/more";

/** صفحة تسجيل العريف للحضور (009 US8): تظهر لمن مُنح الصلاحية فقط */
export const STUDENT_ARIF_HREF = "/student/arif";
/** صفحة مسؤول الأوراد: يسجّل ورد زميل نسيه */
export const STUDENT_ARIF_WARDS_HREF = "/student/arif/wards";

/**
 * العناصر بترتيبها الثابت.
 * الكبير (5): اليوم · وردي · تلاواتي · تقدّمي · المزيد.
 * الطفل (4): اليوم · أورادي · تقدّمي · المزيد («تلاواتي» تنتقل إلى المزيد).
 */
export function primaryItems(ctx: StudentNavCtx): PrimaryItem[] {
  const child = isChildStudent(ctx);
  const today: PrimaryItem = { key: "today", href: "/student", label: "اليوم", desc: "نظرة عامة على وردك", icon: "home" };
  const progress: PrimaryItem = { key: "progress", href: "/student/monthly", label: "تقدّمي", desc: "أداؤك شهرياً", icon: "chart" };
  const more: PrimaryItem = { key: "more", href: STUDENT_MORE_HREF, label: "المزيد", desc: "بقية أقسامك", icon: "menu", badge: "messages" };

  if (child) {
    return [
      today,
      { key: "wards", href: "/student/wards", label: "أورادي", desc: "كل أورادك وحالتها", icon: "clipboard" },
      progress,
      more,
    ];
  }
  return [
    today,
    { key: "wards", href: "/student/log", label: "وردي", desc: "سجّل حفظك ومراجعتك اليوم", icon: "book" },
    { key: "recitations", href: "/student/recitations", label: "تلاواتي", desc: "سجّل تلاوتك ويقيّمها المعلّم", icon: "mic" },
    progress,
    more,
  ];
}

/* ————— تبويبات «وردي» ————— */

export type WardsTab = {
  key: "log" | "wards";
  href: string;
  label: string;
};

/**
 * تبويبات «وردي» للكبير: «سجّل» و«أورادي». الطفل بلا تبويبات (المعلّم يسجّل عنه
 * فلا «سجّل»، وتبويب واحد لا معنى له) — و/student/log تتبع مفتاح «أورادي» لكنها لا تُعرض.
 */
export function wardsTabsFor(ctx: StudentNavCtx): WardsTab[] {
  if (isChildStudent(ctx)) return [];
  return [
    { key: "log", href: "/student/log", label: "سجّل" },
    { key: "wards", href: "/student/wards", label: "أورادي" },
  ];
}

/* ————— صفحة «المزيد» ————— */

export type MoreItem = {
  href: string;
  label: string;
  desc: string;
  icon: StudentIconKey;
  badge?: StudentBadgeKey;
};

/**
 * عناصر «المزيد» بالترتيب: الرسائل · (تلاواتي للطفل) · زملائي (إن فُعّل) · التحضير ·
 * (حضور الحلقة وأوراد الحلقة لمن مُنحهما) · المساعدة · اقتراح/بلاغ · الإعدادات (آخراً دائماً).
 */
export function moreItems(ctx: StudentNavCtx): MoreItem[] {
  const items: MoreItem[] = [
    { href: "/student/messages", label: "الرسائل", desc: "محادثاتك مع معلّمك", icon: "message", badge: "messages" },
  ];
  if (isChildStudent(ctx)) {
    items.push({ href: "/student/recitations", label: "تلاواتي", desc: "سجّل تلاوتك ويقيّمها المعلّم", icon: "mic" });
  }
  if (ctx.classmatesEnabled) {
    items.push({ href: "/student/classmates", label: "زملائي في الحلقة", desc: "أسماء طلاب حلقتك", icon: "users" });
  }
  items.push({ href: "/student/checkin", label: "التحضير", desc: "سجّل حضورك في الحلقة", icon: "check" });
  if (ctx.arifAttendance === true) {
    items.push({ href: STUDENT_ARIF_HREF, label: "حضور الحلقة", desc: "سجّل حضور زملائك اليوم", icon: "check" });
  }
  if (ctx.arifWards === true) {
    items.push({ href: STUDENT_ARIF_WARDS_HREF, label: "أوراد الحلقة", desc: "سجّل ورد زميلك إذا نسيه", icon: "clipboard" });
  }
  items.push(
    { href: "/student/help", label: "كيف أستخدم المنصة؟", desc: "دليل مهامك خطوة بخطوة", icon: "help" },
    { href: "/student/suggest", label: "اقتراح / بلاغ", desc: "شاركنا رأيك أو بلاغك", icon: "message" },
    { href: "/student/settings", label: "الإعدادات", desc: "التذكير اليومي وحسابك", icon: "settings" },
  );
  return items;
}

export type MoreGroup = { id: string; title: string; items: MoreItem[] };

/** أقسام «المزيد» بترتيب العرض: لصفحته على الجوال وللقائمة الجانبية على الشاشات العريضة */
const MORE_GROUP_DEFS: readonly { id: string; title: string; hrefs: readonly string[] }[] = [
  {
    id: "halaqah",
    title: "حلقتي",
    hrefs: ["/student/recitations", "/student/checkin", STUDENT_ARIF_HREF, STUDENT_ARIF_WARDS_HREF, "/student/classmates"],
  },
  { id: "talk", title: "التواصل", hrefs: ["/student/messages", "/student/suggest"] },
  { id: "account", title: "المساعدة والحساب", hrefs: ["/student/help", "/student/settings"] },
];

export function moreGroups(ctx: StudentNavCtx): MoreGroup[] {
  const items = moreItems(ctx);
  const known = new Set(MORE_GROUP_DEFS.flatMap((g) => g.hrefs));
  return [
    ...MORE_GROUP_DEFS.map((g) => ({ id: g.id, title: g.title, items: items.filter((i) => g.hrefs.includes(i.href)) })),
    // أي عنصر جديد لم يُصنَّف بعد لا يضيع
    { id: "other", title: "أخرى", items: items.filter((i) => !known.has(i.href)) },
  ].filter((g) => g.items.length > 0);
}

/**
 * كل أنماط المسارات القابلة للوصول من الخريطة (القائمة الأساسية + التبويبات + المزيد).
 * تُستعمل لاختبار «لا صفحة بلا بيت» — لا صفحات فرعية موثّقة للطالب.
 */
export function navRoutePatterns(ctx: StudentNavCtx): string[] {
  const set = new Set<string>();
  for (const i of primaryItems(ctx)) set.add(i.href);
  for (const t of wardsTabsFor(ctx)) set.add(t.href);
  for (const m of moreItems(ctx)) set.add(m.href);
  // الطفل: /student/log تتبع «أورادي» (مفتاح نشط) لكنها ليست تبويباً ولا عنصراً
  return [...set];
}

/* ————— مطابقة المسار ————— */

const PRIMARY_PREFIXES: readonly { prefix: string; key: PrimaryKey }[] = [
  { prefix: "/student/log", key: "wards" },
  { prefix: "/student/wards", key: "wards" },
  { prefix: "/student/recitations", key: "recitations" },
  { prefix: "/student/monthly", key: "progress" },
  { prefix: "/student/more", key: "more" },
];

/**
 * أي عنصر أساسي «نشط» لمسار ما. «اليوم» مطابقة تامة، ومسار مجهول ⇒ المزيد.
 * بلا ctx يُعامَل الطالب كبيراً؛ وللطفل تنتقل «تلاواتي» إلى المزيد (لا مفتاح recitations لديه).
 */
export function primaryKeyForPath(pathname: string, ctx?: StudentNavCtx): PrimaryKey {
  const path = normalizePath(pathname);
  if (path === "/student") return "today";
  const key = longestMatch(path, PRIMARY_PREFIXES)?.key ?? "more";
  if (key === "recitations" && ctx && isChildStudent(ctx)) return "more";
  return key;
}

export type RouteTitle = { title: string; desc: string };

const ROUTE_TITLES: readonly (RouteTitle & { prefix: string })[] = [
  { prefix: "/student/log", title: "سجّل وردي", desc: "سجّل حفظك ومراجعتك اليوم" },
  { prefix: "/student/wards", title: "أورادي", desc: "كل أورادك وحالتها" },
  { prefix: "/student/recitations", title: "تلاواتي", desc: "سجّل تلاوتك ويقيّمها المعلّم" },
  { prefix: "/student/monthly", title: "تقدّمي", desc: "أداؤك شهرياً" },
  { prefix: "/student/messages", title: "الرسائل", desc: "محادثاتك مع معلّمك" },
  { prefix: "/student/classmates", title: "زملائي في الحلقة", desc: "أسماء طلاب حلقتك" },
  { prefix: "/student/checkin", title: "التحضير", desc: "سجّل حضورك في الحلقة" },
  { prefix: "/student/arif", title: "حضور الحلقة", desc: "سجّل حضور زملائك اليوم" },
  { prefix: "/student/arif/wards", title: "أوراد الحلقة", desc: "سجّل ورد زميلك إذا نسيه" },
  { prefix: "/student/help", title: "كيف أستخدم المنصة؟", desc: "دليل مهامك خطوة بخطوة" },
  { prefix: "/student/suggest", title: "اقتراح / بلاغ", desc: "شاركنا رأيك أو بلاغك" },
  { prefix: "/student/settings", title: "الإعدادات", desc: "التذكير اليومي وحسابك" },
  { prefix: "/student/more", title: "المزيد", desc: "بقية أقسامك" },
  // عنوان فقط: صفحة الاختبارات تبقى بالكود وتُفتح من رابط مباشر، ولا عنصر لها بالقائمة (قرار المالك)
  { prefix: "/student/exams", title: "اختباراتي", desc: "نتائج اختبارات الحفظ" },
];

const HOME_TITLE: RouteTitle = { title: "اليوم", desc: "نظرة عامة على وردك" };
const FALLBACK_TITLE: RouteTitle = { title: "المزيد", desc: "بقية أقسامك" };

/** عنوان الصفحة ووصفها للشريط العلوي */
export function titleForPath(pathname: string): RouteTitle {
  const path = normalizePath(pathname);
  if (path === "/student") return HOME_TITLE;
  const hit = longestMatch(path, ROUTE_TITLES);
  return hit ? { title: hit.title, desc: hit.desc } : FALLBACK_TITLE;
}
