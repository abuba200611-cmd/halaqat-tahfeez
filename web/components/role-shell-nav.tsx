"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { BrandLockup } from "./brand";
import { RoleSwitcher } from "./role-switcher";
import { CloseIcon, LogoutIcon, MenuIcon } from "./icons";
import { splitBottomNav } from "@/lib/bottom-nav";
import { activeSectionHref } from "@/lib/nav-path";

export type RoleNavItem = { href: string; label: string; desc?: string; icon: React.ReactNode; badge?: React.ReactNode };

/** قسم بعنوان في القائمة الجانبية */
export type RoleNavSection = { id: string; title: string; items: RoleNavItem[] };

export function SidebarLink({ item, active }: { item: RoleNavItem; active: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      // حركة «ضغطة ثم حبر» (globals.css ‎.ink-side)
      className="ink-side flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {item.icon}
      <span className="flex-1">{item.label}</span>
      {item.badge}
    </Link>
  );
}

/** أقسام «المزيد» معروضة تحت بعضها: الشاشة العريضة لا تحتاج «المزيد» (قرار المالك 2026-12-30، لكل الأدوار) */
export function SidebarSections({ sections, activeHref }: { sections: RoleNavSection[]; activeHref: string | null }) {
  return sections.map((section) => (
    <div key={section.id} role="group" aria-labelledby={`side-${section.id}`} className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
      <p id={`side-${section.id}`} className="px-3 pb-1 text-xs font-semibold text-muted-foreground">
        {section.title}
      </p>
      {section.items.map((item) => (
        <SidebarLink key={item.href} item={item} active={item.href === activeHref} />
      ))}
    </div>
  ));
}

/* نفس لوحة ألوان هيكل المعلّم بالضبط (components/auth-gate.tsx) — يتشاركها هيكلا الطالب وولي الأمر */
export const SIDEBAR_COLORS = {
  sidebar: "var(--color-surface)",
  sidebarText: "var(--color-muted-foreground)",
};
const B = SIDEBAR_COLORS;

/**
 * القائمة الجانبية المشتركة (طالب/ولي أمر) — من md (٧٦٨px) فصاعداً فقط، بلا Drawer وسيط: تحت
 * ٧٦٨px BottomNav هو التنقّل الوحيد كما طلبت المواصفة بالضبط (بخلاف
 * قائمة المعلّم التي تستخدم Drawer بين الجوال وlg).
 */
export function RoleSidebar({
  nav,
  sections,
  homeHref,
  brandContext,
  user,
  fallbackInitial,
  onLogout,
  isActive: isActiveProp,
}: {
  /** العناصر الأساسية بلا «المزيد» — عناصره تصل في sections */
  nav: RoleNavItem[];
  sections: RoleNavSection[];
  homeHref: string;
  brandContext: string;
  user: { name: string; sub: string };
  fallbackInitial: string;
  onLogout: () => void;
  /** تمييز مخصّص للعنصر النشط (قائمة الطالب)؛ غيابه = المطابقة بالمسار كما كانت */
  isActive?: (item: RoleNavItem) => boolean;
}) {
  const pathname = usePathname();
  const initial = (user.name || fallbackInitial).trim().charAt(0);
  const activeHref = activeSectionHref(pathname, sections);

  return (
    <aside className="no-print fixed inset-y-0 right-0 z-20 hidden w-64 flex-col border-l border-border md:flex" style={{ backgroundColor: B.sidebar }}>
      <div className="px-5 py-5">
        <BrandLockup tone="onLight" context={brandContext} href={homeHref} />
      </div>

      <nav aria-label="القائمة الرئيسية" className="mt-2 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 pb-3 [scrollbar-width:thin]">
        {nav.map((item) => {
          const matchesPath = item.href === homeHref ? pathname === homeHref : pathname.startsWith(item.href);
          const active = isActiveProp ? isActiveProp(item) : matchesPath;
          return <SidebarLink key={item.href} item={item} active={activeHref === null && active} />;
        })}
        <SidebarSections sections={sections} activeHref={activeHref} />
      </nav>

      <div className="border-t border-border p-3">
        <div className="flex items-center gap-2.5 rounded-xl px-2 py-2">
          <span
            className="tabular flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-on-secondary"
            style={{ backgroundColor: "var(--color-secondary)" }}
          >
            {initial}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-foreground">{user.name}</div>
            <div className="truncate text-xs" style={{ color: B.sidebarText }}>
              {user.sub}
            </div>
          </div>
          <button
            onClick={onLogout}
            className="shrink-0 cursor-pointer rounded-md p-1.5 text-muted-foreground transition-colors duration-200 hover:bg-muted hover:text-foreground"
            title="خروج"
          >
            <LogoutIcon size={17} />
          </button>
        </div>
        <RoleSwitcher tone="light" />
      </div>
    </aside>
  );
}

