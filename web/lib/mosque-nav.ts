/*
  سجل تنقّل مدير الجامع (004 / T103): مصدر الحقيقة الواحد للشريط الأساسي
  (حتى خمس مجموعات: اليوم · الحلقات · المتابعة · التقارير · المزيد)، وعناصر كل مجموعة،
  ومجموعات «المزيد»، وعناوين الصفحات، وأي مجموعة «نشطة». بلا React ولا DOM.
  مفاتيح الميزات حرفياً من components/mosque/mosque-nav.tsx (لا يُلمس ذلك الملف).
  بيانات واختبارات فقط: لا يتصل بأي واجهة بعد. لا اختبارات (exams) هنا عمداً بقرار المالك:
  /mosque/[id]/exams وطباعة شهادتها تبقى في الكود لكنها غير قابلة للوصول من هذه الخريطة.

  قرارات التصميم:
  - مجموعة تُخفى كلياً إن عُطّلت كل ميزات عناصرها، فلا يتجاوز الشريط خمسة أبداً.
  - مدخل «الحلقات»: أول عنصر فرعي متاح (التوزيع الآلي ثم الاستيراد)، وإلا لوحة الجامع
    /mosque/{id} حيث قائمة الحلقات. صفحات /halaqah/[halaqahId] تتبع المجموعة دائماً.
  - مدخل «المتابعة» و«التقارير»: أول عنصر فرعي متاح.
  - «كل الجوامع» /mosque و/mosque/settings (إعدادات عامة للمشرف العام): تُعدّان منطقة
    المشرف العام؛ تظهران في المزيد للمشرف العام فقط، و/mosque/settings تتبع «كل الجوامع».
  - صفحة /mosque/{id}/more غير موجودة بعد في الكود وتُنشأ لاحقاً؛ هنا المسار فقط.
*/

import { normalizePath } from "./nav-path";

export type MosqueNavCtx = {
  mosqueId: number;
  features: Record<string, boolean>;
  isSuper: boolean;
};

/** مفاتيح الأيقونات — تربطها الواجهة بـcomponents/icons */
export type MosqueIconKey =
  | "home"
  | "halaqah"
  | "shield"
  | "chart"
  | "menu"
  | "users"
  | "clipboard"
  | "star"
  | "award"
  | "calendar"
  | "trophy"
  | "image"
  | "brain"
  | "settings"
  | "message"
  | "help";

/** شارات تُركَّب بجانب العنصر من مكوّنات قائمة (عدّاد الرسائل…) */
export type MosqueBadgeKey = "messages";

/** كل مفاتيح الميزات التي تتحكم بعناصر هذه الخريطة (من components/mosque/mosque-nav.tsx) */
export const MOSQUE_NAV_FEATURE_KEYS = [
  "auto_assign",
  "student_import",
  "discipline",
  "permits",
  "supervisor_visits",
  "teacher_eval",
  "reports",
  "weekly_evaluation",
  "honor_board",
  "families",
  "committees",
  "badges",
  "archive",
  "weekly_schedule",
  "fees",
  "error_grading",
  "integrations",
  "brain",
  "messaging",
] as const;

/* ————— الأنواع ————— */

export const PRIMARY_KEYS = ["today", "halaqat", "followup", "reports", "more"] as const;
export type PrimaryKey = (typeof PRIMARY_KEYS)[number];

export type MosqueSubItem = {
  href: string;
  label: string;
  desc: string;
  icon: MosqueIconKey;
  /** مفتاح الميزة؛ غيابه = دائم الظهور */
  feature?: string;
  badge?: MosqueBadgeKey;
  /** مسارات فرعية موثّقة تتبع العنصر (نسبة إلى /mosque/[id]/ بصيغة أنماط مسارات) */
  covers: string[];
};

export type PrimaryItem = {
  key: PrimaryKey;
  href: string;
  label: string;
  desc: string;
  icon: MosqueIconKey;
  /** العناصر الفرعية المتاحة (بعد تصفية الميزات)؛ فارغة لـ«اليوم» و«المزيد» */
  items: MosqueSubItem[];
  /** مسارات فرعية تتبع المجموعة نفسها (مثل تفاصيل الحلقة) */
  covers: string[];
};

export type MoreGroup = {
  id: "super" | "community" | "admin" | "general";
  title: string;
  items: MosqueSubItem[];
};

/* ————— تعريف العناصر ————— */

const base = (ctx: MosqueNavCtx) => `/mosque/${ctx.mosqueId}`;
const on = (ctx: MosqueNavCtx, feature?: string) => !feature || ctx.features[feature] === true;
const visible = (ctx: MosqueNavCtx, items: MosqueSubItem[]) => items.filter((i) => on(ctx, i.feature));

