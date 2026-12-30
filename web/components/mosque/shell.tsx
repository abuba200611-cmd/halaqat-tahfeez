"use client";

import { InstallBanner } from "@/components/install-banner";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { RoleSwitcher } from "../role-switcher";
import { BrandLockup } from "../brand";
import { LogoutIcon, MenuIcon, XIcon } from "./icons";
import { GroupedNav } from "../grouped-nav";
import { BackButton } from "../back-button";
import { groupByField, type NavGroup } from "@/lib/nav-groups";
import { MosqueLogo } from "./mosque-logo";
import type { NavItem } from "./mosque-nav";

type SidebarItem = Omit<NavItem, "group">;

/** السايدبار الثابت: كل الصفحات تحت عناوينها بلا «عرض المزيد» (قرار المالك 2026-12-30، لكل الأدوار) */
const WIDE_GROUPS = [
  { id: "top" },
  { id: "halaqat", title: "الحلقات" },
  { id: "followup", title: "المتابعة" },
  { id: "reports", title: "التقارير" },
  { id: "community", title: "المجتمع" },
  { id: "admin", title: "الإدارة" },
  { id: "bottom", pinned: true },
];

/** درج الجوال كما كان: قسم واحد قابل للطي يعرض أول ستة */
const DRAWER_GROUPS = [
  { id: "top" },
  { id: "features", title: "الميزات والمتابعة", collapsible: true, initialVisible: 6 },
  { id: "bottom", pinned: true },
];

/**
 * قالب لوحة SaaS: سايدبار داكن كامل (شعار + قائمة أيقونة/تسمية + بطاقة
 * المستخدم بالأسفل) — ثابت بعرضه على الشاشات الواسعة، ويتحوّل على
 * الجوال لدرج منزلق (overlay) يُفتح بزر بالشريط العلوي بدل ما يزاحم
 * المحتوى بعرض ثابت (كان يترك عمود ضيق جداً على شاشة 375px).
 */
export function DashboardShell({
  nav,
  title,
  subtitle,
  userLabel,
  onLogout,
  brandTitle = "إدارة الجامع",
  mosqueBrand,
  children,
}: {
  nav: NavItem[];
  title: string;
  subtitle?: string;
  userLabel?: string;
  onLogout: () => void;
  /** عنوان رأس السايدبار — "إدارة الجامع" افتراضياً */
  brandTitle?: string;
  /** شعار الجامع بجانب العنوان في الرأس (الحرف الأول عند عدم وجوده)؛ هوية «أثر» تبقى للمنصة بالسايدبار */
  mosqueBrand?: { id: number; name: string; logoVersion?: number | null };
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  const drawerNav = nav.map((item) => ({
    ...item,
    group: item.group === "top" || item.group === "bottom" ? item.group : "features",
  }));
  const navProps = {
    scope: "mosque",
    isActive: (item: SidebarItem) => Boolean(item.active),
    headerClass: "text-white/50 hover:text-white/80",
    dividerClass: "border-white/10",
    toggleClass: "text-white/60 hover:text-white",
    renderItem: (item: SidebarItem) => (
      <Link
        href={item.href}
        onClick={() => setOpen(false)}
        aria-current={item.active ? "page" : undefined}
        className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
          item.active ? "bg-secondary font-semibold text-on-secondary" : "text-white/70 hover:bg-white/10 hover:text-white"
        }`}
      >
        <span className="shrink-0">{item.icon}</span>
        <span className="flex-1 truncate">{item.label}</span>
        {item.badge}
      </Link>
    ),
  };

  const sidebarContent = (groups: NavGroup<SidebarItem>[]) => (
    <>
      <div className="mb-6 flex items-center justify-between px-2">
        <BrandLockup tone="onDark" context={brandTitle} />
        <button
          onClick={() => setOpen(false)}
          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <XIcon className="h-5 w-5" />
        </button>
      </div>

      <nav aria-label="القائمة الرئيسية" className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-width:thin]">
        <GroupedNav {...navProps} groups={groups} />
      </nav>
      <div className="mt-1">
        <GroupedNav {...navProps} groups={groups} pinned />
      </div>

      {userLabel && (
        <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-white/10 px-3 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary font-naskh text-xs font-bold text-on-secondary">
            {userLabel.trim().charAt(0) || "؟"}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{userLabel}</p>
          </div>
          <button
            onClick={onLogout}
            title="خروج"
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/70 transition-colors duration-200 hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <LogoutIcon className="h-4 w-4" />
          </button>
        </div>
      )}
      <div className="mt-2">
        <RoleSwitcher />
      </div>
    </>
  );

  // flex-1 داخل body (عمود): يملأ ما تبقّى تحت شريط «عرض كـ» بدل min-h-screen الذي يضيف ارتفاع الشريط فوق الشاشة
  return (
    <div className="flex min-h-0 w-full flex-1 print:block">
      {/* سايدبار ثابت — شاشات واسعة فقط */}
      <aside className="fixed inset-y-0 right-0 z-20 hidden w-60 flex-col bg-sidebar px-3 py-5 text-white lg:flex border-e border-white/10 print:hidden">
        {sidebarContent(groupByField(nav, WIDE_GROUPS))}
      </aside>

      {/* درج منزلق — جوال/تابلت */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden print:hidden">
          <button
            aria-label="إغلاق القائمة"
            onClick={() => setOpen(false)}
            className="absolute inset-0 cursor-default bg-black/40"
          />
          <aside className="absolute inset-y-0 right-0 flex w-64 max-w-[80vw] flex-col bg-sidebar px-3 py-5 text-white shadow-xl">
            {sidebarContent(groupByField(drawerNav, DRAWER_GROUPS))}
          </aside>
        </div>
      )}

      <div className="min-w-0 flex-1 lg:mr-60 print:mr-0">
        <header className="border-b border-border bg-surface px-4 py-4 sm:px-6 print:hidden">
          <div className="mx-auto flex max-w-5xl items-center gap-3">
            <button
              onClick={() => setOpen(true)}
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
              aria-label="فتح القائمة"
            >
              <MenuIcon className="h-5 w-5" />
            </button>
            <BackButton />
            {mosqueBrand && (
              <MosqueLogo mosqueId={mosqueBrand.id} name={mosqueBrand.name} version={mosqueBrand.logoVersion} size={40} />
            )}
            <div className="min-w-0">
              <p className="font-display truncate text-xl font-bold text-foreground">{title}</p>
              {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
            </div>
          </div>
        </header>

        <main className="page-enter mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
          <InstallBanner />
          {children}
        </main>
      </div>
    </div>
  );
}