/**
 * شريط تنقّل ثابت أسفل الشاشة — جوال فقط (<768px) بدل القائمة الجانبية،
 * مع مراعاة safe-area لآيفون (STEP 58). يتّسع لخمس خانات: إن زادت العناصر
 * أخذ «المزيد» الخانة الخامسة وفتح ورقة سفلية بالعناصر المتبقية
 * (اختباراتي، زملائي…) فلا يضيع أي منفذ على الجوال.
 */
export function RoleBottomNav({
  nav,
  homeHref,
  sheetId,
  isActive: isActiveProp,
  breakpoint = "md",
  size = "md",
}: {
  nav: RoleNavItem[];
  homeHref: string;
  sheetId: string;
  /** تمييز مخصّص للعنصر النشط (قائمة المعلّم)؛ غيابه = المطابقة بالمسار كما كانت */
  isActive?: (item: RoleNavItem) => boolean;
  /** العرض الذي يختفي عنده الشريط: md (افتراضي: طالب وولي أمر) أو lg (المعلّم) */
  breakpoint?: "md" | "lg";
  /** lg = واجهة الطفل: خط أكبر وهدف لمس لا يقل عن 48px؛ md = الشكل المعتاد */
  size?: "md" | "lg";
}) {
  const pathname = usePathname();
  const { primary, overflow } = splitBottomNav(nav);
  // الورقة مرتبطة بالمسار الذي فُتحت عنده: تنقّل الصفحة يغلقها دون setState داخل effect
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const moreOpen = openedAt === pathname;
  const setMoreOpen = (open: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof open === "function" ? open(moreOpen) : open;
    setOpenedAt(next ? pathname : null);
  };
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  // كلاسات Tailwind حرفية ثابتة (لا تُبنى ديناميكياً) كي يلتقطها المسح
  const hideAt = breakpoint === "lg" ? "lg:hidden" : "md:hidden";
  const isActive =
    isActiveProp ??
    ((item: RoleNavItem) => (item.href === homeHref ? pathname === homeHref : pathname.startsWith(item.href)));
  const moreActive = overflow.some(isActive);

  // Escape يغلق ويعيد التركيز لزر «المزيد»؛ وعند الفتح ينتقل التركيز لأول رابط
  useEffect(() => {
    if (!moreOpen) return;
    const button = moreButtonRef.current;
    sheetRef.current?.querySelector<HTMLElement>("a")?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenedAt(null);
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      button?.focus();
    };
  }, [moreOpen]);

  const sizeClass = size === "lg" ? "min-h-12 text-[13px]" : "text-[11px]";
  // خانة الشريط: حركة «ضغطة ثم حبر» (globals.css ‎.ink-tab) — التفعيل من data-active
  const tabClass = `ink-tab flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-0 rounded-2xl pb-1.5 ${sizeClass} focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring`;
  // صفوف ورقة «المزيد»: حبّة سماوية خفيفة بنص الحبر
  const activeStyle = (active: boolean) =>
    active ? { color: "var(--color-accent-ink)", backgroundColor: "var(--color-accent-soft)" } : undefined;

  return (
    <>
      {moreOpen && (
        <div className={`no-print fixed inset-0 z-40 ${hideAt}`}>
          <div className="absolute inset-0 bg-black/50" onClick={() => setMoreOpen(false)} aria-hidden="true" />
          <div
            ref={sheetRef}
            id={sheetId}
            role="dialog"
            aria-modal="true"
            aria-label="المزيد"
            className="absolute inset-x-0 bottom-0 max-h-[70vh] overflow-y-auto rounded-t-2xl border-t border-border bg-surface px-3 pt-3"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 1rem)" }}
          >
            <div className="mb-2 flex items-center justify-between px-2">
              <h2 className="font-display text-base font-bold text-foreground">المزيد</h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="cursor-pointer rounded-md p-1.5 text-muted-foreground transition-colors duration-200 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                aria-label="إغلاق"
              >
                <CloseIcon size={18} />
              </button>
            </div>
            <ul className="space-y-1">
              {overflow.map((item) => {
                const active = isActive(item);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                        active ? "font-semibold" : "text-foreground"
                      }`}
                      style={activeStyle(active)}
                    >
                      {item.icon}
                      <span className="flex-1">{item.label}</span>
                      {item.badge}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      <nav
        aria-label="التنقّل الرئيسي"
        // حوض مطبوع عائم (globals.css ‎.ink-bar): يبعد 10px عن الأطراف وفوق المنطقة الآمنة
        className={`ink-bar no-print fixed inset-x-2.5 z-30 flex items-stretch gap-1 px-1.5 py-1 ${hideAt}`}
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}
      >
        {primary.map((item) => {
          const active = isActive(item);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              data-active={active}
              className={tabClass}
            >
              <span className="ink-well">
                {item.icon}
                {item.badge && <span className="absolute top-0 -left-1.5">{item.badge}</span>}
              </span>
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
        {overflow.length > 0 && (
          <button
            ref={moreButtonRef}
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            aria-controls={sheetId}
            data-active={moreActive || moreOpen}
            className={tabClass}
          >
            <span className="ink-well">
              <MenuIcon size={19} />
            </span>
            <span className="truncate">المزيد</span>
          </button>
        )}
      </nav>
    </>
  );
}