function halaqatItems(ctx: MosqueNavCtx): MosqueSubItem[] {
  const b = base(ctx);
  return [
    { href: `${b}/enrollment`, label: "التوزيع الآلي والانتظار", desc: "توزيع الطلاب على الحلقات وقوائم الانتظار", icon: "users", feature: "auto_assign", covers: [] },
    { href: `${b}/import`, label: "استيراد الطلاب", desc: "إضافة طلاب الجامع من ملف", icon: "clipboard", feature: "student_import", covers: [] },
  ];
}

function followupItems(ctx: MosqueNavCtx): MosqueSubItem[] {
  const b = base(ctx);
  return [
    {
      href: `${b}/discipline`,
      label: "الانضباط",
      desc: "سُلّم الغياب والمخالفات وكشف المتابعة",
      icon: "shield",
      feature: "discipline",
      covers: ["discipline/print", "discipline/settings", "discipline/sheets"],
    },
    { href: `${b}/permits`, label: "تصاريح الحلقات", desc: "تصاريح الاستئذان والخروج", icon: "clipboard", feature: "permits", covers: [] },
    {
      href: `${b}/supervisor-visits`,
      label: "زيارات المشرف",
      desc: "تقارير زيارات المشرف التربوي",
      icon: "shield",
      feature: "supervisor_visits",
      covers: ["supervisor-visits/[visitId]", "supervisor-visits/[visitId]/print"],
    },
    {
      href: `${b}/teacher-eval`,
      label: "تقييم المعلّمين",
      desc: "تقييم المعلّمين والحوافز",
      icon: "award",
      feature: "teacher_eval",
      covers: ["teacher-eval/[teacherId]", "teacher-eval/[teacherId]/print"],
    },
  ];
}

function reportsItems(ctx: MosqueNavCtx): MosqueSubItem[] {
  const b = base(ctx);
  return [
    { href: `${b}/reports`, label: "التقارير", desc: "تقارير أداء الجامع والحلقات", icon: "chart", feature: "reports", covers: [] },
    {
      href: `${b}/evaluation`,
      label: "التقييم الأسبوعي",
      desc: "تقييم الحلقات أسبوعياً",
      icon: "star",
      feature: "weekly_evaluation",
      covers: ["evaluation/criteria"],
    },
    { href: `${b}/honor-board`, label: "لوحة الشرف", desc: "المتميّزون من الطلاب والحلقات", icon: "trophy", feature: "honor_board", covers: [] },
  ];
}

/** عنصر «كل الجوامع» للمشرف العام فقط؛ تتبعه /mosque/settings (الإعدادات العامة) */
export function allMosquesItem(ctx: MosqueNavCtx): MosqueSubItem | null {
  if (!ctx.isSuper) return null;
  return { href: "/mosque", label: "كل الجوامع", desc: "قائمة الجوامع والإعدادات العامة", icon: "home", covers: ["/mosque/settings"] };
}

/** الشريط الأساسي: أقصى خمس مجموعات، تُخفى منها ما عُطّلت كل عناصرها */
export function primaryItems(ctx: MosqueNavCtx): PrimaryItem[] {
  const b = base(ctx);
  const halaqat = visible(ctx, halaqatItems(ctx));
  const followup = visible(ctx, followupItems(ctx));
  const reports = visible(ctx, reportsItems(ctx));

  const out: PrimaryItem[] = [
    { key: "today", href: b, label: "اليوم", desc: "لوحة الجامع", icon: "home", items: [], covers: [] },
    {
      // دائمة: صفحات الحلقة موجودة دائماً
      key: "halaqat",
      href: halaqat[0]?.href ?? b,
      label: "الحلقات",
      desc: "حلقات الجامع وطلابها",
      icon: "halaqah",
      items: halaqat,
      covers: ["halaqah/[halaqahId]"],
    },
  ];
  if (followup.length > 0) {
    out.push({ key: "followup", href: followup[0].href, label: "المتابعة", desc: "الانضباط والتصاريح والزيارات وتقييم المعلّمين", icon: "shield", items: followup, covers: [] });
  }
  if (reports.length > 0) {
    out.push({ key: "reports", href: reports[0].href, label: "التقارير", desc: "التقارير والتقييم ولوحة الشرف", icon: "chart", items: reports, covers: [] });
  }
  out.push({ key: "more", href: `${b}/more`, label: "المزيد", desc: "بقية أقسام الجامع", icon: "menu", items: [], covers: [] });
  return out;
}

