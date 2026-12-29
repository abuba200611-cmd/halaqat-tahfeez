/*
  سجل تنقّل المعلّم (003): مصدر الحقيقة الواحد للقائمة الأساسية (خمسة عناصر)،
  وصفحة «المزيد»، وتبويبات «الأوراد»، وعناوين الصفحات، وأي عنصر «نشط».
  بلا React ولا DOM حتى يُختبر مباشرة — الأيقونات والشارات تُعرَّف هنا بمفاتيح
  نصية وتربطها الواجهة بمكوّناتها (الدستور VI). لا مسار يتغيّر ولا يُحذف:
  هذا الملف يعيد ترتيب الوصول فقط.
*/

import { profileFor, type HalaqahStage } from "./halaqah-stage";
import { longestMatch, normalizePath } from "./nav-path";

/**
 * هل صفحة «الطابور» (002) موجودة في الكود؟ تبقى false حتى يُدمج 002؛
 * تُقلب إلى true عند دمجه فيظهر تبويب «الطابور» للجامعي ويفتح «من يسمّع الآن» /queue.
 */
export const QUEUE_ROUTE_READY = false;

/** شرط ظهور عنصر تنقّل (009، research R20): الغياب = يظهر دائماً */
export type NavRequires = { feature?: string; permission?: string; supervisorOnly?: boolean };

/**
 * وصول المعلّم للتصفية. null = حلقة جامع أصلية ⇒ لا تصفية (السلوك الحالي بالحرف).
 * يحمله السياق من /api/halaqah/access نفسه (نفس الحمولة).
 */
export type NavAccess = {
  permissionScoped: boolean;
  role: "supervisor" | "assistant";
  features: Record<string, boolean>;
  permissions: Record<string, boolean>;
} | null;

export type TeacherNavCtx = {
  stage: HalaqahStage | null;
  hasMosque: boolean;
  queueReady: boolean;
  /** اختياري: الغياب كـnull (لا تصفية) */
  access?: NavAccess;
};

/** هل يظهر العنصر لهذا الوصول؟ دالة نقية واحدة لكل القوائم (FR-024) */
export function visibleFor(item: { requires?: NavRequires }, access: NavAccess | undefined): boolean {
  const requires = item.requires;
  if (!requires || !access || !access.permissionScoped) return true;
  const isSupervisor = access.role === "supervisor";
  if (requires.supervisorOnly && !isSupervisor) return false;
  if (requires.feature && access.features[requires.feature] !== true) return false;
  if (requires.permission && !isSupervisor && access.permissions[requires.permission] !== true) return false;
  return true;
}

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
  requires?: NavRequires;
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
  requires?: NavRequires;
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
  requires?: NavRequires;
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
        { href: "/cases", label: "طلاب يحتاجون متابعة", desc: "متابعة الطلاب المتعثّرين", icon: "search" },
        {
          href: "/discipline",
          label: "الانضباط",
          desc: "سُلّم الغياب والمخالفات وكشف المتابعة الشهري",
          icon: "clipboard",
          requires: { feature: "discipline" },
        },
        {
          href: "/reports",
          label: "تقرير الحلقة",
          desc: "أداء الحلقة الشهري",
          icon: "chart",
          requires: { feature: "reports" },
        },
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

  // 009: «مميزات حلقتي» للمشرف في حلقة بلا جامع تمرّ على الصلاحيات الفردية (FR-012). الجامع يتولّى إعداداتها عنده.
  if (!ctx.hasMosque && ctx.access?.permissionScoped) {
    const halaqahGroup = groups.find((group) => group.id === "halaqah");
    halaqahGroup?.items.push({
      href: "/features",
      label: "مميزات حلقتي",
      desc: "فعّل ما تحتاجه حلقتك وأطفئ ما لا تحتاجه",
      icon: "settings",
      requires: { supervisorOnly: true },
    });
  }

  // 009: «فريق الحلقة» للمشرف في كل حلقة بصلاحيات فردية (مستقلة أو بدأت مستقلة)؛ حلقة الجامع الأصلية بلا تغيير
  if (ctx.access?.permissionScoped) {
    groups
      .find((group) => group.id === "halaqah")
      ?.items.push({
        href: "/team",
        label: "فريق الحلقة",
        desc: "المشرفون والمعلّمون وما يقدرون عليه",
        icon: "users",
        requires: { supervisorOnly: true },
      });
  }

  // «الإنتاجية» للمشرف في كل حلقة بصلاحيات فردية؛ حلقة الجامع الأصلية بلا تغيير
  if (ctx.access?.permissionScoped) {
    groups
      .find((group) => group.id === "followup")
      ?.items.unshift({
        href: "/productivity",
        label: "الإنتاجية",
        desc: "صفحات الحفظ والمراجعة لكل طالب",
        icon: "chart",
        requires: { supervisorOnly: true },
      });
  }

  // 009 (T116): «لوحة المتميزين» ميزة الحلقة بصلاحيات فردية فقط (FR-119/FR-125): تختفي بإطفاء `knights`، وحلقة الجامع الأصلية لا تراها
  if (ctx.access?.permissionScoped) {
    groups
      .find((group) => group.id === "followup")
      ?.items.push({
        href: "/knights",
        label: "لوحة المتميزين",
        desc: "فارس الأسبوع والشهر وترتيب الطلاب",
        icon: "star",
        requires: { feature: "knights" },
      });
  }

  // 009 (T142): «إحصائيات الحلقة» و«لوحة الشرف» ميزتان مكيَّفتان لحلقة بصلاحيات فردية فقط؛ تختفيان بإطفاء ميزتيهما، وحلقة الجامع الأصلية لا تراهما
  if (ctx.access?.permissionScoped) {
    const followup = groups.find((group) => group.id === "followup");
    followup?.items.push(
      {
        href: "/stats",
        label: "إحصائيات الحلقة",
        desc: "طلابك وصفحاتهم ومتوسط الإتقان",
        icon: "chart",
        requires: { feature: "stats" },
      },
      {
        href: "/honor",
        label: "لوحة الشرف",
        desc: "ترتيب طلاب حلقتك بالتفاعل والحضور",
        icon: "star",
        requires: { feature: "honor_board" },
      },
    );
  }

  // 009 (T126): «وردي» — حفظ المعلّم ومراجعته الشخصيان، للمعلّم فقط في حلقة بصلاحيات فردية بلا صلاحية ممنوحة (FR-042)،
  // ويبقى بعد انضمام الحلقة لجامع. المشرف ماله ورد (قرار المالك 2026-12-15). حلقة الجامع الأصلية لا تراه.
  if (ctx.access?.permissionScoped && ctx.access.role !== "supervisor") {
    groups
      .find((group) => group.id === "tasmee")
      ?.items.push({
        href: "/my-ward",
        label: "وردي",
        desc: "سجّل حفظك ومراجعتك ويتابعها المشرف",
        icon: "book",
      });
  }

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

  // FR-024: العنصر المعطّل أو الممنوع يختفي من «المزيد» (access=null ⇒ لا تصفية)، والمجموعة الفارغة تختفي
  return groups
    .map((group) => ({ ...group, items: group.items.filter((item) => visibleFor(item, ctx.access)) }))
    .filter((group) => group.items.length > 0);
}

