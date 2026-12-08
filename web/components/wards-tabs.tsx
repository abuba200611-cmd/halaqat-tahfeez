"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTeacherNav } from "@/components/teacher-nav-context";
import { teacherBadge } from "@/components/teacher-nav-ui";
import { wardsTabsFor } from "@/lib/teacher-nav";

/*
  تبويبات «الأوراد» (003): روابط على المسارات القائمة (/record، /inbox،
  /recitations، /queue) تُرسم أعلى كل صفحة منها — لا نقل لأي صفحة ولا تغيير لأي رابط.
*/

export function WardsTabs() {
  const ctx = useTeacherNav();
  const pathname = usePathname();
  const tabs = wardsTabsFor(ctx);

  return (
    <nav aria-label="الأوراد" className="no-print -mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
      <ul className="flex w-max min-w-full gap-2 border-b border-border pb-2">
        {tabs.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          const badge = teacherBadge(tab.badge);
          return (
            <li key={tab.key}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`ink-press flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  active
                    ? "bg-accent-soft font-semibold text-accent-ink"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {tab.label}
                {badge}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
