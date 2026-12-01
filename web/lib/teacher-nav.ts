/*
  سجل تنقّل المعلّم (003): مصدر الحقيقة الواحد للقائمة الأساسية (خمسة عناصر)،
  وصفحة «المزيد»، وتبويبات «الأوراد»، وعناوين الصفحات، وأي عنصر «نشط».
  بلا React ولا DOM حتى يُختبر مباشرة — الأيقونات والشارات تُعرَّف هنا بمفاتيح
  نصية وتربطها الواجهة بمكوّناتها (الدستور VI). لا مسار يتغيّر ولا يُحذف:
  هذا الملف يعيد ترتيب الوصول فقط.
*/

import { profileFor, type HalaqahStage } from "./halaqah-stage";

/**
 * هل صفحة «الطابور» (002) موجودة في الكود؟ تبقى false حتى يُدمج 002؛
 * تُقلب إلى true عند دمجه فيظهر تبويب «الطابور» للجامعي ويفتح «من يسمّع الآن» /queue.
 */
export const QUEUE_ROUTE_READY = false;

export type TeacherNavCtx = {
  stage: HalaqahStage | null;
  hasMosque: boolean;
  queueReady: boolean;
};

/** مفاتيح الأيقونات — تربطها الواجهة بـcomponents/icons */
export type TeacherIconKey =
  | "home"
  | "clipboard"
  | "book"
  | "users"
  | "menu"
  | "calendar"
  | "shuffle"
  | "chart"
  | "star"
  | "search"
  | "mail"
  | "message"
  | "settings"
  | "help"
  | "mic";

/** شارات تُركَّب بجانب العنصر من مكوّنات قائمة (عدّاد الرسائل…) */
export type TeacherBadgeKey = "messages" | "newWards" | "pendingRecitations";

/* ————— القائمة الأساسية ————— */

export const PRIMARY_KEYS = ["today", "attendance", "wards", "students", "more"] as const;
export type PrimaryKey = (typeof PRIMARY_KEYS)[number];

export type PrimaryItem = {
  key: PrimaryKey;
  href: string;
  label: string;
  desc: string;
  icon: TeacherIconKey;
  badge?: TeacherBadgeKey;
};

/** مدخل «الأوراد»: تسجيل الورد لحلقات الابتدائي، وأوراد الطلاب لغيرهم */
export function wardsEntryHref(ctx: TeacherNavCtx): string {
  return profileFor(ctx.stage).teacherRecords ? "/record" : "/inbox";
}

/** العناصر الخمسة بترتيبها الثابت — الاسم «الأوراد» ثابت لكل المستويات (FR-008) */
export function primaryItems(ctx: TeacherNavCtx): PrimaryItem[] {
  return [
    { key: "today", href: "/", label: "اليوم", desc: "ما تحتاجه من حلقتك اليوم", icon: "home" },
    { key: "attendance", href: "/attendance", label: "الحضور", desc: "تسجيل حضور الطلاب اليومي", icon: "clipboard" },
    {
      key: "wards",
      href: wardsEntryHref(ctx),
      label: "الأوراد",
      desc: "أوراد الطلاب والتلاوات",
      icon: "book",
      badge: "newWards",
    },
    { key: "students", href: "/students", label: "الطلاب", desc: "إدارة قائمة طلاب حلقتك", icon: "users" },
    { key: "more", href: "/more", label: "المزيد", desc: "بقية أقسام الحلقة", icon: "menu", badge: ctx.hasMosque ? "messages" : undefined },
  ];
}

/* ————— تبويبات «الأوراد» (مبنية على المسارات القائمة) ————— */

export type WardsTab = {
  key: "record" | "inbox" | "recitations" | "queue";
  href: string;
  label: string;
  badge?: TeacherBadgeKey;
};

/**
 * تبويبات «الأوراد» بترتيب ثابت. «تسجيل الورد» لحلقات الابتدائي فقط،
 * و«الطابور» للجامعي وحده وعند جاهزية المسار.
 */
export function wardsTabsFor(ctx: TeacherNavCtx): WardsTab[] {
  const profile = profileFor(ctx.stage);
  const tabs: WardsTab[] = [];
  if (profile.teacherRecords) tabs.push({ key: "record", href: "/record", label: "تسجيل الورد" });
  tabs.push({ key: "inbox", href: "/inbox", label: "أوراد الطلاب", badge: "newWards" });
  tabs.push({ key: "recitations", href: "/recitations", label: "التلاوات", badge: "pendingRecitations" });
  if (profile.queueDefault && ctx.queueReady) tabs.push({ key: "queue", href: "/queue", label: "الطابور" });
  return tabs;
}

