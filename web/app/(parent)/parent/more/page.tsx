"use client";

import Link from "next/link";
import { SurfaceCard, Skeleton } from "@/components/ds";
import { ChevronLeftIcon } from "@/components/icons";
import { parentBadge, parentIcon } from "@/components/parent-nav-ui";
import { useParentSession } from "@/components/parent-shell";
import { moreItems } from "@/lib/parent-nav";

/**
 * «المزيد» (004 / T106): كل ما خرج من القائمة الأساسية بقائمة واحدة من سجل
 * lib/parent-nav.ts. بلا دخول: دعوة لصفحة الدخول مثل بقية صفحات ولي الأمر
 * (الغلاف يعرض الصفحة داخل شاشة الدخول، وروابط القائمة كلها تتطلّب حساباً).
 */
export default function ParentMorePage() {
  const { parent, checking } = useParentSession();

  if (checking) return <Skeleton className="h-40" />;
  if (!parent) {
    return (
      <p className="text-sm text-muted-foreground">
        سجّل دخولك أولاً من{" "}
        <Link
          href="/parent/login"
          className="font-semibold text-accent-ink underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          صفحة الدخول
        </Link>
        .
      </p>
    );
  }

  const items = moreItems();

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">المزيد</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">بقية أقسامك في مكان واحد.</p>
      </header>
      <SurfaceCard padding="xs">
        <ul className="divide-y divide-border lg:grid lg:grid-cols-2 lg:divide-y-0">
          {items.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="ink-row flex min-h-16 items-center gap-3.5 rounded-2xl px-3 py-2.5 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-accent-soft text-accent-ink">
                  {parentIcon(item.icon, 20)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold leading-tight">{item.label}</span>
                  <span className="mt-0.5 block text-[13px] text-muted-foreground">{item.desc}</span>
                </span>
                {parentBadge(item.badge)}
                <span className="shrink-0 text-muted-foreground">
                  <ChevronLeftIcon size={18} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </SurfaceCard>
    </div>
  );
}