/** مجموعات «المزيد»؛ المجموعة التي عُطّلت كل عناصرها تغيب، و«المشرف العام» أولاً للمشرف العام */
export function moreGroups(ctx: MosqueNavCtx): MoreGroup[] {
  const b = base(ctx);
  const groups: MoreGroup[] = [];

  const all = allMosquesItem(ctx);
  if (all) groups.push({ id: "super", title: "المشرف العام", items: [all] });

  const community = visible(ctx, [
    { href: `${b}/families`, label: "الأسر", desc: "أسر الطلاب وروابطها", icon: "users", feature: "families", covers: ["families/[familyId]"] },
    { href: `${b}/committees`, label: "اللجان", desc: "لجان الجامع وأعضاؤها", icon: "clipboard", feature: "committees", covers: ["committees/[committeeId]"] },
    { href: `${b}/badges`, label: "الأوسمة", desc: "أوسمة الطلاب", icon: "award", feature: "badges", covers: [] },
    { href: `${b}/archive`, label: "أرشيف الأنشطة", desc: "صور الأنشطة وتقاريرها", icon: "image", feature: "archive", covers: ["archive/[activityId]"] },
    { href: `${b}/schedule`, label: "الجدول الأسبوعي", desc: "جدول الجامع الأسبوعي", icon: "calendar", feature: "weekly_schedule", covers: [] },
  ]);
  if (community.length > 0) groups.push({ id: "community", title: "المجتمع", items: community });

  const admin = visible(ctx, [
    { href: `${b}/fees`, label: "الرسوم والاشتراكات", desc: "الرسوم والمدفوعات والإيصالات", icon: "clipboard", feature: "fees", covers: ["fees/[feeId]/receipt/[paymentId]"] },
    { href: `${b}/error-grading`, label: "تقييم الورد بالنقاط", desc: "تقييم الورد بنظام الأخطاء والنقاط", icon: "star", feature: "error_grading", covers: [] },
    { href: `${b}/integrations`, label: "ربط الأنظمة", desc: "ربط الأنظمة الخارجية", icon: "settings", feature: "integrations", covers: [] },
    { href: `${b}/brain`, label: "خريطة الجامع", desc: "رسم يربط الحلقات والأسر واللجان، ومساعد ذكي", icon: "brain", feature: "brain", covers: [] },
  ]);
  if (admin.length > 0) groups.push({ id: "admin", title: "الإدارة", items: admin });

  // «عام» دائم: المساعدة والاقتراح والإعدادات لا تتعلق بميزة (الإعدادات آخراً)
  groups.push({
    id: "general",
    title: "عام",
    items: visible(ctx, [
      { href: `${b}/messages`, label: "الرسائل", desc: "محادثات الجامع", icon: "message", feature: "messaging", badge: ctx.isSuper ? undefined : "messages", covers: [] },
      { href: `${b}/help`, label: "كيف أستخدم المنصة؟", desc: "دليل المهام خطوة بخطوة", icon: "help", covers: [] },
      { href: `${b}/suggest`, label: "اقتراح / بلاغ", desc: "شاركنا رأيك أو بلاغك", icon: "message", covers: [] },
      { href: `${b}/settings`, label: "الإعدادات", desc: "إعدادات الجامع", icon: "settings", covers: [] },
    ]),
  });
  return groups;
}

/** كل أنماط المسارات (بصيغة /mosque/[id]/…) القابلة للوصول — لاختبار «لا صفحة بلا بيت» */
export function navRoutePatterns(ctx: MosqueNavCtx): string[] {
  const set = new Set<string>();
  const toPattern = (href: string) => href.replace(`/mosque/${ctx.mosqueId}`, "/mosque/[id]");
  const rel = (c: string) => (c.startsWith("/") ? c : `/mosque/[id]/${c}`);
  const addItem = (i: { href: string; covers: string[] }) => {
    set.add(toPattern(i.href));
    for (const c of i.covers) set.add(rel(c));
  };
  for (const p of primaryItems(ctx)) {
    addItem(p);
    for (const s of p.items) addItem(s);
  }
  for (const g of moreGroups(ctx)) for (const i of g.items) addItem(i);
  return [...set];
}

/* ————— مطابقة المسار ————— */

const SECTION_KEYS: Readonly<Record<string, PrimaryKey>> = {
  halaqah: "halaqat",
  enrollment: "halaqat",
  import: "halaqat",
  discipline: "followup",
  permits: "followup",
  "supervisor-visits": "followup",
  "teacher-eval": "followup",
  reports: "reports",
  evaluation: "reports",
  "honor-board": "reports",
  more: "more",
};