/* ————— صفحة «المزيد» ————— */

export type MoreItem = {
  href: string;
  label: string;
  desc: string;
  icon: TeacherIconKey;
  badge?: TeacherBadgeKey;
};

export type MoreGroup = {
  id: "tasmee" | "followup" | "halaqah" | "contact" | "mosque" | "account";
  title: string;
  items: MoreItem[];
};

/**
 * كل ما خرج من القائمة الرئيسية بمجموعات مفهومة. مجموعتا «التواصل» (الرسائل) و«الجامع» تغيبان كلياً
 * عن المعلّم المستقل (حلقته بلا جامع) فلا يرى عنواناً فارغاً ولا دعوة للانضمام.
 */
export function MORE_GROUPS(ctx: TeacherNavCtx): MoreGroup[] {
  const groups: MoreGroup[] = [
    {
      id: "tasmee",
      title: "التسميع والخطة",
      items: [
        { href: "/schedule", label: "جدول الشهر", desc: "اعتماد جدول التسميع الشهري", icon: "calendar" },
        { href: "/pairing", label: "من يسمّع مع من", desc: "ترتيب أزواج التسميع", icon: "shuffle" },
        { href: "/plans", label: "الخطة الشهرية", desc: "مستهدف الحفظ والمراجعة لكل طالب", icon: "chart" },
      ],
    },
    {
      id: "followup",
      title: "المتابعة",
      items: [
        { href: "/exams", label: "الاختبارات", desc: "ترشيح الطلاب وتقييم جلسات الاختبار", icon: "star" },
        { href: "/cases", label: "طلاب يحتاجون متابعة", desc: "متابعة الطلاب المتعثّرين", icon: "search" },
        { href: "/discipline", label: "الانضباط", desc: "سُلّم الغياب والمخالفات وكشف المتابعة الشهري", icon: "clipboard" },
        { href: "/reports", label: "تقرير الحلقة", desc: "أداء الحلقة الشهري", icon: "chart" },
      ],
    },
    {
      id: "halaqah",
      title: "الحلقة",
      items: [
        {
          href: "/students/invites",
          label: "روابط الدعوة",
          desc: "روابط انضمام الطلاب والمعلّمين المساعدين",
          icon: "mail",
        },
      ],
    },
  ];

  if (ctx.hasMosque) {
    // المراسلة مرتبطة بالجامع على الخادم (actorFeatureGate يعيد 404 للحلقة بلا جامع)
    groups.push({
      id: "contact",
      title: "التواصل",
      items: [
        {
          href: "/messages",
          label: "الرسائل",
          desc: "محادثات أولياء الأمور والطلاب والإدارة",
          icon: "message",
          badge: "messages",
        },
      ],
    });
    groups.push({
      id: "mosque",
      title: "الجامع",
      items: [
        { href: "/visits", label: "زيارات المشرف", desc: "تقارير زيارات المشرف التربوي لحلقتك", icon: "search" },
      ],
    });
  }

  groups.push({
    id: "account",
    title: "الحساب والمساعدة",
    items: [
      { href: "/settings", label: "الإعدادات", desc: "إعدادات الحلقة والحساب والإشعارات", icon: "settings" },
      { href: "/help", label: "كيف أستخدم المنصة؟", desc: "دليل مهامك الرئيسية خطوة بخطوة", icon: "help" },
      { href: "/suggest", label: "اقتراح / بلاغ", desc: "شاركنا رأيك أو بلاغك", icon: "message" },
    ],
  });

  return groups;
}

/** كل مسارات المعلّم القديمة (الثمانية عشر) + /record — لاختبار «لا مسار يضيع» */
export const ALL_TEACHER_HREFS: readonly string[] = [
  "/",
  "/inbox",
  "/messages",
  "/students",
  "/students/invites",
  "/attendance",
  "/recitations",
  "/pairing",
  "/schedule",
  "/plans",
  "/exams",
  "/discipline",
  "/cases",
  "/visits",
  "/reports",
  "/settings",
  "/help",
  "/suggest",
  "/record",
];

/* ————— مطابقة المسار ————— */

