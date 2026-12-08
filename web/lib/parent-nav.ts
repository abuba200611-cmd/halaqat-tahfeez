/*
  سجل تنقّل ولي الأمر (004 / T103): مصدر الحقيقة الواحد للقائمة الأساسية
  (أبنائي · الرسوم عند تفعيلها · الرسائل · المزيد)، وصفحة «المزيد»،
  وعناوين الصفحات، وأي عنصر «نشط». بلا React ولا DOM حتى يُختبر مباشرة.
  بيانات واختبارات فقط: لا يتصل بأي واجهة بعد. لا اختبارات (exams) هنا عمداً
  بقرار المالك: /parent/exams تبقى في الكود لكنها غير قابلة للوصول من هذه الخريطة.
*/

import { longestMatch, normalizePath } from "./nav-path";

export type ParentNavCtx = {
  feesEnabled: boolean;
};

/** مفاتيح الأيقونات — تربطها الواجهة بـcomponents/icons */
export type ParentIconKey = "home" | "clipboard" | "message" | "menu" | "mail" | "users" | "help" | "settings";

/** شارات تُركَّب بجانب العنصر من مكوّنات قائمة (عدّاد الرسائل…) */
export type ParentBadgeKey = "messages";

export const PRIMARY_KEYS = ["children", "fees", "messages", "more"] as const;
export type PrimaryKey = (typeof PRIMARY_KEYS)[number];

export type PrimaryItem = {
  key: PrimaryKey;
  href: string;
  label: string;
  desc: string;
  icon: ParentIconKey;
  badge?: ParentBadgeKey;
  /** صفحات فرعية موثّقة تتبع هذا العنصر (أنماط مسارات كاملة) */
  covers?: string[];
};

/**
 * مسار «المزيد». ملاحظة: الصفحة /parent/more غير موجودة بعد في الكود،
 * وتُنشأ لاحقاً (T105 أو ما بعده)؛ هذا الملف يعرّف المسار فقط.
 */
export const PARENT_MORE_HREF = "/parent/more";

/** العناصر بترتيبها الثابت — «الرسوم» تغيب كلياً إن لم تُفعَّل */
export function primaryItems(ctx: ParentNavCtx): PrimaryItem[] {
  const items: PrimaryItem[] = [
    { key: "children", href: "/parent", label: "أبنائي", desc: "متابعة الحفظ والحضور", icon: "home" },
  ];
  if (ctx.feesEnabled) {
    items.push({
      key: "fees",
      href: "/parent/fees",
      label: "الرسوم",
      desc: "الرسوم والإيصالات",
      icon: "clipboard",
      covers: ["/parent/fees/receipt"],
    });
  }
  items.push(
    { key: "messages", href: "/parent/messages", label: "الرسائل", desc: "محادثاتك مع المعلّمين والإدارة", icon: "message", badge: "messages" },
    { key: "more", href: PARENT_MORE_HREF, label: "المزيد", desc: "بقية أقسامك", icon: "menu" },
  );
  return items;
}

/* ————— صفحة «المزيد» ————— */

export type MoreItem = {
  href: string;
  label: string;
  desc: string;
  icon: ParentIconKey;
  badge?: ParentBadgeKey;
};

/** عناصر «المزيد» بالترتيب (الإعدادات آخراً) */
export function moreItems(): MoreItem[] {
  return [
    { href: "/parent/join", label: "ربط ابن", desc: "اربط ابنك بحسابك برمز الدعوة", icon: "users" },
    { href: "/parent/help", label: "كيف أستخدم المنصة؟", desc: "دليل مهامك خطوة بخطوة", icon: "help" },
    { href: "/parent/suggest", label: "اقتراح / بلاغ", desc: "شاركنا رأيك أو بلاغك", icon: "mail" },
    { href: "/parent/settings", label: "الإعدادات", desc: "إعدادات حسابك والإشعارات", icon: "settings" },
  ];
}

/** كل أنماط المسارات القابلة للوصول من الخريطة (لاختبار «لا صفحة بلا بيت») */
export function navRoutePatterns(ctx: ParentNavCtx): string[] {
  const set = new Set<string>();
  for (const i of primaryItems(ctx)) {
    set.add(i.href);
    for (const c of i.covers ?? []) set.add(c);
  }
  for (const m of moreItems()) set.add(m.href);
  return [...set];
}

/* ————— مطابقة المسار ————— */

const PRIMARY_PREFIXES: readonly { prefix: string; key: PrimaryKey }[] = [
  { prefix: "/parent/fees", key: "fees" },
  { prefix: "/parent/messages", key: "messages" },
  { prefix: "/parent/more", key: "more" },
];

/**
 * أي عنصر أساسي «نشط» لمسار ما. «أبنائي» مطابقة تامة، ومسار مجهول ⇒ المزيد.
 * إن كانت الرسوم معطّلة (ctx.feesEnabled=false) فمساراتها تتبع المزيد.
 */
export function primaryKeyForPath(pathname: string, ctx?: ParentNavCtx): PrimaryKey {
  const path = normalizePath(pathname);
  if (path === "/parent") return "children";
  const key = longestMatch(path, PRIMARY_PREFIXES)?.key ?? "more";
  if (key === "fees" && ctx && !ctx.feesEnabled) return "more";
  return key;
}

export type RouteTitle = { title: string; desc: string };

const ROUTE_TITLES: readonly (RouteTitle & { prefix: string })[] = [
  { prefix: "/parent/fees/receipt", title: "إيصال الدفع", desc: "إيصال الرسوم" },
  { prefix: "/parent/fees", title: "الرسوم", desc: "الرسوم والإيصالات" },
  { prefix: "/parent/messages", title: "الرسائل", desc: "محادثاتك مع المعلّمين والإدارة" },
  { prefix: "/parent/join", title: "ربط ابن", desc: "اربط ابنك بحسابك برمز الدعوة" },
  { prefix: "/parent/help", title: "كيف أستخدم المنصة؟", desc: "دليل مهامك خطوة بخطوة" },
  { prefix: "/parent/suggest", title: "اقتراح / بلاغ", desc: "شاركنا رأيك أو بلاغك" },
  { prefix: "/parent/settings", title: "الإعدادات", desc: "إعدادات حسابك والإشعارات" },
  { prefix: "/parent/more", title: "المزيد", desc: "بقية أقسامك" },
  // عنوان فقط: صفحة الاختبارات تبقى بالكود وتُفتح من رابط مباشر، ولا عنصر لها بالقائمة (قرار المالك)
  { prefix: "/parent/exams", title: "نتائج الاختبارات", desc: "نتائج اختبارات أبنائك" },
];

const HOME_TITLE: RouteTitle = { title: "أبنائي", desc: "متابعة الحفظ والحضور" };
const FALLBACK_TITLE: RouteTitle = { title: "المزيد", desc: "بقية أقسامك" };

/** عنوان الصفحة ووصفها للشريط العلوي */
export function titleForPath(pathname: string): RouteTitle {
  const path = normalizePath(pathname);
  if (path === "/parent") return HOME_TITLE;
  const hit = longestMatch(path, ROUTE_TITLES);
  return hit ? { title: hit.title, desc: hit.desc } : FALLBACK_TITLE;
}