/**
 * أي مجموعة أساسية «نشطة» لمسار ما. /mosque/{id} تامة ⇒ اليوم؛ القسم بعد المعرّف
 * يحدّد المجموعة؛ وأي قسم آخر أو مجهول أو /mosque و/mosque/settings (منطقة المشرف العام) ⇒ المزيد.
 */
export function primaryKeyForPath(pathname: string): PrimaryKey {
  const parts = normalizePath(pathname).split("/").filter(Boolean);
  if (parts[0] !== "mosque") return "more";
  if (parts.length === 1 || parts[1] === "settings") return "more"; // /mosque و/mosque/settings
  if (parts.length === 2) return "today";
  return SECTION_KEYS[parts[2]] ?? "more";
}

export type RouteTitle = { title: string; desc: string };

const SECTION_TITLES: Readonly<Record<string, RouteTitle>> = {
  halaqah: { title: "الحلقة", desc: "تفاصيل الحلقة وطلابها" },
  enrollment: { title: "التوزيع الآلي والانتظار", desc: "توزيع الطلاب على الحلقات وقوائم الانتظار" },
  import: { title: "استيراد الطلاب", desc: "إضافة طلاب الجامع من ملف" },
  discipline: { title: "الانضباط", desc: "سُلّم الغياب والمخالفات وكشف المتابعة" },
  permits: { title: "تصاريح الحلقات", desc: "تصاريح الاستئذان والخروج" },
  "supervisor-visits": { title: "زيارات المشرف", desc: "تقارير زيارات المشرف التربوي" },
  "teacher-eval": { title: "تقييم المعلّمين", desc: "تقييم المعلّمين والحوافز" },
  reports: { title: "التقارير", desc: "تقارير أداء الجامع والحلقات" },
  evaluation: { title: "التقييم الأسبوعي", desc: "تقييم الحلقات أسبوعياً" },
  "honor-board": { title: "لوحة الشرف", desc: "المتميّزون من الطلاب والحلقات" },
  families: { title: "الأسر", desc: "أسر الطلاب وروابطها" },
  committees: { title: "اللجان", desc: "لجان الجامع وأعضاؤها" },
  badges: { title: "الأوسمة", desc: "أوسمة الطلاب" },
  archive: { title: "أرشيف الأنشطة", desc: "صور الأنشطة وتقاريرها" },
  schedule: { title: "الجدول الأسبوعي", desc: "جدول الجامع الأسبوعي" },
  fees: { title: "الرسوم والاشتراكات", desc: "الرسوم والمدفوعات والإيصالات" },
  "error-grading": { title: "تقييم الورد بالنقاط", desc: "تقييم الورد بنظام الأخطاء والنقاط" },
  integrations: { title: "ربط الأنظمة", desc: "ربط الأنظمة الخارجية" },
  brain: { title: "خريطة الجامع", desc: "رسم يربط الحلقات والأسر واللجان، ومساعد ذكي" },
  messages: { title: "الرسائل", desc: "محادثات الجامع" },
  help: { title: "كيف أستخدم المنصة؟", desc: "دليل المهام خطوة بخطوة" },
  suggest: { title: "اقتراح / بلاغ", desc: "شاركنا رأيك أو بلاغك" },
  settings: { title: "الإعدادات", desc: "إعدادات الجامع" },
  more: { title: "المزيد", desc: "بقية أقسام الجامع" },
  // عنوان فقط: صفحة الاختبارات تبقى بالكود وتُفتح من رابط مباشر، ولا عنصر لها بالقائمة (قرار المالك)
  exams: { title: "الاختبارات والشهادات", desc: "اختبارات الحفظ وشهاداته" },
};

const HOME_TITLE: RouteTitle = { title: "اليوم", desc: "لوحة الجامع" };
const ALL_MOSQUES_TITLE: RouteTitle = { title: "كل الجوامع", desc: "قائمة الجوامع والإعدادات العامة" };
const GLOBAL_SETTINGS_TITLE: RouteTitle = { title: "الإعدادات العامة", desc: "إعدادات المشرف العام" };
const FALLBACK_TITLE: RouteTitle = { title: "المزيد", desc: "بقية أقسام الجامع" };

/** عنوان الصفحة ووصفها للشريط العلوي */
export function titleForPath(pathname: string): RouteTitle {
  const parts = normalizePath(pathname).split("/").filter(Boolean);
  if (parts[0] !== "mosque") return FALLBACK_TITLE;
  if (parts.length === 1) return ALL_MOSQUES_TITLE;
  if (parts[1] === "settings") return GLOBAL_SETTINGS_TITLE;
  if (parts.length === 2) return HOME_TITLE;
  return SECTION_TITLES[parts[2]] ?? FALLBACK_TITLE;
}