/** يزيل الاستعلام والتجزئة والشرطة الأخيرة */
function normalizePath(pathname: string): string {
  const path = pathname.split(/[?#]/)[0] ?? "";
  if (path.length > 1 && path.endsWith("/")) return path.slice(0, -1);
  return path;
}

/** المطابقة على حدود المقاطع: /students يطابق /students/abc ولا يطابق /students-x */
function under(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/** أطول بادئة مطابقة أولاً (كما bestNavMatch اليوم) */
function longestMatch<T extends { prefix: string }>(path: string, table: readonly T[]): T | null {
  let best: T | null = null;
  for (const entry of table) {
    if (!under(path, entry.prefix)) continue;
    if (!best || entry.prefix.length > best.prefix.length) best = entry;
  }
  return best;
}

const PRIMARY_PREFIXES: readonly { prefix: string; key: PrimaryKey }[] = [
  { prefix: "/attendance", key: "attendance" },
  { prefix: "/record", key: "wards" },
  { prefix: "/inbox", key: "wards" },
  { prefix: "/recitations", key: "wards" },
  { prefix: "/queue", key: "wards" },
  { prefix: "/students", key: "students" },
  { prefix: "/more", key: "more" },
];

/** أي عنصر أساسي «نشط» لمسار ما. الرئيسية مطابقة تامة، وأي مسار مجهول ⇒ المزيد */
export function primaryKeyForPath(pathname: string): PrimaryKey {
  const path = normalizePath(pathname);
  if (path === "/") return "today";
  return longestMatch(path, PRIMARY_PREFIXES)?.key ?? "more";
}

export type RouteTitle = { title: string; desc: string };

const ROUTE_TITLES: readonly (RouteTitle & { prefix: string })[] = [
  { prefix: "/attendance", title: "الحضور", desc: "تسجيل حضور الطلاب اليومي" },
  { prefix: "/inbox", title: "أوراد الطلاب", desc: "أوراد الطلاب الجديدة" },
  { prefix: "/record", title: "تسجيل الورد", desc: "سمِّع واعتمد أوراد طلابك واحداً بعد الآخر" },
  { prefix: "/recitations", title: "التلاوات", desc: "الاستماع لتلاوات الطلاب وتقييمها" },
  { prefix: "/queue", title: "الطابور", desc: "ترتيب الطلاب المنتظرين للتسميع" },
  { prefix: "/students", title: "الطلاب", desc: "إدارة قائمة طلاب حلقتك" },
  { prefix: "/students/invites", title: "روابط الدعوة", desc: "روابط انضمام الطلاب والمعلّمين المساعدين" },
  { prefix: "/students/import", title: "استيراد الطلاب", desc: "إضافة طلاب الحلقة من ملف" },
  { prefix: "/messages", title: "الرسائل", desc: "محادثات أولياء الأمور والطلاب والإدارة" },
  { prefix: "/pairing", title: "من يسمّع مع من", desc: "ترتيب أزواج التسميع" },
  { prefix: "/schedule", title: "جدول الشهر", desc: "اعتماد جدول التسميع الشهري" },
  { prefix: "/plans", title: "الخطة الشهرية", desc: "مستهدف الحفظ والمراجعة لكل طالب" },
  { prefix: "/exams", title: "الاختبارات", desc: "ترشيح الطلاب وتقييم جلسات الاختبار" },
  { prefix: "/discipline", title: "الانضباط", desc: "سُلّم الغياب والمخالفات وكشف المتابعة الشهري" },
  { prefix: "/cases", title: "طلاب يحتاجون متابعة", desc: "متابعة الطلاب المتعثّرين" },
  { prefix: "/visits", title: "زيارات المشرف", desc: "تقارير زيارات المشرف التربوي لحلقتك" },
  { prefix: "/reports", title: "تقرير الحلقة", desc: "أداء الحلقة الشهري" },
  { prefix: "/settings", title: "الإعدادات", desc: "إعدادات الحلقة والحساب والإشعارات" },
  { prefix: "/help", title: "كيف أستخدم المنصة؟", desc: "دليل مهامك الرئيسية خطوة بخطوة" },
  { prefix: "/suggest", title: "اقتراح / بلاغ", desc: "شاركنا رأيك أو بلاغك" },
  { prefix: "/more", title: "المزيد", desc: "بقية أقسام الحلقة" },
  { prefix: "/join-mosque", title: "الانضمام لجامع", desc: "اربط حلقتك بجامعك" },
];

const HOME_TITLE: RouteTitle = { title: "اليوم", desc: "ما تحتاجه من حلقتك اليوم" };
const FALLBACK_TITLE: RouteTitle = { title: "المزيد", desc: "بقية أقسام الحلقة" };

/** عنوان الصفحة ووصفها للشريط العلوي — يحلّ محلّ بحث القائمة القديمة */
export function titleForPath(pathname: string): RouteTitle {
  const path = normalizePath(pathname);
  if (path === "/") return HOME_TITLE;
  const hit = longestMatch(path, ROUTE_TITLES);
  return hit ? { title: hit.title, desc: hit.desc } : FALLBACK_TITLE;
}
