"use client";

import Link from "next/link";
import { useStudentNav } from "@/components/student-nav-context";
import { studentBadge, studentIcon } from "@/components/student-nav-ui";
import { moreItems } from "@/lib/student-nav";

/**
 * «المزيد» (004): كل ما خرج من القائمة الأساسية بقائمة واحدة من سجل
 * lib/student-nav.ts. صفحة عميل لأن الفئة وتفعيل الزملاء يصلان من سياق البوابة.
 */
export default function StudentMorePage() {
  const ctx = useStudentNav();
  // قبل وصول السياق: العنوان فقط، حتى لا تظهر قائمة الكبير للطفل لحظةً
  const items = ctx ? moreItems(ctx) : [];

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
                {studentIcon(item.icon, 20)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{item.label}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{item.desc}</span>
              </span>
              {studentBadge(item.badge)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
