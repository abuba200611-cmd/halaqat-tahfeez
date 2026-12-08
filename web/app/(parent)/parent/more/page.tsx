"use client";

import Link from "next/link";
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

  if (checking) return <p className="text-sm text-muted-foreground">جارٍ التحقق…</p>;
  if (!parent) {
    return (
      <p className="text-sm">
        سجّل دخولك أولاً من{" "}
        <Link href="/parent/login" className="font-semibold text-accent-ink underline">صفحة الدخول</Link>.
      </p>
    );
  }

  const items = moreItems();

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">المزيد</h1>
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-surface p-3 text-foreground transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
                {parentIcon(item.icon, 20)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{item.label}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{item.desc}</span>
              </span>
              {parentBadge(item.badge)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