/** كل مسارات المعلّم القديمة (الثمانية عشر) + /record + /features + /team + /knights + /my-ward + /stats + /honor (009) — لاختبار «لا مسار يضيع» */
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
  "/discipline",
  "/cases",
  "/visits",
  "/reports",
  "/settings",
  "/help",
  "/suggest",
  "/record",
  "/features",
  "/team",
  "/productivity",
  "/knights",
  "/my-ward",
  "/stats",
  "/honor",
];

/* ————— مطابقة المسار ————— */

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

/** عنصر «المزيد» المطابق للمسار (الأطول أولاً)؛ null = الصفحة تتبع عنصراً أساسياً. لقائمة اللابتوب التي تعرض الكل */
export function activeMoreHref(pathname: string, groups: MoreGroup[]): string | null {
  const items = groups.flatMap((group) => group.items.map((item) => ({ prefix: item.href })));
  return longestMatch(normalizePath(pathname), items)?.prefix ?? null;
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
  { prefix: "/team", title: "فريق الحلقة", desc: "المشرفون والمعلّمون وما يقدرون عليه" },
  { prefix: "/productivity", title: "الإنتاجية", desc: "صفحات الحفظ والمراجعة لكل طالب" },
  { prefix: "/knights", title: "لوحة المتميزين", desc: "فارس الأسبوع والشهر وترتيب الطلاب" },
  { prefix: "/stats", title: "إحصائيات الحلقة", desc: "طلابك وصفحاتهم ومتوسط الإتقان" },
  { prefix: "/honor", title: "لوحة الشرف", desc: "ترتيب طلاب حلقتك بالتفاعل والحضور" },
  { prefix: "/my-ward", title: "وردي", desc: "سجّل حفظك ومراجعتك ويتابعها المشرف" },
  { prefix: "/features", title: "مميزات حلقتي", desc: "فعّل ما تحتاجه حلقتك وأطفئ ما لا تحتاجه" },
  { prefix: "/settings", title: "الإعدادات", desc: "إعدادات الحلقة والحساب والإشعارات" },
  { prefix: "/help", title: "كيف أستخدم المنصة؟", desc: "دليل مهامك الرئيسية خطوة بخطوة" },
  { prefix: "/suggest", title: "اقتراح / بلاغ", desc: "شاركنا رأيك أو بلاغك" },
  { prefix: "/more", title: "المزيد", desc: "بقية أقسام الحلقة" },
  { prefix: "/join-mosque", title: "الانضمام لجامع", desc: "اربط حلقتك بجامعك" },
  { prefix: "/join-halaqah", title: "الانضمام لحلقة", desc: "رابط دعوة من مشرف حلقة" },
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
