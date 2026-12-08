"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStudentNav } from "@/components/student-nav-context";
import { wardsTabsFor } from "@/lib/student-nav";

/*
  تبويبات «وردي» للطالب الكبير (004): «سجّل» و«أورادي» على المساريّن القائمين،
  تُرسم أعلى صفحتيهما. الطفل بلا تبويبات فلا يُرسم شيء.
*/

export function StudentWardsTabs() {
  const ctx = useStudentNav();
  const pathname = usePathname();
  const tabs = ctx ? wardsTabsFor(ctx) : [];
  if (tabs.length === 0) return null;

  return (
    <nav aria-label="وردي" className="no-print -mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
      <ul className="flex w-max min-w-full gap-2 border-b border-border pb-2">
        {tabs.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <li key={tab.key}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  active
                    ? "bg-accent-soft font-semibold text-accent-ink"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
